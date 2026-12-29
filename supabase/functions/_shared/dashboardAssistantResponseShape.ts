/**
 * Deterministic post-processing of dashboard assistant blocks, shared by the live handler
 * (`dashboard-assistant-chat`) and the offline block-shape evals so both run the same pipeline.
 *
 * Two stages:
 *  1. `shapeCandidateBlocks` — model output → sanitized, hydrated, grounded blocks (pre-guard).
 *  2. `finalizeResponseBlocks` — guarded blocks → journey nesting + host display finalization.
 *
 * Both are pure: no network, no DB, no clock.
 */
import type { AttachedContextItem } from './dashboardAssistantAttachedContext.ts';
import {
  humanizeStatusCodesInText,
  hydrateAssistantBlocksFromTools,
  nestBookingJourneyStepper,
  sanitizeAssistantChatBlocks,
  wrapBlocksWithJourneyGuidance,
} from './dashboardAssistantBlocks.ts';
import {
  finalizeAssistantBlocksForHost,
  summarizeGatheredToolResults,
} from './dashboardAssistantHostDisplay.ts';
import {
  assertBlocksGrounded,
  KNOWN_BLOCK_TYPES,
  type ChatBlock,
} from './dashboardAssistantSafetyGuard.ts';
import { isHydratedBlock } from './dashboardAssistantVisuals.ts';

export const UNFORMATTED_ANSWER_FALLBACK =
  "I couldn't finish that answer. Try asking again, or narrow it to one question.";

export const CONTINUE_REST_ACTION = {
  label: 'Continue with the rest',
  prompt: 'Continue with the rest of that answer.',
} as const;

/** The text a host reads in these blocks, for `content_text`. */
export function textOfBlocks(blocks: ChatBlock[]): string {
  return blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n\n');
}

export type ShapeCandidateInput = {
  /** Raw model blocks (may be empty; a text fallback is synthesized then). */
  modelBlocks: unknown[];
  /** Model's free-text draft, used when it produced no blocks. */
  draftText?: string | null;
  /** Tool results gathered this turn (same array the grounding text is built from). */
  toolResults: unknown[];
  /** Serialized grounding text numbers/urls must trace back to. */
  groundingText: string;
  userMessage: string;
  attachedContext?: AttachedContextItem[];
  /** Loaded attached-template copy, used as a deterministic answer when the model returns nothing. */
  attachedTemplateText?: string | null;
};

export type ShapeCandidateResult = {
  blocks: ChatBlock[];
  grounded: boolean;
  groundingReason: string | null;
  rejectedCount: number;
};

/** Only the server builds these: they say what was done or is waiting for the host, or they carry
 * numbers from a tool result that the model has no fields for. */
const SERVER_BLOCKS: ReadonlySet<unknown> = new Set([
  'action_confirmation',
  'action_plan',
  'activity_timeline',
  'task_plan',
  'stepper',
  'chart',
  'calendar',
]);

/** Blocks whose fields the sanitizer passes on as they are: a wrong one would break the chat. */
const PASSED_ON: ReadonlySet<unknown> = new Set([
  'booking_card',
  'stat_list',
  'link_list',
  'file_list',
  'timeline',
  'entity_card',
  'carousel',
  'kpi',
  'comparison',
  'checklist',
  'callout',
]);
const LISTS: ReadonlySet<string> = new Set(['items', 'rows', 'facts', 'actions', 'links', 'files']);
const GROUPS: ReadonlySet<string> = new Set(['badge', 'delta']);
const TEXTS: ReadonlySet<string> = new Set([
  'title',
  'label',
  'value',
  'text',
  'status',
  'href',
  'url',
  'prompt',
]);

/** What each row of a card must say. The model's schema has other row fields, so a card it fills in by
 * that schema can come out as an empty table. */
const ROW_TEXTS: ReadonlyMap<unknown, readonly string[]> = new Map([
  ['comparison', ['label', 'before', 'after']],
  ['carousel', ['title']],
  ['timeline', ['label']],
  ['checklist', ['label']],
]);

function hasRowTexts(block: unknown): boolean {
  const { type, rows, items } = block as Record<string, Array<Record<string, unknown>> | undefined>;
  const needed = ROW_TEXTS.get(type) ?? [];
  return (rows ?? items ?? []).every((row) =>
    needed.every((name) => String(row[name] ?? '').trim())
  );
}

/** Fields only the server sets: `hydrated` spares a card the grounding check, and the browser loads a
 * picture at once. */
const SERVER_FIELDS: ReadonlySet<string> = new Set(['hydrated', 'imageUrl']);

/** A table's rows are keyed by column name, so its cells stay as they are. */
function withoutServerFields(block: unknown): { type?: unknown } {
  const { type } = (block ?? {}) as { type?: unknown };
  if (type === 'data_table') {
    const { hydrated: _hydrated, ...table } = block as { hydrated?: unknown };
    return table;
  }
  return JSON.parse(
    JSON.stringify(block, (name, value) => (SERVER_FIELDS.has(name) ? undefined : value))
  );
}

const isTextList = (value: unknown): boolean =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

/** A card or a row in one: every field is a plain value, except the lists and groups cards have. */
function isDrawable(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  return Object.entries(entry).every(([name, value]) => {
    if (value === null || value === undefined) return true;
    if (LISTS.has(name)) return Array.isArray(value) && value.every(isDrawable);
    if (GROUPS.has(name)) return isDrawable(value);
    if (TEXTS.has(name)) return typeof value === 'string';
    if (name === 'columns') return isTextList(value);
    if (Array.isArray(value)) return value.every((v) => typeof v !== 'object');
    return typeof value !== 'object';
  });
}

/** A model can write an unknown block, or one with missing or wrong fields. That block goes, not the
 * whole answer. */
function isReadableBlock(block: unknown): boolean {
  const { type, title } = (block ?? {}) as { type?: unknown; title?: unknown };
  if (type !== 'visual' && !KNOWN_BLOCK_TYPES.has(type as ChatBlock['type'])) return false;
  if (typeof (title ?? '') !== 'string') return false;
  const { phoneColumns = [] } = (block ?? {}) as { phoneColumns?: unknown };
  if (!isTextList(phoneColumns)) return false;
  if (PASSED_ON.has(type) && !(isDrawable(block) && hasRowTexts(block))) return false;
  try {
    sanitizeAssistantChatBlocks([block as ChatBlock]);
    return true;
  } catch {
    return false;
  }
}

/** Stage 1: sanitize → hydrate from tools → drop ungrounded blocks → sanitize → never empty. */
export function shapeCandidateBlocks(input: ShapeCandidateInput): ShapeCandidateResult {
  const draft = (input.draftText ?? '').trim();
  const written = input.modelBlocks
    .map(withoutServerFields)
    .filter((block) => isReadableBlock(block) && !SERVER_BLOCKS.has(block.type))
    // Only the submit handler marks a form as sent.
    .map((block) => (block.type === 'dynamic_form' ? { ...block, status: 'pending' } : block));
  const seed: unknown[] =
    written.length > 0 ? written : draft ? [{ type: 'text', text: draft }] : [];

  const hydrated = hydrateAssistantBlocksFromTools(
    sanitizeAssistantChatBlocks(seed as ChatBlock[]),
    input.toolResults,
    input.userMessage,
    { attachedContext: input.attachedContext ?? [], rawModelBlocks: seed }
  );
  // A `visual` hint whose card was built has done its work. Left in, it would count as an ungrounded
  // block and send the answer to the model safety check, as a hint without a card still does.
  const isUsedHint = (block: { type: string; kind?: unknown }) =>
    block.type === 'visual' &&
    hydrated.some((card) => card.type === block.kind && isHydratedBlock(card));
  const candidate = hydrated.filter(
    (block) =>
      !isUsedHint(block) &&
      (block.type !== 'text' ||
        !/i couldn't generate a response\.?/i.test((block as { text?: string }).text ?? ''))
  );

  const grounded = assertBlocksGrounded(candidate, input.groundingText);
  const safe = sanitizeAssistantChatBlocks(
    grounded.ok ? candidate : candidate.filter((_, i) => !grounded.rejectedIndexes.includes(i))
  );
  if (safe.length === 0) {
    const templateText = (input.attachedTemplateText ?? '').trim();
    const toolSummary = templateText ? null : summarizeGatheredToolResults(input.toolResults);
    safe.push({
      type: 'text',
      text: humanizeStatusCodesInText(
        templateText || draft || toolSummary || UNFORMATTED_ANSWER_FALLBACK
      ),
    });
    if (!draft && !templateText) {
      safe.push({ type: 'quick_actions', actions: [{ ...CONTINUE_REST_ACTION }] });
    }
  } else {
    // The model sometimes emits the old dead-end line even when the attached template or a
    // template tool result has the actual copy. Replace the line instead of showing it.
    const templateText = (input.attachedTemplateText ?? '').trim();
    const toolSummary = templateText ? null : summarizeGatheredToolResults(input.toolResults);
    const answer = templateText || toolSummary;
    const deadEndOnly =
      Boolean(answer) &&
      safe.every((block) =>
        block.type === 'text'
          ? /which listing or dates|couldn't finish that answer/i.test(block.text ?? '')
          : block.type === 'quick_actions'
      );
    if (deadEndOnly && answer) {
      const kept = safe.filter((block) => block.type !== 'text' && block.type !== 'quick_actions');
      safe.length = 0;
      safe.push({ type: 'text', text: humanizeStatusCodesInText(answer) }, ...kept);
    }
  }
  return {
    blocks: safe,
    grounded: grounded.ok,
    groundingReason: grounded.reason,
    rejectedCount: grounded.rejectedIndexes.length,
  };
}

export type FinalizeResponseInput = {
  blocks: ChatBlock[];
  toolResults: unknown[];
  userMessage: string;
  attachedContext?: AttachedContextItem[];
  journeyIntroText?: string | null;
  executedToolNames?: string[];
};

/** Stage 2: journey stepper nesting + guidance, then host-display finalization. */
export function finalizeResponseBlocks(input: FinalizeResponseInput): ChatBlock[] {
  const attached = input.attachedContext ?? [];
  return finalizeAssistantBlocksForHost(
    wrapBlocksWithJourneyGuidance(
      nestBookingJourneyStepper(input.blocks, input.toolResults, attached),
      input.toolResults,
      { introText: input.journeyIntroText ?? null, userMessage: input.userMessage }
    ),
    input.toolResults,
    attached,
    { userMessage: input.userMessage, executedToolNames: input.executedToolNames }
  );
}

/**
 * Skip the extra Gemini structured-synth call when hydrators already have something
 * to work with: `respond_with_blocks`, tool JSON, or a model draft. The fallback
 * `generateStructuredViaTool` stays only for the empty no-tools no-text case.
 */
export function canSkipStructuredSynth(input: {
  hasInlineBlocks: boolean;
  hasToolResults: boolean;
  hasDraftText: boolean;
}): boolean {
  return input.hasInlineBlocks || input.hasToolResults || input.hasDraftText;
}

/** Convenience for offline evals: full deterministic pipeline with no guard in between. */
export function shapeAndFinalizeForEval(input: ShapeCandidateInput): ChatBlock[] {
  const shaped = shapeCandidateBlocks(input);
  return finalizeResponseBlocks({
    blocks: shaped.blocks,
    toolResults: input.toolResults,
    userMessage: input.userMessage,
    attachedContext: input.attachedContext,
  });
}

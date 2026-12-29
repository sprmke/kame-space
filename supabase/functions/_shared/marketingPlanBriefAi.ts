/**
 * Marketing Planner AI briefs.
 *
 * Additive only: the scheduler has already decided the dates, times, formats and
 * channels. The model writes the words for those items. Any failure (no keys, quota,
 * kill switch, invalid output, guard rejection) leaves the rules copy in place, so a
 * plan is never blocked by AI.
 */

import { z } from 'zod';

import { generateStructured, type LlmBilling } from './ai/llmClient.ts';
import {
  buildMarketingPlanBriefPrompt,
  MARKETING_PLAN_BRIEF_PROMPT,
  MARKETING_PLAN_BRIEF_SCHEMA,
  PROPERTY_NAME_PLACEHOLDER,
} from './ai/prompts/marketingPlanBrief.ts';
import { assertOrgAndPropertyAiQuota } from './aiUsageService.ts';
import { describeClaims, type PlannerClaims } from './marketingClaims.ts';
import { guardPlanBriefs, type GuardedItemCopy } from './marketingPlanGuard.ts';

export const PLAN_BRIEF_FEATURE = 'marketing_plan_brief' as const;

export type PlanBriefItemInput = {
  key: string;
  opportunityType: string;
  format: string;
  channel: string;
  evidence: string;
  claims: PlannerClaims;
};

export type PlanBriefCopy = {
  title: string;
  hook: string;
  message: string;
  cta: string;
};

export type PlanBriefAiResult = {
  /** Empty when the property name does not fit in it. */
  summary: string;
  /** Keyed by item key. Items missing here keep their rules copy. */
  copies: Map<string, PlanBriefCopy>;
  creditsConsumed: number;
  rejected: number;
  /** Model that answered (the chain may move past the first provider). */
  model: string;
};

const ResponseSchema = z
  .object({
    summary: z.string(),
    items: z
      .array(
        z
          .object({
            itemKey: z.string(),
            title: z.string(),
            hook: z.string(),
            message: z.string(),
            cta: z.string(),
          })
          .passthrough()
      )
      .max(40),
  })
  .passthrough();

function clamp(value: string, max: number): string {
  return value.trim().slice(0, max);
}

const COPY_MAX = { title: 40, hook: 80, message: 160, cta: 40 } as const;

function clampCopy(itemKey: string, copy: PlanBriefCopy): GuardedItemCopy {
  return {
    itemKey,
    title: clamp(copy.title, COPY_MAX.title),
    hook: clamp(copy.hook, COPY_MAX.hook),
    message: clamp(copy.message, COPY_MAX.message),
    cta: clamp(copy.cta, COPY_MAX.cta),
  };
}

/** The placeholder as a word of its own, not joined to a number, price or night count. */
const NAME_SLOT = new RegExp(
  [
    '(?<=^|[\\s("\'“‘])',
    '(?<!(?:[\\p{N}\\p{Sc}]|\\bphp)\\s*(?:(?:to|and|[-–—])\\s*)?)',
    PROPERTY_NAME_PLACEHOLDER.replace(/[[\]]/g, '\\$&'),
    '(?=$|[\\s.,!?:;)"\'”’])',
    '(?![.,:]\\p{N}|\\s+(?:nights?|dates?|slots?|pesos?|percent|off)\\b|\\s+%)',
  ].join(''),
  'giu'
);

/**
 * Put the real name into copy the guard has already checked. Null when a placeholder is
 * malformed or would join a claim ("[property]-night stays"), or the result is too long.
 */
function insertPropertyName(text: string, propertyName: string, max: number): string | null {
  const name = propertyName.trim();
  if (/[[\]{}]/.test(text.replace(NAME_SLOT, ''))) return null;
  const named = text.replace(NAME_SLOT, () => name);
  if (named !== text && !name) return null;
  return named.length <= max ? named : null;
}

/** Copy ready to save, or null so the item keeps its rules copy. */
function finishCopy(copy: GuardedItemCopy, propertyName: string): PlanBriefCopy | null {
  const title = insertPropertyName(copy.title ?? '', propertyName, COPY_MAX.title);
  const hook = insertPropertyName(copy.hook ?? '', propertyName, COPY_MAX.hook);
  const message = insertPropertyName(copy.message ?? '', propertyName, COPY_MAX.message);
  const cta = insertPropertyName(copy.cta ?? '', propertyName, COPY_MAX.cta);
  return title && hook && message && cta ? { title, hook, message, cta } : null;
}

type PlanBriefDraftInput = {
  propertyName: string;
  area: string | null;
  amenities: readonly string[];
  language: 'en' | 'fil' | 'taglish';
  tone: 'warm' | 'playful' | 'premium';
  horizonEnd: string;
  items: readonly PlanBriefItemInput[];
};

/**
 * Run the AI pass over a plan skeleton. Returns null when AI is unavailable, so the
 * caller simply keeps rules copy.
 */
export async function maybeDraftPlanBriefs(
  input: PlanBriefDraftInput & {
    organizationId: string;
    propertyId: string;
    actorType: 'staff' | 'system';
  }
): Promise<PlanBriefAiResult | null> {
  if (input.items.length === 0) return null;

  try {
    await assertOrgAndPropertyAiQuota(input.organizationId, input.propertyId, PLAN_BRIEF_FEATURE);
  } catch {
    return null;
  }

  try {
    return await draftPlanBriefs(input, {
      organizationId: input.organizationId,
      propertyId: input.propertyId,
      actorType: input.actorType,
      quotaChecked: true,
    });
  } catch (err) {
    console.warn('[marketingPlanBriefAi] AI pass failed:', (err as Error).message);
    return null;
  }
}

/** The model call and fact guard, after the caller has checked quota. Throws on AI failure. */
export async function draftPlanBriefs(
  input: PlanBriefDraftInput,
  billing: LlmBilling
): Promise<PlanBriefAiResult> {
  // Planner keys carry a date after a colon (`weekend_open:2026-11-13`), which models shorten,
  // so the model sees `item1`, `item2`, ... and accepted copies are mapped back (#885).
  const itemById = new Map(input.items.map((item, i) => [`item${i + 1}`, item]));
  const { system, user, sentKeys } = buildMarketingPlanBriefPrompt({
    propertyNameLength: input.propertyName.trim().length,
    area: input.area,
    amenities: input.amenities,
    language: input.language,
    tone: input.tone,
    horizonEnd: input.horizonEnd,
    items: [...itemById].map(([id, item]) => ({
      key: id,
      opportunityType: item.opportunityType,
      format: item.format,
      channel: item.channel,
      evidence: item.evidence,
      claimsSummary: describeClaims(item.claims).join(' '),
    })),
  });

  const result = await generateStructured({
    feature: PLAN_BRIEF_FEATURE,
    prompt: MARKETING_PLAN_BRIEF_PROMPT,
    system,
    user,
    temperature: 0.5,
    schema: ResponseSchema,
    jsonSchema: MARKETING_PLAN_BRIEF_SCHEMA as unknown as Record<string, unknown>,
    billing,
  });

  // Only ids the model was shown: a long plan does not fit in the prompt.
  const claimsById = new Map(sentKeys.map((id) => [id, itemById.get(id)!.claims]));
  const guarded = guardPlanBriefs(
    result.data.items.map((item) => clampCopy(item.itemKey, item)),
    claimsById
  );
  let rejected = guarded.rejected.length;
  const accepted = new Map<string, PlanBriefCopy>();
  for (const copy of guarded.accepted) {
    const item = itemById.get(copy.itemKey);
    const finished = finishCopy(copy, input.propertyName);
    if (item && finished) accepted.set(item.key, finished);
    else rejected += 1;
  }

  return {
    summary: insertPropertyName(clamp(result.data.summary, 200), input.propertyName, 200) ?? '',
    copies: accepted,
    creditsConsumed: result.creditsConsumed,
    rejected,
    model: result.model,
  };
}

export const REFRESH_INSTRUCTIONS = ['shorter', 'playful', 'taglish'] as const;
export type RefreshInstruction = (typeof REFRESH_INSTRUCTIONS)[number];

const INSTRUCTION_RULE: Record<RefreshInstruction, string> = {
  shorter: 'Rewrite it 30% shorter. Keep every fact.',
  playful: 'Rewrite it in a warmer, lighter voice. Keep every fact.',
  taglish: 'Rewrite it in natural Taglish. Keep every fact.',
};

type PlanBriefRewriteInput = {
  propertyName: string;
  amenities: readonly string[];
  language: 'en' | 'fil' | 'taglish';
  claim: PlannerClaims;
  itemKey: string;
  title: string;
  evidence: string;
  instruction: RefreshInstruction;
};

type PlanBriefRewrite = { copy: PlanBriefCopy; creditsConsumed: number };

/**
 * Rewrite one item's copy on request. Same guard as the batch pass: an invented number
 * or month returns null and the stored copy stays.
 */
export async function maybeRefreshPlanBrief(
  input: PlanBriefRewriteInput & {
    organizationId: string;
    propertyId: string;
    actorType: 'staff' | 'system';
  }
): Promise<PlanBriefRewrite | null> {
  try {
    await assertOrgAndPropertyAiQuota(input.organizationId, input.propertyId, PLAN_BRIEF_FEATURE);
  } catch {
    return null;
  }

  try {
    return await rewritePlanBrief(input, {
      organizationId: input.organizationId,
      propertyId: input.propertyId,
      actorType: input.actorType,
      quotaChecked: true,
    });
  } catch (err) {
    console.warn('[marketingPlanBriefAi] refresh failed:', (err as Error).message);
    return null;
  }
}

/** The model call and fact guard, after the caller has checked quota. Throws on AI failure. */
export async function rewritePlanBrief(
  input: PlanBriefRewriteInput,
  billing: LlmBilling
): Promise<PlanBriefRewrite | null> {
  const name = input.propertyName.trim();
  // The stored title may already hold the name.
  const title = name ? input.title.replaceAll(name, PROPERTY_NAME_PLACEHOLDER) : input.title;
  const { system, user } = buildMarketingPlanBriefPrompt({
    propertyNameLength: name.length,
    area: null,
    amenities: input.amenities,
    language: input.instruction === 'taglish' ? 'taglish' : input.language,
    tone: input.instruction === 'playful' ? 'playful' : 'warm',
    horizonEnd: '',
    items: [
      {
        key: input.itemKey,
        opportunityType: 'refresh',
        format: 'post',
        channel: 'facebook_page',
        evidence: `${input.evidence} Existing title: ${title}. ${INSTRUCTION_RULE[input.instruction]}`,
        claimsSummary: describeClaims(input.claim).join(' '),
      },
    ],
  });

  const result = await generateStructured({
    feature: PLAN_BRIEF_FEATURE,
    prompt: MARKETING_PLAN_BRIEF_PROMPT,
    system,
    user,
    temperature: 0.6,
    schema: ResponseSchema,
    jsonSchema: MARKETING_PLAN_BRIEF_SCHEMA as unknown as Record<string, unknown>,
    billing,
  });

  const first = result.data.items[0];
  if (!first) return null;

  const guarded = guardPlanBriefs(
    [clampCopy(input.itemKey, first)],
    new Map([[input.itemKey, input.claim]])
  );
  const accepted = guarded.accepted[0];
  const copy = accepted ? finishCopy(accepted, input.propertyName) : null;
  return copy ? { copy, creditsConsumed: result.creditsConsumed } : null;
}

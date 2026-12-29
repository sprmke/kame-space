/**
 * Marketing Planner brief prompt and response schema.
 *
 * The scheduler owns dates, times, channels and formats. The model only writes words for
 * the items it is given. Prompt id and version are recorded on every generated plan.
 */

import { guardPlanCopy } from '../../marketingPlanGuard.ts';
import { definePrompt } from '../prompt.ts';
import { UNTRUSTED_DATA_RULE, wrapUntrusted } from '../untrusted.ts';

export const MARKETING_PLAN_BRIEF_PROMPT = definePrompt({
  id: 'marketing_plan_brief',
  version: '2026-12-29.1',
});

export const MARKETING_PLAN_BRIEF_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          itemKey: { type: 'STRING' },
          title: { type: 'STRING' },
          hook: { type: 'STRING' },
          message: { type: 'STRING' },
          cta: { type: 'STRING' },
        },
        required: ['itemKey', 'title', 'hook', 'message', 'cta'],
      },
    },
  },
  required: ['summary', 'items'],
} as const;

export type PlanBriefPromptItem = {
  key: string;
  opportunityType: string;
  format: string;
  channel: string;
  evidence: string;
  claimsSummary: string;
};

export type PlanBriefPromptInput = {
  propertyName: string;
  area: string | null;
  amenities: readonly string[];
  language: 'en' | 'fil' | 'taglish';
  tone: 'warm' | 'playful' | 'premium';
  horizonEnd: string;
  items: readonly PlanBriefPromptItem[];
};

const LANGUAGE_RULE: Record<PlanBriefPromptInput['language'], string> = {
  en: 'Write in English.',
  fil: 'Write in Filipino. Keep sentences short and natural.',
  taglish:
    'Write in Taglish: mostly English with natural Filipino words where a host would use them.',
};

/**
 * A name with a digit or a month ("Azure North 1204", "May Residences") would fail the fact guard
 * in every item that uses it, so the model is not given it (#900).
 */
function nameForModel(propertyName: string): string | null {
  const fails = /\p{N}/u.test(propertyName) || guardPlanCopy(propertyName, {}).length > 0;
  return fails ? null : propertyName;
}

/** A stored title that goes back to the model, without a name the model is not given. */
export function titleForModel(title: string, propertyName: string): string {
  if (nameForModel(propertyName) || !propertyName.trim()) return title;
  const words = propertyName.normalize('NFC').trim().split(/\s+/);
  const name = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return title
    .normalize('NFC')
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`, 'giu'), 'our place');
}

const PLAN_ITEMS_MAX_CHARS = 6_000;

export function buildMarketingPlanBriefPrompt(input: PlanBriefPromptInput): {
  system: string;
  user: string;
  /** Keys of the items in the prompt; a long plan does not fit. */
  sentKeys: string[];
} {
  const name = nameForModel(input.propertyName);
  const system = [
    'You write social captions for one short-term rental property.',
    'You are given a finished plan: the dates and times are already decided and are NOT yours to change.',
    'Return ONLY JSON matching the schema.',
    'Rules:',
    '- One entry per item, same itemKey, no new keys. You may drop an item but never add one.',
    '- Never invent a date, a month, a price, a rating, a review count or an amenity.',
    '- Only numbers and months that appear in that item claims can appear in its copy.',
    '- hook: the first line, at most 8 words. title: at most 40 characters.',
    '- message: one sentence, at most 160 characters. cta: 2 to 5 words.',
    name ? null : '- Do not name the property. Say "our place" or "here" instead.',
    '- Instagram hashtags are not your job; leave them out.',
    '- summary: one plain sentence about the whole plan, at most 200 characters.',
    '- No em dash. No hype words (seamless, robust, unlock, elevate, delight).',
    `- ${LANGUAGE_RULE[input.language]}`,
    `- Tone: ${input.tone}.`,
    `- ${UNTRUSTED_DATA_RULE}`,
  ]
    .filter(Boolean)
    .join('\n');

  const itemLines: string[] = [];
  const sentKeys: string[] = [];
  let itemChars = 0;
  for (const item of input.items) {
    const line = [
      `- itemKey=${item.key} | ${item.opportunityType} | ${item.format} on ${item.channel}`,
      `  why: ${item.evidence}`,
      `  claims: ${item.claimsSummary || 'none'}`,
    ].join('\n');
    itemChars += line.length + (itemLines.length > 0 ? 1 : 0);
    // The first item always goes in, so a single-item rewrite is never empty.
    if (itemLines.length > 0 && itemChars > PLAN_ITEMS_MAX_CHARS) break;
    itemLines.push(line);
    sentKeys.push(item.key);
  }

  const facts = [
    name ? `Property: ${name}` : null,
    input.area ? `Area: ${input.area}` : null,
    input.amenities.length > 0
      ? `Amenities: ${input.amenities.slice(0, 20).join(', ')}`
      : 'Amenities: none recorded',
    `Plan horizon ends ${input.horizonEnd}.`,
  ]
    .filter(Boolean)
    .join('\n');

  const user = [
    wrapUntrusted('property_facts', facts, 1_200),
    wrapUntrusted('plan_items', itemLines.join('\n'), PLAN_ITEMS_MAX_CHARS),
    'Emit one JSON object.',
  ].join('\n\n');

  return { system, user, sentKeys };
}

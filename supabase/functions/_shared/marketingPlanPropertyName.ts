/**
 * The property's name in AI plan copy.
 *
 * A name can hold numbers ("Azure North 1204"), so the model and the fact guard only see
 * `[property]`. The real name goes in after the copy has passed the guard (#1046).
 *
 * Pure: no clock, no DB, no network.
 */

import { PROPERTY_NAME_PLACEHOLDER } from './ai/prompts/marketingPlanBrief.ts';

const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
/** What a number in the copy can count or price, in English and Filipino. */
const UNIT =
  'nights?|nightly|dates?|slots?|days?|weeks?|gabi|araw|petsa|linggo|pesos?|piso|php|percent|off|pax';

const CLAIM_WORD = new RegExp(`^(?:${MONTH}|${UNIT}|p|rs)$`, 'i');
/** "From 500" is a price, not a name. */
const PRICE_LEAD = /^(?:from|only|just|for|at|to|under|save|sale|rates?|prices?)$/i;

/**
 * The name when it can only be read as a name, or null. It has to start with a plain word, so a
 * number in it never stands alone ("Casa 17", not "1204" or "500 Staycation"), and hold no month,
 * unit or currency. With null the model is told not to name the property.
 */
export function nameForCopy(propertyName: string): string | null {
  const name = propertyName.trim();
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0 || /\p{N}/u.test(words[0]) || PRICE_LEAD.test(words[0])) return null;
  if (/[\p{Sc}%]/u.test(name) || words.some((word) => CLAIM_WORD.test(word))) return null;
  return name;
}

/** The placeholder as a word of its own. */
const SLOT = [
  '(?<=^|[\\s("\'“‘])',
  PROPERTY_NAME_PLACEHOLDER.replace(/[[\]]/g, '\\$&'),
  '(?=$|[\\s.,!?:;)"\'”’])(?![.,:]\\p{N})',
].join('');

/**
 * What may follow a name that ends in a number. Only plain continuations are listed, because a
 * missed one costs an item its AI copy, while a wrong one makes a claim ("Casa 7 until 9").
 */
const AFTER_NUMBER = [
  '(?=["”)]*(?:$',
  '|[.!?]+(?![\\p{L}\\p{N}])',
  `|(?:[,:;]|['’]s)\\s+(?!(?:per|a|${UNIT}|${MONTH})\\b)\\p{L}`,
  '|\\s+(?:on|in|this|with|for|during|while|when|where|is|has|sa|para|ngayong|nitong|habang|kasama|covering|highlighting|featuring|offering)\\b',
  `|\\s+(?:and|at|to)\\s+(?!(?:${UNIT}|${MONTH}|rs)\\b|\\p{L}*\\p{N})\\p{L}))`,
].join('');

/** The placeholder, or something that looks like a broken one. */
const PLACEHOLDER_LIKE = /[[{<][^\]}>]*(?:prop|name)|(?:property|name)\s*[\]}>]/i;

export function mentionsPlaceholder(text: string): boolean {
  return PLACEHOLDER_LIKE.test(text);
}

/**
 * Put the name into copy the guard has already checked. Null when the placeholder is broken,
 * would read as part of a claim, or leaves the text over `max` characters.
 */
export function insertPropertyName(text: string, name: string | null, max: number): string | null {
  if (!mentionsPlaceholder(text)) return text.length <= max ? text : null;
  if (!name) return null;
  const slot = new RegExp(/\p{N}\S*$/u.test(name) ? SLOT + AFTER_NUMBER : SLOT, 'giu');
  if (mentionsPlaceholder(text.replace(slot, ''))) return null;
  const named = text.replace(slot, () => name);
  return named.length <= max ? named : null;
}

/** Swap the name for the placeholder in stored copy that goes back to the model. */
export function hidePropertyName(text: string, name: string | null): string {
  if (!name) return text;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(
    new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu'),
    () => PROPERTY_NAME_PLACEHOLDER
  );
}

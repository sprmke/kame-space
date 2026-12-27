/**
 * Fields an agent token never receives, whatever the dashboard shows: identity documents and
 * what was read from them, bank and refund accounts, receipts, door codes, access links and
 * settings blobs. Matched on field names so a new column of the same kind is covered too.
 */

const HIDDEN_FIELD = new RegExp(
  [
    'token',
    'secret',
    'password',
    'passcode',
    'encrypted',
    'api_key',
    '(access|door|gate|lock|entry)_code',
    'wifi',
    'valid_id',
    'identity',
    'passport',
    'account_(name|number)',
    '(^|_)bank($|_)',
    'receipt',
    'pdf_url',
    'endorsement_url',
    'endorsement_email',
    'vaccination_url',
    'pet_image',
    'essentials_override',
    'external_raw',
    'request_payload',
    'template_snapshot',
    '^settings$',
    '^ip_prefix$',
    '^user_agent$',
    '^refund_reference$',
    '^sd_refund_(method|cash_pickup_note)$',
  ].join('|')
);

/** Attachments keep their kind and name; the file itself can be a photo of an ID. */
const ATTACHMENT_FIELDS = new Set(['kind', 'type', 'name', 'mime_type', 'size']);

const snakeCase = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

export function isHiddenFromAgents(field: string): boolean {
  return HIDDEN_FIELD.test(snakeCase(field));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function redactAttachment(value: unknown): unknown {
  if (!isRecord(value)) return null;
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => ATTACHMENT_FIELDS.has(snakeCase(key)))
  );
}

/** A copy of a JSON value without the hidden fields. */
export function redactForAgent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactForAgent);
  if (!isRecord(value)) return value;

  // Activity log diffs name the column in a value: { field, from, to }.
  if (typeof value.field === 'string' && isHiddenFromAgents(value.field)) {
    return { field: value.field };
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isHiddenFromAgents(key)) continue;
    out[key] =
      key === 'attachments' && Array.isArray(entry)
        ? entry.map(redactAttachment)
        : redactForAgent(entry);
  }
  return out;
}

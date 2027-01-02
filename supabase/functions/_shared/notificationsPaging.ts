/** Keyset paging for `notifications-list`: a `<created_at>|<id>` cursor keeps rows that share a timestamp. */

export const NOTIFICATION_CURSOR_SEPARATOR = '|';

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export type NotificationCursorRow = { id: string; created_at: string };

export type NotificationCursor = {
  id: string;
  createdAt: string;
  legacy?: boolean;
};

export function encodeNotificationCursor(row: NotificationCursorRow): string {
  return `${row.created_at}${NOTIFICATION_CURSOR_SEPARATOR}${row.id}`;
}

export function decodeNotificationCursor(
  raw: string | null | undefined
): NotificationCursor | null {
  const value = raw?.trim();
  if (!value) return null;

  const separator = value.indexOf(NOTIFICATION_CURSOR_SEPARATOR);
  if (separator === -1) {
    return ISO_RE.test(value) ? { id: '', createdAt: value, legacy: true } : null;
  }

  const createdAt = value.slice(0, separator);
  const id = value.slice(separator + 1).trim();
  if (!ISO_RE.test(createdAt) || !ID_RE.test(id)) return null;
  return { id, createdAt };
}

type InboxRow = {
  type: string;
  conversation_id: string | null;
};

export function collapseInboxRows<T extends InboxRow>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    if (row.type === 'inbox_new_message' && row.conversation_id) {
      if (seen.has(row.conversation_id)) continue;
      seen.add(row.conversation_id);
    }
    result.push(row);
  }
  return result;
}

export type NotificationPage<T extends NotificationCursorRow & InboxRow> = {
  rows: T[];
  nextCursor: string | null;
  rawRows: T[];
  fetched: number;
};

export type FillNotificationPageOptions<T extends NotificationCursorRow & InboxRow> = {
  limit: number;
  fetch: (cursor: string | null, limit: number) => Promise<T[]>;
  initialCursor?: string | null;
  maxBatches?: number;
};

export async function fillNotificationPage<T extends NotificationCursorRow & InboxRow>(
  options: FillNotificationPageOptions<T>
): Promise<NotificationPage<T>> {
  const limit = Math.max(1, Math.floor(options.limit));
  const maxBatches = Math.max(1, Math.floor(options.maxBatches ?? 4));

  let cursor = options.initialCursor ?? null;
  let fetched = 0;
  let exhausted = false;
  const collected: T[] = [];

  for (let batch = 0; batch < maxBatches; batch += 1) {
    const rows = await options.fetch(cursor, limit);
    fetched += rows.length;

    if (rows.length === 0) {
      exhausted = true;
      break;
    }

    collected.push(...rows);
    cursor = encodeNotificationCursor(rows[rows.length - 1]!);

    if (rows.length < limit) {
      exhausted = true;
      break;
    }

    if (collapseInboxRows(collected).length >= limit) break;
  }

  const collapsed = collapseInboxRows(collected);
  const rows = collapsed.slice(0, limit);
  const last = rows[rows.length - 1] ?? null;

  let nextCursor: string | null = null;
  if (last && collapsed.length > limit) nextCursor = encodeNotificationCursor(last);
  else if (last && !exhausted) nextCursor = cursor;

  return { rows, nextCursor, rawRows: collected, fetched };
}

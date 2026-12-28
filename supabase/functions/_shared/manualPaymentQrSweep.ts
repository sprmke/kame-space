/**
 * Removes payee QR images (`qr/` in the manual payments bucket) that no saved account uses
 * (issue #908). A file must be a day old first, so a QR uploaded in a dialog that is still open
 * is not removed by another admin's save.
 */

export const QR_ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const QR_FOLDER = 'qr';
const LIST_LIMIT = 1000;

type ListedFile = { name: string; created_at?: string | null };

type QrBucket = {
  list: (
    path: string,
    options: { limit: number }
  ) => Promise<{ data: ListedFile[] | null; error: unknown }>;
  remove: (paths: string[]) => Promise<{ error: unknown }>;
};

export function unusedQrPaths(files: ListedFile[], keep: Set<string>, now: number): string[] {
  return files
    .filter((file) => {
      const created = file.created_at ? Date.parse(file.created_at) : NaN;
      return Number.isFinite(created) && now - created >= QR_ORPHAN_MIN_AGE_MS;
    })
    .map((file) => `${QR_FOLDER}/${file.name}`)
    .filter((path) => !keep.has(path));
}

/** Returns how many files were removed. */
export async function sweepUnusedQrFiles(
  bucket: QrBucket,
  savedQrPaths: string[],
  now = Date.now()
): Promise<number> {
  const { data, error } = await bucket.list(QR_FOLDER, { limit: LIST_LIMIT });
  if (error) throw error;
  const stale = unusedQrPaths(data ?? [], new Set(savedQrPaths), now);
  if (stale.length === 0) return 0;
  const { error: removeError } = await bucket.remove(stale);
  if (removeError) throw removeError;
  return stale.length;
}

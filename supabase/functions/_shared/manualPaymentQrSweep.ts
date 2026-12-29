/**
 * Removes payee QR images (`qr/` in the manual payments bucket) that no saved account uses
 * (issue #908). Only `platform-payment-settings` writes under `qr/`, for the platform payee
 * accounts. A file must be a day old first, so a QR uploaded in a dialog that is still open
 * is not removed by another admin's save. The saved paths are read right before the delete,
 * so a save that lands while the folder is listed still keeps its QR.
 */

export const QR_ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const QR_FOLDER = 'qr';
const PAGE_SIZE = 1000;

type ListedFile = { name: string; created_at?: string | null };

type QrBucket = {
  list: (
    path: string,
    options: { limit: number; offset: number; sortBy: { column: string; order: string } }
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

export async function listQrFiles(bucket: QrBucket): Promise<ListedFile[]> {
  const files: ListedFile[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await bucket.list(QR_FOLDER, {
      limit: PAGE_SIZE,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) throw error;
    files.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return files;
  }
}

/** `qrPath` strings from a raw accounts array, without validating the rest of each entry. */
export function rawQrPaths(accounts: unknown): string[] {
  if (!Array.isArray(accounts)) return [];
  return accounts.flatMap((account) => {
    const path = (account as { qrPath?: unknown } | null)?.qrPath;
    return typeof path === 'string' && path ? [path] : [];
  });
}

/** QR paths the accounts point at that are not in the listed files. */
export function missingQrPaths(accounts: unknown, files: ListedFile[]): string[] {
  const present = new Set(files.map((file) => `${QR_FOLDER}/${file.name}`));
  return rawQrPaths(accounts).filter((path) => !present.has(path));
}

/** Returns how many files were removed. */
export async function sweepUnusedQrFiles(
  bucket: QrBucket,
  loadSavedQrPaths: () => Promise<string[]>,
  now = Date.now()
): Promise<number> {
  const files = await listQrFiles(bucket);
  if (unusedQrPaths(files, new Set(), now).length === 0) return 0;
  const stale = unusedQrPaths(files, new Set(await loadSavedQrPaths()), now);
  for (let start = 0; start < stale.length; start += PAGE_SIZE) {
    const { error } = await bucket.remove(stale.slice(start, start + PAGE_SIZE));
    if (error) throw error;
  }
  return stale.length;
}

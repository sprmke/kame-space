import { onLoadError } from 'openpolotno/config';

import { collectDocumentImageUrls } from '@/features/dashboard/marketing/lib/polotno/documentImages';

/**
 * OpenPolotno draws a failed image as a red "Can not load the image..." block and
 * still exports it. This guard catches both kinds of failures:
 * - load errors reported through the config registry (timeouts and the demo bundle), and
 * - the actual workspace failure state: each document image must decode, and the
 *   mounted Konva workspace must not contain the error placeholder text.
 *
 * OpenPolotno bundles separate loader registries in `config.js` and
 * `canvas/workspace.js`, so listening to `onLoadError` alone misses image failures
 * drawn by the workspace. Failure labels look like
 * `image with id <id> url: <first 200 chars of src>`.
 */

export class PosterRenderError extends Error {
  readonly failedUrls: string[];

  constructor(failedUrls: string[]) {
    super(
      failedUrls.length === 1
        ? 'A photo could not be loaded, so the post was not drawn.'
        : 'Some photos could not be loaded, so the post was not drawn.'
    );
    this.name = 'PosterRenderError';
    this.failedUrls = failedUrls;
  }
}

type LoadFailure = { label: string; at: number };

const MAX_KEPT = 200;
const LABEL_URL_CHARS = 200;
let failures: LoadFailure[] = [];
let listening = false;

function ensureListening(): void {
  if (listening) return;
  listening = true;
  onLoadError((label: unknown) => {
    failures.push({ label: String(label ?? ''), at: Date.now() });
    if (failures.length > MAX_KEPT) failures = failures.slice(-MAX_KEPT);
  });
}

/** Which of `urls` appear in the recorded failure labels (labels cut each src at 200 chars). */
export function matchFailedUrls(labels: string[], urls: string[]): string[] {
  if (labels.length === 0) return [];
  return urls.filter((url) => {
    const short = url.slice(0, LABEL_URL_CHARS);
    return labels.some((label) => label.includes(short));
  });
}

export type ImageLoader = (url: string) => Promise<void>;

function defaultLoadImage(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image loading is unavailable'));
      return;
    }
    const image = new Image();
    image.crossOrigin = 'anonymous';
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      if (ok) resolve();
      else reject(new Error(`Image failed to load: ${url.slice(0, LABEL_URL_CHARS)}`));
    };
    const timer = globalThis.setTimeout(() => finish(false), 10_000);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = url;
  });
}

/** Loads every document image the same way the workspace does and returns failures. */
export async function probeDocumentImages(
  document: unknown,
  loadImage: ImageLoader = defaultLoadImage
): Promise<string[]> {
  const urls = collectDocumentImageUrls(document, { imagesOnly: true });
  const results = await Promise.all(
    urls.map(async (url) => {
      try {
        await loadImage(url);
        return null;
      } catch {
        return url;
      }
    })
  );
  return results.filter((url): url is string => Boolean(url));
}

export type LoadGuardWorkspace = {
  pages?: Array<{ id?: unknown }>;
};

/** The guarded workspace's own rendered error block (ImageError) renders this text. */
async function workspaceHasErrorPlaceholder(
  workspace: LoadGuardWorkspace | undefined
): Promise<boolean> {
  if (typeof window === 'undefined' || !workspace) return false;
  const pageIds = new Set(
    (workspace.pages ?? [])
      .map((page) => page.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
  );
  if (pageIds.size === 0) return false;
  try {
    const loaded = await import('konva');
    const Konva = (loaded.default ?? loaded) as {
      stages?: Array<{
        getAttr: (key: string) => unknown;
        find: (selector: string) => Array<{ getAttr: (key: string) => unknown }>;
      }>;
    };
    return (Konva.stages ?? []).some((stage) => {
      if (!pageIds.has(String(stage.getAttr('pageId') ?? ''))) return false;
      return stage
        .find('Text')
        .some((node) => String(node.getAttr('text') ?? '').includes('Can not load the image'));
    });
  } catch {
    return false;
  }
}

export type LoadGuard = {
  /** Photos of this document that failed to load since the guard started. */
  failed: () => Promise<string[]>;
  /** Forget failures so far (call before a retry). */
  reset: () => void;
  /** Throws `PosterRenderError` when any photo failed. */
  assertClean: () => Promise<void>;
};

/** Starts watching one document's photos. Cheap; safe to run concurrently. */
export function startLoadGuard(
  document: unknown,
  options: {
    loadImage?: ImageLoader;
    includeWorkspaceCheck?: boolean;
    /** The store whose mounted Konva stages belong to this render. */
    workspace?: LoadGuardWorkspace;
  } = {}
): LoadGuard {
  ensureListening();
  const urls = collectDocumentImageUrls(document, { imagesOnly: true });
  let since = Date.now();
  const failed = async (): Promise<string[]> => {
    const recorded = matchFailedUrls(
      failures.filter((item) => item.at >= since).map((item) => item.label),
      urls
    );
    const probed = await probeDocumentImages(document, options.loadImage);
    const bad = new Set([...recorded, ...probed]);
    const checkWorkspace = options.includeWorkspaceCheck ?? true;
    if (
      checkWorkspace &&
      bad.size === 0 &&
      (await workspaceHasErrorPlaceholder(options.workspace))
    ) {
      for (const url of urls) bad.add(url);
    }
    return [...bad];
  };
  return {
    failed,
    reset: () => {
      since = Date.now() + 1;
    },
    assertClean: async () => {
      const bad = await failed();
      if (bad.length > 0) throw new PosterRenderError(bad);
    },
  };
}

/** Test seam: drop recorded failures. */
export function resetLoadFailuresForTests(): void {
  failures = [];
}

/** Test seam: record a failure without OpenPolotno. */
export function recordLoadFailureForTests(label: string): void {
  failures.push({ label, at: Date.now() });
}

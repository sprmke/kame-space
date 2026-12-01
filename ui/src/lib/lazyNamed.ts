import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Named-export lazy import with a clear failure when the module loads but the export is
 * missing (circular init, stale chunk after deploy). Plain `.then(m => ({ default: m.X }))`
 * throws `Cannot read properties of undefined (reading 'X')` with no useful fingerprint.
 */
export function lazyNamed<TModule, TKey extends keyof TModule>(
  loader: () => Promise<TModule>,
  exportName: TKey
): LazyExoticComponent<Extract<TModule[TKey], ComponentType<unknown>>> {
  return lazy(async () => {
    const mod = await loader();
    const Comp = mod[exportName];
    if (typeof Comp !== 'function' && (typeof Comp !== 'object' || Comp === null)) {
      throw new Error(`Lazy import missing export: ${String(exportName)}`);
    }
    return { default: Comp as Extract<TModule[TKey], ComponentType<unknown>> };
  });
}

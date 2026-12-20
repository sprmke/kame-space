import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Named-export lazy import with a clear failure when the module loads but the export is
 * missing (circular init, stale chunk after deploy). Plain `.then(m => ({ default: m.X }))`
 * throws `Cannot read properties of undefined (reading 'X')` with no useful fingerprint.
 */
export function lazyNamed<K extends string, M extends Record<K, ComponentType<any>>>(
  loader: () => Promise<M>,
  exportName: K
): LazyExoticComponent<M[K]> {
  return lazy(async () => {
    const Comp = (await loader())[exportName];
    if (typeof Comp !== 'function' && (typeof Comp !== 'object' || Comp === null)) {
      throw new Error(`Lazy import missing export: ${exportName}`);
    }
    return { default: Comp };
  });
}

import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Named-export lazy import with a clear failure when the module loads but the export is
 * missing (circular init, stale chunk after deploy). Plain `.then(m => ({ default: m.X }))`
 * throws `Cannot read properties of undefined (reading 'X')` with no useful fingerprint.
 *
 * Returns `ComponentType<any>` so call sites keep their real props (variant, route params).
 * `ComponentType` alone is `ComponentType<{}>` and rejects every prop under tsc.
 */
export function lazyNamed(
  loader: () => Promise<Record<string, unknown>>,
  exportName: string
): LazyExoticComponent<ComponentType<any>> {
  return lazy(async () => {
    const mod = await loader();
    const Comp = mod[exportName];
    if (typeof Comp !== 'function' && (typeof Comp !== 'object' || Comp === null)) {
      throw new Error(`Lazy import missing export: ${exportName}`);
    }
    return { default: Comp as ComponentType<any> };
  });
}

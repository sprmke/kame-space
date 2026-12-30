// pdf-lib's published single-file build (pako included) is the same bytes for every caller, unlike
// esm.sh (#1113). The npm: specifier would push bundles past Supabase's 20 MB limit. The line below
// is for type checking only.
// @ts-types="https://esm.sh/pdf-lib@1.17.1/cjs/index.d.ts"
export * from 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js';

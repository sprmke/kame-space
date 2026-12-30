import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { PDFDocument, PDFName } from './pdfLib.ts';

// esm.sh builds a different file per caller, so the deploy bundler can get bytes the lock rejects (#1113).
const ESM_SH_PDF_CODE = /from\s+['"]https:\/\/esm\.sh\/(?:@pdf-lib\/|pdf-lib|pako)/;

Deno.test('no edge module runs pdf-lib or its dependencies from esm.sh', async () => {
  const offenders: string[] = [];
  async function scan(dir: URL) {
    for await (const entry of Deno.readDir(dir)) {
      if (entry.name === 'node_modules') continue;
      const url = new URL(`${entry.name}${entry.isDirectory ? '/' : ''}`, dir);
      if (entry.isDirectory) await scan(url);
      else if (entry.name.endsWith('.ts') && ESM_SH_PDF_CODE.test(await Deno.readTextFile(url))) {
        offenders.push(url.pathname);
      }
    }
  }
  await scan(new URL('../', import.meta.url));
  assertEquals(offenders, []);
});

// 1x1 RGBA PNG: embedding it runs the PNG decoder and zlib inside pdf-lib.
const SIGNATURE_PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  ),
  (char) => char.charCodeAt(0)
);
const STORAGE_ORIGIN = 'http://storage.test';

function imageCount(doc: PDFDocument): number {
  return doc.context
    .enumerateIndirectObjects()
    .filter(([, object]) => String(object).includes(String(PDFName.of('Image')))).length;
}

async function signTemplate(
  template: string,
  apply: (doc: PDFDocument, options: { unitOwner: string; signatureUrl: string }) => Promise<void>
) {
  const bytes = await Deno.readFile(
    new URL(`../../../ui/public/templates/${template}`, import.meta.url)
  );
  const doc = await PDFDocument.load(bytes);
  const imagesBefore = imageCount(doc);

  const realFetch = globalThis.fetch;
  const realUrl = Deno.env.get('SUPABASE_URL');
  Deno.env.set('SUPABASE_URL', STORAGE_ORIGIN);
  globalThis.fetch = () => Promise.resolve(new Response(SIGNATURE_PNG));
  try {
    await apply(doc, {
      unitOwner: 'test owner',
      signatureUrl: `${STORAGE_ORIGIN}/signature.png`,
    });
  } finally {
    globalThis.fetch = realFetch;
    if (realUrl === undefined) Deno.env.delete('SUPABASE_URL');
    else Deno.env.set('SUPABASE_URL', realUrl);
  }

  doc.getForm().flatten();
  const saved = await PDFDocument.load(await doc.save());
  assertEquals(saved.getForm().getFields().length, 0);
  assert(imageCount(saved) > imagesBefore, `${template}: signature image missing`);
}

Deno.test('the GAF template takes a signature, flattens and reloads', async () => {
  const { applyGafOwnerSignatureBlock } = await import('./gafPdfSignature.ts');
  await signTemplate('guest-form-template.pdf', applyGafOwnerSignatureBlock);
});

Deno.test('the pet template takes a signature, flattens and reloads', async () => {
  const { applyPetOwnerSignatureBlock } = await import('./petPdfSignature.ts');
  await signTemplate('pet-form-template.pdf', applyPetOwnerSignatureBlock);
});

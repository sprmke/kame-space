import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { PDFDocument, PDFPage } from './pdfLib.ts';

// esm.sh builds a different file per caller, so the deploy bundler can get bytes the lock rejects (#1113).
const ESM_SH_PDF_CODE =
  /(?:from\s+|import\s*\(\s*)['"]https:\/\/esm\.sh\/(?:@pdf-lib\/|pdf-lib|pako)/;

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

const RGBA_1X1_PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  ),
  (char) => char.charCodeAt(0)
);
const STORAGE_ORIGIN = 'http://storage.test';

async function signTemplate(
  template: string,
  apply: (doc: PDFDocument, options: { unitOwner: string; signatureUrl: string }) => Promise<void>
) {
  const bytes = await Deno.readFile(
    new URL(`../../../ui/public/templates/${template}`, import.meta.url)
  );
  const doc = await PDFDocument.load(bytes);
  const realFetch = globalThis.fetch;
  const realDrawImage = PDFPage.prototype.drawImage;
  const realUrl = Deno.env.get('SUPABASE_URL');
  Deno.env.set('SUPABASE_URL', STORAGE_ORIGIN);
  globalThis.fetch = () => Promise.resolve(new Response(RGBA_1X1_PNG));
  let drawn = 0;
  PDFPage.prototype.drawImage = function (this: PDFPage, ...args) {
    realDrawImage.apply(this, args);
    drawn += 1;
  };
  try {
    await apply(doc, {
      unitOwner: 'test owner',
      signatureUrl: `${STORAGE_ORIGIN}/signature.png`,
    });
  } finally {
    globalThis.fetch = realFetch;
    PDFPage.prototype.drawImage = realDrawImage;
    if (realUrl === undefined) Deno.env.delete('SUPABASE_URL');
    else Deno.env.set('SUPABASE_URL', realUrl);
  }

  doc.getForm().flatten();
  const saved = await PDFDocument.load(await doc.save());
  assertEquals(saved.getForm().getFields().length, 0);
  assertEquals(drawn, 1, `${template}: signature not drawn`);
}

Deno.test('the GAF template takes a signature, flattens and reloads', async () => {
  const { applyGafOwnerSignatureBlock } = await import('./gafPdfSignature.ts');
  await signTemplate('guest-form-template.pdf', applyGafOwnerSignatureBlock);
});

Deno.test('the pet template takes a signature, flattens and reloads', async () => {
  const { applyPetOwnerSignatureBlock } = await import('./petPdfSignature.ts');
  await signTemplate('pet-form-template.pdf', applyPetOwnerSignatureBlock);
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

function bodyWithoutHeader(path: string): string {
  const source = readFileSync(path, 'utf8');
  return source.slice(source.indexOf('*/') + 2).trim();
}

describe('propertyListingDetails parity', () => {
  it('keeps the client mirror identical to the server module below the header', () => {
    const root = resolve(__dirname, '../../../../../..');
    const server = bodyWithoutHeader(
      resolve(root, 'supabase/functions/_shared/propertyListingDetails.ts')
    );
    const client = bodyWithoutHeader(
      resolve(root, 'ui/src/features/dashboard/org/lib/propertyListingDetails.ts')
    );
    expect(client).toBe(server);
  });
});

import { describe, expect, it } from 'vitest';

import { contentTypeHeader } from '@/features/dashboard/org/lib/edgeClient';

describe('contentTypeHeader', () => {
  it('sends JSON for string bodies and no body', () => {
    expect(contentTypeHeader(JSON.stringify({ a: 1 }))).toEqual({
      'Content-Type': 'application/json',
    });
    expect(contentTypeHeader(undefined)).toEqual({ 'Content-Type': 'application/json' });
  });

  it('leaves the content type to the browser for FormData uploads', () => {
    expect(contentTypeHeader(new FormData())).toEqual({});
  });
});

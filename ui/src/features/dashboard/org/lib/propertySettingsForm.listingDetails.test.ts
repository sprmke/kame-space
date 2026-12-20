import { describe, expect, it } from 'vitest';

import { propertyProfileDraftFromProperty } from '@/features/dashboard/org/lib/propertySettingsForm';
import type { Property } from '@/features/dashboard/org/types';

function property(settings: Record<string, unknown>): Property {
  return {
    id: 'p1',
    organizationId: 'o1',
    name: 'Monaco 1204',
    slug: 'monaco-1204',
    type: 'condo',
    status: 'ACTIVE',
    residenceName: 'Azure North Residences',
    tower: 'Monaco',
    unitNumber: '1204',
    settings,
  } as unknown as Property;
}

describe('property draft listing details', () => {
  it('reads missing beds and channels as not set', () => {
    const draft = propertyProfileDraftFromProperty(property({}));
    expect(draft.beds).toBeNull();
    expect(draft.listedOn).toBeNull();
  });

  it('reads and normalizes stored beds and channels', () => {
    const draft = propertyProfileDraftFromProperty(
      property({
        beds: [
          { type: 'sofa_bed', count: 1 },
          { type: 'queen', count: 2 },
        ],
        listedOn: ['agoda', 'unknown'],
      })
    );
    expect(draft.beds).toEqual([
      { type: 'queen', count: 2 },
      { type: 'sofa_bed', count: 1 },
    ]);
    expect(draft.listedOn).toEqual(['agoda']);
  });
});

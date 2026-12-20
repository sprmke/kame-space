import { describe, expect, it } from 'vitest';

import {
  clearOnboardingDraft,
  ONBOARDING_DRAFT_TTL_MS,
  onboardingDraftKey,
  readOnboardingDraft,
  writeOnboardingDraft,
  type OnboardingDraft,
} from '@/features/dashboard/org/lib/onboardingDraft';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const DRAFT: OnboardingDraft = {
  step: 2,
  orgName: 'Sunny Stays',
  contactName: 'Test Host',
  contactPhone: '09171234567',
  hostProperty: true,
  hostParking: false,
  userRole: 'owner',
  userContractEndDate: '',
  propertyName: 'Tower 1 1234',
  tower: 'Tower 1',
  unitNumber: '1234',
  unitTypeId: '1br',
  listedOn: ['airbnb'],
  parkingTower: '',
  parkingLevel: '',
  slotNumber: '',
};

describe('onboarding draft', () => {
  it('round-trips a draft for the same user', () => {
    const storage = memoryStorage();
    writeOnboardingDraft(storage, 'u1', DRAFT, 1_000);
    expect(readOnboardingDraft(storage, 'u1', 2_000)).toEqual(DRAFT);
  });

  it('never shows one user the draft of another', () => {
    const storage = memoryStorage();
    writeOnboardingDraft(storage, 'u1', DRAFT, 1_000);
    expect(readOnboardingDraft(storage, 'u2', 2_000)).toBeNull();
  });

  it('expires after the TTL and removes the entry', () => {
    const storage = memoryStorage();
    writeOnboardingDraft(storage, 'u1', DRAFT, 1_000);
    expect(readOnboardingDraft(storage, 'u1', 1_000 + ONBOARDING_DRAFT_TTL_MS + 1)).toBeNull();
    expect(storage.map.has(onboardingDraftKey('u1'))).toBe(false);
  });

  it('drops corrupt or old-version entries', () => {
    const storage = memoryStorage();
    storage.setItem(onboardingDraftKey('u1'), '{not json');
    expect(readOnboardingDraft(storage, 'u1')).toBeNull();
    expect(storage.map.size).toBe(0);
    storage.setItem(
      onboardingDraftKey('u1'),
      JSON.stringify({ version: 0, savedAt: Date.now(), draft: DRAFT })
    );
    expect(readOnboardingDraft(storage, 'u1')).toBeNull();
  });

  it('sanitizes unexpected values', () => {
    const storage = memoryStorage();
    storage.setItem(
      onboardingDraftKey('u1'),
      JSON.stringify({
        version: 1,
        savedAt: 1_000,
        draft: {
          ...DRAFT,
          step: 3,
          unitNumber: '123456',
          listedOn: ['vrbo', 'agoda'],
          hostProperty: 'yes',
        },
      })
    );
    const read = readOnboardingDraft(storage, 'u1', 2_000);
    expect(read?.step).toBe(1);
    expect(read?.unitNumber).toBe('1234');
    expect(read?.listedOn).toEqual(['agoda']);
    expect(read?.hostProperty).toBe(false);
  });

  it('does not store an empty draft and clears on request', () => {
    const storage = memoryStorage();
    writeOnboardingDraft(
      storage,
      'u1',
      {
        ...DRAFT,
        orgName: '',
        contactPhone: '',
        hostProperty: false,
        propertyName: '',
        unitNumber: '',
      },
      1_000
    );
    expect(storage.map.size).toBe(0);
    writeOnboardingDraft(storage, 'u1', DRAFT, 1_000);
    clearOnboardingDraft(storage, 'u1');
    expect(storage.map.size).toBe(0);
  });

  it('survives a storage that throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => writeOnboardingDraft(throwing, 'u1', DRAFT)).not.toThrow();
    expect(readOnboardingDraft(throwing, 'u1')).toBeNull();
  });
});

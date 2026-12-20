/**
 * Onboarding answers for steps 1 and 2, kept on this device so a reload or a closed tab does not
 * lose them. Never holds files, live capture results, the terms checkbox or step 3 state.
 */

import {
  normalizeListedOn,
  type ListingChannelId,
} from '@/features/dashboard/org/lib/propertyListingDetails';

export const ONBOARDING_DRAFT_VERSION = 1;
export const ONBOARDING_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type OnboardingDraft = {
  step: 1 | 2;
  orgName: string;
  contactName: string;
  contactPhone: string;
  hostProperty: boolean;
  hostParking: boolean;
  userRole: string;
  userContractEndDate: string;
  propertyName: string;
  tower: string;
  unitNumber: string;
  unitTypeId: string;
  listedOn: ListingChannelId[] | null;
  parkingTower: string;
  parkingLevel: string;
  slotNumber: string;
};

type StoredDraft = { version: number; savedAt: number; draft: OnboardingDraft };

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function onboardingDraftKey(userId: string): string {
  return `kame.onboardingDraft.v${ONBOARDING_DRAFT_VERSION}.${userId}`;
}

function str(value: unknown, max = 200): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function sanitizeDraft(raw: unknown): OnboardingDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  return {
    step: record.step === 2 ? 2 : 1,
    orgName: str(record.orgName, 120),
    contactName: str(record.contactName, 120),
    contactPhone: str(record.contactPhone, 40),
    hostProperty: record.hostProperty === true,
    hostParking: record.hostParking === true,
    userRole: str(record.userRole, 40),
    userContractEndDate: str(record.userContractEndDate, 10),
    propertyName: str(record.propertyName, 120),
    tower: str(record.tower, 40),
    unitNumber: str(record.unitNumber, 4),
    unitTypeId: str(record.unitTypeId, 40),
    listedOn: normalizeListedOn(record.listedOn),
    parkingTower: str(record.parkingTower, 40),
    parkingLevel: str(record.parkingLevel, 40),
    slotNumber: str(record.slotNumber, 4),
  };
}

/** True when the draft holds something worth restoring. */
export function onboardingDraftHasContent(draft: OnboardingDraft): boolean {
  return Boolean(
    draft.orgName.trim() ||
    draft.contactPhone.trim() ||
    draft.hostProperty ||
    draft.hostParking ||
    draft.propertyName.trim() ||
    draft.unitNumber ||
    draft.slotNumber
  );
}

export function readOnboardingDraft(
  storage: DraftStorage,
  userId: string,
  now: number = Date.now()
): OnboardingDraft | null {
  const key = onboardingDraftKey(userId);
  let parsed: StoredDraft | null = null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    parsed = JSON.parse(raw) as StoredDraft;
  } catch {
    parsed = null;
  }
  const savedAt = typeof parsed?.savedAt === 'number' ? parsed.savedAt : NaN;
  const draft = parsed?.version === ONBOARDING_DRAFT_VERSION ? sanitizeDraft(parsed.draft) : null;
  if (!draft || !Number.isFinite(savedAt) || now - savedAt > ONBOARDING_DRAFT_TTL_MS) {
    clearOnboardingDraft(storage, userId);
    return null;
  }
  return onboardingDraftHasContent(draft) ? draft : null;
}

export function writeOnboardingDraft(
  storage: DraftStorage,
  userId: string,
  draft: OnboardingDraft,
  now: number = Date.now()
): void {
  try {
    if (!onboardingDraftHasContent(draft)) {
      storage.removeItem(onboardingDraftKey(userId));
      return;
    }
    const stored: StoredDraft = { version: ONBOARDING_DRAFT_VERSION, savedAt: now, draft };
    storage.setItem(onboardingDraftKey(userId), JSON.stringify(stored));
  } catch {
    // Storage full or blocked (private mode): the draft is a convenience, onboarding still works.
  }
}

export function clearOnboardingDraft(storage: DraftStorage, userId: string): void {
  try {
    storage.removeItem(onboardingDraftKey(userId));
  } catch {
    // Same as above: nothing to recover.
  }
}

/** `localStorage`, or null where the browser blocks it. */
export function onboardingDraftStorage(): DraftStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';

/**
 * Fixed, code-built guest message. Never model text (guest-visible output stays deterministic).
 * Mirrored in `ui/src/features/dashboard/agents/lib/guestNote.ts`, so the host approves the exact
 * words; `guestNote.test.ts` there compares the two.
 */
export function maintenanceGuestNote(scheduledOn: string, todayYmd = manilaTodayYmd()): string {
  const date = new Date(`${scheduledOn}T12:00:00+08:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  });
  return scheduledOn === todayYmd
    ? `Thanks for letting us know. We're on it and have scheduled a fix for today (${date}).`
    : `Thanks for letting us know. We've scheduled a fix for ${date}.`;
}

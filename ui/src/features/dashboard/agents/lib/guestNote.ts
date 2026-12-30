import type {
  MaintenanceDecision,
  MaintenanceDecisionPayload,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { manilaTodayIso } from '@/lib/date/manilaPeriod';

/** Mirror of `supabase/functions/_shared/agents/guestNote.ts`: the host sees the exact words. */
export function maintenanceGuestNote(scheduledOn: string, todayYmd = manilaTodayIso()): string {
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

/** The message approving sends, or null: nobody asked for one, or this member cannot send it. */
export function guestMessageToSend(
  payload: MaintenanceDecisionPayload,
  can: MaintenanceDecision['can']
): string | null {
  if (!can.messageGuest || !payload.notify_guest || !payload.conversation_id) return null;
  return payload.guest_note ?? null;
}

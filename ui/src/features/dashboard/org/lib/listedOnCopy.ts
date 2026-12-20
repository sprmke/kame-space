import {
  listedOnCalendarChannelLabels,
  type ListingChannelId,
} from '@/features/dashboard/org/lib/propertyListingDetails';

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Double-booking reminder for hosts who also sell on a calendar channel, or null. */
export function doubleBookingReminder(listedOn: readonly ListingChannelId[] | null): string | null {
  const labels = listedOnCalendarChannelLabels(listedOn);
  if (labels.length === 0) return null;
  return `You also list on ${joinWithAnd(labels)}. Block dates you sell there so guests can't double book.`;
}

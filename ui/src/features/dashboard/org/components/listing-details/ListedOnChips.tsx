import { Check } from 'lucide-react';

import {
  LISTING_CHIP_ROW_CLASS,
  listingChipClass,
} from '@/features/dashboard/org/lib/listingChipClass';
import {
  LISTING_CHANNEL_IDS,
  LISTING_CHANNEL_LABELS,
  type ListingChannelId,
} from '@/features/dashboard/org/lib/propertyListingDetails';

type Props = {
  /** `null` = not answered, `[]` = Nowhere yet. */
  value: ListingChannelId[] | null;
  onChange: (next: ListingChannelId[] | null) => void;
  labelledBy: string;
  disabled?: boolean;
};

/** Other places the unit is listed. Channels toggle; "Nowhere yet" clears them. */
export function ListedOnChips({ value, onChange, labelledBy, disabled }: Props) {
  const toggle = (id: ListingChannelId) => {
    const current = value ?? [];
    const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
    onChange(next.length > 0 ? LISTING_CHANNEL_IDS.filter((entry) => next.includes(entry)) : null);
  };
  const nowhere = Array.isArray(value) && value.length === 0;

  return (
    <div className={LISTING_CHIP_ROW_CLASS} role="group" aria-labelledby={labelledBy}>
      {LISTING_CHANNEL_IDS.map((id) => {
        const selected = Boolean(value?.includes(id));
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => toggle(id)}
            className={listingChipClass(selected)}
          >
            {selected ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : null}
            {LISTING_CHANNEL_LABELS[id]}
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={nowhere}
        disabled={disabled}
        onClick={() => onChange(nowhere ? null : [])}
        className={listingChipClass(nowhere)}
      >
        {nowhere ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : null}
        Nowhere yet
      </button>
    </div>
  );
}

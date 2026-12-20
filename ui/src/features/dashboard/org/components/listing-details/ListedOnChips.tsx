import { Check } from 'lucide-react';

import {
  LISTING_CHANNEL_IDS,
  LISTING_CHANNEL_LABELS,
  type ListingChannelId,
} from '@/features/dashboard/org/lib/propertyListingDetails';

import { cn } from '@/lib/utils';

type Props = {
  /** `null` = not answered, `[]` = Nowhere yet. */
  value: ListingChannelId[] | null;
  onChange: (next: ListingChannelId[] | null) => void;
  labelledBy: string;
  disabled?: boolean;
};

function chipClass(selected: boolean) {
  return cn(
    'border-border text-foreground hover:bg-muted/50 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
    selected && 'border-primary bg-primary/10 text-primary'
  );
}

/** Other places the unit is listed. Channels toggle; "Nowhere yet" clears them. */
export function ListedOnChips({ value, onChange, labelledBy, disabled }: Props) {
  const toggle = (id: ListingChannelId) => {
    const current = value ?? [];
    const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
    onChange(next.length > 0 ? LISTING_CHANNEL_IDS.filter((entry) => next.includes(entry)) : null);
  };
  const nowhere = Array.isArray(value) && value.length === 0;

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-labelledby={labelledBy}>
      {LISTING_CHANNEL_IDS.map((id) => {
        const selected = Boolean(value?.includes(id));
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => toggle(id)}
            className={chipClass(selected)}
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
        className={chipClass(nowhere)}
      >
        {nowhere ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : null}
        Nowhere yet
      </button>
    </div>
  );
}

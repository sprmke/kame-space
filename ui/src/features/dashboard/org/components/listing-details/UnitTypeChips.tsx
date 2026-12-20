import { Check } from 'lucide-react';

import type { DevelopmentUnitType } from '@/features/dashboard/bookings/lib/unitTypes';
import {
  LISTING_CHIP_ROW_CLASS,
  listingChipClass,
} from '@/features/dashboard/org/lib/listingChipClass';
import { unitTypeCapacityLine } from '@/features/dashboard/org/lib/unitTypeCapacity';

type Props = {
  unitTypes: DevelopmentUnitType[];
  value: string;
  onChange: (unitTypeId: string) => void;
  labelledBy: string;
  disabled?: boolean;
};

export function UnitTypeChips({ unitTypes, value, onChange, labelledBy, disabled }: Props) {
  const selected = unitTypes.find((entry) => entry.id === value) ?? null;

  return (
    <div className="space-y-2">
      <div className={LISTING_CHIP_ROW_CLASS} role="group" aria-labelledby={labelledBy}>
        {unitTypes.map((entry) => {
          const active = entry.id === value;
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(entry.id)}
              className={listingChipClass(active)}
            >
              {active ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : null}
              {entry.label}
            </button>
          );
        })}
      </div>
      {selected ? (
        <p className="text-muted-foreground text-xs tabular-nums">
          {unitTypeCapacityLine(selected)}
        </p>
      ) : null}
    </div>
  );
}

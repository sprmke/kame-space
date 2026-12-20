import { Check } from 'lucide-react';

import type { DevelopmentUnitType } from '@/features/dashboard/bookings/lib/unitTypes';
import { unitTypeCapacityLine } from '@/features/dashboard/org/lib/unitTypeCapacity';

import { cn } from '@/lib/utils';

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
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={labelledBy}>
        {unitTypes.map((entry) => {
          const active = entry.id === value;
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(entry.id)}
              className={cn(
                'border-border text-foreground hover:bg-muted/50 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                active && 'border-primary bg-primary/10 text-primary'
              )}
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

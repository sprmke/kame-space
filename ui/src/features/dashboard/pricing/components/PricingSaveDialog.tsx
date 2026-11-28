import { useRef, useState } from 'react';

import type {
  PricingBaseRateScope,
  PricingSaveOptions,
} from '@/features/dashboard/pricing/lib/pricingSave';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving?: boolean;
  onConfirm: (options: PricingSaveOptions) => void;
};

const SCOPE_OPTIONS: Array<{ value: PricingBaseRateScope; title: string }> = [
  { value: 'all_future', title: 'All future dates' },
  { value: 'current_month', title: 'This month only' },
];

export function PricingSaveDialog({ open, onOpenChange, saving = false, onConfirm }: Props) {
  const [overrideCustomRates, setOverrideCustomRates] = useState(false);
  const [baseRateScope, setBaseRateScope] = useState<PricingBaseRateScope>('all_future');
  const scopeRefs = useRef<Partial<Record<PricingBaseRateScope, HTMLButtonElement | null>>>({});

  return (
    <AdminDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Save pricing"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="min-h-[44px]"
            disabled={saving}
            onClick={() => onConfirm({ overrideCustomRates, baseRateScope })}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="space-y-3">
          <p id="pricing-scope-label" className="text-foreground text-sm font-medium">
            Apply updated base rates for
          </p>
          <div
            role="radiogroup"
            aria-labelledby="pricing-scope-label"
            className="grid gap-2"
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
              event.preventDefault();
              const index = SCOPE_OPTIONS.findIndex((o) => o.value === baseRateScope);
              const delta = event.key === 'ArrowDown' ? 1 : -1;
              const next =
                SCOPE_OPTIONS[(index + delta + SCOPE_OPTIONS.length) % SCOPE_OPTIONS.length];
              if (next) {
                setBaseRateScope(next.value);
                scopeRefs.current[next.value]?.focus();
              }
            }}
          >
            {SCOPE_OPTIONS.map((option) => (
              <ScopeOption
                key={option.value}
                title={option.title}
                active={baseRateScope === option.value}
                buttonRef={(node) => {
                  scopeRefs.current[option.value] = node;
                }}
                onClick={() => setBaseRateScope(option.value)}
              />
            ))}
          </div>
        </div>

        <label className="border-border/60 flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5">
          <Checkbox
            checked={overrideCustomRates}
            onCheckedChange={(checked) => setOverrideCustomRates(checked === true)}
            className="mt-0.5"
          />
          <span className="min-w-0 space-y-0.5">
            <span className="text-foreground block text-sm font-medium">Override custom rates</span>
            <span className="text-muted-foreground block text-xs">
              Replaces nights you priced by hand.
            </span>
          </span>
        </label>
      </div>
    </AdminDialogShell>
  );
}

function ScopeOption({
  active,
  title,
  onClick,
  buttonRef,
}: {
  active: boolean;
  title: string;
  onClick: () => void;
  buttonRef: (node: HTMLButtonElement | null) => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={active}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className={cn(
        'min-h-[44px] rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors',
        active
          ? 'border-primary bg-primary/10 text-foreground ring-primary/30 ring-1'
          : 'border-border/60 text-foreground hover:bg-muted/50'
      )}
    >
      {title}
    </button>
  );
}

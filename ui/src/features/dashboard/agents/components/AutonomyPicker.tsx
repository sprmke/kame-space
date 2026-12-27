import * as React from 'react';

import { ChevronDown } from 'lucide-react';

import type { AutonomyMode } from '@/features/dashboard/agents/lib/agentDecisionsApi';

import { MobileChoiceItem, MobileChoiceSheet } from '@/components/mobile/MobileChoiceSheet';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useIsBelowLg } from '@/hooks/useMediaQuery';

type Props = {
  id: string;
  label: string;
  value: AutonomyMode;
  options: { value: AutonomyMode; label: string }[];
  disabled: boolean;
  onChange: (value: AutonomyMode) => void;
};

/** Bottom sheet below `lg`, dropdown above. */
export function AutonomyPicker({ id, label, value, options, disabled, onChange }: Props) {
  const isBelowLg = useIsBelowLg();
  const [open, setOpen] = React.useState(false);
  const current = options.find((o) => o.value === value)?.label ?? value;

  if (isBelowLg) {
    return (
      <>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="min-h-[44px] w-full justify-between font-normal"
          disabled={disabled}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {current}
          <ChevronDown className="size-4 opacity-60" aria-hidden />
        </Button>
        <MobileChoiceSheet open={open} onOpenChange={setOpen} title={label}>
          {options.map((option) => (
            <MobileChoiceItem
              key={option.value}
              label={option.label}
              selected={option.value === value}
              onSelect={() => {
                onChange(option.value);
                setOpen(false);
              }}
            />
          ))}
        </MobileChoiceSheet>
      </>
    );
  }

  return (
    <Select value={value} disabled={disabled} onValueChange={(v) => onChange(v as AutonomyMode)}>
      <SelectTrigger id={id} className="h-10 w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

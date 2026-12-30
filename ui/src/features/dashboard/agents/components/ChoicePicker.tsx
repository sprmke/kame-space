import * as React from 'react';

import { ChevronDown } from 'lucide-react';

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
import { cn } from '@/lib/utils';

type Props<T extends string> = {
  id: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled: boolean;
  onChange: (value: T) => void;
  /** Width of the dropdown trigger above `lg`. */
  triggerClassName?: string;
};

/** Bottom sheet below `lg`, dropdown above. */
export function ChoicePicker<T extends string>({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
  triggerClassName = 'w-56',
}: Props<T>) {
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
          <div role="listbox" aria-label={label}>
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
          </div>
        </MobileChoiceSheet>
      </>
    );
  }

  return (
    <Select value={value} disabled={disabled} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger id={id} className={cn('h-10', triggerClassName)}>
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

import { cn } from '@/lib/utils';

/** Compact 32px pill with a 44px tap area (the ::before extends 6px above and below). */
export function listingChipClass(selected: boolean): string {
  return cn(
    "border-border text-foreground hover:bg-muted/50 relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] disabled:cursor-not-allowed disabled:opacity-60",
    selected && 'border-primary bg-primary/10 text-primary'
  );
}

/** Row gap leaves room for the extended tap areas so wrapped rows never overlap. */
export const LISTING_CHIP_ROW_CLASS = 'flex flex-wrap gap-x-2 gap-y-3';

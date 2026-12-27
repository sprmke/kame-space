import { useEffect, useRef, type ReactNode } from 'react';

import { Check } from 'lucide-react';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetHeader,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { cn } from '@/lib/utils';

type MobileChoiceSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

/**
 * Native-feeling bottom sheet for pickers on phone/tablet.
 * Pair with desktop DropdownMenu / absolute panels via `useIsBelowLg()`.
 */
export function MobileChoiceSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: MobileChoiceSheetProps) {
  // Radix's modal handler does not restore focus to an opener that is not a
  // BottomSheetTrigger, so remember the opener ourselves and focus it on close.
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      restoreFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      return;
    }
    const previous = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (previous && document.contains(previous)) {
      const frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        // A closing action (Reply, Edit) may focus its own target in an earlier frame.
        // Keep that focus instead of pulling it back to the message actions trigger.
        const movedOutsideSheet =
          active instanceof HTMLElement &&
          active !== previous &&
          active !== document.body &&
          active !== document.documentElement &&
          !contentRef.current?.contains(active);
        if (movedOutsideSheet) return;
        previous.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [open]);

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (
      target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
    ) {
      return;
    }
    if (target?.getAttribute('role') !== 'option') return;
    const options = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]:not([disabled])')
    );
    if (options.length === 0) return;
    event.preventDefault();
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? options.length - 1
          : event.key === 'ArrowDown'
            ? (current + 1 + options.length) % options.length
            : (current - 1 + options.length) % options.length;
    options[nextIndex]?.focus();
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent ref={contentRef} className={cn('gap-0', className)}>
        <BottomSheetHeader className="border-border/60 space-y-0 border-b px-4 pb-3 pt-1 text-left">
          <BottomSheetTitle className="text-base font-semibold">{title}</BottomSheetTitle>
          {description ? (
            <BottomSheetDescription className="text-muted-foreground text-sm">
              {description}
            </BottomSheetDescription>
          ) : (
            <BottomSheetDescription className="sr-only">{title}</BottomSheetDescription>
          )}
        </BottomSheetHeader>
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
          onKeyDown={handleListKeyDown}
        >
          {children}
        </div>
        {footer ? (
          <div className="border-border/60 border-t px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            {footer}
          </div>
        ) : null}
      </BottomSheetContent>
    </BottomSheet>
  );
}

type MobileChoiceItemProps = {
  selected?: boolean;
  onSelect: () => void;
  label: string;
  description?: string;
  icon?: ReactNode;
  /** Optional element pinned to the row's right edge (e.g. a plan `TierBadge`). */
  trailing?: ReactNode;
  disabled?: boolean;
  /** Destructive rows read in the danger colour, e.g. delete / unsend. */
  destructive?: boolean;
  className?: string;
};

/** Full-width touch row for sheet pickers (≥48px). */
export function MobileChoiceItem({
  selected = false,
  onSelect,
  label,
  description,
  icon,
  trailing,
  disabled = false,
  destructive = false,
  className,
}: MobileChoiceItemProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left transition-colors',
        'active:bg-muted/70 disabled:pointer-events-none disabled:opacity-40',
        selected ? 'bg-muted/50' : 'hover:bg-muted/40',
        className
      )}
    >
      {icon ? (
        <span
          className={cn('shrink-0', destructive ? 'text-destructive' : 'text-muted-foreground')}
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm leading-tight',
            destructive ? 'text-destructive' : 'text-foreground',
            selected ? 'font-semibold' : 'font-medium'
          )}
        >
          {label}
        </span>
        {description ? (
          <span className="text-muted-foreground mt-0.5 block text-xs leading-snug">
            {description}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
      {selected ? <Check className="text-primary size-5 shrink-0" aria-hidden /> : null}
    </button>
  );
}

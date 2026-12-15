import { cn } from '@/lib/utils';

type SegmentedStepProgressProps = {
  labels: readonly string[];
  currentIndex: number;
  disabled?: boolean;
  /** Accessible name for the progressbar (e.g. "Reminder steps"). */
  ariaLabel?: string;
  /**
   * Render the step names under the segments. Off by default so compact modals keep their
   * height; multi-step builders where the visitor can't see how much work remains turn it
   * on (`sm` and up, where there is room for the full row).
   */
  showLabels?: boolean;
};

/**
 * Segmented wizard progress — shared by Import with AI and Marketing generate modals.
 * The bar is always screen-reader labelled; `showLabels` adds a visible legend.
 */
export function SegmentedStepProgress({
  labels,
  currentIndex,
  disabled,
  ariaLabel = 'Progress',
  showLabels = false,
}: SegmentedStepProgressProps) {
  const current = labels[currentIndex] ?? '';

  return (
    <div className={cn('space-y-2', disabled && 'pointer-events-none opacity-60')}>
      <div className="flex items-center gap-2">
        <div
          className="flex flex-1 items-center gap-1"
          role="progressbar"
          aria-label={ariaLabel}
          aria-valuemin={1}
          aria-valuemax={labels.length}
          aria-valuenow={currentIndex + 1}
          aria-valuetext={`Step ${currentIndex + 1} of ${labels.length}: ${current}`}
        >
          {labels.map((label, index) => (
            <span
              key={label}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors',
                index <= currentIndex ? 'bg-primary' : 'bg-muted'
              )}
              aria-hidden
            />
          ))}
        </div>
        <span
          className="text-muted-foreground shrink-0 text-xs font-medium tabular-nums"
          aria-hidden
        >
          {currentIndex + 1}/{labels.length}
        </span>
      </div>

      {showLabels ? (
        <ol
          className="text-muted-foreground hidden gap-1 text-[11px] leading-tight sm:flex"
          aria-hidden
        >
          {labels.map((label, index) => (
            <li
              key={label}
              className={cn(
                'min-w-0 flex-1 truncate',
                index === currentIndex && 'text-foreground font-semibold'
              )}
            >
              {label}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

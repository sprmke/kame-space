import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type MetricStripItem = {
  label: string;
  value: string;
  delta?: string;
  deltaPositive?: boolean;
  onClick?: () => void;
  /** Optional help hint rendered beside the label (e.g. MetricHint). */
  hint?: ReactNode;
};

type MetricStripProps = {
  metrics: MetricStripItem[];
  className?: string;
};

/** Up to 3 metrics visible; horizontally scrollable for more. */
export function MetricStrip({ metrics, className }: MetricStripProps) {
  return (
    <div
      tabIndex={0}
      className={cn(
        'rounded-native-row focus-visible:ring-ring flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      {metrics.map((metric) => {
        const Comp = metric.onClick ? 'button' : 'div';
        return (
          <Comp
            key={metric.label}
            type={metric.onClick ? 'button' : undefined}
            onClick={metric.onClick}
            className={cn(
              'border-hairline bg-card shadow-native-card rounded-native-row min-w-[7.5rem] flex-1 border p-3 text-left',
              metric.onClick && 'native-v3-press'
            )}
          >
            <div className="flex items-center gap-0.5">
              <p className="text-native-label">{metric.label}</p>
              {metric.hint ? <span className="shrink-0">{metric.hint}</span> : null}
            </div>
            <p className="text-native-metric text-foreground mt-1">{metric.value}</p>
            {metric.delta ? (
              <p
                className={cn(
                  'text-native-meta mt-0.5',
                  metric.deltaPositive === true && 'text-pill-positive-foreground',
                  metric.deltaPositive === false && 'text-pill-critical-foreground'
                )}
              >
                {metric.delta}
              </p>
            ) : null}
          </Comp>
        );
      })}
    </div>
  );
}

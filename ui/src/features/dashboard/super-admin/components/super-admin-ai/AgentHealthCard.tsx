import { AlertTriangle } from 'lucide-react';

import type { AgentHealth } from '@/features/dashboard/super-admin/hooks/useSuperAdminAiUsage';

import { AdminSurfaceCardHeader } from '@/components/shared/AdminSurfaceCardHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const CARD_TITLE = 'AI agent health';
const FAILURE_RATE_FLAG_ABOVE_PCT = 5;
const HOST_AGREEMENT_FLAG_BELOW_PCT = 85;

const SKIP_LABEL: Record<string, string> = {
  trivial: 'Thanks or greetings',
  no_property: 'Chat not linked to a property',
  no_new_messages: 'No new messages',
  conversation_missing: 'Chat deleted',
  no_category: 'No maintenance category',
};

function formatMs(ms: number | null): string {
  if (ms == null) return '-';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

/** One decimal, so 5.1% never reads as 5% next to a flag set above 5%. */
const formatPct = (value: number | null) =>
  value == null ? '-' : `${Number.isInteger(value) ? value : value.toFixed(1)}%`;

function Row({
  label,
  value,
  flagged,
}: {
  label: string;
  value: React.ReactNode;
  flagged?: boolean;
}) {
  return (
    <li className="flex min-w-0 items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground truncate">{label}</span>
      <span
        className={cn(
          'shrink-0 tabular-nums',
          flagged ? 'text-destructive-strong font-medium' : undefined
        )}
      >
        {flagged ? (
          <AlertTriangle className="mr-1 inline size-3.5 align-[-0.125em]" aria-hidden />
        ) : null}
        {value}
        {flagged ? <span className="sr-only"> (needs attention)</span> : null}
      </span>
    </li>
  );
}

const METRICS: {
  label: string;
  value: (health: AgentHealth) => string;
  flagged?: (health: AgentHealth) => boolean;
}[] = [
  {
    label: 'Triage failures',
    value: (h) => `${h.triageFailed} of ${h.triageRuns} (${formatPct(h.failureRatePct)})`,
    flagged: (h) => (h.failureRatePct ?? 0) > FAILURE_RATE_FLAG_ABOVE_PCT,
  },
  {
    label: 'Model time',
    value: (h) => `p50 ${formatMs(h.latencyP50Ms)} · p95 ${formatMs(h.latencyP95Ms)}`,
  },
  { label: 'Failed runs, all skills', value: (h) => String(h.failedRuns) },
  { label: 'Decisions prepared', value: (h) => String(h.prepared) },
  { label: 'Waiting for a host', value: (h) => String(h.waiting) },
  {
    label: 'Hosts agreed',
    value: (h) => formatPct(h.acceptRatePct),
    flagged: (h) => h.acceptRatePct != null && h.acceptRatePct < HOST_AGREEMENT_FLAG_BELOW_PCT,
  },
  { label: 'Edited before approving', value: (h) => formatPct(h.editRatePct) },
  { label: 'Declined', value: (h) => String(h.declined) },
  { label: 'Done by AI · undone', value: (h) => `${h.autoDone} · ${h.undone}` },
  { label: 'Expired', value: (h) => String(h.expired) },
  {
    label: 'Dead events · queued',
    value: (h) => `${h.deadEvents} · ${h.queuedEvents}`,
    flagged: (h) => h.deadEvents > 0,
  },
];

const METRIC_GRID = 'mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2';

function CountList({
  label,
  items,
  format,
}: {
  label: string;
  items: { key: string; count: number }[];
  format: (key: string) => React.ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <>
      <p className="text-muted-foreground mt-4 text-xs font-medium">{label}</p>
      <ul className="divide-border/60 mt-1 divide-y text-sm" aria-label={label}>
        {items.map((item) => (
          <li key={item.key} className="flex min-w-0 items-center gap-3 py-1.5">
            {format(item.key)}
            <span className="text-muted-foreground shrink-0 tabular-nums">{item.count}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** AI agent runs, failures, latency and host decisions in the range (AI Usage tab). */
export function AgentHealthCard({ health }: { health: AgentHealth | null }) {
  const hasNumbers =
    health != null &&
    (health.runs > 0 || health.prepared > 0 || health.deadEvents > 0 || health.queuedEvents > 0);
  return (
    <section className="surface-card min-w-0 p-3 sm:p-4" aria-label={CARD_TITLE}>
      <AdminSurfaceCardHeader title={CARD_TITLE} />
      {health == null ? (
        <p className="text-muted-foreground mt-1 text-xs">Could not load agent numbers.</p>
      ) : (
        <>
          <p className="text-muted-foreground mt-1 text-xs tabular-nums">
            {health.runs > 0
              ? `${health.runs} runs · ${health.credits} credits`
              : 'No agent runs yet'}
          </p>
          {hasNumbers ? (
            <ul className={METRIC_GRID}>
              {METRICS.map((metric) => (
                <Row
                  key={metric.label}
                  label={metric.label}
                  value={metric.value(health)}
                  flagged={metric.flagged?.(health)}
                />
              ))}
            </ul>
          ) : null}
          <CountList
            label="Skipped"
            items={health.skipReasons}
            format={(key) => (
              <span className="min-w-0 flex-1 truncate">{SKIP_LABEL[key] ?? key}</span>
            )}
          />
          <CountList
            label="Failures"
            items={health.errorCodes}
            format={(key) => (
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{key}</span>
            )}
          />
        </>
      )}
    </section>
  );
}

/** The card's fixed labels with skeleton values, while the usage numbers load. */
export function AgentHealthCardSkeleton() {
  return (
    <section className="surface-card min-w-0 p-3 sm:p-4" aria-label={CARD_TITLE} aria-busy="true">
      <AdminSurfaceCardHeader title={CARD_TITLE} />
      <Skeleton className="mt-1 h-3 w-32" aria-hidden />
      <ul className={METRIC_GRID}>
        {METRICS.map((metric) => (
          <Row
            key={metric.label}
            label={metric.label}
            value={<Skeleton className="inline-block h-4 w-12 align-middle" aria-hidden />}
          />
        ))}
      </ul>
    </section>
  );
}

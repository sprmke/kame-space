import type { AgentHealth } from '@/features/dashboard/super-admin/hooks/useSuperAdminAiUsage';

import { AdminSurfaceCardHeader } from '@/components/shared/AdminSurfaceCardHeader';
import { cn } from '@/lib/utils';

const FAILURE_RATE_FLAG_ABOVE_PCT = 5;
/** Same bar as agentPolicy.ts#PROMOTION_MIN_UNCHANGED_RATE. */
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

const formatPct = (value: number | null) => (value == null ? '-' : `${Math.round(value)}%`);

function Row({ label, value, flagged }: { label: string; value: string; flagged?: boolean }) {
  return (
    <li className="flex min-w-0 items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground truncate">{label}</span>
      <span
        className={cn('shrink-0 tabular-nums', flagged ? 'text-destructive-strong' : undefined)}
      >
        {value}
      </span>
    </li>
  );
}

/** AI agent runs, failures, latency and host decisions in the range (AI Usage tab). */
export function AgentHealthCard({ health }: { health: AgentHealth | null }) {
  return (
    <section className="surface-card min-w-0 p-3 sm:p-4" aria-label="AI agent health">
      <AdminSurfaceCardHeader title="AI agent health" />
      {health == null ? (
        <p className="text-muted-foreground mt-1 text-xs">Could not load agent numbers.</p>
      ) : (
        <>
          <p className="text-muted-foreground mt-1 text-xs tabular-nums">
            {health.runs > 0
              ? `${health.runs} runs · ${health.credits} credits`
              : 'No agent runs yet'}
          </p>
          {health.runs > 0 || health.prepared > 0 ? (
            <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <Row
                label="Failed runs"
                value={`${health.failedRuns} (${formatPct(health.failureRatePct)})`}
                flagged={(health.failureRatePct ?? 0) > FAILURE_RATE_FLAG_ABOVE_PCT}
              />
              <Row
                label="Model time"
                value={`p50 ${formatMs(health.latencyP50Ms)} · p95 ${formatMs(health.latencyP95Ms)}`}
              />
              <Row label="Decisions prepared" value={String(health.prepared)} />
              <Row label="Waiting for a host" value={String(health.waiting)} />
              <Row
                label="Hosts agreed"
                value={formatPct(health.acceptRatePct)}
                flagged={
                  health.acceptRatePct != null &&
                  health.acceptRatePct < HOST_AGREEMENT_FLAG_BELOW_PCT
                }
              />
              <Row label="Edited before approving" value={formatPct(health.editRatePct)} />
              <Row label="Declined" value={String(health.declined)} />
              <Row label="Done by AI · undone" value={`${health.autoDone} · ${health.undone}`} />
              <Row label="Expired" value={String(health.expired)} />
              <Row
                label="Dead events · queued"
                value={`${health.deadEvents} · ${health.queuedEvents}`}
                flagged={health.deadEvents > 0}
              />
            </ul>
          ) : null}
          {health.skipReasons.length > 0 ? (
            <>
              <h3 className="text-muted-foreground mt-4 text-xs font-medium">Skipped</h3>
              <ul className="divide-border/60 mt-1 divide-y text-sm">
                {health.skipReasons.map((s) => (
                  <li key={s.key} className="flex min-w-0 items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{SKIP_LABEL[s.key] ?? s.key}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">{s.count}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {health.errorCodes.length > 0 ? (
            <>
              <h3 className="text-muted-foreground mt-4 text-xs font-medium">Failures</h3>
              <ul className="divide-border/60 mt-1 divide-y text-sm">
                {health.errorCodes.map((e) => (
                  <li key={e.key} className="flex min-w-0 items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{e.key}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">{e.count}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}

import type { ReactNode } from 'react';

import { AdminPageHeader } from '@/features/dashboard/bookings/components/AdminPageHeader';
import { AgentHealthCardSkeleton } from '@/features/dashboard/super-admin/components/super-admin-ai/AgentHealthCard';

import {
  AdminPageHeaderSkeleton,
  AppSettingsNavLayoutSkeleton,
} from '@/components/skeletons/AdminSkeletons';
import {
  SuperAdminAdminListBodySkeleton,
  SuperAdminAuditBodySkeleton,
  SuperAdminCardListBodySkeleton,
  SuperAdminHealthBodySkeleton,
  SuperAdminHostShellBodySkeleton,
  SuperAdminOrgHubBodySkeleton,
  SuperAdminOverviewBodySkeleton,
  SuperAdminPaymentReviewsBodySkeleton,
  SuperAdminSettingsBodySkeleton,
} from '@/components/skeletons/SuperAdminSkeletons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/* Super-admin pages render their own `AdminPageHeader`, so route skeletons reserve the
 * header slot too (otherwise it pops in after the chunk resolves). */

function SuperAdminPageShell({
  title,
  subtitle,
  actions = 0,
  body,
}: {
  title?: string;
  subtitle?: string;
  actions?: number;
  body: ReactNode;
}) {
  return (
    <div className="space-y-3 sm:space-y-4">
      <AdminPageHeaderSkeleton title={title} subtitle={subtitle} actions={actions} />
      {body}
    </div>
  );
}

export function SuperAdminOverviewRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="Overview"
      subtitle="Platform health across organizations, billing, operations, and AI."
      actions={1}
      body={<SuperAdminOverviewBodySkeleton metricCount={12} />}
    />
  );
}

export function SuperAdminListRouteSkeleton({
  title,
  subtitle,
  withActions = 0,
  metricCount = 4,
  metricTitles,
  view = 'table',
}: {
  title?: string;
  subtitle?: string;
  withActions?: number;
  metricCount?: number;
  metricTitles?: string[];
  view?: 'table' | 'cards' | 'grouped';
} = {}) {
  return (
    <SuperAdminPageShell
      title={title}
      subtitle={subtitle}
      actions={withActions}
      body={
        <SuperAdminAdminListBodySkeleton
          metricCount={metricCount}
          metricTitles={metricTitles}
          view={view}
        />
      }
    />
  );
}

export function SuperAdminAuditRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="Audit log"
      subtitle="Every super-admin mutation: plan assigns, verification decisions, payouts, AI settings, credits."
      body={<SuperAdminAuditBodySkeleton />}
    />
  );
}

export function SuperAdminPaymentReviewsRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="Payment reviews"
      subtitle="Bank transfer and e-wallet receipts from guests and hosts."
      body={<SuperAdminPaymentReviewsBodySkeleton />}
    />
  );
}

export function SuperAdminSettingsRouteSkeleton({
  title,
  subtitle,
  cards = 2,
  cardTitles,
}: {
  title?: string;
  subtitle?: string;
  cards?: number;
  cardTitles?: string[];
} = {}) {
  return (
    <SuperAdminPageShell
      title={title}
      subtitle={subtitle}
      body={<SuperAdminSettingsBodySkeleton cards={cards} titles={cardTitles} />}
    />
  );
}

/** Weekly ops report list: real title and action, five card rows. */
export function SuperAdminOpsReportsRouteSkeleton() {
  return (
    <div className="space-y-3 sm:space-y-4">
      <AdminPageHeader
        title="Operations reports"
        actions={
          <Button type="button" variant="outline" size="sm" disabled>
            Generate now
          </Button>
        }
      />
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="surface-card flex items-center gap-3 px-3 py-3 sm:px-4"
            aria-hidden
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex gap-1.5">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <Skeleton className="h-4 w-full max-w-64" />
              <Skeleton className="h-3 w-40" />
            </div>
            <Skeleton className="size-4 shrink-0 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** One ops report: real title, back link, and the four fixed severity labels. */
export function SuperAdminOpsReportDetailRouteSkeleton() {
  return (
    <div className="space-y-3 sm:space-y-4">
      <AdminPageHeader title="Operations report" />
      <Skeleton className="h-4 w-24" />
      <div className="surface-card flex items-center gap-2 px-3 py-3 sm:px-4" aria-hidden>
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {['Critical', 'High', 'Medium', 'Low'].map((label) => (
          <div key={label} className="surface-card px-3 py-3">
            <p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
            <Skeleton className="mt-2 h-6 w-10" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="surface-card space-y-2 px-3 py-3" aria-hidden>
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-4 w-full max-w-lg" />
            <Skeleton className="h-3 w-full max-w-sm" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SuperAdminRateLimitsRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="Rate limits"
      subtitle="Who is close to or over the authenticated-wrapper limit right now, and the manual block list."
      body={<SuperAdminCardListBodySkeleton />}
    />
  );
}

export function SuperAdminHealthRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="System health"
      subtitle="Platform checks for configuration, integrations, scheduled jobs, and usage."
      actions={2}
      body={
        <div className="space-y-3 sm:space-y-4">
          <div className="flex gap-2 overflow-hidden">
            {['Overview', 'Configuration', 'Integrations', 'Jobs', 'Usage'].map((label) => (
              <span
                key={label}
                className="bg-muted text-muted-foreground inline-flex h-8 items-center rounded-full px-3 text-xs font-medium"
              >
                {label}
              </span>
            ))}
          </div>
          <SuperAdminHealthBodySkeleton />
        </div>
      }
    />
  );
}

export function SuperAdminMarketingTrendsRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="Marketing trends"
      subtitle="The daily list of what people in the Philippines are talking about. A hide reaches hosts within five minutes."
      actions={1}
      body={<SuperAdminCardListBodySkeleton />}
    />
  );
}

export function SuperAdminAiRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="AI"
      subtitle="Spend, limits and controls for every organization. Changes apply within seconds."
      body={
        <div className="space-y-3 sm:space-y-4">
          <div className="flex gap-2 overflow-hidden">
            {['Usage', 'Limits', 'Profiles', 'Wallets', 'Controls'].map((label) => (
              <span
                key={label}
                className="bg-muted text-muted-foreground inline-flex h-8 items-center rounded-full px-3 text-xs font-medium"
              >
                {label}
              </span>
            ))}
          </div>
          <SuperAdminOverviewBodySkeleton metricCount={4} />
          <AgentHealthCardSkeleton />
        </div>
      }
    />
  );
}

export function SuperAdminParkingPayoutsRouteSkeleton() {
  return (
    <SuperAdminPageShell
      title="Parking payouts"
      subtitle="Commission, guest rate cap, and the payout ledger."
      body={
        <div className="space-y-3 sm:space-y-4">
          <SuperAdminSettingsBodySkeleton cards={1} titles={['Commission & guest rate']} />
          <SuperAdminAdminListBodySkeleton metricCount={0} />
        </div>
      }
    />
  );
}

export function SuperAdminHostShellRouteSkeleton() {
  return <SuperAdminHostShellBodySkeleton />;
}

export function SuperAdminOrgShellRouteSkeleton() {
  return <SuperAdminOrgHubBodySkeleton />;
}

export function SuperAdminDevelopmentDetailRouteSkeleton() {
  return (
    <div className="space-y-3 sm:space-y-4">
      <span className="text-muted-foreground inline-flex h-11 items-center gap-1 text-sm font-medium">
        ‹ Developments
      </span>
      <AdminPageHeaderSkeleton compact card subtitle="Profile and media for this development." />
      <AppSettingsNavLayoutSkeleton
        navLabels={[
          'Basic Information',
          'Photos & Videos',
          'Email automations',
          'Document Requirements',
          'Unit types',
          'Pool',
          'Guest information',
          'Announcements',
          'Amenities',
          'Location',
          'Towers & Parking',
          'Danger Zone',
        ]}
      />
    </div>
  );
}

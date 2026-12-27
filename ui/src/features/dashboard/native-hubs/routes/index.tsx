import { lazy } from 'react';
import type { ReactNode } from 'react';

import { Route } from 'react-router-dom';

import {
  orgMemberRoute,
  orgRoute,
  parkingMemberRoute,
  propertyMemberRoute,
} from '@/features/dashboard/org/routes/guards';

import { PropertyDashboardRouteSkeleton } from '@/components/skeletons/RouteSkeletons';

const WorkHubPage = lazy(() =>
  import('@/features/dashboard/native-hubs/pages/WorkHubPage').then((m) => ({
    default: m.WorkHubPage,
  }))
);
const YouHubPage = lazy(() =>
  import('@/features/dashboard/native-hubs/pages/YouHubPage').then((m) => ({
    default: m.YouHubPage,
  }))
);

const HubSkeleton = PropertyDashboardRouteSkeleton;

export function nativeHubsPropertyRoute(): ReactNode {
  return (
    <>
      <Route path="work" element={propertyMemberRoute(<WorkHubPage />, <HubSkeleton />)} />
      <Route path="you" element={propertyMemberRoute(<YouHubPage />, <HubSkeleton />)} />
    </>
  );
}

export function nativeHubsParkingRoute(): ReactNode {
  return (
    <>
      <Route path="work" element={parkingMemberRoute(<WorkHubPage />, <HubSkeleton />)} />
      <Route path="you" element={parkingMemberRoute(<YouHubPage />, <HubSkeleton />)} />
    </>
  );
}

const OrgAlertsPage = lazy(() =>
  import('@/features/dashboard/native-hubs/pages/OrgAlertsPage').then((m) => ({
    default: m.OrgAlertsPage,
  }))
);

export function nativeHubsOrgRoute(): ReactNode {
  return (
    <>
      <Route path="alerts" element={orgRoute('dashboard', <OrgAlertsPage />, <HubSkeleton />)} />
      <Route path="work" element={orgMemberRoute(<WorkHubPage />, <HubSkeleton />)} />
      <Route path="you" element={orgMemberRoute(<YouHubPage />, <HubSkeleton />)} />
    </>
  );
}

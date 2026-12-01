import type { ReactNode } from 'react';

import { Route } from 'react-router-dom';

import type { PropertyRouteFn } from '@/features/dashboard/org/routes/guards';

import { PropertyDashboardRouteSkeleton } from '@/components/skeletons/RouteSkeletons';
import { lazyNamed } from '@/lib/lazyNamed';

const DashboardPage = lazyNamed(
  () => import('@/features/dashboard/property/pages/DashboardPage'),
  'DashboardPage'
);

export function dashboardPropertyRoute(propertyRoute: PropertyRouteFn): ReactNode {
  return (
    <Route
      index
      element={propertyRoute('dashboard', <DashboardPage />, <PropertyDashboardRouteSkeleton />)}
    />
  );
}

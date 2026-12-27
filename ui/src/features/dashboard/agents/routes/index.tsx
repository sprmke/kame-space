import { lazy } from 'react';
import type { ReactNode } from 'react';

import { Route } from 'react-router-dom';

import type { OrgRouteFn, PropertyRouteFn } from '@/features/dashboard/org/routes/guards';

import {
  OrgDecisionsRouteSkeleton,
  PropertyDecisionsRouteSkeleton,
} from '@/components/skeletons/RouteSkeletons';

const PropertyDecisionsPage = lazy(() =>
  import('@/features/dashboard/agents/pages/PropertyDecisionsPage').then((m) => ({
    default: m.PropertyDecisionsPage,
  }))
);

const OrgDecisionsPage = lazy(() =>
  import('@/features/dashboard/agents/pages/OrgDecisionsPage').then((m) => ({
    default: m.OrgDecisionsPage,
  }))
);

export function decisionsPropertyRoute(propertyRoute: PropertyRouteFn): ReactNode {
  return (
    <Route
      path="decisions"
      element={propertyRoute(
        'decisions',
        <PropertyDecisionsPage />,
        <PropertyDecisionsRouteSkeleton />
      )}
    />
  );
}

export function decisionsOrgRoute(orgRoute: OrgRouteFn): ReactNode {
  return (
    <Route
      path="decisions"
      element={orgRoute('decisions', <OrgDecisionsPage />, <OrgDecisionsRouteSkeleton />)}
    />
  );
}

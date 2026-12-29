import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';

import { Route } from 'react-router-dom';

import { RouteGuardSkeleton } from '@/components/skeletons/AdminSkeletons';

const SuperAdminRoutes = lazy(() =>
  import('@/features/dashboard/super-admin/routes/SuperAdminRoutes').then((m) => ({
    default: m.SuperAdminRoutes,
  }))
);

export const superAdminRoutes: ReactNode = (
  <Route
    path="/admin/*"
    element={
      <Suspense fallback={<RouteGuardSkeleton fullScreen />}>
        <SuperAdminRoutes />
      </Suspense>
    }
  />
);

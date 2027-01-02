import { Navigate, useParams } from 'react-router-dom';

import { useProperties } from '@/features/dashboard/org/hooks/useOrganizations';
import {
  getLastPropertySlug,
  orgPropertiesPath,
  propertyNotificationsPath,
} from '@/features/dashboard/org/lib/tenantPaths';

import { Button } from '@/components/ui/button';

export function OrgNotificationsRedirect() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const { data, isLoading, isError, refetch } = useProperties(orgSlug);

  if (!orgSlug) return <Navigate to="/org" replace />;
  if (isLoading && !data) return null;

  if (isError) {
    return (
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-muted-foreground text-sm">
          Could not load this organization&apos;s properties.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11"
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }

  const properties = data?.properties ?? [];
  if (properties.length === 0) return <Navigate to={orgPropertiesPath(orgSlug)} replace />;

  const lastSlug = getLastPropertySlug();
  const property = properties.find((row) => row.slug === lastSlug) ?? properties[0]!;

  return <Navigate to={propertyNotificationsPath(orgSlug, property.slug)} replace />;
}

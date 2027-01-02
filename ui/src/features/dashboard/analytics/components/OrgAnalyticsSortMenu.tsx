import {
  type OrgAnalyticsSort,
  type OrgAnalyticsSortKey,
} from '@/features/dashboard/analytics/lib/orgAnalyticsListings';

import { AdminSortMenu, type AdminSortOption } from '@/components/navigation/AdminSortMenu';

const OPTIONS: readonly AdminSortOption<OrgAnalyticsSortKey>[] = [
  { value: 'revenue', label: 'Revenue' },
  { value: 'occupancy', label: 'Occupancy' },
  { value: 'bookings', label: 'Bookings' },
  { value: 'outlook', label: 'Outlook' },
  { value: 'name', label: 'Listing name' },
];

type Props = {
  sort: OrgAnalyticsSort;
  onChange: (sort: OrgAnalyticsSort) => void;
};

/** Sort for the grid and list views, the only sort control below `xl` (no table there). */
export function OrgAnalyticsSortMenu({ sort, onChange }: Props) {
  const resolveLabel = (key: OrgAnalyticsSortKey) => {
    const label = OPTIONS.find((option) => option.value === key)?.label ?? 'Sort';
    if (key === 'name') return `${label} ${sort.desc ? 'Z-A' : 'A-Z'}`;
    return `${label} ${sort.desc ? 'high to low' : 'low to high'}`;
  };

  return (
    <AdminSortMenu
      sort={sort.key}
      onChange={(key) =>
        onChange(
          sort.key === key
            ? { key, desc: !sort.desc }
            : { key, desc: key === 'name' ? false : true }
        )
      }
      options={OPTIONS}
      ariaLabel="Sort listings"
      resolveLabel={resolveLabel}
    />
  );
}

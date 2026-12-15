import type { ReactNode } from 'react';

import { MoreHorizontal } from 'lucide-react';

import { ResponsiveOverflowMenu } from '@/components/mobile/ResponsiveOverflowMenu';
import { cn } from '@/lib/utils';

export type AdminListCardOverflowAction = {
  key: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
};

type Props = {
  /** Accessible name for the ⋯ trigger (e.g. “Actions for Meralco bill”). */
  label: string;
  sheetTitle?: string;
  actions: AdminListCardOverflowAction[];
  className?: string;
};

/**
 * List-card overflow. Bottom sheet below `lg`; dropdown on desktop card view.
 */
export function AdminListCardOverflowMenu({
  label,
  sheetTitle = 'Actions',
  actions,
  className,
}: Props) {
  if (actions.length === 0) return null;

  return (
    <div className={cn('shrink-0', className)} onClick={(e) => e.stopPropagation()}>
      <ResponsiveOverflowMenu
        label={label}
        sheetTitle={sheetTitle}
        actionGroups={[actions]}
        trigger={
          <button type="button" className="admin-overflow-trigger" aria-label={label}>
            <MoreHorizontal className="size-3.5" aria-hidden />
          </button>
        }
      />
    </div>
  );
}

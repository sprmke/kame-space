import { useState, type ReactNode } from 'react';

import { HostDashboardTourPlayer } from '@/features/guest/marketing/for-hosts/components/HostDashboardTourPlayer';
import { HostTourDialogContent } from '@/features/guest/marketing/for-hosts/components/HostTourDialogContent';
import { v5Hero } from '@/features/guest/marketing/for-hosts/v5/data/hostLandingV5';

import { Dialog, DialogTrigger } from '@/components/ui/dialog';

/** The dashboard tour in a full-size dialog. `children` is the trigger; the player mounts only while open. */
export function V5TourDialog({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <HostTourDialogContent copy={v5Hero.tourCta.dialog}>
        {open ? (
          <HostDashboardTourPlayer
            variant="marketing"
            className="max-w-none"
            expandablePreview={false}
            playWhenInView={false}
          />
        ) : null}
      </HostTourDialogContent>
    </Dialog>
  );
}

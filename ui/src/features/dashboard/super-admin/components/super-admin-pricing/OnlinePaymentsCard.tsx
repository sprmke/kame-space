import { useState } from 'react';

import { Globe } from 'lucide-react';

import {
  SuperAdminSettingsCard,
  SuperAdminSettingsRow,
} from '@/features/dashboard/super-admin/components/shared/SuperAdminSettingsCard';
import {
  type PlatformPaymentSettings,
  useUpdatePlatformPaymentSettings,
} from '@/features/dashboard/super-admin/hooks/usePlatformPaymentSettings';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';

export function OnlinePaymentsCard({ settings }: { settings: PlatformPaymentSettings }) {
  const save = useUpdatePlatformPaymentSettings();
  const [pending, setPending] = useState<boolean | null>(null);
  const enabled = settings.paymongoEnabled;
  const canTurnOn = settings.paymongoConfigured;
  const hasAccounts = settings.manualPaymentAccounts.length > 0;

  const confirm = () => {
    if (pending === null) return;
    save.mutate({ paymongoEnabled: pending }, { onSuccess: () => setPending(null) });
  };

  return (
    <SuperAdminSettingsCard
      title="Online payments"
      description={
        enabled
          ? 'Parking and plan payments go through PayMongo.'
          : hasAccounts
            ? 'Payers send a bank transfer or e-wallet payment and upload the receipt for review.'
            : 'Payers stay on PayMongo until you add a payee account below.'
      }
      icon={<Globe className="text-muted-foreground size-4" aria-hidden />}
      headerAction={
        <Badge variant={enabled ? 'default' : 'secondary'}>{enabled ? 'On' : 'Off'}</Badge>
      }
    >
      <SuperAdminSettingsRow
        label="PayMongo checkout"
        htmlFor="paymongo-enabled"
        description={
          !enabled && !canTurnOn ? 'Add the PayMongo keys on the server to turn this on.' : null
        }
      >
        <Switch
          id="paymongo-enabled"
          checked={enabled}
          disabled={save.isPending || (!enabled && !canTurnOn)}
          onCheckedChange={(on) => setPending(on)}
          aria-label="PayMongo checkout"
        />
      </SuperAdminSettingsRow>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !save.isPending) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending ? 'Turn on online payments?' : 'Turn off online payments?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending
                ? 'New payments go through PayMongo. Receipts already uploaded stay in Payment reviews until you check them.'
                : hasAccounts
                  ? 'New payments become bank transfers to the accounts on this page. PayMongo links already sent keep working.'
                  : 'Bank transfers start once you add a payee account on this page. Until then payers stay on PayMongo.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={save.isPending} className="min-h-[44px]">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={save.isPending}
              className="min-h-[44px]"
              onClick={(event) => {
                event.preventDefault();
                confirm();
              }}
            >
              {save.isPending ? 'Saving…' : pending ? 'Turn on' : 'Turn off'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SuperAdminSettingsCard>
  );
}

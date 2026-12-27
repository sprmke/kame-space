import { useState } from 'react';

import { Copy, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

import {
  type AgentToken,
  type AgentTokenAccess,
  useAgentTokens,
  useCreateAgentToken,
  useRevokeAgentToken,
} from '@/features/dashboard/org/hooks/useAgentTokens';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { FieldLabel } from '@/components/forms/FieldLabel';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { NoticeCallout } from '@/components/help/NoticeCallout';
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
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { friendlyToastError } from '@/lib/feedback/toastMessages';

const EXPIRY_DAYS = [30, 90, 180, 365];
const EMPTY_DRAFT = { name: '', access: 'read' as AgentTokenAccess, expiresInDays: 180 };

type View = { name: 'list' } | { name: 'create' } | { name: 'created'; token: string };

const TITLES: Record<View['name'], string> = {
  list: 'Agent access',
  create: 'New token',
  created: 'Copy your token',
};

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  });

const accessLabel = (canWrite: boolean) => (canWrite ? 'Read and write' : 'Read only');

function TokenRow({ token, onRevoke }: { token: AgentToken; onRevoke: () => void }) {
  const expired = new Date(token.expiresAt).getTime() <= Date.now();
  return (
    <li className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 text-sm">
        <p className="truncate font-medium">{token.name}</p>
        <p className="text-muted-foreground truncate font-mono text-xs">{token.prefix}…</p>
        <p className="text-muted-foreground text-xs">
          {accessLabel(token.scopes.includes('write'))} · {expired ? 'Expired' : 'Expires'}{' '}
          {formatDay(token.expiresAt)}
        </p>
        <p className="text-muted-foreground text-xs">
          {token.lastUsedAt ? `Last used ${formatDay(token.lastUsedAt)}` : 'Never used'}
        </p>
      </div>
      <Button
        type="button"
        variant="soft-destructive"
        size="sm"
        className="min-h-[44px] shrink-0 lg:min-h-9"
        aria-label={`Revoke ${token.name}`}
        onClick={onRevoke}
      >
        Revoke
      </Button>
    </li>
  );
}

/** Personal tokens for the signed-in person's own AI agent: create, copy once, revoke. */
export function AgentAccessSettingsSection() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ name: 'list' });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [revoking, setRevoking] = useState<AgentToken | null>(null);

  const tokens = useAgentTokens(open);
  const createToken = useCreateAgentToken();
  const revokeToken = useRevokeAgentToken();

  const showList = () => {
    setView({ name: 'list' });
    setDraft(EMPTY_DRAFT);
  };

  const create = async (): Promise<false> => {
    const name = draft.name.trim();
    if (!name) {
      toast.error('Enter a name');
      return false;
    }
    try {
      const { token } = await createToken.mutateAsync({ ...draft, name });
      setView({ name: 'created', token });
      setDraft(EMPTY_DRAFT);
    } catch (error) {
      toast.error(friendlyToastError(error, 'Could not create the token'));
    }
    // Stay open either way: the token still has to be copied.
    return false;
  };

  const guard = useGuardedClose({
    open,
    onOpenChange: (next) => {
      setOpen(next);
      if (!next) showList();
    },
    isDirty: view.name === 'create' && draft.name.trim() !== '',
    onSave: create,
  });

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      toast.success('Token copied');
    } catch {
      toast.error('Could not copy. Select the token and copy it.');
    }
  };

  const confirmRevoke = () => {
    if (!revoking) return;
    revokeToken.mutate(revoking.id, {
      onSuccess: () => toast.success('Token revoked'),
      onError: (error) => toast.error(friendlyToastError(error, 'Could not revoke the token')),
      onSettled: () => setRevoking(null),
    });
  };

  const actionClass = 'min-h-[44px] gap-1.5 lg:min-h-10';

  return (
    <>
      <div className="bg-muted/40 flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 sm:px-4 sm:py-3">
        <p className="text-card-description min-w-0 flex-1">Tokens for your own AI agent.</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="settings-action shrink-0"
          onClick={() => setOpen(true)}
        >
          Manage
        </Button>
      </div>

      <AdminDialogShell
        open={open}
        onOpenChange={guard.onOpenChange}
        title={TITLES[view.name]}
        footer={
          view.name === 'list' ? (
            <Button
              type="button"
              className={actionClass}
              onClick={() => setView({ name: 'create' })}
            >
              <Plus className="size-4" aria-hidden />
              New token
            </Button>
          ) : view.name === 'create' ? (
            <>
              <Button
                type="button"
                variant="outline"
                className={actionClass}
                disabled={createToken.isPending}
                onClick={showList}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="agent-token-form"
                className={actionClass}
                disabled={createToken.isPending || !draft.name.trim()}
              >
                {createToken.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : null}
                Create
              </Button>
            </>
          ) : (
            <Button type="button" className={actionClass} onClick={showList}>
              Done
            </Button>
          )
        }
      >
        {view.name === 'list' ? (
          tokens.isPending ? (
            <div role="status" aria-label="Loading tokens" className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : tokens.isError ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-destructive-strong text-sm">Could not load tokens.</p>
              <Button
                type="button"
                variant="outline"
                className={actionClass}
                onClick={() => void tokens.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : tokens.data.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">No tokens yet</p>
          ) : (
            <ul className="divide-border/60 divide-y">
              {tokens.data.map((token) => (
                <TokenRow key={token.id} token={token} onRevoke={() => setRevoking(token)} />
              ))}
            </ul>
          )
        ) : view.name === 'create' ? (
          <form
            id="agent-token-form"
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void create();
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel htmlFor="agent-token-name" label="Name" />
              <Input
                id="agent-token-name"
                value={draft.name}
                maxLength={60}
                autoComplete="off"
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="agent-token-access" label="Access" />
              <Select
                value={draft.access}
                onValueChange={(access) =>
                  setDraft({ ...draft, access: access as AgentTokenAccess })
                }
              >
                <SelectTrigger id="agent-token-access" className="min-h-[44px] lg:min-h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="read">{accessLabel(false)}</SelectItem>
                  <SelectItem value="write">{accessLabel(true)}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="agent-token-expiry" label="Expires after" />
              <Select
                value={String(draft.expiresInDays)}
                onValueChange={(days) => setDraft({ ...draft, expiresInDays: Number(days) })}
              >
                <SelectTrigger id="agent-token-expiry" className="min-h-[44px] lg:min-h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPIRY_DAYS.map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {days} days
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <NoticeCallout tone={draft.access === 'write' ? 'warning' : 'info'}>
              {draft.access === 'write'
                ? 'Can change bookings and message guests in every organization you belong to.'
                : 'Can read bookings and guest messages in every organization you belong to.'}
            </NoticeCallout>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="agent-token-value" label="Token" />
              <div className="flex gap-2">
                <Input
                  id="agent-token-value"
                  readOnly
                  value={view.token}
                  className="min-w-0 font-mono"
                  onFocus={(event) => event.target.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  className={`${actionClass} shrink-0`}
                  onClick={() => void copy(view.token)}
                >
                  <Copy className="size-4" aria-hidden />
                  Copy
                </Button>
              </div>
            </div>
            <NoticeCallout tone="warning">You will not see this token again.</NoticeCallout>
          </div>
        )}
      </AdminDialogShell>

      <UnsavedChangesDialog {...guard.dialogProps} />

      <AlertDialog open={revoking !== null} onOpenChange={(next) => !next && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke {revoking?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your agent loses access right away. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              disabled={revokeToken.isPending}
              onClick={(event) => {
                event.preventDefault();
                confirmRevoke();
              }}
            >
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

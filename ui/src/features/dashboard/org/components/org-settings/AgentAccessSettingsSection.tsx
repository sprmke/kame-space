import { useRef, useState } from 'react';

import { ChevronDown, Copy, Loader2, Plus } from 'lucide-react';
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
import { MobileChoiceItem, MobileChoiceSheet } from '@/components/mobile/MobileChoiceSheet';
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
import { Button } from '@/components/ui/button';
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
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { friendlyToastError } from '@/lib/feedback/toastMessages';
import type { GuardQuestion } from '@/lib/unsavedChanges/registry';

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

type ChoiceFieldProps = {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
};

/** One value from a short list: a sheet on phones and tablets, a select on desktop. */
function ChoiceField({ id, label, value, options, onChange }: ChoiceFieldProps) {
  const [open, setOpen] = useState(false);
  const isMobileLayout = useIsBelowLg();
  const selected = options.find((option) => option.value === value)?.label;
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor={id} label={label} />
      {isMobileLayout ? (
        <>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-haspopup="dialog"
            aria-label={`${label} ${selected}`}
            className="min-h-[44px] w-full justify-between font-normal"
            onClick={() => setOpen(true)}
          >
            {selected}
            <ChevronDown className="size-4 opacity-50" aria-hidden />
          </Button>
          <MobileChoiceSheet open={open} onOpenChange={setOpen} title={label}>
            <div role="listbox" aria-label={label}>
              {options.map((option) => (
                <MobileChoiceItem
                  key={option.value}
                  selected={option.value === value}
                  label={option.label}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                />
              ))}
            </div>
          </MobileChoiceSheet>
        </>
      ) : (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} className="min-h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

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

const LEAVE_TOKEN = {
  title: 'Leave this screen?',
  description: 'You cannot see this token again. It works until it expires or you revoke it.',
  stay: 'Stay',
  leave: 'Leave',
} satisfies GuardQuestion;

/** Personal tokens for the signed-in person's own AI agent: create, copy once, revoke. */
export function AgentAccessSettingsSection() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ name: 'list' });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  // Kept while the question closes, so its title never loses the name.
  const [revoking, setRevoking] = useState<AgentToken | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);

  const tokens = useAgentTokens(open);
  const createToken = useCreateAgentToken();
  const revokeToken = useRevokeAgentToken();

  // Cancel goes back to the list. Every other way out closes the dialog.
  const backToList = useRef(false);

  const showList = () => {
    setView({ name: 'list' });
    setDraft(EMPTY_DRAFT);
    // Drops the token from memory too.
    createToken.reset();
  };

  const create = async () => {
    const name = draft.name.trim();
    try {
      const { token } = await createToken.mutateAsync({ ...draft, name });
      setView({ name: 'created', token });
      setDraft(EMPTY_DRAFT);
    } catch (error) {
      toast.error(friendlyToastError(error, 'Could not create the token'));
    }
  };

  const guard = useGuardedClose({
    open,
    onOpenChange: (next) => {
      if (next || !backToList.current) setOpen(next);
      if (!next) showList();
    },
    // Leaving the page while a new token shows would lose it for good.
    isDirty:
      view.name === 'created' ||
      (view.name === 'create' &&
        (draft.name.trim() !== '' ||
          draft.access !== EMPTY_DRAFT.access ||
          draft.expiresInDays !== EMPTY_DRAFT.expiresInDays)),
    question: view.name === 'created' ? LEAVE_TOKEN : undefined,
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
      onSettled: () => setRevokeOpen(false),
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
          className="settings-action shrink-0 sm:before:content-[''] lg:before:content-none"
          onClick={() => setOpen(true)}
        >
          Manage
        </Button>
      </div>

      <AdminDialogShell
        open={open}
        onOpenChange={(next) => {
          // The token shows only once, so a stray tap or Escape must not close it. Done does.
          if (createToken.isPending || view.name === 'created') return;
          backToList.current = false;
          guard.onOpenChange(next);
        }}
        title={TITLES[view.name]}
        showCloseButton={view.name !== 'created'}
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
                onClick={() => {
                  backToList.current = true;
                  guard.requestClose();
                }}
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
          ) : !tokens.data?.length ? (
            <p className="text-muted-foreground py-6 text-center text-sm">No tokens yet</p>
          ) : (
            <ul className="divide-border/60 divide-y">
              {tokens.data.map((token) => (
                <TokenRow
                  key={token.id}
                  token={token}
                  onRevoke={() => {
                    setRevoking(token);
                    setRevokeOpen(true);
                  }}
                />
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
              <FieldLabel htmlFor="agent-token-name" label="Name" required />
              <Input
                id="agent-token-name"
                autoFocus
                required
                value={draft.name}
                maxLength={60}
                autoComplete="off"
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </div>
            <ChoiceField
              id="agent-token-access"
              label="Access"
              value={draft.access}
              options={[
                { value: 'read', label: accessLabel(false) },
                { value: 'write', label: accessLabel(true) },
              ]}
              onChange={(access) => setDraft({ ...draft, access: access as AgentTokenAccess })}
            />
            <ChoiceField
              id="agent-token-expiry"
              label="Expires after"
              value={String(draft.expiresInDays)}
              options={EXPIRY_DAYS.map((days) => ({ value: String(days), label: `${days} days` }))}
              onChange={(days) => setDraft({ ...draft, expiresInDays: Number(days) })}
            />
            <NoticeCallout tone={draft.access === 'write' ? 'warning' : 'info'}>
              {draft.access === 'write'
                ? 'Reads the same as Read only. Can also change, move and cancel bookings, change prices, block and open dates, add and edit finance and maintenance entries, and reply to guests in every organization you belong to.'
                : 'Can read bookings, prices, parking, finance, maintenance, analytics, reviews, guest messages and the activity log in every organization you belong to.'}
            </NoticeCallout>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="agent-token-value" label="Token" />
              <div className="flex gap-2">
                <Input
                  id="agent-token-value"
                  autoFocus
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
            <NoticeCallout tone="warning">
              Copy it before you choose Done. You will not see this token again.
            </NoticeCallout>
          </div>
        )}
      </AdminDialogShell>

      <UnsavedChangesDialog {...guard.dialogProps} />

      <AlertDialog
        open={revokeOpen}
        onOpenChange={(next) => !next && !revokeToken.isPending && setRevokeOpen(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke {revoking?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your agent loses access right away. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={revokeToken.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="!bg-destructive text-destructive-foreground hover:!bg-destructive/90 min-h-11 [background-image:none]"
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

import { Mail } from 'lucide-react';

import { useOpenDraftDirty } from '@/features/dashboard/lib/useOpenDraftDirty';
import { RoleSelectOptions } from '@/features/dashboard/team/components/RoleSelectOptions';
import { defaultInviteTemplateId } from '@/features/dashboard/team/lib/propertyTeamRoles';
import { handleRoleSelectChange } from '@/features/dashboard/team/lib/roleSelectUtils';
import {
  canSubmitTeamInvite,
  teamInvitePhoneError,
} from '@/features/dashboard/team/lib/teamInviteContact';
import {
  TEAM_INVITE_GMAIL_ONLY_MESSAGE,
  teamInviteEmailLooksInvalid,
} from '@/features/dashboard/team/lib/teamInviteEmail';
import { getRoleLabelForScope } from '@/features/dashboard/team/lib/teamRoleHelpers';
import { getTeamScopeConfig, type TeamScope } from '@/features/dashboard/team/lib/teamScopeConfig';
import type {
  CustomPropertyRole,
  PropertyRoleId,
} from '@/features/dashboard/team/types/propertyTeam';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { FieldLabel } from '@/components/forms/FieldLabel';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFieldTouched } from '@/hooks/useFieldTouched';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { FORM_PLACEHOLDERS } from '@/lib/constants/formPlaceholders';
import { cn } from '@/lib/utils';

type Props = {
  scope?: TeamScope;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  contactPhone: string;
  roleId: PropertyRoleId;
  customRoles: CustomPropertyRole[];
  onEmailChange: (value: string) => void;
  onContactPhoneChange: (value: string) => void;
  onRoleChange: (roleId: PropertyRoleId) => void;
  onAddCustomRole?: () => void;
  showAddCustomRole?: boolean;
  builtinRoles?: Array<{ value: string; label: string }>;
  onSubmit: () => Promise<boolean | void> | boolean | void;
  submitPending?: boolean;
};

export function InviteMemberDialog({
  scope = 'property',
  open,
  onOpenChange,
  email,
  contactPhone,
  roleId,
  customRoles,
  onEmailChange,
  onContactPhoneChange,
  onRoleChange,
  onAddCustomRole,
  showAddCustomRole = false,
  builtinRoles = getTeamScopeConfig(scope).builtinRoles,
  onSubmit,
  submitPending = false,
}: Props) {
  const emailInvalid = teamInviteEmailLooksInvalid(email);
  const phoneError = contactPhone.trim() ? teamInvitePhoneError(contactPhone) : null;
  const canSubmit = canSubmitTeamInvite({ email, contactPhone }, submitPending);
  // Validate on blur, not on every keystroke.
  const { isTouched, markTouched } = useFieldTouched<'email' | 'phone'>(open);
  const showEmailError = emailInvalid && isTouched('email');
  const showPhoneError = Boolean(phoneError) && isTouched('phone');
  const isDirty = useOpenDraftDirty(open, { email, contactPhone, roleId });
  const {
    onOpenChange: guardedOpenChange,
    requestClose,
    dialogProps,
  } = useGuardedClose({
    open,
    onOpenChange,
    isDirty,
    onSave: async () => {
      if (!canSubmit) return false;
      return (await onSubmit()) !== false;
    },
  });

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={guardedOpenChange}
        title="Invite Team Member"
        footer={
          <>
            <Button variant="outline" onClick={requestClose}>
              Cancel
            </Button>
            <Button onClick={onSubmit} disabled={!canSubmit}>
              <Mail className="mr-2 size-4" aria-hidden />
              Send Invitation
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <FieldLabel htmlFor="invite-email" label="Email" required />
            <Input
              id="invite-email"
              required
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={FORM_PLACEHOLDERS.email}
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              onBlur={() => markTouched('email')}
              className={cn('h-10', showEmailError && 'border-destructive')}
              aria-invalid={showEmailError}
              aria-describedby={showEmailError ? 'invite-email-error' : undefined}
            />
            {showEmailError ? (
              <p id="invite-email-error" className="text-destructive text-sm" role="alert">
                {TEAM_INVITE_GMAIL_ONLY_MESSAGE}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor="invite-contact-phone" label="Phone" required />
            <Input
              id="invite-contact-phone"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={contactPhone}
              onChange={(e) => onContactPhoneChange(e.target.value)}
              onBlur={() => markTouched('phone')}
              placeholder={FORM_PLACEHOLDERS.phone}
              className={cn('h-10 tabular-nums', showPhoneError && 'border-destructive')}
              aria-invalid={showPhoneError}
              aria-describedby={showPhoneError ? 'invite-phone-error' : undefined}
            />
            {showPhoneError ? (
              <p id="invite-phone-error" className="text-destructive text-sm" role="alert">
                {phoneError}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor="invite-role" label="Role" required />
            <Select
              value={roleId}
              onValueChange={(value) =>
                handleRoleSelectChange(value, onRoleChange, onAddCustomRole)
              }
            >
              <SelectTrigger id="invite-role" aria-label="Role" aria-required className="h-10">
                <SelectValue>{getRoleLabelForScope(scope, roleId, customRoles)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <RoleSelectOptions
                  scope={scope}
                  customRoles={customRoles}
                  builtinRoles={builtinRoles}
                  showAddCustomRole={showAddCustomRole}
                />
              </SelectContent>
            </Select>
          </div>
        </div>
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}

export function defaultInviteRoleId(customRoles: CustomPropertyRole[] = []): PropertyRoleId {
  if (customRoles.length === 0) {
    return 'ADMIN';
  }
  return defaultInviteTemplateId(customRoles);
}

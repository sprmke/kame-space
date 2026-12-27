/**
 * What a member may do with one decision: each action names its own property leaves and, for
 * org-wide data (AI notes), an org leaf too. Pure, so the gate is unit-tested.
 */

import { hasOrgPermission } from '../orgTeamPermissions.ts';
import type { TeamPermissionId } from '../propertyTeamPermissions.ts';
import { getAgentAction } from './agentActions.ts';
import { AGENT_ACTION_TYPES, isAgentActionType } from './agentPolicy.ts';

export const INBOX_VIEW_PERMISSION: TeamPermissionId = 'inbox:view';

/** Every property leaf a decision row can need, so the org list resolves each once. */
export const DECISION_PROPERTY_LEAVES: TeamPermissionId[] = [
  ...new Set(
    AGENT_ACTION_TYPES.map(getAgentAction).flatMap((def) => [def.permission, def.undoPermission])
  ),
  INBOX_VIEW_PERMISSION,
];

export type DecisionCapabilities = { decide: boolean; undo: boolean; openChat: boolean };
export type CapabilityCheck = (actionType: string, propertyId: string) => DecisionCapabilities;

export function capabilityCheck(
  hasLeaf: (leaf: TeamPermissionId, propertyId: string) => boolean,
  orgPermissions: readonly string[]
): CapabilityCheck {
  return (actionType, propertyId) => {
    const openChat = hasLeaf(INBOX_VIEW_PERMISSION, propertyId);
    if (!isAgentActionType(actionType)) return { decide: false, undo: false, openChat };
    const def = getAgentAction(actionType);
    const orgOk = !def.orgPermission || hasOrgPermission(orgPermissions, def.orgPermission);
    return {
      decide: orgOk && hasLeaf(def.permission, propertyId),
      undo: orgOk && hasLeaf(def.undoPermission, propertyId),
      openChat,
    };
  };
}

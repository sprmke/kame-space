/**
 * "Remember this" decisions against the local stack (#846, Phase 4c).
 *
 * A fact the host states while telling the AI what to change becomes a pending
 * `memory.remember` decision. Approving saves an active property note, a second decision for
 * the same text no longer applies, Off stops new proposals, and undo archives the note.
 *
 * Run with a local stack up:  bun run test:edge:agents
 */

import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

import {
  applyLocalSupabaseTestEnv,
  LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  LOCAL_SUPABASE_URL,
} from './_localSupabaseEnv.ts';

applyLocalSupabaseTestEnv();

const { proposeRememberedNote, REMEMBER_SKILL_ID, reviseSuggestionAsHost } =
  await import('../_shared/agents/agentDecisions.ts');
const { createAgentMemory, countActiveMemories, MAX_ACTIVE_MEMORIES_PER_ORG } =
  await import('../_shared/agents/agentMemory.ts');
const {
  createSuggestion,
  declineSuggestion,
  executeSuggestion,
  getSuggestion,
  SuggestionConflictError,
  undoSuggestion,
} = await import('../_shared/agents/agentSuggestions.ts');
const { getAgentOrgSettings, upsertAgentOrgSettings } =
  await import('../_shared/agents/agentSettings.ts');

const sb = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_ROLE_KEY);
const TAG = `remember-test-${Date.now()}`;
const NOTE = `Our plumber is Mang Jun ${TAG}.`;

Deno.test({
  name: 'memory.remember: propose, approve, duplicate, off and undo',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { data: property } = await sb
      .from('properties')
      .select('id, organization_id')
      .is('archived_at', null)
      .limit(1)
      .single();
    if (!property) throw new Error('No property in the local seed. Run `bun run db:reset`.');
    const orgId = property.organization_id as string;
    const propertyId = property.id as string;
    const { data: org } = await sb
      .from('organizations')
      .select('owner_id')
      .eq('id', orgId)
      .single();
    const ownerId = org!.owner_id as string;
    const approver = {
      userId: ownerId,
      email: `${TAG}@example.test`,
      actor: { actorType: 'org_owner' as const, source: 'dashboard' as const, userId: ownerId },
    };
    const before = await getAgentOrgSettings(orgId);
    const startedAt = new Date().toISOString();
    let memoryId: string | null = null;
    try {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: true,
        autonomy: { ...before.autonomy, 'memory.remember': 'suggest' },
        disabledPropertyIds: [],
        updatedBy: ownerId,
      });
      const target = { organizationId: orgId, propertyId };
      const note = await proposeRememberedNote({ ...target, content: `  ${NOTE}  ` });
      assert(note, 'a stated fact becomes a decision');
      assertEquals(note.action_type, 'memory.remember');
      assertEquals(note.skill_id, REMEMBER_SKILL_ID);
      assertEquals(note.status, 'pending');
      assertEquals(note.property_id, propertyId);
      assertEquals(note.payload, { content: NOTE, kind: 'fact' });
      assertEquals(note.title, NOTE);

      const again = await proposeRememberedNote({ ...target, content: NOTE.toUpperCase() });
      assertEquals(again?.id, note.id, 'the same fact merges into the pending decision');

      const twin = await createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: REMEMBER_SKILL_ID,
        actionType: 'memory.remember',
        title: NOTE,
        priority: 'normal',
        certainty: 'clear',
        payload: { content: NOTE, kind: 'fact' },
        evidence: [],
        dedupeKey: `${TAG}:twin`,
      });

      const { row: done, result } = await executeSuggestion(
        note,
        { approver },
        { expectedVersion: note.payload_version, mode: 'approved' }
      );
      assertEquals(done.status, 'executed');
      memoryId = String(result.memory_id);
      const { data: memory } = await sb
        .from('agent_memories')
        .select('scope_type, property_id, content, kind, status, created_by')
        .eq('id', memoryId)
        .single();
      assertEquals(memory, {
        scope_type: 'property',
        property_id: propertyId,
        content: NOTE,
        kind: 'fact',
        status: 'active',
        created_by: ownerId,
      });
      const { data: logs } = await sb
        .from('activity_log')
        .select('metadata')
        .eq('action', 'agent.memory_changed')
        .eq('target_id', memoryId);
      assertEquals(logs?.length, 1);
      assertEquals((logs![0].metadata as Record<string, unknown>).suggestion_id, note.id);

      await assertRejects(
        () =>
          executeSuggestion(
            twin.row,
            { approver },
            { expectedVersion: twin.row.payload_version, mode: 'approved' }
          ),
        Error,
        'This no longer applies.'
      );
      assertEquals((await getSuggestion(twin.row.id))?.result, { error_code: 'memory_exists' });
      assertEquals(await proposeRememberedNote({ ...target, content: NOTE }), null);

      await upsertAgentOrgSettings({
        organizationId: orgId,
        autonomy: { ...before.autonomy, 'memory.remember': 'off' },
        updatedBy: ownerId,
      });
      assertEquals(
        await proposeRememberedNote({ ...target, content: `Gate code is in the lockbox ${TAG}.` }),
        null,
        'Off stops new note proposals'
      );

      const undone = await undoSuggestion(done, { approver });
      assertEquals(undone.status, 'undone');
      const { data: archived } = await sb
        .from('agent_memories')
        .select('status')
        .eq('id', memoryId)
        .single();
      assertEquals(archived?.status, 'archived');
      const { data: archivedLogs } = await sb
        .from('activity_log')
        .select('metadata')
        .eq('action', 'agent.memory_changed')
        .eq('target_id', memoryId)
        .order('created_at', { ascending: true });
      assertEquals(
        archivedLogs?.map((log) => {
          const m = log.metadata as Record<string, unknown>;
          return [m.change, m.via, m.suggestion_id];
        }),
        [
          ['added', 'agent', note.id],
          ['archived', 'agent', note.id],
        ]
      );
    } finally {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: before.enabled,
        autonomy: before.autonomy,
        notifyGuest: before.notifyGuest,
        disabledPropertyIds: before.disabledPropertyIds,
        updatedBy: ownerId,
      });
      await sb
        .from('agent_suggestions')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
      if (memoryId) {
        await sb.from('activity_log').delete().eq('target_id', memoryId);
        await sb.from('agent_memories').delete().eq('id', memoryId);
      }
    }
  },
});

async function seedTarget() {
  const { data: property } = await sb
    .from('properties')
    .select('*')
    .is('archived_at', null)
    .limit(1)
    .single();
  if (!property) throw new Error('No property in the local seed. Run `bun run db:reset`.');
  const { data: org } = await sb
    .from('organizations')
    .select('*')
    .eq('id', property.organization_id)
    .single();
  const ownerId = org!.owner_id as string;
  const approver = {
    userId: ownerId,
    email: `${TAG}@example.test`,
    actor: { actorType: 'org_owner' as const, source: 'dashboard' as const, userId: ownerId },
  };
  return {
    property,
    org,
    orgId: property.organization_id as string,
    propertyId: property.id as string,
    ownerId,
    approver,
  };
}

async function pendingNote(orgId: string, propertyId: string, content: string, key: string) {
  const { row } = await createSuggestion({
    organizationId: orgId,
    propertyId,
    skillId: REMEMBER_SKILL_ID,
    actionType: 'memory.remember',
    title: content,
    priority: 'normal',
    certainty: 'clear',
    payload: { content, kind: 'fact' },
    evidence: [],
    dedupeKey: `${TAG}:${key}`,
  });
  return row;
}

Deno.test({
  name: 'memory.remember: a full notes list keeps the decision pending',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId, approver } = await seedTarget();
    const startedAt = new Date().toISOString();
    const fillerTag = `${TAG}-filler`;
    try {
      const note = await pendingNote(orgId, propertyId, `Spare key is at the desk ${TAG}.`, 'cap');
      const missing = MAX_ACTIVE_MEMORIES_PER_ORG - (await countActiveMemories(orgId));
      if (missing > 0) {
        const { error } = await sb.from('agent_memories').insert(
          Array.from({ length: missing }, (_, i) => ({
            organization_id: orgId,
            scope_type: 'organization',
            kind: 'fact',
            content: `${fillerTag} note ${i}`,
            status: 'active',
            created_by: approver.userId,
            updated_by: approver.userId,
          }))
        );
        if (error) throw new Error(error.message);
      }
      const err = await assertRejects(
        () =>
          executeSuggestion(
            note,
            { approver },
            { expectedVersion: note.payload_version, mode: 'approved' }
          ),
        Error,
        'You can keep up to 200 notes. Remove one in Settings first.'
      );
      assertEquals((err as { code?: string }).code, 'memory_limit');
      const after = await getSuggestion(note.id);
      assertEquals(after?.status, 'pending');
      assertEquals(after?.result ?? null, null);

      const declined = await declineSuggestion(after!, {
        userId: approver.userId,
        reason: 'other',
      });
      const handled = await assertRejects(
        () =>
          executeSuggestion(
            declined,
            { approver },
            { expectedVersion: declined.payload_version, mode: 'approved' }
          ),
        SuggestionConflictError
      );
      assertEquals(handled.code, 'already_handled');
    } finally {
      await sb.from('agent_memories').delete().like('content', `${fillerTag}%`);
      await sb
        .from('agent_suggestions')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
    }
  },
});

Deno.test({
  name: 'memory.remember: an org-wide note with the same text counts as already saved',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId, ownerId, approver } = await seedTarget();
    const before = await getAgentOrgSettings(orgId);
    const startedAt = new Date().toISOString();
    const text = `Checkout is at 11 AM for every unit ${TAG}.`;
    let memoryId: string | null = null;
    try {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: true,
        autonomy: { ...before.autonomy, 'memory.remember': 'suggest' },
        disabledPropertyIds: [],
        updatedBy: ownerId,
      });
      const twin = await pendingNote(orgId, propertyId, text, 'org-twin');
      memoryId = (
        await createAgentMemory({
          organizationId: orgId,
          scope: 'organization',
          propertyId: null,
          conversationId: null,
          kind: 'fact',
          content: text,
          userId: ownerId,
        })
      ).id;
      assertEquals(
        await proposeRememberedNote({ organizationId: orgId, propertyId, content: text }),
        null
      );
      await assertRejects(
        () =>
          executeSuggestion(
            twin,
            { approver },
            { expectedVersion: twin.payload_version, mode: 'approved' }
          ),
        Error,
        'This no longer applies.'
      );
      assertEquals((await getSuggestion(twin.id))?.result, { error_code: 'memory_exists' });
    } finally {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: before.enabled,
        autonomy: before.autonomy,
        notifyGuest: before.notifyGuest,
        disabledPropertyIds: before.disabledPropertyIds,
        updatedBy: ownerId,
      });
      if (memoryId) await sb.from('agent_memories').delete().eq('id', memoryId);
      await sb
        .from('agent_suggestions')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
    }
  },
});

Deno.test({
  name: 'reviseSuggestionAsHost: a failed note proposal still saves the revision',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { property, org, orgId, propertyId, ownerId } = await seedTarget();
    const startedAt = new Date().toISOString();
    try {
      const payload = {
        label: `Fix sink ${TAG}`,
        category: 'Plumbing',
        priority: 'normal',
        scheduled_on: '2026-12-28',
      };
      const { row } = await createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: 'maintenance_triage',
        actionType: 'maintenance.create_item',
        title: payload.label,
        priority: 'normal',
        certainty: 'clear',
        payload,
        evidence: [],
        dedupeKey: `${TAG}:revise`,
      });
      const access = {
        user: { id: ownerId, email: `${TAG}@example.test` },
        property,
        org,
        accessKind: 'owner' as const,
        permissions: [],
      };
      const tracked: Record<string, unknown>[] = [];
      const warn = console.warn;
      console.warn = () => {};
      let result;
      try {
        result = await reviseSuggestionAsHost(
          {
            row,
            access: access as never,
            req: new Request('http://localhost/agent-suggestions', { method: 'POST' }),
            instruction: 'Move it to Monday, Mang Jun is our plumber',
            canRemember: true,
          },
          {
            revisePayload: async () => ({
              payload: { ...payload, scheduled_on: '2026-12-29' },
              remember: 'Mang Jun is our plumber',
            }),
            proposeNote: () => Promise.reject(new Error('boom')),
            track: async (_row, _access, _req, _decision, extra) => {
              tracked.push(extra ?? {});
            },
          }
        );
      } finally {
        console.warn = warn;
      }
      assertEquals(result.note, null);
      assertEquals(tracked, [{ note_suggested: false }]);
      assertEquals(result.row.revision_count, 1);
      assertEquals((result.row.payload as { scheduled_on: string }).scheduled_on, '2026-12-29');
      const { data: logs } = await sb
        .from('activity_log')
        .select('action')
        .eq('action', 'agent.suggestion_revised')
        .eq('target_id', row.id);
      assertEquals(logs?.length, 1);
    } finally {
      await sb
        .from('activity_log')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt)
        .eq('action', 'agent.suggestion_revised');
      await sb
        .from('agent_suggestions')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
    }
  },
});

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

const { proposeRememberedNote, REMEMBER_SKILL_ID } =
  await import('../_shared/agents/agentDecisions.ts');
const { createSuggestion, executeSuggestion, undoSuggestion, getSuggestion } =
  await import('../_shared/agents/agentSuggestions.ts');
const { getAgentOrgSettings, upsertAgentOrgSettings } =
  await import('../_shared/agents/agentSettings.ts');
const { maintenanceGuestNote } = await import('../_shared/agents/agentActions.ts');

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
      const { row: source } = await createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: 'guest_message_triage',
        actionType: 'maintenance.create_item',
        title: 'Fix leaking sink',
        priority: 'high',
        certainty: 'clear',
        payload: {
          label: 'Fix leaking sink',
          category: 'Plumbing',
          priority: 'high',
          scheduled_on: '2026-12-28',
          notes: null,
          recurrence_interval: null,
          conversation_id: null,
          notify_guest: false,
          guest_note: maintenanceGuestNote('2026-12-28'),
        },
        evidence: [],
        dedupeKey: `${TAG}:source`,
      });

      const note = await proposeRememberedNote({ source, content: `  ${NOTE}  ` });
      assert(note, 'a stated fact becomes a decision');
      assertEquals(note.action_type, 'memory.remember');
      assertEquals(note.skill_id, REMEMBER_SKILL_ID);
      assertEquals(note.status, 'pending');
      assertEquals(note.property_id, propertyId);
      assertEquals(note.payload, { content: NOTE, kind: 'fact' });
      assertEquals(note.title, NOTE);

      const again = await proposeRememberedNote({ source, content: NOTE.toUpperCase() });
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
      assertEquals(await proposeRememberedNote({ source, content: NOTE }), null);

      await upsertAgentOrgSettings({
        organizationId: orgId,
        autonomy: { ...before.autonomy, 'memory.remember': 'off' },
        updatedBy: ownerId,
      });
      assertEquals(
        await proposeRememberedNote({ source, content: `Gate code is in the lockbox ${TAG}.` }),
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

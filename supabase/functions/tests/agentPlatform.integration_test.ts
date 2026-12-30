/**
 * Agent platform end to end against the local stack (#846), with a fake extractor (no model).
 *
 * guest message -> outbox trigger -> worker -> pending decision (dedupe + evidence merge)
 * -> approve (hash-bound, single winner) -> maintenance item -> undo -> auto mode -> gates.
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

const { processAgentEvent } = await import('../_shared/agents/agentWorker.ts');
const {
  executeSuggestion,
  undoSuggestion,
  getSuggestion,
  SuggestionConflictError,
  editSuggestionPayload,
  refreshSuggestionForToday,
  expireStaleSuggestions,
  reopenFailedSuggestion,
  declineSuggestion,
  createSuggestion,
  listSuggestions,
} = await import('../_shared/agents/agentSuggestions.ts');
const { maintenanceGuestNote } = await import('../_shared/agents/guestNote.ts');
const { manilaTodayYmd } = await import('../_shared/calendarAvailabilityManila.ts');
const { getAgentOrgSettings, upsertAgentOrgSettings } =
  await import('../_shared/agents/agentSettings.ts');
const { fileGuestMaintenanceReport } = await import('../_shared/agents/guestReportDecision.ts');

const sb = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_ROLE_KEY);
const TAG = `agent-test-${Date.now()}`;

type Issue = {
  category: 'Plumbing' | 'Electrical';
  severity: 'high';
  impact: 'degrades_stay';
  title: string;
  summary: string;
  location: string | null;
  explicit: boolean;
  message_index: number;
};

function fakeExtractor(issues: (count: number) => Issue[]) {
  const calls: string[][] = [];
  return {
    calls,
    extractor: async (input: { messages: string[] }) => {
      calls.push(input.messages);
      return {
        issues: issues(input.messages.length),
        model: 'fake',
        inputTokens: 10,
        outputTokens: 5,
        credits: 0,
      };
    },
  };
}

// The local stack keeps platform AI off; the kill switch itself is covered by aiUsageService tests.
const deps = (fake: ReturnType<typeof fakeExtractor>) => ({
  extractor: fake.extractor,
  hostNotes: async () => [],
  aiBlocker: async () => null,
});

const issueOf =
  (category: Issue['category'], title: string) =>
  (n: number): Issue[] => [
    {
      category,
      severity: 'high',
      impact: 'degrades_stay',
      title,
      summary: `${title}.`,
      location: null,
      explicit: true,
      message_index: n,
    },
  ];
const leak = issueOf('Plumbing', 'Fix leaking bathroom faucet');
const outlet = issueOf('Electrical', 'Fix sparking outlet');

async function hasOpenItem(propertyId: string, category: string): Promise<boolean> {
  const { count } = await sb
    .from('maintenance_items')
    .select('id', { count: 'exact', head: true })
    .eq('property_id', propertyId)
    .ilike('category', category)
    .is('completed_at', null)
    .gte('created_at', new Date(Date.now() - 72 * 3600_000).toISOString());
  return (count ?? 0) > 0;
}

async function setup() {
  const { data: conv } = await sb
    .from('social_conversations')
    .select('id, organization_id, property_id')
    .not('property_id', 'is', null)
    .limit(1)
    .maybeSingle();
  if (!conv) throw new Error('No property conversation in the local seed. Run `bun run db:reset`.');
  const { data: org } = await sb
    .from('organizations')
    .select('owner_id')
    .eq('id', conv.organization_id)
    .single();
  return {
    orgId: conv.organization_id as string,
    propertyId: conv.property_id as string,
    conversationId: conv.id as string,
    ownerId: org!.owner_id as string,
  };
}

async function sendGuestMessage(
  orgId: string,
  conversationId: string,
  body: string,
  source: string | null = null
) {
  const { error } = await sb.from('social_messages').insert({
    organization_id: orgId,
    conversation_id: conversationId,
    direction: 'inbound',
    body_text: body,
    sent_at: new Date().toISOString(),
    external_message_id: `${TAG}-${crypto.randomUUID()}`,
    source,
  });
  if (error) throw new Error(`insert message: ${error.message}`);
}

async function takeDueEvent(dedupeKey: string) {
  const { data } = await sb
    .from('agent_events')
    .update({
      status: 'processing',
      attempts: 1,
      locked_until: new Date(Date.now() + 60_000).toISOString(),
    })
    .eq('dedupe_key', dedupeKey)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();
  if (!data) throw new Error(`no pending event for ${dedupeKey}`);
  return data;
}

/** A little early: the database container's clock can lag this machine's, and cleanup uses this. */
const startOfRun = () => new Date(Date.now() - 5_000).toISOString();

Deno.test({
  name: 'agent platform: message to decision to maintenance item, end to end',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId, conversationId, ownerId } = await setup();
    const before = await getAgentOrgSettings(orgId);
    const startedAt = startOfRun();
    const dedupeKey = `inbox.guest_message:${conversationId}`;
    const approver = {
      userId: ownerId,
      email: `${TAG}@example.test`,
      actor: { actorType: 'org_owner' as const, source: 'dashboard' as const, userId: ownerId },
    };
    try {
      // Off: the trigger does not even enqueue.
      await upsertAgentOrgSettings({ organizationId: orgId, enabled: false, updatedBy: ownerId });
      await sendGuestMessage(orgId, conversationId, 'hello while off');
      const { count: offCount } = await sb
        .from('agent_events')
        .select('id', { count: 'exact', head: true })
        .eq('dedupe_key', dedupeKey)
        .eq('status', 'pending')
        .gte('created_at', startedAt);
      assertEquals(offCount, 0);

      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: true,
        autonomy: { 'maintenance.create_item': 'suggest' },
        updatedBy: ownerId,
      });

      // Burst of two messages coalesces into one event and one extractor call.
      await sendGuestMessage(orgId, conversationId, 'Hi, we just checked in');
      await sendGuestMessage(orgId, conversationId, 'The bathroom faucet is leaking a lot');
      const fake = fakeExtractor(leak);
      const event = await takeDueEvent(dedupeKey);
      assert(event.coalesced_count >= 1);
      const first = await processAgentEvent(event, deps(fake));
      assertEquals(first.status, 'proposed', JSON.stringify(first));
      assertEquals(fake.calls.length, 1);
      assert(fake.calls[0].some((m) => m.includes('faucet')));

      const { data: pending } = await sb
        .from('agent_suggestions')
        .select('*')
        .eq('organization_id', orgId)
        .eq('status', 'pending')
        .like('dedupe_key', `maintenance:${propertyId}:${conversationId}:plumbing`)
        .single();
      assertEquals(pending.action_type, 'maintenance.create_item');
      // An open item in the same category (seed data) makes it "unsure" instead of "clear".
      assertEquals(
        pending.certainty,
        (await hasOpenItem(propertyId, 'Plumbing')) ? 'unsure' : 'clear'
      );
      assertEquals(pending.evidence.length, 1);
      const { data: run } = await sb
        .from('agent_runs')
        .select('*')
        .eq('id', pending.run_id)
        .single();
      assertEquals(run.status, 'proposed');
      assertEquals(run.prompt_id, 'agent_triage');

      // Same issue again: evidence merges into the same decision; only new messages are read.
      await sendGuestMessage(orgId, conversationId, 'Still leaking, the floor is wet now');
      const second = await processAgentEvent(await takeDueEvent(dedupeKey), deps(fake));
      assertEquals(second.status, 'proposed');
      assertEquals(fake.calls[1].length, 1);
      const merged = await getSuggestion(pending.id);
      assertEquals(merged!.status, 'pending');
      assertEquals(merged!.evidence.length, 2);
      // An approval of the card as it looked before the second message must not go through.
      assertEquals(merged!.payload_version, pending.payload_version + 1);

      // Host edits (version bump), then two approvals race: exactly one wins.
      const edited = await editSuggestionPayload(merged!, {
        ...merged!.payload,
        priority: 'urgent',
      });
      assertEquals(edited.payload_version, merged!.payload_version + 1);
      await assertRejects(
        () =>
          executeSuggestion(
            merged!,
            { approver },
            { expectedVersion: merged!.payload_version, mode: 'approved' }
          ),
        SuggestionConflictError
      );
      const results = await Promise.allSettled([
        executeSuggestion(
          edited,
          { approver },
          { expectedVersion: edited.payload_version, mode: 'approved' }
        ),
        executeSuggestion(
          edited,
          { approver },
          { expectedVersion: edited.payload_version, mode: 'approved' }
        ),
      ]);
      assertEquals(results.filter((r) => r.status === 'fulfilled').length, 1);
      const done = await getSuggestion(pending.id);
      assertEquals(done!.status, 'executed');
      const itemId = String(done!.result?.maintenance_item_id);
      const { data: item } = await sb
        .from('maintenance_items')
        .select('*')
        .eq('id', itemId)
        .single();
      assertEquals(item.priority, 'urgent');
      assertEquals(item.source_suggestion_id, pending.id);
      const { count: logCount } = await sb
        .from('activity_log')
        .select('id', { count: 'exact', head: true })
        .eq('action', 'maintenance.task_created')
        .eq('target_id', itemId);
      assertEquals(logCount, 1);

      // Undo removes the item.
      const undone = await undoSuggestion(done!, { approver });
      assertEquals(undone.status, 'undone');
      const { data: gone } = await sb
        .from('maintenance_items')
        .select('id')
        .eq('id', itemId)
        .maybeSingle();
      assertEquals(gone, null);

      // Auto mode: a clear issue runs on its own and is marked as such.
      await upsertAgentOrgSettings({
        organizationId: orgId,
        autonomy: { 'maintenance.create_item': 'auto' },
        updatedBy: ownerId,
      });
      assertEquals(await hasOpenItem(propertyId, 'Electrical'), false);
      const autoFake = fakeExtractor(outlet);
      await sendGuestMessage(orgId, conversationId, 'The outlet by the bed is sparking');
      const auto = await processAgentEvent(await takeDueEvent(dedupeKey), deps(autoFake));
      assertEquals(auto.status, 'auto_executed', JSON.stringify(auto));

      // A failed automatic run must not tell the host a decision is waiting.
      const failedAt = new Date().toISOString();
      await sb.from('properties').update({ archived_at: failedAt }).eq('id', propertyId);
      try {
        await sendGuestMessage(orgId, conversationId, 'The kitchen tap is leaking now');
        await processAgentEvent(await takeDueEvent(dedupeKey), deps(fakeExtractor(leak)));
      } finally {
        await sb.from('properties').update({ archived_at: null }).eq('id', propertyId);
      }
      const { data: superseded } = await sb
        .from('agent_suggestions')
        .select('status')
        .eq('organization_id', orgId)
        .like('dedupe_key', `maintenance:${propertyId}:${conversationId}:plumbing`)
        .gte('created_at', failedAt);
      assertEquals(
        (superseded ?? []).map((row) => row.status),
        ['superseded']
      );
      const { count: waitingAlerts } = await sb
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('type', 'agent_decision_needed')
        .gte('created_at', failedAt);
      assertEquals(waitingAlerts, 0);

      // Guest chat reports: Off leaves the old direct write to the caller, Ask me files a decision.
      const report = {
        organizationId: orgId,
        propertyId,
        conversationId: null,
        guestUserId: ownerId,
        description: 'The balcony door lock is broken',
      };
      await upsertAgentOrgSettings({
        organizationId: orgId,
        autonomy: { 'maintenance.create_item': 'off' },
        updatedBy: ownerId,
      });
      assertEquals(await fileGuestMaintenanceReport(report), 'autonomy_off');
      await upsertAgentOrgSettings({
        organizationId: orgId,
        autonomy: { 'maintenance.create_item': 'suggest' },
        updatedBy: ownerId,
      });
      assertEquals(await fileGuestMaintenanceReport(report), 'filed');

      // Approved a day later: the date moves to today and the code-built note says today.
      const { data: reported } = await sb
        .from('agent_suggestions')
        .select('*')
        .eq('organization_id', orgId)
        .eq('status', 'pending')
        .gte('created_at', startedAt)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      const today = manilaTodayYmd();
      const yesterday = new Date(Date.parse(`${today}T12:00:00+08:00`) - 86_400_000)
        .toISOString()
        .slice(0, 10);
      const dayOld = await editSuggestionPayload(reported, {
        ...reported.payload,
        scheduled_on: yesterday,
        notify_guest: true,
        guest_note: maintenanceGuestNote(yesterday, yesterday),
      });
      await assertRejects(
        () => refreshSuggestionForToday({ ...dayOld, payload_version: 0 }, today),
        SuggestionConflictError
      );
      const refreshed = await refreshSuggestionForToday(dayOld, today);
      assertEquals(refreshed.payload_version, dayOld.payload_version + 1);
      assertEquals(refreshed.payload.scheduled_on, today);
      assertEquals(refreshed.payload.guest_note, maintenanceGuestNote(today, today));
      assertEquals(refreshed.edited, dayOld.edited);
      const { row: approvedLate } = await executeSuggestion(
        refreshed,
        { approver },
        { expectedVersion: refreshed.payload_version, mode: 'approved' }
      );
      const { data: lateItem } = await sb
        .from('maintenance_items')
        .select('scheduled_on')
        .eq('id', String(approvedLate.result?.maintenance_item_id))
        .single();
      assertEquals(String(lateItem?.scheduled_on).slice(0, 10), today);

      // A long burst: the newest messages reach the extractor, not the oldest sixteen.
      for (let i = 1; i <= 20; i++) {
        await sendGuestMessage(orgId, conversationId, i === 20 ? 'NEWEST the sink broke' : `m${i}`);
      }
      const burst = await processAgentEvent(await takeDueEvent(dedupeKey), deps(fake));
      assert(burst.status !== 'failed', JSON.stringify(burst));
      assert(fake.calls[fake.calls.length - 1].some((m) => m.includes('NEWEST')));

      // A guest report never expires unseen; a failed automatic run comes back as pending.
      const { data: guestPending } = await sb
        .from('agent_suggestions')
        .select('id')
        .eq('organization_id', orgId)
        .eq('status', 'pending')
        .eq('skill_id', 'guest_message_triage')
        .gte('created_at', startedAt)
        .limit(1)
        .single();
      await sb
        .from('agent_suggestions')
        .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
        .eq('id', guestPending!.id);
      await expireStaleSuggestions();
      assertEquals((await getSuggestion(guestPending!.id))!.status, 'pending');
      await sb
        .from('agent_suggestions')
        .update({ status: 'failed', result: { error_code: 'execute_failed' } })
        .eq('id', guestPending!.id);
      const reopened = await reopenFailedSuggestion(guestPending!.id);
      assertEquals(reopened?.status, 'pending');
      assertEquals(reopened?.result, null);
      const declined = await declineSuggestion(reopened!, {
        userId: ownerId,
        reason: 'not_an_issue',
        note: 'Seed note',
      });
      assertEquals(declined.status, 'declined');
      assertEquals(declined.decision_reason, 'not_an_issue');
      assertEquals(declined.decided_by, ownerId);

      // Excluded property: the gate skips without calling the extractor.
      await upsertAgentOrgSettings({
        organizationId: orgId,
        disabledPropertyIds: [propertyId],
        updatedBy: ownerId,
      });
      await sendGuestMessage(orgId, conversationId, 'One more leak');
      const callsBefore = fake.calls.length;
      const gated = await processAgentEvent(await takeDueEvent(dedupeKey), deps(fake));
      assertEquals(gated.status, 'skipped');
      assertEquals(gated.reason, 'agents_off');
      assertEquals(fake.calls.length, callsBefore);
    } finally {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: before.enabled,
        autonomy: before.autonomy,
        notifyGuest: before.notifyGuest,
        disabledPropertyIds: before.disabledPropertyIds,
        updatedBy: ownerId,
      });
      const { data: made } = await sb
        .from('agent_suggestions')
        .select('id, result')
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
      const itemIds = (made ?? [])
        .map((s) => (s.result as Record<string, unknown> | null)?.maintenance_item_id)
        .filter((id): id is string => typeof id === 'string');
      if (itemIds.length) await sb.from('maintenance_items').delete().in('id', itemIds);
      await sb
        .from('agent_suggestions')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
      await sb
        .from('agent_runs')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
      await sb
        .from('agent_events')
        .delete()
        .eq('organization_id', orgId)
        .gte('created_at', startedAt);
      await sb.from('social_messages').delete().like('external_message_id', `${TAG}-%`);
      await sb
        .from('notifications')
        .delete()
        .eq('organization_id', orgId)
        .like('type', 'agent_%')
        .gte('created_at', startedAt);
    }
  },
});

Deno.test({
  name: 'agent health rollup: triage runs only, model time from the extract step',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId } = await setup();
    const seededAt = '2999-01-01T00:00:00Z';
    const { data: rows, error } = await sb
      .from('agent_runs')
      .insert([
        {
          organization_id: orgId,
          created_at: seededAt,
          skill_id: 'guest_message_triage',
          status: 'proposed',
          latency_ms: 2500,
          steps: [
            { name: 'load', ms: 40, outcome: 'ok' },
            { name: 'extract', ms: 400, outcome: 'ok' },
          ],
        },
        {
          organization_id: orgId,
          created_at: seededAt,
          skill_id: 'inbox.guest_message',
          status: 'failed',
          latency_ms: 90,
          steps: [],
        },
        {
          organization_id: orgId,
          created_at: seededAt,
          skill_id: 'maintenance_repeat',
          status: 'noop',
          latency_ms: 5,
          steps: [],
        },
        {
          organization_id: orgId,
          created_at: seededAt,
          skill_id: 'guest_message_triage',
          status: 'skipped',
          latency_ms: 3,
          steps: [],
        },
      ])
      .select('id');
    if (error) throw new Error(error.message);
    try {
      const { data, error: rpcError } = await sb.rpc('super_admin_agent_health', {
        p_since: seededAt,
      });
      if (rpcError) throw new Error(rpcError.message);
      const triage = (
        data as { dimension: string; key: string; total: number; latency_p50_ms: number }[]
      ).filter((r) => r.dimension === 'triage_runs');
      const all = triage.find((r) => r.key === 'all');
      assertEquals(Number(all?.total), 2);
      assertEquals(Number(triage.find((r) => r.key === 'failed')?.total), 1);
      assertEquals(all?.latency_p50_ms, 400);
    } finally {
      await sb
        .from('agent_runs')
        .delete()
        .in(
          'id',
          (rows ?? []).map((r) => r.id)
        );
    }
  },
});

Deno.test({
  name: 'agent worker: a gate that throws puts the event back in the queue',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId, conversationId, ownerId } = await setup();
    const before = await getAgentOrgSettings(orgId);
    const { data: event, error } = await sb
      .from('agent_events')
      .insert({
        organization_id: orgId,
        property_id: propertyId,
        event_type: 'inbox.guest_message',
        subject_type: 'conversation',
        subject_id: conversationId,
        dedupe_key: `${TAG}:gate`,
        status: 'processing',
        attempts: 1,
        locked_until: new Date(Date.now() + 60_000).toISOString(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    try {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: true,
        disabledPropertyIds: [],
        updatedBy: ownerId,
      });
      const result = await processAgentEvent(event, {
        ...deps(fakeExtractor(leak)),
        aiBlocker: () => Promise.reject(new Error('settings read failed')),
      });
      assertEquals(result.status, 'retry');
      const { data: row } = await sb
        .from('agent_events')
        .select('status, locked_until')
        .eq('id', event.id)
        .single();
      assertEquals(row, { status: 'pending', locked_until: null });
    } finally {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: before.enabled,
        disabledPropertyIds: before.disabledPropertyIds,
        updatedBy: ownerId,
      });
      await sb.from('agent_runs').delete().eq('event_id', event.id);
      await sb.from('agent_events').delete().eq('id', event.id);
    }
  },
});

Deno.test({
  name: 'claim_agent_events: a row whose worker died five times is closed as dead',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId, conversationId } = await setup();
    const expired = (key: string, attempts: number) => ({
      organization_id: orgId,
      property_id: propertyId,
      event_type: 'inbox.guest_message',
      subject_type: 'conversation',
      subject_id: conversationId,
      dedupe_key: `${TAG}:${key}`,
      status: 'processing',
      attempts,
      available_at: '2000-01-01T00:00:00Z',
      locked_until: '2000-01-01T00:07:00Z',
    });
    const { data: rows, error } = await sb
      .from('agent_events')
      .insert([expired('spent', 5), expired('retry', 4)])
      .select('id, attempts');
    if (error) throw new Error(error.message);
    const spent = rows.find((r) => r.attempts === 5)!.id;
    const retry = rows.find((r) => r.attempts === 4)!.id;
    try {
      const { data: claimed, error: claimError } = await sb.rpc('claim_agent_events', {
        p_limit: 1,
        p_lock_seconds: 60,
        p_max_attempts: 5,
      });
      if (claimError) throw new Error(claimError.message);
      assertEquals(
        (claimed as { id: string }[]).map((r) => r.id),
        [retry]
      );
      const { data: dead } = await sb
        .from('agent_events')
        .select('status, last_error')
        .eq('id', spent)
        .single();
      assertEquals(dead, { status: 'dead', last_error: 'attempts_exhausted' });
    } finally {
      await sb.from('agent_events').delete().in('id', [spent, retry]);
    }
  },
});

Deno.test({
  name: 'listSuggestions: urgent work comes first across pages, however old it is',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId } = await setup();
    const file = async (key: string, priority: 'urgent' | 'normal', createdAt: string) => {
      const { row } = await createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: 'guest_message_triage',
        actionType: 'maintenance.create_item',
        title: `${key} ${TAG}`,
        priority,
        certainty: 'likely',
        payload: { label: key, category: 'Plumbing', priority, scheduled_on: '2999-01-01' },
        evidence: [],
        dedupeKey: `${TAG}:${key}`,
      });
      await sb
        .from('agent_suggestions')
        .update({ created_at: createdAt, updated_at: createdAt })
        .eq('id', row.id);
      return row.id;
    };
    const ids: string[] = [];
    const walk = async (filter: 'pending' | 'declined') => {
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page = await listSuggestions({
          organizationId: orgId,
          propertyIds: [propertyId],
          filter,
          cursor,
          limit: 2,
        });
        seen.push(...page.rows.map((r) => r.id));
        cursor = page.nextCursor;
      } while (cursor);
      return seen.filter((id) => ids.includes(id));
    };
    try {
      const urgentOld = await file('urgent-old', 'urgent', '2026-01-01T00:00:00.123456Z');
      const normalA = await file('normal-a', 'normal', '2026-01-02T00:00:00Z');
      const normalB = await file('normal-b', 'normal', '2026-01-02T00:00:00Z');
      const normalNew = await file('normal-new', 'normal', '2026-01-03T00:00:00Z');
      const urgentNew = await file('urgent-new', 'urgent', '2026-01-04T00:00:00Z');
      ids.push(urgentOld, normalA, normalB, normalNew, urgentNew);
      const ties = [normalA, normalB].sort();
      assertEquals(await walk('pending'), [urgentOld, urgentNew, ...ties, normalNew]);

      await sb.from('agent_suggestions').update({ status: 'declined' }).in('id', ids);
      assertEquals(await walk('declined'), [
        urgentNew,
        normalNew,
        ...ties.slice().reverse(),
        urgentOld,
      ]);
    } finally {
      await sb.from('agent_suggestions').delete().like('dedupe_key', `${TAG}:%`);
    }
  },
});

Deno.test({
  name: 'agent worker: maintenance items Off means no model and no recall call',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, conversationId, ownerId } = await setup();
    const before = await getAgentOrgSettings(orgId);
    const startedAt = startOfRun();
    const dedupeKey = `inbox.guest_message:${conversationId}`;
    try {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: true,
        disabledPropertyIds: [],
        autonomy: { 'maintenance.create_item': 'off' },
        updatedBy: ownerId,
      });
      await sendGuestMessage(orgId, conversationId, 'The bathroom faucet is leaking');
      const fake = fakeExtractor(leak);
      let recalls = 0;
      const event = await takeDueEvent(dedupeKey);
      const result = await processAgentEvent(event, {
        ...deps(fake),
        hostNotes: () => {
          recalls += 1;
          return Promise.resolve([]);
        },
      });
      assertEquals([fake.calls.length, recalls], [0, 0]);
      assertEquals([result.status, result.reason], ['noop', 'autonomy_off']);
      // The cursor still moves, so turning it back on does not triage old messages.
      const { data: settled } = await sb
        .from('agent_events')
        .select('status, payload')
        .eq('id', event.id)
        .single();
      assertEquals(settled!.status, 'done');
      assert(typeof settled!.payload.cursor === 'string');
    } finally {
      await upsertAgentOrgSettings({
        organizationId: orgId,
        enabled: before.enabled,
        autonomy: before.autonomy,
        disabledPropertyIds: before.disabledPropertyIds,
        updatedBy: ownerId,
      });
      for (const table of ['agent_runs', 'agent_events']) {
        await sb.from(table).delete().eq('organization_id', orgId).gte('created_at', startedAt);
      }
      await sb.from('social_messages').delete().like('external_message_id', `${TAG}-%`);
    }
  },
});

Deno.test({
  name: 'createSuggestion: every merged guest report is kept, also when they arrive together',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { orgId, propertyId } = await setup();
    const key = `${TAG}:merge`;
    const file = (n: number) =>
      createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: 'guest_chat_report',
        actionType: 'maintenance.create_item',
        title: key,
        priority: 'high',
        certainty: 'clear',
        payload: {
          label: key,
          category: 'Plumbing',
          priority: 'high',
          scheduled_on: '2999-01-01',
        },
        evidence: [{ kind: 'guest_report', excerpt: `report ${n}` }],
        dedupeKey: key,
      });
    try {
      const { row } = await file(0);
      for (let n = 1; n <= 9; n++) await file(n);
      await Promise.all([10, 11, 12].map(file));
      const merged = await getSuggestion(row.id);
      const words = merged!.evidence.map((e) => e.excerpt).sort();
      assertEquals(words, Array.from({ length: 13 }, (_, n) => `report ${n}`).sort());
      assertEquals(merged!.payload_version, 13);
      await file(3);
      assertEquals((await getSuggestion(row.id))!.payload_version, 13);
    } finally {
      await sb.from('agent_suggestions').delete().eq('dedupe_key', key);
    }
  },
});

/** Agents on for the seeded chat, with everything the test made removed after. */
async function withAgents(
  mode: 'suggest' | 'auto',
  run: (ctx: Awaited<ReturnType<typeof setup>> & { startedAt: string }) => Promise<void>
) {
  const ctx = await setup();
  const before = await getAgentOrgSettings(ctx.orgId);
  const startedAt = startOfRun();
  await upsertAgentOrgSettings({
    organizationId: ctx.orgId,
    enabled: true,
    notifyGuest: true,
    disabledPropertyIds: [],
    autonomy: { 'maintenance.create_item': mode },
    updatedBy: ctx.ownerId,
  });
  try {
    await run({ ...ctx, startedAt });
  } finally {
    await upsertAgentOrgSettings({
      organizationId: ctx.orgId,
      enabled: before.enabled,
      autonomy: before.autonomy,
      notifyGuest: before.notifyGuest,
      disabledPropertyIds: before.disabledPropertyIds,
      updatedBy: ctx.ownerId,
    });
    const { data: made } = await sb
      .from('agent_suggestions')
      .select('id')
      .eq('organization_id', ctx.orgId)
      .gte('created_at', startedAt);
    const ids = (made ?? []).map((row) => row.id);
    if (ids.length) await sb.from('maintenance_items').delete().in('source_suggestion_id', ids);
    for (const table of ['agent_suggestions', 'agent_runs', 'agent_events']) {
      await sb.from(table).delete().eq('organization_id', ctx.orgId).gte('created_at', startedAt);
    }
    await sb.from('social_messages').delete().like('external_message_id', `${TAG}-%`);
    await sb
      .from('notifications')
      .delete()
      .eq('organization_id', ctx.orgId)
      .like('type', 'agent_%')
      .gte('created_at', startedAt);
  }
}

const decisionsSince = async (orgId: string, startedAt: string) =>
  (
    await sb
      .from('agent_suggestions')
      .select('*')
      .eq('organization_id', orgId)
      .eq('action_type', 'maintenance.create_item')
      .gte('created_at', startedAt)
      .order('created_at')
  ).data ?? [];

const heater = (category: 'Plumbing' | 'Appliance', severity: 'high' | 'urgent' = 'high') => ({
  category,
  severity,
  impact: 'degrades_stay' as const,
  title: 'Fix water heater',
  summary: 'The water heater does not work.',
  location: null,
  explicit: true,
  message_index: 1,
});

Deno.test({
  name: 'imported and backfilled messages never start triage and are never read by it',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('suggest', async ({ orgId, conversationId }) => {
      const dedupeKey = `inbox.guest_message:${conversationId}`;
      for (const source of ['import', 'reconcile']) {
        await sendGuestMessage(orgId, conversationId, `OLD ${source}: the sink is broken`, source);
      }
      const { count } = await sb
        .from('agent_events')
        .select('id', { count: 'exact', head: true })
        .eq('dedupe_key', dedupeKey)
        .eq('status', 'pending');
      assertEquals(count, 0);

      await sendGuestMessage(orgId, conversationId, 'NEW: the faucet leaks', 'webhook');
      const fake = fakeExtractor(leak);
      await processAgentEvent(await takeDueEvent(dedupeKey), deps(fake));
      assertEquals(
        fake.calls[0].filter((m) => /OLD|NEW/.test(m)),
        ['NEW: the faucet leaks']
      );
    }),
});

Deno.test({
  name: 'Meta import and reconcile mark what they store, so history cannot start triage',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('auto', async ({ orgId }) => {
      const { syncMetaConversationToDb } = await import('../_shared/metaInboxBackfill.ts');
      const pageId = `${TAG}-page`;
      const { data: connection, error } = await sb
        .from('social_channel_connections')
        .select('*')
        .eq('organization_id', orgId)
        .limit(1)
        .single();
      if (error) throw new Error(error.message);
      const made: string[] = [];
      try {
        for (const source of ['import', 'reconcile'] as const) {
          const id = await syncMetaConversationToDb({
            orgId,
            connection,
            platform: 'facebook',
            pageId,
            source,
            conv: {
              id: `${TAG}-${source}`,
              participants: { data: [{ id: `${TAG}-guest-${source}`, name: 'Seed Guest' }] },
              messages: {
                data: [
                  {
                    id: `${TAG}-meta-${source}`,
                    message: 'The sink is broken',
                    created_time: '2026-01-01T00:00:00.000Z',
                    from: { id: `${TAG}-guest-${source}` },
                  },
                ],
              },
            } as unknown as Parameters<typeof syncMetaConversationToDb>[0]['conv'],
          });
          made.push(id!);
          const { data: stored } = await sb
            .from('social_messages')
            .select('source')
            .eq('external_message_id', `${TAG}-meta-${source}`)
            .single();
          assertEquals(stored?.source, source);
        }
        const { count } = await sb
          .from('agent_events')
          .select('id', { count: 'exact', head: true })
          .in('subject_id', made);
        assertEquals(count, 0);
      } finally {
        await sb.from('social_conversations').delete().in('id', made);
      }
    }),
});

Deno.test({
  name: 'a chat that never pauses is still triaged two minutes after its first message',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('suggest', async ({ orgId, conversationId }) => {
      const dedupeKey = `inbox.guest_message:${conversationId}`;
      const pending = () =>
        sb
          .from('agent_events')
          .select('id, created_at, available_at')
          .eq('dedupe_key', dedupeKey)
          .eq('status', 'pending')
          .single();
      await sendGuestMessage(orgId, conversationId, 'The aircon is dead');
      const { data: first } = await pending();
      // As if that message came 100 s ago: 45 more seconds would be past the two minutes.
      const started = Date.now() - 100_000;
      await sb
        .from('agent_events')
        .update({
          created_at: new Date(started).toISOString(),
          available_at: new Date(started + 45_000).toISOString(),
        })
        .eq('id', first!.id);
      await sendGuestMessage(orgId, conversationId, 'and it is so hot');
      const { data: later } = await pending();
      assertEquals(Date.parse(later!.available_at) - started, 120_000);
    }),
});

for (const first of ['chat tool', 'triage'] as const) {
  Deno.test({
    name: `one report makes one task when the ${first} sees it first`,
    sanitizeOps: false,
    sanitizeResources: false,
    fn: () =>
      withAgents('auto', async ({ orgId, propertyId, conversationId, ownerId, startedAt }) => {
        const dedupeKey = `inbox.guest_message:${conversationId}`;
        const tool = (description = 'The water heater does not work') =>
          fileGuestMaintenanceReport({
            organizationId: orgId,
            propertyId,
            conversationId,
            guestUserId: ownerId,
            description,
          });
        // The keyword match says Appliance; the model may say Plumbing.
        const triage = async () => {
          await sendGuestMessage(orgId, conversationId, 'The water heater does not work');
          await processAgentEvent(
            await takeDueEvent(dedupeKey),
            deps(fakeExtractor((() => [heater('Plumbing')]) as never))
          );
        };
        const items = async () =>
          (
            await sb
              .from('maintenance_items')
              .select('id')
              .in(
                'source_suggestion_id',
                (await decisionsSince(orgId, startedAt)).map((row) => row.id)
              )
          ).data ?? [];
        if (first === 'chat tool') {
          assertEquals(await tool(), 'auto_done');
          await triage();
        } else {
          await triage();
          await tool();
        }
        const [decision, ...others] = await decisionsSince(orgId, startedAt);
        assertEquals([decision.status, others.length], ['auto_executed', 0]);
        assertEquals((await items()).length, 1);
        // The second sighting is kept on the decision it belongs to.
        assertEquals(decision.evidence.length, 2);

        // Something else in the same chat is its own task.
        await tool('The wifi is down');
        assertEquals((await items()).length, 2);

        // Once the task is done, the same thing breaking again is a new report.
        await sb
          .from('maintenance_items')
          .update({ completed_at: new Date().toISOString() })
          .eq('source_suggestion_id', decision.id);
        await tool();
        assertEquals((await items()).length, 3);
      }),
  });
}

Deno.test({
  name: 'the chat tool and triage filing one report at the same moment make one task',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('suggest', async ({ orgId, propertyId, conversationId, startedAt }) => {
      const report = (category: string, excerpt: string) =>
        createSuggestion({
          organizationId: orgId,
          propertyId,
          skillId: 'guest_chat_report',
          actionType: 'maintenance.create_item',
          title: 'Water heater issue reported by a guest',
          priority: 'high',
          certainty: 'clear',
          payload: {
            label: 'Water heater issue reported by a guest',
            category,
            priority: 'high',
            scheduled_on: '2999-01-01',
            conversation_id: conversationId,
          },
          evidence: [
            {
              kind: 'guest_report',
              excerpt,
              subject: { category: category as never, thing: 'Water heater', area: null },
            },
          ],
          dedupeKey: `maintenance:${propertyId}:${conversationId}:${category.toLowerCase()}`,
        });
      const filed = await Promise.all([
        report('Appliance', 'from the chat tool'),
        report('Plumbing', 'from triage'),
      ]);
      const rows = await decisionsSince(orgId, startedAt);
      assertEquals([rows.length, rows[0].evidence.length], [1, 2]);
      assertEquals(filed.filter((outcome) => outcome.created).length, 1);
    }),
});

Deno.test({
  name: 'an open task whose report turns urgent alerts the host and makes no second task',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('auto', async ({ orgId, propertyId, conversationId, ownerId, startedAt }) => {
      const tool = (description: string) =>
        fileGuestMaintenanceReport({
          organizationId: orgId,
          propertyId,
          conversationId,
          guestUserId: ownerId,
          description,
        });
      await tool('The faucet drips');
      await tool('The faucet broke and the floor is flooding');
      await tool('The faucet is still flooding the floor');
      const rows = await decisionsSince(orgId, startedAt);
      assertEquals(rows.length, 1);
      const { data: alerts } = await sb
        .from('notifications')
        .select('type, title')
        .eq('organization_id', orgId)
        .like('title', 'More urgent%')
        .gte('created_at', startedAt);
      assertEquals(alerts, [
        { type: 'agent_action_done', title: 'More urgent: Faucet issue reported by a guest' },
      ]);
    }),
});

Deno.test({
  name: 'one chat keeps one card per problem, and a more urgent report raises it',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('suggest', async ({ orgId, propertyId, conversationId, ownerId, startedAt }) => {
      const dedupeKey = `inbox.guest_message:${conversationId}`;
      await fileGuestMaintenanceReport({
        organizationId: orgId,
        propertyId,
        conversationId,
        guestUserId: ownerId,
        description: 'The water heater does not work',
      });
      const [card] = await decisionsSince(orgId, startedAt);
      assertEquals([card.priority, card.payload.category], ['high', 'Appliance']);

      const triage = async (issues: ReturnType<typeof heater>[]) => {
        await sendGuestMessage(orgId, conversationId, 'More about the problems here');
        await processAgentEvent(
          await takeDueEvent(dedupeKey),
          deps(fakeExtractor((() => issues) as never))
        );
      };
      await triage([heater('Plumbing', 'urgent')]);
      const [raised, ...others] = await decisionsSince(orgId, startedAt);
      assertEquals(others.length, 0);
      const today = manilaTodayYmd();
      assertEquals(
        [raised.priority, raised.payload.priority, raised.payload.scheduled_on],
        ['urgent', 'urgent', today]
      );
      assertEquals(raised.payload.guest_note, maintenanceGuestNote(today, today));
      assert(String(raised.payload.notes).includes('Urgency: Urgent'));
      const { count: alerts } = await sb
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('type', 'agent_decision_needed')
        .gte('created_at', startedAt);
      assertEquals(alerts, 2);

      // A calmer report never lowers it, and two problems in one run stay two cards.
      await triage([
        heater('Plumbing'),
        {
          ...heater('Plumbing'),
          category: 'Utilities' as never,
          title: 'Wifi down',
          summary: 'No wifi.',
        },
      ]);
      const cards = await decisionsSince(orgId, startedAt);
      assertEquals(
        cards.map((row) => [row.payload.category, row.priority]),
        [
          ['Appliance', 'urgent'],
          ['Utilities', 'high'],
        ]
      );
    }),
});

Deno.test({
  name: 'agent settings: a save based on an older version is refused and changes nothing',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withAgents('auto', async ({ orgId, ownerId }) => {
      const opened = await getAgentOrgSettings(orgId);
      const save = (patch: object, expectedUpdatedAt: string | null) =>
        upsertAgentOrgSettings({
          organizationId: orgId,
          updatedBy: ownerId,
          expectedUpdatedAt,
          ...patch,
        });
      await save({ enabled: false }, opened.updatedAt);
      for (const old of [opened.updatedAt, null]) {
        await assertRejects(() => save({ notifyGuest: false }, old), Error, 'Someone changed');
      }
      const now = await getAgentOrgSettings(orgId);
      assertEquals([now.enabled, now.notifyGuest], [false, opened.notifyGuest]);
    }),
});

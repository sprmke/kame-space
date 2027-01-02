/**
 * agent-suggestions POST, in process against the local stack (#846, Phase 4c): saving, declining
 * or undoing an AI note needs the org leaf `org.settings.aiAssistant:edit` on top of the
 * property leaves.
 *
 * Run with a local stack up:  bun run test:edge:agents
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  applyLocalSupabaseTestEnv,
  LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  LOCAL_SUPABASE_URL,
} from './_localSupabaseEnv.ts';

applyLocalSupabaseTestEnv();
Deno.env.set('EDGE_HANDLER_TEST', '1');

const ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

await import('../agent-suggestions/index.ts');
const { getMountedEdgeHandler } = await import('../_shared/serveEdge.ts');
const { REMEMBER_SKILL_ID } = await import('../_shared/agents/agentDecisions.ts');
const { countActiveMemories, MAX_ACTIVE_MEMORIES_PER_ORG } =
  await import('../_shared/agents/agentMemory.ts');
const { manilaTodayYmd } = await import('../_shared/calendarAvailabilityManila.ts');
const { createSuggestion, executeSuggestion, getSuggestion } =
  await import('../_shared/agents/agentSuggestions.ts');

const handler = getMountedEdgeHandler('agent-suggestions');
const TAG = `org-gate-${Date.now()}`;
const PROPERTY_LEAVES = [
  'maintenance:view',
  'maintenance.reminders:add',
  'maintenance.reminders:delete',
];

const service = {
  apikey: LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${LOCAL_SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
};

async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${LOCAL_SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...service, Prefer: 'return=representation', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`REST ${path} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

type Member = { userId: string; token: string };

async function removeMemberships(userId: string) {
  await rest(`property_members?user_id=eq.${userId}`, { method: 'DELETE' });
  await rest(`organization_members?user_id=eq.${userId}`, { method: 'DELETE' });
}

/**
 * Fixed test accounts, reused across runs: their activity rows are append-only, so the auth
 * users can never be deleted. Memberships are rebuilt each run and removed after.
 */
async function createMember(name: string, orgId: string, propertyId: string, orgLeaves: string[]) {
  const email = `agent-org-gate-${name}@example.com`;
  await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: service,
    body: JSON.stringify({ email, password: 'Org-gate-pass-1!', email_confirm: true }),
  }).then((r) => r.body?.cancel());
  const link = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: service,
    body: JSON.stringify({ type: 'magiclink', email }),
  }).then((r) => r.json());
  const userId = link.id as string;
  await removeMemberships(userId);
  await rest('organization_members', {
    method: 'POST',
    body: JSON.stringify({
      organization_id: orgId,
      user_id: userId,
      role_id: 'ADMIN',
      status: 'active',
      all_listings: false,
      permissions: orgLeaves,
    }),
  });
  await rest('property_members', {
    method: 'POST',
    body: JSON.stringify({
      property_id: propertyId,
      user_id: userId,
      role_id: 'ADMIN',
      permissions: PROPERTY_LEAVES,
      status: 'active',
    }),
  });
  const token = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'magiclink', token_hash: link.hashed_token }),
  })
    .then((r) => r.json())
    .then((j) => j.access_token as string);
  return { userId, token } satisfies Member;
}

async function post(member: Member, body: Record<string, unknown>) {
  const res = await handler!(
    new Request('http://localhost/functions/v1/agent-suggestions', {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${member.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  );
  const json = await res.json();
  return { status: res.status, json };
}

async function list(member: Member, query: string) {
  const res = await handler!(
    new Request(`http://localhost/functions/v1/agent-suggestions?${query}`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${member.token}` },
    })
  );
  return { status: res.status, json: await res.json() };
}

Deno.test({
  name: 'agent-suggestions: AI note decisions need the org AI notes leaf',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    assert(handler, 'agent-suggestions is mounted');
    const [property] = await rest(
      'properties?select=id,organization_id&archived_at=is.null&limit=1'
    );
    const orgId = property.organization_id as string;
    const propertyId = property.id as string;
    const [org] = await rest(`organizations?select=owner_id&id=eq.${orgId}`);
    const ownerId = org.owner_id as string;
    const startedAt = new Date().toISOString();
    const userIds: string[] = [];
    const note = async (key: string) =>
      (
        await createSuggestion({
          organizationId: orgId,
          propertyId,
          skillId: REMEMBER_SKILL_ID,
          actionType: 'memory.remember',
          title: `Gate note ${key} ${TAG}`,
          priority: 'normal',
          certainty: 'clear',
          payload: { content: `Gate note ${key} ${TAG}`, kind: 'fact' },
          evidence: [],
          dedupeKey: `${TAG}:${key}`,
        })
      ).row;

    try {
      const withoutLeaf = await createMember('a', orgId, propertyId, ['org.settings:view']);
      const withLeaf = await createMember('b', orgId, propertyId, [
        'org.settings:view',
        'org.settings.aiAssistant:edit',
      ]);
      userIds.push(withoutLeaf.userId, withLeaf.userId);

      const toApprove = await note('approve');
      const toDecline = await note('decline');
      const saved = await note('undo');
      await executeSuggestion(
        saved,
        {
          approver: {
            userId: ownerId,
            email: null,
            actor: { actorType: 'org_owner', source: 'dashboard', userId: ownerId },
          },
        },
        { expectedVersion: saved.payload_version, mode: 'approved' }
      );

      const approve = {
        action: 'approve',
        suggestion_id: toApprove.id,
        expected_version: toApprove.payload_version,
      };
      const decline = { action: 'decline', suggestion_id: toDecline.id, reason: 'not_an_issue' };
      const undo = { action: 'undo', suggestion_id: saved.id };

      for (const body of [approve, decline, undo]) {
        const res = await post(withoutLeaf, body);
        assertEquals(res.status, 403, `${body.action}: ${JSON.stringify(res.json)}`);
      }
      assertEquals((await getSuggestion(toApprove.id))?.status, 'pending');
      assertEquals((await getSuggestion(toDecline.id))?.status, 'pending');
      assertEquals((await getSuggestion(saved.id))?.status, 'executed');

      for (const body of [approve, decline, undo]) {
        const res = await post(withLeaf, body);
        assertEquals(res.status, 200, `${body.action}: ${JSON.stringify(res.json)}`);
      }
      assertEquals((await getSuggestion(toApprove.id))?.status, 'executed');
      assertEquals((await getSuggestion(toDecline.id))?.status, 'declined');
      assertEquals((await getSuggestion(saved.id))?.status, 'undone');

      const logs = await rest(
        `activity_log?select=action,target_label,metadata&target_id=in.(${toApprove.id},${toDecline.id},${saved.id})`
      );
      assert(logs.length >= 3, JSON.stringify(logs));
      for (const log of logs) {
        assert(!JSON.stringify(log).includes('Gate note'), `note text in ${log.action}`);
      }
    } finally {
      await rest(`agent_memories?content=like.*${TAG}*`, { method: 'DELETE' });
      await rest(
        `agent_suggestions?organization_id=eq.${orgId}&created_at=gte.${encodeURIComponent(startedAt)}`,
        { method: 'DELETE' }
      );
      for (const userId of userIds) await removeMemberships(userId);
    }
  },
});

Deno.test({
  name: 'agent-suggestions: list filters on the server, and a failed save names its own version',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const [property] = await rest(
      'properties?select=id,organization_id&archived_at=is.null&limit=1'
    );
    const orgId = property.organization_id as string;
    const propertyId = property.id as string;
    const [org] = await rest(`organizations?select=slug,owner_id&id=eq.${orgId}`);
    const key = `${TAG}:list`;
    let userId: string | null = null;
    try {
      const member = await createMember('c', orgId, propertyId, [
        'org.settings:view',
        'org.settings.aiAssistant:edit',
      ]);
      userId = member.userId;
      const { row } = await createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: REMEMBER_SKILL_ID,
        actionType: 'memory.remember',
        title: key,
        priority: 'urgent',
        certainty: 'clear',
        payload: { content: `Draft ${TAG}`, kind: 'fact' },
        evidence: [],
        dedupeKey: key,
      });

      const mine = await list(member, `org_slug=${org.slug}&property_id=${propertyId}`);
      assertEquals(mine.status, 200, JSON.stringify(mine.json));
      const found = mine.json.data.decisions.find((d: { id: string }) => d.id === row.id);
      assertEquals(found.can, { decide: true, undo: true, openChat: false, messageGuest: false });
      const other = await list(member, `org_slug=${org.slug}&property_id=${crypto.randomUUID()}`);
      assertEquals(other.json.data, { decisions: [], nextCursor: null });
      const bad = await list(member, `property_id=${propertyId}&cursor=1),status.eq.done`);
      assertEquals(bad.status, 400);

      const missing = MAX_ACTIVE_MEMORIES_PER_ORG - (await countActiveMemories(orgId));
      if (missing > 0) {
        await rest('agent_memories', {
          method: 'POST',
          body: JSON.stringify(
            Array.from({ length: missing }, (_, i) => ({
              organization_id: orgId,
              scope_type: 'organization',
              kind: 'fact',
              content: `Filler ${i} ${TAG}`,
              created_by: org.owner_id,
              updated_by: org.owner_id,
            }))
          ),
        });
      }
      const save = (version: number, content: string) =>
        post(member, {
          action: 'approve',
          suggestion_id: row.id,
          expected_version: version,
          payload: { content: `${content} ${TAG}`, kind: 'fact' },
        });
      const full = await save(1, 'My edit');
      assertEquals([full.status, full.json.code], [409, 'memory_limit']);
      assertEquals(full.json.details, { payloadVersion: 2 });
      const lateHost = await save(1, 'Old text');
      assertEquals([lateHost.status, lateHost.json.code], [409, 'stale']);
      assertEquals((await getSuggestion(row.id))?.payload.content, `My edit ${TAG}`);

      await rest(`agent_memories?content=like.Filler*${TAG}`, { method: 'DELETE' });
      const retry = await save(2, 'My edit');
      assertEquals(retry.status, 200, JSON.stringify(retry.json));
    } finally {
      await rest(`agent_memories?content=like.*${TAG}*`, { method: 'DELETE' });
      await rest(`agent_suggestions?dedupe_key=eq.${encodeURIComponent(key)}`, {
        method: 'DELETE',
      });
      if (userId) await removeMemberships(userId);
    }
  },
});

Deno.test({
  name: 'agent-suggestions: an approval runs only what the host was shown',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const [property] = await rest(
      'properties?select=id,organization_id&archived_at=is.null&limit=1'
    );
    const orgId = property.organization_id as string;
    const propertyId = property.id as string;
    const key = `${TAG}:shown`;
    const today = manilaTodayYmd();
    const yesterday = new Date(Date.parse(`${today}T12:00:00+08:00`) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    let userId: string | null = null;
    let id = '';
    try {
      const member = await createMember('d', orgId, propertyId, ['org.settings:view']);
      userId = member.userId;
      const { row } = await createSuggestion({
        organizationId: orgId,
        propertyId,
        skillId: 'guest_chat_report',
        actionType: 'maintenance.create_item',
        title: key,
        priority: 'high',
        certainty: 'clear',
        payload: { label: key, category: 'Plumbing', priority: 'high', scheduled_on: yesterday },
        evidence: [],
        dedupeKey: key,
      });
      id = row.id;
      const approve = (scheduledOn: string | null, payload?: Record<string, unknown>) =>
        post(member, {
          action: 'approve',
          suggestion_id: id,
          expected_version: row.payload_version,
          ...(scheduledOn ? { shown: { scheduled_on: scheduledOn, guest_note: null } } : {}),
          ...(payload ? { payload } : {}),
        });
      const itemsMade = () => rest(`maintenance_items?select=id&source_suggestion_id=eq.${id}`);

      // The card was opened yesterday; approving it now would schedule another day.
      const late = await approve(yesterday);
      assertEquals([late.status, late.json.code], [409, 'changed'], JSON.stringify(late.json));
      const lateEdit = await approve(yesterday, { ...row.payload, label: `${key} edited` });
      assertEquals([lateEdit.status, lateEdit.json.code], [409, 'changed']);
      assertEquals((await approve(null)).status, 400);
      const kept = await getSuggestion(id);
      assertEquals([kept?.status, kept?.payload_version], ['pending', row.payload_version]);
      assertEquals(await itemsMade(), []);

      const looked = await approve(today);
      assertEquals(looked.status, 200, JSON.stringify(looked.json));
      assertEquals((await itemsMade()).length, 1);

      const again = await approve(today, { ...row.payload, label: `${key} late` });
      assertEquals([again.status, again.json.code], [409, 'already_handled']);
    } finally {
      if (id) await rest(`maintenance_items?source_suggestion_id=eq.${id}`, { method: 'DELETE' });
      await rest(`agent_suggestions?dedupe_key=eq.${encodeURIComponent(key)}`, {
        method: 'DELETE',
      });
      if (userId) await removeMemberships(userId);
    }
  },
});

Deno.test({
  name: 'agent-settings: a save needs the version it was opened on, and an old one gets 409',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    await import('../agent-settings/index.ts');
    const settingsHandler = getMountedEdgeHandler('agent-settings')!;
    const { getAgentOrgSettings } = await import('../_shared/agents/agentSettings.ts');
    const [property] = await rest(
      'properties?select=id,organization_id&archived_at=is.null&limit=1'
    );
    const [org] = await rest(`organizations?select=slug&id=eq.${property.organization_id}`);
    const before = await getAgentOrgSettings(property.organization_id);
    const member = await createMember('e', property.organization_id, property.id, [
      'org.settings:view',
      'org.settings.aiAssistant:edit',
    ]);
    const patch = async (body: Record<string, unknown>) => {
      const res = await settingsHandler(
        new Request(`http://localhost/functions/v1/agent-settings?org_slug=${org.slug}`, {
          method: 'PATCH',
          headers: {
            apikey: ANON_KEY,
            Authorization: `Bearer ${member.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })
      );
      return { status: res.status, json: await res.json() };
    };
    try {
      assertEquals((await patch({ notifyGuest: true })).status, 400);
      const saved = await patch({ notifyGuest: false, expectedUpdatedAt: before.updatedAt });
      assertEquals(saved.status, 200, JSON.stringify(saved.json));
      const old = await patch({ notifyGuest: true, expectedUpdatedAt: before.updatedAt });
      assertEquals([old.status, old.json.code], [409, 'stale']);
      assertEquals((await getAgentOrgSettings(property.organization_id)).notifyGuest, false);
    } finally {
      await rest(`agent_org_settings?organization_id=eq.${property.organization_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notify_guest: before.notifyGuest }),
      });
      await removeMemberships(member.userId);
    }
  },
});

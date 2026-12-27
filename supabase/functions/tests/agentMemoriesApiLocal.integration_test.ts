/**
 * agent-memories API against a live local stack (#846, Phase 4): permission leaves, the guest
 * note inbox gate, cross-organization property ids, edit and archive, and the activity row.
 *
 * Needs `bun run dev:api` serving functions. Run:
 *   LOCAL_GATES_LIVE=1 deno test --config supabase/functions/deno.json --allow-env --allow-net \
 *     --allow-read --allow-import supabase/functions/tests/agentMemoriesApiLocal.integration_test.ts
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { LOCAL_SUPABASE_SERVICE_ROLE_KEY, LOCAL_SUPABASE_URL } from './_localSupabaseEnv.ts';

const enabled = Deno.env.get('LOCAL_GATES_LIVE') === '1';
const ANON_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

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

Deno.test({
  name: 'agent-memories API: leaves, guest gate, cross-org ids, edit and archive (live local)',
  ignore: !enabled,
  fn: async () => {
    const [conv] = await rest(
      'social_conversations?select=id,organization_id,property_id&property_id=not.is.null&limit=1'
    );
    const [org] = await rest(`organizations?select=slug&id=eq.${conv.organization_id}`);
    const [foreign] = await rest(
      `properties?select=id&organization_id=neq.${conv.organization_id}&limit=1`
    );
    const orgSlug = org.slug as string;
    const propertyId = conv.property_id as string;

    const email = `memory-api-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const created = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: service,
      body: JSON.stringify({ email, password: 'Memory-test-pass-1!', email_confirm: true }),
    }).then((r) => r.json());
    const userId = created.id as string;
    let orgMemberId = '';
    let propertyMemberId = '';

    try {
      const [orgMember] = await rest('organization_members', {
        method: 'POST',
        body: JSON.stringify({
          organization_id: conv.organization_id,
          user_id: userId,
          role_id: 'ADMIN',
          status: 'active',
          all_listings: false,
          permissions: ['org.settings:view'],
        }),
      });
      orgMemberId = orgMember.id as string;

      const link = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/generate_link`, {
        method: 'POST',
        headers: service,
        body: JSON.stringify({ type: 'magiclink', email }),
      }).then((r) => r.json());
      const token = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/verify`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'magiclink', token_hash: link.hashed_token }),
      })
        .then((r) => r.json())
        .then((j) => j.access_token as string);

      const call = async (method: string, body?: unknown, query = '') => {
        const res = await fetch(
          `${LOCAL_SUPABASE_URL}/functions/v1/agent-memories?org_slug=${orgSlug}${query}`,
          {
            method,
            headers: {
              apikey: ANON_KEY,
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: body === undefined ? undefined : JSON.stringify(body),
          }
        );
        const json = await res.json();
        return { status: res.status, data: json.data, error: json.error };
      };
      const propertyNote = {
        scope: 'property',
        propertyId,
        kind: 'procedure',
        content: 'Call Mang Jun first for any plumbing leak',
      };
      const guestNote = {
        scope: 'guest',
        propertyId,
        conversationId: conv.id,
        kind: 'preference',
        content: 'Prefers visits in the morning',
      };

      const list = await call('GET');
      assertEquals(list.status, 200);
      assertEquals(list.data.canEdit, false);
      assertEquals((await call('POST', propertyNote)).status, 403);

      await rest(`organization_members?id=eq.${orgMemberId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          permissions: ['org.settings:view', 'org.settings.aiAssistant:edit'],
        }),
      });

      assertEquals((await call('POST', propertyNote)).status, 403);
      const setPropertyPermissions = (permissions: string[]) =>
        rest(`property_members?id=eq.${propertyMemberId}`, {
          method: 'PATCH',
          body: JSON.stringify({ permissions }),
        });
      const [propertyMember] = await rest('property_members', {
        method: 'POST',
        body: JSON.stringify({
          property_id: propertyId,
          user_id: userId,
          role_id: 'ADMIN',
          permissions: ['maintenance:view'],
          status: 'active',
        }),
      });
      propertyMemberId = propertyMember.id as string;

      const added = await call('POST', propertyNote);
      assertEquals(added.status, 200, JSON.stringify(added));
      const noteId = added.data.memory.id as string;
      assertEquals(added.data.memory.scope, 'property');

      if (foreign) {
        const crossOrg = await call('POST', { ...propertyNote, propertyId: foreign.id });
        assertEquals(crossOrg.status, 400);
      }
      assertEquals((await call('POST', { ...propertyNote, content: 'x' })).status, 400);

      assertEquals((await call('POST', guestNote)).status, 400);
      await setPropertyPermissions(['maintenance:view', 'inbox:view']);
      const guestAdded = await call('POST', guestNote);
      assertEquals(guestAdded.status, 200, JSON.stringify(guestAdded));
      const guestId = guestAdded.data.memory.id as string;
      const withInbox = await call('GET');
      assert(withInbox.data.memories.some((m: { id: string }) => m.id === guestId));

      await setPropertyPermissions(['inbox:view']);
      const withoutListing = await call('GET');
      assert(!withoutListing.data.memories.some((m: { id: string }) => m.id === noteId));
      assert(withoutListing.data.memories.some((m: { id: string }) => m.id === guestId));

      await setPropertyPermissions(['maintenance:view']);
      const withoutInbox = await call('GET');
      assert(withoutInbox.data.memories.some((m: { id: string }) => m.id === noteId));
      assert(!withoutInbox.data.memories.some((m: { id: string }) => m.id === guestId));
      assertEquals(withoutInbox.data.atLimit, false);
      assertEquals(withoutInbox.data.editablePropertyIds, [propertyId]);
      assertEquals(
        (await call('PATCH', { content: 'Changed note' }, `&id=${guestId}`)).status,
        404
      );

      assertEquals((await call('PATCH', {}, `&id=${noteId}`)).status, 400);
      const edited = await call('PATCH', { content: 'Call Mang Jun for leaks' }, `&id=${noteId}`);
      assertEquals(edited.status, 200);
      assertEquals(edited.data.memory.content, 'Call Mang Jun for leaks');
      assertEquals((await call('DELETE', undefined, `&id=${noteId}`)).status, 200);
      const afterArchive = await call('GET');
      assert(!afterArchive.data.memories.some((m: { id: string }) => m.id === noteId));

      const activity = await rest(
        `activity_log?select=action,metadata&target_id=eq.${noteId}&order=created_at.asc`
      );
      assertEquals(
        activity.map((a: { metadata: { change: string } }) => a.metadata.change),
        ['added', 'edited', 'archived']
      );
      assert(activity.every((a: { action: string }) => a.action === 'agent.memory_changed'));

      await rest(`agent_memories?id=in.(${noteId},${guestId})`, { method: 'DELETE' });
    } finally {
      if (propertyMemberId) {
        await rest(`property_members?id=eq.${propertyMemberId}`, { method: 'DELETE' });
      }
      if (orgMemberId)
        await rest(`organization_members?id=eq.${orgMemberId}`, { method: 'DELETE' });
      await rest(`agent_memories?created_by=eq.${userId}`, { method: 'DELETE' });
      await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
        method: 'DELETE',
        headers: service,
      });
    }
  },
});

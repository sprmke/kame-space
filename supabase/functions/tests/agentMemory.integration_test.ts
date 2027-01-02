/**
 * Agent memory against the local stack (#846, Phase 4): scoped recall and guest erasure.
 *
 * Proves the SQL matcher never crosses an organization, a property or a guest conversation,
 * ranks by full text and by vector, always returns the guest's own notes, and that a guest note
 * goes when its conversation is deleted. Then a real worker run picks up a host note. No model
 * calls: the local test env has no Gemini key, so recall runs on full text only.
 *
 * Run with a local stack up:  bun run test:edge:agents
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

import {
  applyLocalSupabaseTestEnv,
  LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  LOCAL_SUPABASE_URL,
} from './_localSupabaseEnv.ts';

applyLocalSupabaseTestEnv();

const { createAgentMemory, recallMemories, recallHostNotes, buildRecallScope, archiveAgentMemory } =
  await import('../_shared/agents/agentMemory.ts');
const { toPgVector, EMBEDDING_DIMENSIONS } = await import('../_shared/ai/embeddings.ts');
const { processAgentEvent } = await import('../_shared/agents/agentWorker.ts');
const { getAgentOrgSettings, upsertAgentOrgSettings } =
  await import('../_shared/agents/agentSettings.ts');

const sb = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_ROLE_KEY);
const TAG = `memory-test-${Date.now()}`;
const LEAK_QUERY = 'plumbing faucet leak bathroom';

function axis(i: number): number[] {
  const v = new Array(EMBEDDING_DIMENSIONS).fill(0);
  v[i] = 1;
  return v;
}

async function setup() {
  const { data: conv } = await sb
    .from('social_conversations')
    .select('id, organization_id, property_id, connection_id, platform')
    .not('property_id', 'is', null)
    .limit(1)
    .maybeSingle();
  if (!conv) throw new Error('No property conversation in the local seed. Run `bun run db:reset`.');
  const { data: org } = await sb
    .from('organizations')
    .select('owner_id')
    .eq('id', conv.organization_id)
    .single();
  if (!org) throw new Error('Seed conversation has no organization.');
  const { data: foreign } = await sb
    .from('properties')
    .select('id, organization_id')
    .neq('organization_id', conv.organization_id)
    .limit(1)
    .maybeSingle();
  if (!foreign) throw new Error('Need a property of a second organization in the local seed.');
  const { data: foreignOrg } = await sb
    .from('organizations')
    .select('owner_id')
    .eq('id', foreign.organization_id)
    .single();
  if (!foreignOrg) throw new Error('Foreign property has no organization.');
  const { data: temp, error } = await sb
    .from('social_conversations')
    .insert({
      organization_id: conv.organization_id,
      property_id: conv.property_id,
      connection_id: conv.connection_id,
      platform: conv.platform,
      external_thread_id: `${TAG}-thread`,
    })
    .select('id')
    .single();
  if (error) throw new Error(`temp conversation: ${error.message}`);
  return {
    orgId: conv.organization_id as string,
    propertyId: conv.property_id as string,
    conversationId: conv.id as string,
    tempConversationId: temp.id as string,
    ownerId: org.owner_id as string,
    foreignOrgId: foreign.organization_id as string,
    foreignPropertyId: foreign.id as string,
    foreignOwnerId: foreignOrg.owner_id as string,
  };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

async function note(
  ctx: Ctx,
  scope: 'organization' | 'property' | 'guest',
  content: string,
  extra: {
    embedding?: number[];
    foreign?: boolean;
    kind?: 'fact' | 'preference' | 'procedure';
  } = {}
) {
  const row = await createAgentMemory({
    organizationId: extra.foreign ? ctx.foreignOrgId : ctx.orgId,
    scope,
    propertyId:
      scope === 'organization' ? null : extra.foreign ? ctx.foreignPropertyId : ctx.propertyId,
    conversationId: scope === 'guest' ? ctx.tempConversationId : null,
    kind: extra.kind ?? 'fact',
    content: `${content} ${TAG}`,
    userId: extra.foreign ? ctx.foreignOwnerId : ctx.ownerId,
  });
  if (extra.embedding) {
    await sb
      .from('agent_memories')
      .update({ embedding: toPgVector(extra.embedding) })
      .eq('id', row.id);
  }
  return row.id;
}

async function match(input: {
  org: string;
  propertyIds: string[];
  conversationId: string | null;
  query: string;
  embedding?: number[];
}): Promise<string[]> {
  const { data, error } = await sb.rpc('match_agent_memories', {
    p_org: input.org,
    p_property_ids: input.propertyIds,
    p_conversation_id: input.conversationId,
    p_query: input.query,
    p_embedding: toPgVector(input.embedding ?? null),
    p_limit: 20,
  });
  if (error) throw new Error(error.message);
  return (data as { id: string }[]).map((r) => r.id);
}

Deno.test({
  name: 'agent memory: scoped recall, ranking and guest erasure',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async (t) => {
    const ctx = await setup();
    try {
      const plumber = await note(ctx, 'property', 'Plumber is Mang Jun, call him for any leak');
      const orgWide = await note(ctx, 'organization', 'Every leak repair needs a photo after');
      const foreign = await note(ctx, 'property', 'Leak in the pool pump room', { foreign: true });
      const guest = await note(ctx, 'guest', 'Guest is a senior, schedule visits mornings');
      const wifi = await note(ctx, 'property', 'Wifi router sits in the TV cabinet', {
        embedding: axis(1),
      });
      const archived = await note(ctx, 'property', 'Old plumber for every leak, no longer used');
      await archiveAgentMemory({ organizationId: ctx.orgId, id: archived, userId: ctx.ownerId });

      await t.step('own scopes on full text: guest note first, then leak notes', async () => {
        const own = await match({
          org: ctx.orgId,
          propertyIds: [ctx.propertyId],
          conversationId: ctx.tempConversationId,
          query: LEAK_QUERY,
        });
        assertEquals(own[0], guest);
        assert(own.includes(plumber) && own.includes(orgWide), JSON.stringify(own));
        assert(!own.includes(archived), 'archived note came back');
        assert(!own.includes(wifi), 'unrelated note came back on full text');
      });

      await t.step('another org or another property returns nothing of theirs', async () => {
        const withForeignProperty = await match({
          org: ctx.orgId,
          propertyIds: [ctx.propertyId, ctx.foreignPropertyId],
          conversationId: null,
          query: LEAK_QUERY,
        });
        assert(!withForeignProperty.includes(foreign), 'another org note leaked');
        const otherOrg = await match({
          org: crypto.randomUUID(),
          propertyIds: [ctx.propertyId],
          conversationId: ctx.tempConversationId,
          query: LEAK_QUERY,
        });
        assertEquals(otherOrg, []);
        const foreignOwn = await match({
          org: ctx.foreignOrgId,
          propertyIds: [ctx.foreignPropertyId],
          conversationId: null,
          query: LEAK_QUERY,
        });
        assert(foreignOwn.includes(foreign) && !foreignOwn.includes(plumber));
      });

      await t.step('another guest of the same property does not get this guest note', async () => {
        const otherGuest = await match({
          org: ctx.orgId,
          propertyIds: [ctx.propertyId],
          conversationId: ctx.conversationId,
          query: LEAK_QUERY,
        });
        assert(!otherGuest.includes(guest), 'cross-guest note leaked');
        assert(otherGuest.includes(plumber));
        const wrongProperty = await match({
          org: ctx.orgId,
          propertyIds: [ctx.foreignPropertyId],
          conversationId: ctx.tempConversationId,
          query: 'senior mornings',
        });
        assert(!wrongProperty.includes(guest));
      });

      await t.step('vector rank: a close vector without a shared word is found', async () => {
        const near = await match({
          org: ctx.orgId,
          propertyIds: [ctx.propertyId],
          conversationId: null,
          query: 'internet dropping',
          embedding: axis(1),
        });
        assertEquals(near, [wifi]);
        const far = await match({
          org: ctx.orgId,
          propertyIds: [ctx.propertyId],
          conversationId: null,
          query: 'internet dropping',
          embedding: axis(2),
        });
        assertEquals(far, []);
      });

      await t.step('maintenance recall skips preferences before the limit', async () => {
        const preferences = [];
        for (const word of ['one', 'two', 'three', 'four']) {
          preferences.push(
            await note(ctx, 'property', `Prefers faucet faucet faucet leak checks ${word}`, {
              kind: 'preference',
            })
          );
        }
        const fact = await note(ctx, 'property', 'Faucet parts are in the blue cabinet');
        const recalled = await recallHostNotes({
          organizationId: ctx.orgId,
          propertyId: ctx.propertyId,
          query: 'faucet leak',
        });
        assert(
          recalled.some((m) => m.id === fact),
          JSON.stringify(recalled)
        );
        assert(recalled.every((m) => m.kind !== 'preference'));
        await sb
          .from('agent_memories')
          .delete()
          .in('id', [...preferences, fact]);
      });

      await t.step('a query word is stemmed once ("agreed" matches)', async () => {
        const agreed = await note(ctx, 'property', 'We agreed the plumber visits on Mondays');
        const recalled = await recallMemories(
          buildRecallScope({
            organizationId: ctx.orgId,
            propertyId: ctx.propertyId,
            conversationId: null,
          }),
          'agreed'
        );
        assert(
          recalled.some((m) => m.id === agreed),
          JSON.stringify(recalled)
        );
        await sb.from('agent_memories').delete().eq('id', agreed);
      });

      await t.step('the code path builds the same scopes from the event', async () => {
        const recalled = await recallMemories(
          buildRecallScope({
            organizationId: ctx.orgId,
            propertyId: ctx.propertyId,
            conversationId: ctx.tempConversationId,
          }),
          'Plumbing Fix leaking bathroom faucet'
        );
        assertEquals(recalled[0].id, guest);
        assert(recalled.length <= 3);
      });

      await t.step('deleting the conversation deletes the guest note', async () => {
        await sb.from('social_conversations').delete().eq('id', ctx.tempConversationId);
        const { count } = await sb
          .from('agent_memories')
          .select('id', { count: 'exact', head: true })
          .eq('id', guest);
        assertEquals(count, 0);
      });
    } finally {
      await sb.from('agent_memories').delete().like('content', `%${TAG}`);
      await sb.from('social_conversations').delete().eq('id', ctx.tempConversationId);
    }
  },
});

Deno.test({
  name: 'agent memory: a worker run adds the host note to the decision',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const ctx = await setup();
    const before = await getAgentOrgSettings(ctx.orgId);
    const startedAt = new Date().toISOString();
    try {
      const plumber = await note(
        ctx,
        'property',
        'Plumber is Mang Jun, call him for any leaking faucet'
      );
      const guestNote = await note(ctx, 'guest', 'Guest is a senior, faucet leaks worry her');
      await upsertAgentOrgSettings({
        organizationId: ctx.orgId,
        enabled: true,
        autonomy: { 'maintenance.create_item': 'suggest' },
        updatedBy: ctx.ownerId,
      });
      const { error } = await sb.from('social_messages').insert({
        organization_id: ctx.orgId,
        conversation_id: ctx.tempConversationId,
        direction: 'inbound',
        body_text: 'The bathroom faucet is leaking',
        sent_at: new Date().toISOString(),
        external_message_id: `${TAG}-${crypto.randomUUID()}`,
      });
      if (error) throw new Error(error.message);
      const { data: event } = await sb
        .from('agent_events')
        .update({
          status: 'processing',
          attempts: 1,
          locked_until: new Date(Date.now() + 60_000).toISOString(),
        })
        .eq('dedupe_key', `inbox.guest_message:${ctx.tempConversationId}`)
        .eq('status', 'pending')
        .select('*')
        .single();
      const outcome = await processAgentEvent(event, {
        extractor: async (input: { messages: string[] }) => ({
          issues: [
            {
              category: 'Plumbing' as const,
              severity: 'high' as const,
              impact: 'degrades_stay' as const,
              title: 'Fix leaking bathroom faucet',
              summary: 'The bathroom faucet is leaking.',
              location: 'bathroom',
              explicit: true,
              message_index: input.messages.length,
            },
          ],
          model: 'fake',
          inputTokens: 1,
          outputTokens: 1,
          credits: 0,
        }),
        hostNotes: recallHostNotes,
        aiBlocker: async () => null,
      });
      assertEquals(outcome.status, 'proposed', JSON.stringify(outcome));
      const { data: suggestion } = await sb
        .from('agent_suggestions')
        .select('memory_refs, payload')
        .eq('organization_id', ctx.orgId)
        .eq('status', 'pending')
        .like('dedupe_key', `maintenance:${ctx.propertyId}:${ctx.tempConversationId}:plumbing`)
        .single();
      assert(suggestion, 'no pending suggestion');
      assert(suggestion.memory_refs.includes(plumber), JSON.stringify(suggestion));
      assert(String(suggestion.payload.notes).includes('From your notes: Plumber is Mang Jun'));
      assert(!suggestion.memory_refs.includes(guestNote), 'guest note reached the decision');
      assert(!String(suggestion.payload.notes).includes('senior'), 'guest note text leaked');
    } finally {
      await upsertAgentOrgSettings({
        organizationId: ctx.orgId,
        enabled: before.enabled,
        autonomy: before.autonomy,
        notifyGuest: before.notifyGuest,
        disabledPropertyIds: before.disabledPropertyIds,
        updatedBy: ctx.ownerId,
      });
      for (const table of ['agent_suggestions', 'agent_runs', 'agent_events', 'notifications']) {
        await sb.from(table).delete().eq('organization_id', ctx.orgId).gte('created_at', startedAt);
      }
      await sb.from('social_messages').delete().like('external_message_id', `${TAG}-%`);
      await sb.from('agent_memories').delete().like('content', `%${TAG}`);
      await sb.from('social_conversations').delete().eq('id', ctx.tempConversationId);
    }
  },
});

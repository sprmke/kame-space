import { TEAM_E2E_PROPERTY_ID } from '../../../team/shared/propertyTeamRbacHarness';
import { manilaIso } from '../../maintenance/shared/maintenanceHarness';

import type { Page, Route } from '@playwright/test';

/**
 * Stateful `agent-suggestions` mock: approve / decline / revise / undo move a decision between
 * tabs the way the server does, so the spec sees the card leave To review and land in Done.
 */

export const AGENT_SUGGESTIONS_PATH = '**/functions/v1/agent-suggestions**';

type Status = 'pending' | 'executed' | 'declined' | 'undone' | 'auto_executed';

export type DecisionFixture = {
  id: string;
  propertyId: string;
  actionType: 'maintenance.create_item' | 'memory.remember';
  skillId: string;
  status: Status;
  title: string;
  summary: string | null;
  rationale: string | null;
  priority: 'urgent' | 'high' | 'normal' | 'low';
  certainty: 'clear' | 'likely' | 'unsure';
  payload: Record<string, unknown>;
  payloadVersion: number;
  evidence: { kind: 'message'; excerpt: string; conversationId: string }[];
  edited: boolean;
  revisionCount: number;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  result: Record<string, unknown> | null;
  undoUntil: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  can: { decide: boolean; undo: boolean; openChat: boolean; messageGuest: boolean };
};

export function decisionFixture(patch: Partial<DecisionFixture> = {}): DecisionFixture {
  const now = new Date().toISOString();
  return {
    id: 'decision-e2e-001',
    propertyId: TEAM_E2E_PROPERTY_ID,
    actionType: 'maintenance.create_item',
    skillId: 'guest_message_triage',
    status: 'pending',
    title: 'Fix leaking bathroom sink',
    summary: 'Guest reported a leak under the bathroom sink.',
    rationale: 'The guest said water is dripping under the sink.',
    priority: 'high',
    certainty: 'likely',
    payload: {
      label: 'Fix leaking bathroom sink',
      category: 'Plumbing',
      priority: 'high',
      scheduled_on: manilaIso(1),
      notes: null,
      recurrence_interval: null,
      conversation_id: '00000000-0000-4000-8000-000000000001',
      notify_guest: true,
      guest_note: "Thanks for letting us know. We've scheduled a fix.",
    },
    payloadVersion: 1,
    evidence: [
      {
        kind: 'message',
        excerpt: 'Hi, the bathroom sink is leaking a lot',
        conversationId: '00000000-0000-4000-8000-000000000001',
      },
    ],
    edited: false,
    revisionCount: 0,
    decidedBy: null,
    decidedAt: null,
    decisionReason: null,
    result: null,
    undoUntil: null,
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    createdAt: now,
    updatedAt: now,
    can: { decide: true, undo: true, openChat: true, messageGuest: true },
    ...patch,
  };
}

/** A note the AI proposes from what the host told it (`memory.remember`). */
export function noteDecisionFixture(patch: Partial<DecisionFixture> = {}): DecisionFixture {
  return decisionFixture({
    id: 'decision-e2e-note',
    actionType: 'memory.remember',
    skillId: 'host_instruction',
    title: 'Our plumber is Mang Jun.',
    summary: 'From what you told the AI',
    rationale: null,
    priority: 'normal',
    certainty: 'clear',
    payload: { content: 'Our plumber is Mang Jun.', kind: 'fact' },
    evidence: [],
    ...patch,
  });
}

/** Same page size as the server. */
const PAGE_SIZE = 50;

const TABS: Record<string, Status[]> = {
  pending: ['pending'],
  done: ['executed', 'auto_executed', 'undone'],
  declined: ['declined'],
};

export type DecisionsMockState = {
  rows: DecisionFixture[];
  posts: Record<string, unknown>[];
  notesFull: boolean;
};

export async function installDecisionsMocks(
  page: Page,
  opts: { rows?: DecisionFixture[]; enabled?: boolean; notesFull?: boolean } = {}
): Promise<DecisionsMockState> {
  const state: DecisionsMockState = {
    rows: opts.rows ?? [decisionFixture()],
    posts: [],
    notesFull: opts.notesFull ?? false,
  };
  const enabled = opts.enabled ?? true;

  await page.route(AGENT_SUGGESTIONS_PATH, async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (request.method() === 'GET') {
      if (url.searchParams.get('counts') === '1') {
        const pending = state.rows.filter((r) => r.status === 'pending');
        const counts: Record<string, number> = {};
        for (const r of pending) counts[r.propertyId] = (counts[r.propertyId] ?? 0) + 1;
        return json({ success: true, data: { enabled, counts, total: pending.length } });
      }
      const filter = url.searchParams.get('filter') ?? 'pending';
      const statuses = TABS[filter] ?? TABS.pending;
      const propertyId = url.searchParams.get('property_id');
      const start = Number(url.searchParams.get('cursor') ?? 0);
      const matching = state.rows.filter(
        (r) => statuses.includes(r.status) && (!propertyId || r.propertyId === propertyId)
      );
      const end = start + PAGE_SIZE;
      return json({
        success: true,
        data: {
          decisions: matching.slice(start, end),
          nextCursor: end < matching.length ? String(end) : null,
        },
      });
    }

    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    state.posts.push(body);
    const row = state.rows.find((r) => r.id === body.suggestion_id);
    if (!row) return json({ success: false, error: 'Decision not found' }, 404);
    const now = new Date().toISOString();

    if (body.action === 'approve' && body.expected_version !== row.payloadVersion) {
      return json(
        { success: false, error: 'This decision changed. Refresh and try again.', code: 'stale' },
        409
      );
    }
    if (body.action === 'approve' && state.notesFull && row.actionType === 'memory.remember') {
      let saved = {};
      if (body.payload && typeof body.payload === 'object') {
        row.payload = body.payload as Record<string, unknown>;
        row.payloadVersion += 1;
        saved = { details: { payloadVersion: row.payloadVersion } };
      }
      return json(
        {
          success: false,
          error: 'You can keep up to 200 notes. Remove one in Settings first.',
          code: 'memory_limit',
          ...saved,
        },
        409
      );
    }
    if (body.action === 'approve') {
      if (body.payload && typeof body.payload === 'object') {
        row.payload = body.payload as Record<string, unknown>;
        row.title = String(row.payload.label ?? row.payload.content);
        row.edited = true;
      }
      row.status = 'executed';
      row.decidedAt = now;
      row.undoUntil = new Date(Date.now() + 24 * 3_600_000).toISOString();
      row.result =
        row.actionType === 'memory.remember'
          ? { memory_id: 'memory-e2e-001', guest_note: 'not_requested' }
          : { maintenance_item_id: 'maint-e2e-001', guest_note: 'sent' };
    } else if (body.action === 'decline') {
      row.status = 'declined';
      row.decidedAt = now;
      row.decisionReason = String(body.reason);
    } else if (body.action === 'revise') {
      row.payload = { ...row.payload, scheduled_on: manilaIso(3), priority: 'normal' };
      row.priority = 'normal';
      row.payloadVersion += 1;
      row.revisionCount += 1;
      if (/plumber/i.test(String(body.instruction))) {
        state.rows.unshift(noteDecisionFixture({ propertyId: row.propertyId }));
        row.updatedAt = now;
        return json({ success: true, data: { ...row, noteProposed: true } });
      }
    } else if (body.action === 'undo') {
      row.status = 'undone';
      row.undoUntil = null;
    }
    row.updatedAt = now;
    return json({ success: true, data: row });
  });

  return state;
}

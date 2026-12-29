/**
 * `agent-summary` payload: upcoming stays, what needs action and open threads across the
 * listings the user can see. Ids, statuses, dates and links only: no guest name, contact or
 * message text.
 */

import { loadOrganizationsPayload } from '../listOrganizations.ts';
import {
  type AuthenticatedUser,
  createServiceClient,
  resolvePropertyIdsWithPermissionForOrgUser,
} from '../orgAuth.ts';
import { resolvePublicGuestAppOrigin } from '../publicAppOrigin.ts';

const UPCOMING_DAYS = 14;
const UPCOMING_LIMIT = 30;
const THREAD_LIMIT = 20;
const PROPERTIES_READ = 1000;
/** Conversations read per group of listings or channels the user can see. */
const THREADS_READ = 500;
const CHANNELS_READ = 500;
/** Keeps an `id.in.(...)` filter inside the request URI limit. */
const ID_CHUNK = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

const HIDDEN_STATUSES = '(CANCELLED,IMPORTED,COMPLETED)';
const PENDING_DOCUMENT_STATUSES = [
  'PENDING_DOCUMENTS',
  'PENDING_GAF',
  'PENDING_PARKING_REQUEST',
  'PENDING_PET_REQUEST',
];

type Listing = { id: string; name: string; url: string; organizationId: string };

type StayRow = {
  id: string;
  property_id: string;
  status: string;
  check_in_date_sql: string;
  check_out_date_sql: string;
};

type ThreadRow = {
  id: string;
  platform: string;
  property_id: string | null;
  connection_id: string | null;
  unread_count: number;
  reply_status: string;
  last_message_at: string | null;
};

type ChannelRow = { id: string; property_id: string | null; parking_id: string | null };

export type AgentSummary = {
  as_of: string;
  properties: Array<{ id: string; name: string }>;
  upcoming: Array<{
    booking_id: string;
    property: string;
    status: string;
    check_in: string;
    check_out: string;
    nights: number;
    url: string;
  }>;
  needs_action: { pending_review: number; pending_documents: number; unread_threads: number };
  open_threads: Array<{
    id: string;
    listing: string;
    status: string;
    last_at: string | null;
    url: string;
  }>;
};

export function manilaDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(at);
}

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += ID_CHUNK) out.push(items.slice(i, i + ID_CHUNK));
  return out;
}

function fail(what: string, message: string): never {
  throw new Error(`agent-summary ${what} failed: ${message}`);
}

/**
 * The listing a conversation belongs to, or null when the user may not see it. Same rule as the
 * inbox: web chats belong to their property; a Meta channel belongs to the property that
 * connected it, and the organization's own channel covers properties without one.
 */
export function threadListing<T extends { id: string }>(
  thread: Pick<ThreadRow, 'platform' | 'property_id' | 'connection_id'>,
  channels: readonly ChannelRow[],
  listings: readonly T[]
): T | null {
  const byId = (id: string | null) => listings.find((listing) => listing.id === id) ?? null;
  if (thread.platform === 'web') return byId(thread.property_id);
  const channel = channels.find((row) => row.id === thread.connection_id);
  if (!channel || channel.parking_id) return null;
  if (channel.property_id) return byId(channel.property_id);
  const withOwnChannel = new Set(channels.map((row) => row.property_id));
  return listings.find((listing) => !withOwnChannel.has(listing.id)) ?? null;
}

async function loadListings(user: AuthenticatedUser): Promise<{
  bookings: Listing[];
  inbox: Listing[];
}> {
  const supabase = createServiceClient();
  const origin = resolvePublicGuestAppOrigin();
  const { organizations } = await loadOrganizationsPayload(supabase, user);

  const perOrg = await Promise.all(
    organizations.map(async (org) => {
      const [{ data, error }, bookingIds, inboxIds] = await Promise.all([
        supabase
          .from('properties')
          .select('id, name, slug')
          .eq('organization_id', org.id)
          .order('name', { ascending: true })
          .limit(PROPERTIES_READ),
        resolvePropertyIdsWithPermissionForOrgUser(user.id, org.id, 'bookings:view'),
        resolvePropertyIdsWithPermissionForOrgUser(user.id, org.id, 'inbox:view'),
      ]);
      if (error) fail('properties', error.message);
      const listings = (data ?? []).map((row) => ({
        id: String(row.id),
        name: String(row.name),
        url: `${origin}/org/${org.slug}/property/${row.slug}`,
        organizationId: org.id,
      }));
      return {
        bookings: listings.filter((listing) => bookingIds.includes(listing.id)),
        inbox: listings.filter((listing) => inboxIds.includes(listing.id)),
      };
    })
  );
  return {
    bookings: perOrg.flatMap((org) => org.bookings),
    inbox: perOrg.flatMap((org) => org.inbox),
  };
}

async function loadUpcoming(listings: Listing[], now: Date): Promise<AgentSummary['upcoming']> {
  const supabase = createServiceClient();
  const pages = await Promise.all(
    chunks(listings.map((listing) => listing.id)).map(async (ids) => {
      const { data, error } = await supabase
        .from('guest_submissions')
        .select('id, property_id, status, check_in_date_sql, check_out_date_sql')
        .in('property_id', ids)
        .not('status', 'in', HIDDEN_STATUSES)
        .gte('check_out_date_sql', manilaDate(now))
        .lte('check_in_date_sql', manilaDate(new Date(now.getTime() + UPCOMING_DAYS * DAY_MS)))
        .order('check_in_date_sql', { ascending: true })
        .limit(UPCOMING_LIMIT);
      if (error) fail('stays', error.message);
      return (data ?? []) as StayRow[];
    })
  );
  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  return pages
    .flat()
    .sort((a, b) => a.check_in_date_sql.localeCompare(b.check_in_date_sql))
    .slice(0, UPCOMING_LIMIT)
    .map((row) => {
      const listing = listingById.get(row.property_id)!;
      return {
        booking_id: row.id,
        property: listing.name,
        status: row.status,
        check_in: row.check_in_date_sql,
        check_out: row.check_out_date_sql,
        nights: Math.round(
          (Date.parse(row.check_out_date_sql) - Date.parse(row.check_in_date_sql)) / DAY_MS
        ),
        url: `${listing.url}/bookings/${row.id}`,
      };
    });
}

async function countByStatus(listings: Listing[], statuses: string[]): Promise<number> {
  const supabase = createServiceClient();
  const counts = await Promise.all(
    chunks(listings.map((listing) => listing.id)).map(async (ids) => {
      const { count, error } = await supabase
        .from('guest_submissions')
        .select('id', { count: 'exact', head: true })
        .in('property_id', ids)
        .in('status', statuses);
      if (error) fail('booking counts', error.message);
      return count ?? 0;
    })
  );
  return counts.reduce((sum, count) => sum + count, 0);
}

async function loadThreads(
  listings: Listing[]
): Promise<{ unread: number; open: AgentSummary['open_threads'] }> {
  const supabase = createServiceClient();
  const organizationIds = [...new Set(listings.map((listing) => listing.organizationId))];
  const perOrg = await Promise.all(
    organizationIds.map(async (organizationId) => {
      const orgListings = listings.filter((row) => row.organizationId === organizationId);
      const { data: channelRows, error: channelError } = await supabase
        .from('social_channel_connections')
        .select('id, property_id, parking_id')
        .eq('organization_id', organizationId)
        .in('platform', ['facebook', 'instagram'])
        .in('status', ['connected', 'disconnected'])
        .limit(CHANNELS_READ);
      if (channelError) fail('channels', channelError.message);
      const channels = (channelRows ?? []) as ChannelRow[];
      const visibleChannels = channels.filter((channel) =>
        threadListing(
          { platform: 'meta', property_id: null, connection_id: channel.id },
          channels,
          orgListings
        )
      );

      // Scoped in the query, so conversations of other listings cannot use up the limit.
      const openThreads = async (column: 'property_id' | 'connection_id', ids: string[]) => {
        const query = supabase
          .from('social_conversations')
          .select(
            'id, platform, property_id, connection_id, unread_count, reply_status, last_message_at'
          )
          .eq('organization_id', organizationId)
          .eq('conversation_type', 'dm')
          .in(column, ids)
          .or('unread_count.gt.0,reply_status.eq.pending')
          .order('last_message_at', { ascending: false })
          .limit(THREADS_READ);
        const { data, error } = await (column === 'property_id'
          ? query.eq('platform', 'web')
          : query.neq('platform', 'web'));
        if (error) fail('threads', error.message);
        return (data ?? []) as ThreadRow[];
      };
      const threads = await Promise.all([
        ...chunks(orgListings.map((row) => row.id)).map((ids) => openThreads('property_id', ids)),
        ...chunks(visibleChannels.map((row) => row.id)).map((ids) =>
          openThreads('connection_id', ids)
        ),
      ]);
      return threads.flat().flatMap((thread) => {
        const listing = threadListing(thread, channels, orgListings);
        return listing ? [{ thread, listing }] : [];
      });
    })
  );
  const visible = perOrg
    .flat()
    .sort((a, b) => (b.thread.last_message_at ?? '').localeCompare(a.thread.last_message_at ?? ''));
  return {
    unread: visible.filter(({ thread }) => thread.unread_count > 0).length,
    open: visible.slice(0, THREAD_LIMIT).map(({ thread, listing }) => ({
      id: thread.id,
      listing: listing.name,
      status: thread.unread_count > 0 ? 'unread' : thread.reply_status,
      last_at: thread.last_message_at,
      url: `${listing.url}/inbox?conversationId=${thread.id}`,
    })),
  };
}

/** `propertyId` narrows to one listing; the caller has already checked access to it. */
export async function buildAgentSummary(
  user: AuthenticatedUser,
  propertyId: string | null,
  now = new Date()
): Promise<AgentSummary> {
  const scope = await loadListings(user);
  const inScope = (listing: Listing) => !propertyId || listing.id === propertyId;
  const bookings = scope.bookings.filter(inScope);
  const inbox = scope.inbox.filter(inScope);

  const [upcoming, pendingReview, pendingDocuments, threads] = await Promise.all([
    loadUpcoming(bookings, now),
    countByStatus(bookings, ['PENDING_REVIEW']),
    countByStatus(bookings, PENDING_DOCUMENT_STATUSES),
    loadThreads(inbox),
  ]);

  return {
    as_of: now.toISOString(),
    properties: bookings.map(({ id, name }) => ({ id, name })),
    upcoming,
    needs_action: {
      pending_review: pendingReview,
      pending_documents: pendingDocuments,
      unread_threads: threads.unread,
    },
    open_threads: threads.open,
  };
}

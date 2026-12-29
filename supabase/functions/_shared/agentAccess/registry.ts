/**
 * Agent access registry (#933): everything an agent token can reach.
 *
 * Default deny. A token reaches an edge function only when an operation below names that
 * function and method, and only with the query keys and body fields the operation lists. The
 * same `query` and `body` objects are published by `agent-manifest`, so what the manifest says
 * and what the server allows cannot drift apart.
 *
 * Before adding an operation, read its handler:
 *   - access must be decided by ownership or membership, never by the caller's email;
 *   - nothing may email or store `user.email` as a real address (a token has a synthetic one);
 *   - a method that mixes operations needs one entry per operation, told apart by body fields.
 *
 * Never listed: token management, team, roles, invites, billing, plans, integration settings,
 * secrets, identity and verification documents, guest endpoints, crons, webhooks, super admin,
 * refund amounts, a guest's email or phone, and deletes.
 */

export type AgentScope = 'read' | 'write';

export type AgentField = {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  required?: true;
  /** The only value accepted. Tells apart operations that share a function and method. */
  const?: string | boolean;
  enum?: readonly string[];
  description?: string;
  /** Allowed keys of an object field. An object without it accepts any key. */
  properties?: AgentFields;
  /** The type of every value, for an object whose keys are data. */
  values?: AgentField['type'];
};

export type AgentFields = Readonly<Record<string, AgentField>>;

export type AgentOperation = {
  id: string;
  title: string;
  /** Edge function directory name. */
  fn: string;
  method: 'GET' | 'POST' | 'PATCH';
  access: AgentScope;
  /** `high`: money, a message to another person, or a change the app cannot undo. */
  risk: 'low' | 'high';
  query: AgentFields;
  body?: AgentFields;
};

const text = (description?: string): AgentField => ({
  type: 'string',
  ...(description ? { description } : {}),
});
const requiredText = (description?: string): AgentField => ({
  ...text(description),
  required: true,
});
const amount: AgentField = { type: 'number' };
const flag: AgentField = { type: 'boolean' };
const day = text('YYYY-MM-DD');

const propertyId = text('Property id from properties.list');
const requiredProperty: AgentFields = { property_id: { ...propertyId, required: true } };
const propertyOrParking: AgentFields = {
  property_id: text('One of property_id or parking_id is required'),
  parking_id: text('Parking id from parkings.list'),
};
const orgScope: AgentFields = {
  org_id: text('One of org_id or org_slug is required'),
  org_slug: text(),
};
const orgSelector: AgentFields = {
  orgId: text('One of orgId or orgSlug is required'),
  orgSlug: text(),
};
const range: AgentFields = { from: day, to: day };
const paging: AgentFields = { page: { type: 'number' }, limit: { type: 'number' } };
const reviewFilters: AgentFields = {
  tab: { type: 'string', enum: ['received', 'written', 'to_write'] },
  q: text(),
  sort: text(),
  ratings: text('Comma-separated, for example 4,5'),
  responded: { type: 'string', enum: ['all', 'yes', 'no'] },
  hostAgain: { type: 'string', enum: ['all', 'yes', 'no'] },
  ...paging,
};
const recurrence: AgentFields = {
  recurrence_interval: text('Leave out for a single entry'),
  recurrence_until: day,
};
const editScope: AgentField = {
  type: 'string',
  description: 'Which entries of a recurring series to change. Default: this',
};

const bookingChargeFields: AgentFields = {
  booking_rate: amount,
  down_payment: amount,
  security_deposit: amount,
  pet_fee: amount,
  parking_rate_guest: amount,
  guest_additional_fee: amount,
};

export const AGENT_OPERATIONS: readonly AgentOperation[] = [
  {
    id: 'agent.manifest',
    title: 'List what this token can do',
    fn: 'agent-manifest',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {},
  },
  {
    id: 'agent.summary',
    title: 'Upcoming stays, what needs action and open threads',
    fn: 'agent-summary',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { property_id: propertyId },
  },
  {
    id: 'organizations.list',
    title: 'List organizations',
    fn: 'list-organizations',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {},
  },
  {
    id: 'properties.list',
    title: 'List properties of an organization',
    fn: 'list-properties',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: orgSelector,
  },
  {
    id: 'parkings.list',
    title: 'List parkings of an organization',
    fn: 'list-parkings',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: orgSelector,
  },
  {
    id: 'bookings.list',
    title: 'List stay and parking bookings',
    fn: 'list-bookings',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      property_id: text('One of property_id, parking_id, org_id or org_slug is required'),
      parking_id: text(),
      org_id: text(),
      org_slug: text(),
      booking_kind: { type: 'string', enum: ['property', 'parking'] },
      q: text('Search text'),
      status: text('Booking status, for example PENDING_REVIEW'),
      ...range,
      has_pets: flag,
      need_parking: flag,
      show_completed_bookings: flag,
      sort: text('For example check_in_date:asc'),
      ...paging,
    },
  },
  {
    // No `parking_id`: parking bookings are read with org_id or org_slug.
    id: 'bookings.get',
    title: 'Get one booking',
    fn: 'get-booking',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      booking_id: requiredText(),
      property_id: text('One of property_id, org_id or org_slug is required'),
      org_id: text(),
      org_slug: text(),
      format: { type: 'string', enum: ['row'], description: 'row returns every field' },
    },
  },
  {
    id: 'bookings.transition',
    title: 'Move a booking to its next status',
    fn: 'transition-booking',
    method: 'POST',
    access: 'write',
    risk: 'high',
    query: requiredProperty,
    body: {
      bookingId: requiredText(),
      toStatus: requiredText('Target status. Use bookings.cancel to cancel'),
      payload: { type: 'object', properties: bookingChargeFields },
    },
  },
  {
    id: 'bookings.update',
    title: 'Edit stay, guest and pricing details of a booking',
    fn: 'update-booking-details',
    method: 'POST',
    access: 'write',
    risk: 'high',
    query: requiredProperty,
    body: {
      bookingId: requiredText(),
      operation: { type: 'string', required: true, const: 'patch' },
      payload: {
        type: 'object',
        required: true,
        properties: {
          primary_guest_name: text(),
          guest_facebook_name: text(),
          check_in_time: text(),
          check_out_time: text(),
          number_of_adults: amount,
          number_of_children: amount,
          need_parking: flag,
          car_plate_number: text(),
          car_brand_model: text(),
          car_color: text(),
          has_pets: flag,
          pet_name: text(),
          pet_type: text(),
          pet_breed: text(),
          pet_age: text(),
          booking_source: text(),
          guest_special_requests: text(),
          ...bookingChargeFields,
          balance: amount,
        },
      },
    },
  },
  {
    id: 'bookings.reschedule',
    title: 'Change the dates of a booking',
    fn: 'update-booking-details',
    method: 'POST',
    access: 'write',
    risk: 'high',
    query: requiredProperty,
    body: {
      bookingId: requiredText(),
      operation: { type: 'string', required: true, const: 'reschedule' },
      checkInDate: { ...day, required: true },
      checkOutDate: { ...day, required: true },
    },
  },
  {
    id: 'bookings.cancel',
    title: 'Cancel a booking',
    fn: 'cancel-booking',
    method: 'POST',
    access: 'write',
    risk: 'high',
    query: requiredProperty,
    body: {
      bookingId: requiredText(),
      confirm: { type: 'boolean', required: true, const: true },
      reasonCode: text(),
      reasonNote: text(),
      notifyGuest: flag,
    },
  },
  {
    id: 'pricing.get',
    title: 'Get prices, booked dates and blocked dates',
    fn: 'property-pricing',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...requiredProperty, month: text('YYYY-MM') },
  },
  {
    id: 'pricing.update',
    title: 'Change rates, fees and price overrides',
    fn: 'property-pricing',
    method: 'PATCH',
    access: 'write',
    risk: 'high',
    query: requiredProperty,
    body: {
      weekdayNightlyRate: amount,
      weekendNightlyRate: amount,
      downPayment: amount,
      securityDeposit: amount,
      petFee: amount,
      parkingRateGuest: amount,
      guestAdditionalFee: amount,
      dateOverrides: {
        type: 'object',
        values: 'number',
        description:
          'YYYY-MM-DD to nightly rate. Replaces every existing override, so send the ones to keep too',
      },
    },
  },
  {
    id: 'calendar.block',
    title: 'Block dates',
    fn: 'property-pricing',
    method: 'PATCH',
    access: 'write',
    risk: 'low',
    query: requiredProperty,
    body: {
      blockRange: {
        type: 'object',
        required: true,
        properties: {
          startDate: { ...day, required: true },
          endDate: { ...day, required: true },
          note: text(),
        },
      },
    },
  },
  {
    id: 'calendar.unblock',
    title: 'Unblock dates',
    fn: 'property-pricing',
    method: 'PATCH',
    access: 'write',
    risk: 'low',
    query: requiredProperty,
    body: {
      unblockDateKeys: { type: 'array', required: true, description: 'YYYY-MM-DD dates' },
    },
  },
  {
    id: 'finance.summary',
    title: 'Get income and expense totals',
    fn: 'finance-summary',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      ...propertyOrParking,
      ...range,
      basis: { type: 'string', enum: ['check_in', 'check_out', 'completed'] },
      include_cancelled: flag,
      completed_only: flag,
      q: text(),
    },
  },
  {
    id: 'finance.items.list',
    title: 'List expenses and other income',
    fn: 'finance-line-items',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      ...propertyOrParking,
      ...range,
      q: text(),
      include_due_in_range: flag,
      recurrence_series_id: text(),
    },
  },
  {
    id: 'finance.items.create',
    title: 'Add an expense or other income',
    fn: 'finance-line-items',
    method: 'POST',
    access: 'write',
    risk: 'high',
    query: propertyOrParking,
    body: {
      kind: { type: 'string', required: true, enum: ['expense', 'income'] },
      label: requiredText(),
      category: requiredText(),
      amount: { ...amount, required: true },
      occurred_on: { ...day, required: true },
      notes: text(),
      ...recurrence,
    },
  },
  {
    id: 'finance.items.update',
    title: 'Edit an expense or other income',
    fn: 'finance-line-items',
    method: 'PATCH',
    access: 'write',
    risk: 'high',
    query: propertyOrParking,
    body: {
      id: requiredText(),
      label: requiredText(),
      category: requiredText(),
      amount: { ...amount, required: true },
      kind: { type: 'string', enum: ['expense', 'income'] },
      occurred_on: day,
      notes: text(),
      scope: editScope,
      ...recurrence,
    },
  },
  {
    id: 'maintenance.summary',
    title: 'Get maintenance totals',
    fn: 'maintenance-summary',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...requiredProperty, ...range, include_due_in_range: flag, include_overdue: flag },
  },
  {
    id: 'maintenance.items.list',
    title: 'List maintenance items',
    fn: 'maintenance-items',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      ...requiredProperty,
      ...range,
      q: text(),
      include_due_in_range: flag,
      include_overdue: flag,
      recurrence_series_id: text(),
    },
  },
  {
    id: 'maintenance.items.create',
    title: 'Add a maintenance item',
    fn: 'maintenance-items',
    method: 'POST',
    access: 'write',
    risk: 'low',
    query: requiredProperty,
    body: {
      label: requiredText(),
      category: requiredText(),
      scheduled_on: { ...day, required: true },
      notes: text(),
      ...recurrence,
    },
  },
  {
    id: 'maintenance.items.update',
    title: 'Edit a maintenance item',
    fn: 'maintenance-items',
    method: 'PATCH',
    access: 'write',
    risk: 'low',
    query: requiredProperty,
    body: {
      id: requiredText(),
      label: requiredText(),
      category: requiredText(),
      scheduled_on: day,
      notes: text(),
      scope: editScope,
      ...recurrence,
    },
  },
  {
    id: 'dashboard.stats',
    title: 'Get dashboard numbers',
    fn: 'dashboard-stats',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      property_id: text('One of property_id, parking_id, org_id or org_slug is required'),
      parking_id: text(),
      org_id: text(),
      org_slug: text(),
      ...range,
    },
  },
  {
    id: 'analytics.property',
    title: 'Get analytics of a property',
    fn: 'analytics-summary',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...requiredProperty, ...range },
  },
  {
    id: 'analytics.organization',
    title: 'Get analytics of an organization',
    fn: 'analytics-org-summary',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...orgScope, ...range },
  },
  {
    id: 'activity.list',
    title: 'List recent activity',
    fn: 'list-activity-log',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      ...orgSelector,
      scope: { type: 'string', enum: ['org', 'property', 'parking'] },
      propertyId: text(),
      parkingId: text(),
      category: text('Comma-separated'),
      action: text(),
      severity: { type: 'string', enum: ['info', 'notice', 'warning', 'destructive'] },
      targetType: text(),
      targetId: text(),
      q: text(),
      dateFrom: text('ISO date or time'),
      dateTo: text('ISO date or time'),
      cursorTs: text(),
      cursorId: text(),
      limit: { type: 'number' },
    },
  },
  {
    id: 'inbox.threads.list',
    title: 'List inbox conversations',
    fn: 'social-inbox-threads',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: {
      ...propertyOrParking,
      status: { type: 'string', enum: ['all', 'unread', 'pending', 'replied'] },
      platform: { type: 'string', enum: ['all', 'web', 'facebook', 'instagram'] },
      search: text(),
      cursor: text(),
      limit: { type: 'number' },
    },
  },
  {
    id: 'inbox.messages.list',
    title: 'Read one inbox conversation',
    fn: 'social-inbox-messages',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...propertyOrParking, conversation_id: requiredText(), before: text() },
  },
  {
    id: 'inbox.reply',
    title: 'Send a reply to a guest',
    fn: 'social-inbox-send',
    method: 'POST',
    access: 'write',
    risk: 'high',
    query: propertyOrParking,
    body: {
      conversationId: requiredText(),
      text: requiredText(),
      replyToMessageId: text(),
    },
  },
  {
    id: 'reviews.property.list',
    title: 'List reviews of a property',
    fn: 'list-property-reviews',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...requiredProperty, ...reviewFilters },
  },
  {
    id: 'reviews.organization.list',
    title: 'List reviews of an organization',
    fn: 'list-org-reviews',
    method: 'GET',
    access: 'read',
    risk: 'low',
    query: { ...orgScope, ...reviewFilters, properties: text('Comma-separated property ids') },
  },
];

export type AgentOperationMatch =
  { ok: true; operation: AgentOperation } | { ok: false; reason: string };

/** Operations of one function and method. Empty means the token may not call it at all. */
export function operationsFor(fn: string, method: string): AgentOperation[] {
  return AGENT_OPERATIONS.filter((op) => op.fn === fn && op.method === method);
}

const TYPE_LABELS: Record<AgentField['type'], string> = {
  string: 'a string',
  number: 'a number',
  boolean: 'a boolean',
  object: 'an object',
  array: 'an array',
};

function typeOf(value: unknown): string {
  return Array.isArray(value) ? 'array' : typeof value;
}

/** First problem with the query. Its values are text, and a handler reads only one per key. */
function queryProblem(query: URLSearchParams, fields: AgentFields): string | null {
  const values: Record<string, unknown> = {};
  for (const [key, value] of query) {
    if (Object.hasOwn(values, key)) return `${key} is repeated`;
    const type = Object.hasOwn(fields, key) ? fields[key].type : 'string';
    if (type === 'number' && !/^-?\d+(\.\d+)?$/.test(value)) return `${key} must be a number`;
    if (type === 'boolean' && !/^(true|false)$/.test(value)) return `${key} must be true or false`;
    values[key] = type === 'number' ? Number(value) : type === 'boolean' ? value === 'true' : value;
  }
  return fieldsProblem(values, fields);
}

/** First problem with `value` against `fields`, or null when it fits. */
function fieldsProblem(value: unknown, fields: AgentFields, at = ''): string | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return `${at || 'body'} must be an object`;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!Object.hasOwn(fields, key)) return `${at}${key} is not available to agent tokens`;
    const field = fields[key];
    // Null clears an optional field. For a required one it is the same as leaving it out.
    if (record[key] == null) continue;
    if (typeOf(record[key]) !== field.type) {
      return `${at}${key} must be ${TYPE_LABELS[field.type]}`;
    }
    if (field.const !== undefined && record[key] !== field.const) {
      return `${at}${key} must be ${String(field.const)}`;
    }
    if (field.enum && !field.enum.includes(record[key] as string)) {
      return `${at}${key} must be one of ${field.enum.join(', ')}`;
    }
    if (field.values) {
      const { values } = field;
      const wrong = Object.entries(record[key] as object).find(([, v]) => typeOf(v) !== values);
      if (wrong) return `${at}${key}.${wrong[0]} must be ${TYPE_LABELS[values]}`;
    }
    if (field.properties) {
      const nested = fieldsProblem(record[key], field.properties, `${at}${key}.`);
      if (nested) return nested;
    }
  }
  for (const [key, field] of Object.entries(fields)) {
    if (field.required && record[key] == null) return `${at}${key} is required`;
  }
  return null;
}

/** Pick the operation a request is, by its query keys and body fields. */
export function matchOperation(
  candidates: readonly AgentOperation[],
  query: URLSearchParams,
  body: unknown
): AgentOperationMatch {
  // Operations that share a function carry a fixed body value; compare with the one named.
  const named = candidates.filter((operation) =>
    Object.entries(operation.body ?? {}).every(
      ([key, field]) =>
        field.const === undefined || (body as Record<string, unknown> | null)?.[key] === field.const
    )
  );
  // The one that lists every field sent comes last, so its problem is the one reported.
  const listsAll = (operation: AgentOperation) =>
    Object.keys(body ?? {}).every((key) => Object.hasOwn(operation.body ?? {}, key));
  const ordered = (named.length > 0 ? named : [...candidates]).sort(
    (a, b) => Number(listsAll(a)) - Number(listsAll(b))
  );
  let reason = 'This operation is not available to agent tokens';
  for (const operation of ordered) {
    const problem =
      queryProblem(query, operation.query) ??
      (operation.body ? fieldsProblem(body, operation.body) : null);
    if (!problem) return { ok: true, operation };
    reason = problem;
  }
  return { ok: false, reason };
}

/** The public shape of an operation, as `agent-manifest` returns it. */
export function manifestOperation(operation: AgentOperation) {
  return {
    id: operation.id,
    title: operation.title,
    method: operation.method,
    path: `/${operation.fn}`,
    access: operation.access,
    risk: operation.risk,
    input: { query: operation.query, ...(operation.body ? { body: operation.body } : {}) },
  };
}

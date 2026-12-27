/**
 * Property template registry — built-in standard + email template keys,
 * default HTML content, and DB merge helpers.
 */

import { createClient } from './supabaseJs.ts';
import {
  applyPropertyTemplateSamplePlaceholders,
  PROPERTY_TEMPLATE_PLACEHOLDERS_REFERENCE,
  PROPERTY_TEMPLATE_SAMPLE_VARS,
} from './propertyTemplatePlaceholders.ts';
import { normalizeBlockLevelPlaceholdersInHtml } from './normalizeBlockLevelPlaceholders.ts';
import { normalizeEmailCalloutPlaceholders } from './normalizeEmailCalloutPlaceholders.ts';
import type { PropertyAutomationToggleKey } from './propertyAutomationToggles.ts';
import { condoTemplateDefault } from './propertyTemplateDefaults/index.ts';
import { propertyTemplatePlaceholderKeys } from './propertyTemplateCatalog.ts';
import { resolveDocumentRequirements } from './documentRequirements.ts';
import { buildPropertyPlaceholderVars } from './propertyTemplatePropertyVars.ts';
import { resolvePropertyAutomationState } from './propertyAutomationToggles.ts';

export type PropertyTemplateCategory = 'standard' | 'email' | 'message' | 'custom';

/**
 * Rail group. `category` stays the behaviour (guide section, automated email, host-owned);
 * `group` decides where the template sits in the Templates rail and which rail order applies.
 */
export const PROPERTY_TEMPLATE_GROUPS = [
  'stay-guide',
  'guest-messages',
  'guest-emails',
  'building-admin',
  'team-alerts',
] as const;

export type PropertyTemplateGroup = (typeof PROPERTY_TEMPLATE_GROUPS)[number];

/** Icon id resolved to a Lucide component on the client. */
export type PropertyTemplateIconId =
  | 'home'
  | 'log-in'
  | 'log-out'
  | 'car'
  | 'paw'
  | 'mail'
  | 'file-check'
  | 'send'
  | 'file-text'
  | 'x-circle'
  | 'ban'
  | 'undo'
  | 'receipt'
  | 'clipboard'
  | 'message'
  | 'list-checks';

export const PROPERTY_TEMPLATE_CHAPTERS = [
  'getting-in',
  'make-yourself-at-home',
  'before-you-go',
] as const;

export type PropertyTemplateChapter = (typeof PROPERTY_TEMPLATE_CHAPTERS)[number];

export type PropertyTemplateRecipient = 'guest' | 'team' | 'building-admin';

export type PropertyTemplateCondition = 'has_pets' | 'need_parking';

/**
 * Which trip moment a guest-visible custom template belongs to (guest journey plan D8).
 * `always` shows at every stage.
 */
export const GUEST_TEMPLATE_PHASES = [
  'before',
  'arrival',
  'stay',
  'checkout',
  'after',
  'always',
] as const;

export type GuestTemplatePhase = (typeof GUEST_TEMPLATE_PHASES)[number];

export function isGuestTemplatePhase(value: unknown): value is GuestTemplatePhase {
  return typeof value === 'string' && (GUEST_TEMPLATE_PHASES as readonly string[]).includes(value);
}

export type PropertyTemplateKey =
  | 'house-rules'
  | 'check-in-instructions'
  | 'check-out-instructions'
  | 'parking-reminders'
  | 'email-gaf-request'
  | 'email-pet-request'
  | 'email-new-booking-request'
  | 'email-booking-request-received'
  | 'email-booking-acknowledgement'
  | 'email-ready-for-checkin'
  | 'email-sd-refund-form-request'
  | 'email-booking-cancelled-guest'
  | 'email-booking-cancelled-host'
  | 'email-cancellation-request-guest'
  | 'email-date-change-request-guest'
  | 'email-date-change-request-host'
  | 'email-refund-sent-guest'
  | 'email-pre-arrival-reminder'
  | 'email-parking-reminder'
  | 'email-review-request'
  | 'email-review-reminder'
  | 'email-request-expired-guest'
  | 'email-request-expiring-host'
  | 'email-building-admin-cancellation'
  | 'welcome-note'
  | 'getting-here'
  | 'using-the-unit'
  | 'building-amenities'
  | 'pet-guidelines'
  | 'emergency-and-safety'
  | 'message-balance-reminder'
  | 'message-document-follow-up'
  | 'message-check-in-day'
  | 'message-early-check-in'
  | 'message-late-check-out'
  | 'message-noise-reminder'
  | 'message-check-out-reminder'
  | 'message-thank-you'
  | 'message-lost-and-found';

export type PropertyTemplateDefinition = {
  key: PropertyTemplateKey;
  label: string;
  description: string;
  category: Exclude<PropertyTemplateCategory, 'custom'>;
  defaultContent: string;
  /** Maps to `loadEmailTemplate` slug when preview uses the full design shell. */
  previewTemplateSlug?: string;
  group: PropertyTemplateGroup;
  /** Emails only: who receives it. */
  recipient: PropertyTemplateRecipient | null;
  /** Host language "When" line, for example "Guest submits the form". */
  trigger: string | null;
  /** Automation master switch in Settings → Email automations. */
  automationToggleKey: PropertyAutomationToggleKey | null;
  iconId: PropertyTemplateIconId;
  /** Email only. Null on guide sections and messages. */
  defaultSubject: string | null;
  /** GAF and pet subjects stay fixed because inbound approval parses them. */
  subjectLocked: boolean;
  /** Guide sections only. */
  chapter: PropertyTemplateChapter | null;
  defaultPhase: GuestTemplatePhase | null;
  defaultGuestVisible: boolean;
  /** Guide section renders only for matching bookings. */
  condition: PropertyTemplateCondition | null;
  /** Cannot be switched on until the host edits the default scaffold. */
  requiresEdit: boolean;
  /** Building admin group shows only when this property requirement applies. */
  appliesWhen: 'gaf-or-pet-required' | null;
};

export type PropertyTemplateRow = {
  id: string;
  property_id: string;
  template_key: string;
  category: PropertyTemplateCategory;
  name: string | null;
  content: string;
  section_image_url: string | null;
  folder_id: string | null;
  /** Guide sections and custom templates: render this template for guests. */
  guest_visible?: boolean | null;
  /** Guide sections and custom templates: which trip stage shows it. Null means `always`. */
  guest_phase?: string | null;
  /** Email subject override. Null falls through to the shipped default. */
  subject?: string | null;
  /** Hash of the shipped default at save time, for the "new default available" badge. */
  default_hash?: string | null;
  updated_at: string;
};

export type PropertyTemplateFolderRow = {
  id: string;
  property_id: string;
  name: string;
  position: number;
  created_at: string;
  updated_at: string;
};

export type PropertyTemplateFolderDto = {
  id: string;
  name: string;
  position: number;
  /** How many custom templates currently sit in this folder. */
  templateCount: number;
};

export type PropertyTemplateDto = {
  templateKey: string;
  name: string;
  category: PropertyTemplateCategory;
  content: string;
  defaultContent: string;
  isDefault: boolean;
  description: string | null;
  previewTemplateSlug: string | null;
  sectionImageUrl: string | null;
  /** Custom templates only: the host folder holding this template, or null when ungrouped. */
  folderId: string | null;
  /** Custom templates only: whether guests see it on the trip page and in the stay guide. */
  guestVisible: boolean;
  /** Custom templates only: the trip stage that shows it. `always` when unset. */
  guestPhase: GuestTemplatePhase;
  updatedAt: string | null;
  /** Allowed `{{tokens}}` for this template, from the server catalog. */
  placeholderKeys: string[];
  /** Rail group. Null for host-owned rows, which sit in folders or Custom. */
  group: PropertyTemplateGroup | null;
  recipient: PropertyTemplateRecipient | null;
  trigger: string | null;
  automationToggleKey: PropertyAutomationToggleKey | null;
  iconId: PropertyTemplateIconId | null;
  /** Email only. `subject` is the saved override; this is the shipped default. */
  defaultSubject: string | null;
  /** The shipped default subject with real property values, for the editor placeholder. */
  defaultSubjectPreview: string | null;
  subjectLocked: boolean;
  chapter: PropertyTemplateChapter | null;
  defaultPhase: GuestTemplatePhase | null;
  defaultGuestVisible: boolean;
  condition: PropertyTemplateCondition | null;
  requiresEdit: boolean;
  appliesWhen: 'gaf-or-pet-required' | null;
  /** Saved subject override, or null when the shipped default applies. */
  subject: string | null;
  /** True when the shipped default changed after this row was customized. */
  newDefaultAvailable: boolean;
  /** Automation master switch state, or null for templates that never fire automatically. */
  automationEnabled: boolean | null;
  /** Would be on per the property's setting but forced off by the plan tier. */
  automationPlanBlocked: boolean;
};

type BuiltinTemplateContent = {
  key: PropertyTemplateKey;
  label: string;
  description: string;
  category: Exclude<PropertyTemplateCategory, 'custom'>;
  defaultContent: string;
  previewTemplateSlug?: string;
};

/**
 * Legacy inline copy. The pack below is authoritative: `BUILTIN_TEMPLATES` overrides
 * `defaultContent` from `propertyTemplateDefaults/condo.ts`, so the two can never disagree at
 * runtime. The inline strings are removed in the copy-refresh pass.
 */
const BUILTIN_CONTENT: BuiltinTemplateContent[] = [
  {
    key: 'house-rules',
    label: 'House rules',
    description: 'Set rules and guidelines for guests during their stay.',
    category: 'standard',
    defaultContent: `<h2>House Rules</h2>
<p>Welcome to our property! Please follow these guidelines to ensure a pleasant stay:</p>
<ul>
<li><strong>No smoking</strong> inside the property</li>
<li><strong>No parties or events</strong> without prior approval</li>
<li><strong>Quiet hours</strong> from 10 PM to 8 AM</li>
<li><strong>Pets</strong> allowed with prior approval and additional fee</li>
<li><strong>Maximum occupancy</strong> must be respected</li>
</ul>
<p>Please treat the property with care and respect. Any damages will be deducted from the security deposit.</p>`,
  },
  {
    key: 'check-in-instructions',
    label: 'Check-in',
    description: 'Provide detailed instructions for guest check-in process.',
    category: 'standard',
    defaultContent: `<h2>Check-in Instructions</h2>
<p>Welcome! Here's everything you need to know for your check-in:</p>
<h3>Check-in Time</h3>
<p>Standard check-in time is <strong>2:00 PM</strong>. Early check-in may be available upon request.</p>
<h3>Getting Access</h3>
<ol>
<li>Upon arrival, proceed to the building lobby</li>
<li>Check in at the front desk with your valid ID</li>
<li>Collect your keys and parking pass (if applicable)</li>
</ol>
<h3>Self Check-in (After Hours)</h3>
<p>For late arrivals, use the lockbox code sent to your email. The lockbox is located near the main entrance.</p>`,
  },
  {
    key: 'check-out-instructions',
    label: 'Check-out',
    description: 'Guide guests through the check-out process.',
    category: 'standard',
    defaultContent: `<h2>Check-out Instructions</h2>
<p>Thank you for staying with us! Please follow these steps for check-out:</p>
<h3>Check-out Time</h3>
<p>Standard check-out time is <strong>11:00 AM</strong>. Late check-out may be available upon request.</p>
<h3>Before You Leave</h3>
<ul>
<li>Return all keys to the front desk or lockbox</li>
<li>Dispose of trash in designated bins</li>
<li>Ensure all windows and doors are locked</li>
<li>Turn off all lights and air conditioning</li>
<li>Check for personal belongings</li>
</ul>`,
  },
  {
    key: 'parking-reminders',
    label: 'Parking',
    description: 'Important information about parking regulations and procedures.',
    category: 'standard',
    defaultContent: `<h2>Parking Reminders</h2>
<p>Important information about parking at our property:</p>
<h3>Parking Registration</h3>
<p>All vehicles must be registered with building security. Please provide:</p>
<ul>
<li>Vehicle plate number</li>
<li>Vehicle make/model</li>
<li>Vehicle color</li>
</ul>
<h3>Parking Rules</h3>
<ul>
<li>Park only in designated guest parking areas</li>
<li>Display your parking pass visibly on your dashboard</li>
<li>Do not park in reserved or handicap spaces without proper permits</li>
</ul>`,
  },
  {
    key: 'email-gaf-request',
    label: 'GAF request',
    description: 'Request email sent to building admin for guest registration approval.',
    category: 'email',
    previewTemplateSlug: 'gaf-request',
    defaultContent: `<p>{{urgent_notice}}</p>
<p>{{update_notice}}</p>
<p>Good day,</p>
<p>Kindly review the Guest Advise Form (GAF) request for <strong>{{tower_and_unit_number}}</strong>, dated from <strong>{{check_in_date}} to {{check_out_date}}</strong>, for your approval.</p>
<p>Please let me know if you need any additional information.</p>
<p>Thank you for your assistance.</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-pet-request',
    label: 'Pet request',
    description: 'Request email sent to building admin for pet approval.',
    category: 'email',
    previewTemplateSlug: 'pet-request',
    defaultContent: `<p>{{urgent_notice}}</p>
<p>{{update_notice}}</p>
<p>Good day,</p>
<p>May we kindly request approval for our guest to bring a pet during their stay at <strong>{{tower_and_unit_number}}</strong> from <strong>{{check_in_date}}</strong> to <strong>{{check_out_date}}</strong>.</p>
<p>{{pet_details_section}}</p>
<p>{{pet_attachments_section}}</p>
<p>Please let us know if you need any additional information or documentation.</p>
<p>Thank you for your consideration.</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-new-booking-request',
    label: 'New booking request',
    description: 'Owner alert when a guest submits a new booking form.',
    category: 'email',
    previewTemplateSlug: 'new-booking-request',
    defaultContent: `<p>{{urgent_notice}}</p>
<p>A new booking request has been submitted. Please <strong>review and approve as soon as possible</strong>.</p>
<p>{{new_booking_detail_tables}}</p>
<p>{{downpayment_receipt_ai_section}}</p>
<p>{{booking_link_cta}}</p>`,
  },
  {
    key: 'email-booking-request-received',
    label: 'Booking request received',
    description: 'Guest email right after a booking request is submitted.',
    category: 'email',
    defaultContent: `<p>Hi <strong>{{guest_facebook_name}}</strong>,</p>
<p>We received your booking request for <strong>{{property_name}}</strong> from <strong>{{check_in_date}}</strong> to <strong>{{check_out_date}}</strong>.</p>
<p>Your host is reviewing it now. We will email you as soon as it is confirmed.</p>
<p>{{booking_request_received_flow_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-booking-acknowledgement',
    label: 'Booking confirmed',
    description: 'Guest email after admin proceeds to pending documents.',
    category: 'email',
    previewTemplateSlug: 'booking-acknowledgement',
    defaultContent: `<p>{{booking_acknowledgement_flow_section}}</p>
<p>Thank you for choosing {{property_name}}. We look forward to hosting you!</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-ready-for-checkin',
    label: 'Check-in details',
    description: 'Guest email with check-in details and payment breakdown.',
    category: 'email',
    previewTemplateSlug: 'ready-for-checkin',
    defaultContent: `<p>Dear <strong>{{guest_facebook_name}}</strong>,</p>
<p>Your check-in details are ready. We look forward to hosting you.</p>
<p>{{trip_cta_section}}</p>
<p>{{ready_for_checkin_booking_summary_section}}</p>
<p>{{payment_breakdown_section}}</p>
<p>{{gcash_payment_section}}</p>
<p>{{document_reminders_section}}</p>
<p>{{stay_guide_cta_section}}</p>
<p>{{ready_for_checkin_contact_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-sd-refund-form-request',
    label: 'Check-out and deposit refund',
    description: 'Guest email with check-out checklist and security deposit refund form link.',
    category: 'email',
    previewTemplateSlug: 'sd-refund-form-request',
    defaultContent: `<p>Hi <strong>{{guest_facebook_name}}</strong>,</p>
<p>Thank you for staying with us! We hope you had a wonderful stay! Please follow the check-out instructions below. After that, please open and fill out the SD refund form so that we can process your refund.</p>
<p>{{sd_refund_checklist_section}}</p>
<p>{{sd_refund_details_section}}</p>
<p>{{trip_cta_section}}</p>`,
  },
  {
    key: 'email-booking-cancelled-guest',
    label: 'Booking cancelled',
    description: 'Guest email when a booking is cancelled.',
    category: 'email',
    defaultContent: `<p>Hi <strong>{{guest_facebook_name}}</strong>,</p>
<p>{{cancellation_intro}}</p>
<p>This is for your stay at <strong>{{tower_and_unit_number}}</strong> from <strong>{{check_in_date}}</strong> to <strong>{{check_out_date}}</strong>.</p>
<p>{{cancellation_detail_section}}</p>
<p>You can see the latest status any time from your trip page.</p>
<p>{{trip_cta_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-booking-cancelled-host',
    label: 'Booking cancelled',
    description: 'Host email when a guest cancels or asks to cancel.',
    category: 'email',
    defaultContent: `<p>Hello,</p>
<p>A booking was cancelled.</p>
<p>{{cancellation_detail_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-cancellation-request-guest',
    label: 'Cancellation request',
    description: 'Guest email for a cancellation request received, approved or declined.',
    category: 'email',
    defaultContent: `<p>Hi <strong>{{guest_facebook_name}}</strong>,</p>
<p><strong>{{cancellation_request_title}}</strong></p>
<p>{{cancellation_detail_section}}</p>
<p>{{trip_cta_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-date-change-request-guest',
    label: 'Reschedule request',
    description: 'Guest email when a reschedule request is received, approved, declined or expires.',
    category: 'email',
    defaultContent: `<p>Hi <strong>{{guest_facebook_name}}</strong>,</p>
<p><strong>{{date_change_request_title}}</strong></p>
<p>{{date_change_request_message}}</p>
<p>{{date_change_detail_section}}</p>
<p>{{trip_cta_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-date-change-request-host',
    label: 'Reschedule request',
    description: 'Host email when a guest asks to reschedule.',
    category: 'email',
    defaultContent: `<p>Hello,</p>
<p>{{date_change_request_title}}</p>
<p>{{date_change_detail_section}}</p>
<p>{{email_signature_section}}</p>`,
  },
  {
    key: 'email-refund-sent-guest',
    label: 'Refund sent',
    description: 'Guest email when the host marks a refund as sent.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-pre-arrival-reminder',
    label: 'Arrival reminder',
    description: 'Guest email two days before check-in.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-parking-reminder',
    label: 'Parking reminder',
    description: 'Guest email when they asked for parking but have no slot yet.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-review-request',
    label: 'Review request',
    description: 'Guest email when the review window opens.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-review-reminder',
    label: 'Review reminder',
    description: 'Guest email before the review window closes.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-request-expired-guest',
    label: 'Request expired',
    description: 'Guest email when a pending request expires.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-request-expiring-host',
    label: 'Request expiring',
    description: 'Team alert before a pending request expires.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'email-building-admin-cancellation',
    label: 'GAF cancellation',
    description: 'Building admin notice to cancel a GAF for a cancelled booking.',
    category: 'email',
    defaultContent: '',
  },
  {
    key: 'welcome-note',
    label: 'Welcome',
    description: 'Your welcome note for this stay.',
    category: 'standard',
    defaultContent: '',
  },
  {
    key: 'getting-here',
    label: 'Getting here',
    description: 'Directions to the building.',
    category: 'standard',
    defaultContent: '',
  },
  {
    key: 'using-the-unit',
    label: 'Using the unit',
    description: 'Appliances, kitchen and internet.',
    category: 'standard',
    defaultContent: '',
  },
  {
    key: 'building-amenities',
    label: 'Building amenities',
    description: 'Pool, gym and common areas.',
    category: 'standard',
    defaultContent: '',
  },
  {
    key: 'pet-guidelines',
    label: 'Pet guidelines',
    description: 'Rules for guests bringing a pet.',
    category: 'standard',
    defaultContent: '',
  },
  {
    key: 'emergency-and-safety',
    label: 'Emergency and safety',
    description: 'Emergency contacts and safety steps.',
    category: 'standard',
    defaultContent: '',
  },
  {
    key: 'message-balance-reminder',
    label: 'Balance reminder',
    description: 'Before check-in when a balance is unpaid.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-document-follow-up',
    label: 'Missing documents',
    description: 'While the booking is pending documents.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-check-in-day',
    label: 'Check-in day',
    description: 'Morning of arrival.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-early-check-in',
    label: 'Early check-in',
    description: 'Guest asks to arrive early.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-late-check-out',
    label: 'Late check-out',
    description: 'Guest asks to stay later.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-noise-reminder',
    label: 'Noise reminder',
    description: 'A complaint came from the building.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-check-out-reminder',
    label: 'Check-out reminder',
    description: 'Evening before check-out.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-thank-you',
    label: 'Thank you',
    description: 'After check-out.',
    category: 'message',
    defaultContent: '',
  },
  {
    key: 'message-lost-and-found',
    label: 'Item left behind',
    description: 'After check-out.',
    category: 'message',
    defaultContent: '',
  },
];

type BuiltinMeta = {
  group: PropertyTemplateGroup;
  recipient: PropertyTemplateRecipient | null;
  trigger: string | null;
  automationToggleKey: PropertyAutomationToggleKey | null;
  iconId: PropertyTemplateIconId;
  subjectLocked: boolean;
  chapter: PropertyTemplateChapter | null;
  defaultPhase: GuestTemplatePhase | null;
  defaultGuestVisible: boolean;
  condition: PropertyTemplateCondition | null;
  requiresEdit: boolean;
  appliesWhen: 'gaf-or-pet-required' | null;
};

function guideMeta(input: {
  chapter: PropertyTemplateChapter;
  phase: GuestTemplatePhase;
  iconId: PropertyTemplateIconId;
  condition?: PropertyTemplateCondition;
  visible?: boolean;
  requiresEdit?: boolean;
}): BuiltinMeta {
  return {
    group: 'stay-guide',
    recipient: null,
    trigger: null,
    automationToggleKey: null,
    iconId: input.iconId,
    subjectLocked: false,
    chapter: input.chapter,
    defaultPhase: input.phase,
    defaultGuestVisible: input.visible ?? true,
    condition: input.condition ?? null,
    requiresEdit: input.requiresEdit ?? false,
    appliesWhen: null,
  };
}

function emailMeta(input: {
  group: PropertyTemplateGroup;
  recipient: PropertyTemplateRecipient;
  trigger: string;
  iconId: PropertyTemplateIconId;
  toggle?: PropertyAutomationToggleKey;
  subjectLocked?: boolean;
  appliesWhen?: 'gaf-or-pet-required';
}): BuiltinMeta {
  return {
    group: input.group,
    recipient: input.recipient,
    trigger: input.trigger,
    automationToggleKey: input.toggle ?? null,
    iconId: input.iconId,
    subjectLocked: input.subjectLocked ?? false,
    chapter: null,
    defaultPhase: null,
    defaultGuestVisible: false,
    condition: null,
    requiresEdit: false,
    appliesWhen: input.appliesWhen ?? null,
  };
}

function messageMeta(input: { iconId?: PropertyTemplateIconId }): BuiltinMeta {
  return {
    group: 'guest-messages',
    recipient: null,
    trigger: null,
    automationToggleKey: null,
    iconId: input.iconId ?? 'message',
    subjectLocked: false,
    chapter: null,
    defaultPhase: null,
    defaultGuestVisible: false,
    condition: null,
    requiresEdit: false,
    appliesWhen: null,
  };
}

const BUILTIN_META: Record<PropertyTemplateKey, BuiltinMeta> = {
  'house-rules': guideMeta({
    chapter: 'make-yourself-at-home',
    phase: 'always',
    iconId: 'home',
  }),
  'check-in-instructions': guideMeta({
    chapter: 'getting-in',
    phase: 'arrival',
    iconId: 'log-in',
  }),
  'check-out-instructions': guideMeta({
    chapter: 'before-you-go',
    phase: 'checkout',
    iconId: 'log-out',
  }),
  'parking-reminders': guideMeta({
    chapter: 'make-yourself-at-home',
    phase: 'arrival',
    iconId: 'car',
    condition: 'need_parking',
  }),
  'email-gaf-request': emailMeta({
    group: 'building-admin',
    recipient: 'building-admin',
    trigger: 'Host approves a booking that needs a GAF',
    iconId: 'file-check',
    toggle: 'emailGafRequest',
    subjectLocked: true,
    appliesWhen: 'gaf-or-pet-required',
  }),
  'email-pet-request': emailMeta({
    group: 'building-admin',
    recipient: 'building-admin',
    trigger: 'Host approves a booking with a pet',
    iconId: 'paw',
    toggle: 'emailPetRequest',
    subjectLocked: true,
    appliesWhen: 'gaf-or-pet-required',
  }),
  'email-new-booking-request': emailMeta({
    group: 'team-alerts',
    recipient: 'team',
    trigger: 'Guest submits the form',
    iconId: 'mail',
    toggle: 'emailNewBookingRequest',
  }),
  'email-booking-request-received': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Guest submits the form',
    iconId: 'mail',
    toggle: 'emailBookingRequestReceived',
  }),
  'email-booking-acknowledgement': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Host approves the request',
    iconId: 'send',
    toggle: 'emailBookingAcknowledgement',
  }),
  'email-ready-for-checkin': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Booking reaches Ready for check-in',
    iconId: 'log-in',
    toggle: 'emailReadyForCheckin',
  }),
  'email-sd-refund-form-request': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Before check-out (cron lead time)',
    iconId: 'file-text',
    toggle: 'emailSdRefundCheckout',
  }),
  'email-booking-cancelled-guest': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Booking becomes Cancelled',
    iconId: 'x-circle',
  }),
  'email-cancellation-request-guest': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Guest requests, then host approves or declines',
    iconId: 'undo',
  }),
  'email-date-change-request-guest': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Guest requests, then host approves or declines',
    iconId: 'undo',
  }),
  'email-date-change-request-host': emailMeta({
    group: 'team-alerts',
    recipient: 'team',
    trigger: 'Guest asks to reschedule',
    iconId: 'undo',
  }),
  'email-refund-sent-guest': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Host records a refund',
    iconId: 'receipt',
  }),
  'email-booking-cancelled-host': emailMeta({
    group: 'team-alerts',
    recipient: 'team',
    trigger: 'Guest cancels or asks to cancel',
    iconId: 'ban',
  }),
  'email-pre-arrival-reminder': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: '2 days before check-in',
    iconId: 'log-in',
    toggle: 'emailPreArrivalReminder',
  }),
  'email-parking-reminder': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Guest asked for parking and has no slot yet',
    iconId: 'car',
    toggle: 'emailParkingReminder',
  }),
  'email-review-request': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Review window opens',
    iconId: 'send',
    toggle: 'emailReviewRequest',
  }),
  'email-review-reminder': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Review window closes soon',
    iconId: 'send',
    toggle: 'emailReviewReminder',
  }),
  'email-request-expired-guest': emailMeta({
    group: 'guest-emails',
    recipient: 'guest',
    trigger: 'Pending request expires',
    iconId: 'x-circle',
  }),
  'email-request-expiring-host': emailMeta({
    group: 'team-alerts',
    recipient: 'team',
    trigger: 'Request still pending 2 days before expiry',
    iconId: 'ban',
  }),
  'email-building-admin-cancellation': emailMeta({
    group: 'building-admin',
    recipient: 'building-admin',
    trigger: 'A booking whose GAF was sent is cancelled',
    iconId: 'file-text',
    toggle: 'emailBuildingAdminCancellation',
    appliesWhen: 'gaf-or-pet-required',
  }),
  'welcome-note': guideMeta({ chapter: 'getting-in', phase: 'arrival', iconId: 'home' }),
  'getting-here': guideMeta({
    chapter: 'getting-in',
    phase: 'before',
    iconId: 'car',
    visible: false,
  }),
  'using-the-unit': guideMeta({
    chapter: 'make-yourself-at-home',
    phase: 'stay',
    iconId: 'list-checks',
    visible: false,
  }),
  'building-amenities': guideMeta({
    chapter: 'make-yourself-at-home',
    phase: 'stay',
    iconId: 'list-checks',
    visible: false,
  }),
  'pet-guidelines': guideMeta({
    chapter: 'make-yourself-at-home',
    phase: 'arrival',
    iconId: 'paw',
    condition: 'has_pets',
  }),
  'emergency-and-safety': guideMeta({
    chapter: 'make-yourself-at-home',
    phase: 'stay',
    iconId: 'list-checks',
  }),
  'message-balance-reminder': messageMeta({}),
  'message-document-follow-up': messageMeta({}),
  'message-check-in-day': messageMeta({}),
  'message-early-check-in': messageMeta({}),
  'message-late-check-out': messageMeta({}),
  'message-noise-reminder': messageMeta({}),
  'message-check-out-reminder': messageMeta({}),
  'message-thank-you': messageMeta({}),
  'message-lost-and-found': messageMeta({}),
};

/**
 * Built-ins with pack copy applied. The pack is the source of truth for content and subject;
 * the metadata table is the source of truth for group, trigger, toggle and guide behaviour.
 */
const BUILTIN_TEMPLATES: PropertyTemplateDefinition[] = BUILTIN_CONTENT.map((content) => {
  const meta = BUILTIN_META[content.key];
  const pack = condoTemplateDefault(content.key);
  return {
    ...content,
    ...meta,
    defaultContent: pack?.content ?? content.defaultContent,
    defaultSubject: pack?.subject ?? null,
  };
});

const BUILTIN_BY_KEY = new Map(BUILTIN_TEMPLATES.map((t) => [t.key, t]));

export function listBuiltinPropertyTemplates(): PropertyTemplateDefinition[] {
  return [...BUILTIN_TEMPLATES];
}

export function getBuiltinPropertyTemplate(key: string): PropertyTemplateDefinition | undefined {
  return BUILTIN_BY_KEY.get(key as PropertyTemplateKey);
}

export function isBuiltinPropertyTemplateKey(key: string): boolean {
  return BUILTIN_BY_KEY.has(key as PropertyTemplateKey);
}

export function isCustomTemplateKey(key: string): boolean {
  return key.startsWith('custom-');
}

const MAX_TEMPLATE_CONTENT_LENGTH = 120_000;
const MAX_CUSTOM_TEMPLATE_NAME_LENGTH = 120;
const MAX_CUSTOM_TEMPLATES = 20;

export function validateTemplateContent(content: string): string | null {
  if (typeof content !== 'string') return 'Content must be a string';
  if (content.length > MAX_TEMPLATE_CONTENT_LENGTH) {
    return `Content must be at most ${MAX_TEMPLATE_CONTENT_LENGTH} characters`;
  }
  return null;
}

function normalizeStoredTemplateContent(content: string, templateKey?: string): string {
  let out = normalizeBlockLevelPlaceholdersInHtml(content);
  if (templateKey) {
    out = normalizeEmailCalloutPlaceholders(out, templateKey, {
      ensureMissing: true,
    });
  }
  return out;
}

/**
 * Canonical form for comparing a saved row against its shipped default.
 *
 * TipTap round-trips the same HTML in a different shape: `<li>text</li>` comes back as
 * `<li><p>text</p></li>`, and formatting newlines disappear. A raw string compare made an
 * untouched default read as Customized after one open-and-save, so both sides are normalized.
 */
function canonicalizeTiptapListItems(html: string): string {
  return html.replace(
    /<li(\s[^>]*)?>([\s\S]*?)<\/li>/gi,
    (match, attrs: string | undefined, inner: string) => {
      const body = String(inner ?? '').trim();
      if (!body || /^<(p|ul|ol|table|h[1-6])\b/i.test(body)) return match;
      return `<li${attrs ?? ''}><p>${body}</p></li>`;
    }
  );
}

export function normalizeTemplateContentForCompare(content: string, templateKey?: string): string {
  if (!content) return '';
  return canonicalizeTiptapListItems(normalizeStoredTemplateContent(content, templateKey))
    .replace(/\s*\n\s*/g, '')
    .trim();
}

/**
 * Stable hash of a shipped default (content + subject). FNV-1a 32-bit is enough to notice a
 * default changed; it is not a security primitive.
 */
export function hashTemplateDefault(content: string, subject?: string | null): string {
  const source = `${normalizeTemplateContentForCompare(content)}\n${(subject ?? '').trim()}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

export function templateDefaultHash(templateKey: string): string | null {
  const builtin = getBuiltinPropertyTemplate(templateKey);
  if (!builtin) return null;
  return hashTemplateDefault(builtin.defaultContent, builtin.defaultSubject);
}

const MAX_TEMPLATE_SUBJECT_LENGTH = 200;

export function validateTemplateSubject(subject: string | null | undefined): string | null {
  if (subject == null) return null;
  if (/[\r\n]/.test(subject)) return 'Subject must be a single line';
  if (subject.length > MAX_TEMPLATE_SUBJECT_LENGTH) {
    return `Subject must be at most ${MAX_TEMPLATE_SUBJECT_LENGTH} characters`;
  }
  return null;
}

export function validateCustomTemplateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Template name is required';
  if (trimmed.length > MAX_CUSTOM_TEMPLATE_NAME_LENGTH) {
    return `Name must be at most ${MAX_CUSTOM_TEMPLATE_NAME_LENGTH} characters`;
  }
  return null;
}

function supabaseAdmin() {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );
}

export async function getPropertyTemplateRow(
  propertyId: string,
  templateKey: string
): Promise<PropertyTemplateRow | null> {
  const { data, error } = await supabaseAdmin()
    .from('property_template_contents')
    .select('*')
    .eq('property_id', propertyId)
    .eq('template_key', templateKey)
    .maybeSingle();

  if (error) {
    console.error('[propertyTemplates] getPropertyTemplateRow:', error);
    throw new Error('Failed to load property template');
  }
  return (data as PropertyTemplateRow | null) ?? null;
}

export async function listPropertyTemplateRows(propertyId: string): Promise<PropertyTemplateRow[]> {
  const { data, error } = await supabaseAdmin()
    .from('property_template_contents')
    .select('*')
    .eq('property_id', propertyId)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('[propertyTemplates] listPropertyTemplateRows:', error);
    throw new Error('Failed to load property templates');
  }
  return (data ?? []) as PropertyTemplateRow[];
}

export async function upsertPropertyTemplateRow(input: {
  propertyId: string;
  templateKey: string;
  category: PropertyTemplateCategory;
  name?: string | null;
  content: string;
  /** Email subject override. Locked subjects (GAF, pet) ignore it. */
  subject?: string | null;
  sectionImageUrl?: string | null;
  /** Guide sections and custom templates; ignored for email and message rows. */
  folderId?: string | null;
  /** Guide sections and custom templates: render it for guests. */
  guestVisible?: boolean;
  /** Guide sections and custom templates: the trip stage that shows it. */
  guestPhase?: GuestTemplatePhase;
}): Promise<PropertyTemplateRow> {
  const builtin = getBuiltinPropertyTemplate(input.templateKey);
  const patch: Record<string, unknown> = {
    property_id: input.propertyId,
    template_key: input.templateKey,
    category: input.category,
    content: normalizeStoredTemplateContent(input.content, input.templateKey),
    updated_at: new Date().toISOString(),
  };
  if (builtin) {
    patch.default_hash = hashTemplateDefault(builtin.defaultContent, builtin.defaultSubject);
  }
  /*
   * Only write `name` when the caller supplied one. An unconditional
   * `name: input.name ?? null` wiped the stored name on every content save,
   * which left custom templates displaying their raw `custom-<uuid>` key.
   */
  if (input.name !== undefined) {
    patch.name = input.name?.trim() || null;
  }
  if (input.subject !== undefined && !builtin?.subjectLocked) {
    patch.subject = input.subject?.trim() || null;
  }
  if (input.sectionImageUrl !== undefined) {
    patch.section_image_url = input.sectionImageUrl?.trim() || null;
  }
  if (input.folderId !== undefined) {
    patch.folder_id = input.category === 'custom' ? input.folderId : null;
  }
  const allowsGuestVisibility = input.category === 'custom' || input.category === 'standard';
  /*
   * A guide section saved for the first time must inherit its registry visibility. Without
   * this, editing or resetting a default-visible section inserted a row with
   * `guest_visible = false` and silently hid it from guests. Only apply the default on insert;
   * an existing row may be an explicit host choice.
   */
  let existingGuideRow: PropertyTemplateRow | null = null;
  if (
    builtin?.category === 'standard' &&
    input.guestVisible === undefined &&
    allowsGuestVisibility
  ) {
    existingGuideRow = await getPropertyTemplateRow(input.propertyId, input.templateKey);
  }
  if (input.guestVisible !== undefined) {
    patch.guest_visible = allowsGuestVisibility ? input.guestVisible : false;
  } else if (builtin?.category === 'standard' && !existingGuideRow) {
    patch.guest_visible = builtin.defaultGuestVisible;
  }
  if (input.guestPhase !== undefined) {
    patch.guest_phase = allowsGuestVisibility ? input.guestPhase : null;
  } else if (builtin?.category === 'standard' && !existingGuideRow) {
    patch.guest_phase = builtin.defaultPhase ?? 'always';
  }

  const { data, error } = await supabaseAdmin()
    .from('property_template_contents')
    .upsert(patch, { onConflict: 'property_id,template_key' })
    .select('*')
    .single();

  if (error || !data) {
    console.error('[propertyTemplates] upsertPropertyTemplateRow:', error);
    throw new Error('Failed to save property template');
  }
  return data as PropertyTemplateRow;
}

export async function deletePropertyTemplateRow(
  propertyId: string,
  templateKey: string
): Promise<void> {
  const { error } = await supabaseAdmin()
    .from('property_template_contents')
    .delete()
    .eq('property_id', propertyId)
    .eq('template_key', templateKey);

  if (error) {
    console.error('[propertyTemplates] deletePropertyTemplateRow:', error);
    throw new Error('Failed to delete property template');
  }
}

export async function countCustomTemplates(propertyId: string): Promise<number> {
  const { count, error } = await supabaseAdmin()
    .from('property_template_contents')
    .select('*', { count: 'exact', head: true })
    .eq('property_id', propertyId)
    .like('template_key', 'custom-%');

  if (error) {
    console.error('[propertyTemplates] countCustomTemplates:', error);
    throw new Error('Failed to count custom templates');
  }
  return count ?? 0;
}

/** Saved row for a custom template (`custom-*` keys are never built-in). */
export async function resolveCustomTemplateRow(
  propertyId: string,
  templateKey: string
): Promise<{ content: string; name: string } | null> {
  const { data, error } = await supabaseAdmin()
    .from('property_template_contents')
    .select('content, name')
    .eq('property_id', propertyId)
    .eq('template_key', templateKey)
    .maybeSingle();

  if (error) {
    console.error('[propertyTemplates] resolveCustomTemplateRow:', error);
    throw new Error('Failed to load custom template content');
  }
  if (!data?.content?.trim()) return null;

  return {
    content: normalizeStoredTemplateContent(String(data.content), templateKey),
    name: data.name?.trim() || 'Custom template',
  };
}

/** Resolved HTML body for a built-in or saved property template. */
export async function resolvePropertyTemplateContent(
  propertyId: string | undefined,
  templateKey: PropertyTemplateKey
): Promise<{
  content: string;
  label: string;
  sectionImageUrl: string | null;
  updatedAt: string | null;
}> {
  const builtin = getBuiltinPropertyTemplate(templateKey);
  if (!builtin) {
    throw new Error(`Unknown property template key: ${templateKey}`);
  }

  if (propertyId) {
    const { data, error } = await supabaseAdmin()
      .from('property_template_contents')
      .select('content, section_image_url, updated_at')
      .eq('property_id', propertyId)
      .eq('template_key', templateKey)
      .maybeSingle();

    if (error) {
      console.error('[propertyTemplates] resolvePropertyTemplateContent:', error);
      throw new Error('Failed to load property template content');
    }

    if (data?.content != null && String(data.content).trim()) {
      return {
        content: normalizeStoredTemplateContent(String(data.content), templateKey),
        label: builtin.label,
        sectionImageUrl: String(data.section_image_url ?? '').trim() || null,
        updatedAt: data.updated_at ? String(data.updated_at) : null,
      };
    }
  }

  return {
    content: builtin.defaultContent,
    label: builtin.label,
    sectionImageUrl: null,
    updatedAt: null,
  };
}

export { MAX_CUSTOM_TEMPLATES };

function rowToDto(
  row: PropertyTemplateRow,
  builtin?: PropertyTemplateDefinition
): PropertyTemplateDto {
  const defaultContent = builtin?.defaultContent ?? '';
  const isDefaultContent =
    normalizeTemplateContentForCompare(row.content, row.template_key) ===
    normalizeTemplateContentForCompare(defaultContent, row.template_key);
  const isDefaultSubject =
    !builtin ||
    builtin.subjectLocked ||
    (row.subject?.trim() ?? '') === (builtin.defaultSubject?.trim() ?? '');
  const isDefault = isDefaultContent && isDefaultSubject;
  const currentDefaultHash = builtin
    ? hashTemplateDefault(builtin.defaultContent, builtin.defaultSubject)
    : null;
  return {
    templateKey: row.template_key,
    name: row.name?.trim() || builtin?.label || row.template_key,
    category: row.category,
    content: normalizeStoredTemplateContent(row.content, row.template_key),
    defaultContent,
    isDefault,
    description: builtin?.description ?? null,
    previewTemplateSlug: builtin?.previewTemplateSlug ?? null,
    sectionImageUrl: String(row.section_image_url ?? '').trim() || null,
    folderId: row.category === 'custom' ? (row.folder_id ?? null) : null,
    guestVisible:
      row.category === 'custom' || row.category === 'standard' ? row.guest_visible === true : false,
    guestPhase: isGuestTemplatePhase(row.guest_phase)
      ? row.guest_phase
      : row.category === 'standard'
        ? (builtin?.defaultPhase ?? 'always')
        : 'always',
    updatedAt: row.updated_at,
    group: builtin?.group ?? null,
    recipient: builtin?.recipient ?? null,
    trigger: builtin?.trigger ?? null,
    automationToggleKey: builtin?.automationToggleKey ?? null,
    iconId: builtin?.iconId ?? null,
    defaultSubject: builtin?.defaultSubject ?? null,
    defaultSubjectPreview: null,
    subjectLocked: builtin?.subjectLocked ?? false,
    chapter: builtin?.chapter ?? null,
    defaultPhase: builtin?.defaultPhase ?? null,
    defaultGuestVisible: builtin?.defaultGuestVisible ?? false,
    condition: builtin?.condition ?? null,
    requiresEdit: builtin?.requiresEdit ?? false,
    appliesWhen: builtin?.appliesWhen ?? null,
    placeholderKeys: [...propertyTemplatePlaceholderKeys(row.template_key, row.category)],
    subject: builtin?.subjectLocked ? null : row.subject?.trim() || null,
    newDefaultAvailable: Boolean(
      builtin &&
      !isDefault &&
      currentDefaultHash &&
      // A customized row saved before `default_hash` existed was written against an older
      // default, so it is exactly the case the badge is for.
      (!row.default_hash || row.default_hash !== currentDefaultHash)
    ),
    automationEnabled: null,
    automationPlanBlocked: false,
  };
}

function builtinToDto(builtin: PropertyTemplateDefinition): PropertyTemplateDto {
  return {
    templateKey: builtin.key,
    name: builtin.label,
    category: builtin.category,
    content: builtin.defaultContent,
    defaultContent: builtin.defaultContent,
    isDefault: true,
    description: builtin.description,
    previewTemplateSlug: builtin.previewTemplateSlug ?? null,
    sectionImageUrl: null,
    folderId: null,
    guestVisible: builtin.category === 'standard' ? builtin.defaultGuestVisible : false,
    guestPhase: builtin.category === 'standard' ? (builtin.defaultPhase ?? 'always') : 'always',
    updatedAt: null,
    group: builtin.group,
    recipient: builtin.recipient,
    trigger: builtin.trigger,
    automationToggleKey: builtin.automationToggleKey,
    iconId: builtin.iconId,
    defaultSubject: builtin.defaultSubject,
    defaultSubjectPreview: null,
    subjectLocked: builtin.subjectLocked,
    chapter: builtin.chapter,
    defaultPhase: builtin.defaultPhase,
    defaultGuestVisible: builtin.defaultGuestVisible,
    condition: builtin.condition,
    requiresEdit: builtin.requiresEdit,
    appliesWhen: builtin.appliesWhen,
    placeholderKeys: [...propertyTemplatePlaceholderKeys(builtin.key, builtin.category)],
    subject: null,
    newDefaultAvailable: false,
    automationEnabled: null,
    automationPlanBlocked: false,
  };
}

export async function serializePropertyTemplatesForAdmin(propertyId: string): Promise<{
  templates: PropertyTemplateDto[];
  placeholdersReference: string[];
  folders: PropertyTemplateFolderDto[];
  /** Property-data tokens that are empty for this property, for the editor hint row. */
  propertyEmptyPlaceholders: string[];
}> {
  const [rows, folderRows, needsBuildingAdmin, propertyVars, automation] = await Promise.all([
    listPropertyTemplateRows(propertyId),
    listPropertyTemplateFolders(propertyId),
    propertyAppliesBuildingAdminTemplates(propertyId),
    buildPropertyPlaceholderVars({ propertyId }),
    resolvePropertyAutomationState(propertyId).catch(() => null),
  ]);
  const rowByKey = new Map(rows.map((r) => [r.template_key, r]));

  /* A subject placeholder should read like a real subject. Property values win over the
   * sample values, so the preview names this property, not a generic one. */
  const subjectVars = { ...PROPERTY_TEMPLATE_SAMPLE_VARS, ...propertyVars.vars };

  const templates: PropertyTemplateDto[] = BUILTIN_TEMPLATES.filter(
    (builtin) => builtin.appliesWhen !== 'gaf-or-pet-required' || needsBuildingAdmin
  ).map((builtin) => {
    const row = rowByKey.get(builtin.key);
    if (!row) return builtinToDto(builtin);
    return rowToDto(row, builtin);
  });

  for (const row of rows) {
    if (!isCustomTemplateKey(row.template_key)) continue;
    templates.push(rowToDto(row));
  }

  for (const template of templates) {
    if (!template.defaultSubject) continue;
    template.defaultSubjectPreview =
      applyPropertyTemplateSamplePlaceholders(template.defaultSubject, subjectVars)
        .replace(/\s+/g, ' ')
        .trim() || null;
  }

  if (automation) {
    for (const template of templates) {
      const key = template.automationToggleKey;
      if (!key) continue;
      template.automationEnabled = automation.toggles[key] ?? null;
      template.automationPlanBlocked = automation.planBlockedKeys.includes(key);
    }
  }

  const countByFolder = new Map<string, number>();
  for (const template of templates) {
    if (!template.folderId) continue;
    countByFolder.set(template.folderId, (countByFolder.get(template.folderId) ?? 0) + 1);
  }

  return {
    templates,
    placeholdersReference: [...PROPERTY_TEMPLATE_PLACEHOLDERS_REFERENCE],
    propertyEmptyPlaceholders: propertyVars.emptyPlaceholders,
    folders: folderRows.map((row) => ({
      id: row.id,
      name: row.name,
      position: row.position,
      templateCount: countByFolder.get(row.id) ?? 0,
    })),
  };
}

/**
 * Building admin templates only make sense when the property actually asks for a GAF or pet
 * document. A property with neither should not see a group it can never send from.
 */
async function propertyAppliesBuildingAdminTemplates(propertyId: string): Promise<boolean> {
  try {
    const requirements = await resolveDocumentRequirements(propertyId);
    if (requirements.length === 0) return false;
    return requirements.some(
      (req) =>
        req.id === 'gaf' ||
        req.id === 'pet' ||
        req.pdfTemplateId === 'gaf' ||
        req.pdfTemplateId === 'pet'
    );
  } catch (err) {
    console.warn('[propertyTemplates] document requirement lookup failed:', err);
    return true;
  }
}

export const MAX_TEMPLATE_FOLDERS = 20;
const MAX_TEMPLATE_FOLDER_NAME_LENGTH = 40;

export function validateTemplateFolderName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Folder name is required';
  if (trimmed.length > MAX_TEMPLATE_FOLDER_NAME_LENGTH) {
    return `Folder name must be at most ${MAX_TEMPLATE_FOLDER_NAME_LENGTH} characters`;
  }
  return null;
}

/** Postgres unique-violation on the per-property folder name index. */
function isDuplicateFolderName(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

export async function listPropertyTemplateFolders(
  propertyId: string
): Promise<PropertyTemplateFolderRow[]> {
  const { data, error } = await supabaseAdmin()
    .from('property_template_folders')
    .select('*')
    .eq('property_id', propertyId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[propertyTemplates] listPropertyTemplateFolders:', error);
    throw new Error('Failed to load template folders');
  }
  return (data ?? []) as PropertyTemplateFolderRow[];
}

export async function countPropertyTemplateFolders(propertyId: string): Promise<number> {
  const { count, error } = await supabaseAdmin()
    .from('property_template_folders')
    .select('*', { count: 'exact', head: true })
    .eq('property_id', propertyId);

  if (error) {
    console.error('[propertyTemplates] countPropertyTemplateFolders:', error);
    throw new Error('Failed to count template folders');
  }
  return count ?? 0;
}

export class DuplicateTemplateFolderNameError extends Error {
  constructor() {
    super('A folder with that name already exists');
  }
}

export async function createPropertyTemplateFolder(input: {
  propertyId: string;
  name: string;
}): Promise<PropertyTemplateFolderRow> {
  const existing = await listPropertyTemplateFolders(input.propertyId);
  const nextPosition = existing.reduce((max, row) => Math.max(max, row.position), -1) + 1;

  const { data, error } = await supabaseAdmin()
    .from('property_template_folders')
    .insert({
      property_id: input.propertyId,
      name: input.name.trim(),
      position: nextPosition,
    })
    .select('*')
    .single();

  if (isDuplicateFolderName(error)) throw new DuplicateTemplateFolderNameError();
  if (error || !data) {
    console.error('[propertyTemplates] createPropertyTemplateFolder:', error);
    throw new Error('Failed to create template folder');
  }
  return data as PropertyTemplateFolderRow;
}

export async function renamePropertyTemplateFolder(input: {
  propertyId: string;
  folderId: string;
  name: string;
}): Promise<PropertyTemplateFolderRow | null> {
  const { data, error } = await supabaseAdmin()
    .from('property_template_folders')
    .update({ name: input.name.trim(), updated_at: new Date().toISOString() })
    .eq('property_id', input.propertyId)
    .eq('id', input.folderId)
    .select('*')
    .maybeSingle();

  if (isDuplicateFolderName(error)) throw new DuplicateTemplateFolderNameError();
  if (error) {
    console.error('[propertyTemplates] renamePropertyTemplateFolder:', error);
    throw new Error('Failed to rename template folder');
  }
  return (data as PropertyTemplateFolderRow | null) ?? null;
}

/** Templates in the folder are kept; the FK drops them back to the ungrouped section. */
export async function deletePropertyTemplateFolder(
  propertyId: string,
  folderId: string
): Promise<void> {
  const { error } = await supabaseAdmin()
    .from('property_template_folders')
    .delete()
    .eq('property_id', propertyId)
    .eq('id', folderId);

  if (error) {
    console.error('[propertyTemplates] deletePropertyTemplateFolder:', error);
    throw new Error('Failed to delete template folder');
  }
}

export async function propertyTemplateFolderExists(
  propertyId: string,
  folderId: string
): Promise<boolean> {
  const { count, error } = await supabaseAdmin()
    .from('property_template_folders')
    .select('*', { count: 'exact', head: true })
    .eq('property_id', propertyId)
    .eq('id', folderId);

  if (error) {
    console.error('[propertyTemplates] propertyTemplateFolderExists:', error);
    throw new Error('Failed to load template folder');
  }
  return (count ?? 0) > 0;
}

/** Renames or re-files one host-owned template row without touching its content. */
export async function updateCustomTemplateRow(input: {
  propertyId: string;
  templateKey: string;
  name?: string;
  category?: PropertyTemplateCategory;
  folderId?: string | null;
  guestVisible?: boolean;
  guestPhase?: GuestTemplatePhase;
  subject?: string | null;
}): Promise<PropertyTemplateRow | null> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.subject !== undefined) patch.subject = input.subject?.trim() || null;
  if (input.category !== undefined) {
    patch.category = input.category;
    if (input.category !== 'custom') {
      patch.folder_id = null;
    } else if (input.folderId !== undefined) {
      patch.folder_id = input.folderId;
    }
  } else if (input.folderId !== undefined) {
    patch.folder_id = input.folderId;
  }
  if (input.guestVisible !== undefined) {
    patch.guest_visible = input.guestVisible;
  }
  if (input.guestPhase !== undefined) {
    patch.guest_phase = input.guestPhase;
  }

  const { data, error } = await supabaseAdmin()
    .from('property_template_contents')
    .update(patch)
    .eq('property_id', input.propertyId)
    .eq('template_key', input.templateKey)
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[propertyTemplates] updateCustomTemplateRow:', error);
    throw new Error('Failed to update template');
  }
  return (data as PropertyTemplateRow | null) ?? null;
}

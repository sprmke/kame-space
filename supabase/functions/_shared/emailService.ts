import { guestBookingEmailLinkPlaceholderExtras } from './guestBookingEmailLinks.ts';
import { resolveGuestParkingCtaAbsoluteUrl } from './ownerDefaultParking.ts';
import { buildGuestStayGuideUrl, propertyHasStayGuideAccess } from './guestStayGuide.ts';
import { buildApprovalInboundAddress } from './approvalInboundAddress.ts';
import { resolvePropertySlugById } from './propertyScope.ts';
import { createClient } from './supabaseJs.ts';
import type { GuestFormData, GuestSubmission } from './types.ts';
import {
  buildBookingLinkCtaHtml,
  buildBookingAcknowledgementFlowSectionHtml,
  buildBookingRequestReceivedFlowSectionHtml,
  buildDocumentRemindersSectionFromBooking,
  buildDownpaymentReceiptAiSectionFromBooking,
  buildEmailSignatureSectionHtml,
  buildGafUpdateNoticeHtml,
  buildGcashPaymentSectionHtml,
  buildNewBookingDetailTablesFromBooking,
  buildPaymentBreakdownSectionFromBooking,
  buildPetAttachmentsSectionHtml,
  buildPetDetailsSectionFromGuestForm,
  buildPetUpdateNoticeHtml,
  buildReadyForCheckinBookingSummaryFromBooking,
  buildReadyForCheckinContactSectionHtml,
  buildStayGuideCtaHtml,
  buildSdRefundChecklistSectionHtml,
  buildSdRefundDetailsSectionHtml,
  buildSdRefundFooterSectionHtml,
  buildUrgentSameDayCallout,
  computeReadyForCheckinTotalDue,
} from './propertyTemplateEmailSections.ts';
import { formatDateForEmail, formatTimeForDisplay } from './utils.ts';
import { resolveGuestFormSettings } from './guestFormSettings.ts';
import { guestJourneyReviewExpectation } from './guestJourneyCopy.ts';
import { resolvePropertyMedianFirstResponseHours } from './guestResponseTime.ts';
import { resolveDocumentRequirements } from './documentRequirements.ts';
import { propertyAutomationEnabled } from './propertyAutomationToggles.ts';
import { buildStayGuideCheckInDocuments } from './stayGuideCheckInDocuments.ts';
import { resolveAppSettings } from './appSettings.ts';
import { buildGuestFacingPlaceholderVars, loadGuestFacingContactInfo } from './guestContactInfo.ts';
import {
  buildBookingPlaceholderVars,
  buildGuestFormPlaceholderVars,
  renderPropertyTemplateSendEmail,
  resolvePropertyTemplateSubject,
} from './propertyTemplateEmail.ts';
import { loadBookingEmailDisplayContext } from './emailBookingContext.ts';
import {
  formatEmailDateRange,
  formatResendFromAddress,
  loadPropertyEmailBranding,
  resolveEmailUnitLabel,
  sanitizeAttachmentToken,
} from './propertyEmailBranding.ts';
import { buildEmailCtaHtml, renderBrandedEmailShell } from './brandedEmailShell.ts';
import { isEmailSuppressed } from './emailSuppression.ts';
import { PENDING_REVIEW_CHASE_LEAD_DAYS } from './pendingReviewPolicy.ts';
import { PLATFORM_BRAND_NAME } from './platformBrand.ts';
import { escapeHtml } from './renderEmailHtml.ts';
import { resolvePublicGuestAppOrigin } from './publicAppOrigin.ts';
import { buildSupportTicketThreadUrl } from './supportTicketStatus.ts';
import { sendResendEmail } from './sendResendEmail.ts';
import {
  fetchFirstPartyOrPublic,
  firstPartySupabaseOrigins,
  readResponseBytesBounded,
} from './safeOutboundUrl.ts';

/** Resolve property scope for operator settings (email routing, GCash, logos, etc.). */

import { captureSentryMessage } from './sentry.ts';
export function resolveEmailPropertyId(
  booking?: { property_id?: string | null } | null
): string | undefined {
  const id = booking?.property_id?.trim();
  return id || undefined;
}

// ─── Shared storage helpers ───────────────────────────────────────────────────

function supabaseAdminClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );
}

/**
 * Parse a Supabase Storage public URL into { bucket, path }.
 * Returns null for placeholder values or unparseable URLs.
 */
function parseStorageUrl(url: string): { bucket: string; path: string } | null {
  try {
    if (
      !url ||
      url === 'dev-mode-skipped' ||
      url === 'test-mode-skipped' ||
      !url.startsWith('http')
    ) {
      return null;
    }
    const urlObj = new URL(url);
    const parts = urlObj.pathname.split('/');
    // Support both /storage/v1/object/public/… and /storage/v1/object/sign/…
    const markerIdx = parts.findIndex((p) => p === 'public' || p === 'sign');
    if (markerIdx !== -1 && markerIdx < parts.length - 2) {
      const bucket = parts[markerIdx + 1];
      const path = parts.slice(markerIdx + 2).join('/');
      return { bucket, path };
    }
    return null;
  } catch {
    return null;
  }
}

type DownloadedFile = {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
};

/**
 * Download a file from Supabase Storage using the service role key.
 * Works for both public and private buckets.
 */
async function downloadStorageFile(
  url: string,
  fallbackFilename: string
): Promise<DownloadedFile | null> {
  const loc = parseStorageUrl(url);
  if (!loc) {
    console.warn('[emailService] Cannot parse storage URL:', url);
    return null;
  }

  try {
    const { data, error } = await supabaseAdminClient().storage.from(loc.bucket).download(loc.path);

    if (error || !data) {
      console.error('[emailService] Storage download failed:', error?.message);
      void captureSentryMessage('email attachment download failed', {
        logPrefix: 'emailService',
        level: 'warning',
        tags: { provider: 'supabase_storage', side_effect: 'email_attachment' },
        fingerprint: ['provider', 'supabase_storage', 'download'],
      });
      return null;
    }

    const bytes = new Uint8Array(await data.arrayBuffer());
    const filename = loc.path.split('/').pop() || fallbackFilename;
    const mimeType = data.type || 'application/octet-stream';
    return { bytes, filename, mimeType };
  } catch (err) {
    console.error('[emailService] Unexpected download error:', err);
    return null;
  }
}

/**
 * Convert file bytes to a base64 string for Resend attachments.
 */
function toBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const chunkSize = 32768;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode.apply(null, Array.from(bytes.slice(i, i + chunkSize))));
  }
  return btoa(chunks.join(''));
}

/** `content_id` prefix for Resend inline payment QR images (`cid:payment-qr-<methodId>`). */
const READY_FOR_CHECKIN_PAYMENT_QR_CONTENT_ID_PREFIX = 'payment-qr-';

type ReadyForCheckinQrAsset = {
  methodId: string;
  bytes: Uint8Array;
  contentType: string;
  filename: string;
  contentId: string;
};

async function fetchPaymentQrBytes(
  url: string
): Promise<{ bytes: Uint8Array; contentType: string; filename: string } | null> {
  try {
    // A payment QR URL is host-supplied settings data, not a trusted constant: route it through
    // the SSRF guard (literal private hosts, local names, per-hop redirect revalidation) and cap
    // the body so an untrusted host cannot exhaust the isolate or smuggle HTML into an email.
    const res = await fetchFirstPartyOrPublic(
      url,
      firstPartySupabaseOrigins(),
      { signal: AbortSignal.timeout(10_000) },
      { maxHops: 3, timeoutMs: 10_000 }
    );
    if (!res.ok) {
      console.warn('[emailService] Payment QR fetch failed:', res.status);
      return null;
    }
    const rawType = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
    if (rawType === 'text/html' || rawType === 'application/xhtml+xml') {
      console.warn('[emailService] Payment QR is not an image; skipping inline attachment');
      return null;
    }
    const contentType = rawType || 'image/jpeg';
    const bytes = await readResponseBytesBounded(res, 5 * 1024 * 1024);
    if (bytes.length === 0) return null;
    const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    return { bytes, contentType, filename: `payment-qr.${ext}` };
  } catch (err) {
    console.warn('[emailService] Payment QR fetch error:', err instanceof Error ? err.message : err);
    return null;
  }
}

async function resolveReadyForCheckinPaymentQrs(
  settings: Awaited<ReturnType<typeof resolveAppSettings>>
): Promise<{ assets: ReadyForCheckinQrAsset[]; qrSrcByMethodId: Record<string, string> }> {
  const methods =
    settings.paymentMethods?.length > 0
      ? settings.paymentMethods
      : settings.gcashQrImageUrl
        ? [
            {
              id: 'legacy',
              provider: settings.paymentProvider,
              accountName: settings.gcashName,
              accountNumber: settings.gcashNumber,
              qrImageUrl: settings.gcashQrImageUrl,
              isPrimary: true,
            },
          ]
        : [];

  const assets: ReadyForCheckinQrAsset[] = [];
  const qrSrcByMethodId: Record<string, string> = {};

  for (const method of methods) {
    const url = (method.qrImageUrl ?? '').trim();
    if (!url || url.includes('kame-home-gcash-qr-payment')) continue;
    const fetched = await fetchPaymentQrBytes(url);
    if (!fetched) {
      qrSrcByMethodId[method.id] = url;
      continue;
    }
    const contentId = `${READY_FOR_CHECKIN_PAYMENT_QR_CONTENT_ID_PREFIX}${method.id}`;
    assets.push({
      methodId: method.id,
      bytes: fetched.bytes,
      contentType: fetched.contentType,
      filename: fetched.filename,
      contentId,
    });
    qrSrcByMethodId[method.id] = `cid:${contentId}`;
  }

  return { assets, qrSrcByMethodId };
}

type ResendAttachment = {
  filename: string;
  content: string;
  encoding: string;
  content_id?: string;
  content_type?: string;
};

/**
 * Checks if a booking is urgent (same-day check-in)
 * @param checkInDate - Check-in date in MM-DD-YYYY or YYYY-MM-DD format
 * @returns true if check-in is today (in Philippine timezone UTC+8)
 */
function isUrgentBooking(checkInDate: string): boolean {
  try {
    console.log('🔍 Checking if booking is urgent...');

    // Parse the check-in date (supports both MM-DD-YYYY and YYYY-MM-DD formats)
    let checkInDateStr = checkInDate;

    // If date is in MM-DD-YYYY format, convert to YYYY-MM-DD
    if (checkInDate.match(/^\d{2}-\d{2}-\d{4}$/)) {
      const [month, day, year] = checkInDate.split('-');
      checkInDateStr = `${year}-${month}-${day}`;
      console.log('  Converted to YYYY-MM-DD:', checkInDateStr);
    }

    // Get today's date in Philippine timezone (UTC+8)
    const philippineTime = new Date(
      new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' })
    );
    const todayStr =
      philippineTime.getFullYear() +
      '-' +
      String(philippineTime.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(philippineTime.getDate()).padStart(2, '0');

    console.log("  Today's date (Philippine time):", todayStr);
    console.log('  Check-in date (normalized):', checkInDateStr);
    console.log('  Is urgent:', checkInDateStr === todayStr);

    return checkInDateStr === todayStr;
  } catch (error) {
    console.error('❌ Error checking if booking is urgent:', error);
    return false;
  }
}

/**
 * Same-day check-in (Asia/Manila) — **subject line** prefix for ops-facing
 * mail (GAF, Pet, Parking broadcast, **New Booking Request** notify to
 * `EMAIL_REPLY_TO`). Guest-facing templates (acknowledgement, check-in details,
 * SD refund form request subject, etc.) do not use this prefix on the subject.
 */
function urgentEmailSubjectPrefix(isUrgent: boolean): string {
  return isUrgent ? '🚨 URGENT - ' : '';
}

function sanitizeAttachmentLabel(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || 'guest';
}

type GuestValidIdBookingFields = Pick<
  GuestSubmission,
  | 'check_in_date'
  | 'primary_guest_name'
  | 'guest2_name'
  | 'guest3_name'
  | 'guest4_name'
  | 'guest5_name'
  | 'valid_id_url'
  | 'guest2_valid_id_url'
  | 'guest3_valid_id_url'
  | 'guest4_valid_id_url'
  | 'guest5_valid_id_url'
  | 'property_id'
>;

/**
 * Download each stored guest valid ID and build Resend attachments for the
 * Azure GAF request email (primary + guests 2–5 when URLs exist).
 */
async function buildGuestValidIdAttachments(
  booking: GuestValidIdBookingFields,
  fileTokenPrefix: string
): Promise<ResendAttachment[]> {
  const checkIn = booking.check_in_date || 'unknown';
  const slots = [
    {
      label: 'PRIMARY',
      url: booking.valid_id_url,
      name: booking.primary_guest_name || 'primary',
    },
    {
      label: 'GUEST2',
      url: booking.guest2_valid_id_url,
      name: booking.guest2_name || 'guest2',
    },
    {
      label: 'GUEST3',
      url: booking.guest3_valid_id_url,
      name: booking.guest3_name || 'guest3',
    },
    {
      label: 'GUEST4',
      url: booking.guest4_valid_id_url,
      name: booking.guest4_name || 'guest4',
    },
    {
      label: 'GUEST5',
      url: booking.guest5_valid_id_url,
      name: booking.guest5_name || 'guest5',
    },
  ];

  const attachments: ResendAttachment[] = [];

  for (const slot of slots) {
    const url = slot.url?.trim();
    if (!url) continue;

    const file = await downloadStorageFile(
      url,
      `${fileTokenPrefix}_VALID_ID_${slot.label}-${checkIn}.jpg`
    );
    if (!file) {
      console.warn(`[emailService] Skipping valid ID attachment (${slot.label}): download failed`);
      continue;
    }

    const ext = file.filename.includes('.') ? file.filename.split('.').pop()! : 'jpg';
    const namePart = sanitizeAttachmentLabel(slot.name);
    attachments.push({
      filename: `${fileTokenPrefix}_VALID_ID_${namePart}-${checkIn}.${ext}`,
      content: toBase64(file.bytes),
      encoding: 'base64',
      content_type: file.mimeType,
    });
    console.log(
      `[emailService] Valid ID attached for ${slot.label}:`,
      attachments[attachments.length - 1]!.filename
    );
  }

  return attachments;
}

export async function sendEmail(
  formData: GuestFormData,
  pdfBuffer: Uint8Array | null,
  isUpdate = false,
  booking?: GuestValidIdBookingFields | null
) {
  console.log(`Sending ${isUpdate ? 'update' : 'confirmation'} email...`);

  const propertyId = resolveEmailPropertyId(booking);
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const settings = await resolveAppSettings(propertyId);
  const EMAIL_TO = settings.emailTo;
  const EMAIL_REPLY_TO = settings.emailReplyTo;

  if (!RESEND_API_KEY) {
    console.error(' Missing RESEND_API_KEY environment variable');
    throw new Error('Missing RESEND_API_KEY environment variable');
  }

  if (!EMAIL_TO) {
    console.error(' Missing emailTo in property app_settings');
    throw new Error('Missing emailTo in property app_settings');
  }

  if (!EMAIL_REPLY_TO) {
    console.error(' Missing emailReplyTo in property app_settings');
    throw new Error('Missing emailReplyTo in property app_settings');
  }

  const isUrgent = isUrgentBooking(formData.checkInDate);
  const urgentPrefix = urgentEmailSubjectPrefix(isUrgent);

  if (isUrgent) {
    console.log('🚨 URGENT BOOKING DETECTED - Same-day check-in!');
  }

  const displayCheckInDate = formatDateForEmail(formData.checkInDate);
  const displayCheckOutDate = formatDateForEmail(formData.checkOutDate);

  const branding = await loadPropertyEmailBranding(propertyId);
  const unitLabel = resolveEmailUnitLabel(formData.towerAndUnitNumber, branding);
  const fileToken = sanitizeAttachmentToken(unitLabel);

  const vars = buildGuestFormPlaceholderVars(
    formData,
    settings,
    {
      urgent_notice: buildUrgentSameDayCallout(isUrgent),
      update_notice: isUpdate ? buildGafUpdateNoticeHtml(unitLabel) : '',
      email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
    },
    branding
  );

  const emailContent = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-gaf-request',
    emailTitle: isUpdate ? 'Guest Advise Form Request (Updated)' : 'Guest Advise Form Request',
    placeholderVars: vars,
    branding,
  });

  const base64PDF = pdfBuffer ? toBase64(pdfBuffer) : null;

  const attachments: ResendAttachment[] = [];
  if (base64PDF) {
    attachments.push({
      filename: `${fileToken}_GAF-${formData.checkInDate}.pdf`,
      content: base64PDF,
      encoding: 'base64',
      content_type: 'application/pdf',
    });
  }

  if (booking) {
    const validIdAttachments = await buildGuestValidIdAttachments(booking, fileToken);
    attachments.push(...validIdAttachments);
  }

  console.log(`Sending GAF email with ${attachments.length} attachment(s)...`);
  attachments.forEach((att, index) => {
    console.log(`  Attachment ${index + 1}: ${att.filename}`);
  });

  const updatePrefix = isUpdate ? 'UPDATED - ' : '';

  const propertySlug = propertyId ? await resolvePropertySlugById(propertyId) : null;
  const inboundReplyTo =
    (propertySlug ? buildApprovalInboundAddress(propertySlug) : null) ?? EMAIL_REPLY_TO;
  // Ops keeps a human copy; Azure Reply-To routes into approval-email-webhook.
  // Never CC the guest — per booking-workflow.mdc §3.
  const cc = inboundReplyTo !== EMAIL_REPLY_TO && EMAIL_REPLY_TO ? [EMAIL_REPLY_TO] : undefined;

  const sent = await sendResendEmail({
    from: formatResendFromAddress(`${unitLabel} - GAF Request`, branding.fromEmail),
    to: [EMAIL_TO],
    reply_to: inboundReplyTo,
    ...(cc ? { cc } : {}),
    subject: `${urgentPrefix}${updatePrefix}${unitLabel} - GAF Request ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    html: emailContent,
    ...(attachments.length > 0 ? { attachments } : {}),
    errorLabel: 'email',
  });

  console.log('Email sent successfully');
  return sent;
}

export async function sendPetEmail(
  formData: GuestFormData,
  pdfBuffer: Uint8Array | null,
  petImageUrl?: string,
  petVaccinationUrl?: string,
  isUpdate = false,
  propertyId?: string | null
) {
  console.log(`Sending pet ${isUpdate ? 'update' : 'request'} email...`);
  console.log('Pet Image URL:', petImageUrl);
  console.log('Pet Vaccination URL:', petVaccinationUrl);

  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const settings = await resolveAppSettings(propertyId);
  const EMAIL_TO = settings.emailTo;
  const EMAIL_REPLY_TO = settings.emailReplyTo;

  if (!RESEND_API_KEY) {
    console.error('Missing RESEND_API_KEY environment variable');
    throw new Error('Missing RESEND_API_KEY environment variable');
  }

  if (!EMAIL_TO) {
    console.error('Missing emailTo in property app_settings');
    throw new Error('Missing emailTo in property app_settings');
  }

  if (!EMAIL_REPLY_TO) {
    console.error('Missing emailReplyTo in property app_settings');
    throw new Error('Missing emailReplyTo in property app_settings');
  }

  const displayCheckInDate = formatDateForEmail(formData.checkInDate);
  const displayCheckOutDate = formatDateForEmail(formData.checkOutDate);

  const branding = await loadPropertyEmailBranding(propertyId);
  const unitLabel = resolveEmailUnitLabel(formData.towerAndUnitNumber, branding);
  const fileToken = sanitizeAttachmentToken(unitLabel);

  const isUrgent = isUrgentBooking(formData.checkInDate);
  const urgentPrefix = urgentEmailSubjectPrefix(isUrgent);

  if (isUrgent) {
    console.log('🚨 URGENT PET BOOKING DETECTED - Same-day check-in!');
  }

  const vars = buildGuestFormPlaceholderVars(
    formData,
    settings,
    {
      urgent_notice: buildUrgentSameDayCallout(isUrgent),
      update_notice: isUpdate ? buildPetUpdateNoticeHtml(unitLabel) : '',
      pet_details_section: buildPetDetailsSectionFromGuestForm(formData, settings.brandColor),
      pet_attachments_section: buildPetAttachmentsSectionHtml(settings.brandColor),
      email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
    },
    branding
  );

  const emailContent = await renderPropertyTemplateSendEmail({
    propertyId: propertyId ?? undefined,
    templateKey: 'email-pet-request',
    emailTitle: isUpdate ? 'Pet Registration Request (Updated)' : 'Pet Registration Request',
    placeholderVars: vars,
    branding,
  });

  // Prepare attachments array
  const attachments: any[] = [];

  // Add Pet PDF if available
  if (pdfBuffer) {
    attachments.push({
      filename: `${fileToken}_PET_FORM-${formData.checkInDate}.pdf`,
      content: toBase64(pdfBuffer),
      encoding: 'base64',
    });
  }

  // Download and attach pet image if URL is provided
  if (petImageUrl) {
    const file = await downloadStorageFile(petImageUrl, `pet-image-${formData.checkInDate}.jpg`);
    if (file) {
      attachments.push({
        filename: file.filename,
        content: toBase64(file.bytes),
        encoding: 'base64',
      });
      console.log('Pet image attached successfully:', file.filename);
    }
  }

  // Download and attach pet vaccination if URL is provided
  if (petVaccinationUrl) {
    const file = await downloadStorageFile(
      petVaccinationUrl,
      `pet-vaccination-${formData.checkInDate}.jpg`
    );
    if (file) {
      attachments.push({
        filename: file.filename,
        content: toBase64(file.bytes),
        encoding: 'base64',
      });
      console.log('Pet vaccination record attached successfully:', file.filename);
    }
  }

  console.log(`Sending pet email with ${attachments.length} attachment(s)...`);
  attachments.forEach((att, index) => {
    console.log(`  Attachment ${index + 1}: ${att.filename} (${att.content.length} chars base64)`);
  });

  const updatePrefix = isUpdate ? 'UPDATED - ' : '';

  const petPropertyId = propertyId ?? null;
  const propertySlug = petPropertyId ? await resolvePropertySlugById(petPropertyId) : null;
  const inboundReplyTo =
    (propertySlug ? buildApprovalInboundAddress(propertySlug) : null) ?? EMAIL_REPLY_TO;
  const cc = inboundReplyTo !== EMAIL_REPLY_TO && EMAIL_REPLY_TO ? [EMAIL_REPLY_TO] : undefined;

  const sent = await sendResendEmail({
    from: formatResendFromAddress(`${unitLabel} - Pet Request`, branding.fromEmail),
    to: [EMAIL_TO],
    reply_to: inboundReplyTo,
    ...(cc ? { cc } : {}),
    subject: `${urgentPrefix}${updatePrefix}${unitLabel} - Pet Request ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    html: emailContent,
    attachments: attachments,
    errorLabel: 'email',
  });

  console.log('Pet email sent successfully');
  return sent;
}

// ─── New Phase 3 emails ──────────────────────────────────────────────────────

async function getResendCredentials(propertyId?: string | null) {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const settings = await resolveAppSettings(propertyId);
  const EMAIL_TO = settings.emailTo;
  const EMAIL_REPLY_TO = settings.emailReplyTo;

  if (!RESEND_API_KEY) throw new Error('Missing RESEND_API_KEY');
  if (!EMAIL_TO) throw new Error('Missing emailTo in property app_settings');
  if (!EMAIL_REPLY_TO) {
    throw new Error('Missing emailReplyTo in property app_settings');
  }

  return { RESEND_API_KEY, EMAIL_TO, EMAIL_REPLY_TO, settings };
}

async function resolveSubjectForBooking(input: {
  propertyId: string | null | undefined;
  templateKey: string;
  booking: GuestSubmission;
  settings: Awaited<ReturnType<typeof resolveAppSettings>>;
  branding: Awaited<ReturnType<typeof loadPropertyEmailBranding>>;
  fallback: string;
}): Promise<string> {
  return resolvePropertyTemplateSubject({
    propertyId: input.propertyId,
    templateKey: input.templateKey,
    vars: buildBookingPlaceholderVars(input.booking, input.settings, {}, input.branding),
    fallback: input.fallback,
  });
}

function pesoFormat(amount: number | null | undefined): string {
  if (amount == null) return '-';
  return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function loadGuestBookingEmailLinkExtras(
  booking: GuestSubmission,
  settings: Awaited<ReturnType<typeof resolveAppSettings>>
): Promise<Record<string, string>> {
  const bookingId = String(booking.id ?? '').trim();
  if (!bookingId) return {};

  const propertyId = resolveEmailPropertyId(booking);
  const propertySlug = propertyId ? ((await resolvePropertySlugById(propertyId)) ?? '') : '';

  return await guestBookingEmailLinkPlaceholderExtras({
    origin: settings.publicGuestAppOrigin,
    propertySlug,
    bookingId,
  });
}

async function getResendNewBookingNotifyCredentials(propertyId?: string | null) {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const settings = await resolveAppSettings(propertyId);
  const EMAIL_REPLY_TO = settings.emailReplyTo;
  if (!RESEND_API_KEY) throw new Error('Missing RESEND_API_KEY');
  if (!EMAIL_REPLY_TO) {
    throw new Error('Missing emailReplyTo in property app_settings');
  }
  return { RESEND_API_KEY, EMAIL_REPLY_TO, settings };
}

/**
 * **Owner / ops notify** — sent only to `EMAIL_REPLY_TO` when a guest saves the public form (`submit-form`).
 * Not a workflow transition email; failures are logged as non-fatal in `submit-form`.
 */
export async function sendNewBookingRequestNotify(booking: GuestSubmission) {
  const bookingId = booking.id as string | undefined;
  if (!bookingId) throw new Error('sendNewBookingRequestNotify: booking.id is required');

  console.log('Sending new booking request notify email to EMAIL_REPLY_TO...');

  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendNewBookingNotifyCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);

  const isUrgent = isUrgentBooking(booking.check_in_date);
  const urgentPrefix = urgentEmailSubjectPrefix(isUrgent);
  if (isUrgent) {
    console.log('🚨 URGENT same-day check-in - new booking request notify');
  }

  const appOrigin = settings.publicGuestAppOrigin.replace(/\/+$/, '');
  const bookingLink = `${appOrigin}/bookings/${encodeURIComponent(bookingId)}`;

  const vars = buildBookingPlaceholderVars(
    booking,
    settings,
    {
      urgent_notice: buildUrgentSameDayCallout(isUrgent),
      new_booking_detail_tables: buildNewBookingDetailTablesFromBooking(
        booking,
        settings.brandColor
      ),
      downpayment_receipt_ai_section: buildDownpaymentReceiptAiSectionFromBooking(
        booking,
        settings.brandColor
      ),
      booking_link_cta: buildBookingLinkCtaHtml(bookingLink, settings.brandColor),
    },
    branding
  );

  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-new-booking-request',
    emailTitle: `${urgentPrefix}New Booking Request`.trim(),
    placeholderVars: vars,
    branding,
  });

  const sent = await sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [EMAIL_REPLY_TO],
    reply_to: booking.guest_email,
    subject: `${urgentPrefix}${await resolveSubjectForBooking({
      propertyId,
      templateKey: 'email-new-booking-request',
      booking,
      settings,
      branding,
      fallback: `${unitLabel} - New Booking Request ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    })}`,
    html,
    errorLabel: 'email',
  });

  const body = sent;
  console.log(
    '[new-booking-notify] Resend accepted message; id:',
    body?.id ?? '(no id in response)',
    '| to: EMAIL_REPLY_TO from property app_settings (check spam / Resend dashboard if inbox empty)'
  );
  return body;
}

/**
 * Booking request received — sent to the **guest** right after they submit, while the
 * booking is still `PENDING_REVIEW`.
 *
 * Not a workflow transition (no status change), so it does not go through
 * `workflowOrchestrator`. It reuses `emailService` and the per-property template
 * `email-booking-request-received`; the host can turn it off in Notifications.
 */
export async function sendBookingRequestReceived(booking: GuestSubmission) {
  console.log('Sending booking request received email to guest...');

  if (await isEmailSuppressed(booking.guest_email)) {
    console.warn('[emailService] Skipping booking request received - guest email is suppressed');
    return { skipped: true, reason: 'suppressed' };
  }

  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);

  const guestName = String(booking.guest_facebook_name ?? '').trim() || 'Guest';
  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);

  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-booking-request-received',
    emailTitle: `Request received, ${guestName}`,
    placeholderVars: buildBookingPlaceholderVars(
      booking,
      settings,
      {
        ...guestLinkExtras,
        ...buildGuestFacingPlaceholderVars(guestContact),
        booking_request_received_flow_section: buildBookingRequestReceivedFlowSectionHtml({
          brandColor: settings.brandColor,
          reviewExpectation: guestJourneyReviewExpectation(
            await resolvePropertyMedianFirstResponseHours(propertyId)
          ),
          contact: guestContact,
          tripUrl: guestLinkExtras.trip_url,
        }),
        email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
      },
      branding
    ),
    branding,
  });

  const sent = await sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: EMAIL_REPLY_TO,
    subject: await resolveSubjectForBooking({
      propertyId,
      templateKey: 'email-booking-request-received',
      booking,
      settings,
      branding,
      fallback: `${unitLabel} - Booking Request Received ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    }),
    html,
    errorLabel: 'email',
  });

  console.log('Booking request received email sent successfully');
  return sent;
}

/**
 * Guest-facing labels for the documents this booking still needs.
 *
 * Reuses the requirement resolver so the email says the same thing the trip page checklist
 * does, and an empty list means the property needs no paperwork.
 */
async function loadRequiredDocumentLabels(
  propertyId: string | null | undefined,
  booking: GuestSubmission
): Promise<string[]> {
  const id = String(propertyId ?? '').trim();
  if (!id) return [];
  try {
    const requirements = await resolveDocumentRequirements(id);
    return buildStayGuideCheckInDocuments(booking, requirements).map((doc) => doc.label);
  } catch (err) {
    console.error('[emailService] required document labels failed (non-fatal):', err);
    return [];
  }
}

/**
 * Booking acknowledgement — sent to the **guest** when moving PENDING_REVIEW → PENDING_GAF.
 * Confirms we received the form and are processing their GAF.
 */
export async function sendBookingAcknowledgement(booking: GuestSubmission) {
  console.log('Sending booking acknowledgement email to guest...');

  if (await isEmailSuppressed(booking.guest_email)) {
    console.warn('[emailService] Skipping booking acknowledgement - guest email is suppressed');
    return { skipped: true, reason: 'suppressed' };
  }

  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);

  const guestName = String(booking.guest_facebook_name ?? '').trim() || 'Guest';

  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);

  const parkingUrl = booking.need_parking
    ? await resolveGuestParkingCtaAbsoluteUrl({
        propertyBookingId: String(booking.id ?? ''),
        publicGuestAppOrigin: settings.publicGuestAppOrigin,
      })
    : null;

  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-booking-acknowledgement',
    emailTitle: `Thank you, ${guestName}!`,
    placeholderVars: buildBookingPlaceholderVars(
      booking,
      settings,
      {
        ...guestLinkExtras,
        ...buildGuestFacingPlaceholderVars(guestContact),
        booking_acknowledgement_flow_section: buildBookingAcknowledgementFlowSectionHtml({
          unitLabel,
          checkIn: displayCheckInDate,
          checkOut: displayCheckOutDate,
          brandColor: settings.brandColor,
          contact: guestContact,
          parkingUrl,
          tripUrl: guestLinkExtras.trip_url,
          // Only the documents this booking actually needs (plan 6.2). A property without
          // the GAF requirement no longer gets GAF wording.
          requiredDocuments: await loadRequiredDocumentLabels(propertyId, booking),
        }),
        email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
      },
      branding
    ),
    branding,
  });

  const sent = await sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: EMAIL_REPLY_TO,
    subject: await resolveSubjectForBooking({
      propertyId,
      templateKey: 'email-booking-acknowledgement',
      booking,
      settings,
      branding,
      fallback: `${unitLabel} - Booking Acknowledgement ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    }),
    html,
    errorLabel: 'email',
  });

  console.log('Booking acknowledgement email sent successfully');
  return sent;
}

/**
 * Ready for check-in — sent to the **guest** when transitioning to READY_FOR_CHECKIN.
 * Includes payment breakdown, important reminders, and any relevant approved documents as attachments:
 *   • Approved GAF PDF (always, if available)
 *   • Approved Pet PDF (if has_pets and available)
 *   • Parking endorsement (if need_parking and available)
 */
export async function sendReadyForCheckin(booking: GuestSubmission) {
  console.log('Sending ready-for-check-in email to guest...');

  if (await isEmailSuppressed(booking.guest_email)) {
    console.warn('[emailService] Skipping ready-for-check-in - guest email is suppressed');
    return { skipped: true, reason: 'suppressed' };
  }

  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);

  const totalDueAtCheckin = computeReadyForCheckinTotalDue(booking);
  const showPaymentSections = totalDueAtCheckin > 0;

  let qrSrcByMethodId: Record<string, string> = {};
  let qrAssets: ReadyForCheckinQrAsset[] = [];

  if (showPaymentSections) {
    const resolved = await resolveReadyForCheckinPaymentQrs(settings);
    qrAssets = resolved.assets;
    qrSrcByMethodId = resolved.qrSrcByMethodId;
  }

  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);

  const stayGuideToken = String(
    (booking as { stay_guide_token?: string | null }).stay_guide_token ?? ''
  ).trim();
  let stayGuideUrl = '';
  // No CTA below Pro: the guide page would refuse the guest (`propertyShowcase`).
  if (stayGuideToken && propertyId && (await propertyHasStayGuideAccess(propertyId))) {
    stayGuideUrl = (await buildGuestStayGuideUrl(booking, stayGuideToken)) ?? '';
  }

  const dynamicSections: Record<string, string> = {
    ready_for_checkin_booking_summary_section: buildReadyForCheckinBookingSummaryFromBooking(
      booking,
      branding,
      settings.brandColor
    ),
    document_reminders_section: buildDocumentRemindersSectionFromBooking(
      booking,
      settings.brandColor
    ),
    payment_breakdown_section: showPaymentSections
      ? buildPaymentBreakdownSectionFromBooking(
          booking,
          pesoFormat,
          totalDueAtCheckin,
          settings.brandColor
        )
      : '',
    gcash_payment_section: showPaymentSections
      ? buildGcashPaymentSectionHtml(settings, qrSrcByMethodId)
      : '',
    ready_for_checkin_contact_section: buildReadyForCheckinContactSectionHtml(
      guestContact,
      settings.brandColor
    ),
    stay_guide_cta_section: buildStayGuideCtaHtml(stayGuideUrl, settings.brandColor),
    email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
  };

  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-ready-for-checkin',
    emailTitle: "You're all set & ready for check-in!",
    placeholderVars: buildBookingPlaceholderVars(
      booking,
      settings,
      {
        ...guestLinkExtras,
        ...buildGuestFacingPlaceholderVars(guestContact),
        ...dynamicSections,
      },
      branding
    ),
    branding,
  });

  // ── Build attachments ─────────────────────────────────────────────────────────
  const attachments: ResendAttachment[] = [];

  if (showPaymentSections && qrAssets.length > 0) {
    for (const asset of qrAssets) {
      attachments.push({
        filename: asset.filename,
        content: toBase64(asset.bytes),
        encoding: 'base64',
        content_type: asset.contentType,
        content_id: asset.contentId,
      });
    }
    console.log(`[readyForCheckin] Inline payment QR x${qrAssets.length} (CID attachment)`);
  }

  // Approved GAF PDF — always attach if available
  if (booking.approved_gaf_pdf_url) {
    console.log('[readyForCheckin] Downloading approved GAF PDF...');
    const file = await downloadStorageFile(
      booking.approved_gaf_pdf_url,
      `approved-gaf-${booking.check_in_date}.pdf`
    );
    if (file) {
      attachments.push({
        filename: file.filename,
        content: toBase64(file.bytes),
        encoding: 'base64',
      });
      console.log('[readyForCheckin] Attached approved GAF PDF:', file.filename);
    }
  }

  // Approved Pet PDF — attach if booking has pets
  if (booking.has_pets && booking.approved_pet_pdf_url) {
    console.log('[readyForCheckin] Downloading approved pet PDF...');
    const file = await downloadStorageFile(
      booking.approved_pet_pdf_url,
      `approved-pet-form-${booking.check_in_date}.pdf`
    );
    if (file) {
      attachments.push({
        filename: file.filename,
        content: toBase64(file.bytes),
        encoding: 'base64',
      });
      console.log('[readyForCheckin] Attached approved pet PDF:', file.filename);
    }
  }

  // Parking endorsement — attach if booking has parking
  if (booking.need_parking && booking.parking_endorsement_url) {
    console.log('[readyForCheckin] Downloading parking endorsement...');
    const file = await downloadStorageFile(
      booking.parking_endorsement_url,
      `parking-endorsement-${booking.check_in_date}.pdf`
    );
    if (file) {
      attachments.push({
        filename: file.filename,
        content: toBase64(file.bytes),
        encoding: 'base64',
      });
      console.log('[readyForCheckin] Attached parking endorsement:', file.filename);
    }
  }

  console.log(`[readyForCheckin] Sending email with ${attachments.length} attachment(s)...`);

  const sent = await sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: EMAIL_REPLY_TO,
    subject: await resolveSubjectForBooking({
      propertyId,
      templateKey: 'email-ready-for-checkin',
      booking,
      settings,
      branding,
      fallback: `${unitLabel} - Check-in Details ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    }),
    html,
    ...(attachments.length > 0 ? { attachments } : {}),
    errorLabel: 'email',
  });

  console.log('Ready-for-check-in email sent successfully');
  return sent;
}

/**
 * Check-out & SD Refund Details — email guest a link to `/sd-form` (security deposit refund stepper).
 * Sent from `sd-refund-cron` when the pre-checkout **lead** window opens (independent of balance settlement),
 * on `READY_FOR_CHECKIN` → `READY_FOR_CHECKOUT` transitions when enabled, and via admin re-send.
 */
export async function sendSdRefundFormRequest(booking: GuestSubmission) {
  console.log('Sending SD refund form request email to guest...');

  if (await isEmailSuppressed(booking.guest_email)) {
    console.warn('[emailService] Skipping SD refund form request - guest email is suppressed');
    return { skipped: true, reason: 'suppressed' };
  }

  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);
  const securityDepositFormatted = pesoFormat(booking.security_deposit as number | null);

  const bookingId = booking.id as string;
  if (!bookingId) throw new Error('sendSdRefundFormRequest: booking.id is required');

  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);
  const sdFormUrl = guestLinkExtras.sd_form_url ?? '';

  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const formSettings = propertyId ? await resolveGuestFormSettings(propertyId) : null;
  const checkOutTime = formatTimeForDisplay(
    booking.check_out_time,
    formatTimeForDisplay(formSettings?.checkOutTime)
  );

  const sdRefundSections = {
    sd_refund_checklist_section: buildSdRefundChecklistSectionHtml({
      unitLabel,
      checkOutTime,
      brandColor: settings.brandColor,
    }),
    sd_refund_details_section: buildSdRefundDetailsSectionHtml({
      securityDepositFormatted,
      sdFormUrl,
      brandColor: settings.brandColor,
    }),
    /** Backward compat for saved templates still using the combined placeholder. */
    sd_refund_footer_section: buildSdRefundFooterSectionHtml({
      unitLabel,
      checkOutTime,
      securityDepositFormatted,
      sdFormUrl,
      brandColor: settings.brandColor,
    }),
  };

  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-sd-refund-form-request',
    emailTitle: 'Check-out & SD Refund Details',
    placeholderVars: buildBookingPlaceholderVars(
      booking,
      settings,
      {
        ...guestLinkExtras,
        ...buildGuestFacingPlaceholderVars(guestContact),
        ...sdRefundSections,
      },
      branding
    ),
    branding,
  });

  const sent = await sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: EMAIL_REPLY_TO,
    subject: await resolveSubjectForBooking({
      propertyId,
      templateKey: 'email-sd-refund-form-request',
      booking,
      settings,
      branding,
      fallback: `${unitLabel} - Check-out & SD Refund Details ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
    }),
    html,
    errorLabel: 'email',
  });

  console.log('SD refund form request email sent successfully');
  return sent;
}

/**
 * Manual send of a saved custom template to a booking's guest.
 * Unlike the fixed workflow email kinds, this is not tied to a booking status
 * or an automation toggle — an operator picks the booking and sends on demand.
 */
export async function sendPropertyCustomTemplateEmail(
  booking: GuestSubmission,
  templateKey: string,
  templateName: string,
  content: string
) {
  console.log(`Sending custom template "${templateKey}" to guest...`);

  if (await isEmailSuppressed(booking.guest_email)) {
    console.warn('[emailService] Skipping custom template send - guest email is suppressed');
    return { skipped: true, reason: 'suppressed' };
  }

  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);

  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);

  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    settings,
    {
      ...guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(guestContact),
      email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
    },
    branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey,
    emailTitle: templateName,
    placeholderVars,
    branding,
    contentOverride: content,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId,
    templateKey,
    vars: placeholderVars,
    fallback: `${unitLabel} - ${templateName} ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
  });

  const sent = await sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });

  console.log('Custom template email sent successfully');
  return sent;
}

// ─── Help & Support — ticket notify (Module 3) ───────────────────────────────
// Platform-level: tickets aren't tied to a single property, so this skips
// resolveAppSettings/renderPropertyTemplateSendEmail (both property-scoped) and
// builds a plain inline HTML body instead, mirroring orgVerificationEmail.ts.

const SUPPORT_TICKET_CATEGORY_LABELS: Record<string, string> = {
  bug_report: 'Bug report',
  feature_suggestion: 'Feature suggestion',
  general_inquiry: 'General inquiry',
  business_inquiry: 'Business inquiry',
};

/** New ticket → notifies the support team inbox (SUPPORT_TEAM_EMAIL). */
export async function sendSupportTicketNotify(ticket: {
  organizationName: string;
  propertyName: string | null;
  parkingName: string | null;
  category: string;
  subject: string;
  submittedByName: string;
  submittedByEmail: string;
  bodyPreview: string;
}) {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const SUPPORT_TEAM_EMAIL = Deno.env.get('SUPPORT_TEAM_EMAIL');
  if (!RESEND_API_KEY) throw new Error('Missing RESEND_API_KEY environment variable');
  if (!SUPPORT_TEAM_EMAIL) throw new Error('Missing SUPPORT_TEAM_EMAIL environment variable');

  const scopeLabel = ticket.parkingName
    ? `Parking - ${ticket.parkingName}`
    : ticket.propertyName
      ? `Property - ${ticket.propertyName}`
      : ticket.organizationName === 'Explore guest'
        ? 'Explore (guest)'
        : 'Organization-level';
  const categoryLabel = SUPPORT_TICKET_CATEGORY_LABELS[ticket.category] ?? ticket.category;

  const bodyHtml = `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#333333;">New support ticket from <strong>${escapeHtml(ticket.organizationName)}</strong> (${escapeHtml(scopeLabel)}).</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="data-table" style="width:100%;table-layout:fixed;border:1px solid #e2e8f0;border-radius:16px;border-collapse:separate;border-spacing:0;overflow:hidden;font-size:14px;margin:0 0 16px 0;">
<tr><td class="tbl-label" style="padding:12px 16px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;font-weight:600;color:#475569;width:32%;">Category</td><td class="tbl-value" style="padding:12px 16px;background-color:#ffffff;border-bottom:1px solid #e2e8f0;color:#333333;">${escapeHtml(categoryLabel)}</td></tr>
<tr><td class="tbl-label" style="padding:12px 16px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;font-weight:600;color:#475569;">Subject</td><td class="tbl-value" style="padding:12px 16px;background-color:#ffffff;border-bottom:1px solid #e2e8f0;color:#333333;">${escapeHtml(ticket.subject)}</td></tr>
<tr><td class="tbl-label" style="padding:12px 16px;background-color:#f8fafc;font-weight:600;color:#475569;">From</td><td class="tbl-value" style="padding:12px 16px;background-color:#ffffff;color:#333333;">${escapeHtml(ticket.submittedByName)} &lt;${escapeHtml(ticket.submittedByEmail)}&gt;</td></tr>
</table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 8px 0;border-collapse:separate;border-spacing:0;"><tr><td style="padding:18px 20px;background-color:#f1f5f9;border:1px solid #e2e8f0;border-radius:16px;font-size:14px;line-height:1.55;color:#333333;white-space:pre-wrap;">${escapeHtml(ticket.bodyPreview)}</td></tr></table>`;

  const supportBrand = PLATFORM_BRAND_NAME || 'Support';
  const html = await renderBrandedEmailShell({
    brandName: ticket.organizationName || supportBrand,
    unitLabel: ticket.organizationName,
    emailTitle: 'New support ticket',
    bodyHtml,
    brandColor: null,
  });

  const sent = await sendResendEmail({
    from: `${supportBrand} <${(Deno.env.get('RESEND_FROM_EMAIL') ?? SUPPORT_TEAM_EMAIL).trim()}>`,
    to: [SUPPORT_TEAM_EMAIL],
    reply_to: ticket.submittedByEmail,
    subject: `[${categoryLabel}] ${ticket.subject}`,
    html,
    errorLabel: 'email',
  });

  return sent;
}

/** Admin reply on a ticket → notifies the submitter (host or explore guest). */
export async function sendSupportTicketReplyNotify(ticket: {
  id: string;
  channel: 'host' | 'guest';
  orgSlug: string | null;
  propertySlug?: string | null;
  parkingSlug?: string | null;
  subject: string;
  submittedByEmail: string;
}) {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL')?.trim();
  if (!RESEND_API_KEY || !fromEmail) {
    console.warn(
      '[sendSupportTicketReplyNotify] RESEND_API_KEY or RESEND_FROM_EMAIL missing - skip'
    );
    return;
  }

  if (await isEmailSuppressed(ticket.submittedByEmail)) {
    console.warn('[sendSupportTicketReplyNotify] Skipping - submitter email is suppressed');
    return;
  }

  const ticketUrl = buildSupportTicketThreadUrl({
    channel: ticket.channel,
    ticketId: ticket.id,
    orgSlug: ticket.orgSlug,
    propertySlug: ticket.propertySlug,
    parkingSlug: ticket.parkingSlug,
  });

  const bodyHtml = `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#333333;">There's a new reply on your support ticket <strong>${escapeHtml(ticket.subject)}</strong>.</p>
${buildEmailCtaHtml('View the ticket', ticketUrl, null)}`;

  const supportBrand = PLATFORM_BRAND_NAME || 'Support';
  const html = await renderBrandedEmailShell({
    brandName: supportBrand,
    unitLabel: 'Help & Support',
    emailTitle: 'New reply on your ticket',
    bodyHtml,
    brandColor: null,
  });

  const sent = await sendResendEmail({
    from: `${supportBrand} <${fromEmail}>`,
    to: [ticket.submittedByEmail],
    subject: `Re: ${ticket.subject}`,
    html,
    errorLabel: 'email',
  });

  return sent;
}

/** Submitter follow-up reply → notifies the support team inbox. */
export async function sendSupportTicketSubmitterReplyNotify(ticket: {
  ticketId: string;
  subject: string;
  category: string;
  submittedByName: string;
  submittedByEmail: string;
  bodyPreview: string;
  organizationName: string;
  propertyName: string | null;
  parkingName: string | null;
}) {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const SUPPORT_TEAM_EMAIL = Deno.env.get('SUPPORT_TEAM_EMAIL');
  if (!RESEND_API_KEY) throw new Error('Missing RESEND_API_KEY environment variable');
  if (!SUPPORT_TEAM_EMAIL) throw new Error('Missing SUPPORT_TEAM_EMAIL environment variable');

  const scopeLabel = ticket.parkingName
    ? `Parking - ${ticket.parkingName}`
    : ticket.propertyName
      ? `Property - ${ticket.propertyName}`
      : ticket.organizationName === 'Explore guest'
        ? 'Explore (guest)'
        : 'Organization-level';
  const categoryLabel = SUPPORT_TICKET_CATEGORY_LABELS[ticket.category] ?? ticket.category;

  const bodyHtml = `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#333333;">New reply on ticket <strong>${escapeHtml(ticket.subject)}</strong> from ${escapeHtml(ticket.submittedByName)} (${escapeHtml(scopeLabel)}).</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 8px 0;border-collapse:separate;border-spacing:0;"><tr><td style="padding:18px 20px;background-color:#f1f5f9;border:1px solid #e2e8f0;border-radius:16px;font-size:14px;line-height:1.55;color:#333333;white-space:pre-wrap;">${escapeHtml(ticket.bodyPreview)}</td></tr></table>`;

  const supportBrand = PLATFORM_BRAND_NAME || 'Support';
  const html = await renderBrandedEmailShell({
    brandName: supportBrand,
    unitLabel: 'Help & Support',
    emailTitle: 'Ticket reply',
    bodyHtml,
    brandColor: null,
  });

  const sent = await sendResendEmail({
    from: `${supportBrand} <${(Deno.env.get('RESEND_FROM_EMAIL') ?? SUPPORT_TEAM_EMAIL).trim()}>`,
    to: [SUPPORT_TEAM_EMAIL],
    reply_to: ticket.submittedByEmail,
    subject: `Re: [${categoryLabel}] ${ticket.subject}`,
    html,
    errorLabel: 'email',
  });

  return sent;
}

/** Status set to resolved or closed → notifies the submitter. */
export async function sendSupportTicketStatusNotify(ticket: {
  id: string;
  channel: 'host' | 'guest';
  orgSlug: string | null;
  propertySlug?: string | null;
  parkingSlug?: string | null;
  subject: string;
  status: 'resolved' | 'closed';
  submittedByEmail: string;
}) {
  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL')?.trim();
  if (!RESEND_API_KEY || !fromEmail) {
    console.warn('[sendSupportTicketStatusNotify] email env missing - skip');
    return;
  }

  if (await isEmailSuppressed(ticket.submittedByEmail)) {
    console.warn('[sendSupportTicketStatusNotify] Skipping - submitter email is suppressed');
    return;
  }

  const ticketUrl = buildSupportTicketThreadUrl({
    channel: ticket.channel,
    ticketId: ticket.id,
    orgSlug: ticket.orgSlug,
    propertySlug: ticket.propertySlug,
    parkingSlug: ticket.parkingSlug,
  });

  const statusLabel = ticket.status === 'resolved' ? 'resolved' : 'closed';
  const bodyHtml =
    ticket.status === 'resolved'
      ? `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#333333;">Your support ticket <strong>${escapeHtml(ticket.subject)}</strong> was marked <strong>resolved</strong>. Reply in the thread if you still need help.</p>
${buildEmailCtaHtml('View the ticket', ticketUrl, null)}`
      : `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#333333;">Your support ticket <strong>${escapeHtml(ticket.subject)}</strong> was <strong>closed</strong>. Reopen it from the thread if you need more help.</p>
${buildEmailCtaHtml('View the ticket', ticketUrl, null)}`;

  const supportBrand = PLATFORM_BRAND_NAME || 'Support';
  const html = await renderBrandedEmailShell({
    brandName: supportBrand,
    unitLabel: 'Help & Support',
    emailTitle: `Ticket ${statusLabel}`,
    bodyHtml,
    brandColor: null,
  });

  const sent = await sendResendEmail({
    from: `${supportBrand} <${fromEmail}>`,
    to: [ticket.submittedByEmail],
    subject: `[${statusLabel}] ${ticket.subject}`,
    html,
    errorLabel: 'email',
  });

  return sent;
}

// ─── Cancellation emails ─────────────────────────────────────────────────────

const CANCELLATION_REASON_LABELS: Record<string, string> = {
  change_of_plans: 'Change of plans',
  found_another_place: 'Found another place',
  travel_issue: 'Travel issue',
  emergency: 'Emergency',
  no_show: 'No-show',
  no_payment: 'No payment received',
  duplicate_or_test: 'Duplicate or test booking',
  host_unavailable: 'Host could not host the stay',
  request_expired: 'Request expired',
  other: 'Other',
};

function cancellationReasonLabel(code: string | null | undefined): string {
  return CANCELLATION_REASON_LABELS[String(code ?? '')] ?? 'Cancellation';
}

function cancellationPeso(amount: number | null | undefined): string {
  const n = Number(amount ?? 0);
  return `₱${n.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildCancellationDetailSectionHtml(input: {
  title: string;
  rows: Array<{ label: string; value: string }>;
  note?: string | null;
}): string {
  const rows = input.rows
    .map(
      (row) =>
        `<tr><td style="padding:6px 0;color:#666666;font-size:14px;">${escapeHtml(row.label)}</td><td style="padding:6px 0;color:#111111;font-size:14px;text-align:right;font-weight:600;">${escapeHtml(row.value)}</td></tr>`
    )
    .join('');
  const note = input.note
    ? `<p style="margin:12px 0 0 0;font-size:14px;line-height:1.6;color:#333333;">${escapeHtml(input.note)}</p>`
    : '';
  return `<div style="margin:0 0 16px 0;border:1px solid #e5e7eb;border-radius:12px;padding:16px;">
<p style="margin:0 0 8px 0;font-size:15px;font-weight:700;color:#111111;">${escapeHtml(input.title)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>${note}</div>`;
}

export type CancellationEmailContext = {
  refundDuePhp: number;
  refundPercent: number | null;
  reasonCode: string;
  reasonNote?: string | null;
  initiator: 'guest' | 'host' | 'ota' | 'system';
  policyTitle?: string | null;
};

async function loadCancellationEmailContext(booking: GuestSubmission) {
  const propertyId = resolveEmailPropertyId(booking);
  const { EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);
  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);
  return {
    propertyId,
    EMAIL_REPLY_TO,
    settings,
    branding,
    unitLabel,
    displayCheckInDate,
    displayCheckOutDate,
    guestContact,
    guestLinkExtras,
  };
}

/** Guest: cancellation confirmed (instant guest cancel, host cancel, no-show). */
export async function sendBookingCancelledGuest(
  booking: GuestSubmission,
  ctx: CancellationEmailContext
) {
  if (!booking.guest_email?.trim()) return { skipped: true, reason: 'no_guest_email' };
  if (await isEmailSuppressed(booking.guest_email)) {
    return { skipped: true, reason: 'suppressed' };
  }

  const c = await loadCancellationEmailContext(booking);
  const guestName = String(booking.guest_facebook_name ?? '').trim() || 'Guest';
  // An expired request is not a cancellation the guest chose, and calling it one reads like a
  // decision they made. Say what happened, and say the dates are free again.
  const expired = ctx.reasonCode === 'request_expired';
  const who = expired
    ? 'Your request expired because the host did not answer in time. Nothing was charged, and the dates are free again.'
    : ctx.initiator === 'host'
      ? 'The host cancelled this booking.'
      : 'Your booking was cancelled.';
  const nothingPaid = Number(ctx.refundDuePhp ?? 0) <= 0;

  const detail = buildCancellationDetailSectionHtml({
    title: expired ? 'Request summary' : 'Cancellation summary',
    rows: [
      { label: 'Stay', value: `${c.displayCheckInDate} to ${c.displayCheckOutDate}` },
      ...(expired ? [] : [{ label: 'Reason', value: cancellationReasonLabel(ctx.reasonCode) }]),
      ...(ctx.policyTitle ? [{ label: 'Policy', value: ctx.policyTitle }] : []),
      ...(ctx.refundPercent != null
        ? [{ label: 'Policy refund', value: `${ctx.refundPercent}% of paid` }]
        : []),
      ...(nothingPaid ? [] : [{ label: 'Refund', value: cancellationPeso(ctx.refundDuePhp) }]),
    ],
    note: ctx.reasonNote ?? null,
  });

  const templateKey = expired ? 'email-request-expired-guest' : 'email-booking-cancelled-guest';
  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    c.settings,
    {
      ...c.guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(c.guestContact),
      cancellation_intro: who,
      cancellation_detail_section: detail,
      email_signature_section: buildEmailSignatureSectionHtml(c.settings.gafUnitOwner, c.unitLabel),
    },
    c.branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey,
    emailTitle: expired ? 'Request expired' : 'Booking cancelled',
    placeholderVars,
    branding: c.branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId: c.propertyId,
    templateKey,
    vars: placeholderVars,
    fallback: `${c.unitLabel} - ${expired ? 'Request expired' : 'Booking Cancelled'} ${formatEmailDateRange(c.displayCheckInDate, c.displayCheckOutDate)}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: c.EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

/**
 * Host mailbox: a request is about to expire because nobody answered it.
 *
 * The only warning before the sweep releases the dates, so it names the deadline and the guest
 * rather than only the booking reference.
 */
export async function sendPendingReviewChaseHost(booking: GuestSubmission) {
  const c = await loadCancellationEmailContext(booking);
  const to = String(c.EMAIL_REPLY_TO ?? '').trim();
  if (!to) return { skipped: true, reason: 'no_host_email' };
  if (await isEmailSuppressed(to)) return { skipped: true, reason: 'suppressed' };

  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    c.settings,
    {
      ...c.guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(c.guestContact),
      email_signature_section: buildEmailSignatureSectionHtml(c.settings.gafUnitOwner, c.unitLabel),
    },
    c.branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey: 'email-request-expiring-host',
    emailTitle: 'A booking request is about to expire',
    placeholderVars,
    branding: c.branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId: c.propertyId,
    templateKey: 'email-request-expiring-host',
    vars: placeholderVars,
    fallback: `${c.unitLabel} - Request expires in ${PENDING_REVIEW_CHASE_LEAD_DAYS} days ${formatEmailDateRange(c.displayCheckInDate, c.displayCheckOutDate)}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [to],
    reply_to: c.EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

/** Host: a guest cancelled or asked to cancel. */
export async function sendBookingCancelledHost(
  booking: GuestSubmission,
  ctx: CancellationEmailContext & { requestOnly?: boolean }
) {
  const c = await loadCancellationEmailContext(booking);
  const to = String(c.EMAIL_REPLY_TO ?? '').trim();
  if (!to) return { skipped: true, reason: 'no_host_email' };
  if (await isEmailSuppressed(to)) return { skipped: true, reason: 'suppressed' };

  const guestName =
    String(booking.primary_guest_name ?? '').trim() ||
    String(booking.guest_facebook_name ?? '').trim() ||
    'A guest';

  const detail = buildCancellationDetailSectionHtml({
    title: ctx.requestOnly ? 'Cancellation request' : 'Cancellation summary',
    rows: [
      { label: 'Guest', value: guestName },
      { label: 'Stay', value: `${c.displayCheckInDate} to ${c.displayCheckOutDate}` },
      { label: 'Reason', value: cancellationReasonLabel(ctx.reasonCode) },
      ...(ctx.requestOnly
        ? []
        : [{ label: 'Refund to send', value: cancellationPeso(ctx.refundDuePhp) }]),
    ],
    note: ctx.reasonNote ?? null,
  });

  const hostTitle = ctx.requestOnly ? 'Cancellation requested' : 'Cancellation';
  const hostIntro = ctx.requestOnly
    ? `${guestName} asked to cancel. Approve or decline it from the booking.`
    : ctx.initiator === 'guest'
      ? `${guestName} cancelled their booking.`
      : 'This booking was cancelled.';

  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    c.settings,
    {
      ...c.guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(c.guestContact),
      cancellation_detail_section: detail,
      cancellation_host_title: hostTitle,
      cancellation_host_intro: hostIntro,
      email_signature_section: buildEmailSignatureSectionHtml(c.settings.gafUnitOwner, c.unitLabel),
    },
    c.branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey: 'email-booking-cancelled-host',
    emailTitle: ctx.requestOnly ? 'Cancellation requested' : 'Booking cancelled',
    placeholderVars,
    branding: c.branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId: c.propertyId,
    templateKey: 'email-booking-cancelled-host',
    vars: placeholderVars,
    fallback: `${c.unitLabel} - ${hostTitle} ${formatEmailDateRange(c.displayCheckInDate, c.displayCheckOutDate)}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [to],
    reply_to: c.EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

/** Guest: a date change request was received, approved, declined or expired. */
export async function sendDateChangeRequestGuest(
  booking: GuestSubmission,
  input: {
    state: 'received' | 'approved' | 'declined' | 'expired';
    newCheckIn?: string | null;
    newCheckOut?: string | null;
    carriedPhp?: number | null;
    feePhp?: number | null;
    paidAgainPhp?: number | null;
    newBalancePhp?: number | null;
    hostMessage?: string | null;
  }
) {
  if (!booking.guest_email?.trim()) return { skipped: true, reason: 'no_guest_email' };
  if (await isEmailSuppressed(booking.guest_email)) {
    return { skipped: true, reason: 'suppressed' };
  }

  const c = await loadCancellationEmailContext(booking);
  const title =
    input.state === 'received'
      ? 'Reschedule request received'
      : input.state === 'approved'
        ? 'Your new dates are confirmed'
        : input.state === 'declined'
          ? 'Reschedule request declined'
          : 'Reschedule request expired';

  const requestMessage =
    input.state === 'received'
      ? 'We received your request to reschedule. Your host will review it and reply soon.'
      : input.state === 'approved'
        ? 'Your host approved the change. Your booking is back in review for the new dates, so documents and the final price may be updated.'
        : input.state === 'declined'
          ? 'Your host could not approve this change, so your original dates stay booked. Their note is below.'
          : 'Your request expired at check-in, so your original dates stayed booked. Nothing was changed.';

  const rows: Array<{ label: string; value: string }> = [
    {
      label: 'Current stay',
      value: `${c.displayCheckInDate} to ${c.displayCheckOutDate}`,
    },
  ];
  if (input.state === 'approved' && input.newCheckIn && input.newCheckOut) {
    rows.push({ label: 'New stay', value: `${input.newCheckIn} to ${input.newCheckOut}` });
    if (input.carriedPhp != null) {
      rows.push({ label: 'Stay payment moved', value: cancellationPeso(input.carriedPhp) });
    }
    if (input.feePhp != null && input.feePhp > 0) {
      rows.push({ label: 'Reschedule fee', value: cancellationPeso(input.feePhp) });
    }
    if (input.paidAgainPhp != null && input.paidAgainPhp > 0) {
      rows.push({
        label: 'Pet, extra and parking fees, paid again',
        value: cancellationPeso(input.paidAgainPhp),
      });
    }
    if (input.newBalancePhp != null) {
      rows.push({ label: 'Balance due', value: cancellationPeso(input.newBalancePhp) });
    }
  }

  const detail = buildCancellationDetailSectionHtml({
    title,
    rows,
    note: input.hostMessage ?? null,
  });

  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    c.settings,
    {
      ...c.guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(c.guestContact),
      date_change_request_title: title,
      date_change_request_message: requestMessage,
      date_change_detail_section: detail,
      email_signature_section: buildEmailSignatureSectionHtml(c.settings.gafUnitOwner, c.unitLabel),
    },
    c.branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey: 'email-date-change-request-guest',
    emailTitle: title,
    placeholderVars,
    branding: c.branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId: c.propertyId,
    templateKey: 'email-date-change-request-guest',
    vars: placeholderVars,
    fallback: `${c.unitLabel} - ${title}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: c.EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

/** Host: a guest asked to change dates. */
export async function sendDateChangeRequestHost(
  booking: GuestSubmission,
  input: {
    newCheckIn: string;
    newCheckOut: string;
    carriedPhp: number;
    feePhp: number;
    paidAgainPhp?: number | null;
    newBalancePhp: number;
    guestNote?: string | null;
  }
) {
  const c = await loadCancellationEmailContext(booking);
  const to = String(c.EMAIL_REPLY_TO ?? '').trim();
  if (!to) return { skipped: true, reason: 'no_host_email' };
  if (await isEmailSuppressed(to)) return { skipped: true, reason: 'suppressed' };

  const guestName =
    String(booking.primary_guest_name ?? '').trim() ||
    String(booking.guest_facebook_name ?? '').trim() ||
    'A guest';

  const detail = buildCancellationDetailSectionHtml({
    title: 'Reschedule request',
    rows: [
      { label: 'Guest', value: guestName },
      { label: 'Current stay', value: `${c.displayCheckInDate} to ${c.displayCheckOutDate}` },
      { label: 'New stay', value: `${input.newCheckIn} to ${input.newCheckOut}` },
      { label: 'Stay payment moved', value: cancellationPeso(input.carriedPhp) },
      { label: 'Reschedule fee', value: cancellationPeso(input.feePhp) },
      ...(input.paidAgainPhp && input.paidAgainPhp > 0
        ? [
            {
              label: 'Pet, extra and parking fees, paid again',
              value: cancellationPeso(input.paidAgainPhp),
            },
          ]
        : []),
      { label: 'Balance due', value: cancellationPeso(input.newBalancePhp) },
    ],
    note: input.guestNote ?? null,
  });

  const title = 'Reschedule requested';
  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    c.settings,
    {
      ...c.guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(c.guestContact),
      date_change_request_title: `${guestName} asked to reschedule`,
      date_change_request_message: 'Approve or decline it from the booking.',
      date_change_detail_section: detail,
      email_signature_section: buildEmailSignatureSectionHtml(c.settings.gafUnitOwner, c.unitLabel),
    },
    c.branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey: 'email-date-change-request-host',
    emailTitle: title,
    placeholderVars,
    branding: c.branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId: c.propertyId,
    templateKey: 'email-date-change-request-host',
    vars: placeholderVars,
    fallback: `${c.unitLabel} - ${title} ${formatEmailDateRange(input.newCheckIn, input.newCheckOut)}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [to],
    reply_to: c.EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

/** Guest: cancellation request received / approved / declined. */
export async function sendCancellationRequestGuest(
  booking: GuestSubmission,
  input: {
    state: 'received' | 'approved' | 'declined';
    hostMessage?: string | null;
    refundDuePhp?: number | null;
  }
) {
  if (!booking.guest_email?.trim()) return { skipped: true, reason: 'no_guest_email' };
  if (await isEmailSuppressed(booking.guest_email)) {
    return { skipped: true, reason: 'suppressed' };
  }

  const c = await loadCancellationEmailContext(booking);
  const guestName = String(booking.guest_facebook_name ?? '').trim() || 'Guest';
  const title =
    input.state === 'received'
      ? 'Cancellation request received'
      : input.state === 'approved'
        ? 'Cancellation approved'
        : 'Cancellation request declined';

  const detail = buildCancellationDetailSectionHtml({
    title,
    rows: [
      { label: 'Stay', value: `${c.displayCheckInDate} to ${c.displayCheckOutDate}` },
      ...(input.refundDuePhp != null
        ? [{ label: 'Refund', value: cancellationPeso(input.refundDuePhp) }]
        : []),
    ],
    note: input.hostMessage ?? null,
  });

  const requestMessage =
    input.state === 'received'
      ? 'We received your request to cancel. We will review it and let you know.'
      : input.state === 'approved'
        ? 'Your cancellation is approved. Any refund due is shown below.'
        : 'We could not approve your cancellation request, so your booking stays active. Our note is below.';

  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    c.settings,
    {
      ...c.guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(c.guestContact),
      cancellation_request_title: title,
      cancellation_request_message: requestMessage,
      cancellation_detail_section: detail,
      email_signature_section: buildEmailSignatureSectionHtml(c.settings.gafUnitOwner, c.unitLabel),
    },
    c.branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey: 'email-cancellation-request-guest',
    emailTitle: title,
    placeholderVars,
    branding: c.branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId: c.propertyId,
    templateKey: 'email-cancellation-request-guest',
    vars: placeholderVars,
    fallback: `${c.unitLabel} - ${title}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: c.EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

/** Guest: refund marked sent. */
export async function sendRefundSentGuest(
  booking: GuestSubmission,
  input: { amountPhp: number; proofUrl?: string | null }
) {
  if (!booking.guest_email?.trim()) return { skipped: true, reason: 'no_guest_email' };
  if (await isEmailSuppressed(booking.guest_email)) {
    return { skipped: true, reason: 'suppressed' };
  }

  const c = await loadCancellationEmailContext(booking);
  const detail = buildCancellationDetailSectionHtml({
    title: 'Refund sent',
    rows: [{ label: 'Amount', value: cancellationPeso(input.amountPhp) }],
    note: input.proofUrl ? 'A receipt is attached to your booking.' : null,
  });

  const html = await renderPropertyTemplateSendEmail({
    propertyId: c.propertyId,
    templateKey: 'email-refund-sent-guest',
    emailTitle: 'Refund sent',
    placeholderVars: buildBookingPlaceholderVars(
      booking,
      c.settings,
      {
        ...c.guestLinkExtras,
        ...buildGuestFacingPlaceholderVars(c.guestContact),
        cancellation_detail_section: detail,
        email_signature_section: buildEmailSignatureSectionHtml(
          c.settings.gafUnitOwner,
          c.unitLabel
        ),
      },
      c.branding
    ),
    branding: c.branding,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${c.unitLabel} - ${c.branding.organizationName}`,
      c.branding.fromEmail
    ),
    to: [booking.guest_email],
    reply_to: c.EMAIL_REPLY_TO,
    subject: await resolvePropertyTemplateSubject({
      propertyId: c.propertyId,
      templateKey: 'email-refund-sent-guest',
      vars: buildBookingPlaceholderVars(booking, c.settings),
      fallback: `${c.unitLabel} - Refund sent`,
    }),
    html,
    errorLabel: 'email',
  });
}

/**
 * Building admin: ask them to cancel a GAF for a booking that no longer exists.
 *
 * Only sends when a GAF PDF was generated, so a property without the GAF requirement never
 * sees it. The host can switch it off in Settings -> Email automations.
 */
export async function sendBuildingAdminGafCancellation(booking: GuestSubmission) {
  if (!String(booking.gaf_request_pdf_url ?? '').trim()) {
    return { skipped: true, reason: 'no_gaf' };
  }

  const propertyId = resolveEmailPropertyId(booking);
  if (!(await propertyAutomationEnabled(propertyId, 'emailBuildingAdminCancellation'))) {
    return { skipped: true, reason: 'toggle_off' };
  }

  const { EMAIL_TO, EMAIL_REPLY_TO, settings } = await getResendCredentials(propertyId);
  const to = String(EMAIL_TO ?? '').trim();
  if (!to) return { skipped: true, reason: 'no_building_admin_email' };
  if (await isEmailSuppressed(to)) return { skipped: true, reason: 'suppressed' };

  const { branding, unitLabel, displayCheckInDate, displayCheckOutDate } =
    await loadBookingEmailDisplayContext(propertyId, booking);
  const guestContact = await loadGuestFacingContactInfo(propertyId, settings);
  const guestLinkExtras = await loadGuestBookingEmailLinkExtras(booking, settings);

  const placeholderVars = buildBookingPlaceholderVars(
    booking,
    settings,
    {
      ...guestLinkExtras,
      ...buildGuestFacingPlaceholderVars(guestContact),
      email_signature_section: buildEmailSignatureSectionHtml(settings.gafUnitOwner, unitLabel),
    },
    branding
  );
  const html = await renderPropertyTemplateSendEmail({
    propertyId,
    templateKey: 'email-building-admin-cancellation',
    emailTitle: 'GAF cancellation',
    placeholderVars,
    branding,
    booking,
  });
  const subject = await resolvePropertyTemplateSubject({
    propertyId,
    templateKey: 'email-building-admin-cancellation',
    vars: placeholderVars,
    fallback: `${unitLabel} - GAF cancellation ${formatEmailDateRange(displayCheckInDate, displayCheckOutDate)}`,
  });

  return sendResendEmail({
    from: formatResendFromAddress(
      `${unitLabel} - ${branding.organizationName}`,
      branding.fromEmail
    ),
    to: [to],
    reply_to: EMAIL_REPLY_TO,
    subject,
    html,
    errorLabel: 'email',
  });
}

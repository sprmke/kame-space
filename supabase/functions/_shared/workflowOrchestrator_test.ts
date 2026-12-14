import { assert, assertEquals, assertThrows } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import type { DocumentRequirement } from './documentRequirements.ts';
import { __workflowOrchestratorTesting } from './workflowOrchestrator.ts';

const {
  computeBalance,
  flag,
  resolveDocTarget,
  resolveLegacyCompletionId,
  assertParkingPaymentReceiptIfRequired,
  resolveApprovedPdfUrlForMarkComplete,
} = __workflowOrchestratorTesting;

Deno.test('computeBalance - booking rate minus down payment', () => {
  assertEquals(computeBalance(10000, 3000), 7000);
  assertEquals(computeBalance(null, 3000), null);
  assertEquals(computeBalance(10000, null), null);
});

Deno.test('flag - defaults true when dev control omitted', () => {
  assertEquals(flag({}, 'generatePdf'), true);
  assertEquals(flag({ generatePdf: false }, 'generatePdf'), false);
});

Deno.test('resolveDocTarget - maps legacy PENDING_GAF to gaf requirement id', () => {
  const requirements: DocumentRequirement[] = [
    {
      id: 'gaf',
      label: 'GAF',
      order: 1,
      pdfTemplateId: 'gaf',
      approvalSource: 'email-listener',
      triggerCondition: 'always',
      calendarIcon: null,
    },
  ];
  const resolved = resolveDocTarget('PENDING_GAF', requirements);
  assert(resolved);
  assertEquals(resolved.requirementId, 'gaf');
  assertEquals(resolved.configured, true);
});

Deno.test('resolveLegacyCompletionId - falls back when requirement renamed', () => {
  const requirements: DocumentRequirement[] = [
    {
      id: 'custom-gaf',
      label: 'GAF',
      order: 1,
      pdfTemplateId: 'gaf',
      approvalSource: 'email-listener',
      triggerCondition: 'always',
      calendarIcon: null,
    },
  ];
  assertEquals(resolveLegacyCompletionId('PENDING_GAF', requirements), 'custom-gaf');
});

Deno.test('assertParkingPaymentReceiptIfRequired - throws when receipt missing', () => {
  assertThrows(
    () =>
      assertParkingPaymentReceiptIfRequired(
        { parking_fee_included_in_downpayment: false, parking_payment_receipt_url: '' },
        {}
      ),
    Error,
    'Upload a parking payment receipt'
  );
});

Deno.test('assertParkingPaymentReceiptIfRequired - no-op when fee included', () => {
  assertParkingPaymentReceiptIfRequired(
    { parking_fee_included_in_downpayment: true, parking_payment_receipt_url: '' },
    {}
  );
});

const GAF_REQUIREMENTS: DocumentRequirement[] = [
  {
    id: 'gaf',
    label: 'GAF',
    order: 1,
    pdfTemplateId: 'gaf',
    approvalSource: 'email-listener',
    triggerCondition: 'always',
    calendarIcon: null,
  },
];

Deno.test(
  'resolveApprovedPdfUrlForMarkComplete - accepts payload URL when booking row is empty (inbound webhook)',
  () => {
    const url = 'https://example.com/approved-gafs/gaf.pdf';
    const resolved = resolveApprovedPdfUrlForMarkComplete({
      requirementId: 'gaf',
      approvedColumn: 'approved_gaf_pdf_url',
      completionsMap: {},
      payload: { approved_gaf_pdf_url: url },
      booking: { approved_gaf_pdf_url: null },
      requirements: GAF_REQUIREMENTS,
    });
    assertEquals(resolved, url);
  }
);

Deno.test(
  'resolveApprovedPdfUrlForMarkComplete - prefers in-memory completions map from same transition',
  () => {
    const mapUrl = 'https://example.com/approved-gafs/from-map.pdf';
    const resolved = resolveApprovedPdfUrlForMarkComplete({
      requirementId: 'gaf',
      approvedColumn: 'approved_gaf_pdf_url',
      completionsMap: { gaf: { completedAt: null, approvedPdfUrl: mapUrl } },
      payload: { approved_gaf_pdf_url: 'https://example.com/approved-gafs/from-payload.pdf' },
      booking: { approved_gaf_pdf_url: null },
      requirements: GAF_REQUIREMENTS,
    });
    assertEquals(resolved, mapUrl);
  }
);

Deno.test(
  'resolveApprovedPdfUrlForMarkComplete - returns null when no approved PDF anywhere (admin guard)',
  () => {
    const resolved = resolveApprovedPdfUrlForMarkComplete({
      requirementId: 'gaf',
      approvedColumn: 'approved_gaf_pdf_url',
      completionsMap: {},
      payload: {},
      booking: { approved_gaf_pdf_url: null },
      requirements: GAF_REQUIREMENTS,
    });
    assertEquals(resolved, null);
  }
);

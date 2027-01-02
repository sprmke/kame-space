import type {
  AnalyticsAiReviewItem,
  AnalyticsAiReviewRecord,
} from '@/features/dashboard/analytics/lib/aiReviewTypes';

/**
 * Stored model output can carry state ids, ISO dates and `PHP 12000` amounts. Idempotent, so it
 * is safe on old and new reviews.
 */

const STATE_LABELS: Record<string, string> = {
  at_risk: 'at risk',
  attention_needed: 'needs attention',
  fully_booked: 'fully booked',
};

const MONEY_WHOLE = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const MONEY_CENTS = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatIsoDate(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  const sameYear = year === new Date().getFullYear();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function humanizeReviewText(input: string): string {
  let text = input;

  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (whole, y: string, m: string, d: string) => {
    const formatted = formatIsoDate(Number(y), Number(m), Number(d));
    return formatted ?? whole;
  });

  text = text.replace(
    /(['"]?)\b(at_risk|attention_needed|fully_booked)\b\1/g,
    (whole, _quote: string, token: string) => STATE_LABELS[token] ?? whole
  );
  text = text.replace(/\bstate at at risk\b/gi, 'state at risk');
  text = text.replace(/\bstate is needs attention\b/gi, 'state needs attention');

  text = text.replace(
    /\bPHP\s*([0-9][0-9]*(?:,[0-9]{3})*(?:\.[0-9]+)?)/gi,
    (whole, amount: string) => {
      const value = Number(amount.replace(/,/g, ''));
      if (!Number.isFinite(value)) return whole;
      return Number.isInteger(value) ? MONEY_WHOLE.format(value) : MONEY_CENTS.format(value);
    }
  );

  const metricName = (label: string) => (_match: string, offset: number, source: string) =>
    /(^|[.!?]\s+)$/.test(source.slice(0, offset))
      ? label.charAt(0).toUpperCase() + label.slice(1)
      : label;
  text = text.replace(/\bRevPAR\b/g, metricName('revenue per night'));
  text = text.replace(/\bADR\b/g, metricName('average nightly rate'));

  return text;
}

function humanizeItem(item: AnalyticsAiReviewItem): AnalyticsAiReviewItem {
  const next: AnalyticsAiReviewItem = { ...item, title: humanizeReviewText(item.title) };
  if (item.why !== undefined) next.why = humanizeReviewText(item.why);
  if (item.evidence !== undefined) next.evidence = humanizeReviewText(item.evidence);
  if (item.action !== undefined) next.action = humanizeReviewText(item.action);
  if (item.expectedImpact !== undefined) {
    next.expectedImpact = humanizeReviewText(item.expectedImpact);
  }
  return next;
}

export function humanizeAiReview(
  record: AnalyticsAiReviewRecord | null | undefined
): AnalyticsAiReviewRecord | null {
  if (!record) return null;
  // Older stored payloads may miss any of these arrays.
  const strengths = Array.isArray(record.payload?.strengths) ? record.payload.strengths : [];
  const improvements = Array.isArray(record.payload?.improvements)
    ? record.payload.improvements
    : [];
  const avoid = Array.isArray(record.payload?.avoid) ? record.payload.avoid : [];
  return {
    ...record,
    headline: humanizeReviewText(record.headline),
    payload: {
      ...record.payload,
      strengths: strengths.map((item) => ({
        ...item,
        title: humanizeReviewText(item.title),
        evidence: humanizeReviewText(item.evidence),
      })),
      improvements: improvements.map(humanizeItem),
      avoid: avoid.map(humanizeItem),
    },
  };
}

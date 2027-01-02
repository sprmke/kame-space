import type { jsPDF } from 'jspdf';
import { describe, expect, it, vi } from 'vitest';

import { downloadMaintenanceReportPdf } from '@/features/dashboard/maintenance/lib/exportPdf';
import { parseMaintenanceQueryFromParams } from '@/features/dashboard/maintenance/lib/maintenancePeriod';
import type { MaintenanceExportType } from '@/features/dashboard/maintenance/lib/types';

const report = vi.hoisted(() => ({ doc: null as jsPDF | null }));

vi.mock('@/lib/pdf/pdfReportLayout', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/pdf/pdfReportLayout')>()),
  addPageFooter: (doc: jsPDF) => {
    report.doc = doc;
    doc.save = vi.fn() as unknown as jsPDF['save'];
  },
}));

async function reportText(
  type: MaintenanceExportType,
  period: { from: string; to: string } | null = null
): Promise<string> {
  await downloadMaintenanceReportPdf(
    {
      query: { ...parseMaintenanceQueryFromParams(new URLSearchParams()), q: 'aircon', ...period },
      summary: {
        period: { from: null, to: null },
        total: 3,
        telegramEnabled: 0,
        completed: 1,
        pending: 1,
        overdue: 1,
        byCategory: [],
      },
      items: [],
    },
    type
  );
  return JSON.stringify(report.doc!.internal.pages);
}

describe('maintenance PDF totals label', () => {
  it('names every source of the period totals', async () => {
    const text = await reportText('overview', { from: '2026-12-01', to: '2026-12-31' });
    expect(text).toContain('due in it on Telegram');
    expect(text).toContain('older overdue');
  });

  it('does not mention a period for All dates', async () => {
    expect(await reportText('overview')).toContain('Totals for all reminders');
    expect(await reportText('overview')).not.toContain('selected period');
  });
});

describe('maintenance PDF search label', () => {
  it('is not on the overview, whose totals ignore the search', async () => {
    expect(await reportText('overview')).not.toContain('aircon');
  });

  it('is printed once with the reminder list it filters', async () => {
    expect((await reportText('reminders')).match(/aircon/g)).toHaveLength(1);
    expect((await reportText('combined')).match(/aircon/g)).toHaveLength(1);
    expect(await reportText('combined')).toContain('0 reminders');
  });
});

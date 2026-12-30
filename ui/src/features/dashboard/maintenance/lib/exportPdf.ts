import { format, parseISO } from 'date-fns';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

import { maintenanceReminderStatus } from '@/features/dashboard/maintenance/lib/maintenanceReminders';
import type {
  MaintenanceExportType,
  MaintenanceItem,
  MaintenanceQuery,
  MaintenanceSummary,
} from '@/features/dashboard/maintenance/lib/types';

import { registerPdfFonts } from '@/lib/pdf/pdfFonts';
import { pdfIsoDate } from '@/lib/pdf/pdfFormatters';
import {
  addPageFooter,
  advanceSectionGap,
  applyPdfTableFootCell,
  baseAutoTableOptions,
  buildPdfReportHeaderOptions,
  contentWidth,
  drawEmptyState,
  drawHeroMetric,
  drawKpiGrid,
  drawReportHeader,
  drawSectionEyebrow,
  ensurePageSpace,
  lastTableY,
  paintPageBackground,
  type PdfKpiItem,
} from '@/lib/pdf/pdfReportLayout';
import { pdfMaintenanceStatusColor } from '@/lib/pdf/pdfStatusColors';
import { PDF_COLORS, PDF_LAYOUT, beginPdfTheme } from '@/lib/pdf/pdfTheme';

const REPORT_TYPE_LABEL: Record<MaintenanceExportType, string> = {
  combined: 'Maintenance report',
  overview: 'Maintenance overview',
  reminders: 'Reminders list',
};

const PDF_FILENAME_PREFIX: Record<MaintenanceExportType, string> = {
  combined: 'kame-maintenance-report',
  overview: 'kame-maintenance-overview',
  reminders: 'kame-maintenance-reminders',
};

function formatIsoDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'MMM d, yyyy');
  } catch {
    return iso;
  }
}

function periodRangeLabel(from: string | null, to: string | null): string {
  if (!from && !to) return 'All dates';
  if (from && to) return `${formatIsoDate(from)} – ${formatIsoDate(to)}`;
  if (from) return `From ${formatIsoDate(from)}`;
  return `Through ${formatIsoDate(to)}`;
}

function itemStatusLabel(item: MaintenanceItem): string {
  const status = maintenanceReminderStatus(item);
  if (status === 'completed') return 'Done';
  if (status === 'overdue') return 'Overdue';
  return 'Pending';
}

type MaintenancePdfPayload = {
  query: MaintenanceQuery;
  summary: MaintenanceSummary;
  items: MaintenanceItem[];
  scopeLabel?: string | null;
  brandColor?: string | null;
};

function buildMaintenanceHeaderMeta(query: MaintenanceQuery): string[] {
  const meta: string[] = [];
  if (query.q.trim()) meta.push(`Search: "${query.q.trim()}"`);
  return meta;
}

/** Row-only filters. The overview is always the period summary, so these go on the list. */
function buildMaintenanceRowFilterMeta(query: MaintenanceQuery): string[] {
  const meta: string[] = [];
  if (query.statusFilter.length > 0) {
    meta.push(
      `Status: ${query.statusFilter
        .map((status) => status[0].toUpperCase() + status.slice(1))
        .join(', ')}`
    );
  }
  if (query.categoryFilter.length > 0) {
    meta.push(`Category: ${query.categoryFilter.join(', ')}`);
  }
  if (query.telegramFilter !== 'all') {
    meta.push(`Telegram: ${query.telegramFilter === 'enabled' ? 'On' : 'Off'}`);
  }
  return meta;
}

function appendOverviewSection(
  doc: jsPDF,
  y: number,
  summary: MaintenanceSummary,
  hasRowFilters: boolean
): number {
  y = drawHeroMetric(doc, y, 'Total reminders', String(summary.total), PDF_COLORS.foreground);

  y = drawSectionEyebrow(
    doc,
    y,
    'Summary',
    hasRowFilters
      ? 'Totals for the selected period and older overdue reminders; filters below apply to the reminder list only'
      : 'Totals for the selected period and older overdue reminders'
  );
  y += 2;
  const kpis: PdfKpiItem[] = [
    { label: 'Telegram enabled', value: String(summary.telegramEnabled) },
    {
      label: 'Completed',
      value: String(summary.completed),
      accent: summary.completed > 0 ? 'positive' : 'neutral',
    },
    {
      label: 'Pending',
      value: String(summary.pending),
      accent: summary.pending > 0 ? 'estimate' : 'neutral',
    },
    {
      label: 'Overdue',
      value: String(summary.overdue),
      accent: summary.overdue > 0 ? 'negative' : 'neutral',
    },
  ];
  y = drawKpiGrid(doc, y, kpis, 4);

  if (summary.byCategory.length > 0) {
    y = ensurePageSpace(doc, y, 60);
    y = drawSectionEyebrow(doc, y, 'By category');
    const tableW = contentWidth(doc);
    const categoryTotal = summary.byCategory.reduce((acc, row) => acc + row.count, 0);
    autoTable(doc, {
      ...baseAutoTableOptions(tableW),
      startY: y,
      head: [['Category', 'Count']],
      body: summary.byCategory.map((row) => [row.category, String(row.count)]),
      foot: [['Total', String(categoryTotal)]],
      columnStyles: {
        0: { cellWidth: tableW * 0.72, halign: 'left' },
        1: { cellWidth: tableW * 0.28, halign: 'left' },
      },
      didParseCell: (data) => {
        applyPdfTableFootCell(data, 99, { 1: 'left' });
      },
    });
    y = lastTableY(doc, y) + PDF_LAYOUT.afterBlock;
  }

  return y;
}

function appendRemindersSection(
  doc: jsPDF,
  y: number,
  items: MaintenanceItem[],
  query: MaintenanceQuery
): number {
  const filterMeta = buildMaintenanceRowFilterMeta(query);
  const countLabel = `${items.length} reminder${items.length === 1 ? '' : 's'}`;
  y = drawSectionEyebrow(
    doc,
    y,
    'Reminders',
    filterMeta.length > 0 ? `${countLabel} · ${filterMeta.join(' · ')}` : `${countLabel} in period`
  );

  if (items.length === 0) {
    return drawEmptyState(doc, y, 'No reminders match the selected filters.');
  }

  const tableW = contentWidth(doc);
  const rows = items.map((item) => [
    pdfIsoDate(item.scheduled_on),
    item.label,
    item.category ?? '-',
    itemStatusLabel(item),
    item.notes?.trim() || '-',
  ]);

  autoTable(doc, {
    ...baseAutoTableOptions(tableW),
    startY: y,
    head: [['Date', 'Label', 'Category', 'Status', 'Notes']],
    body: rows,
    columnStyles: {
      0: { cellWidth: tableW * 0.14, halign: 'left' },
      1: { cellWidth: tableW * 0.28, overflow: 'linebreak', halign: 'left' },
      2: { cellWidth: tableW * 0.18, overflow: 'linebreak', halign: 'left' },
      3: { cellWidth: tableW * 0.12, halign: 'center' },
      4: { cellWidth: tableW * 0.28, overflow: 'linebreak', halign: 'left' },
    },
    didParseCell: (data) => {
      applyPdfTableFootCell(data);

      if (data.section !== 'body' || data.column.index !== 3) return;
      const status = String(data.cell.raw);
      data.cell.styles.textColor = pdfMaintenanceStatusColor(status);
      data.cell.styles.fontStyle = 'normal';
    },
  });

  return lastTableY(doc, y) + PDF_LAYOUT.afterBlock;
}

async function buildMaintenanceReportPdf(
  payload: MaintenancePdfPayload,
  type: MaintenanceExportType = 'combined'
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  beginPdfTheme(payload.brandColor);
  await registerPdfFonts(doc);
  paintPageBackground(doc);

  const range = periodRangeLabel(payload.query.from, payload.query.to);

  let y = drawReportHeader(
    doc,
    buildPdfReportHeaderOptions(
      REPORT_TYPE_LABEL[type],
      payload.scopeLabel,
      range,
      buildMaintenanceHeaderMeta(payload.query)
    )
  );

  const hasRowFilters = buildMaintenanceRowFilterMeta(payload.query).length > 0;
  const overviewHasFilteredList = hasRowFilters && type === 'combined';

  if (type === 'overview' || type === 'combined') {
    y = appendOverviewSection(doc, y, payload.summary, overviewHasFilteredList);
  }

  if (type === 'reminders' || type === 'combined') {
    y = advanceSectionGap(y);
    y = ensurePageSpace(doc, y, type === 'combined' && payload.items.length === 0 ? 40 : 70);
    appendRemindersSection(doc, y, payload.items, payload.query);
  }

  addPageFooter(doc, 'Maintenance', payload.scopeLabel);
  return doc;
}

export async function downloadMaintenanceReportPdf(
  payload: MaintenancePdfPayload,
  type: MaintenanceExportType = 'combined'
): Promise<void> {
  const doc = await buildMaintenanceReportPdf(payload, type);
  const from = payload.query.from ?? 'all';
  const to = payload.query.to ?? 'all';
  const prefix = PDF_FILENAME_PREFIX[type];
  doc.save(`${prefix}_${from}_${to}.pdf`);
}

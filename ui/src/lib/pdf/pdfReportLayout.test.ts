import { jsPDF } from 'jspdf';
import { describe, expect, it, vi } from 'vitest';

import {
  pdfTableFootHalign,
  applyPdfTableFootCell,
  buildPdfReportHeaderOptions,
  paintPageBackground,
  startNewPage,
  contentWidth,
  lastTableY,
  ensurePageSpace,
  drawReportHeader,
  drawSectionEyebrow,
  advanceSectionGap,
  drawHeroMetric,
  drawKpiGrid,
  drawEmptyState,
  drawBulletNotes,
  addPageFooter,
  baseAutoTableOptions,
  PDF_TABLE_MARGIN,
  PDF_TABLE_MONEY_COLUMN,
} from '@/lib/pdf/pdfReportLayout';

describe('pdfTableFootHalign', () => {
  it('pdfTableFootHalign is exported', () => {
    expect(typeof pdfTableFootHalign).toBe('function');
  });
});

describe('applyPdfTableFootCell', () => {
  it('applyPdfTableFootCell is exported', () => {
    expect(typeof applyPdfTableFootCell).toBe('function');
  });
});

describe('buildPdfReportHeaderOptions', () => {
  it('buildPdfReportHeaderOptions is exported', () => {
    expect(typeof buildPdfReportHeaderOptions).toBe('function');
  });
});

describe('paintPageBackground', () => {
  it('paintPageBackground is exported', () => {
    expect(typeof paintPageBackground).toBe('function');
  });
});

describe('startNewPage', () => {
  it('startNewPage is exported', () => {
    expect(typeof startNewPage).toBe('function');
  });
});

describe('contentWidth', () => {
  it('contentWidth is exported', () => {
    expect(typeof contentWidth).toBe('function');
  });
});

describe('lastTableY', () => {
  it('lastTableY is exported', () => {
    expect(typeof lastTableY).toBe('function');
  });
});

describe('ensurePageSpace', () => {
  it('ensurePageSpace is exported', () => {
    expect(typeof ensurePageSpace).toBe('function');
  });
});

describe('drawReportHeader', () => {
  it('drawReportHeader is exported', () => {
    expect(typeof drawReportHeader).toBe('function');
  });
});

describe('drawSectionEyebrow', () => {
  it('drawSectionEyebrow is exported', () => {
    expect(typeof drawSectionEyebrow).toBe('function');
  });
});

describe('advanceSectionGap', () => {
  it('advanceSectionGap is exported', () => {
    expect(typeof advanceSectionGap).toBe('function');
  });
});

describe('drawHeroMetric', () => {
  it('drawHeroMetric is exported', () => {
    expect(typeof drawHeroMetric).toBe('function');
  });
});

describe('drawKpiGrid', () => {
  it('drawKpiGrid is exported', () => {
    expect(typeof drawKpiGrid).toBe('function');
  });
});

describe('drawEmptyState', () => {
  it('drawEmptyState is exported', () => {
    expect(typeof drawEmptyState).toBe('function');
  });
});

describe('drawBulletNotes', () => {
  it('drawBulletNotes is exported', () => {
    expect(typeof drawBulletNotes).toBe('function');
  });
});

describe('addPageFooter', () => {
  it('addPageFooter is exported', () => {
    expect(typeof addPageFooter).toBe('function');
  });
});

describe('baseAutoTableOptions', () => {
  it('baseAutoTableOptions is exported', () => {
    expect(typeof baseAutoTableOptions).toBe('function');
  });
});

describe('PDF_TABLE_MARGIN', () => {
  it('is defined', () => {
    expect(PDF_TABLE_MARGIN).toBeDefined();
  });
});

describe('PDF_TABLE_MONEY_COLUMN', () => {
  it('is defined', () => {
    expect(PDF_TABLE_MONEY_COLUMN).toBeDefined();
  });
});

describe('drawSectionEyebrow with a long subtitle', () => {
  it('wraps it inside the page and moves the next section down', () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const text = vi.spyOn(doc, 'text');
    const subtitle = 'Average nightly rate held while revenue per night cooled. '.repeat(3).trim();

    const oneLine = drawSectionEyebrow(doc, 20, 'AI Performance Review', 'Short');
    const wrapped = drawSectionEyebrow(doc, 20, 'AI Performance Review', subtitle);

    const lines = text.mock.calls.at(-1)?.[0] as string[];
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(doc.getTextWidth(line)).toBeLessThanOrEqual(contentWidth(doc));
    }
    expect(wrapped).toBeGreaterThan(oneLine);
  });
});

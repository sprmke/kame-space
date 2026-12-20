/**
 * Import batch types — client-side shapes for import batches and AI mapping results.
 * Sync with importTargetSchemas.ts (server) and importBatchWorkflow.ts.
 */

import type { ImportBatchStatus } from '@/features/dashboard/import/lib/importBatchWorkflow';

// ── AI mapping response shapes ────────────────────────────────────────────────

export type ImportColumnMappingStatus =
  'matched' | 'likely_matched' | 'ambiguous' | 'unmatched' | 'skipped' | 'confirmed';

export type ImportColumnMappingEntry = {
  rawHeader: string;
  suggestedTarget: string | null;
  status: ImportColumnMappingStatus;
  reason: string;
  userOverride?: boolean;
};

/** The answering vendor of the column-mapping AI call, or `none` when it degraded. */
export const IMPORT_AI_PROVIDERS = [
  'gemini',
  'groq',
  'anthropic',
  'openai',
  'opencode_go',
  'none',
] as const;

export type ImportAiProvider = (typeof IMPORT_AI_PROVIDERS)[number];

export type ImportColumnMapping = {
  version: number;
  generatedAt: string;
  provider: ImportAiProvider;
  degraded: boolean;
  mappings: ImportColumnMappingEntry[];
  lastSavedAt?: string;
};

export type AiMapColumnsResult = {
  batchId: string;
  status: ImportBatchStatus;
  columnMapping: ImportColumnMapping;
  summary: {
    matched: number;
    needsReview: number;
    total: number;
  };
  degraded: boolean;
  provider: ImportAiProvider;
};

// ── Batch record ──────────────────────────────────────────────────────────────

export type ImportBatch = {
  id: string;
  status: ImportBatchStatus;
  original_file_name: string;
  row_count: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  column_mapping: ImportColumnMapping | null;
};

export type ImportBatchListResult = {
  batches: ImportBatch[];
  total: number;
  page: number;
  limit: number;
};

// ── Preview & validation ──────────────────────────────────────────────────────

export type ImportValidationSeverity = 'error' | 'warning';

export type ImportValidationError = {
  field?: string;
  code: string;
  message: string;
  severity: ImportValidationSeverity;
  /** Source cell value that failed validation. */
  value?: string | null;
};

export type ImportBatchRowPreview = {
  id: string;
  rowIndex: number;
  mappedData: Record<string, string | null>;
  validationStatus: 'valid' | 'error' | 'skipped';
  validationErrors: ImportValidationError[];
};

export type ImportPreviewSummary = {
  total: number;
  valid: number;
  error: number;
  skipped: number;
  warning: number;
};

export type ImportPreviewResult = {
  batchId: string;
  status: ImportBatchStatus;
  summary: ImportPreviewSummary;
  rows: ImportBatchRowPreview[];
};

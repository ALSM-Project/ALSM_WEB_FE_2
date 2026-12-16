import type {
  DataMigrationDataset,
  DataMigrationDatasetStatus,
  DuplicatePolicy,
  ProjectDataMigrationOverview,
  RecordFormatMode,
} from './types/dataMigration';

export const recordFormatLabels: Record<RecordFormatMode, string> = {
  AUTO: 'Auto-detect',
  FIXED_WIDTH_LINE: 'Fixed-width lines',
  FIXED_WIDTH_CONTINUOUS: 'Fixed-width stream',
  CSV: 'CSV with headers',
};

export const duplicatePolicyLabels: Record<DuplicatePolicy, string> = {
  REJECT_ON_CONFLICT: 'Reject on conflict',
  SKIP_DUPLICATES: 'Skip duplicates',
  UPSERT: 'Upsert',
};

const datasetStatusLabels: Record<DataMigrationDatasetStatus, string> = {
  UPLOADED: 'Uploaded',
  PENDING_MAPPING: 'Needs mapping',
  MAPPED: 'Mapped',
  VALIDATING: 'Validating',
  VALIDATED: 'Validated',
  QUEUED: 'Queued',
  PROCESSING: 'Processing',
  DATA_PREPARED: 'CSV ready',
  COMPLETED_WITH_REJECTIONS: 'Completed with rejections',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};

export function datasetStatusLabel(dataset: DataMigrationDataset): string {
  if (dataset.status === 'FAILED') return datasetStatusLabels.FAILED;
  if (dataset.mapping?.stale) return 'Mapping needs review';
  if (dataset.status === 'PENDING_MAPPING' && dataset.mapping) return 'Review suggestion';
  return datasetStatusLabels[dataset.status] ?? 'Status unavailable';
}

export function summarizeDatasets(datasets: DataMigrationDataset[]) {
  const status = datasets[0] && datasetStatusLabel(datasets[0]);
  const format = datasets[0]?.detectedFormat;
  const showStatusInSummary = Boolean(status && datasets.every((dataset) => datasetStatusLabel(dataset) === status))
    && status !== 'Failed' && status !== 'Completed with rejections' && status !== 'Mapping needs review';
  const showFormatInSummary = Boolean(format && datasets.every((dataset) => dataset.detectedFormat === format));
  const statusText = status === 'Needs mapping'
    ? datasets.length === 1 ? 'needs mapping' : 'need mapping'
    : status === 'Review suggestion' ? 'to review' : status?.toLowerCase();

  return {
    showStatusInSummary,
    showFormatInSummary,
    summary: [
      `${datasets.length} ${datasets.length === 1 ? 'dataset' : 'datasets'}`,
      showStatusInSummary && statusText && `${datasets.length} ${statusText}`,
      showFormatInSummary && format && recordFormatLabels[format],
    ].filter(Boolean).join(' · '),
  };
}

export function mappingBlockers(
  overview: ProjectDataMigrationOverview | null,
  format: RecordFormatMode,
  copybookId: string,
  targetTableName: string,
) {
  return {
    copybook: format !== 'CSV' && !overview?.copybooks.some((copybook) => copybook.id === copybookId),
    targetTable: !overview?.targetTables.some((table) => table.tableName === targetTableName),
  };
}

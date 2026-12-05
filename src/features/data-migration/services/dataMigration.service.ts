import { apiClient } from '@/services/api/apiClient';
import type {
  DataMigrationDataset,
  DataMigrationJob,
  DuplicatePolicy,
  FieldMappingRule,
  MaskedPreviewRow,
  PostgresTargetInput,
  ProjectDataMigrationOverview,
  ReconciliationReport,
  RecordFormatMode,
  ValidationSummary,
} from '../types/dataMigration';

export const dataMigrationService = {
  getOverview(projectId: string): Promise<ProjectDataMigrationOverview> {
    return apiClient.get<ProjectDataMigrationOverview>(`/projects/${projectId}/data-migration`);
  },

  uploadDatasets(projectId: string, files: File[]): Promise<{ datasets: DataMigrationDataset[]; ignoredEntries: string[] }> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file, file.name));
    return apiClient.post<{ datasets: DataMigrationDataset[]; ignoredEntries: string[] }>(
      `/projects/${projectId}/data-migration/datasets`,
      formData,
    );
  },

  updateMapping(
    projectId: string,
    datasetId: string,
    body: {
      copybookId: string;
      targetTableName: string;
      formatMode: RecordFormatMode;
      duplicatePolicy: DuplicatePolicy;
      allowTrimmedTrailingFiller?: boolean;
      fieldMappings?: FieldMappingRule[];
    },
  ): Promise<DataMigrationDataset> {
    return apiClient.patch<DataMigrationDataset>(
      `/projects/${projectId}/data-migration/datasets/${datasetId}/mapping`,
      body,
    );
  },

  previewDataset(
    projectId: string,
    datasetId: string,
    maxRows = 20,
  ): Promise<{ datasetId: string; fileName: string; rows: MaskedPreviewRow[]; summary: ValidationSummary }> {
    return apiClient.post(
      `/projects/${projectId}/data-migration/datasets/${datasetId}/preview`,
      { maxRows },
    );
  },

  validateDataset(
    projectId: string,
    datasetId: string,
  ): Promise<{ dataset: DataMigrationDataset; summary: ValidationSummary; previewRows: MaskedPreviewRow[] }> {
    return apiClient.post(`/projects/${projectId}/data-migration/datasets/${datasetId}/validate`, {});
  },

  triggerTransform(
    projectId: string,
    body: { datasetIds?: string[]; duplicatePolicy?: DuplicatePolicy } = {},
  ): Promise<DataMigrationJob> {
    return apiClient.post<DataMigrationJob>(`/projects/${projectId}/data-migration/transform`, body);
  },

  getJob(projectId: string, jobId: string): Promise<DataMigrationJob> {
    return apiClient.get<DataMigrationJob>(`/projects/${projectId}/data-migration/jobs/${jobId}`);
  },

  cancelJob(projectId: string, jobId: string): Promise<DataMigrationJob> {
    return apiClient.post<DataMigrationJob>(`/projects/${projectId}/data-migration/jobs/${jobId}/cancel`, {});
  },

  skipMigration(projectId: string): Promise<{ skipped: boolean; skippedAt: string }> {
    return apiClient.post(`/projects/${projectId}/data-migration/skip`, {});
  },

  deleteDataset(projectId: string, datasetId: string): Promise<{ deleted: boolean }> {
    return apiClient.delete(`/projects/${projectId}/data-migration/datasets/${datasetId}`);
  },

  downloadRejectedCsv(projectId: string, datasetId: string): Promise<Blob> {
    return apiClient.get<Blob>(`/projects/${projectId}/data-migration/datasets/${datasetId}/rejected`, {
      responseType: 'blob',
    });
  },

  importToPostgres(projectId: string, target: PostgresTargetInput) {
    return apiClient.post<{
      importedAt: string;
      results: { tableName: string; loadedRows: number; totalRowsInTable: number; conflictMode: DuplicatePolicy }[];
    }>(`/projects/${projectId}/data-migration/import`, target);
  },

  reconcilePostgres(projectId: string, target: PostgresTargetInput): Promise<ReconciliationReport> {
    return apiClient.post<ReconciliationReport>(`/projects/${projectId}/data-migration/reconcile`, target);
  },
};

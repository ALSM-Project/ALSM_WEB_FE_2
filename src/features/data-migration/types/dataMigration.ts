export type DataMigrationDatasetStatus =
  | 'UPLOADED'
  | 'PENDING_MAPPING'
  | 'MAPPED'
  | 'VALIDATING'
  | 'VALIDATED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'DATA_PREPARED'
  | 'COMPLETED_WITH_REJECTIONS'
  | 'FAILED'
  | 'CANCELLED';

export type DataMigrationJobStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'COMPLETED_WITH_REJECTIONS'
  | 'FAILED'
  | 'DEAD'
  | 'CANCELLED';

export type DuplicatePolicy = 'REJECT_ON_CONFLICT' | 'SKIP_DUPLICATES' | 'UPSERT';
export type RecordFormatMode = 'AUTO' | 'FIXED_WIDTH_LINE' | 'FIXED_WIDTH_CONTINUOUS' | 'CSV';
export type MappingConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNMAPPED';

export interface CobolFieldLayout {
  name: string;
  normalizedColumnHint: string;
  level: number;
  pic: string;
  usage: string;
  byteOffset: number;
  byteLength: number;
  signed: boolean;
  decimalScale: number;
  numeric: boolean;
  isFiller: boolean;
  sensitive: boolean;
  unsupportedReason?: string;
}

export interface CopybookLayout {
  id: string;
  name: string;
  sourceFile: string;
  recordName: string;
  recordLength: number;
  minMeaningfulLength: number;
  ddHints: string[];
  fields: CobolFieldLayout[];
  unsupportedFeatures: string[];
  fingerprint: string;
}

export interface TargetColumnSchema {
  name: string;
  sqlType: string;
  nullable: boolean;
  defaultExpr?: string;
  isPrimaryKey: boolean;
}

export interface TargetTableSchema {
  tableName: string;
  ddNames: string[];
  cobolCopybookHint: string;
  primaryKeyColumns: string[];
  columns: TargetColumnSchema[];
  dependencies: string[];
  fingerprint: string;
}

export interface FieldMappingRule {
  sourceFieldName: string;
  sourceByteOffset?: number;
  sourceByteLength?: number;
  sourcePic?: string;
  targetColumnName: string;
  targetSqlType: string;
  transform: 'STRING_TRIM' | 'STRING_RAW' | 'DECIMAL' | 'INTEGER' | 'DATE_ISO' | 'TIMESTAMP' | 'CONSTANT_DEFAULT';
  trimPadding: boolean;
  sensitive: boolean;
  nullable: boolean;
}

export interface DatasetMappingConfig {
  copybookId: string;
  copybookName: string;
  copybookFingerprint: string;
  targetTableName: string;
  targetSchemaFingerprint: string;
  confidence: MappingConfidence;
  stale: boolean;
  staleReason?: string;
  formatMode: RecordFormatMode;
  allowTrimmedTrailingFiller: boolean;
  duplicatePolicy: DuplicatePolicy;
  fieldMappings: FieldMappingRule[];
  confirmedByUserId?: string;
  confirmedAt?: string;
}

export interface ValidationIssue {
  rowNumber: number;
  fieldName?: string;
  targetColumn?: string;
  code: string;
  message: string;
  maskedValue?: string;
}

export interface ValidationSummary {
  validatedAt: string;
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  duplicateKeyCount: number;
  truncationRiskCount: number;
  encodingStatus: string;
  passed: boolean;
  issues: ValidationIssue[];
  truncatedIssueCount: number;
}

export interface MaskedPreviewRow {
  rowNumber: number;
  rawMaskedSnippet: string;
  parsedColumns: Record<string, string | null>;
  issues: string[];
}

export interface DatasetTransformArtifactSummary {
  preparedCsvRelativePath: string;
  rejectedCsvRelativePath?: string;
  reportRelativePath: string;
  sha256: string;
  preparedBytes: number;
  sourceRecords: number;
  preparedRecords: number;
  rejectedRecords: number;
  skippedDuplicateRecords: number;
  conflictMode: DuplicatePolicy;
  transformedAt: string;
}

export interface DataMigrationDataset {
  id: string;
  organizationId: string;
  projectId: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  status: DataMigrationDatasetStatus;
  detectedFormat: RecordFormatMode;
  detectedLineLength?: number;
  estimatedRecordCount: number;
  mapping?: DatasetMappingConfig;
  validation?: ValidationSummary;
  transformArtifact?: DatasetTransformArtifactSummary;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataMigrationJob {
  id: string;
  projectId: string;
  datasetIds: string[];
  status: DataMigrationJobStatus;
  progressPct: number;
  sourceRecordCount: number;
  preparedRecordCount: number;
  rejectedRecordCount: number;
  duplicatePolicy: DuplicatePolicy;
  manifestRelativePath?: string;
  errorCode?: string;
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

export interface ImportManifest {
  version: string;
  projectId: string;
  projectName: string;
  generatedAt: string;
  importOrder: string[];
  tables: {
    tableName: string;
    datasetId: string;
    sourceFileName: string;
    csvRelativePath: string;
    sha256: string;
    primaryKeyColumns: string[];
    columns: string[];
    sourceRecords: number;
    preparedRecords: number;
    rejectedRecords: number;
    conflictMode: DuplicatePolicy;
  }[];
}

export interface ReconciliationReport {
  projectId: string;
  reconciledAt: string;
  overallStatus: 'PASSED' | 'FAILED';
  tables: {
    tableName: string;
    expectedPreparedRows: number;
    actualPostgresRows: number;
    rejectedRows: number;
    primaryKeyMin?: string | null;
    primaryKeyMax?: string | null;
    numericTotals?: Record<string, { csvSum: string; postgresSum: string; matched: boolean }>;
    status: 'MATCHED' | 'MISMATCH' | 'MISSING_TABLE' | 'ERROR';
    notes?: string;
  }[];
}

export type ProjectMigrationOverallState =
  | 'NO_DATA'
  | 'SKIPPED'
  | 'PENDING_MAPPING'
  | 'READY_TO_TRANSFORM'
  | 'TRANSFORMING'
  | 'DATA_PREPARED'
  | 'FAILED';

export interface ProjectDataMigrationOverview {
  projectId: string;
  conversionType: string;
  skipped: boolean;
  skippedAt?: string;
  isTrial: boolean;
  trialRestrictions: {
    previewOnly: boolean;
    maxDatasetBytes: number;
    maxPreviewRows: number;
    exportAndImportDisabled: boolean;
  };
  overallState: ProjectMigrationOverallState;
  copybooks: CopybookLayout[];
  targetTables: TargetTableSchema[];
  datasets: DataMigrationDataset[];
  jobs: DataMigrationJob[];
  manifest?: ImportManifest;
  lastReconciliationReport?: ReconciliationReport;
}

export interface PostgresTargetInput {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
  conflictMode?: DuplicatePolicy;
}

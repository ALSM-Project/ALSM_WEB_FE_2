export interface Partner {
  id: string;
  name: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  domain?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  engagementType?: string;
  projectCount: number;
  activeConversionCount?: number;
  completedExportCount?: number;
  latestActivity?: string;
  createdAt: string;
  updatedAt: string;
}

export type ConversionType = 'BMS_DSPF_TO_FRONTEND' | 'BMS_DSPF_TO_REACT' | 'COBOL_TO_JAVA';
export type ProjectOverallStatus = 'DRAFT' | 'SUBMITTED' | 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'READY_FOR_EXPORT';
export type ItemConversionStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'DEAD_LETTER' | 'READY_FOR_EXPORT';
export type FindingSeverity = 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type FindingStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'NOT_APPLICABLE';

export interface PartnerProject {
  id: string;
  name: string;
  description?: string;
  partnerId: string;
  partnerName: string;
  partnerContactEmail?: string;
  organizationId: string;
  conversionType: ConversionType;
  targetFramework: string;
  status: ProjectOverallStatus;
  screensTotal: number;
  screensCompleted: number;
  programsTotal: number;
  programsCompleted: number;
  lastUpdated: string;
  createdAt: string;
  assignedTeamLeadId?: string;
  assignedTeamLeadName?: string;
  /** Resolved server-side from the live user record. */
  assignedTeamLeadStatus?: 'ACTIVE' | 'INACTIVE' | 'UNAVAILABLE';
  assignedStaffId?: string;
  assignedStaffName?: string;
  /** The Team Lead's briefing written when the project was allocated. */
  staffAssignmentNote?: string;
  isExported?: boolean;
  exportedBundleName?: string;
  exportedAt?: string;
  isDemo?: boolean;
  contractNumber?: string;
  contractId?: string;
  serviceType?: 'SELF_SERVICE' | 'MANAGED';
  currentStage?: string;
  stageIndex?: number;
  progressPct?: number;
  submittedAt?: string;
  submittedBy?: string;
  businessRequirements?: string;
  adminReviewNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  teamLeadAssignedBy?: string;
  teamLeadAssignedByName?: string;
  teamLeadAssignedAt?: string;
  teamLeadAssignmentNote?: string;
  teamLeadAssignmentStatus?: string;
  files?: Array<{
    fileId: string;
    originalName: string;
    fileSize: number;
    mimeType?: string;
    category?: string;
    storageKey?: string;
    uploadedAt?: string;
  }>;
  acceptance?: {
    accepted: boolean;
    acceptedBy?: string;
    acceptedByName?: string;
    acceptedAt?: string;
    notes?: string;
  };
}

export interface PartnerConversionItem {
  id: string;
  projectId: string;
  name: string;
  type: 'SCREEN' | 'PROGRAM';
  sourceFile: string;
  sourceCode?: string;
  status: ItemConversionStatus;
  validationStatus: 'PENDING' | 'PASSED' | 'WARNINGS' | 'FAILED';
  progress?: number;
  attemptCount?: number;
  maxAttempts?: number;
  errorMessage?: string;
  safeErrorMessage?: string;
  updatedAt: string;
  generatedCode?: Record<string, string>;
  previewUrl?: string;
  /** Why the last "Run All" did not queue this item (e.g. missing copybooks). */
  lastSkipReason?: string;
}

export interface ValidationFinding {
  id: string;
  severity: FindingSeverity;
  title: string;
  fieldOrMethod?: string;
  explanation: string;
  isAiAssisted?: boolean;
  status: FindingStatus;
  ruleCode?: string;
}

export interface FieldMappingRule {
  id?: string;
  sourceField: string;
  targetProperty: string;
  dataType: string;
  transformRule?: string;
}

export interface ExportBundleInfo {
  id: string;
  projectId: string;
  projectName: string;
  partnerId: string;
  partnerName: string;
  partnerContactEmail: string;
  conversionType: ConversionType;
  packageName: string;
  format: 'ZIP';
  screensIncluded: number;
  programsIncluded: number;
  totalItems: number;
  excludedItems?: Array<{ name: string; reason: string }>;
  exportedAt: string;
  downloadUrl?: string;
  notificationStatus: ExportNotificationStatus;
  /** Why the partner email did not go out (user-safe text from the server). */
  notificationError?: string;
  customNotes?: string;
  fileSizeBytes?: number;
}

export type ExportNotificationStatus = 'PENDING' | 'QUEUED' | 'SENT' | 'FAILED';

/** UC-48 packaging options sent to the backend. */
export interface PartnerExportOptions {
  /** Empty means every screen/program of the project. */
  selectedScreenIds: string[];
  includeTypeScript: boolean;
  includeUnitTests: boolean;
  includeDocumentation: boolean;
  includeMigratedData?: boolean;
}

/** What the server will package, before anything is released. */
export interface PartnerExportPreview {
  packageName: string;
  targetFramework: 'React 19' | 'Spring Boot 3.3';
  screensIncluded: number;
  programsIncluded: number;
  excludedItems: Array<{ name: string; reason: string }>;
  totalFiles: number;
  estimatedSizeKb: number;
}

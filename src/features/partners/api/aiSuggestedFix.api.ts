import { apiClient } from '@/services/api/apiClient';
import type { ValidationFinding } from '../types/validation';

export type AiFixSuggestionStatus =
  | 'PENDING_REVIEW'
  | 'VALIDATED'
  | 'VALIDATION_FAILED'
  | 'APPROVED_APPLIED'
  | 'REJECTED'
  | 'STALE';

export interface AiFixSuggestion {
  id: string;
  organizationId: string;
  projectId: string;
  conversionJobId: string;
  validationRunId: string;
  findingId: string;
  targetFilePath: string;
  artifactSha256: string;
  originalContent: string;
  proposedContent: string;
  originalSnippet: string;
  proposedSnippet: string;
  explanation: string;
  patchSummary: string;
  provider: string;
  model: string;
  redactionCount: number;
  minimizedSourceChars: number;
  minimizedTargetChars: number;
  originalTargetChars: number;
  status: AiFixSuggestionStatus;
  validationReport?: {
    passed: boolean;
    issueCount: number;
    diagnostics: string[];
    checkedAt: string;
  };
  buildReport?: {
    passed: boolean;
    compiler: string;
    diagnostics: string[];
    checkedAt: string;
  };
  previousResultReference?: string;
  appliedResultReference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ValidationRunSummary {
  stale?: boolean;
  waitReason?: 'AI_QUOTA' | 'TENANT_CAPACITY';
  executionOutcome?: 'AI_COMPLETED' | 'HEURISTIC_FALLBACK' | 'HEURISTIC_ONLY';
  id: string;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  findingCount: number;
  failureCode?: string;
  failureMessage?: string;
  createdAt: string;
}

export const aiSuggestedFixApi = {
  listValidationRuns(projectId: string, conversionJobId: string): Promise<ValidationRunSummary[]> {
    return apiClient.get<ValidationRunSummary[]>(
      `/projects/${encodeURIComponent(projectId)}/conversions/${encodeURIComponent(conversionJobId)}/validation-runs`,
    );
  },

  triggerValidationRun(
    projectId: string,
    conversionJobId: string,
    targetFilePath?: string,
  ): Promise<ValidationRunSummary> {
    return apiClient.post<ValidationRunSummary>(
      `/projects/${encodeURIComponent(projectId)}/conversions/${encodeURIComponent(conversionJobId)}/validation-runs`,
      targetFilePath ? { targetFilePath } : {},
    );
  },

  getValidationRun(projectId: string, validationRunId: string): Promise<ValidationRunSummary> {
    return apiClient.get<ValidationRunSummary>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}`,
    );
  },

  listFindings(projectId: string, validationRunId: string): Promise<ValidationFinding[]> {
    return apiClient.get<ValidationFinding[]>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/findings`,
    );
  },

  listAiSuggestions(
    projectId: string,
    validationRunId: string,
    findingId: string,
  ): Promise<AiFixSuggestion[]> {
    return apiClient.get<AiFixSuggestion[]>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/findings/${encodeURIComponent(findingId)}/ai-suggestions`,
    );
  },

  generateAiSuggestion(
    projectId: string,
    validationRunId: string,
    findingId: string,
    instruction?: string,
  ): Promise<AiFixSuggestion> {
    return apiClient.post<AiFixSuggestion>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/findings/${encodeURIComponent(findingId)}/ai-suggestions`,
      instruction ? { instruction } : {},
    );
  },

  validateAiSuggestion(
    projectId: string,
    validationRunId: string,
    suggestionId: string,
  ): Promise<AiFixSuggestion> {
    return apiClient.post<AiFixSuggestion>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/ai-suggestions/${encodeURIComponent(suggestionId)}/validate`,
      {},
    );
  },

  applyAiSuggestion(
    projectId: string,
    validationRunId: string,
    suggestionId: string,
    confirmApply: boolean,
    reviewNote?: string,
  ): Promise<AiFixSuggestion> {
    return apiClient.post<AiFixSuggestion>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/ai-suggestions/${encodeURIComponent(suggestionId)}/apply`,
      { confirmApply, ...(reviewNote ? { reviewNote } : {}) },
    );
  },

  rejectAiSuggestion(
    projectId: string,
    validationRunId: string,
    suggestionId: string,
    reviewNote?: string,
  ): Promise<AiFixSuggestion> {
    return apiClient.post<AiFixSuggestion>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/ai-suggestions/${encodeURIComponent(suggestionId)}/reject`,
      reviewNote ? { reviewNote } : {},
    );
  },

  rollbackAiSuggestion(
    projectId: string,
    validationRunId: string,
    suggestionId: string,
  ): Promise<AiFixSuggestion> {
    return apiClient.post<AiFixSuggestion>(
      `/projects/${encodeURIComponent(projectId)}/validation-runs/${encodeURIComponent(validationRunId)}/ai-suggestions/${encodeURIComponent(suggestionId)}/rollback`,
      {},
    );
  },
};

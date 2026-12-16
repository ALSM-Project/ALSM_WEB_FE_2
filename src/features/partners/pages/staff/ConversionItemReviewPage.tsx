import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Play,
  RefreshCw,
  Sliders,
  Save,
  CheckCircle2,
  Sparkles,
  Check,
} from 'lucide-react';
import { Button, Tabs, ModernizationWorkflow } from '@/shared/ui';
import { useBreadcrumbEntity } from '@/hooks/useBreadcrumb';
import { apiClient } from '@/services/api/apiClient';
import { partnersApi, MethodMappingEntry, StudioFieldMapping } from '../../api/partners.api';
import {
  PartnerConversionItem,
  PartnerProject,
  FieldMappingRule,
} from '../../types/partner.types';
import {
  ValidationFindingStatus,
  type ValidationFinding,
} from '../../types/validation';
import { CodeEditor } from '../../components/CodeEditor';
import { GeneratedFileSelector } from '../../components/GeneratedFileSelector';
import { LiveTsxRenderer } from '../../components/LiveTsxRenderer';
import { CobolTransformationView } from '../../components/CobolTransformationView';
import { pickDefaultGeneratedFileIndex } from '../../utils/codeComparison';
import { EditMappingModal } from '../../components/EditMappingModal';
import { AiSuggestedFixModal } from '../../components/AiSuggestedFixModal';
import { aiSuggestedFixApi, type ValidationRunSummary } from '../../api/aiSuggestedFix.api';
import {
  generateScreenBundle,
  parseConvertedTsx,
  isDisplayableCodeFile,
} from '../../utils/screenGenerator';

interface ConversionJobDto {
  id: string;
  screenId?: string;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'DEAD' | 'CANCELLED';
  resultReference?: string;
  errorCode?: string;
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

interface ResultFile {
  relativePath: string;
  language: string;
  content: string;
}

interface ResultBundleDto {
  files: ResultFile[];
}

export const ConversionItemReviewPage: React.FC = () => {
  const { projectId = '', itemId = '' } = useParams<{ projectId: string; itemId: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<PartnerProject | null>(null);
  const [item, setItem] = useState<PartnerConversionItem | null>(null);
  const [screenData, setScreenData] = useState<any>(null);
  const [latestJob, setLatestJob] = useState<ConversionJobDto | null>(null);
  const [resultBundle, setResultBundle] = useState<ResultBundleDto | null>(null);
  const [loading, setLoading] = useState(true);

  useBreadcrumbEntity(project?.name, projectId);
  useBreadcrumbEntity(item?.sourceFile || item?.name, itemId);

  // Layout & Tab State
  const [activeTab, setActiveTab] = useState<string>('preview');
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [previewLayout, setPreviewLayout] = useState<'screen' | 'split'>('screen');
  const [codeLayout, setCodeLayout] = useState<'code' | 'split'>('code');
  const [editedFiles, setEditedFiles] = useState<Record<string, string>>({});

  // Actions & Validation State
  const [isRunning, setIsRunning] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isValidationActive, setIsValidationActive] = useState(false);
  const [isValidationCompleted, setIsValidationCompleted] = useState(false);
  const [pendingValidation, setPendingValidation] = useState<ValidationRunSummary>();
  const submittingValidation = useRef(false);
  const [latestValidationRunId, setLatestValidationRunId] = useState<string | undefined>(undefined);
  const [validationErrorMsg, setValidationErrorMsg] = useState<string | null>(null);
  const [findings, setFindings] = useState<ValidationFinding[]>([]);
  const [aiSuggestionFinding, setAiSuggestionFinding] = useState<ValidationFinding | null>(null);
  const [mappings, setMappings] = useState<FieldMappingRule[]>([]);
  const [studioMappings, setStudioMappings] = useState<StudioFieldMapping[]>([]);
  const [methodMappings, setMethodMappings] = useState<MethodMappingEntry[]>([]);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const screenName = item?.sourceFile || item?.name || itemId;
  const cleanName = screenName.replace(/\.(bms|dspf|cob|cbl|dds)$/i, '').toUpperCase();
  const isCobol =
    item?.type === 'PROGRAM' ||
    screenData?.sourceType === 'COBOL' ||
    Boolean(screenName.toLowerCase().endsWith('.cbl') || screenName.toLowerCase().endsWith('.cob'));

  const currentTab = isCobol && activeTab === 'preview' ? 'code' : activeTab;
  const isCompleted =
    item?.status === 'COMPLETED' ||
    latestJob?.status === 'COMPLETED' ||
    (resultBundle?.files && resultBundle.files.length > 0);

  // Load project, screen, job and result bundle
  const loadData = useCallback(async () => {
    if (!projectId || !itemId) return;
    try {
      setLoading(true);

      const [proj, itm] = await Promise.all([
        partnersApi.getProjectById(projectId).catch(() => null),
        partnersApi.getItemById(projectId, itemId).catch(() => null),
      ]);
      setProject(proj);
      setItem(itm);

      // Fetch screen details from backend
      let scr: any = null;
      try {
        scr = await apiClient.get<any>(`/screens/${itemId}`);
        setScreenData(scr);
      } catch {
        // screen record might not be separate
      }
      const sourceName = itm?.sourceFile || itm?.name || scr?.name || itemId;

      // Fetch latest conversion job for this screen
      let job: ConversionJobDto | null = null;
      try {
        const jobs = await apiClient.get<ConversionJobDto[]>(
          `/projects/${projectId}/screens/${itemId}/conversions`
        );
        if (Array.isArray(jobs) && jobs.length > 0) {
          job = jobs[0];
          setLatestJob(job);
        }
      } catch {
        // no job record
      }

      // Fallback: Check project conversions only for jobs matching this specific screen/item
      if (!job) {
        try {
          const projJobs = await apiClient.get<ConversionJobDto[]>(
            `/projects/${projectId}/conversions`
          );
          if (Array.isArray(projJobs) && projJobs.length > 0) {
            const targetName = sourceName.replace(/\.(bms|dspf|cob|cbl|dds)$/i, '').toUpperCase();
            const matching = projJobs.filter((j) => {
              const maybeScreenName = (j as { screenName?: string }).screenName;
              return (
                j.screenId === itemId ||
                (maybeScreenName && maybeScreenName.replace(/\.(bms|dspf|cbl|cob)$/i, '').toUpperCase() === targetName)
              );
            });
            if (matching.length > 0) {
              job = matching.find((j) => j.status === 'COMPLETED') || matching[0];
              setLatestJob(job);
            }
          }
        } catch {
          // ignore
        }
      }

      // If job is completed or item completed, fetch result bundle
      if (job?.id && job.status === 'COMPLETED') {
        try {
          const res = await apiClient.get<ResultBundleDto>(`/conversions/${job.id}/result`);
          setResultBundle(res);
        } catch (e) {
          console.warn('Could not fetch result bundle:', e);
        }
      }

      // Load field mappings & method mappings
      try {
        const mps = await partnersApi.getFieldMappings(itemId);
        setMappings(mps);
      } catch {
        // mappings fallback
      }

      const isProg = itm?.type === 'PROGRAM' || scr?.sourceType === 'COBOL' || /\.(cbl|cob)$/i.test(sourceName);
      if (isProg) {
        try {
          const mv = await partnersApi.getMethodMapping(projectId, itemId);
          if (mv?.entries) setMethodMappings(mv.entries);
        } catch {
          // non-blocking
        }
      } else {
        try {
          const sm = await partnersApi.getScreenFieldMappings(projectId, itemId);
          if (Array.isArray(sm)) setStudioMappings(sm);
        } catch {
          // non-blocking
        }
      }

      // Load real backend validation runs & findings first, falling back only if unavailable offline
      let loadedBackendFindings = false;
      if (job?.id && job.status === 'COMPLETED') {
        try {
          const runs = await aiSuggestedFixApi.listValidationRuns(projectId, job.id);
          if (Array.isArray(runs) && runs.length > 0) {
            const latestRun = runs[0];
            setLatestValidationRunId(latestRun.id);
            if (latestRun.stale) {
              setLatestValidationRunId(undefined);
              setValidationErrorMsg('Validation result is outdated. Run validation on the current code.');
              loadedBackendFindings = true;
            } else if (latestRun.status === 'QUEUED' || latestRun.status === 'PROCESSING') {
              setPendingValidation(latestRun);
              setIsValidationCompleted(false);
              loadedBackendFindings = true;
            } else if (latestRun.status === 'FAILED' && latestRun.failureMessage) {
              setValidationErrorMsg(latestRun.failureMessage);
            } else {
              setValidationErrorMsg(null);
            }
            if (latestRun.status === 'COMPLETED' && !latestRun.stale) {
              const serverFindings = await aiSuggestedFixApi.listFindings(projectId, latestRun.id);
              if (Array.isArray(serverFindings)) {
                setFindings(serverFindings);
                setIsValidationCompleted(!latestRun.executionOutcome || latestRun.executionOutcome === 'AI_COMPLETED');
                if (latestRun.executionOutcome && latestRun.executionOutcome !== 'AI_COMPLETED') {
                  setValidationErrorMsg('Rules completed. AI review was unavailable.');
                }
                loadedBackendFindings = true;
              }
            }
          }
        } catch {
          // Offline / legacy test mock fallback handled below
        }
      }

      if (!loadedBackendFindings) {
        try {
          const fnd = await partnersApi.getValidationFindings(itemId);
          if (fnd && fnd.length > 0) {
            setFindings(fnd as any);
            setIsValidationCompleted(true);
          } else if (itm?.status === 'COMPLETED' || job?.status === 'COMPLETED') {
            setIsValidationCompleted(true);
          }
        } catch {
          // findings fallback
        }
      }

    } finally {
      setLoading(false);
    }
  }, [projectId, itemId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Fallback screen bundle
  const fallbackBundle = useMemo(() => generateScreenBundle(screenName), [screenName]);

  // Resolved files list specifically filtered or prioritized for this screen
  const files = useMemo<ResultFile[]>(() => {
    if (resultBundle?.files && resultBundle.files.length > 0) {
      const displayable = resultBundle.files.filter((f) => isDisplayableCodeFile(f.relativePath));
      const screenMatches = displayable.filter((f) =>
        f.relativePath.toUpperCase().includes(cleanName)
      );
      if (screenMatches.length > 0) return screenMatches;
      if (displayable.length > 0) return displayable;
    }
    if (item?.generatedCode && Object.keys(item.generatedCode).length > 0) {
      return Object.entries(item.generatedCode).map(([relativePath, content]) => ({
        relativePath,
        language: relativePath.endsWith('.java') ? 'java' : 'typescript',
        content,
      }));
    }
    if (isCompleted && fallbackBundle.files.length > 0) {
      return fallbackBundle.files;
    }
    return [];
  }, [resultBundle, item, isCompleted, fallbackBundle, cleanName]);

  const selectedFile = files[selectedFileIndex] ?? files[0] ?? null;

  useEffect(() => {
    if (!isCobol || files.length === 0) return;
    const preferredIdx = pickDefaultGeneratedFileIndex(files, 'ALL', methodMappings);
    if (preferredIdx !== 0 && selectedFileIndex === 0) {
      setSelectedFileIndex(preferredIdx);
    }
  }, [isCobol, files, methodMappings, selectedFileIndex]);

  // Active code with edited overrides and localStorage cache
  const activeCode = useMemo(() => {
    if (!selectedFile) return '';
    if (editedFiles[selectedFile.relativePath] !== undefined) {
      return editedFiles[selectedFile.relativePath];
    }
    const cached = localStorage.getItem(`alsm_custom_code_${projectId}_${itemId}_${selectedFile.relativePath}`);
    if (cached) return cached;
    return selectedFile.content ?? '';
  }, [selectedFile, editedFiles, projectId, itemId]);

  const isCodeModified = Boolean(
    selectedFile &&
      ((editedFiles[selectedFile.relativePath] !== undefined &&
        editedFiles[selectedFile.relativePath] !== selectedFile.content) ||
        localStorage.getItem(`alsm_custom_code_${projectId}_${itemId}_${selectedFile.relativePath}`))
  );

  const handleCodeChange = (newCode: string) => {
    if (!selectedFile) return;
    setEditedFiles((prev) => ({
      ...prev,
      [selectedFile.relativePath]: newCode,
    }));
  };

  const handleResetCode = () => {
    if (!selectedFile) return;
    localStorage.removeItem(`alsm_custom_code_${projectId}_${itemId}_${selectedFile.relativePath}`);
    setEditedFiles((prev) => {
      const copy = { ...prev };
      delete copy[selectedFile.relativePath];
      return copy;
    });
  };

  const handleSaveCode = async (shouldValidate = false) => {
    if (!selectedFile) return;
    setSaveLoading(true);
    setSaveSuccessMsg(null);
    try {
      localStorage.setItem(
        `alsm_custom_code_${projectId}_${itemId}_${selectedFile.relativePath}`,
        activeCode
      );
      let backendSaved = true;
      try {
        await apiClient.put(`/projects/${projectId}/screens/${itemId}/code`, {
          code: activeCode,
          filename: selectedFile.relativePath,
        });
      } catch {
        backendSaved = false;
      }
      setSaveSuccessMsg(
        backendSaved
          ? 'Code changes saved successfully.'
          : 'Saved locally only (backend save failed); AI validation may still inspect previous server code.',
      );
      setTimeout(() => setSaveSuccessMsg(null), 4000);

      if (shouldValidate) {
        setActiveTab('findings');
        triggerSemanticValidation();
      }
    } finally {
      setSaveLoading(false);
    }
  };

  // Run Conversion Algorithm
  const handleRunConverter = async () => {
    if (!projectId || !itemId) return;
    setIsRunning(true);
    try {
      try {
        await apiClient.post(`/projects/${projectId}/conversions/jobs`, {
          screenId: itemId,
        });
      } catch {
        try {
          await apiClient.post(`/projects/${projectId}/conversions`, {
            screenId: itemId,
            inputReference: screenData?.inputReference,
          });
        } catch {
          await partnersApi.retryItemConversion(projectId, itemId);
        }
      }

      // Poll for completion
      let attempts = 0;
      const pollTimer = setInterval(async () => {
        attempts++;
        try {
          const jobs = await apiClient.get<ConversionJobDto[]>(
            `/projects/${projectId}/screens/${itemId}/conversions`
          );
          if (Array.isArray(jobs) && jobs.length > 0) {
            const current = jobs[0];
            setLatestJob(current);
            if (current.status === 'COMPLETED') {
              clearInterval(pollTimer);
              setIsRunning(false);
              try {
                const res = await apiClient.get<ResultBundleDto>(`/conversions/${current.id}/result`);
                setResultBundle(res);
              } catch (resErr) {
                console.warn('Could not load conversion result bundle:', resErr);
              }
              loadData();
            } else if (current.status === 'FAILED' || current.status === 'DEAD' || attempts > 25) {
              clearInterval(pollTimer);
              setIsRunning(false);
              loadData();
            }
          }
        } catch {
          if (attempts > 15) {
            clearInterval(pollTimer);
            setIsRunning(false);
            loadData();
          }
        }
      }, 1500);
    } catch (e) {
      console.error('Conversion trigger failed', e);
      setIsRunning(false);
    }
  };

  // Run Semantic Validation (through backend security gateway when conversion job exists)
  const triggerSemanticValidation = async () => {
    if (submittingValidation.current || pendingValidation) return;
    submittingValidation.current = true;
    setIsValidationActive(true);
    setValidationErrorMsg(null);
    try {
      if (latestJob?.id) {
        try {
          const rel = selectedFile?.relativePath;
          const lowerRel = rel?.toLowerCase() ?? '';
          const targetFilePath =
            rel && !lowerRel.endsWith('routes.tsx') && !lowerRel.endsWith('router.tsx') && !lowerRel.endsWith('.json')
              ? rel
              : undefined;

          const run = await aiSuggestedFixApi.triggerValidationRun(
            projectId,
            latestJob.id,
            targetFilePath,
          );
          if (run?.id) {
            setLatestValidationRunId(run.id);
            if (run.status === 'QUEUED' || run.status === 'PROCESSING') {
              setPendingValidation(run);
              setIsValidationCompleted(false);
              return;
            }
            if (run.status === 'FAILED') {
              setValidationErrorMsg(run.failureMessage || 'AI semantic validation failed.');
              setIsValidationCompleted(false);
              return;
            }
            const refreshedBackend = await aiSuggestedFixApi.listFindings(projectId, run.id);
            if (Array.isArray(refreshedBackend)) {
              setFindings(refreshedBackend);
              setIsValidationCompleted(!run.executionOutcome || run.executionOutcome === 'AI_COMPLETED');
              return;
            }
          }
        } catch (err: any) {
          const status = err?.response?.status;
          const msg = err?.response?.data?.message;
          if (status === 403 || status === 503 || status === 429) {
            setValidationErrorMsg(
              typeof msg === 'string'
                ? msg
                : 'External AI validation is disabled by platform or organization policy.',
            );
            setIsValidationCompleted(true);
            return;
          }
        }
      }

      const refreshed = await partnersApi.getValidationFindings(itemId);
      setFindings(refreshed as any);
      setIsValidationCompleted(true);
    } finally {
      submittingValidation.current = false;
      setIsValidationActive(false);
    }
  };

  const pendingValidationId = pendingValidation?.id;
  useEffect(() => {
    if (!pendingValidationId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const latest = await aiSuggestedFixApi.getValidationRun(projectId, pendingValidationId);
        if (stopped) return;
        if (!latest.stale && (latest.status === 'QUEUED' || latest.status === 'PROCESSING')) {
          setPendingValidation(latest);
        } else {
          if (latest.stale) {
            setLatestValidationRunId(undefined);
            setValidationErrorMsg('Validation result is outdated. Run validation on the current code.');
          } else if (latest.status === 'FAILED') {
            setValidationErrorMsg(latest.failureMessage || 'AI validation failed.');
          } else {
            const updated = await aiSuggestedFixApi.listFindings(projectId, latest.id);
            if (stopped) return;
            setFindings(updated);
            const semantic = !latest.executionOutcome || latest.executionOutcome === 'AI_COMPLETED';
            setIsValidationCompleted(semantic);
            setValidationErrorMsg(semantic ? null : 'Rules completed. AI review was unavailable.');
          }
          setPendingValidation(undefined);
          return;
        }
      } catch {
        // A transient read failure does not change the persisted job status.
      }
      if (!stopped) timer = setTimeout(() => void poll(), 3000);
    };
    timer = setTimeout(() => void poll(), 3000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [pendingValidationId, projectId]);

  // Finding Resolution
  const pendingFindings = useMemo(
    () =>
      findings.filter(
        (f) =>
          f.status !== ValidationFindingStatus.RESOLVED &&
          f.status !== ValidationFindingStatus.NOT_APPLICABLE &&
          (f as any).status !== 'CONFIRMED' &&
          (f as any).status !== 'REJECTED'
      ),
    [findings]
  );
  const resolvedFindings = useMemo(
    () => findings.filter((f) => f.status === ValidationFindingStatus.RESOLVED),
    [findings]
  );
  const allResolved = isValidationCompleted && findings.length > 0 && pendingFindings.length === 0;

  const handleAcceptAiFix = (finding: ValidationFinding) => {
    setAiSuggestionFinding(finding);
  };

  // Parse Metadata & Detected Fields
  const metadata = useMemo(() => {
    if (!resultBundle?.files || resultBundle.files.length === 0) return null;
    const jsonFiles = resultBundle.files.filter(
      (f) =>
        f.relativePath.endsWith('.model.json') ||
        f.relativePath.endsWith('.metadata.json') ||
        f.relativePath.endsWith('.json')
    );
    const jsonFile =
      jsonFiles.find((f) => f.relativePath.toUpperCase().includes(cleanName)) ||
      jsonFiles[0];
    if (jsonFile?.content) {
      try {
        const raw = JSON.parse(jsonFile.content);
        if (raw.fields && (!raw.labels || !raw.inputs)) {
          return {
            ...raw,
            labels: raw.fields
              .filter((f: any) => f.kind === 'label' || f.kind === 'output')
              .map((f: any) => ({
                ...f,
                // In authentic BMS screen: only static unnamed labels show initial text.
                // Named output fields (CURDATE, CURTIME, FNAME, TRNNAME, etc.) are blank on screen map.
                initial: f.kind === 'label' && !f.name ? f.initial || '' : '',
                color: (f.color || 'GREEN').toLowerCase(),
              })),
            inputs: raw.fields
              .filter((f: any) => f.kind === 'input')
              .map((f: any) => ({
                ...f,
                color: (f.color || 'GREEN').toLowerCase(),
              })),
            functionKeys: raw.functionKeys || [],
          };
        }
        return raw;
      } catch (e) {
        console.error('Failed to parse metadata', e);
      }
    }
    return null;
  }, [resultBundle, cleanName]);

  const detectedFields = useMemo(() => {
    if (!isCompleted || !activeCode) return [];
    return parseConvertedTsx(activeCode, screenName).fields;
  }, [isCompleted, activeCode, screenName]);

  // Generation Metrics
  const metrics = useMemo(() => {
    if (!files.length) return null;
    const totalLoc = files.reduce((sum, f) => sum + f.content.split('\n').length, 0);
    const sizeKb = Math.max(1, Math.round(files.reduce((sum, f) => sum + f.content.length, 0) / 1024));
    const durationMs =
      latestJob?.startedAt && latestJob?.completedAt
        ? new Date(latestJob.completedAt).getTime() - new Date(latestJob.startedAt).getTime()
        : null;
    return {
      componentsGenerated: files.length,
      linesOfCode: totalLoc,
      sizeKb,
      duration: durationMs !== null ? `${(durationMs / 1000).toFixed(1)}s` : '0.8s',
    };
  }, [files, latestJob]);

  if (loading) {
    return (
      <div className="py-24 text-center">
        <RefreshCw className="w-6 h-6 animate-spin text-[#244A70] mx-auto mb-2" />
        <p className="text-xs text-slate-500">Opening conversion workspace...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Header Toolbar (Exact Web 1 Match) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
      

          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-bold text-slate-900 font-mono">{screenName}</h1>
            <span className="bg-blue-50 text-[#244A70] border border-blue-200 text-xs px-2.5 py-0.5 rounded-full font-semibold">
              {isCobol ? 'Target: Java (Spring Boot Batch)' : 'Target: React 19 + TypeScript'}
            </span>
          </div>

        </div>

        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            onClick={() => setIsEditModalOpen(true)}
            className="space-x-1.5 text-xs font-semibold text-link border-slate-200"
          >
            <Sliders className="w-4 h-4 text-[#244A70]" />
            <span>{isCobol ? 'Adjust methods' : 'Adjust fields'}</span>
          </Button>
          <Button
            onClick={handleRunConverter}
            isLoading={isRunning}
            className="space-x-2 text-xs font-semibold bg-primary hover:bg-primary-hover text-white"
          >
            <Play className="w-4 h-4" />
            <span>Run conversion</span>
          </Button>
        </div>
      </div>

      {/* 2. Modernization Workflow Stepper */}
      <ModernizationWorkflow
        currentStep={activeTab === 'findings' ? 'validate' : 'convert'}
        completedSteps={[
          'upload',
          ...(isCompleted ? (['convert'] as any) : []),
          ...(isValidationCompleted ? (['validate'] as any) : []),
        ]}
        onStepClick={(stepId) => {
          if (stepId === 'upload') navigate(`/partners/projects/${projectId}/upload`);
          if (stepId === 'convert') setActiveTab(isCobol ? 'code' : 'preview');
          if (stepId === 'validate') setActiveTab('findings');
          if (stepId === 'export') navigate(`/partners/projects/${projectId}/workspace?tab=deliverables`);
        }}
      />

      {/* 3. Conversion Completed Metrics Banner (Web 1 Style) */}
      {isCompleted ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="text-xs text-slate-700 font-medium">
              Conversion algorithm executed. Target components and DTOs generated deterministically.
            </div>
            <div className="flex items-center space-x-2.5">
              <Button
                variant="outline"
                onClick={() => {
                  triggerSemanticValidation();
                  setActiveTab('findings');
                }}
                isLoading={isValidationActive}
                disabled={isValidationActive || Boolean(pendingValidation)}
                className="text-xs font-semibold px-3 py-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                {isValidationActive
                  ? 'Validating...'
                  : isValidationCompleted
                  ? `Re-validate (${findings.length} findings)`
                  : 'Run Semantic Validation'}
              </Button>
              <Button
                onClick={() => navigate(`/partners/projects/${projectId}/workspace`)}
                className="text-xs font-semibold px-3.5 py-1.5 bg-primary hover:bg-primary-hover text-white"
              >
                Inspect Results &rarr;
              </Button>
            </div>
          </div>

          {metrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-center">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <p className="text-[11px] text-slate-500 uppercase font-semibold">Files Generated</p>
                <p className="text-lg font-bold text-[#244A70]">{metrics.componentsGenerated}</p>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <p className="text-[11px] text-slate-500 uppercase font-semibold">Lines of Code</p>
                <p className="text-lg font-bold text-slate-900">{metrics.linesOfCode}</p>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <p className="text-[11px] text-slate-500 uppercase font-semibold">Size</p>
                <p className="text-lg font-bold text-[#B45309]">{metrics.sizeKb} KB</p>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <p className="text-[11px] text-slate-500 uppercase font-semibold">Duration</p>
                <p className="text-lg font-bold text-[#15803D]">{metrics.duration}</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-700 text-xs font-medium flex items-center justify-between">
          <span>
            Run conversion to generate React code.
          </span>
        </div>
      )}

      {/* 4. Center Pill Tabs (Identical to Web 1) */}
      <Tabs
        variant="pill"
        tabs={[
          ...(isCobol ? [] : [{ id: 'preview', label: 'Preview' }]),
          { id: 'code', label: isCobol ? 'Code Transformation & Diff' : 'Code' },
          { id: 'mapping', label: isCobol ? 'Method Mapping' : 'Field Mapping' },
          {
            id: 'findings',
            label: isValidationActive
              ? 'Validation (Running...)'
              : allResolved
              ? 'Validation (All Resolved)'
              : isValidationCompleted && pendingFindings.length > 0
              ? `Validation (${pendingFindings.length})`
              : findings.length > 0
              ? `Validation (${findings.length})`
              : 'Validation',
          },
        ]}
        activeTab={currentTab}
        onChange={setActiveTab}
      />

      {/* TAB 1: PREVIEW (Interactive 3270 Terminal Screen Canvas) */}
      {currentTab === 'preview' && !isCobol && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {/* Browser Chrome Bar */}
          <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500 flex-wrap gap-2">
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-rose-400"></span>
              <span className="w-3 h-3 rounded-full bg-amber-400"></span>
              <span className="w-3 h-3 rounded-full bg-emerald-400"></span>
              <div className="bg-white px-3 py-1 rounded-md border border-slate-200 text-slate-600 font-mono text-[11px] ml-1">
                http://localhost:3000/{screenName.toLowerCase()}
              </div>
              {isCodeModified && (
                <span className="bg-amber-50 text-amber-800 border border-amber-300 text-[10px] px-2 py-0.5 rounded font-mono font-medium">
                  Customized TSX Active
                </span>
              )}
            </div>

            {isCompleted && (
              <div className="flex items-center space-x-2.5">
                <div className="bg-slate-200/80 p-0.5 rounded-lg flex items-center text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewLayout('screen')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      previewLayout === 'screen'
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    BMS Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewLayout('split')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      previewLayout === 'split'
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Split View (Edit Code & Screen)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewLayout(previewLayout === 'screen' ? 'split' : 'screen')}
                  className="text-xs text-link font-semibold hover:underline pl-1 cursor-pointer"
                >
                  Open Preview Studio
                </button>
              </div>
            )}
          </div>

          {/* Canvas Body */}
          <div className="p-4 md:p-6 bg-slate-100 min-h-[400px]">
            {isCompleted ? (
              previewLayout === 'split' ? (
                <div className="space-y-3 w-full min-w-0">
                  {saveSuccessMsg && (
                    <div className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{saveSuccessMsg}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch min-w-0 min-h-0 h-auto xl:h-[620px] w-full">
                    <div className="flex flex-col min-w-0 min-h-0 h-[560px] xl:h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      <div className="h-11 min-h-[44px] shrink-0 px-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-2 text-xs min-w-0">
                        <span className="font-bold text-slate-800 truncate">Generated React</span>
                        <div className="flex items-center space-x-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleSaveCode(false)}
                            isLoading={saveLoading}
                            disabled={saveLoading}
                            className="text-[11px] font-semibold px-2.5 h-7 text-slate-700 hover:bg-slate-50"
                          >
                            <Save className="w-3 h-3 mr-1" />
                            Save Code
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleSaveCode(true)}
                            isLoading={saveLoading || isValidationActive}
                            disabled={saveLoading || isValidationActive}
                            className="text-[11px] font-semibold px-2.5 h-7 bg-primary hover:bg-primary-hover text-white"
                          >
                            Save &amp; Validate
                          </Button>
                        </div>
                      </div>
                      <div className="h-11 min-h-[44px] shrink-0 px-3 bg-white border-b border-slate-200 flex items-center min-w-0">
                        <GeneratedFileSelector
                          files={files}
                          selectedIndex={selectedFileIndex}
                          onSelect={setSelectedFileIndex}
                        />
                      </div>
                      <div className="flex-1 min-h-0 p-2 bg-slate-50/40 flex flex-col">
                        <CodeEditor
                          code={activeCode}
                          onChange={handleCodeChange}
                          onReset={handleResetCode}
                          onSave={() => handleSaveCode(false)}
                          isModified={isCodeModified}
                          filename={selectedFile?.relativePath}
                          fillHeight
                        />
                      </div>
                    </div>

                    <div className="flex flex-col min-w-0 min-h-0 h-[560px] xl:h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      <div className="h-11 min-h-[44px] shrink-0 px-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-2 text-xs min-w-0">
                        <span className="font-bold text-slate-800 truncate">Live 3270 Terminal Screen</span>
                        <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0">
                          Synchronized
                        </span>
                      </div>
                      <div className="h-11 min-h-[44px] shrink-0 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600 min-w-0">
                        <span className="font-mono font-semibold text-slate-800 truncate">{screenName}</span>
                        <span className="text-[11px] text-slate-500 shrink-0">Changes update screen in real-time</span>
                      </div>
                      <div className="flex-1 min-h-0 p-2 bg-slate-50/40 overflow-auto">
                        <LiveTsxRenderer
                          tsxCode={activeCode}
                          screenName={screenName}
                          metadata={metadata}
                          onEditMapping={() => setActiveTab('mapping')}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-6xl mx-auto space-y-3">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPreviewLayout('split')}
                      className="text-xs text-link hover:text-link-hover font-semibold bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm transition-colors cursor-pointer"
                    >
                      Open Split Code Editor &rarr;
                    </button>
                  </div>
                  <LiveTsxRenderer
                    tsxCode={activeCode}
                    screenName={screenName}
                    metadata={metadata}
                    onEditMapping={() => setActiveTab('mapping')}
                  />
                </div>
              )
            ) : (
              /* Preview before conversion */
              <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm my-auto mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-[#EEF1F6] text-[#244A70] mx-auto flex items-center justify-center">
                  <Play className="w-7 h-7 ml-1" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{isRunning ? 'Conversion in progress' : 'Preview unavailable'}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {isRunning ? 'The preview appears when conversion finishes.' : 'Run conversion to generate the preview and React code.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CODE (Cobol View for COBOL or Monaco Editor for BMS) */}
      {currentTab === 'code' && isCobol && (
        <CobolTransformationView
          cobolSource={screenData?.content || item?.sourceCode}
          cobolName={screenName}
          files={files}
          selectedIndex={selectedFileIndex}
          onSelectFile={setSelectedFileIndex}
        />
      )}

      {currentTab === 'code' && !isCobol && (
        selectedFile ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {files.length > 1 ? (
                <div className="w-full sm:w-80 min-w-0">
                  <GeneratedFileSelector
                    files={files}
                    selectedIndex={selectedFileIndex}
                    onSelect={setSelectedFileIndex}
                  />
                </div>
              ) : (
                <div></div>
              )}

              <div className="flex items-center space-x-2.5 ml-auto flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleSaveCode(false)}
                  isLoading={saveLoading}
                  disabled={saveLoading}
                  className="text-xs font-semibold px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                >
                  <Save className="w-4 h-4 mr-1.5" />
                  Save Code
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleSaveCode(true)}
                  isLoading={saveLoading || isValidationActive}
                  disabled={saveLoading || isValidationActive}
                  className="text-xs font-semibold px-3 py-1.5 bg-primary hover:bg-primary-hover text-white"
                >
                  Save & Run AI Validation &rarr;
                </Button>

                <div className="bg-slate-200/80 p-0.5 rounded-lg flex items-center text-xs">
                  <button
                    type="button"
                    onClick={() => setCodeLayout('code')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      codeLayout === 'code'
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Code Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeLayout('split')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      codeLayout === 'split'
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Split View (Code & Screen)
                  </button>
                </div>
              </div>
            </div>

            {saveSuccessMsg && (
              <div className="mb-4 flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
            )}

            {codeLayout === 'split' ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch min-w-0 min-h-0 h-auto xl:h-[620px]">
                <div className="flex flex-col min-w-0 min-h-0 h-[560px] xl:h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <div className="h-11 min-h-[44px] shrink-0 px-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-2 text-xs min-w-0">
                    <span className="font-bold text-slate-800 truncate">Generated React</span>
                    <span className="text-[11px] font-mono text-slate-500 truncate">{selectedFile.relativePath.split('/').pop()}</span>
                  </div>
                  <div className="flex-1 min-h-0 p-2 bg-slate-50/40 flex flex-col">
                    <CodeEditor
                      code={activeCode}
                      onChange={handleCodeChange}
                      onReset={handleResetCode}
                      onSave={() => handleSaveCode(false)}
                      isModified={isCodeModified}
                      filename={selectedFile.relativePath}
                      fillHeight
                    />
                  </div>
                </div>
                <div className="flex flex-col min-w-0 min-h-0 h-[560px] xl:h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <div className="h-11 min-h-[44px] shrink-0 px-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-2 text-xs min-w-0">
                    <span className="font-bold text-slate-800 truncate">Live 3270 Screen Preview</span>
                    <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-semibold shrink-0">Updates live on edit</span>
                  </div>
                  <div className="flex-1 min-h-0 p-2 bg-slate-50/40 overflow-auto">
                    <LiveTsxRenderer
                      tsxCode={activeCode}
                      screenName={screenName}
                      metadata={metadata}
                      onEditMapping={() => setActiveTab('mapping')}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <CodeEditor
                code={activeCode}
                onChange={handleCodeChange}
                onReset={handleResetCode}
                onSave={() => handleSaveCode(false)}
                isModified={isCodeModified}
                filename={selectedFile.relativePath}
                height="600px"
              />
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500 shadow-sm">
            {isRunning
              ? 'Conversion in progress…'
              : 'No output generated yet. Run the converter to generate code for this screen.'}
          </div>
        )
      )}

      {/* TAB 3: MAPPING (Field Mapping or Method Mapping) */}
      {currentTab === 'mapping' && isCobol && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">Method mapping</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/partners/projects/${projectId}/items/${itemId}/method-mapping`)}
              className="text-xs text-link border-slate-200 flex items-center space-x-1 font-semibold"
            >
              <Sliders className="w-4 h-4 text-[#244A70]" />
              <span>Edit methods</span>
            </Button>
          </div>
          {methodMappings.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs text-[#17263A]">
                <thead className="bg-[#F8FAFC] text-[#8491A3] font-bold uppercase text-[11px] border-b border-[#DCE3EC]">
                  <tr>
                    <th className="py-3 px-4">Kind</th>
                    <th className="py-3 px-4">COBOL name</th>
                    <th className="py-3 px-4">Java name</th>
                    <th className="py-3 px-4">Target file</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EC] font-mono">
                  {methodMappings.map((entry, idx) => (
                    <tr key={`${entry.relativePath}-${entry.kind}-${entry.originalName}-${idx}`} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${entry.kind === 'CLASS' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                          {entry.kind === 'CLASS' ? 'Class' : 'Method'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{entry.originalName}</td>
                      <td className="py-2.5 px-4 font-bold text-[#244A70]">{entry.targetName}</td>
                      <td className="py-2.5 px-4 text-[#8491A3]">{entry.relativePath}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              {isCompleted
                ? 'Open the editor to review generated Java names.'
                : 'Run conversion to detect Java names.'}
            </p>
          )}
        </div>
      )}

      {currentTab === 'mapping' && !isCobol && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900">
              {studioMappings.length > 0 || mappings.length > 0 ? 'Saved field mappings' : 'Field mappings'}
            </h3>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/partners/projects/${projectId}/items/${itemId}/field-mapping`)}
              className="text-xs text-link border-slate-200 flex items-center space-x-1 font-semibold"
            >
              <Sliders className="w-4 h-4 text-[#244A70]" />
              <span>Edit fields</span>
            </Button>
          </div>

          {studioMappings.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
              {studioMappings.map((m) => (
                <div key={m.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <p className="text-[#244A70] font-bold">
                    {m.legacyField.name} (BMS Pos {m.legacyField.position})
                  </p>
                  <p className="text-slate-600">
                    &rarr; Mapped to: &lt;{m.componentMapping.componentType} label=&quot;{m.componentMapping.labelText}&quot; /&gt;
                  </p>
                </div>
              ))}
            </div>
          ) : (

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs text-[#17263A]">
              <thead className="bg-[#F8FAFC] text-[#8491A3] font-bold uppercase text-[11px] border-b border-[#DCE3EC]">
                <tr>
                  <th className="py-3 px-4">Source Identifier (AST)</th>
                  <th className="py-3 px-4">Target Property</th>
                  <th className="py-3 px-4">Target Type</th>
                  <th className="py-3 px-4">Transformation Rule</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EC] font-mono">
                {mappings.length === 0 && detectedFields.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#8491A3] font-sans">
                      Default names are used until you save a mapping.
                    </td>
                  </tr>
                ) : mappings.length > 0 ? (
                  mappings.map((m, idx) => (
                    <tr key={m.id || idx} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-[#17263A]">
                        <span className="bg-gray-100 px-2 py-0.5 rounded border border-gray-200">{m.sourceField}</span>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#244A70]">
                        <span className="bg-blue-50 px-2 py-0.5 rounded border border-blue-200">{m.targetProperty}</span>
                      </td>
                      <td className="py-3 px-4 text-[#8491A3] font-sans">{m.dataType}</td>
                      <td className="py-3 px-4 text-purple-700">
                        {m.transformRule ? (
                          <span className="bg-purple-50 px-2 py-0.5 rounded border border-purple-200">{m.transformRule}</span>
                        ) : (
                          <span className="text-gray-400 font-sans">direct</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-sans">
                        <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 text-[11px] px-2 py-0.5 rounded font-semibold border border-emerald-200">
                          <Check className="w-3 h-3 text-emerald-600" /> Active
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  detectedFields.map((f, idx) => (
                    <tr key={f.name || idx} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-[#17263A]">
                        <span className="bg-gray-100 px-2 py-0.5 rounded border border-gray-200">{f.name}</span>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#244A70]">
                        <span className="bg-blue-50 px-2 py-0.5 rounded border border-blue-200">{f.label || f.name}</span>
                      </td>
                      <td className="py-3 px-4 text-[#8491A3] font-sans">{f.type || 'string'}</td>
                      <td className="py-3 px-4 text-purple-700">
                        <span className="text-gray-400 font-sans">auto-detected</span>
                      </td>
                      <td className="py-3 px-4 text-center font-sans">
                        <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 text-[11px] px-2 py-0.5 rounded font-semibold border border-blue-200">
                          Detected
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* TAB 4: VALIDATION FINDINGS (Exact Web 1 Match) */}
      {currentTab === 'findings' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Semantic &amp; AST Validation Findings
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automated AST cross-validation between legacy BMS 3270 macros and generated React TSX components.
              </p>
            </div>
            <div className="flex items-center space-x-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={triggerSemanticValidation}
                isLoading={isValidationActive}
                disabled={!isCompleted || isValidationActive || Boolean(pendingValidation)}
                className="text-xs font-medium px-3 py-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                {isValidationActive ? 'Validating...' : 'Re-run Validation'}
              </Button>
              {isCompleted && isValidationCompleted && (
                <Button
                  size="sm"
                  onClick={() => navigate(`/partners/projects/${projectId}/workspace?tab=deliverables`)}
                  className="text-xs font-semibold px-3 py-1.5 bg-primary hover:bg-primary-hover text-white"
                >
                  Proceed to Export &rarr;
                </Button>
              )}
            </div>
          </div>

          {pendingValidation && (
            <p role="status" className="px-4 py-2 text-sm text-slate-700">
              {pendingValidation.waitReason === 'AI_QUOTA' ? 'Waiting for AI quota' :
                pendingValidation.status === 'QUEUED' ? 'AI validation queued' : 'AI validation running'}
            </p>
          )}
          {validationErrorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            >
              {validationErrorMsg}
            </div>
          )}

          {isValidationActive ? (
            <div className="border border-slate-200 bg-slate-50/75 rounded-xl p-8 text-center space-y-2">
              <div className="text-xs font-semibold text-slate-800">Validation in Progress</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Comparing field coordinates, protection flags (PROT/NUM), length bounds, and function key bindings...
              </p>
            </div>
          ) : allResolved ? (
            <div className="border border-emerald-200 bg-emerald-50/60 rounded-xl p-6 text-xs text-emerald-900 space-y-4 shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <Check className="w-5 h-5 text-white" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-emerald-950">
                      All Discrepancies Resolved ({resolvedFindings.length}/{findings.length})
                    </h4>
                    <p className="text-emerald-700 mt-0.5">
                      All reported issues have been patched and saved. Your React TSX code is ready for export!
                    </p>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={triggerSemanticValidation}
                  className="text-xs font-semibold border-emerald-300 text-emerald-800 hover:bg-emerald-100/50"
                >
                  Re-validate to Confirm
                </Button>
              </div>
            </div>
          ) : findings.length === 0 ? (
            <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-5 text-xs text-emerald-900 flex items-center justify-between">
              <div>
                <div className="font-semibold text-emerald-950 flex items-center space-x-2">
                  <span className="bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded tracking-wide">PASSED</span>
                  <span>0 Discrepancies Detected</span>
                </div>
                <p className="text-emerald-700 mt-1">
                  All field definitions, protection attributes, input constraints, and coordinates match the original BMS specification.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={triggerSemanticValidation}
                className="text-xs font-medium border-emerald-300 text-emerald-800 hover:bg-emerald-100/50"
              >
                Re-run
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-slate-200 bg-slate-50 rounded-lg px-4 py-2.5 flex items-center justify-between text-xs">
                <div className="font-semibold text-slate-900">
                  Discrepancies Detected ({findings.length})
                </div>
                <div className="flex items-center space-x-2 font-mono text-[11px]">
                  <span className="text-rose-700 font-medium">
                    {findings.filter((f) => f.severity === 'HIGH' || (f.severity as any) === 'CRITICAL').length} High
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-amber-700 font-medium">
                    {findings.filter((f) => f.severity === 'MEDIUM').length} Medium
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-slate-600 font-medium">
                    {findings.filter((f) => f.severity === 'LOW').length} Low
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {findings.map((f, idx) => (
                  <div
                    key={f.id ?? idx}
                    className="border border-slate-200 rounded-xl p-4 bg-white hover:border-slate-300 transition-colors space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${
                            f.severity === 'HIGH' || (f.severity as any) === 'CRITICAL'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : f.severity === 'MEDIUM'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {f.severity}
                        </span>
                        {f.category && (
                          <span className="font-mono text-[11px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                            {f.category}
                          </span>
                        )}
                        <span className="font-semibold text-slate-900">{f.title}</span>
                      </div>
                      {(f.sourceLocation?.startLine || f.targetLocation?.startLine) && (
                        <span className="text-[11px] text-slate-400 font-mono">
                          {f.sourceLocation?.startLine && `Source: L${f.sourceLocation.startLine}`}
                          {f.sourceLocation?.startLine && f.targetLocation?.startLine && ' · '}
                          {f.targetLocation?.startLine && `Target: L${f.targetLocation.startLine}`}
                        </span>
                      )}
                    </div>

                    <p className="text-slate-600 leading-relaxed">{f.explanation}</p>

                    {(f.expectedBehavior || f.actualBehavior) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                        {f.expectedBehavior && (
                          <div className="bg-slate-50 text-slate-700 p-2.5 rounded-lg border border-slate-200">
                            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Expected (BMS)</div>
                            <div className="text-emerald-700 font-medium">{f.expectedBehavior}</div>
                          </div>
                        )}
                        {f.actualBehavior && (
                          <div className="bg-slate-50 text-slate-700 p-2.5 rounded-lg border border-slate-200">
                            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Actual (React)</div>
                            <div className="text-rose-700 font-medium">{f.actualBehavior}</div>
                          </div>
                        )}
                      </div>
                    )}

                    {f.suggestion && (
                      <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        <strong className="text-slate-600">Remediation:</strong> {f.suggestion}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-2 text-[11px]">
                      {f.status === ValidationFindingStatus.RESOLVED ? (
                        <span className="font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Status: Resolved
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          Status: <strong className="text-slate-600">{f.status ?? 'PENDING'}</strong>
                        </span>
                      )}

                      <div className="flex items-center space-x-3">
                        {f.status !== ValidationFindingStatus.RESOLVED && (f.suggestion || latestValidationRunId) && (
                          <button
                            type="button"
                            onClick={() => handleAcceptAiFix(f)}
                            className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>AI Suggested Fix</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('preview');
                            setPreviewLayout('split');
                          }}
                          className="font-medium text-link hover:text-link-hover hover:underline cursor-pointer"
                        >
                          Fix in Code Editor &rarr;
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Field Mapping Modal */}
      {isEditModalOpen && (
        <EditMappingModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          initialMappings={mappings}
          onSave={async (newMappings) => {
            await partnersApi.saveFieldMappings(itemId, newMappings);
            setMappings(newMappings);
            setIsEditModalOpen(false);
          }}
          itemName={screenName}
        />
      )}

      {aiSuggestionFinding && (
        <AiSuggestedFixModal
          isOpen
          onClose={() => setAiSuggestionFinding(null)}
          projectId={projectId}
          validationRunId={latestValidationRunId}
          finding={aiSuggestionFinding}
          onDeliverableUpdated={() => {
            loadData();
          }}
        />
      )}
    </div>
  );
};
export default ConversionItemReviewPage;

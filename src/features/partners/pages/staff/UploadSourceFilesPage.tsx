import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileCode,
  ArrowLeft,
  CheckCircle2,
  Trash2,
  RefreshCw,
  ArrowRight,
  AlertCircle,
  FolderUp,
} from 'lucide-react';
import { Button, ModernizationWorkflow } from '@/shared/ui';
import { useBreadcrumbEntity } from '@/hooks/useBreadcrumb';
import { partnersApi, type SourceUploadResult } from '../../api/partners.api';
import { PartnerProject } from '../../types/partner.types';
import {
  QueuedFileKind,
  acceptAttribute,
  acceptedLabel,
  classifyFile,
  formatFileSize,
  validateIncomingFile,
} from '../../utils/uploadValidation';
import {
  newClientId,
  runResilientBatchUpload,
  type ResilientFileStatus,
  type UploadSessionState,
} from '../../utils/resilientUpload';

interface WebkitFileSystemEntry {
  isFile: boolean;
  isDirectory: boolean;
  file: (success: (file: File) => void, error?: () => void) => void;
  createReader: () => {
    readEntries: (success: (entries: WebkitFileSystemEntry[]) => void, error?: () => void) => void;
  };
}

async function extractFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
  const files: File[] = [];
  const items = dataTransfer.items;
  if (items && items.length > 0 && typeof (items[0] as unknown as { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry === 'function') {
    const entries: WebkitFileSystemEntry[] = [];
    for (let i = 0; i < items.length; i++) {
      const entry = (items[i] as unknown as { webkitGetAsEntry: () => WebkitFileSystemEntry | null }).webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
    const readEntry = async (entry: WebkitFileSystemEntry): Promise<void> => {
      if (entry.isFile) {
        await new Promise<void>((resolve) => {
          entry.file(
            (file: File) => {
              files.push(file);
              resolve();
            },
            () => resolve(),
          );
        });
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const readBatch = async (): Promise<void> => {
          const batch: WebkitFileSystemEntry[] = await new Promise((resolve) => {
            reader.readEntries(
              (results) => resolve(results),
              () => resolve([]),
            );
          });
          if (batch.length > 0) {
            for (const child of batch) {
              await readEntry(child);
            }
            await readBatch();
          }
        };
        await readBatch();
      }
    };
    for (const entry of entries) {
      await readEntry(entry);
    }
    return files;
  }
  return Array.from(dataTransfer.files);
}

/** How long the success message stays visible before moving to the workspace. */
export const UPLOAD_REDIRECT_DELAY_MS = 1200;

type QueuedFileStatus =
  | 'READY'
  | 'QUEUED'
  | 'UPLOADING'
  | 'UPLOADED'
  | 'RETRYING'
  | 'PROCESSING'
  | 'DONE'
  | 'ERROR'
  | 'UPLOAD_FAILED'
  | 'PARSE_FAILED'
  | 'CANCELLED';

interface QueuedFile {
  id: string;
  clientFileId: string;
  file: File;
  name: string;
  size: number;
  type: QueuedFileKind;
  status: QueuedFileStatus;
  progress: number;
  error?: string;
}

const CONVERSION_TYPE_LABEL: Record<PartnerProject['conversionType'], string> = {
  BMS_DSPF_TO_FRONTEND: 'BMS/DSPF → React',
  BMS_DSPF_TO_REACT: 'BMS/DSPF → React',
  COBOL_TO_JAVA: 'COBOL → Java',
};

const STATUS_LABEL: Record<QueuedFileStatus, string> = {
  READY: 'Ready',
  QUEUED: 'Queued',
  UPLOADING: 'Uploading',
  UPLOADED: 'Uploaded',
  RETRYING: 'Retrying',
  PROCESSING: 'Processing',
  DONE: 'Done',
  ERROR: 'Error',
  UPLOAD_FAILED: 'Upload failed',
  PARSE_FAILED: 'Parse failed',
  CANCELLED: 'Cancelled',
};

/** A server rejection that names a file ("File "X.bms" is empty...") marks only that file. */
function blamedFileIds(message: string, pending: QueuedFile[]): Set<string> {
  const lowered = message.toLowerCase();
  const named = pending.filter((f) => lowered.includes(f.name.toLowerCase()));
  return new Set((named.length > 0 ? named : pending).map((f) => f.id));
}

export const UploadSourceFilesPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<PartnerProject | null>(null);
  useBreadcrumbEntity(project?.name, projectId);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [overallProgress, setOverallProgress] = useState(0);
  const [rejections, setRejections] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<SourceUploadResult | null>(null);
  const [backgroundSession, setBackgroundSession] = useState<UploadSessionState | null>(null);
  const idCounter = useRef(0);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!projectId) return;
    if (typeof partnersApi.getActiveUploadSession === 'function') {
      partnersApi.getActiveUploadSession(projectId).then((s) => {
        if (s) setBackgroundSession(s);
      }).catch(() => {});
    }
    partnersApi
      .getProjectById(projectId)
      .then((p) => {
        setProject(p);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [projectId]);

  useEffect(() => {
    if (!projectId || !backgroundSession?.sessionId) return;
    if (backgroundSession.status !== 'PROCESSING' && backgroundSession.status !== 'UPLOADING') return;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const next = await partnersApi.getUploadSession(projectId, backgroundSession.sessionId);
        if (!cancelled) setBackgroundSession(next);
      } catch {
        // retry on next interval
      }
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [projectId, backgroundSession?.sessionId, backgroundSession?.status]);

  useEffect(() => () => clearTimeout(redirectTimer.current), []);

  const locked = uploading || result !== null;

  const addFilesToQueue = (fileList: FileList | File[] | null, isFromFolderOrDrop = false) => {
    if (!fileList || !project || locked) return;
    const rawFiles = Array.from(fileList);
    const rejected: string[] = [];
    const accepted: QueuedFile[] = [];
    const names = files.map((f) => f.name.toLowerCase());
    const seenInBatch = new Set<string>();

    // When uploading from a folder or drop, filter to supported source files first and ignore irrelevant files (.gitignore, docs, images)
    const validExtensions = project.conversionType === 'COBOL_TO_JAVA'
      ? ['.cbl', '.cob', '.cpy', '.zip']
      : ['.bms', '.dspf', '.zip'];

    const filteredFiles = isFromFolderOrDrop
      ? rawFiles.filter((f) => validExtensions.some((ext) => f.name.toLowerCase().endsWith(ext)))
      : rawFiles;

    // If source files exist, filter out redundant nested zip files
    const hasUncompressedSource = filteredFiles.some((f) => !f.name.toLowerCase().endsWith('.zip'));
    const candidateFiles = hasUncompressedSource
      ? filteredFiles.filter((f) => !f.name.toLowerCase().endsWith('.zip'))
      : filteredFiles;

    for (const file of candidateFiles) {
      const lowerName = file.name.toLowerCase();
      if (isFromFolderOrDrop && seenInBatch.has(lowerName)) {
        // Skip duplicate basename across subfolders gracefully
        continue;
      }

      const rejection = validateIncomingFile(file, project.conversionType, [
        ...names,
        ...accepted.map((a) => a.name),
      ]);
      if (rejection) {
        if (!isFromFolderOrDrop) {
          rejected.push(rejection.message);
        }
        continue;
      }
      seenInBatch.add(lowerName);
      idCounter.current += 1;
      accepted.push({
        id: `file-${idCounter.current}`,
        clientFileId: newClientId(),
        file,
        name: file.name,
        size: file.size,
        type: classifyFile(file.name, project.conversionType),
        status: 'READY',
        progress: 0,
      });
    }

    if (isFromFolderOrDrop && accepted.length === 0 && rawFiles.length > 0) {
      rejected.push(`No valid source files (${validExtensions.join(', ')}) found in the selected folder.`);
    }

    setRejections(rejected);
    setSubmitError(null);
    if (accepted.length > 0) setFiles((prev) => [...prev, ...accepted]);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    try {
      const extractedFiles = await extractFilesFromDataTransfer(e.dataTransfer);
      if (extractedFiles.length > 0) {
        addFilesToQueue(extractedFiles, true);
        return;
      }
    } catch {
      // fallback
    }
    if (e.dataTransfer.files.length) {
      addFilesToQueue(Array.from(e.dataTransfer.files), true);
    }
  };

  const handleFolderSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length > 0) {
      addFilesToQueue(picked, true);
    }
  };

  const handleRemoveFile = (id: string) => {
    if (locked) return;
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleClearAll = () => {
    if (locked) return;
    setFiles([]);
    setRejections([]);
    setSubmitError(null);
  };

  const handleCancelRemainingUploads = () => {
    uploadAbortRef.current?.abort();
  };

  const handleUploadAndProceed = async () => {
    // Guard against a second click/Enter while a request is already in flight.
    if (!projectId || locked) return;
    const pending = files.filter(
      (f) =>
        f.status === 'READY' ||
        f.status === 'QUEUED' ||
        f.status === 'ERROR' ||
        f.status === 'UPLOAD_FAILED' ||
        f.status === 'PARSE_FAILED' ||
        f.status === 'CANCELLED',
    );
    if (pending.length === 0) return;

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    const clientToFileId = new Map(pending.map((f) => [f.clientFileId, f.id]));
    const pendingIds = new Set(pending.map((f) => f.id));

    setUploading(true);
    setSubmitError(null);
    setOverallProgress(0);
    setFiles((prev) =>
      prev.map((f) =>
        pendingIds.has(f.id) ? { ...f, status: 'UPLOADING', progress: 0, error: undefined } : f,
      ),
    );

    const registeredAll = new Set<string>();
    const ignoredAll = new Set<string>();

    try {
      const outcome = await runResilientBatchUpload({
        items: pending.map((f) => ({ clientFileId: f.clientFileId, file: f.file })),
        signal: controller.signal,
        createSession:
          typeof partnersApi.createUploadSession === 'function'
            ? (items) =>
                partnersApi.createUploadSession(
                  projectId,
                  items.map((i) => ({
                    clientFileId: i.clientFileId,
                    fileName: i.file.name,
                    relativePath: (i.file as any).webkitRelativePath || i.file.name,
                    sizeBytes: i.file.size,
                  })),
                )
            : undefined,
        getSession:
          typeof partnersApi.getUploadSession === 'function'
            ? (sid) => partnersApi.getUploadSession(projectId, sid)
            : undefined,
        finalizeSession:
          typeof partnersApi.finalizeUploadSession === 'function'
            ? (sid) => partnersApi.finalizeUploadSession(projectId, sid)
            : undefined,
        cancelSession:
          typeof partnersApi.cancelUploadSession === 'function'
            ? (sid) => partnersApi.cancelUploadSession(projectId, sid)
            : undefined,
        uploadBatch: ({ batch, sessionId, deferDependencyAnalysis, signal, onBatchProgress }) =>
          partnersApi.uploadSourceFiles(
            projectId,
            batch.items.map((i) => i.file),
            onBatchProgress,
            {
              sessionId,
              batchId: batch.batchId,
              idempotencyKey: batch.idempotencyKey,
              deferDependencyAnalysis,
              signal,
            },
          ),
        onFileStateChange: (clientIds, status: ResilientFileStatus, progress, errorMessage) => {
          const mappedIds = new Set(
            clientIds.map((cid) => clientToFileId.get(cid)).filter(Boolean) as string[],
          );
          const uiStatus: QueuedFileStatus = status === 'COMPLETED' ? 'DONE' : status;
          setFiles((prev) =>
            prev.map((f) =>
              mappedIds.has(f.id)
                ? {
                    ...f,
                    status: uiStatus,
                    progress: progress ?? f.progress,
                    error: errorMessage,
                  }
                : f,
            ),
          );
        },
        onOverallProgress: setOverallProgress,
        onBackgroundSessionUpdate: (session) => {
          setBackgroundSession(session);
        },
        onBatchSucceeded: (batchRes) => {
          batchRes.registered?.forEach((r) => registeredAll.add(r));
          batchRes.ignoredEntries?.forEach((i) => ignoredAll.add(i));
        },
      });

      if (outcome.failedIds.length > 0 && outcome.firstError) {
        const message =
          outcome.firstError instanceof Error
            ? outcome.firstError.message
            : 'The upload failed. Please try again.';
        const failedPending = pending.filter((p) => outcome.failedIds.includes(p.clientFileId));
        const blamed = blamedFileIds(message, failedPending);
        setFiles((prev) =>
          prev.map((f) => {
            if (!failedPending.some((p) => p.id === f.id)) return f;
            return blamed.has(f.id)
              ? {
                  ...f,
                  status: f.status === 'PARSE_FAILED' ? 'ERROR' : f.status,
                  progress: 0,
                  error: message,
                }
              : { ...f, status: 'READY', progress: 0, error: undefined };
          }),
        );
        setSubmitError(message);
      } else if (outcome.cancelledIds.length > 0) {
        setSubmitError(
          `Upload cancelled (${outcome.succeededIds.length} uploaded, ${outcome.cancelledIds.length} cancelled).`,
        );
      } else {
        setOverallProgress(100);
        setResult({
          registered: Array.from(registeredAll),
          ignoredEntries: Array.from(ignoredAll),
        });
        redirectTimer.current = setTimeout(
          () => navigate(`/partners/projects/${projectId}/workspace`),
          UPLOAD_REDIRECT_DELAY_MS,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The upload failed. Please try again.';
      const blamed = blamedFileIds(message, pending);
      setFiles((prev) =>
        prev.map((f) => {
          if (!pendingIds.has(f.id)) return f;
          return blamed.has(f.id)
            ? { ...f, status: 'ERROR', progress: 0, error: message }
            : { ...f, status: 'READY', progress: 0, error: undefined };
        }),
      );
      setSubmitError(message);
    } finally {
      uploadAbortRef.current = null;
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <RefreshCw className="w-6 h-6 animate-spin text-[#244A70] mx-auto mb-2" />
        <p className="text-xs text-[#8491A3]">Loading project details...</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-[#DCE3EC]">
        <h3 className="text-sm font-bold text-[#17263A]">Project Not Found</h3>
        <Button variant="outline" size="sm" onClick={() => navigate('/partners')} className="mt-4">
          Return to Partners
        </Button>
      </div>
    );
  }

  const queuedCount = files.filter((f) => f.status !== 'DONE' && f.status !== 'UPLOADED').length;
  const hasUploadable = files.some(
    (f) =>
      f.status === 'READY' ||
      f.status === 'QUEUED' ||
      f.status === 'ERROR' ||
      f.status === 'UPLOAD_FAILED' ||
      f.status === 'PARSE_FAILED' ||
      f.status === 'CANCELLED',
  );

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#17263A] tracking-tight">Upload source files</h1>
          
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate(`/partners/projects/${project.id}`)}
          className="text-xs self-start sm:self-auto shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> View project
        </Button>
      </div>

      {/* Project context */}
      <dl
        aria-label="Project details"
        className="grid grid-cols-2 lg:grid-cols-3 gap-3 rounded-xl border border-[#DCE3EC] bg-white p-4 shadow-2xs text-xs"
      >
        <div>
          <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8491A3]">Project</dt>
          <dd className="mt-0.5 font-semibold text-[#17263A]">{project.name}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8491A3]">Partner</dt>
          <dd className="mt-0.5 font-semibold text-[#17263A]">
            {project.partnerName}
            <span className="ml-1.5 font-mono text-[10px] font-normal text-[#8491A3]">
              ({project.partnerId})
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8491A3]">
            Conversion type
          </dt>
          <dd className="mt-0.5 font-semibold text-[#17263A]">
            {CONVERSION_TYPE_LABEL[project.conversionType] || 'BMS/DSPF → React'}
          </dd>
        </div>
      </dl>

      {/* Modernization Workflow Stepper */}
      <ModernizationWorkflow
        currentStep="upload"
        completedSteps={[]}
        onStepClick={(stepId) => {
          if (stepId === 'convert') navigate(`/partners/projects/${project.id}/workspace`);
        }}
      />

      {/* Drag & Drop Area */}
      <div
        data-testid="drop-zone"
        onClick={(e) => {
          if (locked) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest?.('button') || target?.closest?.('label')) {
            return;
          }
          const fileInput = document.querySelector<HTMLInputElement>('input[data-testid="file-input"]');
          fileInput?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!locked) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`p-8 rounded-xl border-2 border-dashed transition-all text-center cursor-pointer ${
          isDragging
            ? 'border-[#244A70] bg-blue-50/70'
            : 'border-[#DCE3EC] bg-white hover:border-[#244A70]/50'
        } ${locked ? 'opacity-60' : ''}`}
      >
        <UploadCloud className="w-12 h-12 text-[#244A70] mx-auto mb-3" />
        <h3 className="text-sm font-bold text-[#17263A]">
          {project.conversionType === 'COBOL_TO_JAVA' ? 'COBOL sources' : 'Screen maps'}
        </h3>
        <p className="text-xs text-[#8491A3] max-w-md mx-auto mt-1 mb-4">
          Drop files, a folder or a ZIP here.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <label className="inline-block">
            <input
              data-testid="file-input"
              type="file"
              multiple
              accept={acceptAttribute(project.conversionType)}
              disabled={locked}
              onChange={(e) => {
                addFilesToQueue(e.target.files);
                // Allow picking the same file again after removing it.
                e.target.value = '';
              }}
              className="sr-only peer"
            />
            <span className="px-4 py-2 bg-[#244A70] hover:bg-[#1a3857] text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-focus">
              Select files
            </span>
          </label>

          <input
            ref={(node) => {
              folderInputRef.current = node;
              if (node) {
                node.setAttribute('webkitdirectory', '');
                node.setAttribute('directory', '');
              }
            }}
            type="file"
            multiple
            disabled={locked}
            onChange={handleFolderSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={locked}
            onClick={() => folderInputRef.current?.click()}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-link border border-[#244A70] rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <FolderUp className="w-4 h-4 text-[#244A70]" />
            <span>Select folder</span>
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          {acceptedLabel(project.conversionType)} · Max 50 MB per file · Empty files skipped
        </p>
      </div>

      {/* Rejected files */}
      {rejections.length > 0 && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            {rejections.length} file{rejections.length > 1 ? 's were' : ' was'} not added
          </p>
          <ul className="mt-1.5 list-disc pl-6 space-y-0.5">
            {rejections.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Queued Files Table */}
      {files.length > 0 && (
        <div className="rounded-xl border border-[#DCE3EC] bg-white shadow-2xs overflow-hidden">
          <div className="p-4 bg-[#F8FAFC] border-b border-[#DCE3EC] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCode className="w-4 h-4 text-[#244A70]" />
              <span className="text-xs font-bold text-[#17263A]">
                Selected Source Files ({files.length})
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={locked}
              className="text-xs text-[#8491A3] hover:text-rose-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Clear All
            </button>
          </div>

          {(uploading || result) && (
            <div className="px-4 pt-3 space-y-2.5">
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-[#8491A3] mb-1">
                  <span>File Transfer Progress</span>
                  <span>{overallProgress}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label="File transfer progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={overallProgress}
                  className="h-2 rounded-full bg-[#DCE3EC] overflow-hidden"
                >
                  <div
                    className="h-full bg-[#244A70] transition-all"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>
              {backgroundSession?.summary && (
                <div className="pt-1 border-t border-[#E5EAF0]">
                  <div className="flex justify-between text-[11px] font-semibold text-[#17263A] mb-1">
                    <span>Background Processing Progress ({backgroundSession.status.replace('_', ' ')})</span>
                    <span>{backgroundSession.summary.processingPercent}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Background processing progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={backgroundSession.summary.processingPercent}
                    className="h-2 rounded-full bg-[#DCE3EC] overflow-hidden"
                  >
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${backgroundSession.summary.processingPercent}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1.5 text-[11px] text-[#64748B]">
                    <div>Total: <span className="font-bold text-[#17263A]">{backgroundSession.summary.totalFiles}</span></div>
                    <div>Transferred: <span className="font-bold text-[#17263A]">{backgroundSession.summary.transferred}</span></div>
                    <div>Queued: <span className="font-bold text-[#17263A]">{backgroundSession.summary.queued}</span></div>
                    <div>Processing: <span className="font-bold text-blue-700">{backgroundSession.summary.processing}</span></div>
                    <div>Ready: <span className="font-bold text-emerald-700">{backgroundSession.summary.ready}</span></div>
                    <div>Failed: <span className="font-bold text-rose-700">{backgroundSession.summary.failed}</span></div>
                  </div>
                </div>
              )}
            </div>
          )}

          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-[#8491A3]">
                <th className="px-4 py-2 font-bold">File</th>
                <th className="px-2 py-2 font-bold">Size</th>
                <th className="px-2 py-2 font-bold">Type</th>
                <th className="px-2 py-2 font-bold">Status</th>
                <th className="px-4 py-2 font-bold text-right">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EC]">
              {files.map((item) => (
                <tr key={item.id} data-testid={`queued-${item.name}`} className="align-top">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[#17263A]">{item.name}</p>
                    {item.status === 'UPLOADING' && (
                      <div
                        role="progressbar"
                        aria-label={`Upload progress for ${item.name}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={item.progress}
                        className="mt-1.5 h-1.5 w-40 rounded-full bg-[#DCE3EC] overflow-hidden"
                      >
                        <div
                          className="h-full bg-[#244A70] transition-all"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}
                    {(item.status === 'ERROR' ||
                      item.status === 'UPLOAD_FAILED' ||
                      item.status === 'PARSE_FAILED') &&
                      item.error && (
                        <p role="alert" className="mt-1 text-[11px] text-rose-600">
                          {item.error}
                        </p>
                      )}
                  </td>
                  <td className="px-2 py-2.5 text-[#8491A3] whitespace-nowrap">{formatFileSize(item.size)}</td>
                  <td className="px-2 py-2.5">
                    <span className="rounded bg-[#F4F7FB] px-1.5 py-0.5 font-mono text-[10px] text-[#8491A3]">
                      {item.type}
                    </span>
                  </td>
                  <td className="px-2 py-2.5">
                    {(item.status === 'DONE' || item.status === 'UPLOADED') && (
                      <span className="flex items-center gap-1 text-emerald-600 font-medium">
                        <CheckCircle2 className="w-4 h-4" /> {STATUS_LABEL[item.status]}
                      </span>
                    )}
                    {(item.status === 'UPLOADING' ||
                      item.status === 'RETRYING' ||
                      item.status === 'PROCESSING') && (
                      <span className="flex items-center gap-1 text-[#244A70] font-medium">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> {STATUS_LABEL[item.status]}
                      </span>
                    )}
                    {(item.status === 'ERROR' ||
                      item.status === 'UPLOAD_FAILED' ||
                      item.status === 'PARSE_FAILED') && (
                      <span className="flex items-center gap-1 text-rose-600 font-medium">
                        <AlertCircle className="w-4 h-4" /> {STATUS_LABEL[item.status]}
                      </span>
                    )}
                    {(item.status === 'READY' ||
                      item.status === 'QUEUED' ||
                      item.status === 'CANCELLED') && (
                      <span className="text-[#8491A3] font-medium">{STATUS_LABEL[item.status]}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(item.id)}
                      disabled={locked}
                      className="text-gray-400 hover:text-rose-500 p-1 disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Remove from queue"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {submitError && (
            <div role="alert" className="mx-4 mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <p className="font-semibold">Upload failed</p>
              <p className="mt-0.5">
                {submitError} Remove the file(s) marked with an error, or fix them, and try again — files that
                were valid are still in the list.
              </p>
            </div>
          )}

          {result && (
            <div role="status" className="mx-4 mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {result.registered.length} source file{result.registered.length === 1 ? '' : 's'} uploaded
                successfully. Opening the project workspace...
              </p>
              {result.ignoredEntries.length > 0 && (
                <p className="mt-1 text-emerald-900">
                  {result.ignoredEntries.length} archive entr{result.ignoredEntries.length === 1 ? 'y was' : 'ies were'}{' '}
                  skipped because they are not source files for this project.
                </p>
              )}
            </div>
          )}

          <div className="p-4 bg-[#F8FAFC] border-t border-[#DCE3EC] flex items-center justify-between">
            <span className="text-xs text-[#8491A3]">
              {queuedCount} file{queuedCount === 1 ? '' : 's'} ready to parse into the project workspace
            </span>
            <div className="flex gap-2">
              {uploading && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCancelRemainingUploads}
                  className="text-rose-600 border-rose-200 hover:bg-rose-50"
                >
                  Cancel Remaining Uploads
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/partners/projects/${projectId}/workspace`)}
                disabled={uploading}
              >
                Skip to Workspace
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleUploadAndProceed}
                isLoading={uploading}
                disabled={locked || !hasUploadable}
                className="flex items-center gap-1.5 bg-primary hover:bg-[#244A70]"
              >
                <span>{submitError ? 'Retry Failed Files' : 'Upload & Open Workspace'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

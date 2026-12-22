import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useEffect, useState } from 'react';
import { Play, RefreshCw, Eye, CheckCircle2, AlertTriangle, UploadCloud } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/shared/ui';
import { dataMigrationService } from '../services/dataMigration.service';
import { datasetStatusLabel, duplicatePolicyLabels, mappingBlockers, recordFormatLabels, summarizeDatasets } from '../presentation';
import type {
  DuplicatePolicy,
  MaskedPreviewRow,
  ProjectDataMigrationOverview,
  RecordFormatMode,
} from '../types/dataMigration';

export const PartnerDataMigrationPanel: React.FC<{ projectId: string; uploadCopybookHref?: string }> = ({ projectId, uploadCopybookHref }) => {
  const [overview, setOverview] = useState<ProjectDataMigrationOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [copybookId, setCopybookId] = useState('');
  const [targetTableName, setTargetTableName] = useState('');
  const [formatMode, setFormatMode] = useState<RecordFormatMode>('FIXED_WIDTH_LINE');
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('REJECT_ON_CONFLICT');
  const [previewRows, setPreviewRows] = useState<MaskedPreviewRow[] | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [mappingAction, setMappingAction] = useState<'save' | 'validate' | null>(null);
  const [preparing, setPreparing] = useState(false);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await dataMigrationService.getOverview(projectId);
      setOverview(data);
      const cur = data.datasets.find((d) => d.id === selectedDatasetId) ?? data.datasets[0];
      if (cur) {
        setSelectedDatasetId(cur.id);
        setCopybookId(cur.mapping?.copybookId || data.copybooks[0]?.id || '');
        setTargetTableName(cur.mapping?.targetTableName || data.targetTables[0]?.tableName || '');
        setFormatMode(cur.mapping?.formatMode || cur.detectedFormat || 'FIXED_WIDTH_LINE');
        setDuplicatePolicy(cur.mapping?.duplicatePolicy || 'REJECT_ON_CONFLICT');
      }
    } catch (err: unknown) {
      setErrorMsg((err as any)?.response?.data?.message || 'Failed to load data migration state');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [projectId]);

  const activeDs = overview?.datasets.find((d) => d.id === selectedDatasetId) ?? null;
  const datasets = overview?.datasets ?? [];
  const list = summarizeDatasets(datasets);
  const mapping = activeDs?.mapping;
  const blockers = mappingBlockers(overview, formatMode, copybookId, targetTableName);
  const staleTarget = mapping?.stale && mapping.staleReason?.startsWith('Target PostgreSQL');
  const mappingChanged = !mapping || mapping.stale || mapping.formatMode !== formatMode
    || (formatMode !== 'CSV' && mapping.copybookId !== copybookId)
    || mapping.targetTableName !== targetTableName || mapping.duplicatePolicy !== duplicatePolicy;
  const activeJob = overview?.jobs.find(({ status }) => status === 'QUEUED' || status === 'PROCESSING');
  const blockedDatasets = datasets.filter(({ mapping: saved }) => {
    if (!saved || saved.stale) return true;
    const missing = mappingBlockers(overview, saved.formatMode, saved.copybookId, saved.targetTableName);
    return missing.copybook || missing.targetTable;
  });
  const selectDataset = (dataset: (typeof datasets)[number]) => {
    setSelectedDatasetId(dataset.id);
    setPreviewRows(null);
    setMappingError(null);
    setCopybookId(dataset.mapping?.copybookId || overview?.copybooks[0]?.id || '');
    setTargetTableName(dataset.mapping?.targetTableName || overview?.targetTables[0]?.tableName || '');
    setFormatMode(dataset.mapping?.formatMode || dataset.detectedFormat || 'FIXED_WIDTH_LINE');
    setDuplicatePolicy(dataset.mapping?.duplicatePolicy || 'REJECT_ON_CONFLICT');
  };

  useEffect(() => {
    if (!activeJob) return;
    let active = true;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void dataMigrationService.getOverview(projectId).then((data) => {
        if (active) setOverview(data);
      }, () => undefined);
    }, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [projectId, activeJob?.id]);

  return (
    <section aria-label="Data migration" className="bg-white border border-[#DCE3EC] rounded-2xl p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EC] pb-4">
        <h2 className="text-sm font-bold text-[#17263A]">Datasets</h2>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading || mappingAction !== null}
            onClick={() => void load()}
            className="text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh datasets</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="space-y-3">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[#CBD5E1] hover:border-[#244A70] bg-[#F8FAFC] text-xs font-bold text-[#244A70] cursor-pointer w-full justify-center">
            <UploadCloud className="w-4 h-4" />
            <span>Upload datasets</span>
            <input
              type="file"
              multiple
              accept=".txt,.dat,.csv,.zip"
              className="sr-only"
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (!files.length) return;
                setUploadError(null);
                if (overview?.isTrial && files.length > 1) {
                  setUploadError('Select one file for the trial.');
                  return;
                }
                try {
                  const result = await dataMigrationService.uploadDatasets(projectId, files);
                  setFeedback(`${result.datasets.length} ${result.datasets.length === 1 ? 'dataset' : 'datasets'} uploaded.`);
                  await load();
                } catch {
                  setUploadError('Upload failed. Choose a file and retry.');
                }
              }}
            />
          </label>
          <p className="text-xs text-slate-600">.txt, .dat, .csv, .zip
            {overview?.isTrial && ` · 1 file, up to ${Math.round(overview.trialRestrictions.maxDatasetBytes / 1024)} KB`}
          </p>
          {uploadError && <p role="alert" className="text-xs text-rose-700">{uploadError}</p>}
          {loading && !overview && <p role="status" className="text-xs text-slate-600">Loading datasets…</p>}
          {overview && !datasets.length && <p className="text-xs text-slate-600">Upload a dataset to start mapping.</p>}
          {datasets.length > 0 && <p className="text-xs font-semibold text-slate-600">{list.summary}</p>}

          {datasets.length > 0 && <div className="border border-[#DCE3EC] rounded-xl divide-y divide-[#E5EAF0]">
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                aria-pressed={ds.id === selectedDatasetId}
                disabled={mappingAction !== null}
                onClick={() => selectDataset(ds)}
                className={`w-full text-left p-3 text-xs flex items-center justify-between cursor-pointer ${
                  ds.id === selectedDatasetId ? 'bg-[#EEF1F6] font-semibold' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[#17263A] truncate" title={ds.fileName}>{ds.fileName}</div>
                  <div className="text-[11px] text-[#526071]">
                    {[`≈${ds.estimatedRecordCount} rows`, !list.showFormatInSummary && recordFormatLabels[ds.detectedFormat], ds.mapping?.targetTableName].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {!list.showStatusInSummary && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {datasetStatusLabel(ds)}
                </span>}
              </button>
            ))}
          </div>}
        </div>

        <div className="lg:col-span-2 space-y-4">
          {activeDs && (
            <div className="space-y-4 border border-[#DCE3EC] rounded-xl p-4">
              <h2 className="text-sm font-bold text-[#17263A]">Mapping <span className="ml-2 font-mono text-xs font-normal">{activeDs.fileName}</span></h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="space-y-1">
                <span className="block font-semibold">Record format</span>
                <NativeSelect
                  value={formatMode}
                  onChange={(e) => setFormatMode(e.target.value as RecordFormatMode)}
                  wrapperClassName="block w-full"
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  {formatMode === 'AUTO' && <option value="AUTO">{recordFormatLabels.AUTO}</option>}
                  <option value="FIXED_WIDTH_LINE">{recordFormatLabels.FIXED_WIDTH_LINE}</option>
                  <option value="FIXED_WIDTH_CONTINUOUS">{recordFormatLabels.FIXED_WIDTH_CONTINUOUS}</option>
                  <option value="CSV">{recordFormatLabels.CSV}</option>
                </NativeSelect>
                </label>
                <div className="space-y-1">
                <label htmlFor="partner-copybook" className="block font-semibold">Copybook</label>
                <NativeSelect
                  id="partner-copybook"
                  value={blockers.copybook || formatMode === 'CSV' ? '' : copybookId}
                  disabled={formatMode === 'CSV'}
                  aria-invalid={blockers.copybook}
                  aria-describedby={blockers.copybook ? 'partner-copybook-error' : undefined}
                  onChange={(e) => setCopybookId(e.target.value)}
                  wrapperClassName="block w-full"
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5 disabled:bg-slate-100"
                >
                  <option value="" disabled>{formatMode === 'CSV' ? 'Uses CSV headers' : 'Select a copybook'}</option>
                  {overview?.copybooks.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </NativeSelect>
                {blockers.copybook && <p id="partner-copybook-error" className="text-rose-700">
                  {mapping?.copybookName ? `Copybook ${mapping.copybookName} is missing.` : 'Select a copybook.'}{' '}
                  {uploadCopybookHref ? <Link to={uploadCopybookHref} className="font-semibold underline">Upload copybook</Link> : 'Ask a project owner to upload the copybook.'}
                </p>}
                {!blockers.copybook && formatMode !== 'CSV' && mapping?.stale && !staleTarget && <p className="text-amber-700">Review the copybook and save.</p>}
                </div>
                <div className="space-y-1">
                <label htmlFor="partner-target-table" className="block font-semibold">Target table</label>
                <NativeSelect
                  id="partner-target-table"
                  value={blockers.targetTable ? '' : targetTableName}
                  aria-invalid={blockers.targetTable}
                  aria-describedby={blockers.targetTable ? 'partner-target-error' : undefined}
                  onChange={(e) => setTargetTableName(e.target.value)}
                  wrapperClassName="block w-full"
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  <option value="" disabled>Select a target table</option>
                  {overview?.targetTables.map((t) => (
                    <option key={t.tableName} value={t.tableName}>{t.tableName}</option>
                  ))}
                </NativeSelect>
                {blockers.targetTable && <p id="partner-target-error" className="text-rose-700">
                  {mapping?.targetTableName ? `Table ${mapping.targetTableName} is missing. ` : ''}
                  {overview?.targetTables.length ? 'Select a target table.' : 'No target tables. Review the converted output.'}
                </p>}
                {!blockers.targetTable && staleTarget && <p className="text-amber-700">Review the target table and save.</p>}
                </div>
                <label className="space-y-1">
                <span className="block font-semibold">Duplicate policy</span>
                <NativeSelect
                  value={duplicatePolicy}
                  onChange={(e) => setDuplicatePolicy(e.target.value as DuplicatePolicy)}
                  wrapperClassName="block w-full"
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  {Object.entries(duplicatePolicyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </NativeSelect>
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={mappingChanged ? 'primary' : 'outline'}
                  disabled={loading || mappingAction !== null || blockers.copybook || blockers.targetTable}
                  onClick={async () => {
                    setMappingAction('save');
                    setMappingError(null);
                    try {
                      await dataMigrationService.updateMapping(projectId, activeDs.id, {
                        copybookId: formatMode === 'CSV' ? 'CSV_HEADER' : copybookId,
                        targetTableName,
                        formatMode,
                        duplicatePolicy,
                      });
                      setPreviewRows(null);
                      setFeedback('Mapping saved.');
                      await load();
                    } catch {
                      setMappingError('Could not save mapping. Try again.');
                    } finally {
                      setMappingAction(null);
                    }
                  }}
                  className="text-xs"
                >
                  {mappingAction === 'save' ? 'Saving…' : 'Save mapping'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={mappingChanged ? 'outline' : 'primary'}
                  disabled={loading || mappingAction !== null || mappingChanged || blockers.copybook || blockers.targetTable}
                  onClick={async () => {
                    setMappingAction('validate');
                    setMappingError(null);
                    try {
                      const res = await dataMigrationService.validateDataset(projectId, activeDs.id);
                      setPreviewRows(res.previewRows);
                      await load();
                    } catch {
                      setMappingError('Could not validate dataset. Try again.');
                    } finally {
                      setMappingAction(null);
                    }
                  }}
                  className="text-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{mappingAction === 'validate' ? 'Validating…' : 'Validate dataset'}</span>
                </Button>
              </div>
              {mappingChanged && <p className="text-xs text-slate-600">Save mapping to validate.</p>}
              {mappingError && <p role="alert" className="text-xs text-rose-700">{mappingError}</p>}
              {activeDs.validation && <p role="status" className="text-xs text-slate-700">
                {activeDs.validation.validRecords}/{activeDs.validation.totalRecords} valid · {activeDs.validation.invalidRecords} invalid · {activeDs.validation.duplicateKeyCount} duplicate keys
              </p>}
              {previewRows && <div className="space-y-1 text-xs">
                <h3 className="font-semibold">Masked preview</h3>
                <p className="text-slate-600">{previewRows.length > 0 ? `Showing ${Math.min(8, previewRows.length)} rows · ${Math.min(6, Object.keys(previewRows[0].parsedColumns).length)} columns` : 'No rows to preview.'}</p>
              </div>}

              {previewRows && previewRows.length > 0 && (
                <div className="overflow-x-auto border border-[#DCE3EC] rounded-lg">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#F8FAFC] border-b border-[#DCE3EC]">
                      <tr>
                        <th className="p-2">Row</th>
                        {Object.keys(previewRows[0].parsedColumns).slice(0, 6).map((c) => (
                          <th key={c} className="p-2 font-mono">{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF0]">
                      {previewRows.slice(0, 8).map((r) => (
                        <tr key={r.rowNumber}>
                          <td className="p-2 font-mono">{r.rowNumber}</td>
                          {Object.keys(previewRows[0].parsedColumns).slice(0, 6).map((c) => (
                            <td key={c} className="p-2 font-mono truncate max-w-[120px]">
                              {r.parsedColumns[c] ?? 'NULL'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {datasets.length > 0 && <div className="flex flex-wrap items-start justify-between gap-3 border-t border-[#DCE3EC] pt-4">
        <div className="space-y-1 text-xs text-slate-600">
          <h2 className="text-sm font-bold text-[#17263A]">Prepare CSV</h2>
          {activeDs && <p>Duplicate policy: {duplicatePolicyLabels[duplicatePolicy]} · {activeDs.fileName}</p>}
          {overview?.isTrial && <p>Upgrade the project plan to prepare CSV.</p>}
          {blockedDatasets.length > 0 && <p>
            {blockedDatasets.length} {blockedDatasets.length === 1 ? 'dataset needs' : 'datasets need'} mapping.{' '}
            <button type="button" className="font-semibold underline" disabled={mappingAction !== null} onClick={() => selectDataset(blockedDatasets[0])}>Review {blockedDatasets[0].fileName}</button>
          </p>}
          {activeJob && <p role="status">{activeJob.status === 'QUEUED' ? 'Queued' : `Preparing CSV · ${activeJob.progressPct}%`}</p>}
          {batchError && <p role="alert" className="text-rose-700">{batchError}</p>}
        </div>
        <Button type="button" size="sm" disabled={loading || preparing || mappingAction !== null || Boolean(activeJob) || Boolean(overview?.isTrial) || blockedDatasets.length > 0}
          onClick={async () => {
            setPreparing(true);
            setBatchError(null);
            try {
              await dataMigrationService.triggerTransform(projectId, { duplicatePolicy });
              await load();
            } catch {
              setBatchError('Could not prepare CSV. Refresh datasets and try again.');
            } finally {
              setPreparing(false);
            }
          }}>
          <Play className="w-3.5 h-3.5" /> {preparing ? 'Queueing…' : 'Prepare all datasets'}
        </Button>
      </div>}
    </section>
  );
};

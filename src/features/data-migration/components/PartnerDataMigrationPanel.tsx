import React, { useEffect, useState } from 'react';
import { Database, Play, RefreshCw, Eye, CheckCircle2, AlertTriangle, UploadCloud } from 'lucide-react';
import { Button } from '@/shared/ui';
import { dataMigrationService } from '../services/dataMigration.service';
import type {
  DuplicatePolicy,
  MaskedPreviewRow,
  ProjectDataMigrationOverview,
  RecordFormatMode,
} from '../types/dataMigration';

export const PartnerDataMigrationPanel: React.FC<{ projectId: string }> = ({ projectId }) => {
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

  return (
    <div className="bg-white border border-[#DCE3EC] rounded-2xl p-6 space-y-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EC] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EEF1F6] text-[#244A70] flex items-center justify-center">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#17263A]">
              Legacy Data Migration Workbench
            </h3>
            <p className="text-xs text-[#526071]">
              Inspect customer legacy datasets, validate copybook layouts (masked preview), and prepare CSV artifacts for delivery.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
            className="text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!overview?.datasets.length}
            onClick={async () => {
              setFeedback(null);
              setErrorMsg(null);
              try {
                const job = await dataMigrationService.triggerTransform(projectId, { duplicatePolicy });
                setFeedback(`Transformation job ${job.id} queued cleanly.`);
                await load();
              } catch (err: unknown) {
                const msg = (err as any)?.response?.data?.message || (err instanceof Error ? err.message : '');
                setErrorMsg(msg || 'Failed to queue transform');
              }
            }}
            className="bg-[#244A70] hover:bg-[#1B3856] text-white text-xs font-bold"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Prepare CSV Bundle</span>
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
            <span>Upload Legacy Dataset (.txt/.dat/.csv/.zip)</span>
            <input
              type="file"
              multiple
              accept=".txt,.dat,.csv,.zip"
              className="hidden"
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (!files.length) return;
                try {
                  await dataMigrationService.uploadDatasets(projectId, files);
                  setFeedback(`Uploaded ${files.length} dataset(s).`);
                  await load();
                } catch (err: unknown) {
                  const msg = (err as any)?.response?.data?.message || (err instanceof Error ? err.message : '');
                  setErrorMsg(msg || 'Dataset upload failed');
                }
              }}
            />
          </label>

          <div className="border border-[#DCE3EC] rounded-xl divide-y divide-[#E5EAF0]">
            {overview?.datasets.length === 0 && (
              <p className="p-4 text-xs text-[#526071] text-center">No legacy datasets attached yet.</p>
            )}
            {overview?.datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => {
                  setSelectedDatasetId(ds.id);
                  setPreviewRows(null);
                  setCopybookId(ds.mapping?.copybookId || overview.copybooks[0]?.id || '');
                  setTargetTableName(ds.mapping?.targetTableName || overview.targetTables[0]?.tableName || '');
                  setFormatMode(ds.mapping?.formatMode || ds.detectedFormat || 'FIXED_WIDTH_LINE');
                  setDuplicatePolicy(ds.mapping?.duplicatePolicy || 'REJECT_ON_CONFLICT');
                }}
                className={`w-full text-left p-3 text-xs flex items-center justify-between cursor-pointer ${
                  ds.id === selectedDatasetId ? 'bg-[#EEF1F6] font-semibold' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[#17263A] truncate">{ds.fileName}</div>
                  <div className="text-[11px] text-[#526071]">
                    {ds.estimatedRecordCount} rows • {ds.mapping?.targetTableName || 'Unmapped'}
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {ds.status}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {!activeDs ? (
            <div className="p-8 text-center text-xs text-[#526071] border border-[#DCE3EC] rounded-xl bg-[#F8FAFC]">
              Select a dataset to review copybook mapping, run masked validation, or verify target schema counts.
            </div>
          ) : (
            <div className="space-y-4 border border-[#DCE3EC] rounded-xl p-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <select
                  value={formatMode}
                  onChange={(e) => setFormatMode(e.target.value as RecordFormatMode)}
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  <option value="FIXED_WIDTH_LINE">Fixed-Width Line</option>
                  <option value="FIXED_WIDTH_CONTINUOUS">Fixed-Width Continuous</option>
                  <option value="CSV">CSV Header</option>
                </select>
                <select
                  value={copybookId}
                  disabled={formatMode === 'CSV'}
                  onChange={(e) => setCopybookId(e.target.value)}
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  {overview?.copybooks.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={targetTableName}
                  onChange={(e) => setTargetTableName(e.target.value)}
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  {overview?.targetTables.map((t) => (
                    <option key={t.tableName} value={t.tableName}>{t.tableName}</option>
                  ))}
                </select>
                <select
                  value={duplicatePolicy}
                  onChange={(e) => setDuplicatePolicy(e.target.value as DuplicatePolicy)}
                  className="rounded-lg border border-[#DCE3EC] px-2 py-1.5"
                >
                  <option value="REJECT_ON_CONFLICT">Reject Conflict</option>
                  <option value="SKIP_DUPLICATES">Skip Duplicates</option>
                  <option value="UPSERT">Upsert</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    await dataMigrationService.updateMapping(projectId, activeDs.id, {
                      copybookId: formatMode === 'CSV' ? 'CSV_HEADER' : copybookId,
                      targetTableName,
                      formatMode,
                      duplicatePolicy,
                    });
                    setFeedback('Mapping confirmed.');
                    await load();
                  }}
                  className="bg-[#244A70] text-white text-xs"
                >
                  Save Mapping
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await dataMigrationService.validateDataset(projectId, activeDs.id);
                    setPreviewRows(res.previewRows);
                    setFeedback(`Validated ${res.summary.validRecords}/${res.summary.totalRecords} rows.`);
                    await load();
                  }}
                  className="text-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Validate &amp; Preview (Masked)</span>
                </Button>
              </div>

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
    </div>
  );
};

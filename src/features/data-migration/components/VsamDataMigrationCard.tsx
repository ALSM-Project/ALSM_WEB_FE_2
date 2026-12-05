import React, { useEffect, useState } from 'react';
import {
  Database,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  UploadCloud,
  SkipForward,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { dataMigrationService } from '../services/dataMigration.service';
import type { ProjectDataMigrationOverview } from '../types/dataMigration';

export interface VsamDataMigrationCardProps {
  projectId: string;
  onOpenWorkspace: () => void;
}

export const VsamDataMigrationCard: React.FC<VsamDataMigrationCardProps> = ({
  projectId,
  onOpenWorkspace,
}) => {
  const [overview, setOverview] = useState<ProjectDataMigrationOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const res = await dataMigrationService.getOverview(projectId);
      setOverview(res);
    } catch {
      // Keep non-blocking when running in isolated preview/unit-test harness without migration endpoint
      setOverview(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [projectId]);

  const handleSkip = async () => {
    setSkipping(true);
    try {
      await dataMigrationService.skipMigration(projectId);
      setFeedback('Data Migration marked as skipped. Your project will export Java Source & Schema only.');
      await load();
    } catch {
      setFeedback('Could not update skip state right now.');
    } finally {
      setSkipping(false);
    }
  };

  const state = overview?.overallState ?? 'NO_DATA';
  const preparedCount =
    overview?.datasets.filter(
      (d) => d.status === 'DATA_PREPARED' || d.status === 'COMPLETED_WITH_REJECTIONS',
    ).length ?? 0;
  const totalPreparedRows =
    overview?.manifest?.tables.reduce((sum, t) => sum + t.preparedRecords, 0) ?? 0;
  const totalRejectedRows =
    overview?.manifest?.tables.reduce((sum, t) => sum + t.rejectedRecords, 0) ?? 0;

  return (
    <div
      data-testid="vsam-data-migration-card"
      className="bg-white border border-[#D9E2EC] rounded-2xl p-6 shadow-2xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEF1F6] text-[#244A70] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-bold text-[#091E42]">
                Optional VSAM-to-PostgreSQL Data Migration
              </h3>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  state === 'DATA_PREPARED'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : state === 'FAILED'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : state === 'SKIPPED'
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {loading ? 'Checking…' : state.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-xs text-[#42526E] mt-1">
              {state === 'NO_DATA' &&
                'PostgreSQL tables are empty after schema deployment until legacy records are migrated. Uploading legacy data is completely optional.'}
              {state === 'SKIPPED' &&
                'Data Migration is skipped for this project. Export will package Java Source Code & Flyway PostgreSQL Schema only.'}
              {(state === 'PENDING_MAPPING' || state === 'READY_TO_TRANSFORM' || state === 'TRANSFORMING') &&
                `${overview?.datasets.length ?? 0} dataset(s) uploaded. Complete mapping, validation, and transformation before including data in your export bundle.`}
              {state === 'DATA_PREPARED' &&
                `${preparedCount} dataset(s) transformed (${totalPreparedRows.toLocaleString()} prepared row(s), ${totalRejectedRows} rejected) into portable PostgreSQL CSV + import scripts.`}
              {state === 'FAILED' &&
                'One or more datasets failed validation or transformation. Inspect error diagnostics in the Data Migration workspace.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="text-xs text-[#42526E] hover:text-[#091E42] flex items-center space-x-1 cursor-pointer"
          title="Refresh data migration status"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {overview?.isTrial && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900">
          Trial accounts support masked sample preview & validation (up to{' '}
          {overview.trialRestrictions.maxPreviewRows} rows). Upgrade to an Enterprise plan to
          transform full datasets or include migrated data in export bundles.
        </div>
      )}

      {feedback && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-xs text-slate-700 flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {state === 'DATA_PREPARED' && overview?.manifest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Target Tables</span>
            <p className="text-lg font-bold text-[#091E42]">{overview.manifest.tables.length}</p>
          </div>
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Prepared Rows</span>
            <p className="text-lg font-bold text-emerald-700">{totalPreparedRows.toLocaleString()}</p>
          </div>
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Rejected Rows</span>
            <p className={`text-lg font-bold ${totalRejectedRows > 0 ? 'text-amber-700' : 'text-[#091E42]'}`}>
              {totalRejectedRows.toLocaleString()}
            </p>
          </div>
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Reconciliation</span>
            <p className="text-lg font-bold text-[#244A70]">
              {overview.lastReconciliationReport?.overallStatus ?? 'Pending'}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5EAF0]">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onOpenWorkspace}
            className="text-xs font-bold space-x-1.5 border-[#244A70] text-[#244A70] hover:bg-[#EEF1F6] cursor-pointer"
          >
            {state === 'NO_DATA' || state === 'SKIPPED' ? (
              <>
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Configure / Upload Legacy Data</span>
              </>
            ) : (
              <>
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Open Data Migration Workspace</span>
              </>
            )}
          </Button>

          {state === 'NO_DATA' && (
            <Button
              type="button"
              variant="ghost"
              disabled={skipping}
              onClick={handleSkip}
              className="text-xs font-semibold text-[#42526E] hover:text-[#091E42] space-x-1 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{skipping ? 'Saving…' : 'Skip Data Migration'}</span>
            </Button>
          )}
        </div>

        {state === 'FAILED' && (
          <span className="text-xs text-rose-700 font-semibold flex items-center space-x-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Action required in Data Migration Workspace</span>
          </span>
        )}
      </div>
    </div>
  );
};

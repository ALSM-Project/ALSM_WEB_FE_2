import React, { useEffect, useState } from 'react';
import {
  Database,
  AlertTriangle,
  ArrowRight,
  SkipForward,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { dataMigrationService } from '../services/dataMigration.service';
import type { ProjectDataMigrationOverview, ProjectMigrationOverallState } from '../types/dataMigration';

const MIGRATION_STATUS_LABELS: Record<ProjectMigrationOverallState, string> = {
  NO_DATA: 'No datasets',
  SKIPPED: 'Skipped',
  PENDING_MAPPING: 'Needs mapping',
  READY_TO_TRANSFORM: 'Ready to prepare CSV',
  TRANSFORMING: 'Preparing CSV',
  DATA_PREPARED: 'CSV ready',
  FAILED: 'Failed',
};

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
  const [skipResult, setSkipResult] = useState<'saved' | 'error' | null>(null);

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
    setSkipResult(null);
    void load();
  }, [projectId]);

  const handleSkip = async () => {
    setSkipping(true);
    setSkipResult(null);
    try {
      const result = await dataMigrationService.skipMigration(projectId);
      if (result.skipped) setSkipResult('saved');
      await load();
    } catch {
      setSkipResult('error');
    } finally {
      setSkipping(false);
    }
  };

  const state = overview?.overallState;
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
                Data migration
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  state === 'DATA_PREPARED'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : state === 'FAILED'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : state === 'SKIPPED'
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {loading ? 'Checking…' : state ? MIGRATION_STATUS_LABELS[state] : 'Status unavailable'}
              </span>
            </div>
            <p className="text-xs text-[#42526E] mt-1">
              {state === 'NO_DATA' &&
                'A schema-only export creates empty tables.'}
              {state === 'SKIPPED' &&
                'Export includes Java source and Flyway schema.'}
              {state === 'PENDING_MAPPING' && 'Finish mapping to include data in the export.'}
              {state === 'READY_TO_TRANSFORM' && 'Prepare CSV to include data in the export.'}
              {state === 'DATA_PREPARED' &&
                `${preparedCount} ${preparedCount === 1 ? 'dataset' : 'datasets'} with CSV files and import scripts.`}
              {state === 'FAILED' &&
                'Review dataset errors in the workspace.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="text-xs text-[#42526E] hover:text-link-hover flex items-center space-x-1 cursor-pointer"
          title="Refresh data migration status"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {overview?.isTrial && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900">
          Trial: Preview and validate up to {overview.trialRestrictions.maxPreviewRows} rows.
          {' '}Upgrade to prepare CSV or export data.
        </div>
      )}

      {skipResult === 'error' && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-xs text-rose-800 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Could not skip data migration. Try again.
        </div>
      )}
      {skipResult === 'saved' && !loading && state !== 'SKIPPED' && (
        <p role="status" className="text-xs text-slate-600">Data migration skipped.</p>
      )}

      {state === 'DATA_PREPARED' && overview?.manifest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Target tables</span>
            <p className="text-lg font-bold text-[#091E42]">{overview.manifest.tables.length}</p>
          </div>
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Prepared rows</span>
            <p className="text-lg font-bold text-emerald-700">{totalPreparedRows.toLocaleString()}</p>
          </div>
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Rejected rows</span>
            <p className={`text-lg font-bold ${totalRejectedRows > 0 ? 'text-amber-700' : 'text-[#091E42]'}`}>
              {totalRejectedRows.toLocaleString()}
            </p>
          </div>
          <div className="bg-[#F7F9FC] border border-[#D9E2EC] rounded-xl p-3">
            <span className="text-[11px] text-[#42526E]">Reconciliation</span>
            <p className="text-lg font-bold text-[#244A70]">
              {overview.lastReconciliationReport
                ? overview.lastReconciliationReport.overallStatus === 'PASSED' ? 'Counts match' : 'Review results'
                : 'Pending'}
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
            className="text-xs font-bold space-x-1.5 border-[#244A70] text-link hover:bg-[#EEF1F6] cursor-pointer"
          >
            <span>Open data migration</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>

          {state === 'NO_DATA' && (
            <Button
              type="button"
              variant="ghost"
              disabled={skipping}
              onClick={handleSkip}
              className="text-xs font-semibold text-[#42526E] hover:text-link-hover space-x-1 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{skipping ? 'Saving…' : 'Skip data migration'}</span>
            </Button>
          )}
        </div>

        {state === 'NO_DATA' && <p className="text-xs text-slate-600">Data migration is optional.</p>}
      </div>
    </div>
  );
};

import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PartnerDataMigrationPanel } from '../components/PartnerDataMigrationPanel';

vi.mock('../services/dataMigration.service', () => ({
  dataMigrationService: {
    getOverview: vi.fn().mockResolvedValue({
      projectId: 'p1',
      conversionType: 'COBOL_TO_JAVA',
      skipped: false,
      isTrial: false,
      trialRestrictions: { previewOnly: false, maxDatasetBytes: 262144, maxPreviewRows: 50, exportAndImportDisabled: false },
      overallState: 'PENDING_MAPPING',
      copybooks: [{ id: 'CVACT01Y', name: 'CVACT01Y', sourceFile: 'CVACT01Y.cpy', recordName: 'ACCOUNT-RECORD', recordLength: 300, minMeaningfulLength: 122, ddHints: ['ACCTFILE'], fields: [], unsupportedFeatures: [], fingerprint: 'f1' }],
      targetTables: [{ tableName: 'accounts', ddNames: ['ACCTFILE'], cobolCopybookHint: 'CVACT01Y', primaryKeyColumns: ['acct_id'], columns: [], dependencies: [], fingerprint: 't1' }],
      datasets: [{ id: 'ds1', organizationId: 'o1', projectId: 'p1', fileName: 'acctdata.txt', extension: '.txt', sizeBytes: 15100, sha256: 's', status: 'PENDING_MAPPING', detectedFormat: 'FIXED_WIDTH_LINE', estimatedRecordCount: 50, createdAt: '', updatedAt: '' }],
      jobs: [],
    }),
  },
}));

describe('PartnerDataMigrationPanel', () => {
  it('renders staff data migration workbench with partner datasets', async () => {
    render(<PartnerDataMigrationPanel projectId="p1" />);
    await waitFor(() => {
      expect(screen.getByText('Legacy Data Migration Workbench')).toBeInTheDocument();
      expect(screen.getByText('acctdata.txt')).toBeInTheDocument();
    });
  });
});

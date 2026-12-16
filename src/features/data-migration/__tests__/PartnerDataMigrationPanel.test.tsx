import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PartnerDataMigrationPanel } from '../components/PartnerDataMigrationPanel';
import { dataMigrationService } from '../services/dataMigration.service';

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
  it('summarizes the list and keeps validation and batch preparation blocked without a mapping', async () => {
    render(<PartnerDataMigrationPanel projectId="p1" />);
    expect(await screen.findByRole('button', { name: /^acctdata\.txt/ })).toBeInTheDocument();
    expect(screen.getByText('1 dataset · 1 needs mapping · Fixed-width lines')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Validate dataset' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Prepare all datasets' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save mapping' })).toBeEnabled();
  });

  it('offers source upload for a missing copybook and leaves CSV mapping available', async () => {
    const overview = await dataMigrationService.getOverview('p1');
    vi.mocked(dataMigrationService.getOverview).mockResolvedValueOnce({ ...overview, copybooks: [] });

    render(<MemoryRouter><PartnerDataMigrationPanel projectId="p1" uploadCopybookHref="/partners/projects/p1/upload" /></MemoryRouter>);

    expect(await screen.findByRole('link', { name: 'Upload copybook' })).toHaveAttribute('href', '/partners/projects/p1/upload');
    expect(screen.getByRole('combobox', { name: 'Copybook' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Save mapping' })).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Record format' }), { target: { value: 'CSV' } });
    expect(screen.getByRole('combobox', { name: 'Copybook' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save mapping' })).toBeEnabled();
  });
});

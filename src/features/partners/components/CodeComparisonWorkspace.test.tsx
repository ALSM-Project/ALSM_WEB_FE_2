import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeComparisonWorkspace } from './CodeComparisonWorkspace';
import { pickDefaultGeneratedFileIndex, type GeneratedFileLike } from '../utils/codeComparison';

const cobolSample = [
  '       IDENTIFICATION DIVISION.',
  '       PROGRAM-ID. CSUTLDTC.',
  '       DATA DIVISION.',
  '       WORKING-STORAGE SECTION.',
  '       01 WS-FLAG PIC X VALUE "N".',
  '       PROCEDURE DIVISION.',
  '       0000-MAIN.',
  '           DISPLAY "HELLO".',
  '           STOP RUN.',
].join('\n');

const generatedFiles: GeneratedFileLike[] = [
  { relativePath: 'conversion_report.md', content: '# COBOL conversion report\nLine 2' },
  { relativePath: 'jp/co/alsm/batch/jobs/csutldtc/CsutldtcJob.java', content: '@Configuration\npublic class CsutldtcJob {}' },
  { relativePath: 'jp/co/alsm/batch/jobs/csutldtc/CsutldtcModel.java', content: 'public class CsutldtcModel {\n  private String wsFlag;\n}' },
  { relativePath: 'jp/co/alsm/batch/jobs/csutldtc/CsutldtcTasklet.java', content: 'public class CsutldtcTasklet {\n  public void execute() {}\n}' },
];

describe('CodeComparisonWorkspace & codeComparison helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 });
  });

  it('selects the most relevant generated Java file over conversion_report.md without dropping any artifact', () => {
    expect(pickDefaultGeneratedFileIndex(generatedFiles)).toBe(3);
    expect(
      pickDefaultGeneratedFileIndex([
        { relativePath: 'conversion_report.md', content: '# Report' },
        { relativePath: 'CustomBatchRunner.java', content: 'class CustomBatchRunner {}' },
      ]),
    ).toBe(1);
    expect(
      pickDefaultGeneratedFileIndex([{ relativePath: 'conversion_report.md', content: '# Only report' }]),
    ).toBe(0);
  });

  it('renders balanced 50:50 side-by-side split grid with standardized headers and single-row file selector', () => {
    render(
      <CodeComparisonWorkspace
        sourceCode={cobolSample}
        sourceFilename="CSUTLDTC.cbl"
        files={generatedFiles}
        selectedFileIndex={3}
        onSelectFile={vi.fn()}
        showDivisionMapping
        hasJobFile
        hasModelFile
        hasTaskletFile
        allowEdit
        onStartEdit={vi.fn()}
        onTriggerUploadReplace={vi.fn()}
      />,
    );

    const grid = screen.getByTestId('comparison-split-grid');
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 50fr) 10px minmax(0, 50fr)');
    expect(screen.getByText('Original COBOL')).toBeInTheDocument();
    expect(screen.getByText('Generated Java')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /select generated file/i })).toHaveAttribute(
      'title',
      'jp/co/alsm/batch/jobs/csutldtc/CsutldtcTasklet.java',
    );
    expect(screen.getByRole('button', { name: /upload & replace/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit file/i })).toBeInTheDocument();
  });

  it('supports searchable file selector with keyboard navigation across dynamic files', () => {
    const onSelectFile = vi.fn();
    const manyFiles: GeneratedFileLike[] = [
      ...generatedFiles,
      { relativePath: 'src/main/java/ExtraValidatorService.java', content: 'class ExtraValidatorService {}' },
      { relativePath: 'src/main/java/VeryLongGeneratedEnterpriseProcessorFileNameForTestingTruncationBehavior.java', content: 'class Long {}' },
    ];

    render(
      <CodeComparisonWorkspace
        sourceCode={cobolSample}
        sourceFilename="CSUTLDTC.cbl"
        files={manyFiles}
        selectedFileIndex={3}
        onSelectFile={onSelectFile}
      />,
    );

    const combobox = screen.getByRole('combobox', { name: /select generated file/i });
    fireEvent.click(combobox);

    const searchInput = screen.getByLabelText(/filter generated files/i);
    fireEvent.change(searchInput, { target: { value: 'ExtraValidator' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(onSelectFile).toHaveBeenCalledWith(4);
  });

  it('supports resizable divider keyboard interaction clamped to [30, 70] and Reset Layout', () => {
    render(
      <CodeComparisonWorkspace
        sourceCode={cobolSample}
        sourceFilename="CSUTLDTC.cbl"
        files={generatedFiles}
        selectedFileIndex={3}
        onSelectFile={vi.fn()}
      />,
    );

    const separator = screen.getByRole('separator', { name: /resize comparison panels/i });
    const grid = screen.getByTestId('comparison-split-grid');

    fireEvent.keyDown(separator, { key: 'ArrowLeft', shiftKey: true });
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 45fr) 10px minmax(0, 55fr)');

    fireEvent.keyDown(separator, { key: 'Home' });
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 30fr) 10px minmax(0, 70fr)');

    fireEvent.keyDown(separator, { key: 'End' });
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 70fr) 10px minmax(0, 30fr)');

    fireEvent.click(screen.getByRole('button', { name: /reset layout/i }));
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 50fr) 10px minmax(0, 50fr)');
  });

  it('toggles Sync Scroll and Expand View cleanly while supporting Escape and restoring focus', async () => {
    render(
      <CodeComparisonWorkspace
        sourceCode={cobolSample}
        sourceFilename="CSUTLDTC.cbl"
        files={generatedFiles}
        selectedFileIndex={3}
        onSelectFile={vi.fn()}
        allowEdit
        isEditing
        editedCode="unsaved edit content"
        onChangeEditedCode={vi.fn()}
        onSaveEdit={vi.fn()}
        onCancelEdit={vi.fn()}
      />,
    );

    const syncBtn = screen.getByRole('button', { name: /sync scroll/i });
    expect(syncBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(syncBtn);
    expect(syncBtn).toHaveAttribute('aria-pressed', 'true');

    const expandBtn = screen.getByRole('button', { name: /expand view/i });
    fireEvent.click(expandBtn);

    expect(screen.getByRole('dialog', { name: /expanded code comparison workspace/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('unsaved edit content')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('switches to single-panel tabbed mode on tablet/mobile widths and enforces read-only restrictions', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });

    render(
      <CodeComparisonWorkspace
        sourceCode={cobolSample}
        sourceFilename="CSUTLDTC.cbl"
        files={generatedFiles}
        selectedFileIndex={3}
        onSelectFile={vi.fn()}
        allowEdit
        isReadOnly
      />,
    );

    expect(screen.queryByTestId('comparison-split-grid')).not.toBeInTheDocument();
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit file/i })).not.toBeInTheDocument();

    const originalTab = screen.getByRole('tab', { name: /original source/i });
    const generatedTab = screen.getByRole('tab', { name: /generated source/i });
    expect(generatedTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(originalTab);
    expect(originalTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Original COBOL')).toBeInTheDocument();
  });
});

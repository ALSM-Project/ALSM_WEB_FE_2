import React, { useMemo, useState } from 'react';
import { analyseCobolTransformation } from '../utils/cobolTransformation';
import {
  pickDefaultGeneratedFileIndex,
  resolveCobolDivisionBounds,
  resolveTargetDivisionRange,
  type DivisionKey,
} from '../utils/codeComparison';
import { CodeComparisonWorkspace } from './CodeComparisonWorkspace';

export interface CobolTransformationFile {
  relativePath: string;
  content: string;
}

export interface CobolTransformationViewProps {
  /** Original COBOL source. When the server did not provide it, only the Java side is shown. */
  cobolSource?: string;
  cobolName: string;
  files: CobolTransformationFile[];
  selectedIndex: number;
  onSelectFile: (index: number) => void;
}

const SectionTable: React.FC<{
  title: string;
  subtitle: string;
  headers: string[];
  empty: string;
  rows: React.ReactNode[][];
}> = ({ title, subtitle, headers, empty, rows }) => (
  <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
    <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
    </div>
    {rows.length === 0 ? (
      <p className="p-4 text-xs text-slate-500">{empty}</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-100">
              {headers.map((header) => (
                <th key={header} className="px-4 py-2 font-semibold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-b border-slate-50 last:border-0 align-top">
                {row.map((cell, i) => (
                  <td key={i} className="px-4 py-2 font-mono text-slate-800">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const NONE = <span className="text-slate-400">-</span>;

export const CobolTransformationView: React.FC<CobolTransformationViewProps> = ({
  cobolSource,
  cobolName,
  files,
  selectedIndex,
  onSelectFile,
}) => {
  const [activeDivision, setActiveDivision] = useState<DivisionKey>('ALL');
  const selectedFile = files[selectedIndex] ?? files[0];
  const javaCode = useMemo(() => files.map((file) => file.content).join('\n'), [files]);
  const transformation = useMemo(
    () => analyseCobolTransformation(cobolSource ?? '', javaCode),
    [cobolSource, javaCode],
  );

  const divisionBounds = useMemo(
    () => resolveCobolDivisionBounds(cobolSource ?? ''),
    [cobolSource],
  );

  const jobFileIdx = files.findIndex((f) => f.relativePath.toLowerCase().endsWith('job.java'));
  const modelFileIdx = files.findIndex((f) => f.relativePath.toLowerCase().endsWith('model.java'));
  const taskletFileIdx = files.findIndex((f) => f.relativePath.toLowerCase().endsWith('tasklet.java'));

  const handleSelectDivision = (div: DivisionKey) => {
    setActiveDivision(div);
    if (div === 'IDENTIFICATION' && jobFileIdx >= 0) onSelectFile(jobFileIdx);
    else if (div === 'DATA' && modelFileIdx >= 0) onSelectFile(modelFileIdx);
    else if (div === 'PROCEDURE' && taskletFileIdx >= 0) onSelectFile(taskletFileIdx);
    else if (div !== 'ALL') {
      const idx = pickDefaultGeneratedFileIndex(files, div);
      if (idx >= 0) onSelectFile(idx);
    }
  };

  const sourceHighlightRange = useMemo(() => {
    if (!cobolSource) return undefined;
    if (activeDivision === 'IDENTIFICATION') return divisionBounds.id;
    if (activeDivision === 'DATA') return divisionBounds.data;
    if (activeDivision === 'PROCEDURE') return divisionBounds.proc;
    return undefined;
  }, [cobolSource, activeDivision, divisionBounds]);

  const targetHighlightRange = useMemo(() => {
    if (!selectedFile) return undefined;
    return resolveTargetDivisionRange(selectedFile.content, selectedFile.relativePath, activeDivision);
  }, [selectedFile, activeDivision]);

  return (
    <div className="space-y-4" data-testid="cobol-transformation-view">
      <CodeComparisonWorkspace
        sourceCode={
          cobolSource ||
          '// The original COBOL source is not available from the server for this program.'
        }
        sourceFilename={cobolName}
        sourceLanguage="cobol"
        leftTitle="Original COBOL"
        leftBadgeLabel="COBOL"
        sourceHighlightRange={sourceHighlightRange}
        files={files}
        selectedFileIndex={selectedIndex}
        onSelectFile={onSelectFile}
        rightTitle="Generated Java"
        targetHighlightRange={targetHighlightRange}
        showDivisionMapping={Boolean(cobolSource)}
        activeDivision={activeDivision}
        onSelectDivision={handleSelectDivision}
        hasJobFile={jobFileIdx >= 0}
        hasModelFile={modelFileIdx >= 0}
        hasTaskletFile={taskletFileIdx >= 0}
      />

      <SectionTable
        title="Data Division → Java Model"
        subtitle="Each data item of the program and the Java field it became."
        headers={['Level', 'COBOL item', 'PICTURE / USAGE', 'Java type', 'Generated field']}
        empty="No data items could be read."
        rows={transformation.dataItems.map((item) => [
          item.level,
          item.cobolName,
          [item.picture ? `PIC ${item.picture}` : null, item.usage].filter(Boolean).join(' ') || NONE,
          item.inferredType,
          item.javaDeclaration ?? NONE,
        ])}
      />

      <SectionTable
        title="Procedure Division → Java Methods"
        subtitle="Each COBOL paragraph and the Java method it was turned into."
        headers={['COBOL paragraph', 'Java method']}
        empty="No paragraphs could be read."
        rows={transformation.paragraphs.map((paragraph) => [
          paragraph.cobolName,
          paragraph.javaMethod ?? NONE,
        ])}
      />

      <SectionTable
        title="Statements Mapping"
        subtitle="How the COBOL statements used by this program are written in Java."
        headers={['COBOL statement', 'Uses', 'Becomes in Java', 'First use in the program']}
        empty="No statements could be read."
        rows={transformation.statements.map((statement) => [
          statement.cobol,
          statement.count,
          statement.java,
          statement.example,
        ])}
      />
    </div>
  );
};

export default CobolTransformationView;

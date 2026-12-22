import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Search,
  AlertTriangle,
  Save,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import { apiClient } from '@/services/api/apiClient';
import { partnersApi, StudioFieldMapping } from '../../api/partners.api';
import { Button, Input, NumericInput } from '@/shared/ui';

type ConversionJobSummary = { id: string; status: string };
type ResultFileEntry = { relativePath: string; content: string };
type ResultBundleSummary = { files: ResultFileEntry[] };
import { LiveTsxRenderer } from '../../components/LiveTsxRenderer';
import { CodeEditor } from '../../components/CodeEditor';
import { isDisplayableCodeFile, findMatchingCodeFile, findMatchingMetadataFile } from '../../utils/screenGenerator';

export const PartnerFieldMappingPage: React.FC = () => {
  const { projectId = '', itemId = '' } = useParams<{ projectId: string; itemId: string }>();
  const navigate = useNavigate();

  const [mappings, setMappings] = useState<StudioFieldMapping[]>([]);
  const [mappingsLoading, setMappingsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [tsxCode, setTsxCode] = useState('');
  const [originalTsxCode, setOriginalTsxCode] = useState('');
  const [codeFilename, setCodeFilename] = useState('');
  const [metadata, setMetadata] = useState<any>(null);
  const [editMode, setEditMode] = useState<'form' | 'code'>('form');

  const reviewPath = `/partners/projects/${projectId}/items/${itemId}/review`;

  const loadData = useCallback(() => {
    let cancelled = false;
    setMappingsLoading(true);
    setLoadError(null);
    setSaveError(null);

    partnersApi
      .getScreenFieldMappings(projectId, itemId)
      .then((mappingData) => {
        if (cancelled) return;
        setMappings(mappingData);
        setSelectedId(mappingData[0]?.id ?? '');
        setMappingsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load field mappings.');
        setMappingsLoading(false);
      });

    Promise.all([
      apiClient.get<ConversionJobSummary[]>(`/projects/${projectId}/screens/${itemId}/conversions`),
      apiClient.get<{ name?: string }>(`/screens/${itemId}`).catch(() => null),
    ])
      .then(([jobs, screenData]) => {
        if (cancelled || !Array.isArray(jobs) || jobs.length === 0) return;
        const job = jobs.find((j) => j.status === 'COMPLETED') || jobs[0];
        if (!job?.id) return;
        const targetScreenName = screenData?.name || itemId;
        return apiClient.get<ResultBundleSummary>(`/conversions/${job.id}/result`).then((result) => {
          if (cancelled || !result?.files) return;
          const tsxFile = findMatchingCodeFile(
            result.files.filter(
              (f: ResultFileEntry) => f.relativePath.endsWith('.tsx') && isDisplayableCodeFile(f.relativePath),
            ),
            targetScreenName,
          );
          if (tsxFile) {
            setCodeFilename(tsxFile.relativePath);
            setOriginalTsxCode(tsxFile.content);
            const cachedCode = localStorage.getItem(`alsm_custom_code_${projectId}_${itemId}_${tsxFile.relativePath}`);
            setTsxCode(cachedCode || tsxFile.content);
          }
          const jsonFile = findMatchingMetadataFile(result.files, targetScreenName);
          if (jsonFile?.content) {
            try {
              const raw = JSON.parse(jsonFile.content);
              if (raw.fields && (!raw.labels || !raw.inputs)) {
                setMetadata({
                  ...raw,
                  labels: raw.fields
                    .filter((f: any) => f.kind === 'label' || f.kind === 'output')
                    .map((f: any) => ({
                      ...f,
                      initial: f.initial || (f.name ? `[${f.name}]` : ''),
                      color: (f.color || 'GREEN').toLowerCase(),
                    })),
                  inputs: raw.fields
                    .filter((f: any) => f.kind === 'input')
                    .map((f: any) => ({
                      ...f,
                      color: (f.color || 'GREEN').toLowerCase(),
                    })),
                  functionKeys: raw.functionKeys || [],
                });
              } else {
                setMetadata(raw);
              }
            } catch {
              // Ignore invalid JSON metadata
            }
          }
        });
      })
      .catch(() => {
        // Non-blocking conversion result fetch
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, itemId]);

  useEffect(() => {
    const cleanup = loadData();
    return cleanup;
  }, [loadData]);

  const selectedMapping = mappings.find((m) => m.id === selectedId) ?? mappings[0];

  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    mappings.forEach((m) => {
      const { minLength, maxLength, regexPattern } = m.componentMapping;
      if (minLength && maxLength && minLength > maxLength) {
        errors.push(`Field "${m.legacyField.name}": Min Length (${minLength}) cannot exceed Max Length (${maxLength}).`);
      }
      if (regexPattern) {
        try {
          new RegExp(regexPattern);
        } catch {
          errors.push(`Field "${m.legacyField.name}": Invalid regular expression pattern "${regexPattern}".`);
        }
      }
    });
    return errors;
  }, [mappings]);

  const handleUpdateCurrent = (fieldKey: string, value: unknown) => {
    setMappings((prev) =>
      prev.map((m) => {
        if (m.id === selectedId) {
          return {
            ...m,
            componentMapping: {
              ...m.componentMapping,
              [fieldKey]: value,
            },
          };
        }
        return m;
      }),
    );
  };

  const handleSave = async () => {
    if (validationErrors.length > 0) {
      setSaveError(validationErrors[0]);
      return;
    }

    setSaveError(null);
    setSavedMsg('');
    setLoading(true);

    try {
      let reconverted = false;
      try {
        await partnersApi.reconvertScreen(projectId, itemId, mappings);
        reconverted = true;
      } catch {
        await partnersApi.saveScreenFieldMapping(projectId, itemId, mappings);
      }

      setSavedMsg(
        reconverted
          ? 'Field mapping saved! Re-conversion triggered. Returning to review workspace...'
          : 'Field mapping updated! Returning to review workspace...',
      );
      setTimeout(() => {
        navigate(reviewPath);
      }, 700);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save field mapping. Please check your inputs and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCode = async () => {
    setSaveError(null);
    setSavedMsg('');
    setLoading(true);

    try {
      if (projectId && itemId && codeFilename) {
        localStorage.setItem(`alsm_custom_code_${projectId}_${itemId}_${codeFilename}`, tsxCode);
      }
      await partnersApi.saveScreenCode(projectId, itemId, tsxCode, codeFilename);
      setSavedMsg('TSX Code saved! Returning to review workspace...');
      setTimeout(() => {
        navigate(reviewPath);
      }, 700);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save component code. Please check your TSX code and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetCode = () => {
    if (originalTsxCode) {
      setTsxCode(originalTsxCode);
      if (projectId && itemId && codeFilename) {
        localStorage.removeItem(`alsm_custom_code_${projectId}_${itemId}_${codeFilename}`);
      }
    }
  };

  const filtered = mappings.filter((m) =>
    m.legacyField.name.toLowerCase().includes(search.toLowerCase()),
  );

  const liveMetadata = useMemo(() => {
    if (!metadata) return null;
    const patched = JSON.parse(JSON.stringify(metadata));
    mappings.forEach((m) => {
      const fieldName = m.legacyField.name;
      const { displayRow, displayCol } = m.componentMapping;
      if (displayRow !== undefined || displayCol !== undefined) {
        const input = patched.inputs?.find((i: any) => i.name === fieldName);
        if (input) {
          if (displayRow !== undefined && displayRow > 0) input.row = displayRow;
          if (displayCol !== undefined && displayCol > 0) input.col = displayCol;
        }
        const label = patched.labels?.find((l: any) => l.name === fieldName);
        if (label) {
          if (displayRow !== undefined && displayRow > 0) label.row = displayRow;
          if (displayCol !== undefined && displayCol > 0) label.col = displayCol;
        }
      }
    });
    return patched;
  }, [metadata, mappings]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Automated Field Mapping</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => navigate(reviewPath)} className="text-xs font-semibold space-x-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Review</span>
          </Button>
          {editMode === 'code' ? (
            <Button
              onClick={handleSaveCode}
              isLoading={loading}
              className="space-x-1.5 text-xs font-semibold bg-primary hover:bg-primary-hover text-white"
            >
              <Save className="w-4 h-4" />
              <span>Save Code &amp; Return</span>
            </Button>
          ) : (
            <Button
              onClick={handleSave}
              isLoading={loading}
              disabled={mappingsLoading || validationErrors.length > 0}
              className="space-x-1.5 text-xs font-semibold bg-primary hover:bg-primary-hover text-white"
            >
              <Save className="w-4 h-4" />
              <span>Save &amp; Re-convert</span>
            </Button>
          )}
        </div>
      </div>

      {savedMsg && (
        <div className="bg-[#ECFDF3] border border-[#ABEFC6] text-[#079455] p-4 rounded-xl text-sm font-medium flex items-center space-x-2">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {saveError && (
        <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl text-rose-700 text-xs font-medium flex items-start space-x-3">
          <XCircle className="w-5 h-5 flex-shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {validationErrors.length > 0 && editMode === 'form' && (
        <div className="bg-[#FFFAEB] border border-[#FEDF89] p-4 rounded-xl text-[#DC6803] text-xs flex items-start space-x-3 font-medium">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Validation errors found:</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="bg-[#FFFAEB] border border-[#FEDF89] p-4 rounded-xl text-[#DC6803] text-xs flex items-center space-x-3 font-medium">
        <AlertTriangle className="w-5 h-5 flex-shrink-0" />
        <span>Modifying this mapping will trigger a re-generation of the screen code upon saving.</span>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-2 border-b border-slate-200">
        <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setEditMode('form')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              editMode === 'form' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Field Mapping Form
          </button>
          <button
            type="button"
            onClick={() => setEditMode('code')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              editMode === 'code' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Direct TSX Code Editor
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {editMode === 'form'
            ? 'Select a field below to edit its component type, label, coordinates, and rules.'
            : 'Edit the generated React component code directly. Live preview updates in real-time.'}
        </p>
      </div>

      {editMode === 'code' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs px-1 flex-wrap gap-2">
              <span className="font-semibold text-slate-700">React Component Editor</span>
              <Button
                size="sm"
                onClick={handleSaveCode}
                isLoading={loading}
                className="text-xs font-semibold px-3 py-1 bg-primary hover:bg-primary-hover text-white space-x-1"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Code</span>
              </Button>
            </div>
            <CodeEditor
              code={tsxCode}
              onChange={setTsxCode}
              onSave={handleSaveCode}
              onReset={handleResetCode}
              isModified={Boolean(originalTsxCode && tsxCode !== originalTsxCode)}
              filename={codeFilename || `${itemId}.tsx`}
              height="580px"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-semibold text-slate-700">Live 3270 Screen Preview</span>
              <span className="text-emerald-600 text-[11px] font-medium">Synchronized</span>
            </div>
            <LiveTsxRenderer tsxCode={tsxCode} screenName={itemId} metadata={liveMetadata} />
          </div>
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4">
              Live Preview (Legacy Terminal)
            </h3>
            {tsxCode && liveMetadata ? (
              <LiveTsxRenderer tsxCode={tsxCode} screenName={itemId} metadata={liveMetadata} />
            ) : (
              <div className="text-slate-500 text-xs text-center py-8">
                Run conversion on this screen first to see the live terminal preview.
              </div>
            )}
          </div>

          {mappingsLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500 shadow-sm">
              Loading field mapping…
            </div>
          ) : loadError ? (
            <div className="bg-rose-50 border border-rose-200 p-6 rounded-xl text-rose-700 text-xs font-medium flex items-center justify-between shadow-sm">
              <div className="flex items-center space-x-3">
                <XCircle className="w-5 h-5 flex-shrink-0" />
                <span>{loadError}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={loadData} className="text-xs font-semibold space-x-1.5">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </Button>
            </div>
          ) : mappings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500 shadow-sm">
              No field mapping has been saved for this screen yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 shadow-sm">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Legacy Source Fields</h3>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none shrink-0" />
                  <input
                    type="text"
                    placeholder="Search fields..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full h-8 pl-9 pr-3 py-0 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-focus shadow-xs"
                  />
                </div>

                <div className="space-y-2 max-h-[480px] overflow-y-auto">
                  {filtered.map((item) => {
                    const isSelected = item.id === selectedId;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-brand-surface border-brand-accent shadow-xs'
                            : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="font-mono text-xs font-bold text-slate-900">{item.legacyField.name}</p>
                        <div className="text-[11px] text-slate-500 font-mono mt-1 space-y-0.5">
                          <p>
                            Type: <span className="text-[#244A70] font-semibold">{item.legacyField.type}</span>
                          </p>
                          <p>
                            Length: {item.legacyField.length} | Pos: {item.legacyField.position}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {selectedMapping && (
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-sm">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Component Mapping &amp; Validation —{' '}
                    <span className="font-mono text-slate-900 font-bold">{selectedMapping.legacyField.name}</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Component Type
                      </label>
                      <NativeSelect
                        value={selectedMapping.componentMapping.componentType}
                        onChange={(e) => handleUpdateCurrent('componentType', e.target.value)}
                        wrapperClassName="block w-full"
                        className="bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-focus shadow-xs font-mono font-medium"
                      >
                        <option value="Text Field">Text Field</option>
                        <option value="Password Input">Password Input</option>
                        <option value="Button (Primary)">Button (Primary)</option>
                      </NativeSelect>
                    </div>

                    <Input
                      label="Label Text"
                      value={selectedMapping.componentMapping.labelText}
                      onChange={(e) => handleUpdateCurrent('labelText', e.target.value)}
                    />
                  </div>

                  <div className="border-t border-slate-100 pt-4 space-y-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#244A70]">Layout Overrides</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Display Row (Override)"
                        type="number"
                        value={selectedMapping.componentMapping.displayRow ?? ''}
                        onChange={(e) =>
                          handleUpdateCurrent('displayRow', e.target.value ? parseInt(e.target.value, 10) : undefined)
                        }
                        placeholder="Leave blank to use default"
                      />
                      <Input
                        label="Display Col (Override)"
                        type="number"
                        value={selectedMapping.componentMapping.displayCol ?? ''}
                        onChange={(e) =>
                          handleUpdateCurrent('displayCol', e.target.value ? parseInt(e.target.value, 10) : undefined)
                        }
                        placeholder="Leave blank to use default"
                      />
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4 space-y-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#244A70]">Validation Rules</h4>

                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="required"
                        checked={Boolean(selectedMapping.componentMapping.isRequired ?? selectedMapping.componentMapping.required)}
                        onChange={(e) => handleUpdateCurrent('isRequired', e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#244A70] focus:ring-focus"
                      />
                      <label htmlFor="required" className="text-xs font-semibold text-slate-700 cursor-pointer">
                        Required Field
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <NumericInput
                        label="Min Length"
                        integer
                        min={0}
                        validateOnBlur
                        value={selectedMapping.componentMapping.minLength ?? ''}
                        onValueChange={(val) => handleUpdateCurrent('minLength', val === '' ? undefined : val)}
                      />
                      <NumericInput
                        label="Max Length"
                        integer
                        min={0}
                        validateOnBlur
                        value={selectedMapping.componentMapping.maxLength ?? ''}
                        onValueChange={(val) => handleUpdateCurrent('maxLength', val === '' ? undefined : val)}
                      />
                    </div>

                    <Input
                      label="Regex Pattern"
                      value={selectedMapping.componentMapping.regexPattern ?? ''}
                      onChange={(e) => handleUpdateCurrent('regexPattern', e.target.value)}
                      className="font-mono text-xs text-[#244A70] font-semibold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PartnerFieldMappingPage;

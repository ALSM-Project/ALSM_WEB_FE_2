export interface MethodMappingEntry {
  kind: string;
  originalName: string;
  targetName: string;
  relativePath?: string;
}

export type CodeLanguage = 'cobol' | 'java' | 'tsx' | 'typescript' | 'markdown' | 'json' | 'xml' | 'text';
export type DivisionKey = 'ALL' | 'IDENTIFICATION' | 'DATA' | 'PROCEDURE';

export type SyntaxTokenKind =
  | 'comment'
  | 'string'
  | 'keyword'
  | 'type'
  | 'annotation'
  | 'number'
  | 'plain';

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  text: string;
}

export interface GeneratedFileLike {
  relativePath: string;
  content: string;
  language?: string;
}

export interface GeneratedFileMeta {
  fileName: string;
  directory: string;
  badge: string;
  badgeClassName: string;
  selectedBadgeClassName: string;
}

export interface LineRange {
  start: number;
  end: number;
}

const COBOL_KEYWORDS = new Set(
  (
    'IDENTIFICATION DIVISION PROGRAM-ID AUTHOR DATE-WRITTEN ENVIRONMENT CONFIGURATION SOURCE-COMPUTER OBJECT-COMPUTER ' +
    'INPUT-OUTPUT SECTION DATA FILE WORKING-STORAGE LINKAGE LOCAL-STORAGE PROCEDURE PIC PICTURE VALUE COMP COMP-3 ' +
    'COMP-5 BINARY USAGE OCCURS REDEFINES TIMES FILLER MOVE TO ADD SUBTRACT MULTIPLY DIVIDE COMPUTE GIVING FROM ' +
    'BY INTO IF THEN ELSE END-IF EVALUATE WHEN OTHER END-EVALUATE PERFORM UNTIL VARYING THRU THROUGH TIMES ' +
    'DISPLAY UPON CONSOLE ACCEPT CALL USING RETURNING STOP RUN GOBACK EXIT OPEN CLOSE READ WRITE REWRITE DELETE ' +
    'INPUT OUTPUT I-O EXTEND NOT AND OR EQUAL GREATER LESS THAN IS ZERO ZEROS ZEROES SPACE SPACES COPY EXEC CICS ' +
    'SQL END-EXEC INITIALIZE SET SEARCH CONTINUE NEXT SENTENCE'
  ).split(/\s+/),
);

const JAVA_KEYWORDS = new Set(
  (
    'package import public private protected class interface enum record extends implements abstract final static ' +
    'void return if else for while do switch case default break continue try catch finally throw throws new ' +
    'this super true false null boolean byte short int long float double char var synchronized volatile transient ' +
    'instanceof'
  ).split(/\s+/),
);

const TSX_KEYWORDS = new Set(
  (
    'import export from default const let var function return if else for while do switch case break continue ' +
    'try catch finally throw new typeof instanceof in of as type interface enum extends implements async await ' +
    'true false null undefined'
  ).split(/\s+/),
);

/** Derive display metadata (basename, directory, concise file role badge) dynamically from any path. */
export function getGeneratedFileMeta(relativePath: string): GeneratedFileMeta {
  const parts = relativePath.split('/').filter(Boolean);
  const fileName = parts[parts.length - 1] || relativePath;
  const directory = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
  const lower = fileName.toLowerCase();

  if (lower.endsWith('tasklet.java')) {
    return {
      fileName,
      directory,
      badge: 'Tasklet',
      badgeClassName: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('model.java') || lower.endsWith('entity.java') || lower.endsWith('dto.java')) {
    return {
      fileName,
      directory,
      badge: 'Model',
      badgeClassName: 'bg-purple-50 text-purple-700 border-purple-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('job.java') || lower.endsWith('config.java')) {
    return {
      fileName,
      directory,
      badge: lower.endsWith('config.java') ? 'Config' : 'Job',
      badgeClassName: 'bg-blue-50 text-blue-700 border-blue-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('service.java')) {
    return {
      fileName,
      directory,
      badge: 'Service',
      badgeClassName: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('.java')) {
    return {
      fileName,
      directory,
      badge: 'Java',
      badgeClassName: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('.md')) {
    return {
      fileName,
      directory,
      badge: 'Report',
      badgeClassName: 'bg-amber-50 text-amber-800 border-amber-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('.tsx') || lower.endsWith('.jsx')) {
    return {
      fileName,
      directory,
      badge: 'React',
      badgeClassName: 'bg-sky-50 text-sky-700 border-sky-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('.ts') || lower.endsWith('.js')) {
    return {
      fileName,
      directory,
      badge: 'TS',
      badgeClassName: 'bg-slate-100 text-slate-700 border-slate-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  if (lower.endsWith('.json') || lower.endsWith('.xml') || lower.endsWith('.yml') || lower.endsWith('.yaml')) {
    return {
      fileName,
      directory,
      badge: 'Config',
      badgeClassName: 'bg-slate-100 text-slate-700 border-slate-200',
      selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
    };
  }
  return {
    fileName,
    directory,
    badge: 'File',
    badgeClassName: 'bg-slate-100 text-slate-700 border-slate-200',
    selectedBadgeClassName: 'bg-white/20 text-white border-white/25',
  };
}

/** Infer syntax highlighting language from file path. */
export function inferCodeLanguage(relativePath?: string, explicitLanguage?: string): CodeLanguage {
  const path = (relativePath || '').toLowerCase();
  if (path.endsWith('.java')) return 'java';
  if (path.endsWith('.tsx') || path.endsWith('.jsx')) return 'tsx';
  if (path.endsWith('.ts') || path.endsWith('.js')) return 'typescript';
  if (path.endsWith('.md')) return 'markdown';
  if (path.endsWith('.cbl') || path.endsWith('.cob') || path.endsWith('.cpy')) return 'cobol';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.xml')) return 'xml';

  const normalized = (explicitLanguage || '').toLowerCase();
  if (normalized === 'cobol' || normalized === 'java' || normalized === 'tsx' || normalized === 'typescript' || normalized === 'markdown' || normalized === 'json' || normalized === 'xml') {
    return normalized;
  }
  return 'text';
}

export function countCodeLines(content: string): number {
  if (!content) return 0;
  return content.split('\n').length;
}

/**
 * Select the most relevant generated file index for COBOL-to-Java comparison without
 * assuming every conversion produces a Tasklet, Model, or Job file.
 */
export function pickDefaultGeneratedFileIndex(
  files: GeneratedFileLike[],
  preferredDivision: DivisionKey = 'ALL',
  methodMappings: MethodMappingEntry[] = [],
): number {
  if (files.length <= 1) return 0;

  const findBySuffix = (suffixes: string[]) =>
    files.findIndex((f) => {
      const lower = f.relativePath.toLowerCase();
      return suffixes.some((suffix) => lower.endsWith(suffix));
    });

  if (preferredDivision === 'IDENTIFICATION') {
    const idx = findBySuffix(['job.java', 'config.java']);
    if (idx >= 0) return idx;
  } else if (preferredDivision === 'DATA') {
    const idx = findBySuffix(['model.java', 'entity.java', 'dto.java']);
    if (idx >= 0) return idx;
  } else if (preferredDivision === 'PROCEDURE') {
    const idx = findBySuffix(['tasklet.java', 'service.java']);
    if (idx >= 0) return idx;
  }

  // Prefer files referenced by real method mappings when available
  for (const entry of methodMappings) {
    const mappedPath = entry.relativePath?.toLowerCase();
    if (!mappedPath) continue;
    const mappedIdx = files.findIndex(
      (f) =>
        f.relativePath.toLowerCase() === mappedPath ||
        f.relativePath.toLowerCase().endsWith(`/${mappedPath.split('/').pop()}`),
    );
    if (mappedIdx >= 0 && files[mappedIdx].relativePath.toLowerCase().endsWith('.java')) {
      return mappedIdx;
    }
  }

  // Otherwise prioritize primary Java implementation files over conversion_report.md
  const prioritySuffixes = ['tasklet.java', 'service.java', 'model.java', 'job.java', 'config.java'];
  for (const suffix of prioritySuffixes) {
    const idx = files.findIndex((f) => f.relativePath.toLowerCase().endsWith(suffix));
    if (idx >= 0) return idx;
  }

  const firstJava = files.findIndex((f) => f.relativePath.toLowerCase().endsWith('.java'));
  if (firstJava >= 0) return firstJava;

  const firstCodeFile = files.findIndex((f) => !f.relativePath.toLowerCase().endsWith('.md'));
  return firstCodeFile >= 0 ? firstCodeFile : 0;
}

/** Detect actual division line boundaries in COBOL source text. */
export function resolveCobolDivisionBounds(cobolContent: string): {
  id: LineRange;
  env: LineRange;
  data: LineRange;
  proc: LineRange;
} {
  const lines = cobolContent.split('\n');
  let idStart: number | null = null;
  let envStart: number | null = null;
  let dataStart: number | null = null;
  let procStart: number | null = null;

  lines.forEach((line, idx) => {
    const upper = line.toUpperCase();
    if (idStart === null && upper.includes('IDENTIFICATION DIVISION')) idStart = idx + 1;
    else if (envStart === null && upper.includes('ENVIRONMENT DIVISION')) envStart = idx + 1;
    else if (dataStart === null && upper.includes('DATA DIVISION')) dataStart = idx + 1;
    else if (dataStart === null && upper.includes('WORKING-STORAGE SECTION')) dataStart = idx + 1;
    else if (procStart === null && upper.includes('PROCEDURE DIVISION')) procStart = idx + 1;
  });

  const safeIdStart = idStart ?? 1;
  const safeEnvStart = envStart ?? safeIdStart;
  const safeDataStart = dataStart ?? (procStart ? Math.max(1, procStart - 1) : safeEnvStart);
  const safeProcStart = procStart ?? lines.length;

  return {
    id: {
      start: safeIdStart,
      end: envStart && envStart > safeIdStart
        ? envStart - 1
        : dataStart && dataStart > safeIdStart
          ? dataStart - 1
          : Math.min(lines.length, safeIdStart + 10),
    },
    env: {
      start: safeEnvStart,
      end: dataStart && dataStart > safeEnvStart
        ? dataStart - 1
        : Math.min(lines.length, safeEnvStart + 10),
    },
    data: {
      start: safeDataStart,
      end: procStart && procStart > safeDataStart
        ? procStart - 1
        : Math.min(lines.length, safeDataStart + 35),
    },
    proc: {
      start: safeProcStart,
      end: lines.length,
    },
  };
}

/**
 * Find real line bounds inside the selected generated Java file corresponding to a division
 * or real method mapping entry. Returns undefined when no reliable target anchor exists in the file.
 */
export function resolveTargetDivisionRange(
  fileContent: string,
  relativePath: string,
  division: DivisionKey,
  methodMappings: MethodMappingEntry[] = [],
): LineRange | undefined {
  if (!fileContent || division === 'ALL') return undefined;
  const lines = fileContent.split('\n');
  const lowerPath = relativePath.toLowerCase();

  // Check real method mappings first for PROCEDURE division -> method declaration
  if (division === 'PROCEDURE' && methodMappings.length > 0) {
    const matchingMethods = methodMappings.filter(
      (entry) =>
        entry.kind === 'METHOD' &&
        (!entry.relativePath ||
          lowerPath.endsWith(entry.relativePath.toLowerCase()) ||
          entry.relativePath.toLowerCase().endsWith(lowerPath)),
    );
    for (const entry of matchingMethods) {
      const targetName = entry.targetName?.trim();
      if (!targetName) continue;
      const lineIdx = lines.findIndex((l) => new RegExp(`\\b${targetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`).test(l));
      if (lineIdx >= 0) {
        return {
          start: lineIdx + 1,
          end: Math.min(lines.length, lineIdx + 8),
        };
      }
    }
  }

  if (division === 'PROCEDURE' && (lowerPath.endsWith('tasklet.java') || lowerPath.endsWith('service.java'))) {
    const execIdx = lines.findIndex((l) => /\bexecute\s*\(/.test(l));
    if (execIdx >= 0) {
      return { start: execIdx + 1, end: Math.min(lines.length, execIdx + 12) };
    }
  }

  if (division === 'DATA' && (lowerPath.endsWith('model.java') || lowerPath.endsWith('entity.java') || lowerPath.endsWith('dto.java'))) {
    const fieldStart = lines.findIndex((l) => /^\s*(?:private|protected|public)\s+(?!class\b)/.test(l));
    if (fieldStart >= 0) {
      return { start: fieldStart + 1, end: Math.min(lines.length, fieldStart + 14) };
    }
  }

  if (division === 'IDENTIFICATION' && (lowerPath.endsWith('job.java') || lowerPath.endsWith('config.java'))) {
    const beanIdx = lines.findIndex((l) => /@(?:Configuration|Bean)|public\s+class\b/.test(l));
    if (beanIdx >= 0) {
      return { start: beanIdx + 1, end: Math.min(lines.length, beanIdx + 12) };
    }
  }

  const classIdx = lines.findIndex((l) => /\b(?:public\s+)?(?:class|interface|record)\s+\w+/.test(l));
  if (classIdx >= 0) {
    return { start: classIdx + 1, end: Math.min(lines.length, classIdx + 6) };
  }

  return undefined;
}

/** Lossless single-line tokenizer for lightweight syntax highlighting without extra dependencies. */
export function tokenizeCodeLine(line: string, language: CodeLanguage | string = 'text'): SyntaxToken[] {
  if (!line) return [{ kind: 'plain', text: '' }];
  const lang = language.toLowerCase();

  if (lang === 'cobol') {
    if (/^[\d\s]{6}[*/]/.test(line) || /^\s*\*/.test(line)) {
      return [{ kind: 'comment', text: line }];
    }
    const tokens: SyntaxToken[] = [];
    const pattern = /('[^']*'|"[^"]*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z][A-Za-z0-9-]*)|(\s+|.)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line)) !== null) {
      if (match[1]) tokens.push({ kind: 'string', text: match[1] });
      else if (match[2]) tokens.push({ kind: 'number', text: match[2] });
      else if (match[3]) {
        const word = match[3].toUpperCase();
        tokens.push({
          kind: COBOL_KEYWORDS.has(word) ? 'keyword' : 'plain',
          text: match[3],
        });
      } else {
        tokens.push({ kind: 'plain', text: match[4] });
      }
    }
    return tokens;
  }

  if (lang === 'java' || lang === 'tsx' || lang === 'typescript') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return [{ kind: 'comment', text: line }];
    }
    const keywordSet = lang === 'java' ? JAVA_KEYWORDS : TSX_KEYWORDS;
    const tokens: SyntaxToken[] = [];
    const pattern = /\/\/.*$|('[^'\\]*(?:\\.[^'\\]*)*'|"[^"\\]*(?:\\.[^"\\]*)*"|`[^`\\]*(?:\\.[^`\\]*)*`)|(@[A-Za-z_][A-Za-z0-9_]*)|(\b\d+(?:\.\d+)?[LlFfDd]?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+|.)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line)) !== null) {
      if (match[0].startsWith('//')) {
        tokens.push({ kind: 'comment', text: match[0] });
      } else if (match[1]) {
        tokens.push({ kind: 'string', text: match[1] });
      } else if (match[2]) {
        tokens.push({ kind: 'annotation', text: match[2] });
      } else if (match[3]) {
        tokens.push({ kind: 'number', text: match[3] });
      } else if (match[4]) {
        const word = match[4];
        if (keywordSet.has(word)) {
          tokens.push({ kind: 'keyword', text: word });
        } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && !/^[A-Z0-9_]+$/.test(word)) {
          tokens.push({ kind: 'type', text: word });
        } else {
          tokens.push({ kind: 'plain', text: word });
        }
      } else {
        tokens.push({ kind: 'plain', text: match[5] });
      }
    }
    return tokens;
  }

  if (lang === 'markdown') {
    if (/^\s*#{1,6}\s/.test(line)) return [{ kind: 'keyword', text: line }];
    if (/^\s*[-*]\s/.test(line) || /^\s*\|/.test(line)) return [{ kind: 'type', text: line }];
    return [{ kind: 'plain', text: line }];
  }

  return [{ kind: 'plain', text: line }];
}

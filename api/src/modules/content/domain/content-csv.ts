import { ContentMotion, ContentType } from './content.js';

export interface CsvRow {
  /** Line of the file, as a spreadsheet shows it. */
  line: number;
  file: string;
  label: string;
  type: ContentType;
  category: string;
  /** Null when the cell is empty: nobody has decided it. */
  motion: ContentMotion | null;
}

export interface CsvError {
  line: number;
  message: string;
}

/** A problem with the whole file, so no row can be trusted. */
export class InvalidCsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCsvError';
  }
}

const COLUMNS = [
  'archivo',
  'texto',
  'tipo',
  'categoria',
  'movimiento',
] as const;

const TYPES: Record<string, ContentType> = {
  letra: ContentType.Letter,
  numero: ContentType.Number,
  palabra: ContentType.Word,
  frase: ContentType.Phrase,
};
const MOTIONS: Record<string, ContentMotion | null> = {
  '': null,
  estatico: ContentMotion.Static,
  dinamico: ContentMotion.Dynamic,
};

/** Spreadsheets on Windows may save another encoding, which would break accents and Ñ silently. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new InvalidCsvError(
      'El CSV no está en UTF-8. En Excel, guárdalo como "CSV UTF-8 (delimitado por comas)".',
    );
  }
}

export function parseContentCsv(text: string): {
  rows: CsvRow[];
  errors: CsvError[];
} {
  const [header, ...records] = readRecords(text);
  const names = header?.cells.map(simplify) ?? [];
  const missing = COLUMNS.filter((name) => !names.includes(name));
  if (missing.length > 0) {
    throw new InvalidCsvError(
      `Faltan columnas en la primera fila: ${missing.join(', ')}.`,
    );
  }
  const rows: CsvRow[] = [];
  const errors: CsvError[] = [];
  for (const { line, cells } of records) {
    const cell = (name: (typeof COLUMNS)[number]) =>
      (cells[names.indexOf(name)] ?? '').normalize('NFC').trim();
    const type = TYPES[simplify(cell('tipo'))];
    const motion = MOTIONS[simplify(cell('movimiento'))];
    const empty = (['archivo', 'texto', 'categoria'] as const).filter(
      (name) => !cell(name),
    );
    const problems = [
      ...(cells.length > names.length
        ? [
            'tiene más celdas que columnas; usa comillas si un texto lleva comas',
          ]
        : []),
      ...(empty.length > 0 ? [`falta ${empty.join(', ')}`] : []),
      ...(type ? [] : ['el tipo debe ser LETRA, NUMERO, PALABRA o FRASE']),
      ...(motion === undefined
        ? ['el movimiento debe ser ESTATICO, DINAMICO o quedar vacío']
        : []),
    ];
    if (problems.length > 0 || !type || motion === undefined) {
      errors.push({ line, message: problems.join('; ') });
      continue;
    }
    rows.push({
      line,
      file: cell('archivo'),
      label: cell('texto'),
      type,
      category: cell('categoria'),
      motion,
    });
  }
  return { rows, errors };
}

/** Without accents or capitals: `Categoría` is the same as `categoria`. */
const simplify = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** Commas or semicolons (Excel in Spanish), with quotes. Blank lines are skipped. */
function readRecords(text: string): { line: number; cells: string[] }[] {
  const content = text.replace(/^\uFEFF/, '');
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const records: { line: number; cells: string[] }[] = [];
  let line = 1;
  let start = 1;
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  const endRecord = () => {
    cells.push(cell);
    if (cells.some((value) => value.trim())) {
      records.push({ line: start, cells });
    }
    cells = [];
    cell = '';
  };
  for (let i = 0; i < content.length; i++) {
    const char = content[i] ?? '';
    if (char === '\n') line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (content[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = '';
      quoted = true;
    } else if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (char === '\n') {
      endRecord();
      start = line;
    } else if (char !== '\r') cell += char;
  }
  if (quoted) {
    throw new InvalidCsvError(`Hay unas comillas sin cerrar (fila ${start}).`);
  }
  endRecord();
  return records;
}

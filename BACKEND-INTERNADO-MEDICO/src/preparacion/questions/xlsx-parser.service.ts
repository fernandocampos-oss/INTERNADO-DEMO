import * as xlsx from 'xlsx';
import { ApiError } from '../http/errors';
import { validateXlsxSecurity } from './xlsx-security';

export interface ParsedMetadata {
  procesoId?: string;
  plantillaVersion?: string;
  configuracionDigest?: string;
  modo?: string;
  numeroAlternativas?: number;
  totalPreguntasRequeridas?: number;
  raw: Record<string, string>;
}

export interface ParsedCategory {
  orden: number;
  codigo: string;
  nombre: string;
  aporteRequerido: number;
}

export interface RawParsedQuestionRow {
  fila: number; // 1-indexed row in Excel
  codigoOriginal?: string;
  categoriaCodigo?: string;
  enunciado: string;
  alternativas: string[];
  respuestaCorrecta?: string;
}

export interface ParsedWorkbookData {
  sheetName: string;
  questionsHeaders: string[];
  preguntas: RawParsedQuestionRow[];
  metadata?: ParsedMetadata;
  categorias?: ParsedCategory[];
}

/**
 * Parses an in-memory XLSX buffer and extracts workbook data while enforcing strict security:
 * - Validates buffer security (magic bytes, size, ZIP bomb, macros).
 * - Enforces EXACTLY one sheet per category file. Rejects multiple sheets.
 * - Prohibits formulas, external hyperlinks, cell comments, and formula injection strings.
 * - Ignores entirely blank rows.
 */
export function parseWorkbookInMemory(buffer: Buffer): ParsedWorkbookData {
  // 1. Initial security bounds & ZIP integrity
  validateXlsxSecurity(buffer);

  // 2. Read workbook in memory
  let wb: xlsx.WorkBook;
  try {
    wb = xlsx.read(buffer, {
      type: 'buffer',
      cellFormula: true,
      cellHTML: false,
      cellText: false,
    });
  } catch (err: any) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, 'INVALID_FILE_FORMAT', 'No se pudo interpretar el archivo XLSX');
  }

  // 3. Verify exactly one sheet exists
  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    throw new ApiError(400, 'NO_SHEETS_FOUND', 'El archivo no contiene hojas');
  }

  if (wb.SheetNames.length > 1) {
    throw new ApiError(
      400,
      'MULTIPLE_SHEETS_PROHIBITED',
      'El archivo debe contener exactamente una sola hoja de preguntas',
    );
  }

  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    throw new ApiError(400, 'EMPTY_SHEET', 'La hoja de preguntas está vacía');
  }

  // 4. Scan all cells across the sheet for formulas, comments, links, and injection strings
  for (const key of Object.keys(sheet)) {
    if (key.startsWith('!')) continue;
    const cell = sheet[key];
    if (!cell) continue;

    if (cell.f) {
      throw new ApiError(400, 'FORMULAS_PROHIBITED', 'No se permiten fórmulas en el archivo de preguntas');
    }

    if (cell.l) {
      throw new ApiError(400, 'LINKS_PROHIBITED', 'No se permiten enlaces externos en el archivo');
    }

    if (cell.c && cell.c.length > 0) {
      throw new ApiError(400, 'COMMENTS_PROHIBITED', 'No se permiten comentarios en el archivo');
    }

    if (typeof cell.v === 'string') {
      const trimmed = cell.v.trim();
      if (trimmed.startsWith('=')) {
        throw new ApiError(400, 'FORMULAS_PROHIBITED', 'No se permiten expresiones de fórmula en las celdas');
      }
      if (trimmed.startsWith('@') || /^[+-][A-Za-z_]/.test(trimmed)) {
        throw new ApiError(400, 'FORMULAS_PROHIBITED', 'No se permiten expresiones de fórmula en las celdas');
      }
    }
  }

  // 5. Parse rows
  const allRows = (xlsx.utils.sheet_to_json(sheet, { header: 1, blankrows: false }) as any[][]) || [];
  if (allRows.length === 0) {
    throw new ApiError(400, 'EMPTY_SHEET', 'La hoja de preguntas está vacía');
  }

  const headerRow = allRows[0] || [];
  const questionsHeaders: string[] = headerRow.map((h) => (h !== undefined && h !== null ? String(h).trim() : ''));

  // Build header map for flexible matching
  // Normalizes "Alternativa 1" or "ALTERNATIVA_1" to "ALTERNATIVA_1"
  const headerMap = new Map<string, number>();
  for (let c = 0; c < questionsHeaders.length; c++) {
    const colName = questionsHeaders[c];
    if (colName) {
      const canonicalKey = colName.toUpperCase().replace(/\s+/g, '_');
      headerMap.set(canonicalKey, c);
      headerMap.set(colName.toUpperCase(), c);
    }
  }

  const preguntas: RawParsedQuestionRow[] = [];

  for (let r = 1; r < allRows.length; r++) {
    const row = allRows[r] || [];
    // Check if entire row is empty
    const isEmpty = row.every((val) => val === null || val === undefined || String(val).trim() === '');
    if (isEmpty) continue;

    const fila = r + 1; // 1-indexed row number in Excel
    const enunciadoCol = headerMap.get('ENUNCIADO');
    const enunciado = enunciadoCol !== undefined ? String(row[enunciadoCol] ?? '').trim() : '';

    // Extract alternatives dynamically: checks ALTERNATIVA_1..N or ALTERNATIVA 1..N
    const alternativas: string[] = [];
    let altIdx = 1;
    while (headerMap.has(`ALTERNATIVA_${altIdx}`) || headerMap.has(`ALTERNATIVA ${altIdx}`)) {
      const colIdx = headerMap.get(`ALTERNATIVA_${altIdx}`) ?? headerMap.get(`ALTERNATIVA ${altIdx}`)!;
      const altVal = row[colIdx];
      alternativas.push(altVal !== undefined && altVal !== null ? String(altVal).trim() : '');
      altIdx++;
    }

    const respCol = headerMap.get('RESPUESTA_CORRECTA') ?? headerMap.get('RESPUESTA CORRECTA');
    const respuestaCorrecta = respCol !== undefined && row[respCol] !== undefined && row[respCol] !== null
      ? String(row[respCol]).trim()
      : undefined;

    const codOrigCol = headerMap.get('CODIGO_ORIGINAL');
    const codigoOriginal = codOrigCol !== undefined ? String(row[codOrigCol] ?? '').trim() : undefined;

    const catCodCol = headerMap.get('CATEGORIA_CODIGO');
    const categoriaCodigo = catCodCol !== undefined ? String(row[catCodCol] ?? '').trim().toUpperCase() : undefined;

    preguntas.push({
      fila,
      codigoOriginal,
      categoriaCodigo,
      enunciado,
      alternativas,
      respuestaCorrecta,
    });
  }

  return {
    sheetName,
    questionsHeaders,
    preguntas,
  };
}

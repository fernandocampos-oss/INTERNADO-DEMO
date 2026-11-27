import type { QuestionInput } from './questions.service';
import type { ParsedWorkbookData } from './xlsx-parser.service';
import type {
  ProcessCategoryTemplateItem,
  ProcessTemplateConfig,
} from './template.service';

export interface ValidationError {
  fila?: number;
  campo: string;
  codigoError: string;
  mensaje: string;
}

export interface ValidationSuccess {
  valid: true;
  data: QuestionInput[];
  errors: [];
}

export interface ValidationFailure {
  valid: false;
  data: null;
  errors: ValidationError[];
}

export type ValidationResult = ValidationSuccess | ValidationFailure;

export interface ValidateBatchOptions {
  parsed: ParsedWorkbookData;
  proceso: ProcessTemplateConfig;
  categoria?: ProcessCategoryTemplateItem;
  loteVersion?: number;
  // Fallback for legacy multi-category callers
  activeCategories?: ProcessCategoryTemplateItem[];
}

/**
 * Validates the parsed XLSX workbook data atomically for a specific category:
 * - Header structure (Enunciado, Alternativa 1..N, absence of solutions in Mode A).
 * - Row limits and count checks (cannot exceed categoria.aportePorUniversidad).
 * - Field validations (non-empty enunciado, non-empty N alternatives).
 * - Deterministic code generation: <COD_CAT>-L<VER>-P<POS>.
 * - Plaintext statements/alternatives are NEVER included in error messages or logs.
 */
export function validateQuestionBatch(options: ValidateBatchOptions): ValidationResult {
  const { parsed, proceso } = options;
  const errors: ValidationError[] = [];

  // Resolve target category: either passed directly or derived from activeCategories
  const categoria: ProcessCategoryTemplateItem | undefined =
    options.categoria ?? (options.activeCategories && options.activeCategories.length === 1 ? options.activeCategories[0] : undefined);

  const loteVersion = options.loteVersion ?? 1;

  if (!categoria) {
    // If activeCategories has multiple, find matching or throw error
    if (options.activeCategories && options.activeCategories.length > 0) {
      // Find category by sheetName or first category
      const matched = options.activeCategories.find(
        (c) => c.codigo.toUpperCase() === parsed.sheetName.toUpperCase() || c.nombre.toUpperCase() === parsed.sheetName.toUpperCase()
      );
      if (matched) {
        return validateQuestionBatch({ ...options, categoria: matched });
      }
    }
    return {
      valid: false,
      data: null,
      errors: [
        {
          campo: 'CATEGORIA',
          codigoError: 'CATEGORY_REQUIRED',
          mensaje: 'Se requiere una categoría válida para validar el lote de preguntas',
        },
      ],
    };
  }

  const expectedQuota = categoria.aportePorUniversidad;

  // 1. Header Structure Validation
  const rawHeaders = parsed.questionsHeaders || [];
  const normalizedHeaders = rawHeaders.map((h) => h.trim().toUpperCase().replace(/\s+/g, '_'));

  // Check Mode A prohibition of solution column
  if (proceso.modo === 'A') {
    const forbiddenCols = normalizedHeaders.filter((h) => h.includes('RESPUESTA') || h.includes('SOLUCION') || h.includes('CORRECTA'));
    if (forbiddenCols.length > 0) {
      errors.push({
        campo: 'PREGUNTAS.CABECERAS',
        codigoError: 'MODE_A_SOLUTION_NOT_ALLOWED',
        mensaje: 'El proceso en Modo A prohíbe la inclusión de columnas de respuesta o solución',
      });
    }
  }

  // Check Mode B requirement of solution column
  if (proceso.modo === 'B') {
    if (!normalizedHeaders.includes('RESPUESTA_CORRECTA')) {
      errors.push({
        campo: 'PREGUNTAS.CABECERAS',
        codigoError: 'MISSING_SOLUTION_COLUMN',
        mensaje: 'El proceso en Modo B requiere la columna RESPUESTA_CORRECTA',
      });
    }
  }

  // Required columns: ENUNCIADO and ALTERNATIVA_1..N
  if (!normalizedHeaders.includes('ENUNCIADO')) {
    errors.push({
      campo: 'PREGUNTAS.CABECERAS',
      codigoError: 'MISSING_REQUIRED_COLUMN',
      mensaje: 'Falta la columna requerida: Enunciado',
    });
  }

  for (let i = 1; i <= proceso.numeroAlternativas; i++) {
    if (!normalizedHeaders.includes(`ALTERNATIVA_${i}`)) {
      errors.push({
        campo: 'PREGUNTAS.CABECERAS',
        codigoError: 'MISSING_REQUIRED_COLUMN',
        mensaje: `Falta la columna requerida: Alternativa ${i}`,
      });
    }
  }

  // Check unexpected extra columns (allow ENUNCIADO, ALTERNATIVA_1..N, and optional legacy CODIGO_ORIGINAL / CATEGORIA_CODIGO / RESPUESTA_CORRECTA)
  const allowedHeaders = new Set<string>(['ENUNCIADO', 'CODIGO_ORIGINAL', 'CATEGORIA_CODIGO']);
  for (let i = 1; i <= proceso.numeroAlternativas; i++) {
    allowedHeaders.add(`ALTERNATIVA_${i}`);
  }
  if (proceso.modo === 'B') {
    allowedHeaders.add('RESPUESTA_CORRECTA');
  }

  for (const h of normalizedHeaders) {
    if (h && !allowedHeaders.has(h)) {
      errors.push({
        campo: 'PREGUNTAS.CABECERAS',
        codigoError: 'UNEXPECTED_COLUMN',
        mensaje: `Columna no permitida en la plantilla: ${h}`,
      });
    }
  }

  // 2. Row Limit and Count Checks
  const { preguntas } = parsed;

  if (preguntas.length === 0) {
    errors.push({
      campo: 'PREGUNTAS.FILAS',
      codigoError: 'NO_QUESTIONS_FOUND',
      mensaje: 'El archivo no contiene preguntas para cargar',
    });
  }

  if (preguntas.length > 1000) {
    errors.push({
      campo: 'PREGUNTAS.FILAS',
      codigoError: 'ROW_LIMIT_EXCEEDED',
      mensaje: 'El archivo excede el límite máximo de 1000 preguntas',
    });
  }

  if (preguntas.length > expectedQuota) {
    errors.push({
      campo: 'PREGUNTAS.FILAS',
      codigoError: 'CATEGORY_QUOTA_EXCEEDED',
      mensaje: `El archivo contiene ${preguntas.length} preguntas, pero la cuota asignada es como máximo de ${expectedQuota} preguntas para la categoría ${categoria.codigo}`,
    });
  }

  // 3. Row Field Validations
  const validatedQuestions: QuestionInput[] = [];
  const catCode = categoria.codigo ? categoria.codigo.trim().toUpperCase() : 'CAT';

  for (let index = 0; index < preguntas.length; index++) {
    const q = preguntas[index];
    const posicion = index + 1;

    // Deterministic question code generation: <COD_CAT>-L<VER>-P<POS>
    const generatedCode = `${catCode}-L${loteVersion}-P${String(posicion).padStart(2, '0')}`;
    const codigoOriginal = q.codigoOriginal && q.codigoOriginal.trim() ? q.codigoOriginal.trim() : generatedCode;

    // Enunciado
    if (!q.enunciado || !q.enunciado.trim()) {
      errors.push({
        fila: q.fila,
        campo: 'ENUNCIADO',
        codigoError: 'REQUIRED_FIELD',
        mensaje: 'El enunciado de la pregunta es obligatorio',
      });
    } else if (q.enunciado.trim().length > 4000) {
      errors.push({
        fila: q.fila,
        campo: 'ENUNCIADO',
        codigoError: 'FIELD_TOO_LONG',
        mensaje: 'El enunciado no puede exceder 4000 caracteres',
      });
    }

    // Alternativas
    if (!q.alternativas || q.alternativas.length !== proceso.numeroAlternativas) {
      errors.push({
        fila: q.fila,
        campo: 'ALTERNATIVAS',
        codigoError: 'INVALID_ALTERNATIVES_COUNT',
        mensaje: `La pregunta debe tener exactamente ${proceso.numeroAlternativas} alternativas`,
      });
    } else {
      for (let altIdx = 0; altIdx < q.alternativas.length; altIdx++) {
        const altText = q.alternativas[altIdx];
        if (!altText || !altText.trim()) {
          errors.push({
            fila: q.fila,
            campo: `ALTERNATIVA_${altIdx + 1}`,
            codigoError: 'REQUIRED_FIELD',
            mensaje: `El texto de la alternativa ${altIdx + 1} es obligatorio`,
          });
        } else if (altText.trim().length > 1000) {
          errors.push({
            fila: q.fila,
            campo: `ALTERNATIVA_${altIdx + 1}`,
            codigoError: 'FIELD_TOO_LONG',
            mensaje: `La alternativa ${altIdx + 1} no puede exceder 1000 caracteres`,
          });
        }
      }
    }

    // Mode B: respuesta correcta
    if (proceso.modo === 'B') {
      const rawResp = q.respuestaCorrecta !== undefined && q.respuestaCorrecta !== null ? q.respuestaCorrecta.trim() : '';
      if (!rawResp) {
        errors.push({
          fila: q.fila,
          campo: 'RESPUESTA_CORRECTA',
          codigoError: 'REQUIRED_FIELD',
          mensaje: 'En Modo B la respuesta correcta es obligatoria',
        });
      } else if (!/^[0-9]+$/.test(rawResp)) {
        errors.push({
          fila: q.fila,
          campo: 'RESPUESTA_CORRECTA',
          codigoError: 'INVALID_INTEGER',
          mensaje: 'La respuesta correcta debe ser un número entero',
        });
      } else {
        const pos = parseInt(rawResp, 10);
        if (pos < 1 || pos > proceso.numeroAlternativas) {
          errors.push({
            fila: q.fila,
            campo: 'RESPUESTA_CORRECTA',
            codigoError: 'POSITION_OUT_OF_BOUNDS',
            mensaje: `La respuesta correcta debe encontrarse entre 1 y ${proceso.numeroAlternativas}`,
          });
        }
      }
    }

    if (errors.length === 0) {
      validatedQuestions.push({
        codigoOriginal,
        categoriaId: categoria.id,
        enunciado: q.enunciado.trim(),
        alternativas: q.alternativas.map((texto, i) => ({
          posicion: i + 1,
          texto: texto.trim(),
        })),
        respuestaCorrecta: q.respuestaCorrecta ? q.respuestaCorrecta.trim() : undefined,
        posicion,
      });
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      data: null,
      errors,
    };
  }

  return {
    valid: true,
    data: validatedQuestions,
    errors: [],
  };
}

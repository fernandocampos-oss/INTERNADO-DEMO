import { createHash } from 'crypto';
import * as xlsx from 'xlsx';

export interface ProcessTemplateConfig {
  id: string;
  modo: 'A' | 'B';
  numeroAlternativas: number;
}

export interface ProcessCategoryTemplateItem {
  id: string;
  codigo: string;
  nombre: string;
  orden: number;
  aportePorUniversidad: number;
  cuotaExamen: number;
}

export interface GenerateCategoryTemplateInput {
  proceso: ProcessTemplateConfig;
  categoria: ProcessCategoryTemplateItem;
}

export interface GenerateTemplateInput {
  proceso: ProcessTemplateConfig;
  categorias: ProcessCategoryTemplateItem[];
}

/**
 * Computes deterministic canonical SHA-256 digest of process configuration.
 */
export function computeProcessConfigDigest(
  proceso: ProcessTemplateConfig,
  categorias: ProcessCategoryTemplateItem[],
): string {
  const sortedCategories = [...categorias].sort((a, b) => {
    if (a.orden !== b.orden) return a.orden - b.orden;
    return a.codigo.localeCompare(b.codigo);
  });

  const canonical = {
    procesoId: proceso.id.toLowerCase(),
    modo: proceso.modo,
    numeroAlternativas: proceso.numeroAlternativas,
    categorias: sortedCategories.map((c) => ({
      categoriaId: c.id.toLowerCase(),
      codigo: c.codigo.trim().toUpperCase(),
      nombre: c.nombre.trim(),
      orden: c.orden,
      aportePorUniversidad: c.aportePorUniversidad,
      cuotaExamen: c.cuotaExamen,
    })),
  };

  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

/**
 * Generates an official single-sheet Excel template XLSX buffer dynamically tailored to a specific category.
 * Visible columns strictly:
 * Enunciado | Alternativa 1 | Alternativa 2 | ... | Alternativa N
 * NO CODIGO_ORIGINAL, NO CATEGORIA_CODIGO, NO technical metadata, NO answer/solution columns.
 */
export function generateCategoryTemplateXlsx(input: GenerateCategoryTemplateInput): Buffer {
  const { proceso, categoria } = input;
  const headers: string[] = ['Enunciado'];
  for (let i = 1; i <= proceso.numeroAlternativas; i++) {
    headers.push(`Alternativa ${i}`);
  }
  if (proceso.modo === 'B') {
    headers.push('Respuesta Correcta');
  }

  const rows: any[][] = [headers];

  const wb = xlsx.utils.book_new();
  const rawName = categoria.codigo ? categoria.codigo.trim() : 'Preguntas';
  const safeSheetName = rawName.replace(/[:\\/?*\[\]]/g, '').trim().substring(0, 31) || 'Preguntas';
  const ws = xlsx.utils.aoa_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, safeSheetName);

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * Legacy multi-category generator kept for backwards compatibility in existing tests.
 */
export function generateProcessTemplateXlsx(input: GenerateTemplateInput): Buffer {
  if (input.categorias.length === 1) {
    return generateCategoryTemplateXlsx({ proceso: input.proceso, categoria: input.categorias[0] });
  }

  const { proceso, categorias } = input;
  const sortedCategories = [...categorias].sort((a, b) => {
    if (a.orden !== b.orden) return a.orden - b.orden;
    return a.codigo.localeCompare(b.codigo);
  });

  const totalPreguntasRequeridas = sortedCategories.reduce((sum, c) => sum + c.aportePorUniversidad, 0);
  const configDigest = computeProcessConfigDigest(proceso, sortedCategories);

  const metadataRows: any[][] = [
    ['CLAVE', 'VALOR'],
    ['PROCESO_ID', proceso.id.toLowerCase()],
    ['PLANTILLA_VERSION', 'V1'],
    ['CONFIGURACION_DIGEST', configDigest],
    ['MODO', proceso.modo],
    ['NUMERO_ALTERNATIVAS', String(proceso.numeroAlternativas)],
    ['TOTAL_PREGUNTAS_REQUERIDAS', String(totalPreguntasRequeridas)],
  ];

  const categoriesRows: any[][] = [
    ['ORDEN', 'CATEGORIA_CODIGO', 'CATEGORIA_NOMBRE', 'APORTE_REQUERIDO'],
  ];
  for (const cat of sortedCategories) {
    categoriesRows.push([cat.orden, cat.codigo.trim().toUpperCase(), cat.nombre.trim(), cat.aportePorUniversidad]);
  }

  const questionsHeaders: string[] = ['CODIGO_ORIGINAL', 'CATEGORIA_CODIGO', 'ENUNCIADO'];
  for (let i = 1; i <= proceso.numeroAlternativas; i++) {
    questionsHeaders.push(`ALTERNATIVA_${i}`);
  }
  if (proceso.modo === 'B') {
    questionsHeaders.push('RESPUESTA_CORRECTA');
  }

  const questionsRows: any[][] = [questionsHeaders];

  const wb = xlsx.utils.book_new();
  const wsMeta = xlsx.utils.aoa_to_sheet(metadataRows);
  const wsCats = xlsx.utils.aoa_to_sheet(categoriesRows);
  const wsQuestions = xlsx.utils.aoa_to_sheet(questionsRows);

  xlsx.utils.book_append_sheet(wb, wsMeta, 'METADATOS');
  xlsx.utils.book_append_sheet(wb, wsCats, 'CATEGORIAS');
  xlsx.utils.book_append_sheet(wb, wsQuestions, 'PREGUNTAS');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

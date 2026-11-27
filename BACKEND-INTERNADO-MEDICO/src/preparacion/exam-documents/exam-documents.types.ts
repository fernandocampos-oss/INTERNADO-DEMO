export interface DocumentAlternative {
  posicion: number;
  letra: string;
  texto: string;
}

export interface DocumentQuestion {
  numeroFinal: number;
  categoriaCodigo: string;
  categoriaNombre: string;
  enunciado: string;
  alternativas: DocumentAlternative[];
}

export interface ExamDocumentMetadata {
  anio?: number;
  procesoId: string;
  procesoCodigo: string;
  procesoNombre: string;
  examenId: string;
  totalPreguntas: number;
  composicionDigest: string;
  generadoAt: string;
}

export interface AnswerKeyItem {
  numeroFinal: number;
  categoriaCodigo: string;
  categoriaNombre: string;
  posicion: number;
  letra: string;
}

export interface GeneratedDocumentResult {
  buffer: Buffer;
  fileName: string;
  sha256: string;
}

export function positionToLetter(pos: number): string {
  if (pos >= 1 && pos <= 26) {
    return String.fromCharCode(64 + pos);
  }
  return `OPCION_${pos}`;
}

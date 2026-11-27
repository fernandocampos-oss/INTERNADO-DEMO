export interface ModeBCategoryReadinessDto {
  procesoCategoriaId: string;
  codigo: string;
  nombre: string;
  cuota: number;
  preguntasEfectivas: number;
  respuestasProtegidas: number;
  faltantes: number;
  ready: boolean;
}

export interface ModeBReadinessDto {
  procesoId: string;
  modo: 'A' | 'B';
  ready: boolean;
  totalRequeridas: number;
  preguntasEfectivas: number;
  respuestasProtegidas: number;
  faltantes: number;
  categorias: ModeBCategoryReadinessDto[];
}

export interface ProtectedAnswerRevealDto {
  versionId: string;
  posicion: number;
  letra: string;
}

export function positionToLetter(pos: number): string {
  if (pos < 1 || pos > 26) return String(pos);
  return String.fromCharCode(64 + pos);
}

export function letterToPosition(letter: string): number {
  const clean = letter.trim().toUpperCase();
  if (clean.length === 1 && clean >= 'A' && clean <= 'Z') {
    return clean.charCodeAt(0) - 64;
  }
  const parsed = parseInt(clean, 10);
  return Number.isInteger(parsed) ? parsed : 0;
}

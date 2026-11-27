export type DataRegPregunta = {
  cod_universidad: number;
  cod_especialidad: number;
  numero_pregunta: string;
  pregunta: string;
  alternativa: string;
  activa: boolean;
  cod_cuestionario: number;
};

export type DataExcel = {
  NRO: string;
  PREGUNTA: string;
  ALTERNATIVA: string;
};

export type ContenidoExcel = {
  alternativa: string;
  numero_pregunta: string;
  pregunta: string;
};

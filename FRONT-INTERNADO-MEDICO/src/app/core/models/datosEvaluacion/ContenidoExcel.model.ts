export interface ResContenidoExcel {
    codResultado: number;
    mensaje: string | string[];
    datos: ResContenidoExcelData[];
}

export interface ResContenidoExcelData {
    alternativa: string;
    numero_pregunta: string;
    pregunta: string;
}

export interface ReqImportArchivo {
    codUniversidad: number;
    codEspecialidad: number;
    activa: boolean;
    codCuestionario: number;
    excelDatos: ReqImportArchivoExcelData[];
}

export interface ReqImportArchivoExcelData {
    alternativa: string;
    numero_pregunta: string;
    pregunta: string;
}

export interface ReqPreguntasPorUnivPorEsp {
    idUni: string;
    idEsp: string;
}

export interface ResPreguntasPorUnivPorEsp {
    codResultado: number;
    mensaje: string;
    datos: ResPreguntasPorUnivPorEspData[];
}

export interface ResPreguntasPorUnivPorEspData {
    idDato: number;
    activa: false;
    alternativa: string;
    codCuestionario: string;
    codEspecialidad: string;
    codUniversidad: string;
    fechaActualizacion: Date | null;
    fechaCreacion: Date;
    nroPregunta: string;
    pregunta: string;
}

export interface ReqDataPregunta {
    idPreguntas: string[];
}

export interface DataPreguntaPorNro {
    idEspecialidad: number;
    nroPregunta: string;
    pregunta: string;
    datosNroPregunta: ResPreguntasPorUnivPorEspData[];
}

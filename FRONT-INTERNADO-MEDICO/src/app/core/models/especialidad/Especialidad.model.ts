export interface ResEspecialidad {
    codResultado: number;
    mensaje: string;
    datos: ResEspecialidadData[];
}

export interface ResEspecialidadData {
    idEspecialidad: number;
    descripcion: string;
    cantidadPreguntaLimite: number;
    fechaCreacion: string;
    fechaActualizacion: string | null;
}

export interface EspecialidadDataIndice extends ResEspecialidadData {
    indexTab: number;
}

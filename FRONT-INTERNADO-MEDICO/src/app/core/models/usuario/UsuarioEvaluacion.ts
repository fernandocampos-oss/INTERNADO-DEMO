export interface ResUsuarioDato {
    codResultado: number;
    mensaje: string;
    data: ResUsuarioDatoData;
}

export interface ResUsuarioInternoDato {
    codResultado: number;
    mensaje: string;
    datos: ResUsuarioInternoData[];
}

export interface ResUsuarioDatoData {
    habilitado: boolean;
    codEspecialidad: number;
    rol: number;
    horaInicio: Date;
    horaFin: Date;
    acuerdo: boolean;
    fechaCreacion: Date;
    fechaActualizacion: Date | null;
    username: string;
    nombreApellido: string;
    etapaRegistroPregunta: null | number;
}

export interface ResUsuarioInternoData {
    acuerdo: boolean;
    codEspecialidad: number;
    descripcionEspecialidad: string;
    habilitado: boolean;
    horaFin: Date | string;
    horaInicio: Date | string;
    nombresApellidos: string;
    rol: number;
    username: string;
}

export interface ReqActualizacionHora {
    horaIni: Date | string | null;
    horaFin: Date | string | null;
}

export interface ReqActualizacionEtapa {
    etapa: number;
}

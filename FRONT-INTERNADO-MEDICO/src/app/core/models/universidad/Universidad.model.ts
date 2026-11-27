export interface ResUniversidad {
    codResultado: number;
    mensaje: string;
    datos: ResUniversidadData[];
}

export interface ResUniversidadData {
    idUniv: number;
    nombreUniv: string;
    habilitado: boolean;
    fechaCreacion: string;
    fechaActualizacion: string | null;
}

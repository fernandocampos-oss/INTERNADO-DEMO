export interface ResUserSede {
    codResultado: number;
    mensaje: string;
    datos: ResUserSedeData[];
}

export interface ResUserSedeData {
    idUsuarioSede: number,
    idUsuario: number,
    idDede: number
}

export interface VacantDataIndice extends ResUserSedeData {
    indexTab: number;
}

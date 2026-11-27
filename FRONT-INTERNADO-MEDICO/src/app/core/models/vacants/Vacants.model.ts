export interface ResVacant {
    codResultado: number;
    mensaje: string;
    datos: ResVacantData[];
}

export interface ResVacantData {
    idVacante?: number;
    cantidad: number;
    ipress?: string | null;
    red?: string | null;
    sede?: string | null;
    nivel?: string | null;
    asignado: number;
    libre: number;
    idIpress: number;
}

export interface VacantDataIndice extends ResVacantData {
    indexTab: number;
}

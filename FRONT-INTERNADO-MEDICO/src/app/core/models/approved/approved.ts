export interface ResContenidoExcelApproved {
    codResultado: number;
    mensaje: string | string[];
    datos: ResContenidoExcelDataApproved[];
}

export interface ResContenidoExcelDataApproved {
    dni: string;
    nombre: string;
    orden: number;
    universidad: string;
    puntaje: number;
    sede_id: number;
    sedeId: number;
    sedeNombre: string;
    idIpress: number;
    idAprobado: number;
    value: number;
    estado: boolean;
    renuncio: boolean;
    ausente: boolean;
    ipress: string;
    red: string;
    nivelDescripcion: string;
    fechaAsignacionActualizacion: Date;
}

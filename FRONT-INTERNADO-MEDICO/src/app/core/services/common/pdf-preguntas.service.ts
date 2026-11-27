import {inject, Injectable} from '@angular/core';
import * as pdfMake from 'pdfmake/build/pdfmake';
import * as pdfFonts from 'pdfmake/build/vfs_fonts';
import {DataPreguntaPorNro} from '@core/models/datosEvaluacion/ContenidoExcel.model';
import {EspecialidadService} from '../especialidad.service';
import {RptaExamenInternado} from '@core/enums/ResExamenInternado';
import Swal from 'sweetalert2';
import {SwalConfig} from '@core/configs/swal-config';

(pdfMake as any).vfs = pdfFonts.pdfMake.vfs;

interface DataPreguntaPorEsp {
    idEspecialidad: number;
    descripcionEspecialidad: string;
    cantidadLimitePreguntas: number;
    preguntas: DataPreguntaPorNro[];
}

@Injectable({
    providedIn: 'root',
})
export class PdfPreguntasService {
    private especialidadSvc = inject(EspecialidadService);

    constructor() {
    }

    generarPdf(
        datosPreguntasPorNros: DataPreguntaPorNro[],
        random: boolean
    ): void {
        const datosPreguntasPorEsps: DataPreguntaPorEsp[] = [];
        this.especialidadSvc.getEspecialidades().subscribe({
            next: (rpta) => {
                if (rpta.codResultado === RptaExamenInternado.NO_DATA) {
                    Swal.fire({
                        position: SwalConfig.MESSAGE_POSITION,
                        icon: 'info',
                        title: rpta.mensaje,
                        showConfirmButton: false,
                        timer: SwalConfig.MESSAGE_DURATION,
                    });
                    return;
                }
                for (const dato of rpta.datos) {
                    const preguntasPorEsps = datosPreguntasPorNros.filter(
                        (datoPreguntaPorNro) =>
                            datoPreguntaPorNro.idEspecialidad ===
                            dato.idEspecialidad
                    );
                    const dataPreguntaPorEsp = {
                        idEspecialidad: dato.idEspecialidad,
                        descripcionEspecialidad: dato.descripcion,
                        cantidadLimitePreguntas: dato.cantidadPreguntaLimite,
                        preguntas: preguntasPorEsps,
                    };
                    datosPreguntasPorEsps.push(dataPreguntaPorEsp);
                }
                for (const datoPreguntaPorEsp of datosPreguntasPorEsps) {
                    if (
                        datoPreguntaPorEsp.preguntas.length >
                        datoPreguntaPorEsp.cantidadLimitePreguntas
                    ) {
                        datoPreguntaPorEsp.preguntas.splice(
                            datoPreguntaPorEsp.preguntas.length - 2,
                            2
                        );
                    }
                }
                const documentDefinition = this.getDocumentDefinition(
                    datosPreguntasPorEsps,
                    random
                );
                (pdfMake as any).createPdf(documentDefinition).open();
            },
            error: (e) => {
                if (e.error.codResultado === RptaExamenInternado.INFO) {
                    Swal.fire({
                        position: SwalConfig.MESSAGE_POSITION,
                        icon: 'warning',
                        title: e.error.mensaje,
                        showConfirmButton: false,
                        timer: SwalConfig.MESSAGE_DURATION,
                    });
                    return;
                }
                if (e.error.codResultado === RptaExamenInternado.ERROR) {
                    Swal.fire({
                        position: SwalConfig.MESSAGE_POSITION,
                        icon: 'error',
                        title: 'Ha ocurrido un error',
                        showConfirmButton: false,
                        timer: SwalConfig.MESSAGE_DURATION,
                    });
                    return;
                }
            },
        });
    }

    private getDocumentDefinition(
        datosPreguntasPorEsps: DataPreguntaPorEsp[],
        random: boolean
    ) {
        let preguntas = [];
        let alternativas = [];
        let nro = 0;
        let datosAreas = datosPreguntasPorEsps;
        const datosPreguntasPorEspsConNroRandom = datosPreguntasPorEsps.map(
            (datoPreguntaPorEsp) => {
                return {
                    ...datoPreguntaPorEsp,
                    nroRandom: Math.round(Math.random() * 10000),
                };
            }
        );
        datosPreguntasPorEspsConNroRandom.sort(
            (a, b) => a.nroRandom - b.nroRandom
        );
        if (random) {
            datosAreas = datosPreguntasPorEspsConNroRandom;
        }
        for (const datoPreguntaPorEsp of datosAreas) {
            const objDatoEspecialidad = {
                text: 'ÁREA: ' + datoPreguntaPorEsp.descripcionEspecialidad,
                margin: [0, 0, 0, 5],
                style: 'header',
                alignment: 'center',
            };
            for (const datoPreguntaPorNro of datoPreguntaPorEsp.preguntas) {
                nro++;
                const objDatoPreguntaPorNro = {
                    text: '\n' + nro + '.- ' + datoPreguntaPorNro.pregunta + '',
                    margin: [0, 0, 0, 5],
                    style: 'header',
                };
                for (const dataNroPregunta of datoPreguntaPorNro.datosNroPregunta) {
                    const objDatoAlternativa = {
                        text: dataNroPregunta.alternativa,
                        listType: 'none',
                    };
                    alternativas.push(objDatoAlternativa);
                }
                const objAlternativaPorNro = {
                    ul: alternativas,
                };
                preguntas.push(
                    objDatoEspecialidad,
                    objDatoPreguntaPorNro,
                    objAlternativaPorNro
                );
                alternativas = [];
            }
        }
        const documentDefinition = {
            content: [
                {
                    text: 'Programa de Internado Médico ESSALUD 2027 \n Examen de Conocimiento',
                    margin: [0, 0, 0, 10],
                    style: 'header',
                    alignment: 'center',
                },
                ...preguntas,
            ],
            styles: {
                header: {
                    bold: true,
                    fontSize: 10,
                },
            },
            defaultStyle: {
                fontSize: 9,
            },
        };
        return documentDefinition;
    }

    generatePdfMultiples(title: string, dataSource: any[], isHorizontal?: boolean) {
        const document = this.getPdfMultiplesDefinition(dataSource, isHorizontal);
        // @ts-ignore
        pdfMake.createPdf(document).open();
    }

    getPdfMultiplesDefinition(dataSource: any[], isHorizontal?: boolean) {
        let document = {
            /*header: {

                layout: 'noBorders',
                table: {

                    widths: [300, 150, 150],
                    body: [
                        [

                            {
                                text: 'ggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggg',
                                width: 100,
                                margin: 10
                            },
                            {
                                image: 'data:image/png;base64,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',
                                width: 100,

                                margin: 10
                            },
                            {
                                image: 'data:image/png;base64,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',
                                width: 100,
                                margin: 10
                            }
                        ],

                    ]
                },
                margin: [0, 100, 0, 0]
            },*/

            footer: {
                layout: 'noBorders',
                table: {

                    widths: [300, 150, 150],
                    body: [
                        /* Texto institucional oculto temporalmente; descomentar esta fila para recuperarlo.
                        [
                            {
                                text: 'Esta es una copia autenticada imprimible de un documento electrónico archivado por ESSALUD, aplicando lo dispuesto por el Art. 25 del D.S. 070-2013- PCM y la Tercera Disposición Complementaria Final del D.S. 026-2016-PCM.',
                                colSpan: 3,
                                color: '#6c757d',
                                fontSize: 10,
                                alignment: 'justify',
                                margin: [50, -60, 65, -100]  // left, top, right, bottom
                            },{},{}
                        ],
                        */
                        [

                            {
                                image: 'data:image/png;base64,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',
                                width: 150,
                                margin: [30, 0, 0, 0],
                            },
                            {
                                //esta es una imagen en blanco para no romper con la estructura
                                image: 'data:image/png;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAYGBgYGBgcICAcKCgkKCg4NDAwNDhUPEA8QDxUgFBgUFBgUIB0jHBocIx0zKCQkKDM7Mi8yO0hAQEhaVlp2dp8BBgYGBgYGBwgIBwoKCQoKDg0MDA0OFQ8QDxAPFSAUGBQUGBQgHSMcGhwjHTMoJCQoMzsyLzI7SEBASFpWWnZ2n//CABEIAfIDUgMBIQACEQEDEQH/xAAYAAEBAQEBAAAAAAAAAAAAAAAAAQIDCP/aAAgBAQAAAAD1SAAAAAAAAAAAAAABnQAAAAxsAAAAAAAAAAHPoAAABnQAAAAAAAAAAAADGwAAAAAAABnQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEoAAAAAAAAAAAAAAAAAAAAEoAAAAAAAAAAAASgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABKAAAAAAAAAAAJQAAAAAAAAAABy6gABKAAAAAASgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAASgAAAAAAAAAEoABKAAlAAAAAAAAAAAAAAAAAAAABKAAAlBKCUCVKAAAAAAAAAAAAAAAABKAAAAAAAEoAAAAAAAAAAAAAAAAAAAAAAAAAAAACUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABKAAAAAAAAAAAAAAAAAAAAAEoAAAAAAAACUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABnQAAAAIoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAZ0EoAAAAAASgAAAlAAAAAAAAAAABx7AAJQAAAAAEoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEoAAJQAAAlAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJQAAAAAASgBKAAAAAAAAAAAAAlAAAAMbAEoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJQAAAAAAAACUAAAAAAAAAAABKAAAAAAAAAAAAAAAAAAAAAAAAllAAAAAAAJQlCUSgAAAAAAAAAJQAAAAAAAAAAAASgAAHPoAAAJQAAAAAAAAAAAAAAAAAAAAAAACKAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEvDuAAAAAlAAAAAAcuoAAAAAAAAAAAAAAAAAAJQAAAAAAAAAAGNgAAAEoAAAAAAAAAAAAAAAAAAAH//xAAWAQEBAQAAAAAAAAAAAAAAAAAAAQL/2gAIAQIQAAAAAAAAAAAGNgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABKAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGNgAAAAAAAAAAAAAAAAAAAAAAAAAAA//8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAxAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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',
                                width: 100,
                                alignment: 'right',
                                margin: [0, 0, -40, 30], // left, top, right, bottom
                            },{}
                        ],

                    ]
                },
                margin: [0, -50, 0, 0]

            },
            content: dataSource,
            styles: {

                cabezera: {
                    fontSize: 8,
                    margin: [0, 0, 0, 0],
                    alignment: 'center'
                },
                title: {
                    fontSize: 16,
                    bold: true,
                    margin: [0, 40, 0, 0],
                    alignment: 'center'
                },
                credencial: {
                    fontSize: 16,
                    bold: true,
                    margin: [0, 10, 0, 0],
                    alignment: 'center'
                },
                acredita: {
                    fontSize: 16,
                    margin: [0, 35, 0, 0],
                    alignment: 'center',
                    bold: false,
                },
                nombre: {
                    fontSize: 16,
                    margin: [0, 40, 0, 40],
                    alignment: 'center',
                    bold: true,
                }

            },
            pageSize: 'A4',
            pageMargins: [25, 25, 25, 25],
            pageOrientation: isHorizontal ? 'landscape' : 'portrait',
        }
        return document;
    }
}

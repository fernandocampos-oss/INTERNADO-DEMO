import { Component, inject, OnInit } from '@angular/core';
import { SwalConfig } from '@core/configs/swal-config';
import { RptaExamenInternado } from '@core/enums/ResExamenInternado';
import {
    DataPreguntaPorNro,
    ReqImportArchivo,
    ResContenidoExcelData,
    ResPreguntasPorUnivPorEspData,
} from '@core/models/datosEvaluacion/ContenidoExcel.model';
import { ObjectSelect, ObjectSelected } from '@core/models/select/Select.model';

import { ResUsuarioInternoData } from '@core/models/usuario/UsuarioEvaluacion';
import { PdfPreguntasService } from '@core/services/common/pdf-preguntas.service';
import { DatosEvaluacionService } from '@core/services/datos-evaluacion.service';
import { EspecialidadService } from '@core/services/especialidad.service';
import { UniversidadService } from '@core/services/universidad.service';
import { UsuarioInternoService } from '@core/services/usuario-interno.service';
import Swal from 'sweetalert2';
import { DataLocalStorage } from '@core/enums/DataLocalStorage.enum';

@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit {
    private universidadSvc = inject(UniversidadService);
    private especialidadSvc = inject(EspecialidadService);
    private datosSvc = inject(DatosEvaluacionService);
    private usuarioSvc = inject(UsuarioInternoService);
    private datosEvaluacionSvc = inject(DatosEvaluacionService);
    private pdfPreguntasSvc = inject(PdfPreguntasService);
    isBlocking = false;
    universidades!: ObjectSelect[];
    especialidades!: ObjectSelect[];
    selectedUniversidad!: ObjectSelected;
    selectedEspecialidad!: ObjectSelected;
    documentos: File[] = [];
    excelDatos!: ResContenidoExcelData[];
    usuarioInternoDatos!: ResUsuarioInternoData[];
    datosPreguntasPorNros: DataPreguntaPorNro[] = [];
    public rol?: string | null;

    constructor() {}

    ngOnInit(): void {
        this.getUniversidades();
        this.getEspecialidades();
        this.getUsuariosInternos();
        this.getPreguntasPorNro();
        this.rol = localStorage.getItem(DataLocalStorage.ROL);
    }

    getUniversidades(): void {
        this.universidadSvc.getUniversidades().subscribe({
            next: (rpta) => {
                this.universidades = rpta.datos.map((dato) => {
                    return {
                        label: dato.nombreUniv,
                        value: dato.idUniv,
                    };
                });
            },
            error: () => {},
        });
    }

    getEspecialidades(): void {
        this.especialidadSvc.getEspecialidades().subscribe({
            next: (rpta) => {
                this.especialidades = rpta.datos.map((dato) => {
                    return {
                        label: dato.descripcion,
                        value: dato.idEspecialidad,
                    };
                });
            },
            error: () => {},
        });
    }

    getUsuariosInternos(): void {
        this.usuarioSvc.getUsuariosInternos().subscribe({
            next: (rpta) => {
                // console.log(rpta);
                if (rpta.codResultado === RptaExamenInternado.INFO) {
                    Swal.fire({
                        position: SwalConfig.MESSAGE_POSITION,
                        icon: 'warning',
                        title: rpta.mensaje,
                        showConfirmButton: false,
                        timer: SwalConfig.MESSAGE_DURATION,
                    });
                    return;
                }
                if (rpta.codResultado === RptaExamenInternado.ERROR) {
                    Swal.fire({
                        position: SwalConfig.MESSAGE_POSITION,
                        icon: 'error',
                        title: 'Ha ocurrido un error',
                        showConfirmButton: false,
                        timer: SwalConfig.MESSAGE_DURATION,
                    });
                    return;
                }
                const horaMapDatos: ResUsuarioInternoData[] = rpta.datos
                    .map((dato) => {
                        return {
                            acuerdo: dato.acuerdo,
                            codEspecialidad: dato.codEspecialidad,
                            descripcionEspecialidad:
                                dato.descripcionEspecialidad,
                            habilitado: dato.habilitado,
                            horaFin: dato.horaFin
                                ? new Date(dato.horaFin).toTimeString()
                                : 'No finalizado',
                            horaInicio: dato.horaInicio
                                ? new Date(dato.horaInicio).toTimeString()
                                : 'No iniciado',
                            nombresApellidos: dato.nombresApellidos,
                            rol: dato.rol,
                            username: dato.username,
                        };
                    })
                    .filter((dato) => dato.rol !== 1);
                this.usuarioInternoDatos = horaMapDatos;
            },
            error: () => {},
        });
    }

    getPreguntasPorNro(): void {
        this.datosEvaluacionSvc.getPreguntas().subscribe({
            next: (rpta) => {
                if (rpta.codResultado === RptaExamenInternado.NO_DATA) {
                    return;
                }
                const preguntasSeleccionadas = rpta.datos.filter(
                    (dato) => !dato.activa
                );
                const dataPreguntaPorUnivPorEsp = preguntasSeleccionadas.reduce(
                    (result: any, item) => {
                        const key = `${item.codUniversidad}_${item.codEspecialidad}`;
                        if (!result[key]) {
                            result[key] = [];
                        }
                        result[key].push(item);
                        return result;
                    },
                    {}
                );
                const datosPreguntasPorUnivPorEsp: ResPreguntasPorUnivPorEspData[][] =
                    Object.values(dataPreguntaPorUnivPorEsp);
                // console.log(groupedArray);
                datosPreguntasPorUnivPorEsp.forEach(
                    (groupArray: ResPreguntasPorUnivPorEspData[]) => {
                        const dataPreguntaPorNro = groupArray.reduce(
                            (result: any, item) => {
                                const nroPregunta = item.nroPregunta;
                                const pregunta = item.pregunta;
                                const idEspecialidad = item.codEspecialidad;
                                if (!result[nroPregunta]) {
                                    result[nroPregunta] = {
                                        idEspecialidad,
                                        nroPregunta,
                                        pregunta,
                                        datosNroPregunta: [],
                                    };
                                }
                                result[nroPregunta].datosNroPregunta.push(item);
                                return result;
                            },
                            {}
                        );
                        const datosPreguntasPorNro: DataPreguntaPorNro[] =
                            Object.values(dataPreguntaPorNro);
                        // console.log(datosPreguntasPorNro);
                        this.datosPreguntasPorNros.push(
                            ...datosPreguntasPorNro
                        );
                    }
                );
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

    onUpload(event: Event) {
        const input = event.target as HTMLInputElement;
        if (!input.files?.length) {
            return;
        }
        const archivoCap = input.files[0];
        this.documentos.splice(0, 1);
        this.documentos.push(archivoCap);
        try {
            const formDatos = new FormData();
            this.documentos.forEach((archivo) => {
                formDatos.append('archivo', archivo);
            });
            this.isBlocking = true;
            this.datosSvc.verContenidoExcel(formDatos).subscribe({
                next: (rpta) => {
                    this.excelDatos = rpta.datos;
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
                complete: () => {
                    this.isBlocking = false;
                },
            });
        } catch (error) {
            console.log(error);
        }
    }

    guardarPreguntas(): void {
        if (
            !this.selectedUniversidad ||
            !this.selectedEspecialidad ||
            !this.excelDatos
        ) {
            Swal.fire(
                'Debe seleccionar los campos obligatorios',
                '',
                'warning'
            );
            return;
        }
        try {
            const formDatos = new FormData();
            this.documentos.forEach((archivo) => {
                formDatos.append('archivo', archivo);
            });
            formDatos.append('activa', 'true');
            formDatos.append(
                'codEspecialidad',
                this.selectedEspecialidad.value.toString()
            );
            formDatos.append(
                'codUniversidad',
                this.selectedUniversidad.value.toString()
            );
            formDatos.append('codCuestionario', '1');

            Swal.fire({
                position: SwalConfig.MESSAGE_POSITION,
                icon: 'question',
                title: '¿Está seguro de registrar las preguntas?',
                showDenyButton: true,
                confirmButtonText: 'Registrar',
                denyButtonText: `Cancelar`,
            }).then((result) => {
                if (result.isConfirmed) {
                    this.isBlocking = true;
                    this.datosSvc.importarArchivoExcel(formDatos).subscribe({
                        next: (rpta) => {
                            if (
                                rpta.codResultado ===
                                RptaExamenInternado.CONFORME
                            ) {
                                Swal.fire({
                                    position: SwalConfig.MESSAGE_POSITION,
                                    icon: 'success',
                                    title: 'Registro realizado',
                                    showConfirmButton: false,
                                    timer: SwalConfig.MESSAGE_DURATION,
                                }).then(() => {
                                    window.location.reload();
                                });
                            }
                        },
                        error: (e) => {
                            if (
                                e.error.codResultado ===
                                RptaExamenInternado.INFO
                            ) {
                                Swal.fire({
                                    position: SwalConfig.MESSAGE_POSITION,
                                    icon: 'warning',
                                    title: e.error.mensaje,
                                    showConfirmButton: false,
                                    timer: SwalConfig.MESSAGE_DURATION,
                                });
                                return;
                            }
                            if (
                                e.error.codResultado ===
                                RptaExamenInternado.ERROR
                            ) {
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
                        complete: () => {
                            this.isBlocking = false;
                        },
                    });
                }
            });
        } catch (error) {
            console.log(error);
        }
    }

    eliminarPreguntas(): void {
        Swal.fire({
            position: SwalConfig.MESSAGE_POSITION,
            icon: 'question',
            title: '¿Está seguro de eliminar todas las preguntas?',
            showDenyButton: true,
            confirmButtonText: 'Eliminar',
            denyButtonText: `Cancelar`,
        }).then((result) => {
            if (result.isConfirmed) {
                this.isBlocking = true;
                this.datosSvc.eliminarPreguntas().subscribe({
                    next: (rpta) => {
                        if (
                            rpta.codResultado === RptaExamenInternado.CONFORME
                        ) {
                            Swal.fire({
                                position: SwalConfig.MESSAGE_POSITION,
                                icon: 'success',
                                title: 'Se han eliminado todas las preguntas!',
                                showConfirmButton: false,
                                timer: SwalConfig.MESSAGE_DURATION,
                            });
                        }
                    },
                    error: (e) => {
                        if (
                            e.error.codResultado === RptaExamenInternado.ERROR
                        ) {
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
                    complete: () => {
                        this.isBlocking = false;
                    },
                });
            }
        });
    }

    registrarPreguntas(event: Event): void {
        const reqData: ReqImportArchivo = {
            activa: true,
            codCuestionario: 1,
            codEspecialidad: this.selectedEspecialidad.value,
            codUniversidad: this.selectedUniversidad.value,
            excelDatos: this.excelDatos,
        };
        this.isBlocking = true;
        this.datosSvc.importarArchivoExcel(reqData).subscribe({
            next: (rpta) => {
                Swal.fire({
                    position: SwalConfig.MESSAGE_POSITION,
                    icon: 'success',
                    title: 'Registro realizado',
                }).then(() => {
                    window.location.reload();
                });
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
            complete: () => {
                this.isBlocking = false;
            },
        });
    }

    descargarPdf(random: boolean): void {
        this.datosPreguntasPorNros.sort(
            (a, b) => a.idEspecialidad - b.idEspecialidad
        );
        this.pdfPreguntasSvc.generarPdf(this.datosPreguntasPorNros, random);
    }

    mostrarDate(): void {
        // console.log(new Date().toUTCString());
        // console.log(new Date(new Date().toUTCString()));
    }
}

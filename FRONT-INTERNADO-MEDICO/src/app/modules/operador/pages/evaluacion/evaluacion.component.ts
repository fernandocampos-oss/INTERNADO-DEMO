import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { catchError, EMPTY, mergeMap, ReplaySubject } from 'rxjs';
import Swal from 'sweetalert2';
import { SwalConfig } from '@core/configs/swal-config';
import { ObjectSelect, ObjectSelected } from '@core/models/select/Select.model';
import { UniversidadService } from '@core/services/universidad.service';
import { DatosEvaluacionService } from '@core/services/datos-evaluacion.service';
import { EspecialidadService } from '@core/services/especialidad.service';
import {
    EspecialidadDataIndice,
    ResEspecialidadData,
} from '@core/models/especialidad/Especialidad.model';
import {
    ReqPreguntasPorUnivPorEsp,
    ResPreguntasPorUnivPorEspData,
} from '@core/models/datosEvaluacion/ContenidoExcel.model';
import { DataLocalStorage } from '@core/enums/DataLocalStorage.enum';
import { RptaExamenInternado } from '@core/enums/ResExamenInternado';
import { AuthService } from '@core/services/auth.service';
import { UsuarioInternoService } from '@core/services/usuario-interno.service';
import { ReqActualizacionHora } from '@core/models/usuario/UsuarioEvaluacion';
import { EvaluacionCantidadLimite } from '@core/enums/EvaluacionExamenInternado';

@Component({
    selector: 'app-evaluacion',
    templateUrl: './evaluacion.component.html',
    styleUrls: ['./evaluacion.component.scss'],
})
export class EvaluacionComponent implements OnInit, OnDestroy {
    private especialidadSvc = inject(EspecialidadService);
    private universidadSvc = inject(UniversidadService);
    private datosEvaluacionSvc = inject(DatosEvaluacionService);
    private authSvc = inject(AuthService);
    private usuarioInternoSvc = inject(UsuarioInternoService);
    private destroyed$: ReplaySubject<boolean> = new ReplaySubject(1);

    universidades!: ObjectSelect[];
    especialidadesMedico!: ResEspecialidadData[];
    selectedUniversidad!: ObjectSelected | null;
    selectedEspecialidad!: ObjectSelected | null;
    espDatosIndices!: EspecialidadDataIndice[];
    codEspecialidad!: number;
    username!: string;
    indexTab!: number;
    datosPorNroPreguntas!: {
        estadoCheck: boolean;
        idPregunta: number;
        nroPregunta: string;
        pregunta: string;
        preguntaDatos: ResPreguntasPorUnivPorEspData[];
    }[];
    infoMensajes!: string[];
    selectedValues: string[] = [];
    activeIndex!: number;
    cantidadPreguntasLimite!: number;
    cantidadPreguntasSeleccionadas = 0;
    primeraCantLimite = EvaluacionCantidadLimite.PRIMERO;
    segundaCantLimite = EvaluacionCantidadLimite.SEGUNDO;
    mostrarMensajeInfo = false;
    isBlocking = false;
    usuarioNombre = '';
    btnGuardarDsb = true;

    constructor() {
        const codEspecialidad = localStorage.getItem(
            DataLocalStorage.ESPECIALIDAD
        );
        const username = localStorage.getItem(DataLocalStorage.USERNAME);
        if (codEspecialidad) {
            this.codEspecialidad = parseInt(codEspecialidad);
        }
        if (username) {
            this.username = username;
        }
    }

    ngOnInit(): void {
        this.getEtapaRegistroPreguntas();
        this.getEspecialidad();
        this.getUniversidades();
        // this.getPreguntas();
    }

    ngOnDestroy() {
        this.destroyed$.next(true);
        this.destroyed$.complete();
    }

    getEtapaRegistroPreguntas(): void {
        this.isBlocking = true;
        this.authSvc
            .verificarUsuarioEvaluacion({ username: this.username })
            .subscribe({
                next: (rpta) => {
                    this.usuarioNombre = rpta.data.nombreApellido;
                    if (
                        !rpta.data.etapaRegistroPregunta ||
                        rpta.data.etapaRegistroPregunta === 0
                    ) {
                        this.activeIndex = 0;
                        this.cantidadPreguntasLimite = this.primeraCantLimite;
                    }
                    if (rpta.data.etapaRegistroPregunta === 1) {
                        this.activeIndex = 1;
                        this.cantidadPreguntasLimite = this.segundaCantLimite;
                    }
                    if (rpta.data.etapaRegistroPregunta === 2) {
                        this.activeIndex = 2;
                        this.cantidadPreguntasLimite = this.segundaCantLimite;
                    }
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

    getPreguntasByEspecialidad(): void {
        const reqData: ReqPreguntasPorUnivPorEsp = {
            idEsp: this.codEspecialidad.toString(),
            idUni: '0',
        };
        this.datosEvaluacionSvc
            .getPreguntasByUniversidadByEspecialidad(reqData)
            .subscribe({
                next: (rpta) => {
                    if (rpta.codResultado === RptaExamenInternado.CONFORME) {
                        const noRegistrado = rpta.datos.every(
                            (dato) => dato.activa
                        );
                        if (noRegistrado) {
                            this.activeIndex = 0;
                            this.cantidadPreguntasLimite =
                                this.primeraCantLimite;
                        } else {
                            this.activeIndex = 1;
                            this.cantidadPreguntasLimite =
                                this.segundaCantLimite;
                        }
                    }
                },
                error: () => {},
            });
    }

    getEspecialidad(): void {
        this.especialidadSvc.getEspecialidades().subscribe({
            next: (rpta) => {
                this.especialidadesMedico = rpta.datos.filter(
                    (dato) =>
                        dato.idEspecialidad === this.codEspecialidad ||
                        dato.idEspecialidad === 5 ||
                        dato.idEspecialidad === 6
                );
                // dato.idEspecialidad === 5 || 6 por ser las especialidades genéricas (todos los médicos deben tener esas 2 especialidades como adicionales)
                this.espDatosIndices = this.especialidadesMedico.map(
                    (dataEspecialidad, index) => {
                        return {
                            ...dataEspecialidad,
                            indexTab: index,
                        };
                    }
                );
                console.log(this.especialidadesMedico);
                // console.log('DATOS INDICES', this.espDatosIndices);
            },
            error: () => {},
        });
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

    univSelected(element: ObjectSelected): void {
        const especialidadFound = this.espDatosIndices.find(
            (espDataIndice) => espDataIndice.indexTab === this.activeIndex
        );
        if (!especialidadFound) {
            return;
        }
        const reqData: ReqPreguntasPorUnivPorEsp = {
            idEsp: especialidadFound.idEspecialidad.toString(),
            idUni: element.value.toString(),
        };
        this.isBlocking = true;
        this.datosEvaluacionSvc
            .getPreguntasByUniversidadByEspecialidad(reqData)
            .subscribe({
                next: (rpta) => {
                    // console.log(rpta.datos);
                    if (rpta.codResultado === RptaExamenInternado.NO_DATA) {
                        this.datosPorNroPreguntas = [];
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'info',
                            title: rpta.mensaje,
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        return;
                    }
                    const preguntasNoSeleccionadas = rpta.datos.filter(
                        (dato) => dato.activa
                    );
                    const nroPreguntas = preguntasNoSeleccionadas.map(
                        (dato) => dato.nroPregunta
                    );
                    const arraySetNroPreguntas = Array.from(
                        new Set(nroPreguntas)
                    );
                    const datosPorNroPreguntas = arraySetNroPreguntas.map(
                        (arraySetNroPregunta) => {
                            const nroPreguntaDatos =
                                preguntasNoSeleccionadas.filter(
                                    (dato) =>
                                        dato.nroPregunta === arraySetNroPregunta
                                );
                            return {
                                estadoCheck: false,
                                idPregunta: nroPreguntaDatos[0].idDato,
                                nroPregunta: arraySetNroPregunta,
                                pregunta: nroPreguntaDatos[0].pregunta,
                                preguntaDatos: nroPreguntaDatos,
                            };
                        }
                    );
                    this.datosPorNroPreguntas = datosPorNroPreguntas;
                    // console.log(this.datosPorNroPreguntas);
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

    seleccionarPregunta(index: number): void {}

    valuePreguntaSelected(elements: string[]): void {
        if (
            this.cantidadPreguntasSeleccionadas === this.cantidadPreguntasLimite
        ) {
            const indiceMayor = this.cantidadPreguntasLimite - 1;
            elements.splice(indiceMayor, 1);
        }
        this.cantidadPreguntasSeleccionadas = elements.length;
        // console.log('ELEMENTS', elements);
    }

    changePreguntaSelected(event: any): void {
        // console.log(this.activeIndex);
        // console.log(event);
        if (this.activeIndex === 0) {
            if (event.checked.length === EvaluacionCantidadLimite.PRIMERO) {
                this.btnGuardarDsb = false;
            } else {
                this.btnGuardarDsb = true;
            }
        }
        if (this.activeIndex === 1) {
            if (event.checked.length > 1) {
                this.btnGuardarDsb = false;
            } else {
                this.btnGuardarDsb = true;
            }
        }
        if (this.activeIndex === 2) {
            if (event.checked.length > 1) {
                this.btnGuardarDsb = false;
            } else {
                this.btnGuardarDsb = true;
            }
        }
    }

    guardarPreguntas(): void {
        // console.log('ACTIVE INDEX', this.activeIndex);
        this.infoMensajes = [];
        Swal.fire({
            position: SwalConfig.MESSAGE_POSITION,
            icon: 'question',
            title: '¿Está seguro de registrar las preguntas seleccionadas?',
            showDenyButton: true,
            confirmButtonText: 'Guardar',
            denyButtonText: `Cancelar`,
        }).then((result) => {
            if (result.isConfirmed) {
                this.isBlocking = true;
                this.usuarioInternoSvc
                    .actualizarEtapa(this.username, {
                        etapa: this.activeIndex + 1,
                    })
                    .pipe(
                        catchError(() => {
                            Swal.fire({
                                position: SwalConfig.MESSAGE_POSITION,
                                icon: 'error',
                                title: 'Ha ocurrido un error. Actualización etapa',
                                showConfirmButton: false,
                                timer: SwalConfig.MESSAGE_DURATION,
                            });
                            this.isBlocking = false;
                            return EMPTY;
                        }),
                        mergeMap(() => {
                            return this.datosEvaluacionSvc.actualizarPreguntas({
                                idPreguntas: this.selectedValues,
                            });
                        })
                    )
                    .subscribe({
                        next: (rpta) => {
                            // console.log(rpta);
                            if (
                                rpta.codResultado ===
                                RptaExamenInternado.NO_DATA
                            ) {
                                this.mostrarMensajeInfo = true;
                                this.infoMensajes = rpta.mensaje as string[];
                            }
                            if (
                                rpta.codResultado ===
                                RptaExamenInternado.CONFORME
                            ) {
                                this.nextTab();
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
    }

    indexChange(event: number): void {
        this.indexTab = event;
    }

    nextTab(): void {
        //ULTIMO TAB
        if (this.activeIndex === 2) {
            const reqData: ReqActualizacionHora = {
                horaFin: new Date(),
                horaIni: null,
            };
            this.usuarioInternoSvc
                .actualizarHora(this.username, reqData)
                .subscribe({
                    next: (rpta) => {
                        if (
                            rpta.codResultado === RptaExamenInternado.CONFORME
                        ) {
                            this.authSvc.logout();
                        }
                    },
                    error: () => {},
                });
        }
        this.activeIndex = this.activeIndex + 1;
        this.selectedUniversidad = null;
        this.datosPorNroPreguntas = [];
        this.cantidadPreguntasLimite = this.segundaCantLimite;
        this.cantidadPreguntasSeleccionadas = 0;
        this.selectedValues = [];
    }

    // resetearPreguntas(): void {
    //     this.datosEvaluacionSvc.resetearTruePreguntas().subscribe(console.log);
    // }
}

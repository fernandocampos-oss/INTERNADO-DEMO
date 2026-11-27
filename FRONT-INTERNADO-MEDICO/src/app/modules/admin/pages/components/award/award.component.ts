import {Component, OnInit} from '@angular/core';
import {VacantService} from "@core/services/vacant.service";
import {ResVacant, ResVacantData} from "@core/models/vacants/Vacants.model";
import {RptaExamenInternado} from "@core/enums/ResExamenInternado";
import Swal from "sweetalert2";
import {SwalConfig} from "@core/configs/swal-config";
import {ApprovedService} from "@core/services/approved.service";
import {ResContenidoExcelApproved, ResContenidoExcelDataApproved} from "@core/models/approved/approved";
import {AssignedService} from "@core/services/assigned.service";
import {CredencialAdjudicacionService} from '@core/services/common/credencial-adjudicacion.service';
import {ExcelService} from "@core/services/common/excel-service";
import {Store} from "@ngxs/store";
import {UserSessionState} from "@store/session/user-session.state";
import {DataLocalStorage} from "@core/enums/DataLocalStorage.enum";
import {UserSedeService} from "@core/services/user-sede.service";
import {ResUserSedeData} from "@core/models/userSede/UserSede.model";
import {ConfirmationService} from "primeng/api";


@Component({
    selector: 'app-award',
    templateUrl: './award.component.html',
    styleUrls: ['./award.component.scss'],
})
export class AwardComponent implements OnInit {

    isBlocking = false;
    public vacantsData!: ResVacantData[];
    public vacants!: ResVacant;
    documentos: File[] = [];
    sedes: any[] = [
        {value: 1, label: 'Ancash'},
        {value: 2, label: 'Arequipa'},
        {value: 3, label: 'Lima'}
    ];
    selectedSede: { label: string; value: number } = {value: 1, label: 'Ancash'};
    public resContenidoExcelApproveds!: ResContenidoExcelApproved;
    public resUserSedeData!: ResUserSedeData;
    public resContenidoExcelDataApproveds: ResContenidoExcelDataApproved[] = [];
    public resContenidoExcelDataApprovedsExportPdf: ResContenidoExcelDataApproved[] = [];
    public resContenidoExcelDataApprovedsNoasigandos: ResContenidoExcelDataApproved[] = [];
    public resContenidoExcelDataApprovedsAsigandos: ResContenidoExcelDataApproved[] = [];
    public vacantsDataSelects: ResVacantData[] = [];
    public id: number = 1;
    public nombre: string = '';
    public rol?: string | null;
    public activeButtonImport: boolean = false;

    public mounths: any[] = [{id: '1', value: 'enero'},
        {id: '2', value: 'febrero'},
        {id: '3', value: 'marzo'},
        {id: '4', value: 'abril'},
        {id: '5', value: 'mayo'},
        {id: '6', value: 'junio'},
        {id: '7', value: 'julio'},
        {id: '8', value: 'agosto'},
        {id: '9', value: 'setiembre'},
        {id: '10', value: 'octubre'},
        {id: '11', value: 'noviembre'},
        {id: '12', value: 'diciembre'}]

    constructor(private vacantService: VacantService,
                private approvedService: ApprovedService,
                private assignedService: AssignedService,
                private credencialAdjudicacionService: CredencialAdjudicacionService,
                private excelService: ExcelService, private _store: Store,
                private userSedeService: UserSedeService, private confirmationService: ConfirmationService) {
    }

    ngOnInit(): void {
        this.nombre = this._store.selectSnapshot(UserSessionState.nombre);
        this.rol = localStorage.getItem(DataLocalStorage.ROL);
        this.getUserSede(localStorage.getItem(DataLocalStorage.USERNAME))
        if (this.rol !== '1') {
            this.selectedSede.value = this.resUserSedeData.idDede;
        }
        this.getVacants();
    }

    getUserSede(username: string | null) {
        this.userSedeService.getUserSede(username).subscribe(response => {
            this.resUserSedeData = response.datos[0];
        });
    }

    getVacants(): void {
        this.activeButtonImport = false;
        this.vacantsData = [];
        this.vacantsDataSelects = [];
        this.vacantService.getVacants(this.selectedSede.value.toString()).subscribe(response => {
                this.vacants = response;
                this.vacantsData = this.vacants.datos;
                this.vacantsData.forEach(data => {
                    if (data.cantidad > data.asignado) {
                        this.vacantsDataSelects.push(data);
                    }
                })
            }
        );
        this.getAprobados(this.selectedSede.value);
    }

    getAprobados(idSede: number): void {
        this.resContenidoExcelDataApproveds = [];
        this.resContenidoExcelDataApprovedsNoasigandos = [];
        this.resContenidoExcelDataApprovedsAsigandos = [];

        this.approvedService.getAprobados(idSede.toString()).subscribe(response => {
            this.resContenidoExcelApproveds = response;
            this.resContenidoExcelDataApproveds = this.resContenidoExcelApproveds.datos;
            this.ordenarPostulantes();
        });
    }

    /**
     * Ordena los postulantes en el siguiente orden:
     * 1. Pendientes de adjudicar (estado true y sin idIpress) - ordenados por puntaje mayor a menor
     * 2. Adjudicados (tienen idIpress asignado) - ordenados por puntaje mayor a menor
     * 3. Desistidos (estado false y renuncio false) - ordenados por puntaje mayor a menor
     * 4. Renunció (estado false y renuncio true) - ordenados por puntaje de mayor a menor
     */
    private ordenarPostulantes(): void {
        this.resContenidoExcelDataApproveds.sort((a, b) => {
            // Verificar estado (activo o no)
            const aInactivo = !a.estado ? 1 : 0;
            const bInactivo = !b.estado ? 1 : 0;

            // Si uno está inactivo y el otro no, el inactivo va al final
            if (aInactivo !== bInactivo) {
                return aInactivo - bInactivo; // Inactivos (desistidos/renunció) al final
            }

            // Si ambos están activos (estado true), ordenar por adjudicación
            if (a.estado && b.estado) {
                const aAdjudicado = a.idIpress ? 1 : 0;
                const bAdjudicado = b.idIpress ? 1 : 0;

                // Pendientes primero, adjudicados después
                if (aAdjudicado !== bAdjudicado) {
                    return aAdjudicado - bAdjudicado; // Pendientes primero (0 < 1)
                }
            }

            // Si ambos están inactivos (estado false), separar desistidos y renunció
            if (!a.estado && !b.estado) {
                const aRenuncio = a.renuncio ? 1 : 0;
                const bRenuncio = b.renuncio ? 1 : 0;

                // Desistidos primero, renunció después
                if (aRenuncio !== bRenuncio) {
                    return aRenuncio - bRenuncio; // Desistidos primero (0 < 1), Renunció al final
                }
            }

            // Si están en la misma categoría, ordenar por puntaje de MAYOR a MENOR
            return b.puntaje - a.puntaje;
        });
    }

    onUploadApproved(event: Event) {
        this.activeButtonImport = true;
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
            // @ts-ignore
            formDatos.append('idSede', this.selectedSede.value);


            this.confirmationService.confirm({
                message: `Estás Seguro de Guardar la importación?`,
                header: 'Confirmación',
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: 'Confirmar',
                rejectLabel: 'Cancelar',

                // rejectButtonStyleClass: 'rejectButtonStyleClass',
                accept: () => {
                    this.isBlocking = true;
                    this.approvedService.verContenidoExcel(formDatos).subscribe({
                        next: (response) => {
                            this.resContenidoExcelApproveds = response;
                            this.resContenidoExcelDataApproveds = this.resContenidoExcelApproveds.datos;

                            this.activeButtonImport = false;
                            this.getVacants();
                            window.location.reload();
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

                },
                reject: (type: any) => {
                    this.activeButtonImport = false;
                    window.location.reload();
                    this.getVacants();
                }

            });
        } catch (error) {
        }

    }

    onUploadAddApproved(event: Event) {
        const input = event.target as HTMLInputElement;
        if (!input.files?.length) {
            return;
        }
        const archivoCap = input.files[0];
        input.value = '';

        try {
            const formDatos = new FormData();
            formDatos.append('archivo', archivoCap);
            // @ts-ignore
            formDatos.append('idSede', this.selectedSede.value);

            this.confirmationService.confirm({
                message: `¿Estás seguro de AGREGAR los alumnos del archivo a la sede ${this.selectedSede.label}? (No se borrarán los alumnos actuales)`,
                header: 'Confirmar Adición de Alumnos',
                icon: 'pi pi-user-plus',
                acceptLabel: 'Agregar Alumnos',
                rejectLabel: 'Cancelar',
                accept: () => {
                    this.isBlocking = true;
                    this.approvedService.agregarExcel(formDatos).subscribe({
                        next: (res) => {
                            this.isBlocking = false;
                            if (res.totalDuplicados > 0) {
                                const listaDnis = res.duplicados
                                    .slice(0, 10)
                                    .map((d: any) => `<b>${d.dni}</b> - ${d.nombre}`)
                                    .join('<br>');
                                const mas = res.duplicados.length > 10 ? `<br>... y ${res.duplicados.length - 10} más` : '';
                                Swal.fire({
                                    icon: 'warning',
                                    title: 'Proceso completado con observaciones',
                                    html: `Se agregaron <b>${res.totalInsertados}</b> alumnos nuevos.<br><br>` +
                                          `<b>${res.totalDuplicados} postulante(s) ya existían en esta sede y no se duplicaron:</b><br>` +
                                          `<div style="text-align: left; max-height: 160px; overflow-y: auto; background: #f8f9fa; padding: 10px; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 0.85rem; margin-top: 8px;">${listaDnis}${mas}</div>`,
                                    confirmButtonText: 'Aceptar',
                                }).then(() => {
                                    this.getVacants();
                                    window.location.reload();
                                });
                            } else {
                                Swal.fire({
                                    icon: 'success',
                                    title: 'Alumnos agregados',
                                    text: `Se agregaron exitosamente ${res.totalInsertados} alumnos a la sede ${this.selectedSede.label}.`,
                                    timer: 2500,
                                    showConfirmButton: false,
                                });
                                setTimeout(() => {
                                    this.getVacants();
                                    window.location.reload();
                                }, 2500);
                            }
                        },
                        error: (e) => {
                            this.isBlocking = false;
                            const errorMsg = e?.error?.mensaje || 'Ha ocurrido un error al agregar los alumnos';
                            Swal.fire({
                                icon: 'error',
                                title: 'Error al agregar alumnos',
                                text: errorMsg,
                                confirmButtonText: 'Aceptar',
                            });
                        }
                    });
                },
                reject: (type: any) => {
                    this.isBlocking = false;
                }
            });
        } catch (error) {
            this.isBlocking = false;
        }
    }

    public saveImportExcel(): void {
        if (this.resContenidoExcelDataApproveds.length > 0 && this.selectedSede !== undefined) {
            let data: any = {};
            data.idSede = this.selectedSede.value;
            data.excelDatos = [];
            this.resContenidoExcelDataApproveds.forEach(value => {
                value.sede_id = this.selectedSede.value;
                data.excelDatos.push(value);
            });

            this.confirmationService.confirm({
                message: `Estás Seguro de Guardar la importación?`,
                header: 'Confirmación',
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: 'Confirmar',
                rejectLabel: 'Cancelar',

                // rejectButtonStyleClass: 'rejectButtonStyleClass',
                accept: () => {
                    this.approvedService.guardarAprobados(data).subscribe(response => {
                        if (response) {
                            this.activeButtonImport = false;
                            this.getVacants();
                            window.location.reload();

                        }
                    });
                },
                reject: (type: any) => {
                    this.activeButtonImport = false;
                    window.location.reload();
                    this.getVacants();
                }

            });
        }
    }

    public adjudicar(resContenidoExcelDataApproved: ResContenidoExcelDataApproved): void {
        const body: any = {};
        body.descripcion = '';
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;
        body.ipress_id = resContenidoExcelDataApproved.idIpress;
        body.estado = true;
        const ipressData = this.vacantsData.find(item => item.idIpress === parseInt(String(resContenidoExcelDataApproved.idIpress)));
        const ipress: string | null | undefined = ipressData?.ipress;
        this.confirmationService.confirm({
            message: `<strong>Postulante:</strong> ${resContenidoExcelDataApproved.nombre} <br /> <strong>Asignado a Ipress:</strong>  ${ipress}`,
            header: 'Confirmación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',

            // rejectButtonStyleClass: 'rejectButtonStyleClass',
            accept: () => {
                this.assignedService.guardarAsigando(body).subscribe(response => {
                    if (response) {
                        // Verificar si quedan vacantes después de la asignación
                        if (ipressData && ipressData.libre - 1 === 0) {
                            Swal.fire({
                                position: SwalConfig.MESSAGE_POSITION,
                                icon: 'warning',
                                title: '¡Atención!',
                                html: `<strong>Se han agotado las plazas en:</strong><br/><br/>
                                       <strong>IPRESS:</strong> ${ipress}<br/>
                                       <strong>Red:</strong> ${ipressData.red}<br/>
                                       <strong>Nivel:</strong> ${ipressData.nivel}`,
                                showConfirmButton: true,
                                confirmButtonText: 'Entendido',
                                timer: undefined,
                            });
                        }
                        this.getVacants();
                    }
                });
            },
            reject: () => {
                this.getVacants();
            }
        });
    }

    public desistir(resContenidoExcelDataApproved: ResContenidoExcelDataApproved): void {
        const body: any = {};
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;
        this.confirmationService.confirm({
            message: `<strong>Postulante:</strong> ${resContenidoExcelDataApproved.nombre}<br /> <strong>DESISTE</strong>`,
            header: 'Confirmación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',


            accept: () => {
                this.assignedService.actualizarDesistir(body).subscribe(response => {
                    if (response) {
                        this.getVacants();
                    }
                });
            },
            reject: () => {
                this.getVacants();
            }
        });
    }

    public renunciarSinAdjudicar(resContenidoExcelDataApproved: ResContenidoExcelDataApproved): void {
        const body: any = {};
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;
        this.confirmationService.confirm({
            message: `<div style="text-align: center;">
                        <p><strong>¿Está seguro que el postulante desea renunciar?</strong></p>
                        <hr style="margin: 15px 0;">
                        <p><strong>Postulante:</strong> ${resContenidoExcelDataApproved.nombre}</p>
                        <p><strong>DNI:</strong> ${resContenidoExcelDataApproved.dni}</p>
                        <hr style="margin: 15px 0;">
                        <p style="color: #ff9800; font-weight: bold;">Esta acción marcará al postulante como "Renunció".</p>
                      </div>`,
            header: 'Confirmar Renuncia',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',
            acceptButtonStyleClass: 'p-button-warning',
            accept: () => {
                this.assignedService.renunciarSinAdjudicar(body).subscribe(response => {
                    if (response) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'success',
                            title: 'Renuncia registrada correctamente',
                            text: 'El postulante ha sido marcado como "Renunció".',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        this.getVacants();
                    }
                });
            },
            reject: () => {
                // No hacer nada si cancela
            }
        });
    }

    public marcarAusente(resContenidoExcelDataApproved: ResContenidoExcelDataApproved): void {
        const body: any = {};
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;
        this.confirmationService.confirm({
            message: `<div style="text-align: center;">
                        <p><strong>¿Está seguro que el postulante está ausente?</strong></p>
                        <hr style="margin: 15px 0;">
                        <p><strong>Postulante:</strong> ${resContenidoExcelDataApproved.nombre}</p>
                        <p><strong>DNI:</strong> ${resContenidoExcelDataApproved.dni}</p>
                        <hr style="margin: 15px 0;">
                        <p style="color: #ff9800; font-weight: bold;">Esta acción marcará al postulante como "Ausente".</p>
                      </div>`,
            header: 'Confirmar Ausencia',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',
            acceptButtonStyleClass: 'p-button-warning',
            accept: () => {
                this.assignedService.marcarAusente(body).subscribe(response => {
                    if (response) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'success',
                            title: 'Ausencia registrada correctamente',
                            text: 'El postulante ha sido marcado como "Ausente".',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        this.getVacants();
                    }
                });
            },
            reject: () => {
                // No hacer nada si cancela
            }
        });
    }

    public desistirAdjudicado(resContenidoExcelDataApproved: ResContenidoExcelDataApproved): void {
        const body: any = {};
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;
        const ipress: string | null | undefined = this.vacantsData.find(item => item.idIpress === parseInt(String(resContenidoExcelDataApproved.idIpress)))?.ipress;

        this.confirmationService.confirm({
            message: `<div style="text-align: center;">
                        <p><strong>¿Está seguro que desea desistir a este postulante adjudicado?</strong></p>
                        <hr style="margin: 15px 0;">
                        <p><strong>Postulante:</strong> ${resContenidoExcelDataApproved.nombre}</p>
                        <p><strong>DNI:</strong> ${resContenidoExcelDataApproved.dni}</p>
                        <p><strong>IPRESS Adjudicado:</strong> ${ipress}</p>
                        <hr style="margin: 15px 0;">
                        <p style="color: #d32f2f; font-weight: bold;">Esta acción liberará la vacante y marcará al postulante como "Renunció".</p>
                      </div>`,
            header: 'Confirmar Desistimiento de Adjudicación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',
            acceptButtonStyleClass: 'p-button-danger',
            accept: () => {
                this.assignedService.desistirAdjudicado(body).subscribe(response => {
                    if (response) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'success',
                            title: 'Desistimiento registrado correctamente',
                            text: 'El postulante ha sido marcado como desistido y la vacante ha sido liberada.',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        this.getVacants();
                    }
                });
            },
            reject: () => {
                // No hacer nada si cancela
            }
        });
    }

    public reasignar(resContenidoExcelDataApproved: ResContenidoExcelDataApproved): void {
        const body: any = {};
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;

        this.confirmationService.confirm({
            message: `<div style="text-align: center;">
                        <p><strong>¿Está seguro que desea reasignar a este postulante?</strong></p>
                        <hr style="margin: 15px 0;">
                        <p><strong>Postulante:</strong> ${resContenidoExcelDataApproved.nombre}</p>
                        <p><strong>DNI:</strong> ${resContenidoExcelDataApproved.dni}</p>
                        <hr style="margin: 15px 0;">
                        <p style="color: #2e7d32; font-weight: bold;">Esta acción permitirá que el postulante vuelva a adjudicar una plaza.</p>
                      </div>`,
            header: 'Confirmar Reasignación',
            icon: 'pi pi-question-circle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',
            acceptButtonStyleClass: 'p-button-success',
            accept: () => {
                this.isBlocking = true;
                this.assignedService.reasignar(body).subscribe({
                    next: (response) => {
                        if (response) {
                            Swal.fire({
                                position: SwalConfig.MESSAGE_POSITION,
                                icon: 'success',
                                title: 'Reasignación exitosa',
                                text: 'El postulante puede volver a adjudicar una plaza.',
                                showConfirmButton: false,
                                timer: SwalConfig.MESSAGE_DURATION,
                            });
                            this.getVacants();
                        }
                    },
                    error: (e) => {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'error',
                            title: 'Error al reasignar',
                            text: e.error?.mensaje || 'Ha ocurrido un error al procesar la reasignación',
                            showConfirmButton: true,
                        });
                    },
                    complete: () => {
                        this.isBlocking = false;
                    }
                });
            },
            reject: () => {
                // No hacer nada si cancela
            }
        });
    }

    public marcarComoAntiguo(): void {
        this.confirmationService.confirm({
            message: '¿Está seguro que desea marcar todos los registros nuevos como antiguos? Esta acción permitirá cargar una nueva lista de aprobados.',
            header: 'Confirmar Marcar como Antiguos',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',
            acceptButtonStyleClass: 'p-button-warning',
            accept: () => {
                this.isBlocking = true;
                this.approvedService.marcarComoAntiguo().subscribe({
                    next: (response) => {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'success',
                            title: 'Registros marcados como antiguos',
                            text: 'Ahora puede cargar una nueva lista de aprobados.',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        this.getVacants(); // Refrescar la vista
                    },
                    error: (e) => {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'error',
                            title: 'Error',
                            text: 'No se pudieron marcar los registros como antiguos',
                            showConfirmButton: true,
                        });
                    },
                    complete: () => {
                        this.isBlocking = false;
                    }
                });
            }
        });
    }

    public async generatePdf(): Promise<void> {
        this.isBlocking = true;
        try {
            await this.credencialAdjudicacionService.generarPdf(this.resContenidoExcelDataApproveds, this.selectedSede.label);
        } catch (error) {
            Swal.fire({icon: 'error', title: 'No se pudo generar el PDF', text: String(error)});
        } finally {
            this.isBlocking = false;
        }
    }

    public async generateWord(): Promise<void> {
        this.isBlocking = true;
        try {
            await this.credencialAdjudicacionService.generarWord(this.resContenidoExcelDataApproveds, this.selectedSede.label);
        } catch (error) {
            Swal.fire({icon: 'error', title: 'No se pudo generar el Word', text: String(error)});
        } finally {
            this.isBlocking = false;
        }
    }

    /*getlogoEssalud(): string {
        const rutaImagen = 'assets/images/logo/essalud_blue.png';
        let imgenBase64: string = '';
        //setTimeout(() => {
        this.convertImageToBase64(rutaImagen)
            .then(base64 => {
                this.logoEssalud = base64;
            })
            .catch(error => console.error(error));
        // }, 15000);
        return this.logoEssalud;
    }

    convertImageToBase64(imageUrl: string): Promise<string> {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.crossOrigin = 'Anonymous';
            image.src = imageUrl;
            image.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = image.width;
                canvas.height = image.height;
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(image, 0, 0);
                const dataUrl = canvas.toDataURL('image/png');
                resolve(dataUrl);
            };
            image.onerror = error => reject(error);
        });
    }*/
    private sysDate(sedeNombre?: string): string {
        const today = new Date();
        const dd = String(today.getDate()).padStart(1, '0');
        const mm = String(today.getMonth() + 1).padStart(1, '0');
        const yyyy = today.getFullYear();
        const monthName = this.mounths.find(mes => mes.id === mm)?.value || mm;
        // Si es TODAS y tenemos el nombre de la sede del alumno, usar ese; sino usar selectedSede
        const sedeParaMostrar = (this.selectedSede.label === 'TODAS' && sedeNombre) ? sedeNombre : this.selectedSede.label;
        const date = `${sedeParaMostrar}, ${this.addZero(dd)} de ${monthName} de ${yyyy}`;
        return date;
    }


    private addZero(value: string): string {
        return value.padStart(2, '0');
    }

    header(data: any) {
        this.sysDate();
        return [
            {
                image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASsAAABFCAYAAAASLcAqAAAAAXNSR0IArs4c6QAAFRJJREFUeF7tXT1WHUcWvtUcCyIP3oAtRzOZcDIWkdEKhFZgtALjYIwy4Qx5AqMVCK1AsAKjCOxEEE6knw0YEwE+6ppzq16//quqe2919+v3UPU5JLzq+rld9dX9vwr6ep6cbIBW2wDwsNLlOSi9D3vrB30N07mfn37fhAy2QevvKn1dgtKv4GplG/a/ueg8RuogUSBRoHcKqF56fHKyBVq98Pal1GvY+3ajl7G6dPLk5AC0+j7QxSXk2Xfw33+fdRkmvZsokCjQPwW6g5XlqH4jp6b0z7C3vku2G6rBk5Nd0Oopo3vksu7B3vo7RtvUJFEgUWBGFOgDrChupVjKJTy7/48Zras+zJOTu6DVW/bYSr+EvfUtdvvUMFEgUWBwCnQHq52T9wDqS9ZMlX4Ae+vHrLZ9NuJzVeWo18tfJP1Vnx8h9ZUo0I0CPYDVqWZPQatH8Mu3h+z2fTV88vtxQ6FO9zwWsNIzSy0SBT5JCnQDq+03q7B8/SebcmPprRJYsT9RapgoMK8U6AZW6AaAJn/uM5YuaOcUubmqSwU948RZ0TRKLRIFZkiBeLCyXBXqn+4J5juOa8BPp9ug4FfRPMcyBggmmZomCnxKFIgDq53TfQB4DACfRxLrCJTenpl7gAXW9+z5jiWuRhIzvZYo8ClQIA6srBPoc/bhb1JyDHGQclwt53gO18sbyRL4KWz/tMZFokAcWOEK0XcJAB0tQx7hTVpcgoan8Mt95Mxm/9Agm4Bq9l8ljZgowKJAPFgV3fN0V+eg4QBulg9G5ViMtz289PiFJc911pZJjRIFxqFAN7CynuFoaaOV7Eo/Hi2g2QIqhvr8QJB5HAPAON8+jZoosFAUiAcr67bwUqS3GsMdIMxNuT/WmMC6UNsnTTZRYHYUiAMraw2kuBTXKmbLucTPEwwQp/jA2e3ENFKiAEEBGVhJxD7/wMMD1n/+WIMsxxxatHgaIhCmtrm6szmqni1t4USBRAFDAT5YxYh9YwBWTNByeDOcQ55tpRxX6cQkCoxLAR5YdRGnZgVYfXFT7vmipfDhKBkjxt0fafREgbmhQBiseG4JXRbTj7tA/9xUUrx3+arp3USBASjgByubAfRIZO2Lm2C8I+aw3JQPsJLiPe47p7cSBTpRwA1Ws+JUyqnLAWv2cyxnmxTvnTZdejlRIIYCdbBCsW/l5pCRqO4SQF+wM4SWM7sMcGo8wDJhPtkBY44AoD+Ayt7y2grJNy9FMITTTs3nkAIYBgaZJ412fjCaM/WsSRWig9ZnJVixxD48/PACrlb2YfnqPAKszkGr3YAzaRiwbKqXnxmiKWZ1ODQf2V0ijP4M6MDqD805gutlu7lWrtYAYANydQE6O05WQ5q0qUWDAiEp4VPKABKkg3ptwYoUqQxIPZ0ivNUVvYnadEp/bd7zh+mcw7P7CADl0+ambJ0/gHeg1SqAfmSAE7kdyLdM6hmc49LHVfi4dGEARMSRoVOHfgBXK2etMJ3CWdQHnNU5RBEovRRFARtYj3/lU3z7qA5n+FICK0tsEqyCKX8bIFV8P7r+nv9LV0NZfC4R1VztTY4Pbxrk7LAYKf6GDxahQBEW/2f8wfLnda5PfwCtfjXZHrhzr4YGTRX5+gu4XrkHK1fbRFmvfqycPioadrlxMIc7WyiGzF9ZMvtNkA64Byjn30tQ6g1Afgwflw7njvtNYMUEq51TLOhZ/9iWO9j1+hXtnP7FEMXcx6cZxtJyNtUfLCDcHAJM5HUDStku5LBvCk60kv/pD5AvPYSlj5sEiDyHZ/e3wbXm5mxd8YH29kaukC7rNaROKyanfCyYjRHPGZqrvbww3IsCqEAvFXXGPFTgTmDFBKtqkVIKpLBLad719pZp1w+shvHg4cDbclqQ1MHducEmpLwvZ4H959kqmTvepyuQOMgOVc7rUwQr6/OHIVSyXPphkEYO+NdRi++S4s/IxYFjL7mY90gx0BJrCz4unbHYY64YFZpsnn3jHAvncbVy6E5BXAEtKwK8juTujuDZ/U2guEMfWEmAYiiuRDKHmE1TfWeoNUjmZb73x6MIgw5vlGf3eZEcvN7krRJnxeSsJKSVlt7y9R2ycJDB0hPQAjgGrbZBqTXQ6EYB/wKAf9LL0R/g2fpXpp3lElHv4bqtLag1HwlQcFPN4JoleiHJHGiChFuMDVaDR1FU9kNXWsW+n8BqALDi5zEnDoB6DXvfWuW47yHdFBriIf8AW9bfPu8m7g2YU/5FbSo+nZOEs/RzkKj7wvVj5tIH1pKpv2YDFn+tscenfG9ssJKI3TGrHVK3yJ1PAqshwCqisrHvg3H0OSx3g4mlL1ObUc6fxWZtHgo/WLWBzbnGyo1tFfN1cGq/Y5X/nCcEVlbviCXS+nrGswZaLps2ZqDzL6hXxrcOH7QO41NYi3O1Bplem14MVcrMgx9TAquewYq9cZhnRFJKnuSymGPaZv9riYuFO0SzXJdPl8HjbNAx9cJ5QFzTlST7C4LVLVLI0vUe5QVIrP8dup7YQidcUV20xYSNE1j1DFb0xhF+IeBzEvaWxFsWTdZdrEE2N1VbOW8tlE0RzwdW/LAkmiYcC2yzl08FrKhLoYuIWuynPNtlGZboLxnfIoFVz2C1c/K+X2tMpGIzPgmgDZGxzqR3IVebkOnVyQ47NqJDE5ApPZJEf9Xayh6HW86Wn1ewQq5F5RuWrllDJ5mjY6n941qed051gBxuAwiHfjFtrEhpveS1WgOFkRPNZ7pGu5+4z20HK6SdFcWRZhjbexdgSiukkqUXy3WBImqX8JpQ3xQY+N6N8blBMetqxeqE0AM9z87g5s4xrFwhAdGvCy1/da7Nd3MbUULvR+nITHB1JXSJor3r93kCq7J+5COhK0kRMoU6MffBDoGVhh8HrT9pxcVNA7pafxfzmSYxsP71FZ3GglV4HzwQAeZ0LgG9tISTlcfkhpMjqCI2kPoSQ1lkuuoL5JVrzkHpTfi4tMrK0d78OPySXg6K9gBSvA3188ycHMmYUmpjFb8b2nzfOlwhsOq6d3xTG8an6zlcL+96c/nfJrDqdJEH9gsfrPoWAaeT6s7Ky0UxW7Di78/ekelwqrc3Xc3ZR2nrKlHEM3LPb6jdPHBWlD5Juk4X+ITFQJnOkzufvnwJ2+P5M4rcFrDqX69dUpEFVt3Da0LbpB16I9tU8eEXxeFwc41lGEa3m2KYgOaxwWoITtslYoTB6hKul78apPIQFd3A3aMuwGpmFME2twGs5EyDjIossBp6Ej7HydBS+kpnXLgLVLmmIsXL1coFs4ozRfT+OYAxwaoaS0qtXPK7y/JKG3W6c+ZSnaBkTa62Ll3booPVkBxVQUMSrCxL/F6oOJV9TqlTHitJYHUKZLZQy55/9vddUPquyeoQL/K51x4DyPMqBrIur4mTpoZ3kGnM6gGlNcgorL+p7ymPZZg1Flg9pCRcidqhXm57kmYGEy0W6yr7Kow0VDYIVyD/rjdbSDA0rSdleJUeUqW9zPiGyQZ+A6XPTLJKfNBCiNZVyiWJBKu+wmtCm0MS7hCL4Hhrh1OLWD0WPjwr3xEAHjj1JbXvJ7+3EwoyX3Q2G5OzCotIfCdNVC9ksG0sbb49IFFBVPOcdaEtvlvusyPQcAyZyTrLy+nFMfo0HaIXmbPi6S5RHfJDMD0zZeEnwWrnFMMXujhh8rYNL/TmYOp1zOu1bFXVhxgAxtTIbKCZ9DPJgQRgw0+keg0pBxnLWRV556U0arb3xW727U5gfHCyVcPRuh5aFKy/haJ9nh16++PQxTj9Xq2yAarZJ50VpK4aWFSw4qkEeLUVkIbRflbDWUXa2yUUetNH1D0CBYIMesArvQ2oj7LZPn9kiLhHoNVBbfPLWN9ivf0p23m3GedY+tu4dEjU5hwi1Qo1pncF03jB/WjQ6ULBkAjb5CQXF6woBoIPVJ3AKlbkivnAvrg4+obijTYNVp66YNibzd6g+22OrcFFNUeJFY8lIm80Z8UjCdkqBqw4HDI5sKNB972Iei0ELbQez+YJi7B1vdWighWlElD6nuiiiOasOKl/e/vsDgVrv0puuzlKsba+WUr3hIspF2U9s1FkfGxSJmPRieLpYrrvw/N6PM4qnAWhT1G3ube60Lzsi69T67q3KY6wehksIlhR0oUkML+gdRRY9Z1hgfPhq6E3/WzM+qhokcO4NQWYy8pv8naFCTQBphtYdPcP6jY+52sA+ES6sO8T9h321uaN7m7V3wXWvwXRNeMQrRYdrChuN8YCHgVWQ4BF82MafyYsvqDPTCqVQnE9TLgDAAIO1vXDEmIu7saseVLSq73x6uBGH1jqSHbzDxoTrLhj482KAao2SJVnSaOohr+XsYg2xUv8Yy3AVY45vi/3m7cZrMKhVnHO3nFg1Tm85hzUxI+i5VMz+a5UPquqabuPTVSwpbiBXKgf9ukpiU+yv+p124/IsQBq/aE1h10XECS662Z8wcVR+jqj7H4zSY7XD3hZfeO2EdPFlt0pcflcrs26MMm8gFkDGE8oAHrROauQp0CsblYMVtRhbHFIE0ub7/b0gQBXpqXYTcaesU0mejEksjO3Oro0NFIbV/suAI6aj63Og+W6jghLI/+gNNc4pp8VzqW7PvMcNBzAzfJBL+Ey5mLLsQybnNsKHaz4jBL0rlx0sApz2HFRG2KwKlLBIrnLasa+g0yze379F/1u3x70RTVoF7BSIF2IjlyTNM+SGflRg57Lw2ddsN/0nOH2QR1adOd4GJXKxNWz5bYQtDAVEOVJXvbgjkvERI8/UAuI/v02g1WsoUUMVi7q+1g+7qR871OikH/ytsKuNM8QNV7YFFuU8GoXhS1o1tz0HP2bJEdQMc7YnBXOg6xCJDjGQ6R7KQrj8vZIXYfIC/MRLNDRNIFVmyidwcrvHMoXY3xm3JAoGLq9C9CxbfAWfcy85cOcTNhjv6jm7Mle6YlvI51aJxWoJZWB5wGspsBpxGcZJ+M65jHWIw5ccPP3F+BBifm1MSdxp7553Gad1RB7sDNY+RWqMhHGV0UZ/Z9cj1/X1RZz+Ox/OEYvtFHx9seUvFr95pxviDugAIvLoc4TZ9XSo00q+NiMq6i3+5yDJdM2sUpZziCUiI99FBwuHd5jfbU48YK32hoYrHQlw4by4gsEdHMyhfpFQH6dOys2uPVeLtHMv7nCJn/OpgyFhITex5sf09xOy9pXTwkjnzxVZELCWQxxq3EOvaRNUX7MlS7a14+EBpK52P3nPwgFWGGMotKvAl3LwkduM1iF3JtiL55OnJVPBORa8ppf3XVrufpyH0beRqF8oCgdkU9vhSDXVXdnD40vnoqfmWERwKr67aduBkQsZh/e/T6koS4ya8XFNC9PvWAlrRkwLlg9jgov4qaImRs/q7o+ol6p2N5CMq4qzOY146RwwzRFLb4Dn5uNfz7xkbkHlMjlAqR2bGF1P/N1dyUd3IDFPayLBlbFuinAQO93bqFXKWeF7cM53R8AZLsBo43ckXdcsIqzCnPBikrfE8Mld+KsQgc3ZrP4XBGqoqALbCgrXnUuLmIX3JStWLIWvHFcequyCOqfrWVT4Oejk5vD4mVmWFSwCnOW4M1rFbPXmu9QsXqGswqAVcx3HhqsgqKYfgl761ti0nHBis7KIr94osHKLwLGlfgJcRX19MJ1Tk66SVwfkBL9ql/UdfsjWGY5Bjm3leuxXKZTj6c/tIKmXbttscEqqEQFXx4t8alrvEC5I2DGiJWbQy9nJd2HFCfHdV0IcZtBUYyhR5XvrfrZDzsH8y7eGqMR0CsGk++5FOKxirP6hNqR+0VNv2YKZcl4VqGLDyry63oHCVjZTfZXzZplnUld/cbdXnV6FIYHfgDwIoNVeIM3ktL9fgyQY7LDbuFDZIjQ5GAH6apei4G0F84qMC7NLcr1VlzOCvcw7ebB0zOH1UT21yBYOUVALV+8C73rfVudj02GVwEZof8Rbkhb8RdDXeockDQpXHN+prS8w1TbhatqArgk2HdMsMKxIccAZZsxVfLQFrm6nmV62Cc1F69WDkXhOdw6jwXXRHFfUj0MF6yoQx/aZ1ROKWmwtgSseBEm/AwX0WJgiwiRbKWT1TwplehlFs9q+AZfoV4VL21p8kOTWaH6SMGqunmmyvUmtxVx00oOdqgtxQFYMOnrqYNS/QDiRsR0xDjeOyd4FS4MkG2REQdVMPBzDbhPjk3RAfu9L6aZE+xYd01xCmWCjjkpuUsDCQUaICxOwQUrikOqjotqCkx1VPh50RlSbFk56nLhxFe6JBTqAip34fNJAkT3BWcdvDHEyf3NvJyVS9Pfd0iEEQf0F/Bs/SuTsfPO9dZkgz0gk8s7uTWTKeKVsSY1N4kUrKp6qxJM39aGlYqWfUEH9sNN09LHmNV10ta8DiM2LkNSdOswVPXVeiHbcHJB+x5WaHkBeXbgTC9j3TTWwPqX+WMLm3tSntPfSjmyOE2bDQXTMiGoK7UKWq+y4yh9e14U2F54/efoYL1q55B/TWbOaIFVcTO1rSI24LTPx3xM/QhU9tYQTyvMNWXL80if0pkPb3pMG/KyXPykNLm0zyJrAm5mWy6oqgez48zmaXMsY4EVZa7uQg9JxZcu41Tfdfr4ef3gfKNW0yHZCkmcpwlWlAja7LOq8Kc5Qs6M6DY+sJIBJj2Oq4UDrMJevnHDpLe6UMBlhRoLrPgsv2zFLtAYurKSz7GZCo2Srczfug1WHK6u7K9ddIIq3tB95iFpoq/Cw75ZJrDq/v0G72GewGoYAHH748iyJsg+A+V8OwvAchfkkDALsmKpMgq5W1MGBm8Blh4GT2DVAxGH7mKewIofME5TxaS1znfJXFY2vxq6d8gT67VFJ8yiimPyrJiWk+SUa6PXW7TAdef6EH65j8rk9iPhXl3VhIwqJzsgjRn8GaMKCOMlJXTbIKIB+KPblqYcnqq9NdVZSftK7QekgENnZdw0eKl1u0/M7aJQBiqvgVJrdCrnSWpjaYXjYv7GCHOzAUpv8MYzL6JuEZXJxyB1e6jSrbSUYZlzflK/acHZ/Bjy7Axu7hyzXC+mGUoxe0WzGG+FjqFMq9PqTEbRL5uzTUFt6eZLb83ZVziHXG1CpjYF4Glz1aFFG2lWKX5bByvOBFKbRAGKAuWl53ZnoN6X/O66YK9WzligIBmn2taGbaEVzfcMv27p3OdhzhQzRADj/wGvwFSwF2lXnQAAAABJRU5ErkJggg==',
                width: 100,
                margin: 10
            },{
                text: '“Decenio de la Igualdad de Oportunidades para Mujeres y Hombres”\n"Año de la Esperanza y el Fortalecimiento de la Democracia"',
                style: 'cabezera',
                color: '#6c757d',
                fontSize: 11,
                margin: [0, 0, 0, 6]
            },
            {
                text: 'PROGRAMA DE INTERNADO MEDICO ESSALUD 2027',
                style: 'title'
            },
            {
                text: 'CREDENCIAL DE ADJUDICACIÓN',
                style: 'credencial'
            },
            {
                text: 'Por medio de la presente, se acredita al(la) Señor(ita):',
                style: 'acredita'


            },
            {
                text: `${data.nombre}`,
                style: 'nombre'
            },
            {
                text: [`Alumno(a) de la ${data.universidad} con DNI N° `, {
                    text: `${data.dni.trim()}`,
                    bold: true,
                }, ` quien adjudicó una vacante, en el `, {
                    text: `${data.nivelDescripcion} ${data.ipress}`,
                    bold: true,
                }, ` de la `, {
                    text: `Red ${data.red}`,
                    bold: true,
                }, `, con una nota de `, {
                    text: `${data.puntaje}`,
                    color: 'red'
                }, `, en el proceso de selección del Programa de Internado Médico ESSALUD 2027.\n\nSe expide la presente, para conocimiento y fines pertinentes.`],

                alignment: 'justify',
                margin: [20, 0, 20, 0],
                fontSize: 14,
            },
            {
                text: `${this.sysDate(data.sedeNombre)}`,
                alignment: 'right',
                margin: [20, 20, 20, 40],
                fontSize: 14,
            },
            // AQUI PEGA EL BASE64 DE LA FIRMA - Formato:
             {
                 image: 'data:image/png;base64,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',
                 width: 200,
                 alignment: 'center',
                 margin: [0, 0, 0, 10]
             },
            {
                text: '',
                alignment: 'center',
                fontSize: 8,
                color: '#6c757d',
                margin: [20, 0, 20, 0]
            }
        ];

    }

    private convertDataToPDF(datasurce: any): any {
        let dataReturn: any = [];
        datasurce.map((elem: any) => {
            dataReturn.push(this.header(elem),
                {
                    text: '', fit: '80',
                    pageBreak: 'after'
                }
            );
        });
        return dataReturn;
    }

    eventExport(): void {
        const header = ['DNI', 'NOMBRE APELLIDO', 'UNIVERSIDAD', 'PUNTAJE', 'IPRESS', 'ESTADO'];
        this.excelService.generateExcel('REPORTE DE ESTUDIANTES', header, this.convertDataToExcel(this.resContenidoExcelDataApproveds));

    }

    private convertDataToExcel(data: ResContenidoExcelDataApproved[]): any {
        let result: any[] = [];
        data.map(ed => {
            let estado: string;
            if (ed.estado) {
                estado = 'ADJUDICADO';
            } else if (ed.renuncio) {
                estado = 'RENUNCIÓ';
            } else if (ed.ausente) {
                estado = 'AUSENTE';
            } else {
                estado = 'DESISTIÓ';
            }

            result.push([
                ed.dni,
                ed.nombre,
                ed.universidad,
                ed.puntaje,
                ed.ipress,
                estado
            ]);

        });
        return result;
    }

    eventExportTotal(): void {
        this.isBlocking = true;
        this.approvedService.getReporteAgrupado().subscribe({
            next: (response) => {
                const header = ['N°', 'Entidad Educativa', 'IPRESS', 'Red Asistencial/Prestacional', 'Cantidad'];
                const data = this.convertDataToExcelAgrupado(response.datos);
                this.excelService.generateExcel('REPORTE AGRUPADO POR UNIVERSIDAD', header, data);
                this.isBlocking = false;
            },
            error: (e) => {
                Swal.fire({
                    position: SwalConfig.MESSAGE_POSITION,
                    icon: 'error',
                    title: 'Error al obtener datos',
                    showConfirmButton: true,
                });
                this.isBlocking = false;
            }
        });
    }

    private convertDataToExcelAgrupado(data: any[]): any {
        let result: any[] = [];
        let contador = 1;
        data.forEach(item => {
            result.push([
                contador++,
                item.universidad || '',
                item.ipress || '',
                item.red || '',
                item.cantidad || 0
            ]);
        });
        return result;
    }
}

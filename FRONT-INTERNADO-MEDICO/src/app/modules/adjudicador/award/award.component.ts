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
    public resContenidoExcelDataApprovedsNoasigandos: ResContenidoExcelDataApproved[] = [];
    public resContenidoExcelDataApprovedsAsigandos: ResContenidoExcelDataApproved[] = [];

    public resContenidoExcelDataApprovedsExportPdf: ResContenidoExcelDataApproved[] = [];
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
        if (localStorage.getItem(DataLocalStorage.USERNAME) === '08561160') {
            this.selectedSede = {value: 1, label: 'Ancash'};
        } else if (localStorage.getItem(DataLocalStorage.USERNAME) === '08364832') {
            this.selectedSede = {value: 2, label: 'Arequipa'};
        } else {
            this.selectedSede = {value: 3, label: 'Lima'};
        }
    }

    getUserSede(username: string | null) {
        this.userSedeService.getUserSede(username).subscribe(response => {
            this.resUserSedeData = response.datos[0];
            if (this.rol !== '1') {
                this.selectedSede.value = this.resUserSedeData.idDede;
                this.getVacants();
            }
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
        this.approvedService.getAprobados(idSede.toString()).subscribe(response => {
                this.resContenidoExcelApproveds = response;
                this.resContenidoExcelDataApproveds = this.resContenidoExcelApproveds.datos;
                this.ordenarPostulantes();
            }
        );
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
            this.approvedService.verContenidoExcel(formDatos).subscribe({
                next: (response) => {
                    this.resContenidoExcelApproveds = response;
                    this.resContenidoExcelDataApproveds = this.resContenidoExcelApproveds.datos;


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
            console.log(error)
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
        console.log(resContenidoExcelDataApproved);
        const body: any = {};
        body.descripcion = '';
        body.aprobado_id = resContenidoExcelDataApproved.idAprobado;
        body.ipress_id = resContenidoExcelDataApproved.idIpress;
        body.estado = true;
        const ipress: string | null | undefined = this.vacantsData.find(item => item.idIpress === parseInt(String(resContenidoExcelDataApproved.idIpress)))?.ipress;
        const ipressData = this.vacantsData.find(item => item.idIpress === parseInt(String(resContenidoExcelDataApproved.idIpress)));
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
                        this.getVacants();
                        
                        // Verificar si el IPRESS quedó con 0 vacantes libres
                        if (ipressData && ipressData.libre - 1 === 0) {
                            Swal.fire({
                                icon: 'warning',
                                title: '¡Atención!',
                                html: `<strong>Se acabaron las plazas de:</strong><br/>
                                       <strong>IPRESS:</strong> ${ipressData.ipress}<br/>
                                       <strong>Red:</strong> ${ipressData.red}<br/>
                                       <strong>Nivel:</strong> ${ipressData.nivel}`,
                                confirmButtonText: 'Entendido'
                            });
                        }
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
                        <p style="color: #d32f2f; font-weight: bold;">Esta acción liberará la vacante y marcará al postulante como  "Renunció".</p>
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
        let dataValue: string;
        if (+value < 10) {
            dataValue = '0' + value.toString();
        } else {
            dataValue = value;
        }
        return dataValue;
    }

    header(data: any) {
        this.sysDate();
        return [
            {
                image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASsAAABFCAYAAAASLcAqAAAAAXNSR0IArs4c6QAAFRJJREFUeF7tXT1WHUcWvtUcCyIP3oAtRzOZcDIWkdEKhFZgtALjYIwy4Qx5AqMVCK1AsAKjCOxEEE6knw0YEwE+6ppzq16//quqe2919+v3UPU5JLzq+rld9dX9vwr6ep6cbIBW2wDwsNLlOSi9D3vrB30N07mfn37fhAy2QevvKn1dgtKv4GplG/a/ueg8RuogUSBRoHcKqF56fHKyBVq98Pal1GvY+3ajl7G6dPLk5AC0+j7QxSXk2Xfw33+fdRkmvZsokCjQPwW6g5XlqH4jp6b0z7C3vku2G6rBk5Nd0Oopo3vksu7B3vo7RtvUJFEgUWBGFOgDrChupVjKJTy7/48Zras+zJOTu6DVW/bYSr+EvfUtdvvUMFEgUWBwCnQHq52T9wDqS9ZMlX4Ae+vHrLZ9NuJzVeWo18tfJP1Vnx8h9ZUo0I0CPYDVqWZPQatH8Mu3h+z2fTV88vtxQ6FO9zwWsNIzSy0SBT5JCnQDq+03q7B8/SebcmPprRJYsT9RapgoMK8U6AZW6AaAJn/uM5YuaOcUubmqSwU948RZ0TRKLRIFZkiBeLCyXBXqn+4J5juOa8BPp9ug4FfRPMcyBggmmZomCnxKFIgDq53TfQB4DACfRxLrCJTenpl7gAXW9+z5jiWuRhIzvZYo8ClQIA6srBPoc/bhb1JyDHGQclwt53gO18sbyRL4KWz/tMZFokAcWOEK0XcJAB0tQx7hTVpcgoan8Mt95Mxm/9Agm4Bq9l8ljZgowKJAPFgV3fN0V+eg4QBulg9G5ViMtz289PiFJc911pZJjRIFxqFAN7CynuFoaaOV7Eo/Hi2g2QIqhvr8QJB5HAPAON8+jZoosFAUiAcr67bwUqS3GsMdIMxNuT/WmMC6UNsnTTZRYHYUiAMraw2kuBTXKmbLucTPEwwQp/jA2e3ENFKiAEEBGVhJxD7/wMMD1n/+WIMsxxxatHgaIhCmtrm6szmqni1t4USBRAFDAT5YxYh9YwBWTNByeDOcQ55tpRxX6cQkCoxLAR5YdRGnZgVYfXFT7vmipfDhKBkjxt0fafREgbmhQBiseG4JXRbTj7tA/9xUUrx3+arp3USBASjgByubAfRIZO2Lm2C8I+aw3JQPsJLiPe47p7cSBTpRwA1Ws+JUyqnLAWv2cyxnmxTvnTZdejlRIIYCdbBCsW/l5pCRqO4SQF+wM4SWM7sMcGo8wDJhPtkBY44AoD+Ayt7y2grJNy9FMITTTs3nkAIYBgaZJ412fjCaM/WsSRWig9ZnJVixxD48/PACrlb2YfnqPAKszkGr3YAzaRiwbKqXnxmiKWZ1ODQf2V0ijP4M6MDqD805gutlu7lWrtYAYANydQE6O05WQ5q0qUWDAiEp4VPKABKkg3ptwYoUqQxIPZ0ivNUVvYnadEp/bd7zh+mcw7P7CADl0+ambJ0/gHeg1SqAfmSAE7kdyLdM6hmc49LHVfi4dGEARMSRoVOHfgBXK2etMJ3CWdQHnNU5RBEovRRFARtYj3/lU3z7qA5n+FICK0tsEqyCKX8bIFV8P7r+nv9LV0NZfC4R1VztTY4Pbxrk7LAYKf6GDxahQBEW/2f8wfLnda5PfwCtfjXZHrhzr4YGTRX5+gu4XrkHK1fbRFmvfqycPioadrlxMIc7WyiGzF9ZMvtNkA64Byjn30tQ6g1Afgwflw7njvtNYMUEq51TLOhZ/9iWO9j1+hXtnP7FEMXcx6cZxtJyNtUfLCDcHAJM5HUDStku5LBvCk60kv/pD5AvPYSlj5sEiDyHZ/e3wbXm5mxd8YH29kaukC7rNaROKyanfCyYjRHPGZqrvbww3IsCqEAvFXXGPFTgTmDFBKtqkVIKpLBLad719pZp1w+shvHg4cDbclqQ1MHducEmpLwvZ4H959kqmTvepyuQOMgOVc7rUwQr6/OHIVSyXPphkEYO+NdRi++S4s/IxYFjL7mY90gx0BJrCz4unbHYY64YFZpsnn3jHAvncbVy6E5BXAEtKwK8juTujuDZ/U2guEMfWEmAYiiuRDKHmE1TfWeoNUjmZb73x6MIgw5vlGf3eZEcvN7krRJnxeSsJKSVlt7y9R2ycJDB0hPQAjgGrbZBqTXQ6EYB/wKAf9LL0R/g2fpXpp3lElHv4bqtLag1HwlQcFPN4JoleiHJHGiChFuMDVaDR1FU9kNXWsW+n8BqALDi5zEnDoB6DXvfWuW47yHdFBriIf8AW9bfPu8m7g2YU/5FbSo+nZOEs/RzkKj7wvVj5tIH1pKpv2YDFn+tscenfG9ssJKI3TGrHVK3yJ1PAqshwCqisrHvg3H0OSx3g4mlL1ObUc6fxWZtHgo/WLWBzbnGyo1tFfN1cGq/Y5X/nCcEVlbviCXS+nrGswZaLps2ZqDzL6hXxrcOH7QO41NYi3O1Bplem14MVcrMgx9TAquewYq9cZhnRFJKnuSymGPaZv9riYuFO0SzXJdPl8HjbNAx9cJ5QFzTlST7C4LVLVLI0vUe5QVIrP8dup7YQidcUV20xYSNE1j1DFb0xhF+IeBzEvaWxFsWTdZdrEE2N1VbOW8tlE0RzwdW/LAkmiYcC2yzl08FrKhLoYuIWuynPNtlGZboLxnfIoFVz2C1c/K+X2tMpGIzPgmgDZGxzqR3IVebkOnVyQ47NqJDE5ApPZJEf9Xayh6HW86Wn1ewQq5F5RuWrllDJ5mjY6n941qed051gBxuAwiHfjFtrEhpveS1WgOFkRPNZ7pGu5+4z20HK6SdFcWRZhjbexdgSiukkqUXy3WBImqX8JpQ3xQY+N6N8blBMetqxeqE0AM9z87g5s4xrFwhAdGvCy1/da7Nd3MbUULvR+nITHB1JXSJor3r93kCq7J+5COhK0kRMoU6MffBDoGVhh8HrT9pxcVNA7pafxfzmSYxsP71FZ3GglV4HzwQAeZ0LgG9tISTlcfkhpMjqCI2kPoSQ1lkuuoL5JVrzkHpTfi4tMrK0d78OPySXg6K9gBSvA3188ycHMmYUmpjFb8b2nzfOlwhsOq6d3xTG8an6zlcL+96c/nfJrDqdJEH9gsfrPoWAaeT6s7Ky0UxW7Di78/ekelwqrc3Xc3ZR2nrKlHEM3LPb6jdPHBWlD5Juk4X+ITFQJnOkzufvnwJ2+P5M4rcFrDqX69dUpEFVt3Da0LbpB16I9tU8eEXxeFwc41lGEa3m2KYgOaxwWoITtslYoTB6hKul78apPIQFd3A3aMuwGpmFME2twGs5EyDjIossBp6Ej7HydBS+kpnXLgLVLmmIsXL1coFs4ozRfT+OYAxwaoaS0qtXPK7y/JKG3W6c+ZSnaBkTa62Ll3booPVkBxVQUMSrCxL/F6oOJV9TqlTHitJYHUKZLZQy55/9vddUPquyeoQL/K51x4DyPMqBrIur4mTpoZ3kGnM6gGlNcgorL+p7ymPZZg1Flg9pCRcidqhXm57kmYGEy0W6yr7Kow0VDYIVyD/rjdbSDA0rSdleJUeUqW9zPiGyQZ+A6XPTLJKfNBCiNZVyiWJBKu+wmtCm0MS7hCL4Hhrh1OLWD0WPjwr3xEAHjj1JbXvJ7+3EwoyX3Q2G5OzCotIfCdNVC9ksG0sbb49IFFBVPOcdaEtvlvusyPQcAyZyTrLy+nFMfo0HaIXmbPi6S5RHfJDMD0zZeEnwWrnFMMXujhh8rYNL/TmYOp1zOu1bFXVhxgAxtTIbKCZ9DPJgQRgw0+keg0pBxnLWRV556U0arb3xW727U5gfHCyVcPRuh5aFKy/haJ9nh16++PQxTj9Xq2yAarZJ50VpK4aWFSw4qkEeLUVkIbRflbDWUXa2yUUetNH1D0CBYIMesArvQ2oj7LZPn9kiLhHoNVBbfPLWN9ivf0p23m3GedY+tu4dEjU5hwi1Qo1pncF03jB/WjQ6ULBkAjb5CQXF6woBoIPVJ3AKlbkivnAvrg4+obijTYNVp66YNibzd6g+22OrcFFNUeJFY8lIm80Z8UjCdkqBqw4HDI5sKNB972Iei0ELbQez+YJi7B1vdWighWlElD6nuiiiOasOKl/e/vsDgVrv0puuzlKsba+WUr3hIspF2U9s1FkfGxSJmPRieLpYrrvw/N6PM4qnAWhT1G3ube60Lzsi69T67q3KY6wehksIlhR0oUkML+gdRRY9Z1hgfPhq6E3/WzM+qhokcO4NQWYy8pv8naFCTQBphtYdPcP6jY+52sA+ES6sO8T9h321uaN7m7V3wXWvwXRNeMQrRYdrChuN8YCHgVWQ4BF82MafyYsvqDPTCqVQnE9TLgDAAIO1vXDEmIu7saseVLSq73x6uBGH1jqSHbzDxoTrLhj482KAao2SJVnSaOohr+XsYg2xUv8Yy3AVY45vi/3m7cZrMKhVnHO3nFg1Tm85hzUxI+i5VMz+a5UPquqabuPTVSwpbiBXKgf9ukpiU+yv+p124/IsQBq/aE1h10XECS662Z8wcVR+jqj7H4zSY7XD3hZfeO2EdPFlt0pcflcrs26MMm8gFkDGE8oAHrROauQp0CsblYMVtRhbHFIE0ub7/b0gQBXpqXYTcaesU0mejEksjO3Oro0NFIbV/suAI6aj63Og+W6jghLI/+gNNc4pp8VzqW7PvMcNBzAzfJBL+Ey5mLLsQybnNsKHaz4jBL0rlx0sApz2HFRG2KwKlLBIrnLasa+g0yze379F/1u3x70RTVoF7BSIF2IjlyTNM+SGflRg57Lw2ddsN/0nOH2QR1adOd4GJXKxNWz5bYQtDAVEOVJXvbgjkvERI8/UAuI/v02g1WsoUUMVi7q+1g+7qR871OikH/ytsKuNM8QNV7YFFuU8GoXhS1o1tz0HP2bJEdQMc7YnBXOg6xCJDjGQ6R7KQrj8vZIXYfIC/MRLNDRNIFVmyidwcrvHMoXY3xm3JAoGLq9C9CxbfAWfcy85cOcTNhjv6jm7Mle6YlvI51aJxWoJZWB5wGspsBpxGcZJ+M65jHWIw5ccPP3F+BBifm1MSdxp7553Gad1RB7sDNY+RWqMhHGV0UZ/Z9cj1/X1RZz+Ox/OEYvtFHx9seUvFr95pxviDugAIvLoc4TZ9XSo00q+NiMq6i3+5yDJdM2sUpZziCUiI99FBwuHd5jfbU48YK32hoYrHQlw4by4gsEdHMyhfpFQH6dOys2uPVeLtHMv7nCJn/OpgyFhITex5sf09xOy9pXTwkjnzxVZELCWQxxq3EOvaRNUX7MlS7a14+EBpK52P3nPwgFWGGMotKvAl3LwkduM1iF3JtiL55OnJVPBORa8ppf3XVrufpyH0beRqF8oCgdkU9vhSDXVXdnD40vnoqfmWERwKr67aduBkQsZh/e/T6koS4ya8XFNC9PvWAlrRkwLlg9jgov4qaImRs/q7o+ol6p2N5CMq4qzOY146RwwzRFLb4Dn5uNfz7xkbkHlMjlAqR2bGF1P/N1dyUd3IDFPayLBlbFuinAQO93bqFXKWeF7cM53R8AZLsBo43ckXdcsIqzCnPBikrfE8Mld+KsQgc3ZrP4XBGqoqALbCgrXnUuLmIX3JStWLIWvHFcequyCOqfrWVT4Oejk5vD4mVmWFSwCnOW4M1rFbPXmu9QsXqGswqAVcx3HhqsgqKYfgl761ti0nHBis7KIr94osHKLwLGlfgJcRX19MJ1Tk66SVwfkBL9ql/UdfsjWGY5Bjm3leuxXKZTj6c/tIKmXbttscEqqEQFXx4t8alrvEC5I2DGiJWbQy9nJd2HFCfHdV0IcZtBUYyhR5XvrfrZDzsH8y7eGqMR0CsGk++5FOKxirP6hNqR+0VNv2YKZcl4VqGLDyry63oHCVjZTfZXzZplnUld/cbdXnV6FIYHfgDwIoNVeIM3ktL9fgyQY7LDbuFDZIjQ5GAH6apei4G0F84qMC7NLcr1VlzOCvcw7ebB0zOH1UT21yBYOUVALV+8C73rfVudj02GVwEZof8Rbkhb8RdDXeockDQpXHN+prS8w1TbhatqArgk2HdMsMKxIccAZZsxVfLQFrm6nmV62Cc1F69WDkXhOdw6jwXXRHFfUj0MF6yoQx/aZ1ROKWmwtgSseBEm/AwX0WJgiwiRbKWT1TwplehlFs9q+AZfoV4VL21p8kOTWaH6SMGqunmmyvUmtxVx00oOdqgtxQFYMOnrqYNS/QDiRsR0xDjeOyd4FS4MkG2REQdVMPBzDbhPjk3RAfu9L6aZE+xYd01xCmWCjjkpuUsDCQUaICxOwQUrikOqjotqCkx1VPh50RlSbFk56nLhxFe6JBTqAip34fNJAkT3BWcdvDHEyf3NvJyVS9Pfd0iEEQf0F/Bs/SuTsfPO9dZkgz0gk8s7uTWTKeKVsSY1N4kUrKp6qxJM39aGlYqWfUEH9sNN09LHmNV10ta8DiM2LkNSdOswVPXVeiHbcHJB+x5WaHkBeXbgTC9j3TTWwPqX+WMLm3tSntPfSjmyOE2bDQXTMiGoK7UKWq+y4yh9e14U2F54/efoYL1q55B/TWbOaIFVcTO1rSI24LTPx3xM/QhU9tYQTyvMNWXL80if0pkPb3pMG/KyXPykNLm0zyJrAm5mWy6oqgez48zmaXMsY4EVZa7uQg9JxZcu41Tfdfr4ef3gfKNW0yHZCkmcpwlWlAja7LOq8Kc5Qs6M6DY+sJIBJj2Oq4UDrMJevnHDpLe6UMBlhRoLrPgsv2zFLtAYurKSz7GZCo2Srczfug1WHK6u7K9ddIIq3tB95iFpoq/Cw75ZJrDq/v0G72GewGoYAHH748iyJsg+A+V8OwvAchfkkDALsmKpMgq5W1MGBm8Blh4GT2DVAxGH7mKewIofME5TxaS1znfJXFY2vxq6d8gT67VFJ8yiimPyrJiWk+SUa6PXW7TAdef6EH65j8rk9iPhXl3VhIwqJzsgjRn8GaMKCOMlJXTbIKIB+KPblqYcnqq9NdVZSftK7QekgENnZdw0eKl1u0/M7aJQBiqvgVJrdCrnSWpjaYXjYv7GCHOzAUpv8MYzL6JuEZXJxyB1e6jSrbSUYZlzflK/acHZ/Bjy7Axu7hyzXC+mGUoxe0WzGG+FjqFMq9PqTEbRL5uzTUFt6eZLb83ZVziHXG1CpjYF4Glz1aFFG2lWKX5bByvOBFKbRAGKAuWl53ZnoN6X/O66YK9WzligIBmn2taGbaEVzfcMv27p3OdhzhQzRADj/wGvwFSwF2lXnQAAAABJRU5ErkJggg==',
                width: 100,
                margin: 10
            },
            {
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
                    text: `Red Prestacional ${data.red}`,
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
            // AQUI PEGA EL BASE64 DE LA FIRMA - Formato:,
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
        this.approvedService.getAprobadosTotal().subscribe({
            next: (response) => {
                const header = ['DNI', 'NOMBRE APELLIDO', 'UNIVERSIDAD', 'PUNTAJE', 'IPRESS', 'ESTADO', 'ADJUDICADOS'];
                const data = this.convertDataToExcelTotal(response.datos);
                this.excelService.generateExcel('REPORTE TOTAL DE ESTUDIANTES', header, data);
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

    private convertDataToExcelTotal(data: any[]): any {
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

            // Determinar ADJUDICADOS según nuevo_temporal
            let adjudicados: number;
            if (ed.nuevoTemporal === 'nuevo') {
                adjudicados = 2;
            } else if (ed.nuevoTemporal === 'antiguo') {
                adjudicados = 1;
            } else {
                adjudicados = 0; // Por defecto si no tiene valor
            }

            result.push([
                ed.dni,
                ed.nombre,
                ed.universidad,
                ed.puntaje,
                ed.ipress || '',
                estado,
                adjudicados
            ]);
        });
        return result;
    }
}

import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { PreparacionSessionService, PrepProcess, preparationError } from '../preparacion-session.service';
import { getProcessStateHumanLabel } from '../utils/process-helpers';

const processStyles = '';
const archivedProcessSuffix = ' [ELIMINADO]';

@Component({
    selector: 'prep-processes',
    template: `
        <div class="prep-page-header prep-header-flex">
            <div class="prep-header-left">
                <h2 class="prep-page-title">
                    <i class="pi pi-briefcase"></i>
                    <span>{{isComite ? 'Procesos' : 'Procesos de Examen'}}</span>
                </h2>
                <p class="prep-page-subtitle" *ngIf="!isComite">
                    Gestión anual de convocatorias, recepción de preguntas, selección por Comité Ad Hoc y generación de cuadernillo.
                </p>
            </div>
            <div class="prep-header-actions" *ngIf="session.administrative">
                <a routerLink="new" class="prep-btn prep-btn-primary prep-hero-new-btn">
                    <i class="pi pi-plus"></i>
                    <span>Crear nuevo proceso</span>
                </a>
            </div>
        </div>

        <div class="prep-banner prep-banner-info notice-box prep-hero-notice">
            <i class="pi pi-info-circle prep-banner-icon"></i>
            <div class="prep-hero-notice-text">
                <ng-container *ngIf="isComite">
                    <strong>Flujo anual:</strong> Cada proceso gestiona la preparación, recepción de preguntas, selección por Comité Ad Hoc y generación final del cuadernillo.
                </ng-container>
                <ng-container *ngIf="!isComite">
                    <strong>Flujo anual:</strong> Cada proceso de examen gestiona la preparación, recepción de preguntas, selección por Comité Ad Hoc y generación final del cuadernillo de examen.
                </ng-container>
            </div>
        </div>

        <div class="prep-card prep-filter-card" *ngIf="!isComite">
            <h4 class="prep-filter-title">
                <i class="pi pi-filter"></i>
                <span>Filtros de búsqueda</span>
            </h4>
            <form (ngSubmit)="load()" class="prep-filter-form">
                <div class="prep-filter-row">
                    <div class="prep-filter-field prep-filter-field-anio">
                        <label for="prep-filter-anio">Año</label>
                        <input
                            id="prep-filter-anio"
                            name="anio"
                            type="text"
                            inputmode="numeric"
                            maxlength="4"
                            autocomplete="off"
                            [(ngModel)]="anioFilter"
                            (keydown)="onAnioKeyDown($event)"
                            (input)="onAnioInput($event)"
                            (paste)="onAnioPaste($event)"
                            placeholder="EJ: 2026"
                        />
                    </div>
                    <div class="prep-filter-field prep-filter-field-estado">
                        <label for="prep-filter-estado">Estado</label>
                        <div class="prep-select-wrapper">
                            <select id="prep-filter-estado" name="estado" [(ngModel)]="estadoFilter" class="prep-select-styled">
                                <option value="">Todos los estados</option>
                                <option value="BORRADOR">Configuración inicial</option>
                                <option value="RECEPCION_PREGUNTAS">RECEPCION_PREGUNTAS</option>
                                <option value="SELECCION_EXPERTOS">SELECCION_EXPERTOS</option>
                                <option value="REVISION_EXAMEN">REVISION_EXAMEN</option>
                                <option value="CERRADO">CERRADO</option>
                                <option value="GENERADO">GENERADO</option>
                            </select>
                            <i class="pi pi-chevron-down prep-select-chevron"></i>
                        </div>
                    </div>
                    <div class="prep-filter-action">
                        <button type="submit" [disabled]="busy" class="prep-btn-consultar">
                            <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-search'"></i>
                            <span>Consultar</span>
                        </button>
                    </div>
                </div>
            </form>
        </div>

        <p role="alert" *ngIf="error" class="danger-box">{{error}}</p>

        <div class="prep-card prep-table-card">
            <div class="prep-table-header-bar">
                <div class="prep-table-header-title">
                    <i class="pi pi-list"></i>
                    <span>{{isComite ? 'Listado de procesos' : 'Listado de procesos de examen'}}</span>
                </div>
                <span class="badge badge-active prep-table-count-badge" *ngIf="processes.length">
                    {{processes.length}} {{processes.length === 1 ? 'registro' : 'registros'}}
                </span>
            </div>
            <div class="prep-table-wrapper">
                <table class="prep-processes-table">
                    <caption class="sr-only">{{isComite ? 'Listado de procesos' : 'Listado de procesos de examen'}}</caption>
                    <thead>
                        <tr>
                            <th class="col-anio">Año</th>
                            <th class="col-denominacion">Denominación</th>
                            <th class="col-estado">Estado</th>
                            <th class="col-configuracion">Parámetros</th>
                            <th class="col-accion">Acción</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr *ngFor="let p of processes">
                            <td class="col-anio">
                                <strong class="prep-anio-text">{{p.anio}}</strong>
                            </td>
                            <td class="col-denominacion">
                                <strong class="prep-nombre-text">{{p.nombre}}</strong>
                            </td>
                            <td class="col-estado">
                                <span class="badge" [ngClass]="p.estado === 'BORRADOR' ? 'badge-draft' : (p.estado === 'CERRADO' || p.estado === 'GENERADO' ? 'badge-closed' : 'badge-active')">
                                    <i class="pi" [ngClass]="p.estado === 'BORRADOR' ? 'pi-file-edit' : (p.estado === 'RECEPCION_PREGUNTAS' ? 'pi-upload' : (p.estado === 'SELECCION_EXPERTOS' ? 'pi-users' : (p.estado === 'REVISION_EXAMEN' ? 'pi-check-circle' : 'pi-lock')))"></i>
                                    {{getProcessStateHumanLabel(p.estado)}}
                                </span>
                            </td>
                            <td class="col-configuracion">
                                <span *ngIf="p.totalPreguntas; else sinConfig" class="prep-config-text">
                                    {{p.totalPreguntas}} preguntas &middot; {{p.numeroAlternativas}} alternativas &middot; Modo {{p.modo}}
                                </span>
                                <ng-template #sinConfig>
                                    <span class="prep-config-text-empty">Sin configurar</span>
                                </ng-template>
                            </td>
                            <td class="col-accion">
                                <a [routerLink]="[p.id]" class="prep-action-link">
                                    <span>{{session.administrative ? 'Consultar / gestionar' : (isComite ? 'Iniciar proceso institucional' : 'Ver proceso institucional')}}</span>
                                    <i class="pi pi-chevron-right"></i>
                                </a>
                                <button *ngIf="isSuperadmin && !isArchived(p)" type="button" class="prep-action-delete"
                                    [disabled]="busy || deletingId === p.id" (click)="openArchiveModal(p, $event)">
                                    <i class="pi pi-trash" aria-hidden="true"></i>
                                    <span>{{deletingId === p.id ? 'Eliminando...' : 'Eliminar proceso'}}</span>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div *ngIf="!busy && !processes.length" class="prep-empty-state">
                <i class="pi pi-inbox"></i>
                <span>{{isComite ? 'No se encontraron procesos.' : 'No se encontraron procesos de examen.'}}</span>
            </div>
            <div *ngIf="cursor" class="prep-pagination-bar">
                <button [disabled]="busy" (click)="load(cursor)" class="prep-btn-pagination">
                    <i class="pi pi-arrow-down"></i>
                    <span>Siguiente página</span>
                </button>
            </div>
        </div>

        <div class="prep-modal-backdrop" *ngIf="pendingArchive" (click)="closeArchiveModal()">
            <section class="prep-modal-dialog prep-archive-dialog" role="dialog" aria-modal="true"
                aria-labelledby="prep-archive-title" aria-describedby="prep-archive-description"
                (click)="$event.stopPropagation()" (keydown.escape)="closeArchiveModal()">
                <div class="modal-header">
                    <h3 id="prep-archive-title"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> Eliminar proceso</h3>
                    <button type="button" class="modal-close-btn" aria-label="Cerrar modal" (click)="closeArchiveModal()" [disabled]="!!deletingId">
                        <i class="pi pi-times" aria-hidden="true"></i>
                    </button>
                </div>
                <div id="prep-archive-description" class="prep-archive-description">
                    <p>¿Eliminar el proceso <strong>«{{displayName(pendingArchive)}}»</strong>?</p>
                    <p>Dejará de aparecer en los listados de todos los usuarios.</p>
                </div>
                <p role="alert" *ngIf="archiveError" class="danger-box">{{archiveError}}</p>
                <div class="prep-archive-actions">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="closeArchiveModal()" [disabled]="!!deletingId">Cancelar</button>
                    <button #archiveConfirmButton type="button" class="prep-btn prep-btn-danger" (click)="archiveProcess()" [disabled]="!!deletingId">
                        <i class="pi" [ngClass]="deletingId ? 'pi-spin pi-spinner' : 'pi-trash'" aria-hidden="true"></i>
                        {{deletingId ? 'Eliminando...' : 'Eliminar proceso'}}
                    </button>
                </div>
            </section>
        </div>
    `,
    styles: [processStyles]
})
export class PreparacionProcessesComponent implements OnInit {
    @ViewChild('archiveConfirmButton') archiveConfirmButton?: ElementRef<HTMLButtonElement>;
    processes: PrepProcess[] = [];
    cursor: string | null = null;
    anioFilter: number | string | null = null;
    estadoFilter = '';
    error = '';
    busy = false;
    deletingId: string | null = null;
    pendingArchive: PrepProcess | null = null;
    archiveError = '';
    private archiveTrigger: HTMLElement | null = null;

    getProcessStateHumanLabel = getProcessStateHumanLabel;

    get isComite(): boolean {
        return this.session.profile.value?.rol === 'EXPERTO';
    }

    get isSuperadmin(): boolean {
        return this.session.profile.value?.rol === 'SUPERADMIN';
    }

    isArchived(process: PrepProcess): boolean {
        return process.nombre.endsWith(archivedProcessSuffix);
    }

    displayName(process: PrepProcess): string {
        return this.isArchived(process) ? process.nombre.slice(0, -archivedProcessSuffix.length) : process.nombre;
    }

    constructor(public readonly session: PreparacionSessionService) {}

    ngOnInit(): void {
        void this.load();
    }

    onAnioKeyDown(event: KeyboardEvent): void {
        if (
            ['Backspace', 'Tab', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape'].includes(event.key) ||
            event.ctrlKey ||
            event.metaKey
        ) {
            return;
        }
        if (!/^\d$/.test(event.key)) {
            event.preventDefault();
        }
    }

    onAnioInput(event: Event): void {
        const input = event.target as HTMLInputElement | null;
        const raw = input?.value || '';
        const sanitized = raw.replace(/\D/g, '').slice(0, 4);
        if (input && raw !== sanitized) {
            input.value = sanitized;
        }
        this.anioFilter = sanitized || null;
    }

    onAnioPaste(event: ClipboardEvent): void {
        event.preventDefault();
        const clipboardData = event.clipboardData?.getData('text') || '';
        const sanitized = clipboardData.replace(/\D/g, '').slice(0, 4);
        const input = event.target as HTMLInputElement | null;
        if (input) {
            input.value = sanitized;
        }
        this.anioFilter = sanitized || null;
    }

    openArchiveModal(process: PrepProcess, event: Event): void {
        if (!this.isSuperadmin || this.isArchived(process) || this.deletingId) return;
        this.pendingArchive = process;
        this.archiveError = '';
        this.archiveTrigger = event.currentTarget as HTMLElement;
        setTimeout(() => this.archiveConfirmButton?.nativeElement.focus());
    }

    closeArchiveModal(): void {
        if (this.deletingId) return;
        this.pendingArchive = null;
        this.archiveError = '';
        const trigger = this.archiveTrigger;
        this.archiveTrigger = null;
        setTimeout(() => trigger?.focus());
    }

    async archiveProcess(): Promise<void> {
        const process = this.pendingArchive;
        if (!process || !this.isSuperadmin || this.deletingId) return;
        this.deletingId = process.id;
        this.archiveError = '';
        try {
            await this.session.request<PrepProcess>('DELETE', '/processes/' + encodeURIComponent(process.id), undefined, process.revision);
            this.pendingArchive = null;
            this.archiveTrigger = null;
            await this.load();
        } catch (e) {
            this.archiveError = preparationError(e);
        } finally {
            this.deletingId = null;
        }
    }

    async load(cursor?: string | null): Promise<void> {
        this.busy = true;
        this.error = '';
        const params = new URLSearchParams({ limit: '20' });
        if (cursor) params.set('cursor', cursor);
        const rawAnio = this.anioFilter !== null && this.anioFilter !== undefined ? String(this.anioFilter).trim() : '';
        const cleanAnio = rawAnio.replace(/\D/g, '').slice(0, 4);
        if (cleanAnio) params.set('anio', cleanAnio);
        if (this.estadoFilter) params.set('estado', this.estadoFilter);
        try {
            const result = await this.session.request<{ items: PrepProcess[]; nextCursor: string | null }>('GET', '/processes?' + params.toString());
            this.processes = result.items;
            this.cursor = result.nextCursor;
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }
}

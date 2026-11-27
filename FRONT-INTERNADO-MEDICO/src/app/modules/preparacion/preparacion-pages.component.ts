import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, NavigationStart, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import {
    preparationError,
    PreparacionSessionService,
    PrepUser,
    PrepUniversity,
    PrepUniversityUser,
    PrepContent,
    PrepVersion,
    PrepVersionSummary
} from './preparacion-session.service';
import { getRoleHumanLabel } from './utils/process-helpers';

const formStyles = 'form{display:grid;gap:1rem;max-width:44rem;margin:1rem 0}label{display:grid;gap:.35rem}input,select,textarea{padding:.65rem;border:1px solid #667085;border-radius:4px;width:100%}button{padding:.65rem 1rem;margin:.35rem .5rem .35rem 0;cursor:pointer}button:disabled{cursor:default;opacity:.6}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.6rem;border-bottom:1px solid #ddd}output{display:block;overflow-wrap:anywhere;padding:1rem;background:#fff1c2}section{margin:1rem 0}.version-box{background:#f8f9fa;border:1px solid #ced4da;padding:1rem;margin:1rem 0;border-radius:4px}.digest{font-family:monospace;word-break:break-all;font-size:.85rem;background:#e9ecef;padding:.25rem .5rem;border-radius:3px}pre.plain-text{white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid #ddd;padding:1rem;border-radius:4px;font-family:inherit}';

@Component({
    selector: 'prep-shell',
    template: `
        <div class="prep-shell-container" [class.prep-shell-anonymous]="session.state === 'ANONYMOUS' || session.state === 'UNKNOWN'">
            <header class="prep-topbar" *ngIf="session.state !== 'ANONYMOUS' && session.state !== 'UNKNOWN'">
                <div class="prep-topbar-content">
                    <div class="prep-brand">
                        <img class="prep-logo" src="assets/images/logo/essalud_blue.png" alt="EsSalud" />
                        <div class="prep-brand-divider"></div>
                        <div class="prep-brand-text">
                            <span class="prep-brand-title">Sistema de Gestión</span>
                            <span class="prep-brand-subtitle">Internado Médico</span>
                        </div>
                    </div>

                    <div class="prep-user-section">
                        <div class="prep-user-pill" *ngIf="session.profile.value as prof">
                            <span class="prep-user-icon"><i class="pi pi-user"></i></span>
                            <span class="prep-user-name">{{prof.nombres}} {{prof.apellidos}}</span>
                            <span class="prep-role-badge">{{getRoleLabel(prof.rol)}}</span>
                        </div>
                        <button type="button" class="prep-btn-logout" [disabled]="busy" (click)="logout()">
                            <span class="prep-btn-icon"><i class="pi pi-power-off"></i></span>
                            <span class="prep-btn-text">Cerrar sesión</span>
                        </button>
                    </div>
                </div>

                <nav class="prep-nav-bar" aria-label="Preparación">
                    <div class="prep-nav-content">
                        <ng-container *ngIf="session.state === 'NORMAL'">
                            <!-- Menú para roles operativos: EXPERTO (Comité Ad Hoc) y UNIVERSIDAD -->
                            <ng-container *ngIf="session.profile.value?.rol === 'EXPERTO' || session.profile.value?.rol === 'UNIVERSIDAD'">
                                <a class="prep-nav-link" routerLink="processes" routerLinkActive="nav-active">
                                    <span class="prep-nav-icon"><i class="pi pi-briefcase"></i></span>
                                    <span class="prep-nav-label">Procesos</span>
                                </a>
                                <a class="prep-nav-link" routerLink="profile" routerLinkActive="nav-active">
                                    <span class="prep-nav-icon"><i class="pi pi-user"></i></span>
                                    <span class="prep-nav-label">Mi perfil</span>
                                </a>
                                <a class="prep-nav-link" routerLink="password-change" routerLinkActive="nav-active">
                                    <span class="prep-nav-icon"><i class="pi pi-key"></i></span>
                                    <span class="prep-nav-label">Cambiar contraseña</span>
                                </a>
                            </ng-container>

                            <!-- Menú estándar para Administradores -->
                            <ng-container *ngIf="session.profile.value?.rol !== 'EXPERTO' && session.profile.value?.rol !== 'UNIVERSIDAD'">
                                <a class="prep-nav-link" routerLink="profile" routerLinkActive="nav-active">
                                    <span class="prep-nav-icon"><i class="pi pi-user"></i></span>
                                    <span class="prep-nav-label">Mi perfil</span>
                                </a>
                                <a class="prep-nav-link" routerLink="processes" routerLinkActive="nav-active" *ngIf="session.administrative">
                                    <span class="prep-nav-icon"><i class="pi pi-briefcase"></i></span>
                                    <span class="prep-nav-label">Procesos</span>
                                </a>
                                <a class="prep-nav-link" routerLink="users" routerLinkActive="nav-active" *ngIf="session.administrative">
                                    <span class="prep-nav-icon"><i class="pi pi-users"></i></span>
                                    <span class="prep-nav-label">Usuarios</span>
                                </a>
                                <a class="prep-nav-link" routerLink="universities" routerLinkActive="nav-active" *ngIf="session.administrative">
                                    <span class="prep-nav-icon"><i class="pi pi-building"></i></span>
                                    <span class="prep-nav-label">Universidades</span>
                                </a>
                                <a class="prep-nav-link" routerLink="categories" routerLinkActive="nav-active" *ngIf="session.administrative">
                                    <span class="prep-nav-icon"><i class="pi pi-tags"></i></span>
                                    <span class="prep-nav-label">Categorías</span>
                                </a>
                                <a class="prep-nav-link" routerLink="contents" routerLinkActive="nav-active" *ngIf="session.administrative">
                                    <span class="prep-nav-icon"><i class="pi pi-file"></i></span>
                                    <span class="prep-nav-label">Contenidos</span>
                                </a>
                                <a class="prep-nav-link" routerLink="audit" routerLinkActive="nav-active" *ngIf="session.administrative">
                                    <span class="prep-nav-icon"><i class="pi pi-shield"></i></span>
                                    <span class="prep-nav-label">Auditoría e Integridad</span>
                                </a>
                                <a class="prep-nav-link" routerLink="password-change" routerLinkActive="nav-active">
                                    <span class="prep-nav-icon"><i class="pi pi-key"></i></span>
                                    <span class="prep-nav-label">Cambiar contraseña</span>
                                </a>
                            </ng-container>
                        </ng-container>
                    </div>
                </nav>
            </header>

            <main class="prep-main-canvas">
                <h1 *ngIf="session.state === 'ANONYMOUS' || session.state === 'UNKNOWN'" style="display:none;">Sistema de Gestión de Internado Médico</h1>
                <prep-tools></prep-tools>
                <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                    <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                    <span>{{error}}</span>
                </div>
                <router-outlet></router-outlet>
            </main>

            <!-- MODAL DE FINALIZACIÓN Y AGRADECIMIENTO POR ENTREGA DE PREGUNTAS -->
            <div class="prep-modal-backdrop" *ngIf="session.completionModalState as modal" style="z-index: 9999;">
                <div class="prep-modal-dialog" style="max-width: 520px; text-align: center; padding: 2.5rem 2rem; border-radius: 12px; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.2), 0 8px 10px -6px rgba(0,0,0,0.2);">
                    <ng-container *ngIf="modal.phase === 'SPINNER'">
                        <div style="margin-bottom: 1.5rem;">
                            <i class="pi pi-spin pi-spinner" style="font-size: 3.5rem; color: #0077c8;"></i>
                        </div>
                        <h3 style="font-size: 1.35rem; font-weight: 700; color: #0f172a; margin-bottom: 0.75rem;">
                            Finalizando Entrega de Preguntas
                        </h3>
                        <p style="color: #64748b; font-size: 0.95rem; line-height: 1.5; margin: 0;">
                            Asegurando la custodia institucional y completando el registro del proceso...
                        </p>
                    </ng-container>

                    <ng-container *ngIf="modal.phase === 'SUCCESS'">
                        <div style="margin-bottom: 1.25rem;">
                            <div style="width: 72px; height: 72px; border-radius: 50%; background-color: #dcfce7; display: inline-flex; align-items: center; justify-content: center;">
                                <i class="pi pi-check" style="font-size: 2.25rem; color: #16a34a;"></i>
                            </div>
                        </div>
                        <h3 style="font-size: 1.4rem; font-weight: 700; color: #0f172a; margin-bottom: 0.75rem;">
                            ¡Muchas Gracias por su Participación!
                        </h3>
                        <p style="color: #334155; font-size: 0.95rem; line-height: 1.6; margin-bottom: 1rem;">
                            Su universidad ha completado satisfactoriamente la entrega de todas las preguntas requeridas para el proceso del Internado Médico.
                        </p>
                        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 1.25rem; text-align: left; font-size: 0.9rem; color: #475569;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 0.35rem;">
                                <span style="font-weight: 600; color: #1e293b;">Estado de recepción:</span>
                                <span style="font-weight: 600; color: #16a34a;">Completado al 100%</span>
                            </div>
                            <div *ngIf="modal.recibidas !== undefined && modal.esperadas !== undefined" style="display: flex; justify-content: space-between; margin-bottom: 0.35rem;">
                                <span style="font-weight: 600; color: #1e293b;">Preguntas recibidas:</span>
                                <span style="font-weight: 600; color: #0f172a;">{{modal.recibidas}} de {{modal.esperadas}}</span>
                            </div>
                            <div style="font-size: 0.82rem; color: #64748b; margin-top: 0.5rem; border-top: 1px dashed #cbd5e1; padding-top: 0.5rem;">
                                Por protocolos estrictos de confidencialidad y custodia del examen, el acceso de la institución ha finalizado de forma segura.
                            </div>
                        </div>

                        <button type="button" class="prep-btn prep-btn-primary" (click)="session.finishCompletionModal()" style="width: 100%; padding: 0.75rem; font-size: 1rem; font-weight: 600; justify-content: center;">
                            <span>Finalizar y Salir</span>
                            <span *ngIf="modal.countdown > 0" style="font-weight: 400; opacity: 0.85; margin-left: 0.35rem;">({{modal.countdown}}s)</span>
                        </button>
                    </ng-container>
                </div>
            </div>
        </div>
    `
})
export class PreparacionShellComponent {
    error = ''; busy = false;
    getRoleLabel(rol?: string): string { return getRoleHumanLabel(rol, true); }
    constructor(public readonly session: PreparacionSessionService) {}
    async logout(): Promise<void> { this.busy = true; this.error = ''; try { await this.session.logout(); } catch (e) { this.error = preparationError(e); } finally { this.busy = false; } }
}

@Component({
    selector: 'prep-login',
    template: `
        <div class="prep-login-wrapper">
            <div class="prep-login-card">
                <div class="prep-login-header">
                    <img class="prep-login-logo" src="assets/images/logo/essalud_blue.png" alt="EsSalud" />
                    <h1 class="prep-login-title">Sistema de Gestión</h1>
                    <span class="prep-login-subtitle">Internado Médico</span>
                    <p class="prep-login-desc">Ingrese sus credenciales autorizadas para acceder al sistema institucional.</p>
                </div>

                <form #form="ngForm" (ngSubmit)="submit()" class="prep-login-form">
                    <div class="prep-field">
                        <label for="prep-dni">Documento de Identidad (DNI)</label>
                        <div class="prep-input-icon-wrapper">
                            <i class="pi pi-id-card prep-input-icon"></i>
                            <input
                                id="prep-dni"
                                name="dni"
                                [(ngModel)]="dni"
                                required
                                pattern="[0-9]{8}"
                                maxlength="8"
                                inputmode="numeric"
                                autocomplete="username"
                                placeholder="DNI (8 dígitos)"
                                class="prep-input"
                            />
                        </div>
                    </div>

                    <div class="prep-field">
                        <label for="prep-pwd">Contraseña de Acceso</label>
                        <div class="prep-input-icon-wrapper">
                            <i class="pi pi-lock prep-input-icon"></i>
                            <input
                                id="prep-pwd"
                                name="password"
                                [(ngModel)]="password"
                                required
                                type="password"
                                autocomplete="current-password"
                                placeholder="Contraseña de acceso"
                                class="prep-input"
                            />
                        </div>
                    </div>

                    <button type="submit" class="prep-btn prep-btn-primary prep-btn-block" [disabled]="busy || form.invalid">
                        <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-sign-in'"></i>
                        <span>{{busy ? 'Verificando credenciales...' : 'Ingresar'}}</span>
                    </button>

                    <div class="prep-banner" [ngClass]="isClosedSuccess ? 'prep-banner-success' : 'prep-banner-danger'" role="alert" *ngIf="error || session.closedNotice">
                        <i class="pi prep-banner-icon" [ngClass]="isClosedSuccess ? 'pi-check-circle' : 'pi-exclamation-circle'"></i>
                        <span>{{error || session.closedNotice}}</span>
                    </div>
                </form>

                <div class="prep-login-footer">
                    <span>Seguridad y Confidencialidad Institucional &bull; EsSalud</span>
                </div>
            </div>

            <!-- MODAL COMPROMISO DE CONFIDENCIALIDAD Y DECLARACIÓN JURADA -->
            <div class="prep-modal-backdrop" *ngIf="mostrarModalConfidencialidad" (click)="cerrarModalConfidencialidad()">
                <div class="prep-modal prep-confidencialidad-modal" (click)="$event.stopPropagation()">
                    <div class="prep-modal__header">
                        <h3 class="modal-title" style="display:flex;align-items:center;gap:0.5rem;color:#0077c8;">
                            <i class="pi pi-shield"></i>
                            <span>Declaración Jurada y Compromiso de Confidencialidad</span>
                        </h3>
                        <button type="button" class="modal-close-btn" (click)="cerrarModalConfidencialidad()" title="Cerrar" [disabled]="busy">
                            <i class="pi pi-times"></i>
                        </button>
                    </div>
                    <div class="prep-modal__body" style="text-align:justify;line-height:1.6;font-size:0.92rem;color:#334155;display:flex;flex-direction:column;gap:1rem;">
                        <p>
                            La Comisión Ad Hoc, conformada mediante Resolución de Gerencia Central
                            N° 1422-GG-GCGP-ESSALUD-2022, es la encargada de la Elaboración de la
                            Prueba de Conocimiento del Proceso de Selección del Programa de
                            Internado Médico ESSALUD 2026.
                        </p>
                        <p>
                            Asimismo, en calidad de miembro integrante del proceso para la
                            Elaboración de la Prueba de Conocimiento del Proceso de Selección del
                            Programa de Internado Médico EsSalud 2026, me comprometo a mantener la
                            confidencialidad de la información obtenida en el proceso de Elaboración
                            de la Prueba Escrita, desde su inicio hasta la etapa de adjudicación de
                            las vacantes.
                        </p>
                        <p style="font-weight:700;color:#0f172a;">
                            Por lo cual, acepto el presente Compromiso de Confidencialidad en señal de conformidad.
                        </p>
                    </div>
                    <div class="prep-modal__footer" style="display:flex;justify-content:flex-end;gap:0.75rem;margin-top:1.25rem;border-top:1px solid #e2e8f0;padding-top:1rem;">
                        <button type="button" class="prep-btn prep-btn-secondary" (click)="cerrarModalConfidencialidad()" [disabled]="busy">
                            <span>Cancelar</span>
                        </button>
                        <button type="button" class="prep-btn prep-btn-primary" (click)="confirmarIngreso()" [disabled]="busy">
                            <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-check'"></i>
                            <span>{{busy ? 'Verificando credenciales...' : 'Aceptar e Ingresar'}}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `
})
export class PreparacionLoginComponent implements OnDestroy {
    dni = '';
    password = '';

    get isClosedSuccess(): boolean {
        if (this.session.closedIsCompleted) return true;
        const msg = this.error || this.session.closedNotice || '';
        return msg.includes('entrega de preguntas ha concluido') || msg.includes('ENTREGA_COMPLETA');
    }
    aceptaConfidencialidad = false;
    mostrarModalConfidencialidad = false;
    error = '';
    busy = false;

    constructor(public readonly session: PreparacionSessionService) {}

    cerrarModalConfidencialidad(): void {
        if (this.busy) return;
        this.mostrarModalConfidencialidad = false;
        this.aceptaConfidencialidad = false;
    }

    async submit(): Promise<void> {
        if (this.busy) return;
        this.error = '';
        if (!this.aceptaConfidencialidad) {
            this.mostrarModalConfidencialidad = true;
            return;
        }
        await this.confirmarIngreso();
    }

    async confirmarIngreso(): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.error = '';
        this.aceptaConfidencialidad = true;
        try {
            await this.session.login(this.dni, this.password);
            this.mostrarModalConfidencialidad = false;
        } catch (e) {
            this.mostrarModalConfidencialidad = false;
            this.aceptaConfidencialidad = false;
            this.error = preparationError(e);
        } finally {
            this.password = '';
            this.busy = false;
        }
    }

    ngOnDestroy(): void {
        this.password = '';
    }
}

@Component({
    selector: 'prep-password',
    template: `
        <div class="prep-password-page">
            <!-- 1. CABECERA -->
            <div class="prep-page-header">
                <h2 class="prep-page-title">
                    <i class="pi pi-key"></i>
                    <span>Cambiar contraseña</span>
                </h2>
                <p class="prep-page-subtitle">Actualice su contraseña de acceso al Sistema de Gestión de Internado Médico.</p>
            </div>

            <!-- 2. CONTENEDOR PRINCIPAL / TARJETA CENTRADA -->
            <div class="prep-card prep-password-card">
                <div class="prep-password-card-header">
                    <div class="prep-security-icon-circle">
                        <i class="pi pi-shield prep-security-icon"></i>
                    </div>
                    <div>
                        <h3 class="prep-security-title">Seguridad de la cuenta</h3>
                        <p class="prep-security-subtitle">Por seguridad, deberá iniciar sesión nuevamente después de actualizar su contraseña.</p>
                    </div>
                </div>

                <!-- AVISO DISCRETO -->
                <div class="prep-banner prep-banner-info">
                    <i class="pi pi-info-circle prep-banner-icon"></i>
                    <span class="prep-password-banner-text">Si recibió una credencial provisional o temporal, debe establecer una contraseña definitiva antes de operar en el sistema.</span>
                </div>

                <!-- BANNER DE ERROR -->
                <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                    <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                    <span>{{error}}</span>
                </div>

                <!-- 3. FORMULARIO -->
                <form #form="ngForm" (ngSubmit)="submit()" class="prep-password-form">
                    <!-- SECCIÓN A: CONTRASEÑA ACTUAL -->
                    <div class="prep-form-section">
                        <div class="prep-section-heading">
                            <span class="prep-section-tag"><span class="prep-section-tag-text">A</span></span>
                            <span class="prep-section-label">Credencial actual</span>
                        </div>

                        <div class="prep-field-group prep-field-current">
                            <label for="prep-actual-pwd">Contraseña actual</label>
                            <div class="prep-password-input-wrapper">
                                <i class="pi pi-lock prep-input-leading-icon"></i>
                                <input
                                    id="prep-actual-pwd"
                                    name="actual"
                                    [(ngModel)]="actual"
                                    [type]="showActual ? 'text' : 'password'"
                                    [disabled]="busy"
                                    required
                                    autocomplete="current-password"
                                    placeholder="Ingrese su contraseña actual..."
                                    class="prep-password-input"
                                />
                                <button
                                    type="button"
                                    class="prep-password-toggle-btn"
                                    [disabled]="busy"
                                    [attr.aria-label]="showActual ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'"
                                    (click)="showActual = !showActual"
                                >
                                    <i class="pi" [ngClass]="showActual ? 'pi-eye-slash' : 'pi-eye'"></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="prep-divider"></div>

                    <!-- SECCIÓN B: NUEVA CONTRASEÑA -->
                    <div class="prep-form-section">
                        <div class="prep-section-heading">
                            <span class="prep-section-tag"><span class="prep-section-tag-text">B</span></span>
                            <span class="prep-section-label">Nueva credencial</span>
                        </div>

                        <div class="prep-new-pwd-grid">
                            <div class="prep-new-pwd-fields">
                                <div class="prep-field-group">
                                    <label for="prep-new-pwd">Nueva contraseña</label>
                                    <div class="prep-password-input-wrapper">
                                        <i class="pi pi-key prep-input-leading-icon"></i>
                                        <input
                                            id="prep-new-pwd"
                                            name="nueva"
                                            [(ngModel)]="nueva"
                                            [type]="showNueva ? 'text' : 'password'"
                                            [disabled]="busy"
                                            required
                                            autocomplete="new-password"
                                            placeholder="Ingrese su nueva contraseña..."
                                            class="prep-password-input"
                                        />
                                        <button
                                            type="button"
                                            class="prep-password-toggle-btn"
                                            [disabled]="busy"
                                            [attr.aria-label]="showNueva ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'"
                                            (click)="showNueva = !showNueva"
                                        >
                                            <i class="pi" [ngClass]="showNueva ? 'pi-eye-slash' : 'pi-eye'"></i>
                                        </button>
                                    </div>
                                </div>

                                <div class="prep-field-group">
                                    <label for="prep-confirm-pwd">Confirmar nueva contraseña</label>
                                    <div class="prep-password-input-wrapper">
                                        <i class="pi pi-check-square prep-input-leading-icon"></i>
                                        <input
                                            id="prep-confirm-pwd"
                                            name="confirmation"
                                            [(ngModel)]="confirmation"
                                            [type]="showConfirmation ? 'text' : 'password'"
                                            [disabled]="busy"
                                            required
                                            autocomplete="new-password"
                                            placeholder="Repita su nueva contraseña..."
                                            class="prep-password-input"
                                        />
                                        <button
                                            type="button"
                                            class="prep-password-toggle-btn"
                                            [disabled]="busy"
                                            [attr.aria-label]="showConfirmation ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'"
                                            (click)="showConfirmation = !showConfirmation"
                                        >
                                            <i class="pi" [ngClass]="showConfirmation ? 'pi-eye-slash' : 'pi-eye'"></i>
                                        </button>
                                    </div>
                                </div>

                                <!-- 5. FEEDBACK DE COINCIDENCIA -->
                                <div class="prep-match-feedback" *ngIf="confirmation.length > 0">
                                    <div class="prep-match-msg match-success" *ngIf="nueva === confirmation">
                                        <i class="pi pi-check-circle"></i>
                                        <span>Las contraseñas coinciden.</span>
                                    </div>
                                    <div class="prep-match-msg match-error" *ngIf="nueva !== confirmation">
                                        <i class="pi pi-times-circle"></i>
                                        <span>Las contraseñas no coinciden.</span>
                                    </div>
                                </div>
                            </div>

                            <div class="prep-new-pwd-aside">
                                <!-- 4. POLÍTICA Y REQUISITOS -->
                                <div class="prep-password-requirements-card">
                                    <div class="prep-requirements-header">
                                        <i class="pi pi-info-circle"></i>
                                        <span>Requisitos de la contraseña:</span>
                                    </div>
                                    <ul class="prep-requirements-list">
                                        <li class="prep-req-item" [ngClass]="{ 'req-met': nueva.length >= 15, 'req-unmet': nueva.length > 0 && nueva.length < 15 }">
                                            <i class="pi" [ngClass]="nueva.length >= 15 ? 'pi-check-circle' : 'pi-circle'"></i>
                                            <span>Longitud mínima: al menos 15 caracteres</span>
                                        </li>
                                        <li class="prep-req-item" [ngClass]="{ 'req-met': nueva.length > 0 && actual.length > 0 && nueva !== actual, 'req-unmet': nueva.length > 0 && actual.length > 0 && nueva === actual }">
                                            <i class="pi" [ngClass]="nueva.length > 0 && actual.length > 0 && nueva !== actual ? 'pi-check-circle' : 'pi-circle'"></i>
                                            <span>Debe ser diferente a la contraseña actual</span>
                                        </li>
                                    </ul>
                                    <p class="prep-requirements-footnote">El servidor valida la política vigente al enviar el formulario.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="prep-divider"></div>

                    <!-- 6. ACCIÓN PRINCIPAL (CTA) -->
                    <div class="prep-form-submit-section">
                        <div class="prep-submit-actions-row">
                            <p class="prep-submit-helper-text">
                                Después del cambio volverá a la pantalla de inicio de sesión.
                            </p>
                            <button
                                type="submit"
                                class="prep-btn prep-btn-primary prep-btn-submit"
                                [disabled]="busy || form.invalid || nueva !== confirmation"
                            >
                                <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-key'"></i>
                                <span>{{busy ? 'Cambiando contraseña...' : 'Cambiar contraseña'}}</span>
                            </button>
                        </div>

                        <!-- EXPLICACIÓN DINÁMICA DE POR QUÉ ESTÁ DESHABILITADO -->
                        <div class="prep-disabled-reason" *ngIf="!busy && (form.invalid || nueva !== confirmation)">
                            <span *ngIf="!actual">Debe ingresar su contraseña actual.</span>
                            <span *ngIf="actual && !nueva">Debe ingresar la nueva contraseña.</span>
                            <span *ngIf="actual && nueva && !confirmation">Debe confirmar la nueva contraseña.</span>
                            <span *ngIf="actual && nueva && confirmation && nueva !== confirmation">La confirmación no coincide con la nueva contraseña.</span>
                        </div>
                    </div>
                </form>
            </div>
        </div>`
})
export class PreparacionPasswordComponent implements OnDestroy {
    actual = '';
    nueva = '';
    confirmation = '';
    error = '';
    busy = false;

    showActual = false;
    showNueva = false;
    showConfirmation = false;

    constructor(private readonly session: PreparacionSessionService) {}

    async submit(): Promise<void> {
        if (this.busy || this.nueva !== this.confirmation) return;
        this.busy = true;
        this.error = '';
        try {
            await this.session.change(this.actual, this.nueva);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.actual = '';
            this.nueva = '';
            this.confirmation = '';
            this.busy = false;
        }
    }

    ngOnDestroy(): void {
        this.actual = '';
        this.nueva = '';
        this.confirmation = '';
    }
}

@Component({
    selector: 'prep-users',
    template: `
        <div class="prep-users-page">
            <!-- 1. CABECERA -->
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <h2 class="prep-page-title">Usuarios</h2>
                    <p class="prep-page-subtitle">Administre las cuentas y permisos del Sistema de Gestión de Internado Médico.</p>
                </div>
                <div class="prep-header-actions">
                    <a routerLink="new" class="prep-btn prep-btn-primary">
                        <i class="pi pi-user-plus"></i>
                        <span>Nuevo usuario</span>
                    </a>
                </div>
            </div>

            <!-- MENSAJE DE ERROR -->
            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <div class="prep-banner-content">
                    <span>{{error}}</span>
                    <button type="button" class="prep-btn prep-btn-sm prep-btn-outline-danger" (click)="load()" [disabled]="busy">
                        <i class="pi pi-refresh"></i>
                        <span>Reintentar</span>
                    </button>
                </div>
            </div>

            <!-- 2. RESUMEN SUPERIOR (KPIs) -->
            <div class="prep-kpi-summary-strip" *ngIf="!error && users.length && !cursor">
                <div class="prep-kpi-pill kpi-blue">
                    <span class="kpi-pill-label">Usuarios mostrados</span>
                    <span class="kpi-pill-val">{{totalCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-green">
                    <span class="kpi-pill-label">Habilitados</span>
                    <span class="kpi-pill-val">{{habilitadosCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-indigo">
                    <span class="kpi-pill-label">Administradores</span>
                    <span class="kpi-pill-val">{{adminCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-purple">
                    <span class="kpi-pill-label">Universidades</span>
                    <span class="kpi-pill-val">{{uniCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-amber">
                    <span class="kpi-pill-label">Comité Ad Hoc</span>
                    <span class="kpi-pill-val">{{expertCount}}</span>
                </div>
            </div>

            <!-- 3. TARJETA DE FILTROS EN LÍNEA -->
            <div class="prep-card prep-filters-card">
                <form (submit)="consultar(); $event.preventDefault()" class="prep-filters-inline-bar">
                    <div class="prep-filter-group prep-filter-rol">
                        <label for="filter-rol">Rol</label>
                        <div class="prep-select-wrapper">
                            <select id="filter-rol" name="rol" [(ngModel)]="rol" (ngModelChange)="onFilterChange()" class="prep-select-styled">
                                <option value="">Todos los permitidos</option>
                                <option *ngFor="let role of session.creatableRoles" [value]="role">{{getRoleLabel(role)}}</option>
                            </select>
                            <i class="pi pi-chevron-down prep-select-chevron"></i>
                        </div>
                    </div>

                    <div class="prep-filter-group prep-filter-enabled">
                        <label for="filter-enabled">Estado</label>
                        <div class="prep-select-wrapper">
                            <select id="filter-enabled" name="enabled" [(ngModel)]="enabled" (ngModelChange)="onFilterChange()" class="prep-select-styled">
                                <option value="true">Habilitados</option>
                                <option value="false">Deshabilitados</option>
                                <option value="">Todos los estados</option>
                            </select>
                            <i class="pi pi-chevron-down prep-select-chevron"></i>
                        </div>
                    </div>

                    <div class="prep-filter-group prep-filter-search">
                        <label for="filter-search">Buscar</label>
                        <div class="prep-search-wrapper">
                            <i class="pi pi-search prep-search-icon"></i>
                            <input
                                id="filter-search"
                                type="text"
                                name="search"
                                [(ngModel)]="searchTerm"
                                placeholder="DNI o nombre..."
                                class="prep-search-input"
                            />
                            <button
                                *ngIf="searchTerm.trim()"
                                type="button"
                                class="prep-search-clear-btn"
                                (click)="searchTerm = ''"
                                aria-label="Limpiar búsqueda"
                            >
                                <i class="pi pi-times"></i>
                            </button>
                        </div>
                    </div>

                    <div class="prep-filter-actions-inline">
                        <button
                            type="button"
                            class="prep-btn prep-btn-outline prep-filter-clear-btn"
                            (click)="clearFilters()"
                            [disabled]="busy"
                            title="Limpiar todos los filtros"
                        >
                            <i class="pi pi-filter-slash"></i>
                            <span>Limpiar</span>
                        </button>
                    </div>
                </form>
            </div>

            <!-- 4. LISTADO DE USUARIOS -->
            <div class="prep-card prep-users-list-card">
                <div class="prep-card-header-flex">
                    <div>
                        <h3 class="prep-card-title">
                            <i class="pi pi-users"></i>
                            <span>Usuarios administrables</span>
                        </h3>
                        <p class="prep-card-subtitle" *ngIf="!busy">
                            {{displayedUsers.length}} {{displayedUsers.length === 1 ? 'registro encontrado' : 'registros encontrados'}}
                            <span *ngIf="searchTerm.trim()"> (filtrado de {{users.length}})</span>
                        </p>
                    </div>
                </div>

                <!-- LOADING SPINNER -->
                <div class="prep-loading-state" *ngIf="busy">
                    <i class="pi pi-spin pi-spinner prep-spinner-icon"></i>
                    <span>Cargando usuarios...</span>
                </div>

                <!-- TABLA -->
                <div class="prep-table-wrapper" *ngIf="!busy && displayedUsers.length">
                    <table class="prep-table">
                        <caption class="sr-only">Usuarios administrables</caption>
                        <thead>
                            <tr>
                                <th style="width: 140px;">DNI</th>
                                <th>Usuario</th>
                                <th style="width: 170px;">Rol</th>
                                <th style="width: 160px;">Estado</th>
                                <th style="width: 205px; text-align: right;">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr *ngFor="let user of displayedUsers">
                                <td>
                                    <span class="prep-dni-chip">{{user.dni}}</span>
                                </td>
                                <td>
                                    <div class="prep-user-info-cell">
                                        <div class="prep-user-primary-name">{{user.nombres}} {{user.apellidos}}</div>
                                        <div class="prep-user-secondary-info" *ngIf="user.cargo || user.correoInstitucional || user.telefono">
                                            <span *ngIf="user.cargo" class="prep-user-sub-item">
                                                <i class="pi pi-briefcase"></i>
                                                <span>{{user.cargo}}</span>
                                            </span>
                                            <span *ngIf="user.correoInstitucional" class="prep-user-sub-item">
                                                <i class="pi pi-envelope"></i>
                                                <span>{{user.correoInstitucional}}</span>
                                            </span>
                                            <span *ngIf="user.telefono" class="prep-user-sub-item">
                                                <i class="pi pi-phone"></i>
                                                <span>{{user.telefono}}</span>
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td>
                                    <span class="prep-role-badge" [ngClass]="getRoleBadgeClass(user.rol)">
                                        <i [class]="getRoleIcon(user.rol)"></i>
                                        <span>{{getRoleLabel(user.rol, true)}}</span>
                                    </span>
                                </td>
                                <td>
                                    <span class="prep-badge" [ngClass]="user.habilitado ? 'prep-badge-success' : 'prep-badge-danger'">
                                        <i class="pi" [ngClass]="user.habilitado ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                        <span>{{user.habilitado ? 'Habilitado' : 'Deshabilitado'}}</span>
                                    </span>
                                </td>
                                <td style="text-align: right;">
                                    <a [routerLink]="[user.id]" class="prep-btn prep-btn-sm prep-btn-outline prep-action-btn">
                                        <i class="pi pi-pencil"></i>
                                        <span>Ver / editar</span>
                                    </a>
                                    <button *ngIf="session.profile.value?.rol === 'SUPERADMIN' && user.habilitado" type="button"
                                        class="prep-btn prep-btn-sm prep-btn-outline-danger prep-user-delete-action"
                                        [disabled]="busy || deletingUser" (click)="openDeleteUser(user, $event)">
                                        <i class="pi pi-trash" aria-hidden="true"></i>
                                        <span>Eliminar usuario</span>
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- 5. ESTADO VACÍO -->
                <div class="prep-empty-state" *ngIf="!busy && !displayedUsers.length">
                    <i class="pi pi-users prep-empty-icon"></i>
                    <h4 class="prep-empty-title">No se encontraron usuarios con los filtros seleccionados.</h4>
                    <p class="prep-empty-sub">Intente ajustar los parámetros de búsqueda o limpie los filtros activos.</p>
                    <button type="button" class="prep-btn prep-btn-outline prep-empty-action" (click)="clearFilters()">
                        <i class="pi pi-filter-slash"></i>
                        <span>Limpiar filtros</span>
                    </button>
                </div>

                <!-- 6. PAGINACIÓN -->
                <div class="prep-pagination-bar" *ngIf="cursor && !busy">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="load(cursor)" [disabled]="busy">
                        <span>Siguiente página</span>
                        <i class="pi pi-arrow-right"></i>
                    </button>
                </div>
            </div>
            <div class="prep-modal-backdrop" *ngIf="pendingDeleteUser" (click)="closeDeleteUser()">
                <section class="prep-modal-dialog prep-delete-user-dialog" role="dialog" aria-modal="true"
                    aria-labelledby="prep-delete-user-title" aria-describedby="prep-delete-user-description"
                    (click)="$event.stopPropagation()" (keydown.escape)="closeDeleteUser()">
                    <div class="modal-header">
                        <h3 id="prep-delete-user-title"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> Eliminar usuario</h3>
                        <button type="button" class="modal-close-btn" aria-label="Cerrar modal" [disabled]="deletingUser" (click)="closeDeleteUser()">
                            <i class="pi pi-times" aria-hidden="true"></i>
                        </button>
                    </div>
                    <div id="prep-delete-user-description" class="prep-delete-user-description">
                        <p>¿Eliminar a <strong>{{pendingDeleteUser.nombres}} {{pendingDeleteUser.apellidos}}</strong> (DNI {{pendingDeleteUser.dni}})?</p>
                        <p>Su cuenta se deshabilitará, se cerrarán sus sesiones y dejará de aparecer en la lista habitual. Podrá consultarla en «Deshabilitados».</p>
                    </div>
                    <label for="prep-delete-user-reason">Motivo obligatorio</label>
                    <textarea #deleteUserReason id="prep-delete-user-reason" [(ngModel)]="deleteReason" maxlength="500" rows="3" [disabled]="deletingUser"></textarea>
                    <p class="prep-banner prep-banner-danger" role="alert" *ngIf="deleteError">{{deleteError}}</p>
                    <div class="prep-delete-user-actions">
                        <button type="button" class="prep-btn prep-btn-outline" [disabled]="deletingUser" (click)="closeDeleteUser()">Cancelar</button>
                        <button type="button" class="prep-btn prep-btn-danger"
                            [disabled]="deletingUser || !deleteReason.trim()" (click)="confirmDeleteUser()">
                            <i class="pi" [ngClass]="deletingUser ? 'pi-spin pi-spinner' : 'pi-trash'" aria-hidden="true"></i>
                            {{deletingUser ? 'Eliminando...' : 'Eliminar usuario'}}
                        </button>
                    </div>
                </section>
            </div>
        </div>`
})
export class PreparacionUsersComponent implements OnInit {
    @ViewChild('deleteUserReason') deleteUserReason?: ElementRef<HTMLTextAreaElement>;
    users: PrepUser[] = [];
    cursor: string | null = null;
    rol = '';
    enabled = 'true';
    searchTerm = '';
    error = '';
    busy = false;
    pendingDeleteUser: PrepUser | null = null;
    deleteReason = '';
    deleteError = '';
    deletingUser = false;
    private deleteUserTrigger: HTMLElement | null = null;

    constructor(public readonly session: PreparacionSessionService) {}

    get totalCount(): number { return this.users.length; }
    get habilitadosCount(): number { return this.users.filter(u => u.habilitado).length; }
    get adminCount(): number { return this.users.filter(u => u.rol === 'ADMIN' || u.rol === 'SUPERADMIN').length; }
    get uniCount(): number { return this.users.filter(u => u.rol === 'UNIVERSIDAD').length; }
    get expertCount(): number { return this.users.filter(u => u.rol === 'EXPERTO').length; }

    get displayedUsers(): PrepUser[] {
        if (!this.searchTerm.trim()) {
            return this.users;
        }
        const term = this.searchTerm.trim().toLowerCase();
        return this.users.filter(u =>
            (u.dni && u.dni.toLowerCase().includes(term)) ||
            (u.nombres && u.nombres.toLowerCase().includes(term)) ||
            (u.apellidos && u.apellidos.toLowerCase().includes(term)) ||
            (`${u.nombres} ${u.apellidos}`.toLowerCase().includes(term)) ||
            (u.rol && u.rol.toLowerCase().includes(term))
        );
    }

    ngOnInit(): void {
        void this.load();
    }

    async load(cursor?: string | null): Promise<void> {
        this.busy = true;
        this.error = '';
        const params = new URLSearchParams({ limit: '20' });
        if (cursor) params.set('cursor', cursor);
        if (this.rol) params.set('rol', this.rol);
        if (this.enabled) params.set('habilitado', this.enabled);
        try {
            const result = await this.session.request<{ items: PrepUser[]; nextCursor: string | null }>('GET', '/users?' + params.toString());
            this.users = result.items;
            this.cursor = result.nextCursor;
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    onFilterChange(): void {
        void this.load();
    }

    consultar(): void {
        void this.load();
    }

    clearFilters(): void {
        this.rol = '';
        this.enabled = 'true';
        this.searchTerm = '';
        void this.load();
    }

    openDeleteUser(user: PrepUser, event: Event): void {
        if (this.session.profile.value?.rol !== 'SUPERADMIN' || !user.habilitado || this.deletingUser) return;
        this.pendingDeleteUser = user;
        this.deleteReason = '';
        this.deleteError = '';
        this.deleteUserTrigger = event.currentTarget as HTMLElement;
        setTimeout(() => this.deleteUserReason?.nativeElement.focus());
    }

    closeDeleteUser(): void {
        if (this.deletingUser) return;
        this.pendingDeleteUser = null;
        this.deleteReason = '';
        this.deleteError = '';
        const trigger = this.deleteUserTrigger;
        this.deleteUserTrigger = null;
        setTimeout(() => trigger?.focus());
    }

    async confirmDeleteUser(): Promise<void> {
        const user = this.pendingDeleteUser;
        const motivo = this.deleteReason.trim();
        if (!user || !motivo || this.deletingUser || this.session.profile.value?.rol !== 'SUPERADMIN') return;
        this.deletingUser = true;
        this.deleteError = '';
        try {
            await this.session.request<PrepUser>('PUT', '/users/' + encodeURIComponent(user.id) + '/enabled',
                { enabled: false, motivo }, user.revision);
            this.pendingDeleteUser = null;
            this.deleteUserTrigger = null;
            this.deleteReason = '';
            await this.load();
        } catch (e) { this.deleteError = preparationError(e); }
        finally { this.deletingUser = false; }
    }

    getRoleBadgeClass(rol: string): string {
        switch (rol) {
            case 'SUPERADMIN': return 'role-superadmin';
            case 'ADMIN': return 'role-admin';
            case 'UNIVERSIDAD': return 'role-universidad';
            case 'EXPERTO': return 'role-experto';
            default: return 'role-default';
        }
    }

    getRoleIcon(rol: string): string {
        switch (rol) {
            case 'SUPERADMIN': return 'pi pi-shield';
            case 'ADMIN': return 'pi pi-user';
            case 'UNIVERSIDAD': return 'pi pi-building';
            case 'EXPERTO': return 'pi pi-star';
            default: return 'pi pi-user';
        }
    }

    getRoleLabel(rol: string, short = false): string { return getRoleHumanLabel(rol, short); }
}

@Component({
    selector: 'prep-user',
    template: `
        <!-- ========================================== -->
        <!-- PANTALLA: MI PERFIL (own === true)        -->
        <!-- ========================================== -->
        <div class="prep-profile-page" *ngIf="own">
            <div class="prep-page-header">
                <h2 class="prep-page-title">
                    <i class="pi pi-user"></i>
                    <span>Mi perfil</span>
                </h2>
                <p class="prep-page-subtitle">Consulta tus datos de identificación y actualiza la información permitida.</p>
            </div>

            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <span>{{error}}</span>
            </div>
            <div class="prep-banner prep-banner-success" role="status" *ngIf="notice">
                <i class="pi pi-check-circle prep-banner-icon"></i>
                <span>{{notice}}</span>
            </div>

            <div class="prep-profile-grid" *ngIf="ready">
                <!-- COLUMNA IZQUIERDA: Tarjeta de Resumen del Usuario -->
                <div class="prep-profile-summary-col">
                    <div class="prep-card prep-summary-card">
                        <div class="prep-avatar-wrapper">
                            <div class="prep-avatar-circle">
                                <i class="pi pi-user prep-avatar-icon"></i>
                            </div>
                        </div>
                        <h3 class="prep-summary-name">{{nombres}} {{apellidos}}</h3>
                        <div class="prep-summary-dni">
                            <i class="pi pi-id-card"></i>
                            <span>DNI: {{dni}}</span>
                        </div>

                        <div class="prep-summary-badges">
                            <span class="prep-badge prep-badge-purple" [class.prep-badge-universidad]="rol === 'UNIVERSIDAD'" *ngIf="rol">
                                <i class="pi pi-shield"></i> {{getRoleLabel(rol, true)}}
                            </span>
                            <span class="prep-badge" [ngClass]="user?.habilitado ? 'prep-badge-success' : 'prep-badge-danger'">
                                <i class="pi" [ngClass]="user?.habilitado ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                {{user?.habilitado ? 'Habilitado' : 'Deshabilitado'}}
                            </span>
                        </div>

                        <div class="prep-summary-extra" *ngIf="cargo">
                            <span class="prep-summary-cargo-label">Cargo asignado</span>
                            <span class="prep-summary-cargo-val">{{cargo}}</span>
                        </div>
                        <div class="prep-summary-extra" *ngIf="user?.universidadId">
                            <span class="prep-summary-cargo-label">Universidad asignada (ID)</span>
                            <span class="prep-summary-cargo-val">{{user?.universidadId}}</span>
                        </div>
                    </div>
                </div>

                <!-- COLUMNA DERECHA: Tarjeta Información de Perfil -->
                <div class="prep-profile-form-col">
                    <div class="prep-card prep-form-card">
                        <form #form="ngForm" (ngSubmit)="save()" class="prep-profile-edit-form">
                            <!-- A. DATOS DE IDENTIDAD (Readonly) -->
                            <div class="prep-form-section">
                                <div class="prep-section-header">
                                    <i class="pi pi-lock prep-section-icon"></i>
                                    <div>
                                        <h4 class="prep-section-title">Datos de Identidad</h4>
                                        <span class="prep-section-sub">Información oficial no editable desde este formulario</span>
                                    </div>
                                </div>

                                <div class="prep-readonly-grid">
                                    <div class="prep-readonly-field">
                                        <span class="prep-field-label">Documento de Identidad (DNI)</span>
                                        <div class="prep-readonly-val">
                                            <span class="prep-readonly-icon"><i class="pi pi-id-card"></i></span>
                                            <span class="prep-readonly-text">{{dni}}</span>
                                        </div>
                                    </div>
                                    <div class="prep-readonly-field">
                                        <span class="prep-field-label">Nombres</span>
                                        <div class="prep-readonly-val">
                                            <span class="prep-readonly-icon"><i class="pi pi-user"></i></span>
                                            <span class="prep-readonly-text">{{nombres}}</span>
                                        </div>
                                    </div>
                                    <div class="prep-readonly-field">
                                        <span class="prep-field-label">Apellidos</span>
                                        <div class="prep-readonly-val">
                                            <span class="prep-readonly-icon"><i class="pi pi-user"></i></span>
                                            <span class="prep-readonly-text">{{apellidos}}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="prep-divider"></div>

                            <!-- B. INFORMACIÓN EDITABLE -->
                            <div class="prep-form-section">
                                <div class="prep-section-header">
                                    <i class="pi pi-user-edit prep-section-icon"></i>
                                    <div>
                                        <h4 class="prep-section-title">Información de Contacto</h4>
                                        <span class="prep-section-sub">Campos autorizados para actualización</span>
                                    </div>
                                </div>

                                <div class="prep-editable-grid">
                                    <div class="prep-input-group prep-col-full">
                                        <label for="prep-user-cargo">Cargo</label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-briefcase"></i>
                                            <input
                                                id="prep-user-cargo"
                                                name="cargo"
                                                [(ngModel)]="cargo"
                                                maxlength="200"
                                                placeholder="Ej. Médico Especialista / Docente"
                                                class="prep-input-styled"
                                            />
                                        </div>
                                    </div>

                                    <div class="prep-input-group">
                                        <label for="prep-user-tel">Teléfono</label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-phone"></i>
                                            <input
                                                id="prep-user-tel"
                                                name="telefono"
                                                [(ngModel)]="telefono"
                                                maxlength="200"
                                                type="tel"
                                                placeholder="Ej. 999 999 999"
                                                class="prep-input-styled"
                                            />
                                        </div>
                                    </div>

                                    <div class="prep-input-group">
                                        <label for="prep-user-email">Correo institucional</label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-envelope"></i>
                                            <input
                                                id="prep-user-email"
                                                name="correo"
                                                [(ngModel)]="correo"
                                                maxlength="200"
                                                type="email"
                                                placeholder="usuario@institucion.gob.pe"
                                                class="prep-input-styled"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- ZONA DE ACCIONES -->
                            <div class="prep-form-actions">
                                <button type="submit" class="prep-btn prep-btn-primary" [disabled]="busy || form.invalid">
                                    <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-check'"></i>
                                    <span>{{busy ? 'Guardando...' : 'Guardar cambios'}}</span>
                                </button>
                            </div>
                        </form>
                    </div>

                    <!-- Miembros de mi universidad si el usuario es de rol UNIVERSIDAD -->
                    <div class="prep-card prep-members-card" *ngIf="user?.rol === 'UNIVERSIDAD' && user?.universidadId">
                        <div class="prep-card-header-flex">
                            <div>
                                <h4 class="prep-card-title"><i class="pi pi-users"></i> Miembros de mi universidad</h4>
                                <p class="prep-card-subtitle">Consulta otros representantes autorizados por tu institución.</p>
                            </div>
                            <button type="button" class="prep-btn prep-btn-outline prep-btn-sm" [disabled]="busy || busyOwnMembers" (click)="loadOwnMembers()">
                                <i class="pi" [ngClass]="busyOwnMembers ? 'pi-spin pi-spinner' : 'pi-sync'"></i>
                                <span>Consultar miembros</span>
                            </button>
                        </div>
                        <p class="prep-empty-notice" *ngIf="membersLoaded && !ownMembers.length">No hay otros miembros registrados en la institución.</p>
                        <div class="prep-table-wrapper" *ngIf="ownMembers.length">
                            <table class="prep-table">
                                <thead>
                                    <tr>
                                        <th>DNI</th>
                                        <th>Nombre</th>
                                        <th>Rol</th>
                                        <th>Estado</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr *ngFor="let m of ownMembers">
                                        <td><strong>{{m.dni}}</strong></td>
                                        <td>{{m.nombres}} {{m.apellidos}}</td>
                                        <td><span class="prep-badge prep-badge-purple" [class.prep-badge-universidad]="m.rol === 'UNIVERSIDAD'">{{m.rol}}</span></td>
                                        <td>
                                            <span class="prep-badge" [ngClass]="m.habilitado ? 'prep-badge-success' : 'prep-badge-danger'">
                                                {{m.habilitado ? 'Habilitado' : 'Deshabilitado'}}
                                            </span>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- ========================================== -->
        <!-- PANTALLA: ADMINISTRACIÓN USUARIO (!own)   -->
        <!-- ========================================== -->
        <div class="prep-user-admin-page" *ngIf="!own">
            <!-- 1. CABECERA CON NAVEGACIÓN DE RETORNO -->
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <button type="button" class="prep-back-link" (click)="goBack()">
                        <i class="pi pi-arrow-left"></i>
                        <span>Volver a usuarios</span>
                    </button>
                    <h2 class="prep-page-title">
                        <i class="pi" [ngClass]="creating ? 'pi-user-plus' : 'pi-user-edit'"></i>
                        <span>{{creating ? 'Crear usuario' : 'Consultar / editar usuario'}}</span>
                    </h2>
                    <p class="prep-page-subtitle">
                        {{creating
                            ? 'Registre un nuevo usuario asignando su rol y credenciales temporales de acceso.'
                            : 'Consulte los datos de la cuenta, actualice la información permitida y gestione su estado administrativo.'}}
                    </p>
                </div>
                <div class="prep-header-actions" *ngIf="!creating && !promoted">
                    <button type="button" class="prep-btn prep-btn-outline prep-btn-sm" [disabled]="busy || !!temporary" (click)="load()">
                        <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-sync'"></i>
                        <span>Refrescar datos</span>
                    </button>
                </div>
            </div>

            <!-- BANNERS DE ESTADO -->
            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <span>{{error}}</span>
            </div>
            <div class="prep-banner prep-banner-success" role="status" *ngIf="notice">
                <i class="pi pi-check-circle prep-banner-icon"></i>
                <span>{{notice}}</span>
            </div>

            <!-- AVISO DE CONTRASEÑA TEMPORAL GENERADA -->
            <div class="prep-card prep-temporary-card" *ngIf="temporary" role="region" aria-label="Contraseña temporal">
                <div class="prep-card-header-flex">
                    <div class="prep-temporary-title-wrap">
                        <i class="pi pi-key prep-temporary-icon"></i>
                        <div>
                            <h4 class="prep-card-title">Contraseña temporal: entrega única</h4>
                            <span class="prep-card-subtitle">Cópiela ahora y entréguela por un medio seguro. Al cerrar o salir no podrá consultarla de nuevo.</span>
                        </div>
                    </div>
                    <button type="button" class="prep-btn prep-btn-outline prep-btn-sm" (click)="dismissTemporary()">
                        <i class="pi pi-check"></i>
                        <span>Ya la copié, cerrar</span>
                    </button>
                </div>
                <div class="prep-temporary-display">
                    <output class="prep-temporary-code">{{temporary}}</output>
                    <p class="prep-temporary-warning">
                        <i class="pi pi-exclamation-triangle"></i>
                        <span>El usuario deberá cambiar esta contraseña obligatoriamente en su primer inicio de sesión.</span>
                    </p>
                </div>
            </div>

            <!-- MODO A: CONSULTAR / EDITAR USUARIO EXISTENTE (!creating) -->
            <div class="prep-user-admin-grid" *ngIf="ready && !creating && !promoted && user">
                <!-- Columna Izquierda: Tarjeta Resumen -->
                <div class="prep-user-admin-sidebar">
                    <div class="prep-card prep-summary-card">
                        <div class="prep-avatar-wrapper">
                            <div class="prep-avatar-circle" [ngClass]="user.habilitado ? 'avatar-active' : 'avatar-disabled'">
                                <i class="pi" [ngClass]="getRoleIcon(user.rol)"></i>
                            </div>
                        </div>
                        <h3 class="prep-summary-name">{{nombres}} {{apellidos}}</h3>
                        <div class="prep-summary-dni">
                            <i class="pi pi-id-card"></i>
                            <span>DNI: {{dni}}</span>
                        </div>
                        <div class="prep-summary-badges">
                            <span class="prep-badge" [ngClass]="getRoleBadgeClass(user.rol)">
                                <i class="pi" [ngClass]="getRoleIcon(user.rol)"></i> {{getRoleLabel(user.rol)}}
                            </span>
                            <span class="prep-badge" [ngClass]="user.habilitado ? 'prep-badge-success' : 'prep-badge-danger'">
                                <i class="pi" [ngClass]="user.habilitado ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                {{user.habilitado ? 'Habilitado' : 'Deshabilitado'}}
                            </span>
                        </div>
                        <div class="prep-summary-extra" *ngIf="user.universidadId">
                            <span class="prep-summary-cargo-label">Universidad asignada</span>
                            <span class="prep-summary-cargo-val">
                                <i class="pi pi-building prep-uni-icon"></i>
                                {{universityName}}
                            </span>
                        </div>
                        <div class="prep-summary-extra" *ngIf="cargo">
                            <span class="prep-summary-cargo-label">Cargo asignado</span>
                            <span class="prep-summary-cargo-val">{{cargo}}</span>
                        </div>
                    </div>
                </div>

                <!-- Columna Derecha: Tarjetas de Formulario y Acciones -->
                <div class="prep-user-admin-content">
                    <!-- Tarjeta 1: Formulario de Información -->
                    <div class="prep-card prep-form-card">
                        <form #form="ngForm" (ngSubmit)="save()" class="prep-profile-edit-form">
                            <!-- Datos de Identidad -->
                            <div class="prep-form-section">
                                <div class="prep-section-header">
                                    <i class="pi pi-lock prep-section-icon"></i>
                                    <div>
                                        <h4 class="prep-section-title">Datos de Identidad</h4>
                                        <span class="prep-section-sub">Información oficial del registro del usuario</span>
                                    </div>
                                </div>

                                <div class="prep-readonly-grid">
                                    <div class="prep-readonly-field">
                                        <span class="prep-field-label">Documento de Identidad (DNI)</span>
                                        <div class="prep-readonly-val">
                                            <span class="prep-readonly-icon"><i class="pi pi-id-card"></i></span>
                                            <span class="prep-readonly-text">{{dni}}</span>
                                        </div>
                                        <input type="hidden" name="dni" [(ngModel)]="dni">
                                    </div>
                                    <div class="prep-readonly-field">
                                        <span class="prep-field-label">Rol del usuario</span>
                                        <div class="prep-readonly-val">
                                            <span class="prep-readonly-icon"><i class="pi" [ngClass]="getRoleIcon(user.rol)"></i></span>
                                            <span class="prep-readonly-text">{{getRoleLabel(user.rol)}}</span>
                                        </div>
                                    </div>
                                    <div class="prep-readonly-field" *ngIf="user.universidadId">
                                        <span class="prep-field-label">Universidad</span>
                                        <div class="prep-readonly-val" [title]="universityName">
                                            <span class="prep-readonly-icon"><i class="pi pi-building"></i></span>
                                            <span class="prep-readonly-text">{{universityName}}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="prep-divider"></div>

                            <!-- Nombres y Apellidos -->
                            <div class="prep-form-section">
                                <div class="prep-section-header">
                                    <i class="pi pi-user-edit prep-section-icon"></i>
                                    <div>
                                        <h4 class="prep-section-title">Nombres y Apellidos</h4>
                                        <span class="prep-section-sub">Datos personales del usuario</span>
                                    </div>
                                </div>

                                <div class="prep-editable-grid">
                                    <div class="prep-input-group">
                                        <label for="prep-admin-nombres">Nombres <span class="prep-required-mark">*</span></label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-user"></i>
                                            <input
                                                id="prep-admin-nombres"
                                                name="nombres"
                                                [(ngModel)]="nombres"
                                                required
                                                maxlength="200"
                                                class="prep-input-styled"
                                                placeholder="Nombres completos"
                                            />
                                        </div>
                                    </div>
                                    <div class="prep-input-group">
                                        <label for="prep-admin-apellidos">Apellidos <span class="prep-required-mark">*</span></label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-user"></i>
                                            <input
                                                id="prep-admin-apellidos"
                                                name="apellidos"
                                                [(ngModel)]="apellidos"
                                                required
                                                maxlength="200"
                                                class="prep-input-styled"
                                                placeholder="Apellidos completos"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="prep-divider"></div>

                            <!-- Información de Contacto -->
                            <div class="prep-form-section">
                                <div class="prep-section-header">
                                    <i class="pi pi-briefcase prep-section-icon"></i>
                                    <div>
                                        <h4 class="prep-section-title">Información de Contacto</h4>
                                        <span class="prep-section-sub">Campos complementarios de localización</span>
                                    </div>
                                </div>

                                <div class="prep-editable-grid">
                                    <div class="prep-input-group prep-col-full">
                                        <label for="prep-admin-cargo">Cargo</label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-briefcase"></i>
                                            <input
                                                id="prep-admin-cargo"
                                                name="cargo"
                                                [(ngModel)]="cargo"
                                                maxlength="200"
                                                placeholder="Ej. Responsable / Decano / Miembro Comité"
                                                class="prep-input-styled"
                                            />
                                        </div>
                                    </div>

                                    <div class="prep-input-group">
                                        <label for="prep-admin-tel">Teléfono (opcional)</label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-phone"></i>
                                            <input
                                                id="prep-admin-tel"
                                                name="telefono"
                                                [(ngModel)]="telefono"
                                                maxlength="200"
                                                type="tel"
                                                placeholder="Ej. 999 999 999"
                                                class="prep-input-styled"
                                            />
                                        </div>
                                    </div>

                                    <div class="prep-input-group">
                                        <label for="prep-admin-email">Correo institucional (opcional)</label>
                                        <div class="prep-input-wrapper">
                                            <i class="pi pi-envelope"></i>
                                            <input
                                                id="prep-admin-email"
                                                name="correo"
                                                [(ngModel)]="correo"
                                                maxlength="200"
                                                type="email"
                                                placeholder="usuario@institucion.edu.pe"
                                                class="prep-input-styled"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Botón Guardar -->
                            <div class="prep-form-actions">
                                <button type="submit" class="prep-btn prep-btn-primary" [disabled]="busy || form.invalid || !!temporary">
                                    <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-check'"></i>
                                    <span>{{busy ? 'Guardando...' : 'Guardar campos permitidos'}}</span>
                                </button>
                            </div>
                        </form>
                    </div>

                    <!-- Tarjeta 2: Acciones Administrativas -->
                    <div class="prep-card prep-admin-actions-card">
                        <div class="prep-card-header">
                            <div class="prep-section-header" style="margin-bottom: 0.5rem;">
                                <i class="pi pi-shield prep-section-icon" style="color: #b45309; background: #fef3c7;"></i>
                                <div>
                                    <h4 class="prep-section-title">Acciones Administrativas</h4>
                                    <span class="prep-section-sub">Operaciones de control de cuenta que requieren justificación</span>
                                </div>
                            </div>
                        </div>

                        <div class="prep-admin-actions-body">
                            <div class="prep-input-group">
                                <label for="prep-admin-motivo">
                                    <span>Motivo obligatorio de la acción</span>
                                    <span class="prep-required-mark">*</span>
                                </label>
                                <textarea
                                    id="prep-admin-motivo"
                                    name="motivo"
                                    [(ngModel)]="motivo"
                                    maxlength="500"
                                    rows="2"
                                    placeholder="Indique la justificación para habilitar/deshabilitar o restablecer contraseña..."
                                    class="prep-input-styled prep-textarea-styled"
                                ></textarea>
                            </div>

                            <div class="prep-admin-buttons-row">
                                <button
                                    type="button"
                                    class="prep-btn"
                                    [ngClass]="user.habilitado ? 'prep-btn-danger' : 'prep-btn-success'"
                                    [disabled]="busy || !motivo.trim() || !!temporary"
                                    (click)="enabled()"
                                >
                                    <i class="pi" [ngClass]="user.habilitado ? 'pi-user-minus' : 'pi-user-plus'"></i>
                                    <span>{{user.habilitado ? 'Deshabilitar' : 'Habilitar'}}</span>
                                </button>

                                <button
                                    type="button"
                                    class="prep-btn prep-btn-warning"
                                    [disabled]="busy || !motivo.trim() || !!temporary"
                                    (click)="reset()"
                                >
                                    <i class="pi pi-key"></i>
                                    <span>Restablecer contraseña</span>
                                </button>

                                <button
                                    *ngIf="session.profile.value?.rol === 'SUPERADMIN' && user.rol === 'ADMIN' && user.habilitado"
                                    type="button"
                                    class="prep-btn prep-btn-outline-danger"
                                    [disabled]="busy || !!temporary"
                                    (click)="openPromoteModal()"
                                >
                                    <i class="pi pi-shield"></i>
                                    <span>Asignar superadmin</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- MODO B: CREAR NUEVO USUARIO (creating === true) -->
            <div class="prep-card prep-form-card prep-create-user-card" *ngIf="ready && creating && !promoted">
                <form #form="ngForm" (ngSubmit)="save()" class="prep-profile-edit-form">
                    <div class="prep-form-section">
                        <div class="prep-section-header">
                            <i class="pi pi-id-card prep-section-icon"></i>
                            <div>
                                <h4 class="prep-section-title">Datos de Identidad y Rol</h4>
                                <span class="prep-section-sub">Información básica obligatoria para la creación de la cuenta</span>
                            </div>
                        </div>

                        <div class="prep-editable-grid">
                            <div class="prep-input-group">
                                <label for="prep-create-dni">DNI <span class="prep-required-mark">*</span></label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-id-card"></i>
                                    <input
                                        id="prep-create-dni"
                                        name="dni"
                                        [(ngModel)]="dni"
                                        required
                                        pattern="[0-9]{8}"
                                        maxlength="8"
                                        inputmode="numeric"
                                        placeholder="8 dígitos"
                                        class="prep-input-styled"
                                    />
                                </div>
                            </div>

                            <div class="prep-input-group">
                                <label for="prep-create-rol">Rol <span class="prep-required-mark">*</span></label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-shield"></i>
                                    <select id="prep-create-rol" name="rol" [(ngModel)]="rol" (ngModelChange)="onRoleChange()" required class="prep-input-styled prep-select-styled">
                                        <option *ngFor="let role of session.creatableRoles" [value]="role">{{getRoleLabel(role)}}</option>
                                    </select>
                                </div>
                            </div>

                            <div class="prep-input-group prep-col-full" *ngIf="rol === 'UNIVERSIDAD'">
                                <label for="prep-create-uni">Universidad <span class="prep-required-mark">*</span></label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-building"></i>
                                    <select id="prep-create-uni" name="universidadId" [(ngModel)]="universidadId" required class="prep-input-styled prep-select-styled">
                                        <option value="">Seleccione una universidad...</option>
                                        <option *ngFor="let u of availableUniversities" [value]="u.id">{{u.codigo}} — {{u.nombre}}</option>
                                    </select>
                                </div>
                            </div>

                            <div class="prep-input-group">
                                <label for="prep-create-nombres">Nombres <span class="prep-required-mark">*</span></label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-user"></i>
                                    <input
                                        id="prep-create-nombres"
                                        name="nombres"
                                        [(ngModel)]="nombres"
                                        required
                                        maxlength="200"
                                        placeholder="Nombres"
                                        class="prep-input-styled"
                                    />
                                </div>
                            </div>

                            <div class="prep-input-group">
                                <label for="prep-create-apellidos">Apellidos <span class="prep-required-mark">*</span></label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-user"></i>
                                    <input
                                        id="prep-create-apellidos"
                                        name="apellidos"
                                        [(ngModel)]="apellidos"
                                        required
                                        maxlength="200"
                                        placeholder="Apellidos"
                                        class="prep-input-styled"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="prep-divider"></div>

                    <div class="prep-form-section">
                        <div class="prep-section-header">
                            <i class="pi pi-briefcase prep-section-icon"></i>
                            <div>
                                <h4 class="prep-section-title">Información de Contacto</h4>
                                <span class="prep-section-sub">Campos complementarios opcionales</span>
                            </div>
                        </div>

                        <div class="prep-editable-grid">
                            <div class="prep-input-group prep-col-full">
                                <label for="prep-create-cargo">Cargo</label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-briefcase"></i>
                                    <input
                                        id="prep-create-cargo"
                                        name="cargo"
                                        [(ngModel)]="cargo"
                                        maxlength="200"
                                        placeholder="Ej. Responsable / Decano / Miembro Comité"
                                        class="prep-input-styled"
                                    />
                                </div>
                            </div>

                            <div class="prep-input-group">
                                <label for="prep-create-tel">Teléfono (opcional)</label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-phone"></i>
                                    <input
                                        id="prep-create-tel"
                                        name="telefono"
                                        [(ngModel)]="telefono"
                                        maxlength="200"
                                        type="tel"
                                        placeholder="Ej. 999 999 999"
                                        class="prep-input-styled"
                                    />
                                </div>
                            </div>

                            <div class="prep-input-group">
                                <label for="prep-create-email">Correo institucional (opcional)</label>
                                <div class="prep-input-wrapper">
                                    <i class="pi pi-envelope"></i>
                                    <input
                                        id="prep-create-email"
                                        name="correo"
                                        [(ngModel)]="correo"
                                        maxlength="200"
                                        type="email"
                                        placeholder="usuario@institucion.edu.pe"
                                        class="prep-input-styled"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="prep-form-actions">
                        <button
                            type="submit"
                            class="prep-btn prep-btn-primary"
                            [disabled]="busy || form.invalid || !!temporary || (rol === 'UNIVERSIDAD' && !universidadId)"
                        >
                            <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-check'"></i>
                            <span>{{busy ? 'Creando...' : 'Crear usuario'}}</span>
                        </button>
                    </div>
                </form>
            </div>

            <!-- ENLACE CUANDO EL USUARIO FUE PROMOVIDO A SUPERADMIN -->
            <div class="prep-promoted-wrap" *ngIf="promoted">
                <button type="button" class="prep-btn prep-btn-primary" (click)="goBack()">
                    <i class="pi pi-arrow-left"></i>
                    <span>Volver a la lista de usuarios</span>
                </button>
            </div>

            <!-- MODAL ASIGNAR SUPERADMIN -->
            <div class="prep-modal-backdrop" *ngIf="showPromoteModal" (click)="closePromoteModal()">
                <section class="prep-modal-dialog prep-promote-dialog" role="dialog" aria-modal="true"
                    aria-labelledby="prep-promote-title" aria-describedby="prep-promote-description"
                    (click)="$event.stopPropagation()" (keydown.escape)="closePromoteModal()">
                    <div class="modal-header">
                        <h3 id="prep-promote-title"><i class="pi pi-shield" aria-hidden="true"></i> Asignar superadmin</h3>
                        <button type="button" class="modal-close-btn" aria-label="Cerrar modal" (click)="closePromoteModal()" [disabled]="busy">
                            <i class="pi pi-times" aria-hidden="true"></i>
                        </button>
                    </div>
                    <div id="prep-promote-description" class="prep-promote-description">
                        <p>¿Asignar el rol de superadmin a <strong>{{user?.nombres}} {{user?.apellidos}}</strong> (DNI {{user?.dni}})?</p>
                        <p>La cuenta obtendrá permisos de superadmin y sus sesiones actuales se cerrarán. Deberá iniciar sesión nuevamente.</p>
                    </div>
                    <p class="prep-banner prep-banner-danger" role="alert" *ngIf="error">{{error}}</p>
                    <div class="prep-promote-actions">
                        <button type="button" class="prep-btn prep-btn-outline" [disabled]="busy" (click)="closePromoteModal()">Cancelar</button>
                        <button #promoteConfirmButton type="button" class="prep-btn prep-btn-danger" [disabled]="busy" (click)="promoteToSuperadmin()">
                            <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-shield'" aria-hidden="true"></i>
                            {{busy ? 'Asignando...' : 'Confirmar asignación'}}
                        </button>
                    </div>
                </section>
            </div>
        </div>`
})
export class PreparacionUserComponent implements OnInit, OnDestroy {
    goBack(): void { void this.router.navigate(['/preparacion/users']); }
    get universityName(): string {
        if (!this.user?.universidadId) return '';
        const found = this.availableUniversities.find(u => u.id === this.user?.universidadId);
        return found ? `${found.codigo} — ${found.nombre}` : this.user.universidadId;
    }
    getRoleBadgeClass(rol?: string): string {
        switch (rol) {
            case 'SUPERADMIN': return 'role-superadmin';
            case 'ADMIN': return 'role-admin';
            case 'UNIVERSIDAD': return 'role-universidad';
            case 'EXPERTO': return 'role-experto';
            default: return 'role-default';
        }
    }
    getRoleIcon(rol?: string): string {
        switch (rol) {
            case 'SUPERADMIN': return 'pi pi-shield';
            case 'ADMIN': return 'pi pi-user';
            case 'UNIVERSIDAD': return 'pi pi-building';
            case 'EXPERTO': return 'pi pi-star';
            default: return 'pi pi-user';
        }
    }
    @ViewChild('promoteConfirmButton') promoteConfirmButton?: ElementRef<HTMLButtonElement>;
    own = false; creating = false; ready = false; busy = false; error = ''; notice = ''; temporary = '';
    showPromoteModal = false; promoted = false;
    user?: PrepUser; dni = ''; nombres = ''; apellidos = ''; rol = ''; cargo = ''; telefono = ''; correo = ''; motivo = '';
    universidadId = ''; availableUniversities: PrepUniversity[] = [];
    ownMembers: PrepUniversityUser[] = []; membersLoaded = false; busyOwnMembers = false;
    private readonly navigation: Subscription;
    private identitySubscription?: Subscription;
    private destroyed = false;
    getRoleLabel(rol: string, short = false): string { return getRoleHumanLabel(rol, short); }
    constructor(public readonly session: PreparacionSessionService, private readonly route: ActivatedRoute, private readonly router: Router) {
        this.navigation = router.events.subscribe(event => { if (event instanceof NavigationStart) this.temporary = ''; });
    }
    ngOnInit(): void {
        this.own = this.route.snapshot.data['own'] === true;
        this.creating = this.route.snapshot.data['creating'] === true;
        this.rol = this.session.creatableRoles[0] ?? '';
        if (this.own) {
            this.identitySubscription = this.session.profile.subscribe(profile => {
                if (!profile || profile.id !== this.user?.id) {
                    this.user = undefined; this.ready = false; this.temporary = '';
                    if (profile) void this.load();
                }
            });
        } else if (this.creating) {
            this.ready = true;
            if (this.rol === 'UNIVERSIDAD') void this.loadUniversities();
        } else {
            void this.load();
            void this.loadUniversities();
        }
    }
    onRoleChange(): void {
        if (this.rol === 'UNIVERSIDAD' && !this.availableUniversities.length) {
            void this.loadUniversities();
        }
    }
    async loadUniversities(): Promise<void> {
        if (!this.session.administrative) return;
        try {
            const res = await this.session.request<{ items: PrepUniversity[] }>('GET', '/universities?habilitada=true&limit=100');
            this.availableUniversities = res.items;
        } catch { /* Ignore loading error */ }
    }
    async loadOwnMembers(): Promise<void> {
        if (!this.user?.universidadId) return;
        this.busyOwnMembers = true;
        try {
            const res = await this.session.request<{ items: PrepUniversityUser[] }>('GET', '/universities/' + encodeURIComponent(this.user.universidadId) + '/users');
            this.ownMembers = res.items;
            this.membersLoaded = true;
        } catch (e) { this.error = preparationError(e); }
        finally { this.busyOwnMembers = false; }
    }
    private fill(user: PrepUser): void {
        if (this.destroyed || (this.own && user.id !== this.session.profile.value?.id)) return;
        this.user = user; this.dni = user.dni; this.nombres = user.nombres; this.apellidos = user.apellidos; this.rol = user.rol;
        this.cargo = user.cargo ?? ''; this.telefono = user.telefono ?? ''; this.correo = user.correoInstitucional ?? '';
        this.universidadId = user.universidadId ?? ''; this.ready = true;
        if (user.universidadId && !this.availableUniversities.length) {
            void this.loadUniversities();
        }
    }
    async load(): Promise<void> {
        this.busy = true; this.error = ''; this.temporary = '';
        const id = this.own ? this.session.profile.value?.id : (this.route.snapshot.paramMap.get('id') ?? this.user?.id);
        try { this.fill(await this.session.request<PrepUser>('GET', '/users/' + encodeURIComponent(id ?? ''))); }
        catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    async save(): Promise<void> {
        if (this.busy || this.temporary) return; this.busy = true; this.error = ''; this.notice = '';
        const contact = { cargo: this.cargo.trim() || null, telefono: this.telefono.trim() || null, correoInstitucional: this.correo.trim() || null };
        try {
            if (this.creating) {
                const payload: any = {
                    ...contact, dni: this.dni, nombres: this.nombres, apellidos: this.apellidos, rol: this.rol
                };
                if (this.rol === 'UNIVERSIDAD') {
                    payload.universidadId = this.universidadId;
                }
                const result = await this.session.request<{ usuario: PrepUser; temporal: string }>('POST', '/users', payload);
                this.fill(result.usuario); this.creating = false; if (!this.destroyed) this.temporary = result.temporal;
            } else {
                const result = await this.session.request<PrepUser>('PATCH', this.own ? '/me/profile' : '/users/' + this.user!.id,
                    this.own ? contact : { ...contact, nombres: this.nombres, apellidos: this.apellidos }, this.user!.revision);
                this.fill(result); this.notice = 'Datos guardados.';
            }
        } catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    async enabled(): Promise<void> {
        if (this.busy || !this.user || !this.motivo.trim() || this.temporary) return; this.busy = true; this.error = '';
        try { this.fill(await this.session.request<PrepUser>('PUT', '/users/' + this.user.id + '/enabled', { enabled: !this.user.habilitado, motivo: this.motivo }, this.user.revision)); this.motivo = ''; }
        catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    async reset(): Promise<void> {
        if (this.busy || !this.user || !this.motivo.trim() || this.temporary) return; this.busy = true; this.error = '';
        try {
            const result = await this.session.request<{ usuario: PrepUser; temporal: string }>('POST', '/users/' + this.user.id + '/password-resets', { motivo: this.motivo }, this.user.revision);
            this.fill(result.usuario); if (!this.destroyed) this.temporary = result.temporal; this.motivo = '';
        } catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    openPromoteModal(): void {
        if (this.busy || this.temporary || this.session.profile.value?.rol !== 'SUPERADMIN' || this.user?.rol !== 'ADMIN' || !this.user.habilitado) return;
        this.showPromoteModal = true;
        this.error = '';
        setTimeout(() => this.promoteConfirmButton?.nativeElement.focus());
    }
    closePromoteModal(): void {
        if (this.busy) return;
        this.showPromoteModal = false;
    }
    async promoteToSuperadmin(): Promise<void> {
        if (!this.showPromoteModal || this.busy || this.session.profile.value?.rol !== 'SUPERADMIN' || this.user?.rol !== 'ADMIN') return;
        const target = this.user;
        this.busy = true; this.error = ''; this.notice = '';
        try {
            const result = await this.session.request<PrepUser>('PUT', '/users/' + target.id + '/superadmin', undefined, target.revision);
            this.fill(result);
            this.promoted = true;
            this.showPromoteModal = false;
            this.notice = 'El usuario ahora tiene el rol de superadmin. Sus sesiones anteriores fueron cerradas.';
        } catch (e) { this.error = preparationError(e); }
        finally { this.busy = false; }
    }
    dismissTemporary(): void { this.temporary = ''; if (this.route.snapshot.data['creating'] && this.user) void this.router.navigate(['/preparacion/users', this.user.id]); }
    @HostListener('window:pagehide') clearOnPageExit(): void { this.temporary = ''; }
    ngOnDestroy(): void { this.destroyed = true; this.temporary = ''; this.navigation.unsubscribe(); this.identitySubscription?.unsubscribe(); }
}

@Component({
    selector: 'prep-universities',
    template: `
        <div class="prep-universities-page">
            <!-- 1. CABECERA -->
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <h2 class="prep-page-title">Catálogo de universidades</h2>
                    <p class="prep-page-subtitle">Administre las instituciones habilitadas para participar en los procesos del Examen de Internado Médico.</p>
                </div>
                <div class="prep-header-actions">
                    <a routerLink="new" class="prep-btn prep-btn-primary">
                        <i class="pi pi-building"></i>
                        <span>Nueva universidad</span>
                    </a>
                </div>
            </div>

            <!-- MENSAJE DE ERROR -->
            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <div class="prep-banner-content">
                    <span>{{error}}</span>
                    <button type="button" class="prep-btn prep-btn-sm prep-btn-outline-danger" (click)="load()" [disabled]="busy">
                        <i class="pi pi-refresh"></i>
                        <span>Reintentar</span>
                    </button>
                </div>
            </div>

            <!-- 2. RESUMEN SUPERIOR (KPIs) -->
            <div class="prep-kpi-summary-strip" *ngIf="!error && universities.length && !cursor">
                <div class="prep-kpi-pill kpi-blue">
                    <span class="kpi-pill-label">Total universidades</span>
                    <span class="kpi-pill-val">{{totalCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-green">
                    <span class="kpi-pill-label">Habilitadas</span>
                    <span class="kpi-pill-val">{{habilitadasCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-amber">
                    <span class="kpi-pill-label">Deshabilitadas</span>
                    <span class="kpi-pill-val">{{deshabilitadasCount}}</span>
                </div>
            </div>

            <!-- 3. TARJETA DE FILTROS -->
            <div class="prep-card prep-filters-card">
                <div class="prep-filters-header">
                    <h3 class="prep-filters-title">
                        <i class="pi pi-filter"></i>
                        <span>Filtros</span>
                    </h3>
                </div>

                <form (ngSubmit)="consultar()" class="prep-filters-form">
                    <div class="prep-filters-grid">
                        <div class="prep-filter-group">
                            <label for="filter-codigo">Código</label>
                            <div class="prep-search-wrapper">
                                <i class="pi pi-hashtag prep-search-icon"></i>
                                <input
                                    id="filter-codigo"
                                    type="text"
                                    name="codigo"
                                    [(ngModel)]="codigo"
                                    maxlength="50"
                                    placeholder="Buscar por código..."
                                    class="prep-search-input"
                                />
                            </div>
                        </div>

                        <div class="prep-filter-group">
                            <label for="filter-habilitada">Estado</label>
                            <div class="prep-select-wrapper">
                                <select id="filter-habilitada" name="habilitada" [(ngModel)]="habilitada" class="prep-select-styled">
                                    <option value="">Todos</option>
                                    <option value="true">Habilitada</option>
                                    <option value="false">Deshabilitada</option>
                                </select>
                                <i class="pi pi-chevron-down prep-select-chevron"></i>
                            </div>
                        </div>

                        <div class="prep-filter-group">
                            <label for="filter-nombre">Universidad</label>
                            <div class="prep-search-wrapper">
                                <i class="pi pi-search prep-search-icon"></i>
                                <input
                                    id="filter-nombre"
                                    type="text"
                                    name="searchName"
                                    [(ngModel)]="searchTerm"
                                    placeholder="Buscar por nombre..."
                                    class="prep-search-input"
                                />
                            </div>
                        </div>
                    </div>

                    <div class="prep-filters-actions">
                        <button
                            type="button"
                            class="prep-btn prep-btn-outline"
                            (click)="clearFilters()"
                            [disabled]="busy"
                        >
                            <i class="pi pi-filter-slash"></i>
                            <span>Limpiar</span>
                        </button>
                        <button
                            type="submit"
                            class="prep-btn prep-btn-primary"
                            [disabled]="busy"
                        >
                            <i class="pi pi-search"></i>
                            <span>Consultar</span>
                        </button>
                    </div>
                </form>
            </div>

            <!-- 4. LISTADO DE UNIVERSIDADES -->
            <div class="prep-card prep-universities-list-card">
                <div class="prep-card-header-flex">
                    <div>
                        <h3 class="prep-card-title">
                            <i class="pi pi-building"></i>
                            <span>Universidades registradas</span>
                        </h3>
                        <p class="prep-card-subtitle" *ngIf="!busy">
                            {{displayedUniversities.length}} {{displayedUniversities.length === 1 ? 'registro encontrado' : 'registros encontrados'}}
                            <span *ngIf="searchTerm.trim()"> (filtrado de {{universities.length}})</span>
                        </p>
                    </div>
                </div>

                <!-- LOADING SPINNER -->
                <div class="prep-loading-state" *ngIf="busy">
                    <i class="pi pi-spin pi-spinner prep-spinner-icon"></i>
                    <span>Cargando universidades...</span>
                </div>

                <!-- TABLA -->
                <div class="prep-table-wrapper" *ngIf="!busy && displayedUniversities.length">
                    <table class="prep-table">
                        <caption class="sr-only">Catálogo de universidades registradas</caption>
                        <thead>
                            <tr>
                                <th style="width: 140px;">Código</th>
                                <th>Universidad</th>
                                <th style="width: 170px;">Estado</th>
                                <th style="width: 160px; text-align: right;">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr *ngFor="let uni of displayedUniversities">
                                <td>
                                    <span class="prep-code-chip">{{uni.codigo}}</span>
                                </td>
                                <td>
                                    <div class="prep-uni-primary-name">{{uni.nombre}}</div>
                                </td>
                                <td>
                                    <span class="prep-badge" [ngClass]="uni.habilitada ? 'prep-badge-success' : 'prep-badge-danger'">
                                        <i class="pi" [ngClass]="uni.habilitada ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                        <span>{{uni.habilitada ? 'Habilitada' : 'Deshabilitada'}}</span>
                                    </span>
                                </td>
                                <td style="text-align: right;">
                                    <a [routerLink]="[uni.id]" class="prep-btn prep-btn-sm prep-btn-outline prep-action-btn">
                                        <i class="pi pi-pencil"></i>
                                        <span>Ver / editar</span>
                                    </a>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- 5. ESTADO VACÍO -->
                <div class="prep-empty-state" *ngIf="!busy && !displayedUniversities.length">
                    <i class="pi pi-building prep-empty-icon"></i>
                    <h4 class="prep-empty-title">No se encontraron universidades con los filtros seleccionados.</h4>
                    <p class="prep-empty-sub">Intente ajustar los parámetros de búsqueda o limpie los filtros activos.</p>
                    <button type="button" class="prep-btn prep-btn-outline prep-empty-action" (click)="clearFilters()">
                        <i class="pi pi-filter-slash"></i>
                        <span>Limpiar filtros</span>
                    </button>
                </div>

                <!-- 6. PAGINACIÓN -->
                <div class="prep-pagination-bar" *ngIf="cursor && !busy">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="load(cursor)" [disabled]="busy">
                        <span>Siguiente página</span>
                        <i class="pi pi-arrow-right"></i>
                    </button>
                </div>
            </div>
        </div>`
})
export class PreparacionUniversitiesComponent implements OnInit {
    universities: PrepUniversity[] = [];
    cursor: string | null = null;
    codigo = '';
    habilitada = '';
    searchTerm = '';
    error = '';
    busy = false;

    constructor(public readonly session: PreparacionSessionService) {}

    get totalCount(): number { return this.universities.length; }
    get habilitadasCount(): number { return this.universities.filter(u => u.habilitada).length; }
    get deshabilitadasCount(): number { return this.universities.filter(u => !u.habilitada).length; }

    get displayedUniversities(): PrepUniversity[] {
        if (!this.searchTerm.trim()) {
            return this.universities;
        }
        const term = this.searchTerm.trim().toLowerCase();
        return this.universities.filter(u =>
            (u.nombre && u.nombre.toLowerCase().includes(term)) ||
            (u.codigo && u.codigo.toLowerCase().includes(term))
        );
    }

    ngOnInit(): void {
        void this.load();
    }

    async load(cursor?: string | null): Promise<void> {
        this.busy = true;
        this.error = '';
        const params = new URLSearchParams({ limit: '20' });
        if (cursor) params.set('cursor', cursor);
        if (this.codigo.trim()) params.set('codigo', this.codigo.trim().toUpperCase());
        if (this.habilitada) params.set('habilitada', this.habilitada);
        try {
            const result = await this.session.request<{ items: PrepUniversity[]; nextCursor: string | null }>('GET', '/universities?' + params.toString());
            this.universities = result.items;
            this.cursor = result.nextCursor;
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    onFilterChange(): void {
        void this.load();
    }

    consultar(): void {
        void this.load();
    }

    clearFilters(): void {
        this.codigo = '';
        this.habilitada = '';
        this.searchTerm = '';
        void this.load();
    }
}

@Component({
    selector: 'prep-university', styles: [formStyles],
    template: `<h2>{{creating ? 'Crear universidad' : 'Consultar / editar universidad'}}</h2>
        <p role="alert" *ngIf="error">{{error}}</p><p role="status" *ngIf="notice">{{notice}}</p>
        <form *ngIf="ready" #form="ngForm" (ngSubmit)="save()">
        <label>Código <input name="codigo" [(ngModel)]="codigo" [readOnly]="!creating" required maxlength="50" style="text-transform:uppercase"></label>
        <label>Nombre de la universidad <input name="nombre" [(ngModel)]="nombre" required maxlength="200"></label>
        <p *ngIf="!creating">Estado: {{university?.habilitada ? 'Habilitada' : 'Deshabilitada'}}. Revisión: {{university?.revision}}.</p>
        <button [disabled]="busy || form.invalid">{{creating ? 'Crear' : 'Guardar nombre'}}</button></form>
        <section *ngIf="university && !creating"><h3>Acciones administrativas</h3>
        <label>Motivo obligatorio <textarea [(ngModel)]="motivo" maxlength="500"></textarea></label>
        <button [disabled]="busy || !motivo.trim()" (click)="enabled()">{{university.habilitada ? 'Deshabilitar' : 'Habilitar'}}</button></section>
        <section *ngIf="university && !creating"><h3>Usuarios asociados</h3>
        <p *ngIf="!users.length && !busyUsers">No hay usuarios vinculados a esta universidad.</p>
        <table *ngIf="users.length"><thead><tr><th>DNI</th><th>Nombre</th><th>Rol</th><th>Estado</th></tr></thead>
        <tbody><tr *ngFor="let u of users"><td>{{u.dni}}</td><td>{{u.nombres}} {{u.apellidos}}</td><td>{{u.rol}}</td><td>{{u.habilitado ? 'Habilitado' : 'Deshabilitado'}}</td></tr></tbody></table>
        <button *ngIf="usersCursor" [disabled]="busyUsers" (click)="loadUsers(usersCursor)">Más usuarios</button></section>
        <button *ngIf="!creating" [disabled]="busy" (click)="load()">Volver a consultar</button>`
})
export class PreparacionUniversityComponent implements OnInit {
    creating = false; ready = false; busy = false; busyUsers = false; error = ''; notice = '';
    university?: PrepUniversity; codigo = ''; nombre = ''; motivo = '';
    users: PrepUniversityUser[] = []; usersCursor: string | null = null;
    constructor(public readonly session: PreparacionSessionService, private readonly route: ActivatedRoute, private readonly router: Router) {}
    ngOnInit(): void {
        this.creating = this.route.snapshot.data['creating'] === true;
        if (this.creating) this.ready = true;
        else void this.load();
    }
    private fill(uni: PrepUniversity): void {
        this.university = uni; this.codigo = uni.codigo; this.nombre = uni.nombre; this.ready = true;
    }
    async load(): Promise<void> {
        this.busy = true; this.error = '';
        const id = this.route.snapshot.paramMap.get('id') ?? this.university?.id;
        try {
            this.fill(await this.session.request<PrepUniversity>('GET', '/universities/' + encodeURIComponent(id ?? '')));
            await this.loadUsers();
        } catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    async loadUsers(cursor?: string | null): Promise<void> {
        this.busyUsers = true;
        const id = this.route.snapshot.paramMap.get('id') ?? this.university?.id;
        const params = new URLSearchParams({ limit: '20' });
        if (cursor) params.set('cursor', cursor);
        try {
            const res = await this.session.request<{ items: PrepUniversityUser[]; nextCursor?: string | null }>('GET', '/universities/' + encodeURIComponent(id ?? '') + '/users?' + params.toString());
            this.users = cursor ? [...this.users, ...res.items] : res.items;
            this.usersCursor = res.nextCursor ?? null;
        } catch { /* If users cannot be loaded, university details are still visible */ }
        finally { this.busyUsers = false; }
    }
    async save(): Promise<void> {
        if (this.busy) return; this.busy = true; this.error = ''; this.notice = '';
        try {
            if (this.creating) {
                const created = await this.session.request<PrepUniversity>('POST', '/universities', { codigo: this.codigo.trim().toUpperCase(), nombre: this.nombre.trim() });
                this.fill(created); this.creating = false;
                await this.router.navigate(['/preparacion/universities', created.id]);
            } else {
                const updated = await this.session.request<PrepUniversity>('PATCH', '/universities/' + this.university!.id, { nombre: this.nombre.trim() }, this.university!.revision);
                this.fill(updated); this.notice = 'Nombre de universidad actualizado.';
            }
        } catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    async enabled(): Promise<void> {
        if (this.busy || !this.university || !this.motivo.trim()) return; this.busy = true; this.error = '';
        try {
            const updated = await this.session.request<PrepUniversity>('PUT', '/universities/' + this.university.id + '/enabled', { enabled: !this.university.habilitada, motivo: this.motivo }, this.university.revision);
            this.fill(updated); this.motivo = ''; this.notice = updated.habilitada ? 'Universidad habilitada.' : 'Universidad deshabilitada.';
        } catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
}

@Component({
    selector: 'prep-contents',
    template: `
        <div class="prep-contents-page">
            <!-- 1. CABECERA -->
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <h2 class="prep-page-title">Contenidos y documentos</h2>
                    <p class="prep-page-subtitle">Administre las declaraciones, instrucciones y versiones utilizadas en los procesos del Examen de Internado Médico.</p>
                </div>
                <div class="prep-header-actions">
                    <a routerLink="new" class="prep-btn prep-btn-primary">
                        <i class="pi pi-file-plus"></i>
                        <span>Nuevo contenido</span>
                    </a>
                </div>
            </div>

            <!-- MENSAJE DE ERROR -->
            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <div class="prep-banner-content">
                    <span>{{error}}</span>
                    <button type="button" class="prep-btn prep-btn-sm prep-btn-outline-danger" (click)="load()" [disabled]="busy">
                        <i class="pi pi-refresh"></i>
                        <span>Reintentar</span>
                    </button>
                </div>
            </div>

            <!-- 2. RESUMEN SUPERIOR (KPIS) -->
            <div class="prep-kpi-summary-strip" *ngIf="!error && contents.length && !cursor">
                <div class="prep-kpi-pill kpi-blue">
                    <span class="kpi-pill-label">Total contenidos</span>
                    <span class="kpi-pill-val">{{totalCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-green">
                    <span class="kpi-pill-label">Habilitados</span>
                    <span class="kpi-pill-val">{{habilitadosCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-purple">
                    <span class="kpi-pill-label">Declaraciones</span>
                    <span class="kpi-pill-val">{{declaracionesCount}}</span>
                </div>
                <div class="prep-kpi-pill kpi-indigo">
                    <span class="kpi-pill-label">Instrucciones</span>
                    <span class="kpi-pill-val">{{instruccionesCount}}</span>
                </div>
            </div>

            <!-- 3. TARJETA DE FILTROS -->
            <div class="prep-card prep-filters-card">
                <div class="prep-filters-header">
                    <h3 class="prep-filters-title">
                        <i class="pi pi-filter"></i>
                        <span>Filtros</span>
                    </h3>
                </div>

                <form (ngSubmit)="consultar()" class="prep-filters-form">
                    <div class="prep-filters-grid">
                        <div class="prep-filter-group">
                            <label for="filter-tipo">Tipo</label>
                            <div class="prep-select-wrapper">
                                <select id="filter-tipo" name="tipo" [(ngModel)]="tipo" class="prep-select-styled">
                                    <option value="">Todos los tipos</option>
                                    <option value="DECLARACION">Declaración Jurada</option>
                                    <option value="INSTRUCCIONES">Instrucciones</option>
                                    <option value="INFORMATIVO">Informativo</option>
                                </select>
                                <i class="pi pi-chevron-down prep-select-chevron"></i>
                            </div>
                        </div>

                        <div class="prep-filter-group">
                            <label for="filter-habilitado">Estado</label>
                            <div class="prep-select-wrapper">
                                <select id="filter-habilitado" name="habilitado" [(ngModel)]="habilitado" class="prep-select-styled">
                                    <option value="">Todos</option>
                                    <option value="true">Habilitado</option>
                                    <option value="false">Deshabilitado</option>
                                </select>
                                <i class="pi pi-chevron-down prep-select-chevron"></i>
                            </div>
                        </div>

                        <div class="prep-filter-group">
                            <label for="filter-codigo">Código</label>
                            <div class="prep-search-wrapper">
                                <i class="pi pi-hashtag prep-search-icon"></i>
                                <input
                                    id="filter-codigo"
                                    type="text"
                                    name="codigo"
                                    [(ngModel)]="codigo"
                                    maxlength="64"
                                    placeholder="Buscar por código..."
                                    class="prep-search-input"
                                />
                            </div>
                        </div>

                        <div class="prep-filter-group">
                            <label for="filter-nombre">Nombre</label>
                            <div class="prep-search-wrapper">
                                <i class="pi pi-search prep-search-icon"></i>
                                <input
                                    id="filter-nombre"
                                    type="text"
                                    name="searchName"
                                    [(ngModel)]="searchTerm"
                                    placeholder="Buscar por nombre..."
                                    class="prep-search-input"
                                />
                            </div>
                        </div>
                    </div>

                    <div class="prep-filters-actions">
                        <button
                            type="button"
                            class="prep-btn prep-btn-outline"
                            (click)="clearFilters()"
                            [disabled]="busy"
                        >
                            <i class="pi pi-filter-slash"></i>
                            <span>Limpiar</span>
                        </button>
                        <button
                            type="submit"
                            class="prep-btn prep-btn-primary"
                            [disabled]="busy"
                        >
                            <i class="pi pi-search"></i>
                            <span>Consultar</span>
                        </button>
                    </div>
                </form>
            </div>

            <!-- 4. LISTADO DE CONTENIDOS -->
            <div class="prep-card prep-contents-list-card">
                <div class="prep-card-header-flex">
                    <div>
                        <h3 class="prep-card-title">
                            <i class="pi pi-file"></i>
                            <span>Contenidos registrados</span>
                        </h3>
                        <p class="prep-card-subtitle" *ngIf="!busy">
                            {{displayedContents.length}} {{displayedContents.length === 1 ? 'registro encontrado' : 'registros encontrados'}}
                            <span *ngIf="searchTerm.trim()"> (filtrado de {{contents.length}})</span>
                        </p>
                    </div>
                </div>

                <!-- LOADING SPINNER -->
                <div class="prep-loading-state" *ngIf="busy">
                    <i class="pi pi-spin pi-spinner prep-spinner-icon"></i>
                    <span>Cargando contenidos...</span>
                </div>

                <!-- TABLA -->
                <div class="prep-table-wrapper" *ngIf="!busy && displayedContents.length">
                    <table class="prep-table">
                        <caption class="sr-only">Contenidos y documentos oficiales registrados</caption>
                        <thead>
                            <tr>
                                <th style="width: 160px;">Código</th>
                                <th style="width: 180px;">Tipo</th>
                                <th>Nombre</th>
                                <th style="width: 160px;">Versión vigente</th>
                                <th style="width: 150px;">Estado</th>
                                <th style="width: 160px; text-align: right;">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr *ngFor="let c of displayedContents">
                                <td>
                                    <span class="prep-code-chip">{{c.codigo}}</span>
                                </td>
                                <td>
                                    <span class="prep-badge" [ngClass]="getTypeBadgeClass(c.tipo)">
                                        <i [class]="getTypeIcon(c.tipo)"></i>
                                        <span>{{getTypeLabel(c.tipo)}}</span>
                                    </span>
                                </td>
                                <td>
                                    <div class="prep-content-primary-name">{{c.nombre}}</div>
                                </td>
                                <td>
                                    <span class="prep-version-badge" *ngIf="c.ultimaVersionNumero">
                                        <i class="pi pi-bookmark"></i>
                                        <span>v{{c.ultimaVersionNumero}}</span>
                                    </span>
                                    <span class="prep-badge-muted" *ngIf="!c.ultimaVersionNumero">
                                        <span>Sin versiones</span>
                                    </span>
                                </td>
                                <td>
                                    <span class="prep-badge" [ngClass]="c.habilitado ? 'prep-badge-success' : 'prep-badge-danger'">
                                        <i class="pi" [ngClass]="c.habilitado ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                        <span>{{c.habilitado ? 'Habilitado' : 'Deshabilitado'}}</span>
                                    </span>
                                </td>
                                <td style="text-align: right;">
                                    <a [routerLink]="[c.id]" class="prep-btn prep-btn-sm prep-btn-outline prep-action-btn">
                                        <i class="pi pi-file-edit"></i>
                                        <span>Ver / versionar</span>
                                    </a>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- 5. ESTADO VACÍO -->
                <div class="prep-empty-state" *ngIf="!busy && !displayedContents.length">
                    <i class="pi pi-file prep-empty-icon"></i>
                    <h4 class="prep-empty-title">No se encontraron contenidos con los filtros seleccionados.</h4>
                    <p class="prep-empty-sub">Intente ajustar los parámetros de búsqueda o limpie los filtros activos.</p>
                    <button type="button" class="prep-btn prep-btn-outline prep-empty-action" (click)="clearFilters()">
                        <i class="pi pi-filter-slash"></i>
                        <span>Limpiar filtros</span>
                    </button>
                </div>

                <!-- 6. PAGINACIÓN -->
                <div class="prep-pagination-bar" *ngIf="cursor && !busy">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="load(cursor)" [disabled]="busy">
                        <span>Siguiente página</span>
                        <i class="pi pi-arrow-right"></i>
                    </button>
                </div>
            </div>
        </div>`
})
export class PreparacionContentsComponent implements OnInit {
    contents: PrepContent[] = [];
    cursor: string | null = null;
    tipo = '';
    habilitado = '';
    codigo = '';
    searchTerm = '';
    error = '';
    busy = false;

    constructor(public readonly session: PreparacionSessionService) {}

    get totalCount(): number { return this.contents.length; }
    get habilitadosCount(): number { return this.contents.filter(c => c.habilitado).length; }
    get declaracionesCount(): number { return this.contents.filter(c => c.tipo === 'DECLARACION').length; }
    get instruccionesCount(): number { return this.contents.filter(c => c.tipo === 'INSTRUCCIONES').length; }

    get displayedContents(): PrepContent[] {
        if (!this.searchTerm.trim()) {
            return this.contents;
        }
        const term = this.searchTerm.trim().toLowerCase();
        return this.contents.filter(c =>
            (c.nombre && c.nombre.toLowerCase().includes(term)) ||
            (c.codigo && c.codigo.toLowerCase().includes(term))
        );
    }

    ngOnInit(): void {
        void this.load();
    }

    async load(cursor?: string | null): Promise<void> {
        this.busy = true;
        this.error = '';
        const params = new URLSearchParams({ limit: '20' });
        if (cursor) params.set('cursor', cursor);
        if (this.tipo) params.set('tipo', this.tipo);
        if (this.habilitado) params.set('habilitado', this.habilitado);
        if (this.codigo.trim()) params.set('codigo', this.codigo.trim().toUpperCase());
        try {
            const result = await this.session.request<{ items: PrepContent[]; nextCursor: string | null }>('GET', '/contents?' + params.toString());
            this.contents = result.items;
            this.cursor = result.nextCursor;
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    onFilterChange(): void {
        void this.load();
    }

    consultar(): void {
        void this.load();
    }

    clearFilters(): void {
        this.tipo = '';
        this.habilitado = '';
        this.codigo = '';
        this.searchTerm = '';
        void this.load();
    }

    getTypeLabel(tipo: string): string {
        switch (tipo) {
            case 'DECLARACION': return 'Declaración Jurada';
            case 'INSTRUCCIONES': return 'Instrucciones';
            case 'INFORMATIVO': return 'Informativo';
            default: return tipo;
        }
    }

    getTypeBadgeClass(tipo: string): string {
        switch (tipo) {
            case 'DECLARACION': return 'prep-badge-purple';
            case 'INSTRUCCIONES': return 'prep-badge-active';
            case 'INFORMATIVO': return 'prep-badge-draft';
            default: return 'prep-badge-draft';
        }
    }

    getTypeIcon(tipo: string): string {
        switch (tipo) {
            case 'DECLARACION': return 'pi pi-shield';
            case 'INSTRUCCIONES': return 'pi pi-list';
            case 'INFORMATIVO': return 'pi pi-info-circle';
            default: return 'pi pi-file';
        }
    }
}

@Component({
    selector: 'prep-content',
    template: `
        <!-- ========================================== -->
        <!-- PANTALLA: CREAR CONTENIDO (creating === true) -->
        <!-- ========================================== -->
        <div class="prep-content-form-page" *ngIf="creating">
            <div class="prep-page-header">
                <a routerLink="/preparacion/contents" class="prep-back-link">
                    <i class="pi pi-arrow-left"></i>
                    <span>Volver a Contenidos y documentos</span>
                </a>
                <h2 class="prep-page-title">Nuevo contenido</h2>
                <p class="prep-page-subtitle">Registre un contenido que posteriormente podrá administrar mediante el flujo de versiones existente.</p>
            </div>

            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <span>{{error}}</span>
            </div>

            <div class="prep-card prep-content-form-card" *ngIf="ready">
                <div class="prep-card-header">
                    <div class="prep-security-icon-circle">
                        <i class="pi pi-file-edit prep-security-icon"></i>
                    </div>
                    <div>
                        <h3 class="prep-card-title">Datos del contenido</h3>
                        <p class="prep-card-subtitle">Complete la información para registrar el contenido base.</p>
                    </div>
                </div>

                <form #form="ngForm" (ngSubmit)="save()" class="prep-content-form">
                    <div class="prep-field-group">
                        <label for="prep-content-code">Código <span class="prep-required-asterisk">*</span></label>
                        <div class="prep-input-icon-wrapper">
                            <i class="pi pi-hashtag prep-input-leading-icon"></i>
                            <input
                                id="prep-content-code"
                                name="codigo"
                                [(ngModel)]="codigo"
                                required
                                maxlength="64"
                                style="text-transform: uppercase;"
                                placeholder="Ej. DECLARACION_JURADA"
                                class="prep-input-styled prep-input-with-leading"
                                [disabled]="busy"
                            />
                        </div>
                        <span class="prep-field-helper">Identificador interno único del contenido (máximo 64 caracteres, se normaliza en mayúsculas).</span>
                    </div>

                    <div class="prep-field-group">
                        <label for="prep-content-type">Tipo de contenido <span class="prep-required-asterisk">*</span></label>
                        <div class="prep-select-wrapper">
                            <select
                                id="prep-content-type"
                                name="tipo"
                                [(ngModel)]="tipo"
                                required
                                class="prep-select-styled"
                                [disabled]="busy"
                            >
                                <option value="DECLARACION">Declaración Jurada</option>
                                <option value="INSTRUCCIONES">Instrucciones</option>
                                <option value="INFORMATIVO">Informativo</option>
                            </select>
                            <i class="pi pi-chevron-down prep-select-chevron"></i>
                        </div>
                        <div class="prep-type-description">
                            <span *ngIf="tipo === 'DECLARACION'">
                                <i class="pi pi-info-circle"></i>
                                Contenido que puede fijarse a un proceso y ser aceptado formalmente por el responsable universitario.
                            </span>
                            <span *ngIf="tipo === 'INSTRUCCIONES'">
                                <i class="pi pi-info-circle"></i>
                                Documento de instrucciones u orientaciones para los participantes del proceso.
                            </span>
                            <span *ngIf="tipo === 'INFORMATIVO'">
                                <i class="pi pi-info-circle"></i>
                                Contenido informativo general para consulta dentro del sistema.
                            </span>
                        </div>
                    </div>

                    <div class="prep-field-group">
                        <label for="prep-content-name">Nombre descriptivo <span class="prep-required-asterisk">*</span></label>
                        <div class="prep-input-icon-wrapper">
                            <i class="pi pi-align-left prep-input-leading-icon"></i>
                            <input
                                id="prep-content-name"
                                name="nombre"
                                [(ngModel)]="nombre"
                                required
                                maxlength="255"
                                placeholder="Ej. Declaración Jurada para el Examen Nacional"
                                class="prep-input-styled prep-input-with-leading"
                                [disabled]="busy"
                            />
                        </div>
                        <span class="prep-field-helper">Nombre con el que se identificará este contenido dentro del módulo.</span>
                    </div>

                    <div class="prep-form-actions-bar">
                        <a routerLink="/preparacion/contents" class="prep-btn prep-btn-outline" [class.disabled]="busy">
                            <i class="pi pi-times"></i>
                            <span>Cancelar</span>
                        </a>
                        <button
                            type="submit"
                            class="prep-btn prep-btn-primary"
                            [disabled]="busy || form.invalid"
                        >
                            <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-plus'"></i>
                            <span>{{busy ? 'Creando contenido...' : 'Crear contenido'}}</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>

        <!-- ========================================== -->
        <!-- PANTALLA: DETALLE Y VERSIONES (!creating)  -->
        <!-- ========================================== -->
        <div class="prep-content-detail-page" *ngIf="!creating">
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <a routerLink="/preparacion/contents" class="prep-back-link">
                        <i class="pi pi-arrow-left"></i>
                        <span>Volver a Contenidos y documentos</span>
                    </a>
                    <h2 class="prep-page-title">{{content?.nombre || 'Detalle y versiones de contenido'}}</h2>
                    <p class="prep-page-subtitle">
                        Código: <span class="prep-code-chip">{{codigo}}</span>
                        &nbsp;|&nbsp;
                        Revisión: <span class="prep-code-chip">{{content?.revision ?? '-'}}</span>
                    </p>
                </div>
                <div class="prep-header-actions">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="load()" [disabled]="busy">
                        <i class="pi pi-refresh" [class.pi-spin]="busy"></i>
                        <span>Volver a consultar</span>
                    </button>
                </div>
            </div>

            <!-- BANNERS DE ERROR Y AVISO -->
            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <span>{{error}}</span>
            </div>
            <div class="prep-banner prep-banner-success" role="status" *ngIf="notice">
                <i class="pi pi-check-circle prep-banner-icon"></i>
                <span>{{notice}}</span>
            </div>

            <div class="prep-detail-stack" *ngIf="ready">
                <!-- 1. IDENTIFICACIÓN Y NOMBRE -->
                <div class="prep-card">
                    <div class="prep-card-header-flex">
                        <h3 class="prep-card-title">
                            <i class="pi pi-file"></i>
                            <span>Datos del contenido</span>
                        </h3>
                    </div>

                    <div class="prep-content-meta-grid">
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Código</span>
                            <div><span class="prep-code-chip">{{codigo}}</span></div>
                        </div>
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Tipo</span>
                            <div>
                                <span class="prep-badge" [ngClass]="getTypeBadgeClass(content?.tipo)">
                                    <i [class]="getTypeIcon(content?.tipo)"></i>
                                    <span>{{getTypeLabel(content?.tipo)}}</span>
                                </span>
                            </div>
                        </div>
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Estado</span>
                            <div>
                                <span class="prep-badge" [ngClass]="content?.habilitado ? 'prep-badge-success' : 'prep-badge-danger'">
                                    <i class="pi" [ngClass]="content?.habilitado ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                    <span>{{content?.habilitado ? 'Habilitado' : 'Deshabilitado'}}</span>
                                </span>
                            </div>
                        </div>
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Versión vigente</span>
                            <div>
                                <span class="prep-version-badge" *ngIf="content?.ultimaVersionNumero">
                                    <i class="pi pi-bookmark"></i>
                                    <span>v{{content?.ultimaVersionNumero}}</span>
                                </span>
                                <span class="prep-badge-muted" *ngIf="!content?.ultimaVersionNumero">
                                    <span>Sin versiones</span>
                                </span>
                            </div>
                        </div>
                    </div>

                    <form #form="ngForm" (ngSubmit)="save()" class="prep-name-edit-form">
                        <div class="prep-name-field">
                            <label for="prep-edit-nombre">Nombre descriptivo <span class="prep-required-asterisk">*</span></label>
                            <input
                                id="prep-edit-nombre"
                                name="nombre"
                                [(ngModel)]="nombre"
                                required
                                maxlength="255"
                                class="prep-input-styled"
                                [disabled]="busy"
                            />
                        </div>
                        <button
                            type="submit"
                            class="prep-btn prep-btn-primary"
                            [disabled]="busy || form.invalid"
                        >
                            <i class="pi pi-check"></i>
                            <span>Guardar nombre</span>
                        </button>
                    </form>
                </div>

                <!-- 2. ESTADO ADMINISTRATIVO -->
                <div class="prep-card" *ngIf="content">
                    <div class="prep-card-header-flex">
                        <h3 class="prep-card-title">
                            <i class="pi pi-cog"></i>
                            <span>Estado administrativo</span>
                        </h3>
                    </div>

                    <div class="prep-admin-actions-block">
                        <div class="prep-motivo-field">
                            <label for="prep-motivo-input">Motivo (opcional)</label>
                            <textarea
                                id="prep-motivo-input"
                                [(ngModel)]="motivo"
                                maxlength="500"
                                rows="2"
                                placeholder="Ingrese el motivo de habilitación o deshabilitación..."
                                class="prep-input-styled"
                                [disabled]="busy"
                            ></textarea>
                        </div>
                        <div>
                            <button
                                type="button"
                                class="prep-btn"
                                [ngClass]="content.habilitado ? 'prep-btn-outline-danger' : 'prep-btn-success'"
                                [disabled]="busy"
                                (click)="enabled()"
                            >
                                <i class="pi" [ngClass]="content.habilitado ? 'pi-ban' : 'pi-check'"></i>
                                <span>{{content.habilitado ? 'Deshabilitar' : 'Habilitar'}}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- 3. PUBLICAR NUEVA VERSIÓN -->
                <div class="prep-card" *ngIf="content">
                    <div class="prep-card-header-flex">
                        <div>
                            <h3 class="prep-card-title">
                                <i class="pi pi-upload"></i>
                                <span>Publicar nueva versión</span>
                            </h3>
                            <p class="prep-card-subtitle">
                                El texto de una versión publicada es inmutable. Cada publicación genera una versión consecutiva conservando el histórico anterior.
                            </p>
                        </div>
                    </div>

                    <div class="prep-publish-version-block">
                        <textarea
                            name="nuevoTexto"
                            [(ngModel)]="nuevoTexto"
                            rows="8"
                            required
                            maxlength="100000"
                            placeholder="Escriba o pegue el texto oficial..."
                            class="prep-input-styled"
                            [disabled]="busy"
                        ></textarea>
                        <div>
                            <button
                                type="button"
                                class="prep-btn prep-btn-primary"
                                [disabled]="busy || !nuevoTexto.trim()"
                                (click)="publishVersion()"
                            >
                                <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-upload'"></i>
                                <span>Publicar como versión {{nextNumero}}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- 4. VISTA DE VERSIÓN INMUTABLE -->
                <div class="prep-card prep-version-view-card" *ngIf="selectedVersion">
                    <div class="prep-card-header-flex">
                        <h3 class="prep-card-title">
                            <i class="pi pi-file-o"></i>
                            <span>Vista de versión v{{selectedVersion.numero}} (Inmutable)</span>
                        </h3>
                    </div>

                    <div class="prep-version-metadata-bar">
                        <span class="prep-meta-item">
                            <i class="pi pi-calendar"></i>
                            <strong>Fecha de publicación:</strong> {{selectedVersion.publicadaAt | date:'medium'}}
                        </span>
                        <span class="prep-meta-item">
                            <i class="pi pi-lock"></i>
                            <strong>SHA-256 Digest:</strong> <span class="digest">{{selectedVersion.textoDigest}}</span>
                        </span>
                    </div>

                    <p style="font-weight: 600; margin-bottom: 0.5rem; font-size: 0.88rem; color: #475569;">Texto oficial:</p>
                    <pre class="plain-text">{{selectedVersion.texto}}</pre>

                    <div class="prep-version-actions">
                        <button type="button" class="prep-btn prep-btn-outline" (click)="useAsDraft(selectedVersion.texto)">
                            <i class="pi pi-copy"></i>
                            <span>Usar como base para una nueva versión</span>
                        </button>
                        <button type="button" class="prep-btn prep-btn-outline" (click)="selectedVersion = null">
                            <i class="pi pi-times"></i>
                            <span>Cerrar vista de versión</span>
                        </button>
                    </div>
                </div>

                <!-- 5. HISTORIAL DE VERSIONES -->
                <div class="prep-card" *ngIf="content">
                    <div class="prep-card-header-flex">
                        <div>
                            <h3 class="prep-card-title">
                                <i class="pi pi-history"></i>
                                <span>Historial de versiones</span>
                            </h3>
                            <p class="prep-card-subtitle" *ngIf="versions.length">
                                {{versions.length}} {{versions.length === 1 ? 'versión registrada' : 'versiones registradas'}}
                            </p>
                        </div>
                    </div>

                    <p class="prep-empty-sub" *ngIf="!versions.length" style="padding: 1rem 0; margin: 0;">
                        Aún no se ha publicado ninguna versión para este contenido.
                    </p>

                    <div class="prep-table-wrapper" *ngIf="versions.length">
                        <table class="prep-table">
                            <thead>
                                <tr>
                                    <th style="width: 120px;">Versión</th>
                                    <th>Fecha de publicación</th>
                                    <th>Digest SHA-256</th>
                                    <th style="width: 200px; text-align: right;">Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr *ngFor="let v of versions">
                                    <td>
                                        <span class="prep-version-badge">
                                            <i class="pi pi-bookmark"></i>
                                            <span>v{{v.numero}}</span>
                                        </span>
                                    </td>
                                    <td>{{v.publicadaAt | date:'medium'}}</td>
                                    <td><span class="digest">{{v.textoDigest | slice:0:16}}...</span></td>
                                    <td style="text-align: right;">
                                        <button type="button" class="prep-btn prep-btn-sm prep-btn-outline prep-action-btn" (click)="viewVersion(v.numero)">
                                            <i class="pi pi-eye"></i>
                                            <span>Ver versión completa</span>
                                        </button>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>`
})
export class PreparacionContentComponent implements OnInit {
    creating = false;
    ready = false;
    busy = false;
    error = '';
    notice = '';
    content?: PrepContent;
    codigo = '';
    tipo = 'DECLARACION';
    nombre = '';
    motivo = '';
    nuevoTexto = '';
    versions: PrepVersionSummary[] = [];
    selectedVersion: PrepVersion | null = null;

    constructor(
        public readonly session: PreparacionSessionService,
        private readonly route: ActivatedRoute,
        private readonly router: Router
    ) {}

    get nextNumero(): number { return (this.content?.ultimaVersionNumero ?? 0) + 1; }

    ngOnInit(): void {
        this.creating = this.route.snapshot.data['creating'] === true;
        if (this.creating) this.ready = true;
        else void this.load();
    }

    private fill(c: PrepContent): void {
        this.content = c;
        this.codigo = c.codigo;
        this.tipo = c.tipo;
        this.nombre = c.nombre;
        this.ready = true;
    }

    async load(): Promise<void> {
        this.busy = true;
        this.error = '';
        const id = this.route.snapshot.paramMap.get('id') ?? this.content?.id;
        try {
            this.fill(await this.session.request<PrepContent>('GET', '/contents/' + encodeURIComponent(id ?? '')));
            await this.loadVersions();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async loadVersions(): Promise<void> {
        const id = this.route.snapshot.paramMap.get('id') ?? this.content?.id;
        try {
            const res = await this.session.request<{ items: PrepVersionSummary[] }>('GET', '/contents/' + encodeURIComponent(id ?? '') + '/versions?limit=50');
            this.versions = res.items;
        } catch { /* Ignore version list error on initial load */ }
    }

    async viewVersion(ref: number | string): Promise<void> {
        this.busy = true;
        this.error = '';
        const id = this.route.snapshot.paramMap.get('id') ?? this.content?.id;
        try {
            this.selectedVersion = await this.session.request<PrepVersion>('GET', '/contents/' + encodeURIComponent(id ?? '') + '/versions/' + encodeURIComponent(String(ref)));
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    useAsDraft(text: string): void {
        this.nuevoTexto = text;
        this.notice = 'Texto cargado en el editor de nueva versión. Realice los cambios necesarios antes de publicar.';
    }

    async save(): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            if (this.creating) {
                const created = await this.session.request<PrepContent>('POST', '/contents', {
                    codigo: this.codigo.trim().toUpperCase(),
                    tipo: this.tipo,
                    nombre: this.nombre.trim()
                });
                this.fill(created);
                this.creating = false;
                await this.router.navigate(['/preparacion/contents', created.id]);
            } else {
                const updated = await this.session.request<PrepContent>('PATCH', '/contents/' + this.content!.id, {
                    nombre: this.nombre.trim()
                }, this.content!.revision);
                this.fill(updated);
                this.notice = 'Nombre del contenido actualizado.';
            }
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async enabled(): Promise<void> {
        if (this.busy || !this.content) return;
        this.busy = true;
        this.error = '';
        try {
            const updated = await this.session.request<PrepContent>('PUT', '/contents/' + this.content.id + '/enabled', {
                enabled: !this.content.habilitado,
                motivo: this.motivo || undefined
            }, this.content.revision);
            this.fill(updated);
            this.motivo = '';
            this.notice = updated.habilitado ? 'Contenido habilitado.' : 'Contenido deshabilitado.';
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async publishVersion(): Promise<void> {
        if (this.busy || !this.content || !this.nuevoTexto.trim()) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const published = await this.session.request<PrepVersion>('POST', '/contents/' + this.content.id + '/versions', {
                texto: this.nuevoTexto
            }, this.content.revision);
            this.notice = 'Versión v' + published.numero + ' publicada con éxito.';
            this.nuevoTexto = '';
            this.selectedVersion = published;
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    getTypeLabel(tipo?: string): string {
        switch (tipo) {
            case 'DECLARACION': return 'Declaración Jurada';
            case 'INSTRUCCIONES': return 'Instrucciones';
            case 'INFORMATIVO': return 'Informativo';
            default: return tipo || '';
        }
    }

    getTypeBadgeClass(tipo?: string): string {
        switch (tipo) {
            case 'DECLARACION': return 'prep-badge-purple';
            case 'INSTRUCCIONES': return 'prep-badge-active';
            case 'INFORMATIVO': return 'prep-badge-draft';
            default: return 'prep-badge-draft';
        }
    }

    getTypeIcon(tipo?: string): string {
        switch (tipo) {
            case 'DECLARACION': return 'pi pi-shield';
            case 'INSTRUCCIONES': return 'pi pi-list';
            case 'INFORMATIVO': return 'pi pi-info-circle';
            default: return 'pi pi-file';
        }
    }
}

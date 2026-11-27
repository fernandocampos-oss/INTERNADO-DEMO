// PREPARACION_QA_HARNESS: replacement imported only by DEV/QA builds and tests.
import { Component, NgModule, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { PreparacionSessionService, preparationError, PrepProfile } from './preparacion-session.service';

export interface ToolsState { environment: string; active: boolean; alias: string; aliases: string[]; }

export const HARNESS_FIXTURE_DNIS = new Set([
    '00001001', // SUPERADMIN_TEST
    '00001002', // ADMIN_TEST
    '00001003', // EXPERTO_MEDICINA
    '00001004', // EXPERTO_CIRUGIA
    '00001005', // EXPERTO_COMUN_1
    '00001006'  // EXPERTO_COMUN_2
]);

export const SUPERADMIN_TEST_DNI = '00001001';
export const VIEW_AS_ACTIVE_STORAGE_KEY = 'prep_harness_view_as_active';

export function isHarnessCandidate(profile: PrepProfile | null): boolean {
    if (!profile) return false;
    if (profile.rol === 'UNIVERSIDAD') return false;
    return HARNESS_FIXTURE_DNIS.has(profile.dni);
}

export function hasActiveViewAsMarker(): boolean {
    try {
        return typeof window !== 'undefined' && !!window.sessionStorage?.getItem(VIEW_AS_ACTIVE_STORAGE_KEY);
    } catch {
        return false;
    }
}

export function setActiveViewAsMarker(alias: string): void {
    try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
            window.sessionStorage.setItem(VIEW_AS_ACTIVE_STORAGE_KEY, alias);
        }
    } catch { /* noop */ }
}

export function clearActiveViewAsMarker(): void {
    try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
            window.sessionStorage.removeItem(VIEW_AS_ACTIVE_STORAGE_KEY);
        }
    } catch { /* noop */ }
}

export function isViewAsEligible(profile: PrepProfile | null): boolean {
    if (!isHarnessCandidate(profile)) return false;
    if (profile!.dni === SUPERADMIN_TEST_DNI) return true;
    return hasActiveViewAsMarker();
}

export type QueryStatus = 'IDLE' | 'IN_FLIGHT' | 'COMPLETED' | 'FAILED';

@Component({
    selector: 'prep-tools',
    template: `
        <aside *ngIf="state" role="region" aria-label="Modo de prueba" class="prep-tools-bar">
            <div class="prep-tools-left">
                <div class="prep-tools-badge">
                    <i class="pi pi-eye prep-tools-icon"></i>
                    <span class="prep-tools-title">Modo de prueba</span>
                </div>

                <div class="prep-tools-active-info" *ngIf="state.active">
                    <span class="prep-tools-active-label">Vista activa:</span>
                    <span class="prep-tools-active-pill">
                        <strong>{{state.alias}}</strong>
                        <span class="prep-tools-sep">&bull;</span>
                        <span>{{session.profile.value?.rol}}</span>
                    </span>
                </div>
            </div>

            <div class="prep-tools-right">
                <form *ngIf="!state.active" (ngSubmit)="view()" class="prep-tools-form">
                    <label for="prep-tools-fixture" class="prep-tools-label">Ver como:</label>
                    <div class="prep-tools-select-wrapper">
                        <select
                            id="prep-tools-fixture"
                            name="fixture"
                            [(ngModel)]="alias"
                            class="prep-tools-select"
                        >
                            <option value="">Seleccione una cuenta de prueba...</option>
                            <option *ngFor="let fixture of state.aliases" [value]="fixture">{{fixture}}</option>
                        </select>
                        <i class="pi pi-chevron-down prep-tools-select-chevron"></i>
                    </div>
                    <button
                        type="submit"
                        class="prep-tools-btn"
                        [disabled]="busy || !alias"
                    >
                        <span class="prep-tools-btn-icon"><i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-user-edit'"></i></span>
                        <span class="prep-tools-btn-text">Cambiar vista</span>
                    </button>
                </form>

                <button
                    *ngIf="state.active"
                    type="button"
                    class="prep-tools-btn prep-tools-btn-back"
                    [disabled]="busy"
                    (click)="back()"
                >
                    <span class="prep-tools-btn-icon"><i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-arrow-left'"></i></span>
                    <span class="prep-tools-btn-text">Volver a mi usuario</span>
                </button>
            </div>

            <div role="alert" class="prep-tools-error" *ngIf="error">
                <i class="pi pi-exclamation-triangle"></i>
                <span>{{error}}</span>
            </div>
        </aside>
    `,
    styles: []
})
export class PreparacionToolsComponent implements OnInit, OnDestroy {
    state?: ToolsState; alias = ''; busy = false; error = '';
    queryStatus: QueryStatus = 'IDLE';
    currentDni?: string;
    private subscription?: Subscription;
    private generation = 0;
    constructor(public readonly session: PreparacionSessionService, private readonly router: Router) {}
    ngOnInit(): void {
        this.subscription = this.session.profile.subscribe(profile => {
            const generation = ++this.generation;
            if (!isViewAsEligible(profile)) {
                this.state = undefined;
                this.currentDni = undefined;
                this.queryStatus = 'IDLE';
                return;
            }

            const dni = profile!.dni;
            const isSameIdentity = this.currentDni === dni;

            if (isSameIdentity && (this.queryStatus === 'IN_FLIGHT' || this.queryStatus === 'COMPLETED' || this.queryStatus === 'FAILED')) {
                return;
            }

            this.currentDni = dni;
            this.queryStatus = 'IN_FLIGHT';

            if (typeof this.session.request === 'function') {
                void this.session.request<ToolsState>('GET', '/__test/view-as-session').then(state => {
                    if (generation === this.generation) {
                        this.queryStatus = 'COMPLETED';
                        this.state = state;
                        if (state?.active && state.alias) {
                            setActiveViewAsMarker(state.alias);
                        } else if (!state?.active) {
                            clearActiveViewAsMarker();
                        }
                    }
                }, () => {
                    if (generation === this.generation) {
                        this.queryStatus = 'FAILED';
                        this.state = undefined;
                        clearActiveViewAsMarker();
                    }
                });
            } else {
                this.queryStatus = 'FAILED';
                this.state = undefined;
            }
        });
    }
    async view(): Promise<void> {
        if (this.busy || !this.state?.aliases.includes(this.alias)) return;
        this.busy = true; this.error = '';
        const targetAlias = this.alias;
        this.currentDni = undefined;
        this.queryStatus = 'IDLE';
        try {
            await this.session.request('POST', '/__test/view-as-sessions', { alias: targetAlias });
            setActiveViewAsMarker(targetAlias);
            await this.session.refresh();
            await this.router.navigateByUrl('/preparacion/profile');
        }
        catch (e) {
            clearActiveViewAsMarker();
            this.error = preparationError(e);
        } finally { this.alias = ''; this.busy = false; }
    }
    async back(): Promise<void> {
        if (this.busy) return;
        this.busy = true; this.error = '';
        this.currentDni = undefined;
        this.queryStatus = 'IDLE';
        clearActiveViewAsMarker();
        try {
            await this.session.request('DELETE', '/__test/view-as-session');
            await this.session.refresh();
            await this.router.navigateByUrl('/preparacion/profile');
        }
        catch (e) { this.error = preparationError(e); } finally { this.busy = false; }
    }
    ngOnDestroy(): void {
        this.generation++;
        this.subscription?.unsubscribe();
        this.state = undefined;
        this.currentDni = undefined;
        this.queryStatus = 'IDLE';
    }
}
@NgModule({ imports: [CommonModule, FormsModule], declarations: [PreparacionToolsComponent], exports: [PreparacionToolsComponent] })
export class PreparacionToolsModule {}

import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
    preparationError,
    PreparacionSessionService,
    PrepCategory
} from './preparacion-session.service';

@Component({
    selector: 'prep-categories',
    template: `
        <div class="prep-categories-page">
            <!-- 1. CABECERA INSTITUCIONAL -->
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <h2 class="prep-page-title">Categorías de examen</h2>
                    <p class="prep-page-subtitle">Administre el catálogo maestro de categorías utilizado como base para los procesos del Examen de Internado Médico.</p>
                </div>
                <div class="prep-header-actions">
                    <a routerLink="new" class="prep-btn prep-btn-primary">
                        <i class="pi pi-tag"></i>
                        <span>Nueva categoría</span>
                    </a>
                </div>
            </div>

            <!-- 2. AVISO: CATÁLOGO MAESTRO (Plantilla Maestra) -->
            <div class="prep-banner prep-banner-info">
                <i class="pi pi-info-circle prep-banner-icon"></i>
                <div class="prep-banner-content">
                    <strong>Catálogo maestro:</strong>
                    <span> Las categorías de este catálogo sirven como plantilla para los procesos. Cada proceso conserva su propia configuración y orden de categorías.</span>
                </div>
            </div>

            <!-- BANNER DE ERROR -->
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

            <!-- 3. RESUMEN SUPERIOR (KPIS) -->
            <div class="prep-kpi-summary-strip" *ngIf="!error && categories.length && !cursor">
                <div class="prep-kpi-pill kpi-blue">
                    <span class="kpi-pill-label">Total categorías</span>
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

            <!-- 4. TARJETA DE FILTROS -->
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
                            <label for="filter-enabled">Estado</label>
                            <div class="prep-select-wrapper">
                                <select id="filter-enabled" name="enabled" [(ngModel)]="enabled" class="prep-select-styled">
                                    <option value="">Todas</option>
                                    <option value="true">Habilitadas</option>
                                    <option value="false">Deshabilitadas</option>
                                </select>
                                <i class="pi pi-chevron-down prep-select-chevron"></i>
                            </div>
                        </div>

                        <div class="prep-filter-group">
                            <label for="filter-search">Buscar categoría</label>
                            <div class="prep-search-wrapper">
                                <i class="pi pi-search prep-search-icon"></i>
                                <input
                                    id="filter-search"
                                    type="text"
                                    name="search"
                                    [(ngModel)]="searchTerm"
                                    placeholder="Código o nombre..."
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

            <!-- 5. TARJETA DE RESULTADOS -->
            <div class="prep-card prep-categories-list-card">
                <div class="prep-card-header-flex">
                    <div>
                        <h3 class="prep-card-title">
                            <i class="pi pi-tags"></i>
                            <span>Catálogo de categorías</span>
                        </h3>
                        <p class="prep-card-subtitle" *ngIf="!busy">
                            {{displayedCategories.length}} {{displayedCategories.length === 1 ? 'categoría registrada' : 'categorías registradas'}}
                            <span *ngIf="searchTerm.trim()"> (filtrado de {{categories.length}})</span>
                        </p>
                    </div>
                </div>

                <!-- LOADING SPINNER -->
                <div class="prep-loading-state" *ngIf="busy">
                    <i class="pi pi-spin pi-spinner prep-spinner-icon"></i>
                    <span>Cargando categorías...</span>
                </div>

                <!-- TABLA -->
                <div class="prep-table-wrapper" *ngIf="!busy && displayedCategories.length">
                    <table class="prep-table">
                        <caption class="sr-only">Catálogo de categorías del examen</caption>
                        <thead>
                            <tr>
                                <th style="width: 180px;">Código</th>
                                <th>Categoría</th>
                                <th style="width: 170px;">Estado</th>
                                <th style="width: 160px; text-align: right;">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr *ngFor="let cat of displayedCategories">
                                <td>
                                    <span class="prep-code-chip">{{cat.codigo}}</span>
                                </td>
                                <td>
                                    <div class="prep-category-primary-name">{{cat.nombre}}</div>
                                </td>
                                <td>
                                    <span class="prep-badge" [ngClass]="cat.habilitada ? 'prep-badge-success' : 'prep-badge-danger'">
                                        <i class="pi" [ngClass]="cat.habilitada ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                        <span>{{cat.habilitada ? 'Habilitada' : 'Deshabilitada'}}</span>
                                    </span>
                                </td>
                                <td style="text-align: right;">
                                    <a [routerLink]="[cat.id]" class="prep-btn prep-btn-sm prep-btn-outline prep-action-btn">
                                        <i class="pi pi-pencil"></i>
                                        <span>Ver / editar</span>
                                    </a>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- ESTADO VACÍO -->
                <div class="prep-empty-state" *ngIf="!busy && !displayedCategories.length">
                    <i class="pi pi-tags prep-empty-icon"></i>
                    <h4 class="prep-empty-title">No se encontraron categorías con los filtros seleccionados.</h4>
                    <p class="prep-empty-sub">Intente ajustar los parámetros de búsqueda o limpie los filtros activos.</p>
                    <button type="button" class="prep-btn prep-btn-outline prep-empty-action" (click)="clearFilters()">
                        <i class="pi pi-filter-slash"></i>
                        <span>Limpiar filtros</span>
                    </button>
                </div>

                <!-- PAGINACIÓN -->
                <div class="prep-pagination-bar" *ngIf="cursor && !busy">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="load(cursor)" [disabled]="busy">
                        <span>Siguiente página</span>
                        <i class="pi pi-arrow-right"></i>
                    </button>
                </div>
            </div>
        </div>
    `
})
export class PreparacionCategoriesComponent implements OnInit {
    categories: PrepCategory[] = [];
    cursor: string | null = null;
    enabled = '';
    searchTerm = '';
    error = '';
    busy = false;

    constructor(public readonly session: PreparacionSessionService) {}

    get totalCount(): number { return this.categories.length; }
    get habilitadasCount(): number { return this.categories.filter(c => c.habilitada).length; }
    get deshabilitadasCount(): number { return this.categories.filter(c => !c.habilitada).length; }

    get displayedCategories(): PrepCategory[] {
        if (!this.searchTerm.trim()) {
            return this.categories;
        }
        const term = this.searchTerm.trim().toLowerCase();
        return this.categories.filter(c =>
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
        if (this.enabled) params.set('habilitada', this.enabled);
        try {
            const result = await this.session.request<{ items: PrepCategory[]; nextCursor: string | null }>('GET', '/categories?' + params.toString());
            this.categories = result.items;
            this.cursor = result.nextCursor;
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    consultar(): void {
        void this.load();
    }

    clearFilters(): void {
        this.enabled = '';
        this.searchTerm = '';
        void this.load();
    }
}

@Component({
    selector: 'prep-category',
    template: `
        <!-- ========================================== -->
        <!-- PANTALLA: CREAR CATEGORÍA (creating === true) -->
        <!-- ========================================== -->
        <div class="prep-category-form-page" *ngIf="creating">
            <div class="prep-page-header">
                <a routerLink="/preparacion/categories" class="prep-back-link">
                    <i class="pi pi-arrow-left"></i>
                    <span>Volver a Categorías de examen</span>
                </a>
                <h2 class="prep-page-title">Nueva categoría</h2>
                <p class="prep-page-subtitle">Registre una categoría en el catálogo maestro que servirá como plantilla para los procesos del examen.</p>
            </div>

            <!-- AVISO: CATÁLOGO MAESTRO -->
            <div class="prep-banner prep-banner-info">
                <i class="pi pi-info-circle prep-banner-icon"></i>
                <div class="prep-banner-content">
                    <strong>Catálogo maestro:</strong>
                    <span> Esta categoría servirá como plantilla para nuevos procesos de examen. Los procesos existentes no se modificarán.</span>
                </div>
            </div>

            <!-- BANNER DE ERROR -->
            <div class="prep-banner prep-banner-danger" role="alert" *ngIf="error">
                <i class="pi pi-exclamation-circle prep-banner-icon"></i>
                <span>{{error}}</span>
            </div>

            <div class="prep-card prep-category-form-card" *ngIf="ready">
                <div class="prep-card-header">
                    <div class="prep-security-icon-circle">
                        <i class="pi pi-tag prep-security-icon"></i>
                    </div>
                    <div>
                        <h3 class="prep-card-title">Datos de la categoría</h3>
                        <p class="prep-card-subtitle">Complete la información para registrar la categoría en el catálogo maestro.</p>
                    </div>
                </div>

                <form #form="ngForm" (ngSubmit)="save()" class="prep-category-form">
                    <div class="prep-field-group">
                        <label for="prep-cat-code">Código <span class="prep-required-asterisk">*</span></label>
                        <div class="prep-input-icon-wrapper">
                            <i class="pi pi-hashtag prep-input-leading-icon"></i>
                            <input
                                id="prep-cat-code"
                                name="codigo"
                                [(ngModel)]="codigo"
                                required
                                maxlength="64"
                                pattern="[A-Za-z0-9_\-]+"
                                placeholder="EJ: CIRUGIA_GENERAL"
                                style="text-transform: uppercase;"
                                class="prep-input-styled prep-input-with-leading"
                                [disabled]="busy"
                            />
                        </div>
                        <span class="prep-field-helper">Identificador único de la categoría (alfanumérico, guiones y guiones bajos; se normaliza en mayúsculas).</span>
                    </div>

                    <div class="prep-field-group">
                        <label for="prep-cat-name">Nombre de la categoría <span class="prep-required-asterisk">*</span></label>
                        <div class="prep-input-icon-wrapper">
                            <i class="pi pi-tag prep-input-leading-icon"></i>
                            <input
                                id="prep-cat-name"
                                name="nombre"
                                [(ngModel)]="nombre"
                                required
                                maxlength="255"
                                placeholder="Ej. Cirugía General"
                                class="prep-input-styled prep-input-with-leading"
                                [disabled]="busy"
                            />
                        </div>
                        <span class="prep-field-helper">Nombre descriptivo con el que se identificará la categoría en el sistema.</span>
                    </div>

                    <div class="prep-form-actions-bar">
                        <a routerLink="/preparacion/categories" class="prep-btn prep-btn-outline" [class.disabled]="busy">
                            <i class="pi pi-times"></i>
                            <span>Cancelar</span>
                        </a>
                        <button
                            type="submit"
                            class="prep-btn prep-btn-primary"
                            [disabled]="busy || form.invalid"
                        >
                            <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-plus'"></i>
                            <span>{{busy ? 'Guardando...' : 'Crear categoría'}}</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>

        <!-- ========================================== -->
        <!-- PANTALLA: DETALLE / EDITAR (!creating)     -->
        <!-- ========================================== -->
        <div class="prep-category-detail-page" *ngIf="!creating">
            <div class="prep-page-header prep-header-flex">
                <div class="prep-header-left">
                    <a routerLink="/preparacion/categories" class="prep-back-link">
                        <i class="pi pi-arrow-left"></i>
                        <span>Volver a Categorías de examen</span>
                    </a>
                    <h2 class="prep-page-title">{{category?.nombre || 'Detalle de categoría'}}</h2>
                    <p class="prep-page-subtitle">
                        Código: <span class="prep-code-chip">{{codigo}}</span>
                        &nbsp;|&nbsp;
                        Revisión: <span class="prep-code-chip">{{category?.revision ?? '-'}}</span>
                    </p>
                </div>
                <div class="prep-header-actions">
                    <button type="button" class="prep-btn prep-btn-outline" (click)="load()" [disabled]="busy">
                        <i class="pi pi-refresh" [class.pi-spin]="busy"></i>
                        <span>Volver a consultar</span>
                    </button>
                </div>
            </div>

            <!-- AVISO: CATÁLOGO MAESTRO -->
            <div class="prep-banner prep-banner-info">
                <i class="pi pi-info-circle prep-banner-icon"></i>
                <div class="prep-banner-content">
                    <strong>Catálogo maestro:</strong>
                    <span> Las modificaciones en este catálogo afectan a futuros procesos. Los procesos existentes conservan su snapshot histórico inmutable.</span>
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
                <!-- 1. DATOS DE LA CATEGORÍA -->
                <div class="prep-card">
                    <div class="prep-card-header-flex">
                        <h3 class="prep-card-title">
                            <i class="pi pi-tag"></i>
                            <span>Datos de la categoría</span>
                        </h3>
                    </div>

                    <div class="prep-content-meta-grid">
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Código</span>
                            <div><span class="prep-code-chip">{{codigo}}</span></div>
                        </div>
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Estado actual</span>
                            <div>
                                <span class="prep-badge" [ngClass]="category?.habilitada ? 'prep-badge-success' : 'prep-badge-danger'">
                                    <i class="pi" [ngClass]="category?.habilitada ? 'pi-check-circle' : 'pi-times-circle'"></i>
                                    <span>{{category?.habilitada ? 'Habilitada' : 'Deshabilitada'}}</span>
                                </span>
                            </div>
                        </div>
                        <div class="prep-meta-col">
                            <span class="prep-meta-label">Revisión de concurrencia</span>
                            <div><span class="prep-code-chip">{{category?.revision ?? '-'}}</span></div>
                        </div>
                    </div>

                    <form #form="ngForm" (ngSubmit)="save()" class="prep-name-edit-form">
                        <div class="prep-name-field">
                            <label for="prep-edit-cat-name">Nombre de la categoría <span class="prep-required-asterisk">*</span></label>
                            <input
                                id="prep-edit-cat-name"
                                name="nombre"
                                [(ngModel)]="nombre"
                                required
                                maxlength="255"
                                placeholder="Nombre descriptivo de la categoría"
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
                <div class="prep-card" *ngIf="category">
                    <div class="prep-card-header-flex">
                        <div>
                            <h3 class="prep-card-title">
                                <i class="pi pi-cog"></i>
                                <span>{{category.habilitada ? 'Deshabilitar categoría' : 'Habilitar categoría'}}</span>
                            </h3>
                            <p class="prep-card-subtitle" *ngIf="category.habilitada">
                                Al deshabilitar una categoría, no estará disponible para ser incluida en nuevos procesos de examen.
                            </p>
                            <p class="prep-card-subtitle" *ngIf="!category.habilitada">
                                Al habilitar la categoría, volverá a estar disponible para su inclusión en la configuración de procesos.
                            </p>
                        </div>
                    </div>

                    <div class="prep-admin-actions-block">
                        <div class="prep-motivo-field">
                            <label for="prep-motivo-cat">Motivo del cambio de estado (opcional)</label>
                            <input
                                id="prep-motivo-cat"
                                name="motivo"
                                [(ngModel)]="motivo"
                                maxlength="500"
                                placeholder="Motivo de auditoría..."
                                class="prep-input-styled"
                                [disabled]="busy"
                            />
                        </div>
                        <div>
                            <button
                                type="button"
                                class="prep-btn"
                                [ngClass]="category.habilitada ? 'prep-btn-outline-danger' : 'prep-btn-success'"
                                [disabled]="busy"
                                (click)="toggleEnabled()"
                            >
                                <i class="pi" [ngClass]="category.habilitada ? 'pi-ban' : 'pi-check'"></i>
                                <span>{{category.habilitada ? 'Deshabilitar' : 'Habilitar'}}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `
})
export class PreparacionCategoryComponent implements OnInit {
    creating = false;
    ready = false;
    busy = false;
    error = '';
    notice = '';
    category?: PrepCategory;
    codigo = '';
    nombre = '';
    motivo = '';

    constructor(
        public readonly session: PreparacionSessionService,
        private readonly route: ActivatedRoute,
        private readonly router: Router
    ) {}

    ngOnInit(): void {
        this.creating = this.route.snapshot.data['creating'] === true;
        if (this.creating) {
            this.ready = true;
        } else {
            void this.load();
        }
    }

    private fill(cat: PrepCategory): void {
        this.category = cat;
        this.codigo = cat.codigo;
        this.nombre = cat.nombre;
        this.ready = true;
    }

    async load(): Promise<void> {
        this.busy = true;
        this.error = '';
        const id = this.route.snapshot.paramMap.get('id') ?? this.category?.id;
        try {
            const cat = await this.session.request<PrepCategory>('GET', '/categories/' + encodeURIComponent(id ?? ''));
            this.fill(cat);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async save(): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            if (this.creating) {
                const created = await this.session.request<PrepCategory>('POST', '/categories', {
                    codigo: this.codigo.trim().toUpperCase(),
                    nombre: this.nombre.trim()
                });
                this.fill(created);
                this.creating = false;
                await this.router.navigate(['/preparacion/categories', created.id]);
            } else {
                const updated = await this.session.request<PrepCategory>(
                    'PATCH',
                    '/categories/' + this.category!.id,
                    { nombre: this.nombre.trim() },
                    this.category!.revision
                );
                this.fill(updated);
                this.notice = 'Nombre de categoría actualizado con éxito.';
            }
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async toggleEnabled(): Promise<void> {
        if (this.busy || !this.category) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepCategory>(
                'PUT',
                '/categories/' + this.category.id + '/enabled',
                { enabled: !this.category.habilitada, motivo: this.motivo.trim() || undefined },
                this.category.revision
            );
            this.fill(updated);
            this.motivo = '';
            this.notice = updated.habilitada ? 'Categoría habilitada con éxito.' : 'Categoría deshabilitada con éxito.';
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }
}

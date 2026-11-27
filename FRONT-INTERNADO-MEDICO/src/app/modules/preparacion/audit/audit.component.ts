import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { auditActionLabel, auditObjectLabel, AUDIT_RESULT_LABELS } from './audit-labels';
import {
    PreparacionSessionService,
    PrepAuditEventItem,
    PrepAuditFilter,
    preparationError,
} from '../preparacion-session.service';

function toDatetimeLocal(d: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
    selector: 'prep-audit',
    templateUrl: './audit.component.html',
    styleUrls: ['./audit.component.scss'],
})
export class PreparacionAuditComponent implements OnInit, OnDestroy {
    readonly actionLabel = auditActionLabel;
    readonly objectLabel = auditObjectLabel;
    readonly resultLabels = AUDIT_RESULT_LABELS;
    get rawMetadata(): string { return JSON.stringify(this.selectedEvent?.detalleSeguro || {}, null, 2); }
    copyToast: string | null = null;
    private copyTimer?: ReturnType<typeof setTimeout>;
    private previousFocus: HTMLElement | null = null;
    private previousOverflow: string | null = null;
    private destroyed = false;
    @ViewChild('auditDialog') set auditDialog(ref: ElementRef<HTMLElement> | undefined) {
        ref?.nativeElement.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    }

    trackEvent(_index: number, event: PrepAuditEventItem): string { return event.id; }

    get technicalFields(): Array<{ label: string; value: string; copy: boolean }> {
        const event = this.selectedEvent;
        if (!event) return [];
        return [
            { label: 'Acción canónica', value: event.accion, copy: false },
            { label: 'Tipo de objeto', value: event.objetoTipo, copy: false },
            { label: 'ID de evento', value: event.id, copy: false },
            { label: 'Fecha y hora (ISO)', value: event.ocurridoAt, copy: false },
            { label: 'Resultado original', value: event.resultado, copy: false },
            { label: 'ID de objeto', value: event.objetoId || '', copy: true },
            { label: 'Request ID', value: event.requestId, copy: true },
            { label: 'Actor UUID', value: event.actorId || '', copy: true },
            { label: 'ID de Proceso', value: event.procesoId || '', copy: true },
        ].filter(field => field.value);
    }

    get additionalFields(): Array<{ key: string; value: string }> {
        return Object.entries(this.selectedEvent?.detalleSeguro || {}).map(([key, value]) => ({
            key, value: typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value),
        }));
    }
    title = 'AUDITORÍA E INTEGRIDAD';

    // Filters
    filterProcesoId = '';
    filterActorId = '';
    filterRol = '';
    filterAccion = '';
    filterResultado: NonNullable<PrepAuditFilter['resultado']> | '' = '';
    filterDesde = '';
    filterHasta = '';
    filterRequestId = '';

    // Options
    availableActions: string[] = [];
    roles = ['ADMIN', 'UNIVERSIDAD', 'EXPERTO'];
    outcomes: PrepAuditEventItem['resultado'][] = ['SUCCESS', 'DENIED', 'FAILED'];

    // State
    events: PrepAuditEventItem[] = [];
    nextCursor: string | null = null;
    hasMore = false;
    loading = false;
    searchSucceeded = false;
    loadingMore = false;
    exporting = false;
    error: string | null = null;
    notice: string | null = null;

    // Modal
    selectedEvent: PrepAuditEventItem | null = null;
    showModal = false;
    copiedId: string | null = null;

    constructor(public readonly session: PreparacionSessionService) {}

    ngOnInit(): void {
        this.resetDateRangeTo30Days();
        void this.loadActions();
        void this.search();
    }

    resetDateRangeTo30Days(): void {
        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        this.filterDesde = toDatetimeLocal(thirtyDaysAgo);
        this.filterHasta = toDatetimeLocal(now);
    }

    clearFilters(): void {
        this.filterProcesoId = '';
        this.filterActorId = '';
        this.filterRol = '';
        this.filterAccion = '';
        this.filterResultado = '';
        this.filterDesde = '';
        this.filterHasta = '';
        this.filterRequestId = '';
        void this.search();
    }

    async loadActions(): Promise<void> {
        try {
            this.availableActions = await this.session.getAuditActions();
        } catch {
            this.availableActions = [];
        }
    }

    private buildFilterPayload(): PrepAuditFilter {
        const filter: PrepAuditFilter = { limit: 25 };
        if (this.filterProcesoId.trim()) filter.procesoId = this.filterProcesoId.trim();
        if (this.filterActorId.trim()) filter.actorId = this.filterActorId.trim();
        if (this.filterRol.trim()) filter.rol = this.filterRol.trim();
        if (this.filterAccion.trim()) filter.accion = this.filterAccion.trim();
        if (this.filterResultado) filter.resultado = this.filterResultado;
        if (this.filterDesde.trim()) filter.desde = new Date(this.filterDesde).toISOString();
        if (this.filterHasta.trim()) filter.hasta = new Date(this.filterHasta).toISOString();
        if (this.filterRequestId.trim()) filter.requestId = this.filterRequestId.trim();
        return filter;
    }

    async search(): Promise<void> {
        this.loading = true;
        this.searchSucceeded = false;
        this.error = null;
        this.notice = null;
        this.events = [];
        this.nextCursor = null;
        this.hasMore = false;

        try {
            const filter = this.buildFilterPayload();
            const res = await this.session.getAuditEvents(filter);
            this.events = res.data;
            this.searchSucceeded = true;
            this.nextCursor = res.meta.nextCursor;
            this.hasMore = res.meta.hasMore;
        } catch (err: unknown) {
            this.error = 'No se pudo cargar la auditoría. Inténtelo nuevamente.';
        } finally {
            this.loading = false;
        }
    }

    async loadMore(): Promise<void> {
        if (!this.nextCursor || this.loadingMore) return;
        this.loadingMore = true;
        this.error = null;

        try {
            const filter = this.buildFilterPayload();
            filter.cursor = this.nextCursor;
            const res = await this.session.getAuditEvents(filter);
            this.events = [...this.events, ...res.data];
            this.nextCursor = res.meta.nextCursor;
            this.hasMore = res.meta.hasMore;
        } catch (err: unknown) {
            this.error = 'No se pudo cargar la auditoría. Inténtelo nuevamente.';
        } finally {
            this.loadingMore = false;
        }
    }

    async exportXlsx(): Promise<void> {
        this.exporting = true;
        this.error = null;
        this.notice = null;

        try {
            const filter = this.buildFilterPayload();
            delete filter.limit;
            delete filter.cursor;

            const result = await this.session.downloadAuditExport(filter);
            const blob = result.blob;
            const now = new Date();
            const pad = (n: number) => n.toString().padStart(2, '0');
            const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
            const filename = `auditoria_integridad_${stamp}.xlsx`;

            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);

            if (result.limitReached) {
                this.notice = `Exportación completada. Se alcanzó el límite máximo de ${result.totalExported.toLocaleString()} registros.`;
            } else {
                this.notice = `Exportación completada exitosamente (${result.totalExported.toLocaleString()} registros).`;
            }
        } catch (err: unknown) {
            this.error = preparationError(err);
        } finally {
            this.exporting = false;
        }
    }

    openDetail(event: PrepAuditEventItem): void {
        if (!this.showModal) {
            this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            this.previousOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        this.selectedEvent = event;
        this.showModal = true;
        this.copiedId = null;
    }

    closeModal(): void {
        this.showModal = false;
        this.selectedEvent = null;
        this.copiedId = null;
        if (this.previousOverflow !== null) {
            document.body.style.overflow = this.previousOverflow;
            this.previousOverflow = null;
        }
        this.previousFocus?.focus({ preventScroll: true });
        this.previousFocus = null;
    }

    onDialogKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.closeModal(); }
        if (event.key !== 'Tab' || !(event.currentTarget instanceof HTMLElement)) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), summary, [tabindex="0"]'))
            .filter(element => element.getClientRects().length > 0);
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }

    async copyToClipboard(text: string, identifier: string, label = 'Request ID'): Promise<void> {
        if (!text) return;
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(text);
            if (this.destroyed) return;
            this.copiedId = identifier;
            this.copyToast = `${label} copiado.`;
        } catch {
            if (this.destroyed) return;
            this.copyToast = 'No se pudo copiar. Seleccione el dato y cópielo manualmente.';
        }
        clearTimeout(this.copyTimer);
        this.copyTimer = setTimeout(() => { this.copyToast = null; this.copiedId = null; }, 3000);
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        clearTimeout(this.copyTimer);
        this.closeModal();
    }

    formatJson(data: unknown): string {
        if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
            return 'Sin datos técnicos adicionales';
        }
        try {
            return JSON.stringify(data, null, 2);
        } catch {
            return String(data);
        }
    }
}

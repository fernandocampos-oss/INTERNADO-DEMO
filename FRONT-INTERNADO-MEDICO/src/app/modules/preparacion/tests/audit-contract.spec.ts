import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { PreparacionAuditComponent } from '../audit/audit.component';
import { PreparacionSessionService, PrepAuditQueryResult } from '../preparacion-session.service';
import { auditActionLabel, auditObjectLabel, AUDIT_ACTION_LABELS } from '../audit/audit-labels';

describe('Audit HTTP envelope and rendering', () => {
    let fixture: ComponentFixture<PreparacionAuditComponent>;
    let component: PreparacionAuditComponent;
    let http: HttpTestingController;
    let session: PreparacionSessionService;
    const response: PrepAuditQueryResult = {
        data: [{ id: 'event-test', actorId: null, actorNombre: null, actorDni: null,
            rolSnapshot: 'EXPERTO', accion: 'processes.questions.reserve', procesoId: null,
            objetoTipo: 'pregunta', objetoId: null, resultado: 'SUCCESS',
            ocurridoAt: '2026-10-12T16:10:00.000Z', requestId: 'request-test', detalleSeguro: {} }],
        meta: { limit: 25, nextCursor: 'next-page', hasMore: true, requestId: 'request-test' },
    };
    beforeEach(async () => {
        spyOn(PreparacionAuditComponent.prototype, 'ngOnInit');
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, HttpClientTestingModule, RouterTestingModule],
            declarations: [PreparacionAuditComponent], providers: [PreparacionSessionService],
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
        session = TestBed.inject(PreparacionSessionService);
        fixture = TestBed.createComponent(PreparacionAuditComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });
    afterEach(() => { http.verify(); fixture.destroy(); });

    it('omits Todos and blank fields, preserves data/meta and renders real role/result', async () => {
        const pending = component.search();
        const req = http.expectOne('/api/preparacion/v1/audit?limit=25');
        expect(req.request.method).toBe('GET');
        expect(req.request.withCredentials).toBeTrue();
        req.flush(response);
        await pending;
        fixture.detectChanges();
        expect(component.events).toEqual(response.data);
        expect(component.nextCursor).toBe('next-page');
        expect(component.hasMore).toBeTrue();
        expect(fixture.nativeElement.textContent).toContain('EXPERTO');
        expect(fixture.nativeElement.textContent).toContain('Exitoso');
        expect(fixture.nativeElement.querySelector('[title="SUCCESS"]')).not.toBeNull();
        expect(fixture.nativeElement.textContent).not.toContain('No se encontraron eventos');
    });

    it('converts local dates to UTC and exports exactly the same criteria without pagination', async () => {
        component.filterDesde = '2026-10-12T10:00';
        component.filterHasta = '2026-10-12T11:10';
        component.filterActorId = 'actor-uuid';
        component.filterProcesoId = 'process-uuid';
        component.filterRequestId = 'request-uuid';
        component.filterResultado = 'FAILED';
        component.filterRol = 'UNIVERSIDAD';
        component.filterAccion = 'processes.uploads.create';
        const pending = component.search();
        const req = http.expectOne(r => r.url.startsWith('/api/preparacion/v1/audit?'));
        const params = new URL(req.request.url, 'http://test').searchParams;
        expect(params.get('desde')).toBe(new Date(2026, 9, 12, 10, 0).toISOString());
        expect(params.get('hasta')).toBe(new Date(2026, 9, 12, 11, 10).toISOString());
        expect(params.get('resultado')).toBe('FAILED');
        req.flush(response);
        await pending;
        const criteria = component['buildFilterPayload']();
        const exported = session.downloadAuditExport(criteria);
        const exportReq = http.expectOne(r => r.url.startsWith('/api/preparacion/v1/audit/export?'));
        const exportParams = new URL(exportReq.request.url, 'http://test').searchParams;
        params.delete('limit');
        expect(exportParams.toString()).toBe(params.toString());
        expect(exportReq.request.responseType).toBe('blob');
        exportReq.flush(new Blob(['xlsx']), { headers: { 'X-Total-Exported': '1', 'X-Limit-Reached': 'false' } });
        expect((await exported).totalExported).toBe(1);
    });

    it('shows empty state only for a successful empty response', async () => {
        const pending = component.search();
        http.expectOne('/api/preparacion/v1/audit?limit=25').flush({ data: [], meta: { ...response.meta, hasMore: false, nextCursor: null } });
        await pending;
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No se encontraron eventos');
    });

    it('shows HTTP errors without a false empty state, even after dismissing the error', async () => {
        const pending = component.search();
        http.expectOne('/api/preparacion/v1/audit?limit=25').flush({ error: { message: 'Audit unavailable' } }, { status: 500, statusText: 'Error' });
        await pending;
        fixture.detectChanges();
        expect(component.error).toBeTruthy();
        expect(fixture.nativeElement.textContent).not.toContain('No se encontraron eventos');
        component.error = null;
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).not.toContain('No se encontraron eventos');
    });

    it('puts human labels first and preserves unknown codes and object identifiers', () => {
        component.events = [{ ...response.data[0], accion: 'users.read', objetoTipo: 'usuario_aplicacion', objetoId: 'object-uuid' }];
        fixture.detectChanges();
        const table: HTMLElement = fixture.nativeElement.querySelector('table');
        expect(table.textContent).toContain('Consulta de usuarios');
        expect(table.textContent).toContain('users.read');
        expect(table.textContent).toContain('Usuario');
        expect(table.textContent).toContain('usuario_aplicacion');
        expect(table.querySelector('[title="object-uuid"]')).not.toBeNull();
        component.events = [{ ...response.data[0], accion: 'custom.future.action', objetoTipo: 'future_object' }];
        fixture.detectChanges();
        expect(table.textContent).toContain('Acción del sistema');
        expect(table.textContent).toContain('custom.future.action');
        expect(table.textContent).toContain('Objeto del sistema');
        expect(table.textContent).toContain('future_object');
        expect(auditActionLabel('constructor')).toBe('Acción del sistema');
        expect(auditObjectLabel('constructor')).toBe('Objeto del sistema');
        expect(Object.keys(AUDIT_ACTION_LABELS).length).toBeGreaterThan(70);
    });

    it('uses human outcomes while preserving canonical filter values', () => {
        component.events = ['SUCCESS', 'DENIED', 'FAILED'].map((value, i) => ({ ...response.data[0], id: String(i), resultado: component.outcomes[i] }));
        fixture.detectChanges();
        const table: HTMLElement = fixture.nativeElement.querySelector('table');
        for (const label of ['Exitoso', 'Denegado', 'Fallido']) expect(table.textContent).toContain(label);
        const options: HTMLOptionElement[] = Array.from(fixture.nativeElement.querySelectorAll('#filterResultado option'));
        expect(options.map(option => option.value)).toEqual(['', 'SUCCESS', 'DENIED', 'FAILED']);
    });

    for (const count of [1, 25, 50]) {
        it(`shows the loaded count ${count} with correct grammar`, () => {
            component.searchSucceeded = true;
            component.events = Array.from({ length: count }, (_, i) => ({ ...response.data[0], id: String(i) }));
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('.prep-table-count').textContent.trim())
                .toBe(`${count} ${count === 1 ? 'evento cargado' : 'eventos cargados'}`);
        });
    }

    it('keeps seven columns and separates functional and technical filters', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        expect(root.querySelectorAll('.prep-audit-table th').length).toBe(7);
        expect(root.querySelectorAll('.prep-audit-table colgroup col').length).toBe(7);
        expect(root.querySelector('.prep-audit-table-scroll')).not.toBeNull();
        expect(root.querySelectorAll('.prep-audit-filter-grid label').length).toBe(5);
        expect(root.querySelectorAll('.prep-audit-technical-filters label').length).toBe(3);
        for (const label of ['Acción', 'Actor (UUID)', 'ID de Proceso', 'Request ID']) expect(root.textContent).toContain(label);
    });

    it('shows a human summary followed by complete technical detail, restores focus on Escape', () => {
        const event = { ...response.data[0], accion: 'users.read', objetoTipo: 'usuario_aplicacion', actorId: 'actor-uuid', procesoId: 'process-uuid', objetoId: 'object-uuid', detalleSeguro: { cantidad: 2 } };
        component.events = [event];
        fixture.detectChanges();
        const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('tbody td:last-child button');
        trigger.focus();
        trigger.click();
        fixture.detectChanges();
        const dialog: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
        for (const label of ['Resumen del evento', 'Qué ocurrió', 'Quién', 'Cuándo', 'Resultado', 'Objeto afectado', 'Información técnica', 'Acción canónica', 'Request ID', 'Actor UUID', 'ID de Proceso', 'Datos adicionales', 'cantidad', 'object-uuid']) expect(dialog.textContent).toContain(label);
        expect(document.body.style.overflow).toBe('hidden');
        expect(document.activeElement).toBe(dialog.querySelector('button'));
        const buttons = dialog.querySelectorAll('button');
        const last = buttons[buttons.length - 1];
        last.focus();
        last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(dialog.querySelector('button'));
        dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
        expect(document.activeElement).toBe(trigger);
    });

    it('appends a second page from 25 to 50 without replacing existing rows', async () => {
        component.events = Array.from({ length: 25 }, (_, i) => ({ ...response.data[0], id: String(i) }));
        component.nextCursor = 'cursor'; component.hasMore = true;
        const previous = component.events[0];
        const pending = component.loadMore();
        expect(component.loadingMore).toBeTrue();
        expect(component.events.length).toBe(25);
        http.expectOne('/api/preparacion/v1/audit?cursor=cursor&limit=25').flush({
            data: Array.from({ length: 25 }, (_, i) => ({ ...response.data[0], id: String(i + 25) })),
            meta: { ...response.meta, nextCursor: null, hasMore: false },
        });
        await pending;
        fixture.detectChanges();
        expect(component.events.length).toBe(50);
        expect(component.events[0]).toBe(previous);
        expect(component.trackEvent(99, previous)).toBe(previous.id);
        expect(fixture.nativeElement.querySelector('.prep-btn-loadmore')).toBeNull();
    });

    it('copies complete identifiers and dismisses the toast after three seconds', fakeAsync(() => {
        spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
        void component.copyToClipboard('complete-request-identifier', 'request');
        flushMicrotasks();
        fixture.detectChanges();
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith('complete-request-identifier');
        expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toBe('Request ID copiado.');
        tick(3000);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.prep-audit-copy-toast')).toBeNull();
    }));

    it('reports clipboard failure without claiming that copying succeeded', async () => {
        spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('Denied'));
        await component.copyToClipboard('object-id', 'object', 'ID de objeto');
        expect(component.copyToast).toContain('No se pudo copiar');
        expect(component.copiedId).toBeNull();
    });

    it('closes the dialog using either X or the footer button', () => {
        for (const selector of ['.modal-close-btn', '.modal-footer button']) {
            component.openDetail(response.data[0]); fixture.detectChanges();
            fixture.nativeElement.querySelector(selector).click(); fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
        }
    });
});

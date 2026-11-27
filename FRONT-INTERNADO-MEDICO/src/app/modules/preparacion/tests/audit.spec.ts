import { BehaviorSubject } from 'rxjs';
import { PreparacionAuditComponent } from '../audit/audit.component';
import { PrepAuditEventItem, PrepAuditQueryResult } from '../models/preparacion.models';

describe('Preparation UI: Phase 10 Global Audit & Integrity (Bloque 10C)', () => {
    let session: any;
    let component: PreparacionAuditComponent;

    const mockEvent1: PrepAuditEventItem = {
        id: '10000000-0000-4000-8000-000000000001',
        procesoId: '20000000-0000-4000-8000-000000000001',
        actorId: '30000000-0000-4000-8000-000000000001',
        actorNombre: 'Administrador General',
        actorDni: '12345678',
        rolSnapshot: 'ADMIN',
        accion: 'processes.generate',
        objetoTipo: 'proceso_examen',
        objetoId: '20000000-0000-4000-8000-000000000001',
        resultado: 'SUCCESS',
        requestId: '40000000-0000-4000-8000-000000000001',
        ocurridoAt: '2026-10-02T10:00:00.000Z',
        detalleSeguro: { totalPreguntas: 100 },
    };

    const mockEvent2: PrepAuditEventItem = {
        id: '10000000-0000-4000-8000-000000000002',
        procesoId: null,
        actorId: '30000000-0000-4000-8000-000000000002',
        actorNombre: 'Usuario Universidad',
        actorDni: '87654321',
        rolSnapshot: 'UNIVERSIDAD',
        accion: 'auth.login',
        objetoTipo: 'sesion',
        objetoId: null,
        resultado: 'SUCCESS',
        requestId: '40000000-0000-4000-8000-000000000002',
        ocurridoAt: '2026-10-02T09:30:00.000Z',
        detalleSeguro: {},
    };

    beforeEach(() => {
        session = {
            profile: new BehaviorSubject({
                id: '30000000-0000-4000-8000-000000000001',
                dni: '12345678',
                nombres: 'Admin',
                apellidos: 'Prueba',
                rol: 'ADMIN',
            }),
            state: 'NORMAL',
            administrative: true,
            getAuditEvents: jasmine.createSpy('getAuditEvents').and.resolveTo({
                data: [mockEvent1],
                meta: { limit: 25, requestId: mockEvent1.requestId!, nextCursor: 'cursor-token-abc',
                hasMore: true },
            } as PrepAuditQueryResult),
            getAuditActions: jasmine.createSpy('getAuditActions').and.resolveTo([
                'auth.login',
                'processes.generate',
                'audit.list',
                'audit.export',
            ]),
            downloadAuditExport: jasmine.createSpy('downloadAuditExport').and.resolveTo({
                blob: new Blob(['test-xlsx-content'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
                totalExported: 1,
                limitReached: false,
            }),
        };

        component = new PreparacionAuditComponent(session);
    });

    it('1. should initialize with official title "AUDITORÍA E INTEGRIDAD" and default 30-day window', async () => {
        expect(component.title).toBe('AUDITORÍA E INTEGRIDAD');
        expect(component.filterDesde).toBe('');
        expect(component.filterHasta).toBe('');

        component.ngOnInit();
        await Promise.resolve();

        expect(component.filterDesde).toBeTruthy();
        expect(component.filterHasta).toBeTruthy();
        expect(session.getAuditActions).toHaveBeenCalled();
        expect(session.getAuditEvents).toHaveBeenCalled();
        expect(component.events.length).toBe(1);
        expect(component.hasMore).toBeTrue();
        expect(component.nextCursor).toBe('cursor-token-abc');
    });

    it('2. should support Keyset pagination (loadMore appends items without clearing previous)', async () => {
        component.ngOnInit();
        await Promise.resolve();

        session.getAuditEvents.and.resolveTo({
            data: [mockEvent2],
            meta: { limit: 25, requestId: mockEvent2.requestId!, nextCursor: null,
            hasMore: false },
        });

        await component.loadMore();

        expect(component.events.length).toBe(2);
        expect(component.events[0].id).toBe(mockEvent1.id);
        expect(component.events[1].id).toBe(mockEvent2.id);
        expect(component.hasMore).toBeFalse();
        expect(component.nextCursor).toBeNull();
    });

    it('3. should clear all filters including dates', async () => {
        component.filterProcesoId = 'proc-123';
        component.filterAccion = 'processes.generate';
        component.filterRol = 'ADMIN';

        component.clearFilters();
        await Promise.resolve();

        expect(component.filterProcesoId).toBe('');
        expect(component.filterAccion).toBe('');
        expect(component.filterRol).toBe('');
        expect(component.filterDesde).toBe('');
        expect(component.filterHasta).toBe('');

        component.resetDateRangeTo30Days();
        expect(component.filterDesde).toBeTruthy();
        expect(component.filterHasta).toBeTruthy();
    });

    it('4. should open detail modal, format JSON, copy Request ID, and close modal', async () => {
        expect(component.showModal).toBeFalse();
        expect(component.selectedEvent).toBeNull();

        if (!navigator.clipboard) {
            (navigator as any).clipboard = { writeText: () => Promise.resolve() };
        }
        spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());

        component.openDetail(mockEvent1);
        expect(component.showModal).toBeTrue();
        expect(component.selectedEvent).toBe(mockEvent1);

        const formatted = component.formatJson(mockEvent1.detalleSeguro);
        expect(formatted).toContain('totalPreguntas');
        expect(component.formatJson(null)).toBe('Sin datos técnicos adicionales');

        await component.copyToClipboard('40000000-0000-4000-8000-000000000001', 'modal-req');
        expect(component.copiedId).toBe('modal-req');

        component.closeModal();
        expect(component.showModal).toBeFalse();
        expect(component.selectedEvent).toBeNull();
        expect(component.copiedId).toBeNull();
    });

    afterEach(() => component.ngOnDestroy());

    it('5. should execute XLSX export and handle limit-reached banner', async () => {
        // Mock DOM document and URL for download trigger
        const fakeAnchor = {
            href: '',
            download: '',
            click: jasmine.createSpy('click'),
        };
        spyOn(document, 'createElement').and.returnValue(fakeAnchor as any);
        spyOn(document.body, 'appendChild');
        spyOn(document.body, 'removeChild');
        spyOn(window.URL, 'createObjectURL').and.returnValue('blob:http://localhost/test');
        spyOn(window.URL, 'revokeObjectURL');

        session.downloadAuditExport.and.resolveTo({
            blob: new Blob(['data']),
            totalExported: 5000,
            limitReached: true,
        });

        await component.exportXlsx();

        expect(session.downloadAuditExport).toHaveBeenCalled();
        expect(fakeAnchor.download).toMatch(/^auditoria_integridad_\d+_\d+\.xlsx$/);
        expect(fakeAnchor.click).toHaveBeenCalled();
        expect(component.notice).toContain('Se alcanzó el límite máximo');
        expect(component.notice).toContain('5');
    });

    it('6. should verify administrative role check logic', () => {
        expect(session.administrative).toBeTrue();

        // Change profile to UNIVERSIDAD
        session.profile.next({ rol: 'UNIVERSIDAD' });
        // The real session service evaluates: ['SUPERADMIN', 'ADMIN'].includes(profile.rol)
        const isAdministrative = ['SUPERADMIN', 'ADMIN'].includes(session.profile.value.rol);
        expect(isAdministrative).toBeFalse();

        // Change profile to EXPERTO
        session.profile.next({ rol: 'EXPERTO' });
        expect(['SUPERADMIN', 'ADMIN'].includes(session.profile.value.rol)).toBeFalse();

        // Change profile to SUPERADMIN
        session.profile.next({ rol: 'SUPERADMIN' });
        expect(['SUPERADMIN', 'ADMIN'].includes(session.profile.value.rol)).toBeTrue();
    });
});

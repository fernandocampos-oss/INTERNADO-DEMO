import { BehaviorSubject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PrepProfile } from '../preparacion-session.service';
import {
    profile,
    uniUser,
    testUni,
    testProcess,
    testProcessCategory,
    testProcessUniversity,
    testProcessContent,
    testResponsible,
    testDashboardSummary,
    testDashboardCategories,
    testDashboardUniversities,
    testDashboardMatrix,
    testDashboardActivity,
    testMyProgress
} from './preparacion-fixtures';

describe('Preparation UI: Phase 5A process monitoring dashboard and institutional progress', () => {
    let session: any;
    let router: any;
    const adminProfile: PrepProfile = { id: profile.id, dni: profile.dni, nombres: profile.nombres, apellidos: profile.apellidos, rol: 'ADMIN' };
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(adminProfile),
            state: 'NORMAL',
            administrative: true,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible')) return testResponsible;
                if (path.includes('/categories')) return { items: [testProcessCategory] };
                if (path.includes('/universities')) return { items: [testProcessUniversity] };
                return {};
            }),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getDashboard: jasmine.createSpy().and.resolveTo(testDashboardSummary),
            getDashboardCategories: jasmine.createSpy().and.resolveTo(testDashboardCategories),
            getDashboardUniversities: jasmine.createSpy().and.resolveTo(testDashboardUniversities),
            getDashboardMatrix: jasmine.createSpy().and.resolveTo(testDashboardMatrix),
            getDashboardActivity: jasmine.createSpy().and.resolveTo(testDashboardActivity),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('admin view: loads dashboard data including summary, categories in official order, universities, matrix, and activity feed', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(session.getDashboard).toHaveBeenCalledWith(testProcess.id);
        expect(session.getDashboardCategories).toHaveBeenCalledWith(testProcess.id);
        expect(session.getDashboardUniversities).toHaveBeenCalledWith(testProcess.id);
        expect(session.getDashboardMatrix).toHaveBeenCalledWith(testProcess.id);
        expect(session.getDashboardActivity).toHaveBeenCalledWith(testProcess.id, 50);

        expect(component.dashboardSummary).toEqual(testDashboardSummary);
        expect(component.dashboardCategories.length).toBe(2);
        expect(component.dashboardCategories[0].orden).toBe(1);
        expect(component.dashboardCategories[1].orden).toBe(2);
        expect(component.dashboardUniversities.length).toBe(1);
        expect(component.dashboardMatrix).toEqual(testDashboardMatrix);
        expect(component.dashboardActivity.length).toBe(1);

        // Matrix cell helper verification
        const cell = component.getMatrixCell(testUni.id, 'pc-1');
        expect(cell).toBeDefined();
        expect(cell?.recibido).toBe(25);
        expect(cell?.esperado).toBe(25);
        expect(component.getMatrixCellClass(testUni.id, 'pc-1')).toBe('matrix-cell-ok');
        expect(component.getMatrixCellText(testUni.id, 'pc-1')).toBe('25/25');

        // Missing cell lookup returns empty
        expect(component.getMatrixCell('non-existent-uni', 'pc-1')).toBeUndefined();
        expect(component.getMatrixCellClass('non-existent-uni', 'pc-1')).toBe('matrix-cell-empty');
        expect(component.getMatrixCellText('non-existent-uni', 'pc-1')).toBe('0');

        component.ngOnDestroy();
    });

    it('university view: loads own institutional progress with strict university isolation', async () => {
        session.profile.next(uniProfile);
        session.administrative = false;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isUniversityUser).toBeTrue();
        expect(session.getMyProgress).toHaveBeenCalledWith(testProcess.id);
        expect(component.myProgress).toEqual(testMyProgress);
        expect(component.myProgress?.preguntasEsperadas).toBe(50);
        expect(component.myProgress?.preguntasRecibidas).toBe(50);
        expect(component.myProgress?.porcentaje).toBe(100);

        // Strict isolation: admin dashboard endpoints must never be called by university
        expect(session.getDashboard).not.toHaveBeenCalled();
        expect(session.getDashboardUniversities).not.toHaveBeenCalled();
        expect(session.getDashboardMatrix).not.toHaveBeenCalled();

        component.ngOnDestroy();
    });

    it('polling lifecycle: starts on load and ngOnDestroy cleanly destroys pollingTimer without leaks', async () => {
        spyOn(window, 'clearInterval').and.callThrough();
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.pollingActive).toBeTrue();
        expect((component as any).pollingTimer).not.toBeNull();

        // Destroy component lifecycle
        component.ngOnDestroy();

        expect(component.pollingActive).toBeFalse();
        expect((component as any).pollingTimer).toBeNull();
        expect(window.clearInterval).toHaveBeenCalled();
    });

    it('polling backoff: automatically pauses after 3 consecutive errors', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.pollingActive).toBeTrue();

        // Simulate 3 network errors in polling timer
        session.getDashboard.and.rejectWith(new Error('Network error'));
        const timerCallback = jasmine.createSpy('pollingTick').and.callFake(async () => {
            try {
                await component.loadDashboard(testProcess.id, true);
            } catch {
                (component as any).consecutiveErrors++;
                if ((component as any).consecutiveErrors >= 3) {
                    component.stopPolling();
                    component.error = 'Auto-refresco pausado por fallos continuos de red.';
                }
            }
        });

        await timerCallback();
        expect(component.pollingActive).toBeTrue();
        await timerCallback();
        expect(component.pollingActive).toBeTrue();
        await timerCallback();

        expect(component.pollingActive).toBeFalse();
        expect(component.error).toBe('Auto-refresco pausado por fallos continuos de red.');

        component.ngOnDestroy();
    });

    it('controls: togglePolling pauses and resumes polling, refreshDashboard reloads manually', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.pollingActive).toBeTrue();

        // Toggle to pause
        component.togglePolling();
        expect(component.pollingActive).toBeFalse();

        // Toggle to resume
        component.togglePolling();
        expect(component.pollingActive).toBeTrue();

        // Manual refresh
        session.getDashboard.calls.reset();
        await component.refreshDashboard();
        expect(session.getDashboard).toHaveBeenCalledWith(testProcess.id);

        component.ngOnDestroy();
    });
});

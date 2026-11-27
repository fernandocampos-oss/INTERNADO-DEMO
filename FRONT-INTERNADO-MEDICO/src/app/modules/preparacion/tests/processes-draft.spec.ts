import { TestBed, ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import {
    PreparacionProcessesComponent,
    PreparacionProcessComponent
} from '../preparacion-processes.component';
import { PreparacionSessionService, PrepProfile } from '../preparacion-session.service';
import {
    profile,
    uniUser,
    testProcess,
    testProcessCategory,
    testProcessUniversity,
    testProcessContent,
    testCat,
    testUni,
    testContent,
    testCorrectionRequest,
    testDashboardSummary,
    testDashboardCategories,
    testDashboardUniversities,
    testDashboardMatrix,
    testDashboardActivity,
    testMyProgress,
    testCompliance
} from './preparacion-fixtures';

describe('Preparation UI: process administration and configuration (Admin / SuperAdmin)', () => {
    let session: any;
    let router: any;

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(profile),
            state: 'NORMAL',
            administrative: true,
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                const fresh = { ...testProcess, estado: 'BORRADOR' as const, revision: '1' };
                if (path.startsWith('/processes?')) return { items: [{ ...fresh }], nextCursor: null };
                if (path === '/processes/' + testProcess.id && method === 'GET') return { ...fresh };
                if (path.includes('/metadata') && method === 'PATCH') return { ...fresh, revision: '2' };
                if (path.includes('/configuration') && method === 'PUT') return { ...fresh, revision: '2' };
                if (path.includes('/schedule') && method === 'PUT') return { ...fresh, revision: '2' };
                if (path.includes('/categories') && method === 'PUT') return { ...fresh, revision: '2' };
                if (path.includes('/universities') && method === 'PUT') return { ...fresh, revision: '2' };
                if (path.includes('/contents/DECLARACION') && method === 'PUT') return { ...fresh, revision: '2' };
                if (path.includes('/transitions') && method === 'POST') return { ...fresh, revision: '2' };
                if (path.includes('/stage-overrides') && (method === 'POST' || method === 'DELETE')) return { ...fresh, revision: '2' };
                if (path.includes('/categories')) return { items: [{ ...testProcessCategory }] };
                if (path.includes('/universities')) return { items: [{ ...testProcessUniversity }] };
                if (path.includes('/contents/DECLARACION')) return { ...testProcessContent };
                if (path.includes('/categories?')) return { items: [{ ...testCat }] };
                if (path.includes('/universities?')) return { items: [{ ...testUni }] };
                if (path.includes('/contents?')) return { items: [{ ...testContent }] };
                if (path.includes('/versions?')) return { items: [{ ...testContent.ultimaVersion! }] };
                return { ...fresh };
            }),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([testCorrectionRequest]),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo({ ...testCorrectionRequest, estado: 'APROBADA' }),
            getDashboard: jasmine.createSpy().and.resolveTo(testDashboardSummary),
            getDashboardCategories: jasmine.createSpy().and.resolveTo(testDashboardCategories),
            getDashboardUniversities: jasmine.createSpy().and.resolveTo(testDashboardUniversities),
            getDashboardMatrix: jasmine.createSpy().and.resolveTo(testDashboardMatrix),
            getDashboardActivity: jasmine.createSpy().and.resolveTo(testDashboardActivity),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress)
        };
    });

    it('lists processes with year and state filters', async () => {
        const component = new PreparacionProcessesComponent(session);
        component.anioFilter = 2026;
        component.estadoFilter = 'BORRADOR';
        await component.load();
        expect(session.request).toHaveBeenCalledWith('GET', '/processes?limit=20&anio=2026&estado=BORRADOR');
        expect(component.processes.length).toBe(1);
    });

    it('creates process in BORRADOR and navigates to detail', async () => {
        const route = { snapshot: { data: { creating: true }, paramMap: { get: () => null } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        component.ngOnInit();
        component.nombre = 'Examen Nacional 2026';
        component.anio = 2026;
        await component.createProcess();
        expect(session.request).toHaveBeenCalledWith('POST', '/processes', { nombre: 'Examen Nacional 2026', anio: 2026 });
        expect(router.navigate).toHaveBeenCalledWith(['/preparacion/processes', testProcess.id]);
    });

    it('updates process metadata with If-Match revision', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.nombre = 'Nombre Modificado';
        component.anio = 2027;
        await component.saveMetadata();
        expect(session.request).toHaveBeenCalledWith(
            'PATCH',
            '/processes/' + testProcess.id + '/metadata',
            { nombre: 'Nombre Modificado', anio: 2027 },
            '1'
        );
        expect(component.notice).toContain('Metadatos guardados con éxito');
    });

    it('saves structural configuration in BORRADOR, blocks editing when frozen', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();
        expect(component.isConfigFrozen).toBeFalse();

        component.totalPreguntas = 120;
        component.numeroAlternativas = 5;
        component.modo = 'B';
        component.zonaHoraria = 'America/Lima';
        await component.saveConfiguration();
        expect(session.request).toHaveBeenCalledWith(
            'PUT',
            '/processes/' + testProcess.id + '/configuration',
            { totalPreguntas: 120, numeroAlternativas: 5, modo: 'B', zonaHoraria: 'America/Lima' },
            '1'
        );

        // When state is advanced outside BORRADOR, config is frozen
        component.process = { ...component.process!, estado: 'RECEPCION_PREGUNTAS' };
        expect(component.isConfigFrozen).toBeTrue();
    });

    it('detects quota mismatch and manages ordered categories with If-Match', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        // Total questions = 100, category cuota = 100 -> quotaDifference = 0
        expect(component.totalCuotasExamen).toBe(100);
        expect(component.quotaDifference).toBe(0);

        // Change quota so sum differs
        component.processCategories[0].cuotaExamen = 80;
        expect(component.totalCuotasExamen).toBe(80);
        expect(component.quotaDifference).toBe(-20);

        // Add second category
        component.masterCategories = [testCat, { ...testCat, id: 'cat-2', codigo: 'PEDIATRIA', nombre: 'Pediatría' }];
        component.selectedCategoryToAdd = 'cat-2';
        component.addCategory();
        expect(component.processCategories.length).toBe(2);
        expect(component.processCategories[1].orden).toBe(2);

        // Reorder categories
        component.moveCategory(1, -1);
        expect(component.processCategories[0].categoriaId).toBe('cat-2');
        expect(component.processCategories[0].orden).toBe(1);

        await component.saveCategories();
        expect(session.request).toHaveBeenCalledWith(
            'PUT',
            '/processes/' + testProcess.id + '/categories',
            jasmine.objectContaining({
                categorias: jasmine.arrayContaining([
                    jasmine.objectContaining({ categoriaId: 'cat-2', orden: 1 })
                ])
            }),
            '1'
        );
    });

    it('binds declaration version in BORRADOR with If-Match', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedVersionIdToBind = testContent.ultimaVersion!.id;
        await component.bindDeclaration();
        expect(session.request).toHaveBeenCalledWith(
            'PUT',
            '/processes/' + testProcess.id + '/contents/DECLARACION',
            { versionId: testContent.ultimaVersion!.id },
            '1'
        );
        expect(component.notice).toContain('Declaración Jurada vinculada al proceso');
    });

    it('executes state transition and handles PRECONDITION_FAILED error', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();
        expect(component.nextState).toBe('RECEPCION_PREGUNTAS');

        component.transitionMotivo = 'Inicio de recepción';
        await component.executeTransition('RECEPCION_PREGUNTAS');
        expect(session.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/transitions',
            { destino: 'RECEPCION_PREGUNTAS', motivo: 'Inicio de recepción' },
            '1'
        );

        // Precondition failure error display
        session.request.and.callFake(async (method: string) => {
            if (method === 'POST') throw new HttpErrorResponse({ status: 409, error: { error: { code: 'PRECONDITION_FAILED' } } });
            return testProcess;
        });
        await component.executeTransition('RECEPCION_PREGUNTAS');
        expect(component.error).toContain('condiciones previas requeridas');
    });

    it('applies and cancels emergency stage override', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.overrideEtapa = 'RECEPCION';
        component.overrideAccion = 'ABRIR';
        component.overrideMotivo = 'Apertura extraordinaria por 24 horas';
        await component.applyOverride();
        expect(session.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/stage-overrides',
            { etapa: 'RECEPCION', accion: 'ABRIR', motivo: 'Apertura extraordinaria por 24 horas' },
            '1'
        );

        await component.removeOverride('override-123');
        expect(session.request).toHaveBeenCalledWith(
            'DELETE',
            '/processes/' + testProcess.id + '/stage-overrides/override-123',
            undefined,
            '1'
        );
    });

    it('monitors university compliance for admin view', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.includes('/compliance')) return testCompliance;
            return testProcess;
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        component.process = testProcess;
        component.selectedUniForCompliance = testUni.id;
        await component.loadAdminCompliance();
        expect(component.adminCompliance).toEqual(testCompliance);
    });
});

describe('PreparacionProcessesComponent - DOM Layout & UI Interactions', () => {
    let fixture: ComponentFixture<PreparacionProcessesComponent>;
    let component: PreparacionProcessesComponent;
    let session: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    const mockProcesses = [
        {
            ...testProcess,
            id: 'proc-1',
            anio: 2026,
            nombre: 'Examen Nacional de Internado Médico 2026',
            estado: 'RECEPCION_PREGUNTAS' as const,
            totalPreguntas: 100,
            numeroAlternativas: 5,
            modo: 'A' as const
        },
        {
            ...testProcess,
            id: 'proc-2',
            anio: 2025,
            nombre: 'Examen Nacional de Internado Médico 2025',
            estado: 'CERRADO' as const,
            totalPreguntas: null,
            numeroAlternativas: null,
            modo: 'A' as const
        }
    ];

    beforeEach(async () => {
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path.startsWith('/processes?')) {
                    return { items: mockProcesses, nextCursor: null };
                }
                return { items: [], nextCursor: null };
            })
        };

        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule],
            declarations: [PreparacionProcessesComponent],
            providers: [
                { provide: PreparacionSessionService, useValue: session }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(PreparacionProcessesComponent);
        component = fixture.componentInstance;
        await component.load();
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('A. Filter inputs and labels are present in DOM with accessible association', () => {
        const anioInput = fixture.debugElement.query(By.css('input#prep-filter-anio'));
        const anioLabel = fixture.debugElement.query(By.css('label[for="prep-filter-anio"]'));
        expect(anioInput).not.toBeNull();
        expect(anioLabel).not.toBeNull();
        expect(anioLabel.nativeElement.textContent.trim()).toBe('Año');

        const estadoSelect = fixture.debugElement.query(By.css('select#prep-filter-estado'));
        const estadoLabel = fixture.debugElement.query(By.css('label[for="prep-filter-estado"]'));
        expect(estadoSelect).not.toBeNull();
        expect(estadoLabel).not.toBeNull();
        expect(estadoLabel.nativeElement.textContent.trim()).toBe('Estado');

        const submitBtn = fixture.debugElement.query(By.css('button.prep-btn-consultar'));
        expect(submitBtn).not.toBeNull();
        expect(submitBtn.nativeElement.textContent.trim()).toBe('Consultar');
    });

    it('B. Submitting filter form invokes load() with specified query parameters', async () => {
        component.anioFilter = 2026;
        component.estadoFilter = 'RECEPCION_PREGUNTAS';
        fixture.detectChanges();

        const submitBtn = fixture.debugElement.query(By.css('button.prep-btn-consultar'));
        submitBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(session.request).toHaveBeenCalledWith('GET', jasmine.stringMatching(/anio=2026/));
        expect(session.request).toHaveBeenCalledWith('GET', jasmine.stringMatching(/estado=RECEPCION_PREGUNTAS/));
    });

    it('C. Table renders processes with aligned columns and middle-dot separated configuration', () => {
        const rows = fixture.debugElement.queryAll(By.css('.prep-processes-table tbody tr'));
        expect(rows.length).toBe(2);

        // Row 1: Configured process
        const row1 = rows[0];
        const anioCell = row1.query(By.css('td.col-anio'));
        expect(anioCell.nativeElement.textContent.trim()).toBe('2026');

        const denominacionCell = row1.query(By.css('td.col-denominacion'));
        expect(denominacionCell.nativeElement.textContent.trim()).toBe('Examen Nacional de Internado Médico 2026');

        const configCell = row1.query(By.css('td.col-configuracion'));
        const configText = configCell.nativeElement.textContent;
        expect(configText).toContain('100 preguntas');
        expect(configText).toContain('5 alternativas');
        expect(configText).toContain('Modo A');
        expect(configText).toContain('·');

        // Row 2: Unconfigured process
        const row2 = rows[1];
        const configEmptyCell = row2.query(By.css('td.col-configuracion'));
        expect(configEmptyCell.nativeElement.textContent.trim()).toBe('Sin configurar');
    });

    it('D. Action link for role UNIVERSIDAD displays "Ver proceso institucional" and points to process detail', () => {
        const actionLink = fixture.debugElement.query(By.css('.prep-processes-table tbody tr td.col-accion a'));
        expect(actionLink).not.toBeNull();
        expect(actionLink.nativeElement.textContent.trim()).toBe('Ver proceso institucional');
        expect(actionLink.attributes['href']).toContain('proc-1');
    });

    it('E. Preserves role permissions: UNIVERSIDAD does not see "Crear nuevo proceso" while ADMIN does', async () => {
        // UNIVERSIDAD view:
        expect(component.session.administrative).toBeFalse();
        let createBtn = fixture.debugElement.query(By.css('.prep-hero-new-btn'));
        expect(createBtn).toBeNull();

        // Switch to ADMIN session:
        session.administrative = true;
        session.profile.next({ ...profile, rol: 'ADMIN' });
        fixture.detectChanges();
        await fixture.whenStable();

        createBtn = fixture.debugElement.query(By.css('.prep-hero-new-btn'));
        expect(createBtn).not.toBeNull();
        expect(createBtn.nativeElement.textContent.trim()).toBe('Crear nuevo proceso');

        const actionLink = fixture.debugElement.query(By.css('.prep-processes-table tbody tr td.col-accion a'));
        expect(actionLink.nativeElement.textContent.trim()).toBe('Consultar / gestionar');
    });

    describe('Filtro Año and Estado strict validation and behavior', () => {
        let anioInputEl: HTMLInputElement;

        beforeEach(() => {
            const anioDebug = fixture.debugElement.query(By.css('input#prep-filter-anio'));
            anioInputEl = anioDebug.nativeElement;
        });

        it('1. permite "2026" as a valid year', () => {
            anioInputEl.value = '2026';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBe('2026');
            expect(anioInputEl.value).toBe('2026');
        });

        it('2. no conserva letras in input', () => {
            anioInputEl.value = '20a2';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBe('202');
            expect(anioInputEl.value).toBe('202');

            anioInputEl.value = 'abcd';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBeNull();
            expect(anioInputEl.value).toBe('');
        });

        it('3. no conserva punto decimal in input', () => {
            anioInputEl.value = '20.2';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBe('202');
            expect(anioInputEl.value).toBe('202');

            anioInputEl.value = '20,2';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBe('202');
            expect(anioInputEl.value).toBe('202');
        });

        it('4. no conserva signos + / - and blocks them on keydown', () => {
            const plusEvt = new KeyboardEvent('keydown', { key: '+' });
            spyOn(plusEvt, 'preventDefault');
            component.onAnioKeyDown(plusEvt);
            expect(plusEvt.preventDefault).toHaveBeenCalled();

            const minusEvt = new KeyboardEvent('keydown', { key: '-' });
            spyOn(minusEvt, 'preventDefault');
            component.onAnioKeyDown(minusEvt);
            expect(minusEvt.preventDefault).toHaveBeenCalled();

            anioInputEl.value = '-2026';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBe('2026');
            expect(anioInputEl.value).toBe('2026');
        });

        it('5. no permite más de 4 dígitos', () => {
            anioInputEl.value = '20261';
            anioInputEl.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(component.anioFilter).toBe('2026');
            expect(anioInputEl.value).toBe('2026');
        });

        it('6. sanitiza valores pegados', () => {
            const pasteEvent = new Event('paste') as any;
            pasteEvent.clipboardData = {
                getData: () => '20a2'
            };
            pasteEvent.preventDefault = jasmine.createSpy('preventDefault');
            Object.defineProperty(pasteEvent, 'target', { value: anioInputEl, writable: false });

            component.onAnioPaste(pasteEvent);
            expect(pasteEvent.preventDefault).toHaveBeenCalled();
            expect(component.anioFilter).toBe('202');
            expect(anioInputEl.value).toBe('202');
        });

        it('7. Año vacío sigue siendo válido como filtro opcional', async () => {
            component.anioFilter = null;
            component.estadoFilter = '';
            await component.load();

            expect(session.request).toHaveBeenCalledWith('GET', '/processes?limit=20');
        });

        it('8. Consultar sigue funcionando', async () => {
            session.request.calls.reset();
            const form = fixture.debugElement.query(By.css('form.prep-filter-form'));
            form.triggerEventHandler('ngSubmit', null);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(session.request).toHaveBeenCalledWith('GET', jasmine.stringMatching(/\/processes\?limit=20/));
        });

        it('9. Estado sigue funcionando independientemente', async () => {
            component.anioFilter = null;
            component.estadoFilter = 'SELECCION_EXPERTOS';
            await component.load();

            expect(session.request).toHaveBeenCalledWith('GET', '/processes?limit=20&estado=SELECCION_EXPERTOS');
        });

        it('10. combinación Año + Estado sigue funcionando', async () => {
            component.anioFilter = '2026';
            component.estadoFilter = 'BORRADOR';
            await component.load();

            expect(session.request).toHaveBeenCalledWith('GET', '/processes?limit=20&anio=2026&estado=BORRADOR');
        });
    });
});

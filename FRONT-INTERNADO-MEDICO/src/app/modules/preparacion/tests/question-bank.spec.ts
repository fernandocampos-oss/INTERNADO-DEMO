import { TestBed, ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { MessageService } from 'primeng/api';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import {
    PreparacionSessionService,
    PrepProfile,
    PrepBankQuestion,
    PrepBankListResult
} from '../preparacion-session.service';
import {
    profile,
    user,
    uniUser,
    testUni,
    testCat,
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
    testMyProgress,
    testSelectionProgress,
    testMySelection
} from './preparacion-fixtures';

describe('Preparation UI: Phase 5B unified question bank and role-based access', () => {
    let session: any;
    let router: any;
    let messageService: any;
    const adminProfile: PrepProfile = { id: profile.id, dni: profile.dni, nombres: profile.nombres, apellidos: profile.apellidos, rol: 'ADMIN' };
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };
    const expertProfile: PrepProfile = { id: user.id, dni: user.dni, nombres: user.nombres, apellidos: user.apellidos, rol: 'EXPERTO' };

    const testBankQuestion: PrepBankQuestion = {
        id: '70000000-0000-4000-8000-000000000001',
        preguntaVersionId: '71000000-0000-4000-8000-000000000001',
        codigoOriginal: 'Q-001',
        categoria: {
            id: testCat.id,
            codigo: 'CIRUGIA_GENERAL',
            nombre: 'Cirugía General',
            orden: 1
        },
        enunciado: '¿Cuál es el antibiótico de primera línea en apendicitis aguda no complicada?',
        alternativas: [
            { posicion: 1, texto: 'Ciprofloxacino más Metronidazol' },
            { posicion: 2, texto: 'Amoxicilina' },
            { posicion: 3, texto: 'Vancomicina' },
            { posicion: 4, texto: 'Azitromicina' },
            { posicion: 5, texto: 'Claritromicina' }
        ],
        universidad: {
            id: testUni.id,
            codigo: testUni.codigo,
            nombre: testUni.nombre
        },
        numeroVersion: 1,
        createdAt: '2026-09-28T12:00:00.000Z'
    };

    const testBankResult: PrepBankListResult = {
        resumen: {
            totalVigente: 1,
            porCategoria: [
                {
                    categoriaId: testCat.id,
                    codigo: 'CIRUGIA_GENERAL',
                    nombre: 'Cirugía General',
                    orden: 1,
                    total: 1
                }
            ]
        },
        items: [testBankQuestion],
        pagination: {
            total: 1,
            limit: 20,
            offset: 0,
            hasMore: false,
            nextCursor: null
        }
    };

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        messageService = { add: jasmine.createSpy('add') };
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
            getQuestionBank: jasmine.createSpy().and.resolveTo(testBankResult),
            getQuestionDetail: jasmine.createSpy().and.resolveTo(testBankQuestion),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('session service: getQuestionBank and getQuestionDetail construct correct endpoints and query parameters', async () => {
        const service = new PreparacionSessionService({ handle: () => {} } as any, {} as any);
        spyOn(service, 'request').and.callFake(async (method: string, path: string) => {
            if (path.includes(testBankQuestion.id)) return testBankQuestion as any;
            return testBankResult as any;
        });

        const result = await service.getQuestionBank(testProcess.id, { limit: 10, offset: 20, categoriaId: testCat.id });

        expect(service.request).toHaveBeenCalledWith(
            'GET',
            '/processes/' + testProcess.id + '/questions?limit=10&offset=20&categoriaId=' + testCat.id
        );
        expect(result).toEqual(testBankResult);

        const detail = await service.getQuestionDetail(testProcess.id, testBankQuestion.id);
        expect(service.request).toHaveBeenCalledWith(
            'GET',
            '/processes/' + testProcess.id + '/questions/' + testBankQuestion.id
        );
        expect(detail).toEqual(testBankQuestion);
    });

    it('admin view: automatically loads question bank and renders category KPI summaries in official order', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.canViewBank).toBeTrue();
        expect(session.getQuestionBank).toHaveBeenCalledWith(testProcess.id, {
            limit: 20,
            offset: 0,
            categoriaId: undefined,
            universidadId: undefined
        });
        expect(component.bankQuestions.length).toBe(1);
        expect(component.bankResumen).toEqual(testBankResult.resumen);
        expect(component.bankPagination).toEqual(testBankResult.pagination);
        expect(component.bankResumen?.porCategoria.length).toBe(1);
        expect(component.bankResumen?.porCategoria[0].codigo).toBe('CIRUGIA_GENERAL');

        component.ngOnDestroy();
    });

    it('university view: blocks bank access for university users to preserve strict confidentiality and custody', async () => {
        session.profile.next(uniProfile);
        session.administrative = false;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isUniversityUser).toBeTrue();
        expect(component.canViewBank).toBeFalse();
        expect(session.getQuestionBank).not.toHaveBeenCalled();

        component.ngOnDestroy();
    });

    it('expert view: blocks bank access during RECEPCION_PREGUNTAS (stage not active)', async () => {
        session.profile.next(expertProfile);
        session.administrative = false;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isExpertUser).toBeTrue();
        expect(component.canViewBank).toBeFalse();
        expect(session.getQuestionBank).not.toHaveBeenCalled();

        component.ngOnDestroy();
    });

    it('expert view: enables bank access in SELECCION_EXPERTOS with real origin university visible and ZERO solution exposure', async () => {
        session.profile.next(expertProfile);
        session.administrative = false;
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'SELECCION_EXPERTOS' };
            return {};
        });

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isExpertUser).toBeTrue();
        expect(component.canViewBank).toBeTrue();
        expect(session.getQuestionBank).toHaveBeenCalledWith(testProcess.id, jasmine.any(Object));

        // Real origin university is visible (decision F17 & OPCION B)
        expect(component.bankQuestions[0].universidad.nombre).toBe('Universidad Nacional Mayor de San Marcos');

        // Zero solution exposure
        const alternativas = component.bankQuestions[0].alternativas;
        expect(alternativas.length).toBe(5);
        alternativas.forEach((alt: any) => {
            expect(alt.esCorrecta).toBeUndefined();
            expect(alt.solucion).toBeUndefined();
            expect(alt.correcta).toBeUndefined();
            expect(alt.clave).toBeUndefined();
        });

        component.ngOnDestroy();
    });

    it('detail modal: opens question detail without solutions and closes cleanly', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        await component.openQuestionDetail(testBankQuestion);
        expect(session.getQuestionDetail).toHaveBeenCalledWith(testProcess.id, testBankQuestion.id);
        expect(component.selectedBankQuestion).toEqual(testBankQuestion);
        expect(component.selectedBankQuestion?.enunciado).toBe('¿Cuál es el antibiótico de primera línea en apendicitis aguda no complicada?');

        // Close modal
        component.closeQuestionDetail();
        expect(component.selectedBankQuestion).toBeNull();

        component.ngOnDestroy();
    });

    it('pagination: changing page requests offset and updates bankOffset', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        session.getQuestionBank.calls.reset();
        await component.onBankPageChange(20);

        expect(component.bankOffset).toBe(20);
        expect(session.getQuestionBank).toHaveBeenCalledWith(testProcess.id, {
            limit: 20,
            offset: 20,
            categoriaId: undefined,
            universidadId: undefined
        });

        component.ngOnDestroy();
    });
});

describe('Preparation UI DOM: Question Bank balanced category layout and Total summary separation', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    const testBankQuestionSample: PrepBankQuestion = {
        id: '70000000-0000-4000-8000-000000000001',
        preguntaVersionId: '71000000-0000-4000-8000-000000000001',
        codigoOriginal: 'Q-001',
        categoria: {
            id: testCat.id,
            codigo: 'GENERAL',
            nombre: 'Medicina General',
            orden: 1
        },
        enunciado: '¿Cuál es el antibiótico de primera línea en apendicitis aguda no complicada?',
        alternativas: [
            { posicion: 1, texto: 'Ciprofloxacino más Metronidazol' },
            { posicion: 2, texto: 'Amoxicilina' }
        ],
        universidad: {
            id: testUni.id,
            codigo: testUni.codigo,
            nombre: testUni.nombre
        },
        numeroVersion: 1,
        createdAt: '2026-09-28T12:00:00.000Z'
    };

    const test6CategoriesResumen: PrepBankListResult = {
        resumen: {
            totalVigente: 42,
            porCategoria: [
                { categoriaId: 'cat-1', codigo: 'GENERAL', nombre: 'Medicina General', orden: 1, total: 10 },
                { categoriaId: 'cat-2', codigo: 'CUIDADOS_INTEGRALES', nombre: 'Cuidados Integrales', orden: 2, total: 8 },
                { categoriaId: 'cat-3', codigo: 'CIRUGIA', nombre: 'Cirugía', orden: 3, total: 7 },
                { categoriaId: 'cat-4', codigo: 'PEDIATRIA', nombre: 'Pediatría', orden: 4, total: 6 },
                { categoriaId: 'cat-5', codigo: 'GINECOLOGIA', nombre: 'Ginecología y Obstetricia', orden: 5, total: 6 },
                { categoriaId: 'cat-6', codigo: 'PSIQUIATRIA', nombre: 'Psiquiatría', orden: 6, total: 5 }
            ]
        },
        items: [testBankQuestionSample],
        pagination: {
            total: 42,
            limit: 20,
            offset: 0,
            hasMore: true,
            nextCursor: 'cur-2'
        }
    };

    beforeEach(async () => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible')) return testResponsible;
                if (path.includes('/compliance')) return { declaracionAceptada: true, responsableVigente: testResponsible };
                if (path.includes('/users')) return { items: [] };
                return {};
            }),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
            getQuestionBank: jasmine.createSpy().and.resolveTo(test6CategoriesResumen),
            getQuestionDetail: jasmine.createSpy().and.resolveTo(testBankQuestionSample),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };

        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule],
            declarations: [PreparacionProcessComponent],
            providers: [
                { provide: PreparacionSessionService, useValue: session },
                { provide: ActivatedRoute, useValue: { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        await component.load();
        component.stopPolling();
        fixture.detectChanges();
    });

    afterEach(() => {
        component.stopPolling();
        component.ngOnDestroy();
    });

    it('1. renders TOTAL PREGUNTAS VIGENTES in an independent summary card (exactly once)', () => {
        const totalCards = fixture.debugElement.queryAll(By.css('.bank-total-card'));
        expect(totalCards.length).toBe(1);

        const totalLabel = totalCards[0].query(By.css('.bank-total-label')).nativeElement.textContent.trim();
        const totalValue = totalCards[0].query(By.css('.bank-total-value')).nativeElement.textContent.trim();

        expect(totalLabel).toBe('Total Preguntas Vigentes');
        expect(totalValue).toBe('42');
    });

    it('2. renders 6 category KPI cards in the dedicated category grid', () => {
        const grid = fixture.debugElement.query(By.css('.bank-category-grid'));
        expect(grid).not.toBeNull();

        const cards = fixture.debugElement.queryAll(By.css('.bank-category-grid .bank-category-card'));
        expect(cards.length).toBe(6);
    });

    it('3. displays ONLY the human-friendly category name without code, underscore, or (Orden X)', () => {
        const cards = fixture.debugElement.queryAll(By.css('.bank-category-grid .bank-category-card'));
        const expectedNames = [
            'Medicina General',
            'Cuidados Integrales',
            'Cirugía',
            'Pediatría',
            'Ginecología y Obstetricia',
            'Psiquiatría'
        ];

        cards.forEach((card, idx) => {
            const labelText = card.query(By.css('.bank-category-label')).nativeElement.textContent.trim();
            expect(labelText).toBe(expectedNames[idx]);

            // Ensure no technical metadata is exposed
            expect(labelText).not.toContain('(Orden');
            expect(labelText).not.toContain('GENERAL');
            expect(labelText).not.toContain('CUIDADOS_INTEGRALES');
            expect(labelText).not.toContain('CIRUGIA');
            expect(labelText).not.toContain('PEDIATRIA');
            expect(labelText).not.toContain('GINECOLOGIA');
            expect(labelText).not.toContain('PSIQUIATRIA');
            expect(labelText).not.toContain('_');
        });
    });

    it('4. displays all numeric count values centered and clearly visible', () => {
        const cards = fixture.debugElement.queryAll(By.css('.bank-category-grid .bank-category-card'));
        const expectedCounts = ['10', '8', '7', '6', '6', '5'];

        cards.forEach((card, idx) => {
            const valText = card.query(By.css('.kpi-value')).nativeElement.textContent.trim();
            expect(valText).toBe(expectedCounts[idx]);
        });
    });

    it('5. preserves internal code, order, and categoryId in the data model', () => {
        expect(component.bankResumen?.porCategoria.length).toBe(6);
        expect(component.bankResumen?.porCategoria[0].codigo).toBe('GENERAL');
        expect(component.bankResumen?.porCategoria[0].orden).toBe(1);
        expect(component.bankResumen?.porCategoria[1].codigo).toBe('CUIDADOS_INTEGRALES');
        expect(component.bankResumen?.porCategoria[1].orden).toBe(2);
    });

    it('6. category filter dropdown remains intact and functional below the grid', () => {
        const filterLabels = fixture.debugElement.queryAll(By.css('#banco-preguntas-section label'));
        const catFilterLabel = filterLabels.find(l => l.nativeElement.textContent.includes('Filtrar por Categoría'));
        expect(catFilterLabel).toBeDefined();

        const filterSelect = catFilterLabel!.query(By.css('select'));
        expect(filterSelect).not.toBeNull();

        const options = filterSelect.queryAll(By.css('option'));
        expect(options.length).toBeGreaterThan(1);
        expect(options[0].nativeElement.textContent.trim()).toBe('Todas las categorías');
    });

    it('7. adapts dynamically to different category counts (e.g. 2 categories)', () => {
        component.bankResumen = {
            totalVigente: 15,
            porCategoria: [
                { categoriaId: 'cat-1', codigo: 'GENERAL', nombre: 'Medicina General', orden: 1, total: 10 },
                { categoriaId: 'cat-2', codigo: 'CIRUGIA', nombre: 'Cirugía', orden: 2, total: 5 }
            ]
        };
        fixture.detectChanges();

        const cards = fixture.debugElement.queryAll(By.css('.bank-category-grid .bank-category-card'));
        expect(cards.length).toBe(2);
        expect(cards[0].query(By.css('.bank-category-label')).nativeElement.textContent.trim()).toBe('Medicina General');
        expect(cards[1].query(By.css('.bank-category-label')).nativeElement.textContent.trim()).toBe('Cirugía');
    });
});

describe('Preparation UI: Expert Bank view and interaction (Role EXPERTO)', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: any;
    let router: any;
    let messageService: any;
    const expertProfile: PrepProfile = { id: user.id, dni: user.dni, nombres: user.nombres, apellidos: user.apellidos, rol: 'EXPERTO' };

    const testExpertAssignmentsData = {
        procesoId: testProcess.id,
        procesoNombre: 'Examen 2026',
        habilitado: true,
        categorias: [
            { procesoCategoriaId: 'pc-1', categoriaId: 'cat-1', codigo: 'CUIDADOS_INTEGRALES', nombre: 'Cuidados Integrales', orden: 1, cuotaExamen: 5, preguntasDisponibles: 5 },
            { procesoCategoriaId: 'pc-2', categoriaId: 'cat-2', codigo: 'MEDICINA_GENERAL', nombre: 'Medicina General', orden: 2, cuotaExamen: 5, preguntasDisponibles: 5 },
            { procesoCategoriaId: 'pc-3', categoriaId: 'cat-3', codigo: 'CIRUGIA', nombre: 'Cirugía', orden: 3, cuotaExamen: 5, preguntasDisponibles: 5 },
            { procesoCategoriaId: 'pc-4', categoriaId: 'cat-4', codigo: 'PEDIATRIA', nombre: 'Pediatría', orden: 4, cuotaExamen: 5, preguntasDisponibles: 5 }
        ]
    };

    const testGlobal6CategoriesResumen: PrepBankListResult = {
        resumen: {
            totalVigente: 30,
            porCategoria: [
                { categoriaId: 'cat-1', codigo: 'CUIDADOS_INTEGRALES', nombre: 'Cuidados Integrales', orden: 1, total: 5 },
                { categoriaId: 'cat-2', codigo: 'MEDICINA_GENERAL', nombre: 'Medicina General', orden: 2, total: 5 },
                { categoriaId: 'cat-3', codigo: 'CIRUGIA', nombre: 'Cirugía', orden: 3, total: 5 },
                { categoriaId: 'cat-4', codigo: 'PEDIATRIA', nombre: 'Pediatría', orden: 4, total: 5 },
                { categoriaId: 'cat-5', codigo: 'GINECOLOGIA', nombre: 'Ginecología y Obstetricia', orden: 5, total: 5 },
                { categoriaId: 'cat-6', codigo: 'PSIQUIATRIA', nombre: 'Psiquiatría', orden: 6, total: 5 }
            ]
        },
        items: [
            {
                id: 'q-1',
                preguntaVersionId: 'qv-1',
                codigoOriginal: 'CUIDADOS_INTEGRALES-L1-P01',
                categoria: { id: 'cat-1', codigo: 'CUIDADOS_INTEGRALES', nombre: 'Cuidados Integrales', orden: 1 },
                enunciado: 'Paciente varón de 45 años con dolor en fosa iliaca derecha de 12 horas de evolución.',
                alternativas: [
                    { posicion: 1, texto: 'Apendicitis aguda' },
                    { posicion: 2, texto: 'Gastroenteritis' }
                ],
                universidad: { id: testUni.id, codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' },
                numeroVersion: 1,
                createdAt: '2026-09-28T12:00:00.000Z',
                selectionState: 'AVAILABLE'
            },
            {
                id: 'q-2',
                preguntaVersionId: 'qv-2',
                codigoOriginal: 'MEDICINA_GENERAL-L1-P02',
                categoria: { id: 'cat-2', codigo: 'MEDICINA_GENERAL', nombre: 'Medicina General', orden: 2 },
                enunciado: 'Paciente mujer de 60 años con hipertensión arterial grado 2 recién diagnosticada.',
                alternativas: [
                    { posicion: 1, texto: 'Enalapril' },
                    { posicion: 2, texto: 'Losartán' }
                ],
                universidad: { id: testUni.id, codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' },
                numeroVersion: 1,
                createdAt: '2026-09-28T12:00:00.000Z',
                selectionState: 'RESERVED',
                isReservedByMe: true
            },
            {
                id: 'q-3',
                preguntaVersionId: 'qv-3',
                codigoOriginal: 'CIRUGIA-L1-P03',
                categoria: { id: 'cat-3', codigo: 'CIRUGIA', nombre: 'Cirugía', orden: 3 },
                enunciado: 'Criterios de severidad en pancreatitis aguda según Atlanta modificado.',
                alternativas: [
                    { posicion: 1, texto: 'Falla orgánica persistente' },
                    { posicion: 2, texto: 'Leucocitosis aislada' }
                ],
                universidad: { id: testUni.id, codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' },
                numeroVersion: 1,
                createdAt: '2026-09-28T12:00:00.000Z',
                selectionState: 'RESERVED',
                isReservedByMe: false
            },
            {
                id: 'q-4',
                preguntaVersionId: 'qv-4',
                codigoOriginal: 'PEDIATRIA-L1-P04',
                categoria: { id: 'cat-4', codigo: 'PEDIATRIA', nombre: 'Pediatría', orden: 4 },
                enunciado: 'Lactante de 6 meses con fiebre y dificultad respiratoria, sibilancias bilaterales.',
                alternativas: [
                    { posicion: 1, texto: 'Bronquiolitis aguda' },
                    { posicion: 2, texto: 'Neumonía típica' }
                ],
                universidad: { id: testUni.id, codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' },
                numeroVersion: 1,
                createdAt: '2026-09-28T12:00:00.000Z',
                selectionState: 'CONFIRMED',
                isConfirmedByMe: true
            },
            {
                id: 'q-5',
                preguntaVersionId: 'qv-5',
                codigoOriginal: 'PEDIATRIA-L1-P05',
                categoria: { id: 'cat-4', codigo: 'PEDIATRIA', nombre: 'Pediatría', orden: 4 },
                enunciado: 'Tratamiento de elección para la enfermedad de Kawasaki en fase aguda.',
                alternativas: [
                    { posicion: 1, texto: 'Inmunoglobulina IV más AAS' },
                    { posicion: 2, texto: 'Corticoides en bolo' }
                ],
                universidad: { id: testUni.id, codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' },
                numeroVersion: 1,
                createdAt: '2026-09-28T12:00:00.000Z',
                selectionState: 'CONFIRMED',
                isConfirmedByMe: false
            }
        ],
        pagination: {
            total: 20,
            limit: 20,
            offset: 0,
            hasMore: false,
            nextCursor: null
        }
    };

    beforeEach(async () => {
        spyOn(PreparacionProcessComponent.prototype, 'ngOnInit');
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        messageService = { add: jasmine.createSpy('add'), clear: jasmine.createSpy('clear') };
        session = {
            profile: new BehaviorSubject(expertProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(null),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'SELECCION_EXPERTOS' };
                if (path.includes('/categories')) return { items: [] };
                return {};
            }),
            getMyAssignments: jasmine.createSpy().and.resolveTo(testExpertAssignmentsData),
            getSelectionProgress: jasmine.createSpy().and.resolveTo(testSelectionProgress),
            getMySelection: jasmine.createSpy().and.resolveTo(testMySelection),
            getQuestionBank: jasmine.createSpy().and.resolveTo(testGlobal6CategoriesResumen),
            getQuestionDetail: jasmine.createSpy().and.callFake(async (procId: string, qId: string) => {
                return testGlobal6CategoriesResumen.items.find(q => q.id === qId) || testGlobal6CategoriesResumen.items[0];
            }),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };

        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule],
            declarations: [PreparacionProcessComponent],
            providers: [
                { provide: PreparacionSessionService, useValue: session },
                { provide: ActivatedRoute, useValue: { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } },
                { provide: MessageService, useValue: messageService }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        await component.load();
        component.stopPolling();
        fixture.detectChanges();
    });

    afterEach(() => {
        component.stopPolling();
        component.ngOnDestroy();
    });

    it('1. displays contextual title "Banco de Preguntas" for EXPERTO (not "Banco Unificado")', () => {
        expect(component.bankSectionTitle).toBe('Banco de Preguntas');
        const h3 = fixture.debugElement.query(By.css('#banco-preguntas-section h3 span'));
        expect(h3.nativeElement.textContent.trim()).toBe('Banco de Preguntas (20)');
        expect(h3.nativeElement.textContent).not.toContain('Banco Unificado');
    });

    it('2. calculates expertBankTotalVigente using only assigned categories (20, excluding unassigned 10)', () => {
        expect(component.expertBankTotalVigente).toBe(20);
        expect(component.hasExpertCategoryAssignments).toBeTrue();
    });

    it('3. renders title count instead of a summary badge for EXPERTO and does NOT render the global 6 category cards or global total card', () => {
        const globalTotalCards = fixture.debugElement.queryAll(By.css('.bank-total-card'));
        expect(globalTotalCards.length).toBe(0);

        const globalCategoryGrids = fixture.debugElement.queryAll(By.css('.bank-category-grid'));
        expect(globalCategoryGrids.length).toBe(0);

        expect(fixture.debugElement.query(By.css('.expert-bank-summary'))).toBeNull();
        expect(fixture.debugElement.query(By.css('.expert-bank-note'))).toBeNull();
        expect(fixture.debugElement.queryAll(By.css('.prep-expert-bank-filter .prep-select-chevron')).length).toBe(2);
    });

    it('4. shows clean empty state if expert has no category assignments and bankFilterCategories returns empty array', () => {
        component.myExpertAssignments = {
            ...testExpertAssignmentsData,
            categorias: []
        };
        fixture.detectChanges();

        expect(component.hasExpertCategoryAssignments).toBeFalse();
        expect(component.expertBankTotalVigente).toBe(0);
        expect(component.bankFilterCategories).toEqual([]);

        const notice = fixture.debugElement.query(By.css('#banco-preguntas-section .notice-box'));
        expect(notice).not.toBeNull();
        expect(notice.nativeElement.textContent).toContain('No tiene especialidades asignadas en este proceso.');
    });

    it('5. bankFilterCategories filters dropdown options to only assigned categories and displays human names without technical codes', () => {
        expect(component.bankFilterCategories.length).toBe(4);
        const catIds = component.bankFilterCategories.map(c => c.categoriaId);
        expect(catIds).toContain('cat-1');
        expect(catIds).toContain('cat-2');
        expect(catIds).toContain('cat-3');
        expect(catIds).toContain('cat-4');
        expect(catIds).not.toContain('cat-5'); // Ginecología
        expect(catIds).not.toContain('cat-6'); // Psiquiatría

        const catSelect = fixture.debugElement.query(By.css('#banco-preguntas-section select'));
        const options = catSelect.queryAll(By.css('option'));
        expect(options[0].nativeElement.textContent.trim()).toBe('Todas mis especialidades');
        expect(options.length).toBe(5); // 1 default + 4 assigned
        expect(options[1].nativeElement.textContent.trim()).toBe('Cuidados Integrales');
        expect(options[1].nativeElement.textContent).not.toContain('CUIDADOS_INTEGRALES');
    });

    it('6. normalizes bankCategoryFilter to empty string if currently selected category is not in assigned categories', async () => {
        component.bankCategoryFilter = 'cat-5'; // Unassigned Ginecología
        await component.loadQuestionBank();

        expect(component.bankCategoryFilter).toBe('');
    });

    it('7. state filter displays human-friendly labels without technical enum codes', () => {
        const labels = fixture.debugElement.queryAll(By.css('#banco-preguntas-section label'));
        const stateLabel = labels.find(l => l.nativeElement.textContent.includes('Estado'));
        expect(stateLabel).toBeDefined();

        const stateSelect = stateLabel!.query(By.css('select'));
        const stateOptions = stateSelect.queryAll(By.css('option'));
        const optionTexts = stateOptions.map(o => o.nativeElement.textContent.trim());

        expect(optionTexts).toEqual(['Todos los estados', 'Disponibles', 'Reservadas', 'Confirmadas']);
        optionTexts.forEach(txt => {
            expect(txt).not.toContain('(AVAILABLE)');
            expect(txt).not.toContain('(RESERVED)');
            expect(txt).not.toContain('(CONFIRMED)');
        });
    });

    it('8. EXPERTO table renders exactly 4 columns and does NOT render Orden, Universidad, or Versión', () => {
        const ths = fixture.debugElement.queryAll(By.css('#banco-preguntas-section table th'));
        const thTexts = ths.map(th => th.nativeElement.textContent.trim());

        expect(thTexts).toEqual(['Especialidad', 'Enunciado', 'Estado', 'Acciones']);
        expect(thTexts).not.toContain('Orden');
        expect(thTexts).not.toContain('Universidad');
        expect(thTexts).not.toContain('Versión');

        expect(ths[0].nativeElement.classList.contains('col-specialty')).toBeTrue();
        expect(ths[1].nativeElement.classList.contains('col-statement')).toBeTrue();
        expect(ths[2].nativeElement.classList.contains('col-state')).toBeTrue();
        expect(ths[3].nativeElement.classList.contains('col-actions')).toBeTrue();

        const cols = fixture.debugElement.queryAll(By.css('#banco-preguntas-section table colgroup col'));
        expect(cols.length).toBe(4);
        expect(cols[0].nativeElement.style.width).toBe('18%');
        expect(cols[1].nativeElement.style.width).toBe('49%');
        expect(cols[2].nativeElement.style.width).toBe('16%');
        expect(cols[3].nativeElement.style.width).toBe('17%');
    });

    it('9. table rows display original code, human specialty name, multiline statement preview, and correct actions matrix without Confirmar/Liberar in bank', () => {
        const rows = fixture.debugElement.queryAll(By.css('#banco-preguntas-section table tbody tr'));
        expect(rows.length).toBe(5);

        // Row 1: AVAILABLE
        const r1Tds = rows[0].queryAll(By.css('td'));
        expect(r1Tds.length).toBe(4);
        expect(r1Tds[0].nativeElement.classList.contains('col-specialty')).toBeTrue();
        expect(r1Tds[0].nativeElement.textContent.trim()).toBe('Cuidados Integrales');
        expect(r1Tds[0].nativeElement.textContent).not.toContain('CUIDADOS_INTEGRALES —');
        expect(r1Tds[1].nativeElement.classList.contains('col-statement')).toBeTrue();
        expect(r1Tds[1].query(By.css('.expert-bank-statement-preview'))).not.toBeNull();
        expect(r1Tds[1].nativeElement.textContent).toContain(testGlobal6CategoriesResumen.items[0].enunciado);
        expect(r1Tds[2].nativeElement.classList.contains('col-state')).toBeTrue();
        expect(r1Tds[2].nativeElement.textContent.trim()).toContain('Disponible');
        expect(r1Tds[3].nativeElement.classList.contains('col-actions')).toBeTrue();
        const r1Buttons = r1Tds[3].queryAll(By.css('button'));
        const r1BtnTexts = r1Buttons.map(b => b.nativeElement.textContent.trim());
        expect(r1BtnTexts).toEqual(['Detalle', 'Reservar']);

        // Row 2: RESERVED by me -> shows ONLY Detalle in bank (Confirmar and Liberar removed from bank)
        const r2Tds = rows[1].queryAll(By.css('td'));
        expect(r2Tds[2].nativeElement.textContent.trim()).toContain('Reservada por usted');
        const r2Buttons = r2Tds[3].queryAll(By.css('button'));
        const r2BtnTexts = r2Buttons.map(b => b.nativeElement.textContent.trim());
        expect(r2BtnTexts).toEqual(['Detalle']);
        expect(r2BtnTexts).not.toContain('Confirmar');
        expect(r2BtnTexts).not.toContain('Liberar');

        // Row 3: RESERVED by other expert -> shows ONLY Detalle
        const r3Tds = rows[2].queryAll(By.css('td'));
        expect(r3Tds[2].nativeElement.textContent.trim()).toContain('Reservada por otro experto');
        const r3Buttons = r3Tds[3].queryAll(By.css('button'));
        const r3BtnTexts = r3Buttons.map(b => b.nativeElement.textContent.trim());
        expect(r3BtnTexts).toEqual(['Detalle']);
        expect(r3BtnTexts).not.toContain('Confirmar');
        expect(r3BtnTexts).not.toContain('Liberar');
        expect(r3BtnTexts).not.toContain('Reservar');

        // Row 4: CONFIRMED by me -> shows ONLY Detalle
        const r4Tds = rows[3].queryAll(By.css('td'));
        expect(r4Tds[2].nativeElement.textContent.trim()).toContain('Confirmada para el examen (por usted)');
        const r4Buttons = r4Tds[3].queryAll(By.css('button'));
        const r4BtnTexts = r4Buttons.map(b => b.nativeElement.textContent.trim());
        expect(r4BtnTexts).toEqual(['Detalle']);

        // Row 5: CONFIRMED by other expert -> shows ONLY Detalle
        const r5Tds = rows[4].queryAll(By.css('td'));
        expect(r5Tds[2].nativeElement.textContent.trim()).toContain('Confirmada para el examen');
        expect(r5Tds[2].nativeElement.textContent).not.toContain('(por usted)');
        const r5Buttons = r5Tds[3].queryAll(By.css('button'));
        const r5BtnTexts = r5Buttons.map(b => b.nativeElement.textContent.trim());
        expect(r5BtnTexts).toEqual(['Detalle']);
    });

    it('12. Mis Preguntas en Selección retains Confirmar and Liberar buttons for reserved questions', () => {
        const reservedSection = fixture.debugElement.query(By.css('.prep-expert-selection-table'));
        expect(reservedSection).not.toBeNull();
        const buttons = reservedSection.queryAll(By.css('tbody tr button'));
        const btnTexts = buttons.map(b => b.nativeElement.textContent.trim());
        expect(btnTexts).toContain('Confirmar');
        expect(btnTexts).toContain('Liberar');
    });

    it('13. reserving question from bank invokes reserveQuestion and refreshes mySelection with Toast and no notice mutation', async () => {
        session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
        const bankQ = testGlobal6CategoriesResumen.items[0];
        component.notice = 'Aviso anterior';
        await component.reserveQuestion(bankQ);
        expect(session.reserveQuestion).toHaveBeenCalledWith(testProcess.id, bankQ.id);
        expect(session.getMySelection).toHaveBeenCalledWith(testProcess.id);
        expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
            severity: 'success',
            summary: 'Pregunta reservada',
            detail: jasmine.stringMatching(new RegExp(`Pregunta ${bankQ.codigoOriginal} reservada exitosamente`)),
            life: 3000
        }));
        expect(component.notice).toBe('Aviso anterior');
    });

    it('10. inline detail for EXPERTO hides university, version, and confidential pill', async () => {
        await component.openQuestionDetail(testGlobal6CategoriesResumen.items[0]);
        fixture.detectChanges();

        expect(component.showQuestionModal).toBeTrue();
        const modal = fixture.debugElement.query(By.css('.expert-bank-detail-row'));
        expect(fixture.debugElement.query(By.css('.modal-box'))).toBeNull();
        expect(modal).not.toBeNull();

        expect(modal.nativeElement.textContent).toContain('Cuidados Integrales');
        // Redundant internal button is removed; external row button acts as toggle
        expect(modal.queryAll(By.css('button')).length).toBe(0);
        expect(modal.query(By.css('td')).attributes['colspan']).toBe('4');
        // University chip is NOT present for expert
        const uniChip = modal.query(By.css('.pi-building'));
        expect(uniChip).toBeNull();

        // Confidential pill is NOT present for expert
        const confPill = modal.query(By.css('.confidential-pill'));
        expect(confPill).toBeNull();

        // Solutions / correct answers are NOT present
        const alts = component.selectedBankQuestion?.alternativas;
        expect(alts?.length).toBe(2);
        alts?.forEach((alt: any) => {
            expect(alt.esCorrecta).toBeUndefined();
            expect(alt.solucion).toBeUndefined();
            expect(alt.correcta).toBeUndefined();
        });

        component.closeQuestionDetail();
        fixture.detectChanges();
        expect(component.showQuestionModal).toBeFalse();
    });

    it('opens beside its row, toggles, switches and ignores stale responses including close/reopen', async () => {
        const a = testGlobal6CategoriesResumen.items[0];
        const b = testGlobal6CategoriesResumen.items[1];
        let resolveA!: (value: PrepBankQuestion) => void;
        session.getQuestionDetail.and.returnValue(new Promise<PrepBankQuestion>(resolve => resolveA = resolve));
        const pendingA = component.openQuestionDetail(a);
        fixture.detectChanges();
        expect(component.questionDetailLoading).toBeTrue();
        const panel = fixture.debugElement.query(By.css('.expert-bank-detail-row'));
        expect(panel.nativeElement.previousElementSibling.textContent).toContain(a.enunciado.slice(0, 120));
        expect(panel.nativeElement.textContent).toContain('Cargando detalle');
        session.getQuestionDetail.and.resolveTo(b);
        await component.openQuestionDetail(b);
        resolveA(a);
        await pendingA;
        fixture.detectChanges();
        expect(component.selectedBankQuestion?.id).toBe(b.id);
        expect(component.questionDetailLoading).toBeFalse();
        expect(fixture.debugElement.queryAll(By.css('.expert-bank-detail-row')).length).toBe(1);
        expect(fixture.debugElement.query(By.css('.question-statement-box')).nativeElement.textContent).toContain(b.enunciado);
        expect(fixture.debugElement.queryAll(By.css('.expert-bank-detail-row .alternative-item')).length).toBe(b.alternativas.length);
        const calls = session.getQuestionDetail.calls.count();
        await component.openQuestionDetail(b);
        expect(component.selectedBankQuestion).toBeNull();
        expect(session.getQuestionDetail.calls.count()).toBe(calls);
        session.getQuestionDetail.and.returnValue(new Promise<PrepBankQuestion>(resolve => resolveA = resolve));
        const old = component.openQuestionDetail(a);
        component.closeQuestionDetail();
        session.getQuestionDetail.and.resolveTo({ ...a, enunciado: 'Latest detail' });
        await component.openQuestionDetail(a);
        resolveA(a);
        await old;
        expect(component.selectedBankQuestion?.enunciado).toBe('Latest detail');
    });

    it('keeps preliminary content on failure and closes only for explicit bank navigation', async () => {
        const a = testGlobal6CategoriesResumen.items[0];
        session.getQuestionDetail.and.rejectWith(new Error('offline'));
        await component.openQuestionDetail(a);
        fixture.detectChanges();
        expect(component.questionDetailLoading).toBeFalse();
        expect(component.questionDetailError).toBeTrue();
        expect(fixture.debugElement.query(By.css('.expert-bank-detail-row')).nativeElement.textContent).toContain('No se pudo consultar');
        await component.loadQuestionBank();
        expect(component.selectedBankQuestion?.id).toBe(a.id);
        await component.refreshQuestionBank();
        expect(component.selectedBankQuestion).toBeNull();
        await component.openQuestionDetail(a);
        await component.onBankPageChange(0);
        expect(component.selectedBankQuestion).toBeNull();
        for (const index of [0, 1]) {
            await component.openQuestionDetail(a);
            fixture.detectChanges();
            const selects = fixture.debugElement.queryAll(By.css('.prep-expert-bank-filter select'));
            selects[index].nativeElement.dispatchEvent(new Event('change'));
            expect(component.selectedBankQuestion).toBeNull();
        }
    });

    it('updates the title count dynamically and keeps manual refresh separate from internal refresh', async () => {
        component.bankResumen = { ...testGlobal6CategoriesResumen.resumen, porCategoria: [] };
        fixture.detectChanges();
        expect(fixture.debugElement.query(By.css('#banco-preguntas-section h3')).nativeElement.textContent).toContain('(0)');
        await component.openQuestionDetail(testGlobal6CategoriesResumen.items[0]);
        fixture.detectChanges();
        const refresh = fixture.debugElement.query(By.css('#banco-preguntas-section .actions-bar button'));
        refresh.triggerEventHandler('click', {});
        expect(component.selectedBankQuestion).toBeNull();
    });

    for (const role of ['ADMIN', 'SUPERADMIN', 'UNIVERSIDAD'] as const) {
        it('renders inline unified detail row immediately below the selected row for ' + role, async () => {
            session.profile.next({ ...expertProfile, rol: role });
            session.administrative = role !== 'UNIVERSIDAD';
            const q = testGlobal6CategoriesResumen.items[0];
            const q2 = testGlobal6CategoriesResumen.items[1];
            session.getQuestionDetail.and.resolveTo(q);

            // Initially closed
            fixture.detectChanges();
            expect(fixture.debugElement.query(By.css('.prep-unified-bank-detail-row'))).toBeNull();
            expect(fixture.debugElement.query(By.css('.modal-box'))).toBeNull();

            // 1. Click Detalle -> open inline detail
            await component.openQuestionDetail(q);
            fixture.detectChanges();

            expect(component.showQuestionModal).toBeTrue();
            expect(component.selectedBankQuestion?.id).toBe(q.id);
            expect(fixture.debugElement.query(By.css('.modal-box'))).toBeNull();

            const inlineRow = fixture.debugElement.query(By.css('.prep-unified-bank-detail-row'));
            expect(inlineRow).not.toBeNull();
            // It is immediately following the row of question q
            expect(inlineRow.nativeElement.previousElementSibling.getAttribute('data-question-id')).toBe(q.id);

            // Colspan check (8 columns for SELECCION_EXPERTOS / REVISION_EXAMEN, 7 otherwise)
            const expectedColspan = (component.process?.estado === 'SELECCION_EXPERTOS' || component.process?.estado === 'REVISION_EXAMEN') ? '8' : '7';
            expect(inlineRow.query(By.css('td')).attributes['colspan']).toBe(expectedColspan);

            // Content check
            const detailContainer = inlineRow.query(By.css('.prep-unified-bank-detail'));
            expect(detailContainer).not.toBeNull();
            expect(detailContainer.nativeElement.textContent).toContain(q.codigoOriginal);
            expect(detailContainer.nativeElement.textContent).toContain(q.universidad.nombre);
            expect(detailContainer.nativeElement.textContent).toContain(q.enunciado);

            // Button toggle: text 'Cerrar detalle', aria-expanded 'true'
            const actionBtn = fixture.debugElement.query(By.css(`tr[data-question-id="${q.id}"] button`));
            expect(actionBtn.nativeElement.textContent.trim()).toContain('Cerrar detalle');
            expect(actionBtn.attributes['aria-expanded']).toBe('true');
            expect(actionBtn.query(By.css('i.pi-times'))).not.toBeNull();

            // 2. Second click on same row -> closes inline detail
            await component.openQuestionDetail(q);
            fixture.detectChanges();

            expect(component.showQuestionModal).toBeFalse();
            expect(component.selectedBankQuestion).toBeNull();
            expect(fixture.debugElement.query(By.css('.prep-unified-bank-detail-row'))).toBeNull();
            expect(actionBtn.nativeElement.textContent.trim()).toContain('Detalle');
            expect(actionBtn.attributes['aria-expanded']).toBe('false');
            expect(actionBtn.query(By.css('i.pi-eye'))).not.toBeNull();

            // 3. Single open detail: opening B when A is open closes A
            await component.openQuestionDetail(q);
            session.getQuestionDetail.and.resolveTo(q2);
            await component.openQuestionDetail(q2);
            fixture.detectChanges();

            expect(component.selectedBankQuestion?.id).toBe(q2.id);
            const allDetailRows = fixture.debugElement.queryAll(By.css('.prep-unified-bank-detail-row'));
            expect(allDetailRows.length).toBe(1);
            expect(allDetailRows[0].nativeElement.previousElementSibling.getAttribute('data-question-id')).toBe(q2.id);

            // Close for cleanliness
            component.closeQuestionDetail();
            fixture.detectChanges();
        });
    }

    it('shows inline loading and contextual error inside prep-unified-bank-detail-row for non-expert', async () => {
        session.profile.next({ ...expertProfile, rol: 'ADMIN' });
        session.administrative = true;
        const q = testGlobal6CategoriesResumen.items[0];

        // Loading state
        let resolveDetail!: (value: PrepBankQuestion) => void;
        session.getQuestionDetail.and.returnValue(new Promise<PrepBankQuestion>(r => resolveDetail = r));
        const pendingPromise = component.openQuestionDetail(q);
        fixture.detectChanges();

        const loadingRow = fixture.debugElement.query(By.css('.prep-unified-bank-detail-row'));
        expect(loadingRow).not.toBeNull();
        expect(loadingRow.query(By.css('.bank-detail-loading'))).not.toBeNull();
        expect(loadingRow.nativeElement.textContent).toContain('Cargando detalle');

        resolveDetail(q);
        await pendingPromise;
        fixture.detectChanges();
        expect(loadingRow.query(By.css('.bank-detail-loading'))).toBeNull();

        // Error state
        session.getQuestionDetail.and.rejectWith(new Error('Network error'));
        component.closeQuestionDetail();
        await component.openQuestionDetail(q);
        fixture.detectChanges();

        const errorRow = fixture.debugElement.query(By.css('.prep-unified-bank-detail-row'));
        expect(errorRow).not.toBeNull();
        expect(errorRow.query(By.css('.bank-detail-error'))).not.toBeNull();
        expect(errorRow.nativeElement.textContent).toContain('No se pudo consultar el detalle completo');
    });

    it('handles race conditions: earlier delayed response does not overwrite later opened question detail', async () => {
        session.profile.next({ ...expertProfile, rol: 'ADMIN' });
        session.administrative = true;
        const a = testGlobal6CategoriesResumen.items[0];
        const b = testGlobal6CategoriesResumen.items[1];

        let resolveA!: (value: PrepBankQuestion) => void;
        session.getQuestionDetail.and.returnValue(new Promise<PrepBankQuestion>(r => resolveA = r));
        const callA = component.openQuestionDetail(a);

        session.getQuestionDetail.and.resolveTo(b);
        await component.openQuestionDetail(b);

        // A resolves late
        resolveA(a);
        await callA;
        fixture.detectChanges();

        expect(component.selectedBankQuestion?.id).toBe(b.id);
        const rows = fixture.debugElement.queryAll(By.css('.prep-unified-bank-detail-row'));
        expect(rows.length).toBe(1);
        expect(rows[0].nativeElement.previousElementSibling.getAttribute('data-question-id')).toBe(b.id);
    });

    it('11. Refrescar Banco button remains visible and triggers loadQuestionBank', async () => {
        const refreshBtn = fixture.debugElement.query(By.css('#banco-preguntas-section .actions-bar button'));
        expect(refreshBtn).not.toBeNull();
        expect(refreshBtn.nativeElement.textContent.trim()).toContain('Refrescar Banco');

        session.getQuestionBank.calls.reset();
        refreshBtn.nativeElement.click();
        await fixture.whenStable();

        expect(session.getQuestionBank).toHaveBeenCalledWith(testProcess.id, jasmine.any(Object));
    });

    describe('Visual stability: trackBy, Toast migration, and scroll delta compensation', () => {
        it('trackBy functions return stable domain IDs and not array indices', () => {
            const q = { id: 'uuid-q-123' } as PrepBankQuestion;
            expect(component.trackByBankQuestion(0, q)).toBe('uuid-q-123');
            expect(component.trackByBankQuestion(99, q)).toBe('uuid-q-123');

            const item = { seleccionId: 'sel-abc', preguntaId: 'preg-xyz' } as any;
            expect(component.trackBySelectedQuestion(0, item)).toBe('sel-abc');
            expect(component.trackBySelectedQuestion(99, item)).toBe('sel-abc');

            const itemFallback = { seleccionId: '', preguntaId: 'preg-xyz' } as any;
            expect(component.trackBySelectedQuestion(0, itemFallback)).toBe('preg-xyz');

            const cat = { procesoCategoriaId: 'proc-cat-456' } as any;
            expect(component.trackByCategoryAssignment(0, cat)).toBe('proc-cat-456');
            expect(component.trackByCategoryAssignment(99, cat)).toBe('proc-cat-456');
        });

        it('reserveQuestion does not assign to this.notice, does not clear notice prematurely, and invokes notifySuccess/Toast', async () => {
            session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
            const bankQ = testGlobal6CategoriesResumen.items[0];
            component.notice = 'Pre-existing notification';

            await component.reserveQuestion(bankQ);

            expect(component.notice).toBe('Pre-existing notification');
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'success',
                summary: 'Pregunta reservada',
                detail: jasmine.stringMatching(new RegExp(`Pregunta ${bankQ.codigoOriginal} reservada exitosamente`)),
                life: 3000
            }));
        });

        it('confirmReservation does not assign to this.notice, does not clear notice prematurely, and invokes notifySuccess/Toast', async () => {
            session.confirmReservation = jasmine.createSpy().and.resolveTo({ success: true });
            component.notice = 'Pre-existing notification';

            await component.confirmReservation('q-123', 'COD-123');

            expect(component.notice).toBe('Pre-existing notification');
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'success',
                summary: 'Pregunta confirmada',
                detail: 'Pregunta COD-123 confirmada definitivamente para el examen.',
                life: 3000
            }));
        });

        it('releaseReservation does not assign to this.notice, does not clear notice prematurely, and invokes notifySuccess/Toast', async () => {
            session.releaseReservation = jasmine.createSpy().and.resolveTo({ success: true });
            component.notice = 'Pre-existing notification';

            await component.releaseReservation('q-123', 'COD-123');

            expect(component.notice).toBe('Pre-existing notification');
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'info',
                summary: 'Reserva liberada',
                detail: 'Reserva de la pregunta COD-123 liberada exitosamente.',
                life: 3000
            }));
        });

        it('compensates scroll when bank row is pushed down after reservation (oldTop = 500, newTop = 610 -> scrollBy 110)', async () => {
            session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
            const bankQ = testGlobal6CategoriesResumen.items[0];

            let callCount = 0;
            const fakeElement = {
                getBoundingClientRect: () => {
                    callCount++;
                    return { top: callCount === 1 ? 500 : 610, bottom: 650, left: 0, right: 100, width: 100, height: 40 } as DOMRect;
                }
            };
            spyOn(document, 'querySelector').and.callFake((selector: string) => {
                if (selector.includes(bankQ.id)) return fakeElement as any;
                return null;
            });
            const scrollSpy = spyOn(window, 'scrollBy');

            await component.reserveQuestion(bankQ);

            expect(scrollSpy).toHaveBeenCalledWith(0, 110);
        });

        it('does not scroll when delta is zero after reservation (oldTop = 500, newTop = 500)', async () => {
            session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
            const bankQ = testGlobal6CategoriesResumen.items[0];

            const fakeElement = {
                getBoundingClientRect: () => ({ top: 500, bottom: 540, left: 0, right: 100, width: 100, height: 40 } as DOMRect)
            };
            spyOn(document, 'querySelector').and.callFake((selector: string) => {
                if (selector.includes(bankQ.id)) return fakeElement as any;
                return null;
            });
            const scrollSpy = spyOn(window, 'scrollBy');

            await component.reserveQuestion(bankQ);

            expect(scrollSpy).not.toHaveBeenCalled();
        });

        it('does not scroll and does not fail if bank row is not found after refresh', async () => {
            session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
            const bankQ = testGlobal6CategoriesResumen.items[0];

            let callCount = 0;
            spyOn(document, 'querySelector').and.callFake((selector: string) => {
                if (selector.includes(bankQ.id)) {
                    callCount++;
                    if (callCount === 1) {
                        return { getBoundingClientRect: () => ({ top: 500 } as DOMRect) } as any;
                    }
                    return null;
                }
                return null;
            });
            const scrollSpy = spyOn(window, 'scrollBy');

            await component.reserveQuestion(bankQ);

            expect(scrollSpy).not.toHaveBeenCalled();
        });

        it('does not compensate scroll when reserveQuestion fails', async () => {
            session.reserveQuestion = jasmine.createSpy().and.rejectWith({ error: { message: 'Quota exceeded' } });
            const bankQ = testGlobal6CategoriesResumen.items[0];

            const fakeElement = {
                getBoundingClientRect: () => ({ top: 500 } as DOMRect)
            };
            spyOn(document, 'querySelector').and.callFake((selector: string) => {
                if (selector.includes(bankQ.id)) return fakeElement as any;
                return null;
            });
            const scrollSpy = spyOn(window, 'scrollBy');

            await component.reserveQuestion(bankQ);

            expect(scrollSpy).not.toHaveBeenCalled();
            expect(component.error).toBeTruthy();
        });

        it('compensates scroll on confirm and release using #mis-preguntas-seleccion-section anchor only if delta exists', async () => {
            session.confirmReservation = jasmine.createSpy().and.resolveTo({ success: true });
            session.releaseReservation = jasmine.createSpy().and.resolveTo({ success: true });

            // Case A: Confirm with delta
            let confirmCalls = 0;
            const fakeSectionConfirm = {
                getBoundingClientRect: () => {
                    confirmCalls++;
                    return { top: confirmCalls === 1 ? 200 : 255 } as DOMRect;
                }
            };
            spyOn(document, 'querySelector').and.callFake((selector: string) => {
                if (selector === '#mis-preguntas-seleccion-section') return fakeSectionConfirm as any;
                return null;
            });
            const scrollSpy = spyOn(window, 'scrollBy');

            await component.confirmReservation('q-1', 'COD-1');
            expect(scrollSpy).toHaveBeenCalledWith(0, 55);

            // Case B: Release with zero delta
            scrollSpy.calls.reset();
            fakeSectionConfirm.getBoundingClientRect = () => ({ top: 200 } as DOMRect);

            await component.releaseReservation('q-1', 'COD-1');
            expect(scrollSpy).not.toHaveBeenCalled();
        });

        it('DOM elements contain stable data-question-id attributes and mis-preguntas-seleccion-section id', () => {
            fixture.detectChanges();
            const bankRow = fixture.debugElement.query(By.css('#banco-preguntas-section table tbody tr'));
            expect(bankRow.attributes['data-question-id']).toBeTruthy();

            const selectionSection = fixture.debugElement.query(By.css('#mis-preguntas-seleccion-section'));
            expect(selectionSection).not.toBeNull();
        });
    });

    describe('Phase 5B UX refinement: toggle button, internal close removal, toast queue & severity', () => {
        beforeEach(() => {
            messageService.clear = jasmine.createSpy('clear');
        });

        it('toggle button switches icon, text and aria attributes when opened and closed, and contains no internal close button in .expert-bank-detail-row', async () => {
            fixture.detectChanges();
            const bankRows = fixture.debugElement.queryAll(By.css('#banco-preguntas-section table tbody tr[data-question-id]'));
            expect(bankRows.length).toBeGreaterThan(0);
            const firstRow = bankRows[0];
            const q = testGlobal6CategoriesResumen.items[0];

            // 1. Closed state
            expect(component.isQuestionDetailOpen(q)).toBeFalse();
            let detailBtn = firstRow.query(By.css('button'));
            expect(detailBtn.nativeElement.textContent.trim()).toBe('Detalle');
            let icon = detailBtn.query(By.css('i'));
            expect(icon.nativeElement.classList.contains('pi-eye')).toBeTrue();
            expect(icon.nativeElement.classList.contains('pi-times')).toBeFalse();
            expect(detailBtn.attributes['aria-expanded']).toBe('false');
            expect(detailBtn.attributes['aria-label']).toBe('Ver detalle de la pregunta');
            expect(detailBtn.attributes['aria-controls']).toBe('question-detail-' + q.id);

            // 2. Open state via clicking the toggle button
            await component.openQuestionDetail(q);
            fixture.detectChanges();

            expect(component.isQuestionDetailOpen(q)).toBeTrue();
            detailBtn = firstRow.query(By.css('button'));
            expect(detailBtn.nativeElement.textContent.trim()).toBe('Cerrar detalle');
            icon = detailBtn.query(By.css('i'));
            expect(icon.nativeElement.classList.contains('pi-times')).toBeTrue();
            expect(icon.nativeElement.classList.contains('pi-eye')).toBeFalse();
            expect(detailBtn.attributes['aria-expanded']).toBe('true');
            expect(detailBtn.attributes['aria-label']).toBe('Cerrar detalle de la pregunta');
            expect(detailBtn.attributes['aria-controls']).toBe('question-detail-' + q.id);

            // 3. Absence of internal close button in .expert-bank-detail-row
            const detailRow = fixture.debugElement.query(By.css('.expert-bank-detail-row'));
            expect(detailRow).not.toBeNull();
            expect(detailRow.queryAll(By.css('button')).length).toBe(0);
            expect(detailRow.nativeElement.textContent).toContain('Detalle de la pregunta');
            expect(detailRow.nativeElement.textContent).toContain('Cuidados Integrales');

            // 4. Click again to close
            await component.openQuestionDetail(q);
            fixture.detectChanges();

            expect(component.isQuestionDetailOpen(q)).toBeFalse();
            detailBtn = firstRow.query(By.css('button'));
            expect(detailBtn.nativeElement.textContent.trim()).toBe('Detalle');
            icon = detailBtn.query(By.css('i'));
            expect(icon.nativeElement.classList.contains('pi-eye')).toBeTrue();
            expect(icon.nativeElement.classList.contains('pi-times')).toBeFalse();
            expect(detailBtn.attributes['aria-expanded']).toBe('false');
            expect(detailBtn.attributes['aria-label']).toBe('Ver detalle de la pregunta');
            expect(fixture.debugElement.query(By.css('.expert-bank-detail-row'))).toBeNull();
        });

        it('toast duration is 3000ms for reserveQuestion, confirmReservation and releaseReservation', async () => {
            session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
            session.confirmReservation = jasmine.createSpy().and.resolveTo({ success: true });
            session.releaseReservation = jasmine.createSpy().and.resolveTo({ success: true });
            const bankQ = testGlobal6CategoriesResumen.items[0];

            await component.reserveQuestion(bankQ);
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'success',
                life: 3000
            }));

            messageService.add.calls.reset();
            await component.confirmReservation(bankQ.id, bankQ.codigoOriginal);
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'success',
                life: 3000
            }));

            messageService.add.calls.reset();
            await component.releaseReservation(bankQ.id, bankQ.codigoOriginal);
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'info',
                life: 3000
            }));
        });

        it('toast severity is success for reserve and confirm, and info for release', async () => {
            session.reserveQuestion = jasmine.createSpy().and.resolveTo({ id: 'sel-1' });
            session.confirmReservation = jasmine.createSpy().and.resolveTo({ success: true });
            session.releaseReservation = jasmine.createSpy().and.resolveTo({ success: true });
            const bankQ = testGlobal6CategoriesResumen.items[0];

            await component.reserveQuestion(bankQ);
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'success',
                summary: 'Pregunta reservada'
            }));

            messageService.add.calls.reset();
            await component.confirmReservation(bankQ.id, bankQ.codigoOriginal);
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'success',
                summary: 'Pregunta confirmada'
            }));

            messageService.add.calls.reset();
            await component.releaseReservation(bankQ.id, bankQ.codigoOriginal);
            expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
                severity: 'info',
                summary: 'Reserva liberada'
            }));
        });

        it('maintains maximum of 2 active toasts in queue, evicting only the oldest on third toast without calling global clear()', () => {
            component.activeToasts = [];
            component.notifySuccess('Toast 1', 'Detalle 1', 3000);
            expect(component.activeToasts.length).toBe(1);
            expect(component.activeToasts[0].summary).toBe('Toast 1');

            component.notifySuccess('Toast 2', 'Detalle 2', 3000);
            expect(component.activeToasts.length).toBe(2);
            expect(component.activeToasts[0].summary).toBe('Toast 1');
            expect(component.activeToasts[1].summary).toBe('Toast 2');

            // Emit 3rd toast: oldest (Toast 1) is evicted, Toast 2 and Toast 3 remain
            component.notifyInfo('Toast 3', 'Detalle 3', 3000);
            expect(component.activeToasts.length).toBe(2);
            expect(component.activeToasts[0].summary).toBe('Toast 2');
            expect(component.activeToasts[1].summary).toBe('Toast 3');

            // Verify global clear was NOT invoked
            expect(messageService.clear).not.toHaveBeenCalled();
        });

        it('clears active toasts when component is destroyed', () => {
            component.activeToasts = [];
            component.notifySuccess('Toast A', 'Detalle A', 3000);
            expect(component.activeToasts.length).toBe(1);

            component.ngOnDestroy();
            expect(component.activeToasts.length).toBe(0);
        });
    });
});


import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PreparacionSessionService, PrepReviewSummary, PrepReviewReadiness } from '../preparacion-session.service';
import { PrepReviewQuestionItem } from '../models/preparacion.models';
import { adminProfile, testProcess, testReviewQuestionDetail, testReviewObservation } from './preparacion-fixtures';

describe('Review summary and readiness actual HTTP contract', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: PreparacionSessionService;
    let http: HttpTestingController;
    const summary: PrepReviewSummary = {
        procesoId: testProcess.id, etapaActual: 'REVISION_EXAMEN', totalEsperado: 30, totalEfectivo: 30,
        totalSustituciones: 0, totalObservaciones: 0, observacionesAbiertas: 0,
        observacionesResueltas: 0, observacionesDescartadas: 0, listoParaCierre: true,
        categorias: Array.from({ length: 6 }, (_, i) => ({
            procesoCategoriaId: 'category-' + i, categoriaCodigo: i === 0 ? 'CUIDADOS_INTEGRALES' : 'CAT' + i,
            categoriaNombre: i === 0 ? 'Cuidados Integrales' : 'Especialidad ' + i,
            orden: i + 1, cuotaExamen: 5, preguntasEfectivas: 5, preguntasSustituidas: 0,
            observacionesAbiertas: 0, observacionesResueltas: 0, completo: true
        }))
    };
    const readiness: PrepReviewReadiness = {
        listoParaCierre: true, totalEsperado: 30, totalEfectivo: 30, observacionesAbiertas: 0,
        sustitucionesRealizadas: 0, cuotasCompletas: true, bloqueos: [],
        categorias: summary.categorias.map(c => ({
            procesoCategoriaId: c.procesoCategoriaId, categoriaCodigo: c.categoriaCodigo,
            categoriaNombre: c.categoriaNombre, cuota: c.cuotaExamen, efectivas: c.preguntasEfectivas,
            completo: c.completo, observacionesAbiertas: c.observacionesAbiertas
        }))
    };
    beforeEach(async () => {
        spyOn(PreparacionProcessComponent.prototype, 'ngOnInit');
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule, HttpClientTestingModule],
            declarations: [PreparacionProcessComponent], providers: [PreparacionSessionService]
        }).compileComponents();
        session = TestBed.inject(PreparacionSessionService);
        session.profile.next(adminProfile);
        session.state = 'NORMAL';
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        component.initialDetailLoading = false;
        component.process = { ...testProcess, estado: 'REVISION_EXAMEN' };
        component.reviewSummary = summary;
        component.reviewReadiness = readiness;
    });
    afterEach(() => { fixture.destroy(); http.verify(); });
    it('uses the actual summary and readiness envelopes without old fields', fakeAsync(() => {
        void component.loadReviewSummary();
        void component.loadReviewReadiness();
        const base = '/api/preparacion/v1/processes/' + testProcess.id + '/revision/';
        http.expectOne(base + 'resumen').flush({ data: summary, meta: {} });
        http.expectOne(base + 'readiness').flush({ data: readiness, meta: {} });
        flushMicrotasks();
        expect(component.reviewSummary).toEqual(summary);
        expect(component.reviewReadiness).toEqual(readiness);
        expect(component.reviewSummaryLoading).toBeFalse();
        expect(component.reviewReadinessLoading).toBeFalse();
        expect(Object.keys(summary)).not.toContain('cuotaCompleta');
        expect(Object.keys(readiness)).not.toContain('ready');
        expect(Object.keys(readiness)).not.toContain('checks');
    }));
    for (const rol of ['ADMIN', 'SUPERADMIN'] as const) {
        it('renders 30/30 and six complete specialties for ' + rol, () => {
            session.profile.next({ ...adminProfile, rol });
            fixture.detectChanges();
            const root: HTMLElement = fixture.nativeElement;
            expect(root.textContent).toContain('30 / 30');
            expect(root.textContent).toContain('Cuota completa');
            expect(root.textContent).toContain('CUIDADOS_INTEGRALES');
            expect(root.textContent).toContain('Cuidados Integrales');
            expect(root.textContent).toContain('Cuotas completas y sin observaciones pendientes');
            expect(root.textContent).toContain('Condiciones de cierre cumplidas');
            const rows = Array.from(root.querySelectorAll('tr')).filter(r => r.textContent?.includes('0 abiertas') && r.children.length === 7);
            expect(rows.length).toBe(6);
            rows.forEach(r => {
                expect(r.children[5].textContent?.trim()).toBe('Completa');
                expect(r.textContent).not.toContain('Incompleta');
            });
            expect(root.querySelector('.prep-review-blockers')).toBeNull();
        });
    }
    it('shows a quota blocker even with zero observations', () => {
        component.reviewSummary = { ...summary, totalEfectivo: 29, listoParaCierre: false,
            categorias: [{ ...summary.categorias[0], preguntasEfectivas: 4, completo: false }] };
        component.reviewReadiness = { ...readiness, listoParaCierre: false, cuotasCompletas: false,
            totalEfectivo: 29, bloqueos: ['Falta una pregunta en Cuidados Integrales'] };
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        expect(root.textContent).toContain('Cuota pendiente');
        expect(root.textContent).toContain('Incompleta');
        expect(root.textContent).toContain('Existen condiciones pendientes para el cierre');
        expect(root.querySelector('.prep-review-blockers')?.textContent).toContain('Falta una pregunta');
        expect(root.querySelector('.prep-review-readiness')?.textContent).toContain('Pendiente');
    });
    it('shows an observation blocker while quotas remain complete', () => {
        component.reviewSummary = { ...summary, observacionesAbiertas: 1, listoParaCierre: false };
        component.reviewReadiness = { ...readiness, listoParaCierre: false, observacionesAbiertas: 1,
            bloqueos: ['Existe una observacion abierta'] };
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        expect(root.textContent).toContain('Cuota completa');
        expect(root.textContent).toContain('Existen condiciones pendientes para el cierre');
        const rows = root.querySelectorAll('.prep-review-readiness tbody tr');
        expect(rows[0].textContent).toContain('Cumplido');
        expect(rows[1].textContent).toContain('Pendiente');
        expect(root.querySelector('.prep-review-blockers')?.textContent).toContain('observacion abierta');
    });
    it('applies semantic layout classes, wrappers and colgroups to review and readiness tables', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;

        const summaryTable = root.querySelector<HTMLTableElement>('table.prep-review-summary-table');
        expect(summaryTable).toBeTruthy();

        const wrappers = root.querySelectorAll('.prep-review-table-wrapper');
        expect(wrappers.length).toBeGreaterThanOrEqual(2);
        expect(summaryTable?.parentElement?.classList.contains('prep-review-table-wrapper')).toBeTrue();

        const summaryCols = summaryTable?.querySelectorAll('colgroup col');
        expect(summaryCols?.length).toBe(7);
        expect(summaryCols?.[0].classList.contains('col-order')).toBeTrue();
        expect(summaryCols?.[1].classList.contains('col-code')).toBeTrue();
        expect(summaryCols?.[2].classList.contains('col-specialty')).toBeTrue();
        expect(summaryCols?.[3].classList.contains('col-quota-num')).toBeTrue();
        expect(summaryCols?.[4].classList.contains('col-effective-num')).toBeTrue();
        expect(summaryCols?.[5].classList.contains('col-quota-badge')).toBeTrue();
        expect(summaryCols?.[6].classList.contains('col-obs-badge')).toBeTrue();

        const ths = summaryTable?.querySelectorAll('thead th');
        expect(ths?.length).toBe(7);
        expect(ths?.[0].classList.contains('col-order')).toBeTrue();
        expect(ths?.[1].classList.contains('col-code')).toBeTrue();
        expect(ths?.[2].classList.contains('col-specialty')).toBeTrue();
        expect(ths?.[3].classList.contains('col-quota-num')).toBeTrue();
        expect(ths?.[4].classList.contains('col-effective-num')).toBeTrue();
        expect(ths?.[5].classList.contains('col-quota-badge')).toBeTrue();
        expect(ths?.[6].classList.contains('col-obs-badge')).toBeTrue();

        const firstRowCells = summaryTable?.querySelectorAll('tbody tr:first-child td');
        expect(firstRowCells?.length).toBe(7);
        expect(firstRowCells?.[0].classList.contains('col-order')).toBeTrue();
        expect(firstRowCells?.[1].classList.contains('col-code')).toBeTrue();
        expect(firstRowCells?.[2].classList.contains('col-specialty')).toBeTrue();
        expect(firstRowCells?.[3].classList.contains('col-quota-num')).toBeTrue();
        expect(firstRowCells?.[4].classList.contains('col-effective-num')).toBeTrue();
        expect(firstRowCells?.[5].classList.contains('col-quota-badge')).toBeTrue();
        expect(firstRowCells?.[6].classList.contains('col-obs-badge')).toBeTrue();

        const readinessTable = root.querySelector<HTMLTableElement>('table.prep-review-readiness');
        expect(readinessTable).toBeTruthy();
        expect(readinessTable?.parentElement?.classList.contains('prep-review-table-wrapper')).toBeTrue();

        const readinessCols = readinessTable?.querySelectorAll('colgroup col');
        expect(readinessCols?.length).toBe(3);
        expect(readinessCols?.[0].classList.contains('col-req')).toBeTrue();
        expect(readinessCols?.[1].classList.contains('col-status')).toBeTrue();
        expect(readinessCols?.[2].classList.contains('col-detail')).toBeTrue();

        const readinessThs = readinessTable?.querySelectorAll('thead th');
        expect(readinessThs?.length).toBe(3);
        expect(readinessThs?.[0].classList.contains('col-req')).toBeTrue();
        expect(readinessThs?.[1].classList.contains('col-status')).toBeTrue();
        expect(readinessThs?.[2].classList.contains('col-detail')).toBeTrue();

        const readinessCells = readinessTable?.querySelectorAll('tbody tr:first-child td');
        expect(readinessCells?.length).toBe(3);
        expect(readinessCells?.[0].classList.contains('col-req')).toBeTrue();
        expect(readinessCells?.[1].classList.contains('col-status')).toBeTrue();
        expect(readinessCells?.[2].classList.contains('col-detail')).toBeTrue();
    });
    it('renders the closing gate title without CU-24 and institutional note with contextual class', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;

        const gateCard = root.querySelector('.prep-review-readiness')?.closest('.card');
        expect(gateCard).toBeTruthy();

        // 1 & 2: Title is "Compuerta de Cierre de Revisión" and does not contain "CU-24"
        const gateTitle = gateCard?.querySelector('h4');
        expect(gateTitle?.textContent?.trim()).toBe('Compuerta de Cierre de Revisión');
        expect(gateTitle?.textContent).not.toContain('CU-24');

        // 3 & 4: Institutional note with contextual class and text
        const noteEl = gateCard?.querySelector('.prep-review-institutional-note');
        expect(noteEl).toBeTruthy();
        expect(noteEl?.querySelector('.prep-review-institutional-note__icon')?.classList.contains('pi-info-circle')).toBeTrue();
        const noteContent = noteEl?.querySelector('.prep-review-institutional-note__content');
        expect(noteContent).toBeTruthy();
        expect(noteContent?.textContent).toContain('Nota institucional:');
        expect(noteContent?.textContent).toContain('Esta compuerta valida la preparación para el cierre del examen');
        expect(noteContent?.textContent).toContain('El paso a CERRADO y la generación definitiva del cuadernillo corresponden a la etapa subsiguiente.');

        // 5: Requirements table is intact
        const reqTable = gateCard?.querySelector('table.prep-review-readiness');
        expect(reqTable).toBeTruthy();
        const rows = reqTable?.querySelectorAll('tbody tr');
        expect(rows?.length).toBe(2);
        expect(rows?.[0].textContent).toContain('Cuotas completas');
        expect(rows?.[1].textContent).toContain('Sin observaciones abiertas');
    });
});

describe('Review questions actual HTTP contract, filtering, and closure block', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: PreparacionSessionService;
    let http: HttpTestingController;

    const create30Questions = (): PrepReviewQuestionItem[] => {
        return Array.from({ length: 30 }, (_, i) => ({
            id: 'q-rev-' + (i + 1),
            procesoCategoriaId: 'cat-' + ((i % 6) + 1),
            categoriaCodigo: 'CAT_' + ((i % 6) + 1),
            categoriaNombre: 'Especialidad ' + ((i % 6) + 1),
            categoriaOrden: (i % 6) + 1,
            codigoOriginal: 'MED-' + String(i + 1).padStart(3, '0'),
            universidadCodigo: 'UNMSM',
            universidadNombre: 'Universidad Nacional Mayor de San Marcos',
            numeroVersion: 1,
            esReemplazo: i === 0,
            totalObservaciones: i === 1 ? 1 : 0,
            observacionesAbiertas: i === 1 ? 1 : 0,
            tieneObservacionesAbiertas: i === 1
        }));
    };

    beforeEach(async () => {
        spyOn(PreparacionProcessComponent.prototype, 'ngOnInit');
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule, HttpClientTestingModule],
            declarations: [PreparacionProcessComponent],
            providers: [PreparacionSessionService]
        }).compileComponents();
        session = TestBed.inject(PreparacionSessionService);
        session.profile.next(adminProfile);
        session.state = 'NORMAL';
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        component.initialDetailLoading = false;
        component.process = { ...testProcess, estado: 'REVISION_EXAMEN' };
    });

    afterEach(() => {
        fixture.destroy();
        http.verify();
    });

    it('session service: getReviewQuestions receives flat PrepReviewQuestionItem[] array and passes procesoCategoriaId', fakeAsync(() => {
        const questions = create30Questions();
        let result: PrepReviewQuestionItem[] | undefined;
        session.getReviewQuestions(testProcess.id, { procesoCategoriaId: 'cat-1' }).then(res => {
            result = res;
        });
        const req = http.expectOne('/api/preparacion/v1/processes/' + testProcess.id + '/revision/preguntas?procesoCategoriaId=cat-1');
        expect(req.request.method).toBe('GET');
        req.flush({ data: questions, meta: {} });
        flushMicrotasks();

        expect(result).toEqual(questions);
        expect(result?.length).toBe(30);
        expect(result?.[0].id).toBe('q-rev-1');
        expect(result?.[0].categoriaCodigo).toBe('CAT_1');
        expect(result?.[0].categoriaNombre).toBe('Especialidad 1');
    }));

    it('loadReviewQuestions preserves 30 questions directly from array without looking for res.items', fakeAsync(() => {
        const questions = create30Questions();
        void component.loadReviewQuestions();
        const req = http.expectOne('/api/preparacion/v1/processes/' + testProcess.id + '/revision/preguntas');
        req.flush({ data: questions, meta: {} });
        flushMicrotasks();

        expect(component.reviewQuestions.length).toBe(30);
        expect(component.filteredReviewQuestions.length).toBe(30);
        expect(component.reviewQuestionsLoading).toBeFalse();
        expect(component.reviewQuestionsError).toBe('');
    }));

    it('renders 30 questions, displaying categoriaNombre, universidadCodigo and universidadNombre without redundant categoriaCodigo', fakeAsync(() => {
        component.reviewQuestions = create30Questions();
        fixture.detectChanges();

        const root: HTMLElement = fixture.nativeElement;
        const rows = root.querySelectorAll('.prep-review-questions-table tbody tr');
        expect(rows.length).toBe(30);
        expect(root.textContent).toContain('Especialidad 1');
        expect(root.querySelector('.prep-review-questions-table td code')).toBeNull();
        expect(root.textContent).toContain('UNMSM');
        expect(root.textContent).toContain('Universidad Nacional Mayor de San Marcos');
        expect(root.textContent).not.toContain('No se encontraron preguntas con los filtros seleccionados.');
    }));

    it('openReviewQuestionModal and submitSubstitution use q.id instead of preguntaId', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReviewQuestionDetail').and.resolveTo(testReviewQuestionDetail);
        void component.openReviewQuestionModal(item);
        flushMicrotasks();
        expect(session.getReviewQuestionDetail).toHaveBeenCalledWith(testProcess.id, item.id);

        spyOn(session, 'substituteQuestion').and.resolveTo({ sustitucion: { id: 'sust-1' } } as any);
        spyOn(component, 'loadReviewData').and.resolveTo();
        spyOn(component, 'loadQuestionBank').and.resolveTo();
        component.substitutionTargetQuestion = item;
        component.substitutionLinkedObservation = testReviewObservation;
        component.selectedReplacementQuestionId = 'q-rep-99';
        component.substitutionMotivo = 'Test motivo';
        void component.submitSubstitution();
        flushMicrotasks();
        expect(session.substituteQuestion).toHaveBeenCalledWith(testProcess.id, {
            preguntaDescartadaId: item.id,
            preguntaReemplazoId: 'q-rep-99',
            observacionId: testReviewObservation.id,
            motivo: 'Test motivo'
        });
        expect(component.loadReviewData).toHaveBeenCalledWith(testProcess.id);
    }));

    it('observation filter filters correctly: ABIERTAS, SIN_OBSERVACIONES, and TODAS', () => {
        component.reviewQuestions = create30Questions();

        // Filter ABIERTAS
        component.reviewObservationFilter = 'ABIERTAS';
        expect(component.filteredReviewQuestions.length).toBe(1);
        expect(component.filteredReviewQuestions[0].id).toBe('q-rev-2');
        expect(component.filteredReviewQuestions[0].observacionesAbiertas).toBe(1);

        // Filter SIN_OBSERVACIONES
        component.reviewObservationFilter = 'SIN_OBSERVACIONES';
        expect(component.filteredReviewQuestions.length).toBe(29);
        expect(component.filteredReviewQuestions.every(q => q.totalObservaciones === 0)).toBeTrue();

        // Filter TODAS
        component.reviewObservationFilter = '';
        expect(component.filteredReviewQuestions.length).toBe(30);
    });

    it('replacements filter filters correctly with soloReemplazos checkbox', () => {
        component.reviewQuestions = create30Questions();

        component.reviewOnlyReplacements = true;
        expect(component.filteredReviewQuestions.length).toBe(1);
        expect(component.filteredReviewQuestions[0].esReemplazo).toBeTrue();
        expect(component.filteredReviewQuestions[0].id).toBe('q-rev-1');

        component.reviewOnlyReplacements = false;
        expect(component.filteredReviewQuestions.length).toBe(30);
    });

    it('renders checkbox with exact label "Solo preguntas de reemplazo" and class prep-review-checkbox', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        const checkboxContainer = root.querySelector('.prep-review-checkbox');
        expect(checkboxContainer).toBeTruthy();
        expect(checkboxContainer?.textContent?.trim()).toBe('Solo preguntas de reemplazo');
        expect(checkboxContainer?.textContent).not.toContain('(sustituidas)');
    });

    it('separates error state from empty state: shows danger-box on HTTP error without false empty state', fakeAsync(() => {
        void component.loadReviewQuestions();
        const req = http.expectOne('/api/preparacion/v1/processes/' + testProcess.id + '/revision/preguntas');
        req.error(new ProgressEvent('Network error'), { status: 500, statusText: 'Internal Server Error' });
        flushMicrotasks();
        fixture.detectChanges();

        const root: HTMLElement = fixture.nativeElement;
        expect(component.reviewQuestionsError).toBeTruthy();
        expect(root.querySelector('.danger-box')).toBeTruthy();
        expect(root.querySelector('.danger-box')?.textContent).toContain(component.reviewQuestionsError);
        expect(root.querySelector('.warning-box')).toBeNull();
        expect(root.textContent).not.toContain('No se encontraron preguntas con los filtros seleccionados.');
    }));

    it('shows empty state warning-box only when no error and filtered questions is 0', () => {
        component.reviewQuestions = [];
        component.reviewQuestionsLoading = false;
        component.reviewQuestionsError = '';
        fixture.detectChanges();

        const root: HTMLElement = fixture.nativeElement;
        expect(root.querySelector('.warning-box')).toBeTruthy();
        expect(root.querySelector('.warning-box')?.textContent).toContain('No se encontraron preguntas con los filtros seleccionados.');
        expect(root.querySelector('.danger-box')).toBeNull();
    });

    it('renders bottom closure block with "Cierre de la Revisión" and button "Cerrar Revisión", without "Fase 8"', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;

        const closeSection = root.querySelector('.prep-closure-block');
        expect(closeSection).toBeTruthy();
        const heading = closeSection?.querySelector('h4');
        expect(heading?.textContent?.trim()).toBe('Cierre de la Revisión');
        expect(heading?.textContent).not.toContain('Fase 8');

        const desc = closeSection?.querySelector('p');
        expect(desc?.textContent).toContain('Al cerrar la revisión, el conjunto de preguntas quedará congelado');
        expect(desc?.textContent).toContain('Después podrá realizarse la generación definitiva del examen.');

        const btn = closeSection?.querySelector('button');
        expect(btn?.textContent?.trim()).toBe('Cerrar Revisión');
        expect(btn?.textContent).not.toContain('Cerrar Proceso (Cierre Formal)');
    });

    it('renders specialty column with only categoriaNombre and preserves codigoOriginal in CÓDIGO column', () => {
        component.reviewQuestions = create30Questions();
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        const questionsTable = root.querySelector('.prep-review-questions-table');
        expect(questionsTable).toBeTruthy();
        const firstRow = questionsTable!.querySelector('tbody tr');
        expect(firstRow).toBeTruthy();
        const cells = firstRow!.querySelectorAll('td');
        expect(cells[0].textContent?.trim()).toBe('MED-001');
        expect(cells[1].textContent?.trim()).toBe('Especialidad 1');
        expect(cells[1].querySelector('code')).toBeNull();
    });

    it('Ver y Observar: opens modal immediately, fetches flat detail via q.id, and renders without TypeError', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReviewQuestionDetail').and.resolveTo(testReviewQuestionDetail);
        void component.openReviewQuestionModal(item);
        expect(component.showReviewQuestionModal).toBeTrue();
        expect(component.reviewQuestionDetailLoading).toBeTrue();
        flushMicrotasks();
        fixture.detectChanges();

        expect(session.getReviewQuestionDetail).toHaveBeenCalledWith(testProcess.id, item.id);
        expect(component.selectedReviewQuestionDetail).toEqual(testReviewQuestionDetail);
        expect(component.reviewQuestionDetailLoading).toBeFalse();

        const root: HTMLElement = fixture.nativeElement;
        const modal = root.querySelector('.modal-box');
        expect(modal).toBeTruthy();
        expect(modal?.textContent).toContain(testReviewQuestionDetail.categoriaNombre);
        expect(modal?.textContent).toContain(testReviewQuestionDetail.universidadCodigo);
        expect(modal?.textContent).toContain(testReviewQuestionDetail.universidadNombre);
        expect(modal?.textContent).toContain(testReviewQuestionDetail.enunciado);
        expect(modal?.textContent).toContain('Opción 1');
        expect(modal?.textContent).toContain('Opción 2');
        expect(modal?.textContent).toContain('Observación de prueba sobre redacción');
        expect(modal?.textContent).toContain('Resuelto por Admin Principal');
        expect(modal?.textContent).toContain('Se corrigió la ortografía');
    }));

    it('Ver y Observar: shows contextual error within modal when detail fetch fails', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReviewQuestionDetail').and.rejectWith(new Error('Network error'));
        void component.openReviewQuestionModal(item);
        flushMicrotasks();
        fixture.detectChanges();

        expect(component.showReviewQuestionModal).toBeTrue();
        expect(component.reviewQuestionDetailLoading).toBeFalse();
        expect(component.reviewQuestionDetailError).toBe('No se pudo cargar el detalle de la pregunta.');

        const root: HTMLElement = fixture.nativeElement;
        const modal = root.querySelector('.modal-box');
        expect(modal).toBeTruthy();
        expect(modal?.querySelector('.danger-box')?.textContent).toContain('No se pudo cargar el detalle de la pregunta.');
    }));

    it('Sustituir: calls backend route with procesoCategoriaId in path and handles 0 candidates as legitimate empty state', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReplacementCandidates').and.resolveTo([]);
        void component.openSubstitutionModal(item);
        expect(component.showSubstitutionModal).toBeTrue();
        expect(component.replacementCandidatesLoading).toBeTrue();
        flushMicrotasks();
        fixture.detectChanges();

        expect(session.getReplacementCandidates).toHaveBeenCalledWith(testProcess.id, item.procesoCategoriaId);
        expect(component.replacementCandidates).toEqual([]);
        expect(component.substitutionError).toBe('');

        const root: HTMLElement = fixture.nativeElement;
        expect(root.textContent).toContain('No hay preguntas de reemplazo disponibles en el banco para esta especialidad.');
    }));

    it('Sustituir: displays contextual substitutionError when candidate fetch fails', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReplacementCandidates').and.rejectWith(new Error('500 server error'));
        void component.openSubstitutionModal(item);
        flushMicrotasks();
        fixture.detectChanges();

        expect(component.showSubstitutionModal).toBeTrue();
        expect(component.substitutionError).toBe('No se pudieron cargar las preguntas disponibles para reemplazo.');
        expect(component.replacementCandidates.length).toBe(0);

        const root: HTMLElement = fixture.nativeElement;
        expect(root.textContent).toContain('No se pudieron cargar las preguntas disponibles para reemplazo.');
        expect(root.textContent).not.toContain('No hay preguntas de reemplazo disponibles en el banco para esta especialidad.');
    }));

    it('Residual error cleanup: opening modal cleans previous modal errors', fakeAsync(() => {
        component.error = 'El recurso solicitado no fue encontrado.';
        const item = create30Questions()[0];
        spyOn(session, 'getReviewQuestionDetail').and.resolveTo(testReviewQuestionDetail);
        void component.openReviewQuestionModal(item);
        flushMicrotasks();
        expect(component.error).toBe('');

        component.error = 'El recurso solicitado no fue encontrado.';
        spyOn(session, 'getReplacementCandidates').and.resolveTo([]);
        void component.openSubstitutionModal(item);
        flushMicrotasks();
        expect(component.error).toBe('');
    }));

    it('Review modal renders inside .prep-modal-backdrop with role=dialog and aria-modal=true', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReviewQuestionDetail').and.resolveTo(testReviewQuestionDetail);
        const root: HTMLElement = fixture.nativeElement;

        expect(root.querySelector('.prep-modal-backdrop')).toBeNull();
        expect(root.querySelector('.prep-review-question-modal')).toBeNull();

        void component.openReviewQuestionModal(item);
        fixture.detectChanges();

        const backdropLoading = root.querySelector('.prep-modal-backdrop');
        expect(backdropLoading).toBeTruthy();
        expect(backdropLoading?.querySelector('.prep-review-question-modal')).toBeTruthy();
        expect(backdropLoading?.querySelector('.notice-box')?.textContent).toContain('Revelando contenido desencriptado');

        flushMicrotasks();
        fixture.detectChanges();

        const backdrop = root.querySelector('.prep-modal-backdrop');
        expect(backdrop).toBeTruthy();
        const modal = backdrop?.querySelector('.prep-review-question-modal');
        expect(modal).toBeTruthy();
        expect(modal?.getAttribute('role')).toBe('dialog');
        expect(modal?.getAttribute('aria-modal')).toBe('true');
        expect(modal?.querySelector('.prep-modal__header')).toBeTruthy();
        expect(modal?.querySelector('.prep-modal__body')).toBeTruthy();

        component.closeReviewQuestionModal();
        fixture.detectChanges();

        expect(root.querySelector('.prep-modal-backdrop')).toBeNull();
        expect(root.querySelector('.prep-review-question-modal')).toBeNull();
    }));

    it('Substitution modal renders inside .prep-modal-backdrop with role=dialog and aria-modal=true', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReplacementCandidates').and.resolveTo([]);
        const root: HTMLElement = fixture.nativeElement;

        expect(root.querySelector('.prep-modal-backdrop')).toBeNull();
        expect(root.querySelector('.prep-substitution-modal')).toBeNull();

        void component.openSubstitutionModal(item);
        fixture.detectChanges();

        const backdropLoading = root.querySelector('.prep-modal-backdrop');
        expect(backdropLoading).toBeTruthy();
        expect(backdropLoading?.querySelector('.prep-substitution-modal')).toBeTruthy();

        flushMicrotasks();
        fixture.detectChanges();

        const backdrop = root.querySelector('.prep-modal-backdrop');
        expect(backdrop).toBeTruthy();
        const modal = backdrop?.querySelector('.prep-substitution-modal');
        expect(modal).toBeTruthy();
        expect(modal?.getAttribute('role')).toBe('dialog');
        expect(modal?.getAttribute('aria-modal')).toBe('true');
        expect(modal?.querySelector('.prep-modal__header')).toBeTruthy();
        expect(modal?.querySelector('.prep-modal__body')).toBeTruthy();
        expect(modal?.querySelector('.prep-modal__footer')).toBeTruthy();

        component.closeSubstitutionModal();
        fixture.detectChanges();

        expect(root.querySelector('.prep-modal-backdrop')).toBeNull();
        expect(root.querySelector('.prep-substitution-modal')).toBeNull();
    }));

    it('Mutual exclusivity: opening substitution while review modal is open closes review modal so only one modal is visible', fakeAsync(() => {
        const item = create30Questions()[0];
        spyOn(session, 'getReviewQuestionDetail').and.resolveTo(testReviewQuestionDetail);
        spyOn(session, 'getReplacementCandidates').and.resolveTo([]);
        const root: HTMLElement = fixture.nativeElement;

        void component.openReviewQuestionModal(item);
        flushMicrotasks();
        fixture.detectChanges();

        expect(component.showReviewQuestionModal).toBeTrue();
        expect(component.showSubstitutionModal).toBeFalse();
        expect(root.querySelectorAll('.prep-modal-backdrop').length).toBe(1);
        expect(root.querySelector('.prep-review-question-modal')).toBeTruthy();
        expect(root.querySelector('.prep-substitution-modal')).toBeNull();

        void component.openSubstitutionModal(item);
        flushMicrotasks();
        fixture.detectChanges();

        expect(component.showReviewQuestionModal).toBeFalse();
        expect(component.showSubstitutionModal).toBeTrue();
        expect(root.querySelectorAll('.prep-modal-backdrop').length).toBe(1);
        expect(root.querySelector('.prep-review-question-modal')).toBeNull();
        expect(root.querySelector('.prep-substitution-modal')).toBeTruthy();

        component.closeSubstitutionModal();
        fixture.detectChanges();

        expect(component.showReviewQuestionModal).toBeFalse();
        expect(component.showSubstitutionModal).toBeFalse();
        expect(root.querySelectorAll('.prep-modal-backdrop').length).toBe(0);
    }));
});



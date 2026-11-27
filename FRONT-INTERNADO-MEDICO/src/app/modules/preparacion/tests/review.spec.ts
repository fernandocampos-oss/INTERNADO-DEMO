import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import {
    PreparacionSessionService,
    preparationError
} from '../preparacion-session.service';
import {
    testCat,
    testUni,
    testProcess,
    testProcessCategory,
    testProcessUniversity,
    testProcessContent,
    testResponsible,
    testCorrectionRequest,
    testUploadBatch,
    testDashboardSummary,
    testDashboardCategories,
    testDashboardUniversities,
    testDashboardMatrix,
    testDashboardActivity,
    testMyProgress,
    adminProfile,
    testExpert,
    testAvailableExpert,
    testSelectionConfig,
    testMyAssignments,
    testSelectionProgress,
    testMySelection,
    testSelectionDto,
    testReviewSummary,
    testReviewQuestionItem,
    testReviewObservation,
    testReviewQuestionDetail,
    testReplacementCandidate,
    testReviewReadiness
} from './preparacion-fixtures';

describe('Preparation UI: Phase 7 exam review, observations and substitutions', () => {
    let session: any;
    let router: any;

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(adminProfile),
            state: 'NORMAL',
            administrative: true,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(null),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'REVISION_EXAMEN' };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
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
            getQuestionBank: jasmine.createSpy().and.resolveTo({ items: [], resumen: { totalVigente: 0, porCategoria: [] }, pagination: { total: 0, limit: 20, offset: 0, hasMore: false, nextCursor: null } }),
            getQuestionDetail: jasmine.createSpy().and.resolveTo(null),
            getSelectionConfig: jasmine.createSpy().and.resolveTo(testSelectionConfig),
            listAssignedExperts: jasmine.createSpy().and.resolveTo([testExpert]),
            listAvailableExperts: jasmine.createSpy().and.resolveTo([testAvailableExpert]),
            assignExpert: jasmine.createSpy().and.resolveTo(testExpert),
            updateExpertEnabled: jasmine.createSpy().and.resolveTo({ ...testExpert, habilitado: false }),
            unassignExpert: jasmine.createSpy().and.resolveTo({ success: true }),
            updateExpertCategories: jasmine.createSpy().and.resolveTo(testExpert),
            getMyAssignments: jasmine.createSpy().and.resolveTo(testMyAssignments),
            getSelectionProgress: jasmine.createSpy().and.resolveTo(testSelectionProgress),
            getMySelection: jasmine.createSpy().and.resolveTo(testMySelection),
            reserveQuestion: jasmine.createSpy().and.resolveTo(testSelectionDto),
            releaseReservation: jasmine.createSpy().and.resolveTo({ success: true }),
            confirmReservation: jasmine.createSpy().and.resolveTo({ ...testSelectionDto, estado: 'CONFIRMADA' }),
            getReviewSummary: jasmine.createSpy().and.resolveTo(testReviewSummary),
            getReviewQuestions: jasmine.createSpy().and.resolveTo([testReviewQuestionItem]),
            getReviewQuestionDetail: jasmine.createSpy().and.resolveTo(testReviewQuestionDetail),
            createReviewObservation: jasmine.createSpy().and.resolveTo(testReviewObservation),
            resolveReviewObservation: jasmine.createSpy().and.resolveTo({ ...testReviewObservation, estado: 'SUBSANADA', resolucionMotivo: 'Corregido' }),
            getReplacementCandidates: jasmine.createSpy().and.resolveTo([testReplacementCandidate]),
            substituteQuestion: jasmine.createSpy().and.resolveTo({ sustitucion: { id: 'sust-1', preguntaDescartadaId: 'q-rev-1', preguntaReemplazoId: 'q-rep-2' } }),
            getReviewReadiness: jasmine.createSpy().and.resolveTo(testReviewReadiness),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('session service: Phase 7 review methods construct correct paths, methods and headers', async () => {
        const service = new PreparacionSessionService({ handle: () => {} } as any, {} as any);
        spyOn(service, 'request').and.callFake(async (method: string, path: string, body?: any, rev?: string, track?: boolean, headers?: any) => {
            if (path.includes('/revision/resumen')) return testReviewSummary as any;
            if (path.includes('/revision/preguntas/q-rev-1/observaciones')) return testReviewObservation as any;
            if (path.includes('/revision/preguntas/q-rev-1')) return testReviewQuestionDetail as any;
            if (path.includes('/revision/preguntas')) return [testReviewQuestionItem] as any;
            if (path.includes('/revision/observaciones/obs-1')) return { ...testReviewObservation, estado: 'SUBSANADA' } as any;
            if (path.includes('/reemplazos-candidatos')) return [testReplacementCandidate] as any;
            if (path.includes('/revision/sustituir')) return { sustitucion: { id: 'sust-1' } } as any;
            if (path.includes('/revision/readiness')) return testReviewReadiness as any;
            return {};
        });

        // 1. getReviewSummary
        await service.getReviewSummary(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/revision/resumen');

        // 2. getReviewQuestions
        await service.getReviewQuestions(testProcess.id, { procesoCategoriaId: 'cat-1' });
        expect(service.request).toHaveBeenCalledWith(
            'GET',
            jasmine.stringMatching('/processes/' + testProcess.id + '/revision/preguntas\\?.*procesoCategoriaId=cat-1')
        );

        // 3. getReviewQuestionDetail
        await service.getReviewQuestionDetail(testProcess.id, 'q-rev-1');
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/revision/preguntas/q-rev-1');

        // 4. createReviewObservation with idempotency key
        await service.createReviewObservation(testProcess.id, 'q-rev-1', 'Observación técnica', 'idem-obs-1');
        expect(service.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/revision/preguntas/q-rev-1/observaciones',
            { motivo: 'Observación técnica' },
            undefined,
            true,
            { 'Idempotency-Key': 'idem-obs-1' }
        );

        // 5. resolveReviewObservation
        await service.resolveReviewObservation(testProcess.id, 'obs-1', { resolucion: 'SUBSANADA', resolucionMotivo: 'Corregido' });
        expect(service.request).toHaveBeenCalledWith(
            'PATCH',
            '/processes/' + testProcess.id + '/revision/observaciones/obs-1',
            { resolucion: 'SUBSANADA', resolucionMotivo: 'Corregido' }
        );

        // 6. getReplacementCandidates
        await service.getReplacementCandidates(testProcess.id, 'cat-1');
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/revision/categorias/cat-1/reemplazos-candidatos');

        // 7. substituteQuestion with idempotency key
        await service.substituteQuestion(testProcess.id, {
            preguntaDescartadaId: 'q-rev-1',
            preguntaReemplazoId: 'q-rep-2',
            observacionId: 'obs-1',
            motivo: 'Sustitución por observación'
        }, 'idem-sust-1');
        expect(service.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/revision/sustituir',
            {
                preguntaDescartadaId: 'q-rev-1',
                preguntaReemplazoId: 'q-rep-2',
                observacionId: 'obs-1',
                motivo: 'Sustitución por observación'
            },
            undefined,
            true,
            { 'Idempotency-Key': 'idem-sust-1' }
        );

        // 8. getReviewReadiness
        await service.getReviewReadiness(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/revision/readiness');
    });

    it('admin review flow: loads review data, reveals decrypted question detail, resolves observation, and substitutes question', async () => {
        session.profile.next(adminProfile);
        session.administrative = true;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        // Simulate REVISION_EXAMEN state
        component.process = { ...testProcess, estado: 'REVISION_EXAMEN' } as any;
        await component.loadReviewData(testProcess.id);

        expect(session.getReviewSummary).toHaveBeenCalledWith(testProcess.id);
        expect(session.getReviewQuestions).toHaveBeenCalled();
        expect(session.getReviewReadiness).toHaveBeenCalledWith(testProcess.id);
        expect(component.reviewSummary).toBeDefined();
        expect(component.reviewSummary?.totalEfectivo).toBe(component.reviewSummary?.totalEsperado);
        expect(component.reviewReadiness?.listoParaCierre).toBeTrue();

        // 1. Open question detail modal (revealing decrypted statement)
        await component.openReviewQuestionModal(testReviewQuestionItem);
        expect(session.getReviewQuestionDetail).toHaveBeenCalledWith(testProcess.id, testReviewQuestionItem.id);
        expect(component.showReviewQuestionModal).toBeTrue();
        expect(component.selectedReviewQuestionDetail).toBeDefined();
        expect(component.selectedReviewQuestionDetail?.enunciado).toContain('desencriptado');

        // 2. Register observation
        component.newObservationMotivo = 'Inconsistencia en la alternativa B';
        await component.submitReviewObservation();
        expect(session.createReviewObservation).toHaveBeenCalledWith(testProcess.id, testReviewQuestionItem.id, 'Inconsistencia en la alternativa B');
        expect(component.notice).toContain('Observación técnica registrada');

        // 3. Resolve observation
        component.startResolveObservation(testReviewObservation, 'SUBSANADA');
        expect(component.resolvingObservationId).toBe(testReviewObservation.id);
        component.observationResolutionMotivo = 'Pregunta subsanada por el comité técnico';
        await component.submitResolveObservation();
        expect(session.resolveReviewObservation).toHaveBeenCalledWith(
            testProcess.id,
            testReviewObservation.id,
            { resolucion: 'SUBSANADA', resolucionMotivo: 'Pregunta subsanada por el comité técnico' }
        );
        expect(component.notice).toContain('con éxito');

        // 4. Substitution flow
        await component.openSubstitutionModal(testReviewQuestionItem, testReviewObservation);
        expect(component.showSubstitutionModal).toBeTrue();
        expect(session.getReplacementCandidates).toHaveBeenCalledWith(testProcess.id, testReviewQuestionItem.procesoCategoriaId);
        expect(component.replacementCandidates.length).toBeGreaterThan(0);

        component.selectedReplacementQuestionId = testReplacementCandidate.preguntaId;
        component.substitutionMotivo = 'Descarte por duplicidad y sustitución por banco';
        await component.submitSubstitution();
        expect(session.substituteQuestion).toHaveBeenCalledWith(testProcess.id, {
            preguntaDescartadaId: testReviewQuestionItem.id,
            preguntaReemplazoId: testReplacementCandidate.preguntaId,
            observacionId: testReviewObservation.id,
            motivo: 'Descarte por duplicidad y sustitución por banco'
        });
        expect(component.showSubstitutionModal).toBeFalse();
        expect(component.notice).toContain('sustituida exitosamente');

        component.ngOnDestroy();
    });

    it('error mapping: preparationError maps Phase 7 review error codes to clear messages', () => {
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'STAGE_NOT_ACTIVE' } } }))).toContain('no está activa');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'QUESTION_NOT_IN_REVIEW' } } }))).toContain('no forma parte del conjunto en revisión');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'CATEGORY_NOT_ASSIGNED' } } }))).toContain('No tiene asignada la categoría');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'OBSERVATION_NOT_FOUND' } } }))).toContain('observación no fue encontrada');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'OBSERVATION_NOT_OPEN' } } }))).toContain('ya fue resuelta previamente');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'REPLACEMENT_NOT_FOUND' } } }))).toContain('no fue encontrada en el banco');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'REPLACEMENT_NOT_AVAILABLE' } } }))).toContain('ya está reservada, confirmada o en revisión');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'CATEGORY_MISMATCH' } } }))).toContain('misma categoría');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'CANNOT_SUBSTITUTE_SAME_QUESTION' } } }))).toContain('por sí misma');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'CANNOT_SUBSTITUTE_DISCARDED' } } }))).toContain('ya fue descartada');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'OBSERVATION_QUESTION_MISMATCH' } } }))).toContain('no corresponde a la pregunta');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'MOTIVO_REQUIRED' } } }))).toContain('motivo es obligatorio');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'RESOLUCION_REQUIRED' } } }))).toContain('resolución y su justificación son obligatorias');
    });
});

import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import {
    PreparacionSessionService,
    ProcessSelectionConfigDto,
    PrepBankQuestion,
    preparationError
} from '../preparacion-session.service';
import {
    user,
    testUni,
    testCat,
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
    expertProfile,
    testExpert,
    testAvailableExpert,
    testSelectionConfig,
    testMyAssignments,
    testSelectionProgress,
    testMySelection,
    testSelectionDto
} from './preparacion-fixtures';

describe('Preparation UI: Phase 6A expert assignments, shared quotas and selection gates', () => {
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
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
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
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('session service: expert methods construct correct paths, methods and headers', async () => {
        const service = new PreparacionSessionService({ handle: () => {} } as any, {} as any);
        spyOn(service, 'request').and.callFake(async (method: string, path: string, body?: any, rev?: string) => {
            if (path.includes('/selection-config')) return testSelectionConfig as any;
            if (path.includes('/my-assignments')) return testMyAssignments as any;
            if (path.includes('/available-experts')) return { items: [testAvailableExpert] } as any;
            if (path.endsWith('/experts') && method === 'GET') return { items: [testExpert] } as any;
            if (path.endsWith('/experts') && method === 'POST') return testExpert as any;
            if (path.includes('/categories') && method === 'PUT') return testExpert as any;
            if (path.includes('/experts/') && path.endsWith('/enabled') && method === 'PUT') return { ...testExpert, habilitado: body?.habilitado } as any;
            if (path.includes('/experts/') && method === 'DELETE') return { success: true } as any;
            return {};
        });

        await service.listAssignedExperts(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/experts');

        await service.listAvailableExperts(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/available-experts');

        await service.assignExpert(testProcess.id, user.id);
        expect(service.request).toHaveBeenCalledWith('POST', '/processes/' + testProcess.id + '/experts', { usuarioId: user.id });

        await service.updateExpertEnabled(testProcess.id, testExpert.id, false, '1');
        expect(service.request).toHaveBeenCalledWith('PUT', '/processes/' + testProcess.id + '/experts/' + testExpert.id + '/enabled', { habilitado: false }, '1');

        await service.updateExpertEnabled(testProcess.id, testExpert.id, true, '2');
        expect(service.request).toHaveBeenCalledWith('PUT', '/processes/' + testProcess.id + '/experts/' + testExpert.id + '/enabled', { habilitado: true }, '2');

        await service.unassignExpert(testProcess.id, testExpert.id, '1');
        expect(service.request).toHaveBeenCalledWith('DELETE', '/processes/' + testProcess.id + '/experts/' + testExpert.id, undefined, '1');

        await service.updateExpertCategories(testProcess.id, testExpert.id, [testProcessCategory.id], '1');
        expect(service.request).toHaveBeenCalledWith('PUT', '/processes/' + testProcess.id + '/experts/' + testExpert.id + '/categories', { procesoCategoriaIds: [testProcessCategory.id] }, '1');

        await service.getSelectionConfig(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/selection-config');

        await service.getMyAssignments(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/my-assignments');
    });

    it('admin view: automatically loads selection config, assigned experts and available experts', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(session.getSelectionConfig).toHaveBeenCalledWith(testProcess.id);
        expect(session.listAssignedExperts).toHaveBeenCalledWith(testProcess.id);
        expect(session.listAvailableExperts).toHaveBeenCalledWith(testProcess.id);

        expect(component.selectionConfig).toEqual(testSelectionConfig);
        expect(component.selectionConfig?.readyForSelection).toBeTrue();
        expect(component.assignedExperts.length).toBe(1);
        expect(component.assignedExperts[0].dni).toBe(user.dni);
        expect(component.availableExperts.length).toBe(1);

        component.ngOnDestroy();
    });

    it('admin view: readiness gate reflects blocking reasons when conditions not satisfied', async () => {
        const blockedConfig: ProcessSelectionConfigDto = {
            ...testSelectionConfig,
            readyForSelection: false,
            blockingReasons: [
                'La categoría CIRUGIA_GENERAL no tiene expertos asignados habilitados',
                'La universidad UNMSM no cuenta con un lote oficial aceptado'
            ]
        };
        session.getSelectionConfig.and.resolveTo(blockedConfig);

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.selectionConfig?.readyForSelection).toBeFalse();
        expect(component.selectionConfig?.blockingReasons.length).toBe(2);
        expect(component.selectionConfig?.blockingReasons[0]).toContain('CIRUGIA_GENERAL');

        component.ngOnDestroy();
    });

    it('admin actions: assign expert, toggle status and delete assignment refresh data', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        // 1. Assign expert
        component.selectedExpertUserId = user.id;
        await component.assignExpertToProcess();
        expect(session.assignExpert).toHaveBeenCalledWith(testProcess.id, user.id);
        expect(component.notice).toContain('asignado exitosamente');

        // 2. Toggle status (disable)
        await component.toggleExpertStatus(testExpert);
        expect(session.updateExpertEnabled).toHaveBeenCalledWith(testProcess.id, testExpert.id, false, '1');
        expect(component.notice).toContain('deshabilitado exitosamente');

        // Toggle status (enable when disabled)
        const disabledExpert = { ...testExpert, habilitado: false, revision: '2' };
        await component.toggleExpertStatus(disabledExpert);
        expect(session.updateExpertEnabled).toHaveBeenCalledWith(testProcess.id, testExpert.id, true, '2');
        expect(component.notice).toContain('habilitado exitosamente');

        // Verify ID used is expert.id, not usuarioId or dni
        expect(testExpert.id).not.toBe(testExpert.usuarioId);
        expect(testExpert.id).not.toBe(testExpert.dni);

        // Verify refresh of assigned experts and selection config
        expect(session.listAssignedExperts).toHaveBeenCalledWith(testProcess.id);
        expect(session.getSelectionConfig).toHaveBeenCalledWith(testProcess.id);

        // 3. Remove expert assignment
        await component.removeExpertAssignment(testExpert);
        expect(session.unassignExpert).toHaveBeenCalledWith(testProcess.id, testExpert.id, '1');
        expect(component.notice).toContain('eliminada exitosamente');

        component.ngOnDestroy();
    });

    it('admin actions: category editor opens with current categories and saves update', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        // Open editor
        component.openCategoryEditor(testExpert);
        expect(component.showCategoryEditorModal).toBeTrue();
        expect(component.editingExpertCategories).toEqual(testExpert);
        expect(component.selectedProcessCategoryIdsForExpert[testProcessCategory.id]).toBeTrue();

        // Save categories
        await component.saveExpertCategories();
        expect(session.updateExpertCategories).toHaveBeenCalledWith(
            testProcess.id,
            testExpert.id,
            [testProcessCategory.id],
            '1'
        );
        expect(component.showCategoryEditorModal).toBeFalse();
        expect(component.editingExpertCategories).toBeNull();
        expect(component.notice).toContain('actualizadas exitosamente');

        component.ngOnDestroy();
    });

    it('expert view: loads own assignments with shared quotas and does NOT see other experts or solution keys', async () => {
        session.profile.next(expertProfile);
        session.administrative = false;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isExpertUser).toBeTrue();
        expect(session.getMyAssignments).toHaveBeenCalledWith(testProcess.id);
        expect(component.myExpertAssignments).toEqual(testMyAssignments);
        expect(component.myExpertAssignments?.habilitado).toBeTrue();
        expect(component.myExpertAssignments?.categorias.length).toBe(1);
        expect(component.myExpertAssignments?.categorias[0].cuotaExamen).toBe(40);
        expect(component.myExpertAssignments?.categorias[0].preguntasDisponibles).toBe(50);
        expect((component.myExpertAssignments?.categorias[0] as any).preguntasBancoVigente).toBeUndefined();
        expect((component.myExpertAssignments?.categorias[0] as any).cuotaCubierta).toBeUndefined();

        // Zero solution key in assignments
        const cat: any = component.myExpertAssignments?.categorias[0];
        expect(cat.clave).toBeUndefined();
        expect(cat.solucion).toBeUndefined();
        expect(cat.respuestas).toBeUndefined();

        component.ngOnDestroy();
    });

    it('error mapping: preparationError maps Phase 6A error codes to clear messages', () => {
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'USER_NOT_EXPERT' } } }))).toContain('rol EXPERTO');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'USER_DISABLED' } } }))).toContain('deshabilitado');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'EXPERT_ALREADY_ASSIGNED' } } }))).toContain('ya está asignado');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'EXPERT_NOT_FOUND' } } }))).toContain('no fue encontrada');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'STAGE_CLOSED' } } }))).toContain('etapa no está abierta');
    });

    it('session service: selection methods construct correct paths, methods and headers', async () => {
        const service = new PreparacionSessionService({ handle: () => {} } as any, {} as any);
        spyOn(service, 'request').and.callFake(async (method: string, path: string, body?: any, rev?: string, redirect?: boolean, extraHeaders?: any) => {
            if (path.includes('/selection-progress')) return testSelectionProgress as any;
            if (path.includes('/my-selection')) return testMySelection as any;
            if (path.endsWith('/reserve')) return testSelectionDto as any;
            if (path.endsWith('/release')) return { success: true } as any;
            if (path.endsWith('/confirm')) return { ...testSelectionDto, estado: 'CONFIRMADA' } as any;
            if (path.includes('/questions')) return { items: [], pagination: {}, resumen: {} } as any;
            return {};
        });

        // 1. reserveQuestion with idempotency key
        await service.reserveQuestion(testProcess.id, testSelectionDto.preguntaId, 'idem-res-1');
        expect(service.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/questions/' + testSelectionDto.preguntaId + '/reserve',
            undefined,
            undefined,
            true,
            { 'Idempotency-Key': 'idem-res-1' }
        );

        // 2. releaseReservation with idempotency key
        await service.releaseReservation(testProcess.id, testSelectionDto.preguntaId, 'idem-rel-1');
        expect(service.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/questions/' + testSelectionDto.preguntaId + '/release',
            undefined,
            undefined,
            true,
            { 'Idempotency-Key': 'idem-rel-1' }
        );

        // 3. confirmReservation with idempotency key
        await service.confirmReservation(testProcess.id, testSelectionDto.preguntaId, 'idem-conf-1');
        expect(service.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/questions/' + testSelectionDto.preguntaId + '/confirm',
            undefined,
            undefined,
            true,
            { 'Idempotency-Key': 'idem-conf-1' }
        );

        // 4. getSelectionProgress
        await service.getSelectionProgress(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/selection-progress');

        // 5. getMySelection
        await service.getMySelection(testProcess.id);
        expect(service.request).toHaveBeenCalledWith('GET', '/processes/' + testProcess.id + '/my-selection');

        // 6. getQuestionBank with selectionState
        await service.getQuestionBank(testProcess.id, { selectionState: 'AVAILABLE' });
        expect(service.request).toHaveBeenCalledWith(
            'GET',
            jasmine.stringMatching('/processes/' + testProcess.id + '/questions\\?.*selectionState=AVAILABLE')
        );
    });

    it('expert view: handles question reservation, confirmation, and release', async () => {
        session.profile.next(expertProfile);
        session.administrative = false;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const messageService = { add: jasmine.createSpy('add') };
        const component = new PreparacionProcessComponent(session, route, router, messageService as any);
        await component.load();

        const bankQ: PrepBankQuestion = {
            id: testSelectionDto.preguntaId,
            preguntaVersionId: testSelectionDto.preguntaVersionId,
            codigoOriginal: 'CIR-001',
            categoria: { id: testCat.id, codigo: 'CIRUGIA_GENERAL', nombre: 'Cirugía General', orden: 1 },
            enunciado: 'Enunciado de prueba para internado médico',
            alternativas: [{ posicion: 1, texto: 'Opción A' }, { posicion: 2, texto: 'Opción B' }],
            universidad: { id: testUni.id, codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' },
            numeroVersion: 1,
            createdAt: '2026-09-28T12:00:00.000Z',
            selectionState: 'AVAILABLE'
        };

        // 1. Reserve question
        await component.reserveQuestion(bankQ);
        expect(session.reserveQuestion).toHaveBeenCalledWith(testProcess.id, bankQ.id);
        expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
            severity: 'success',
            summary: 'Pregunta reservada',
            detail: jasmine.stringMatching(/reservada exitosamente/),
            life: 3000
        }));
        expect(component.notice).toBe('');

        // 2. Confirm question
        await component.confirmReservation(bankQ.id, bankQ.codigoOriginal);
        expect(session.confirmReservation).toHaveBeenCalledWith(testProcess.id, bankQ.id);
        expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
            severity: 'success',
            summary: 'Pregunta confirmada',
            detail: jasmine.stringMatching(/confirmada definitivamente/),
            life: 3000
        }));
        expect(component.notice).toBe('');

        // 3. Release question
        await component.releaseReservation(bankQ.id, bankQ.codigoOriginal);
        expect(session.releaseReservation).toHaveBeenCalledWith(testProcess.id, bankQ.id);
        expect(messageService.add).toHaveBeenCalledWith(jasmine.objectContaining({
            severity: 'info',
            summary: 'Reserva liberada',
            detail: jasmine.stringMatching(/liberada exitosamente/),
            life: 3000
        }));
        expect(component.notice).toBe('');

        component.ngOnDestroy();
    });

    it('error mapping: preparationError maps Phase 6B error codes to clear messages', () => {
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'QUESTION_ALREADY_RESERVED' } } }))).toContain('reservada por otro experto');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'QUESTION_ALREADY_CONFIRMED' } } }))).toContain('confirmada en la selección');
        expect(preparationError(new HttpErrorResponse({ error: { error: { code: 'CATEGORY_QUOTA_EXCEEDED' } } }))).toContain('cuota de selección');
    });

    it('isCategoryCovered: determines coverage correctly from selectionProgress without false positives', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        // When selectionProgress is null
        component.selectionProgress = null;
        expect(component.isCategoryCovered('cat-1')).toBeFalse();

        // When selectionProgress has categories
        component.selectionProgress = {
            procesoId: testProcess.id,
            totalRequerido: 10,
            totalConfirmadas: 5,
            totalReservadas: 0,
            totalBanco: 50,
            procesoNombre: testProcess.nombre,
            procesoEstado: 'SELECCION_EXPERTOS',
            listoParaRevision: false,
            categorias: [
                {
                    procesoCategoriaId: 'cat-complete',
                    categoriaId: 'c1',
                    codigo: 'MED',
                    nombre: 'Medicina',
                    orden: 1,
                    cuotaExamen: 5,
                    bancoTotal: 10,
                    confirmadas: 5,
                    reservadas: 0,
                    disponibles: 5,
                    restanteCuota: 0,
                    completada: true,
                    porcentajeAvance: 100
                },
                {
                    procesoCategoriaId: 'cat-pending',
                    categoriaId: 'c2',
                    codigo: 'CIR',
                    nombre: 'Cirugía',
                    orden: 2,
                    cuotaExamen: 5,
                    bancoTotal: 10,
                    confirmadas: 2,
                    reservadas: 1,
                    disponibles: 7,
                    restanteCuota: 3,
                    completada: false,
                    porcentajeAvance: 40
                }
            ]
        };

        expect(component.isCategoryCovered('cat-complete')).toBeTrue();
        expect(component.isCategoryCovered('cat-pending')).toBeFalse();
        expect(component.isCategoryCovered('cat-non-existent')).toBeFalse();

        component.ngOnDestroy();
    });

    it('expert assignments card: verifies contract alignment, property mapping and intact loadExpertData', async () => {
        session.profile.next(expertProfile);
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        await component.loadExpertData(testProcess.id);

        expect(session.getMyAssignments).toHaveBeenCalledWith(testProcess.id);
        expect(component.myExpertAssignments).toBeDefined();
        expect(component.myExpertAssignments?.habilitado).toBeTrue();
        expect(component.myExpertAssignments?.categorias[0].preguntasDisponibles).toBe(50);
        expect((component.myExpertAssignments as any).expertoHabilitado).toBeUndefined();
        expect((component.myExpertAssignments?.categorias[0] as any).preguntasBancoVigente).toBeUndefined();
        expect((component.myExpertAssignments?.categorias[0] as any).cuotaCubierta).toBeUndefined();

        component.ngOnDestroy();
    });

    it('Mis Preguntas en Selección: verifies component methods, modal execution, questionId contract and refresh logic', async () => {
        session.profile.next(expertProfile);
        session.administrative = false;

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        component.process = { ...testProcess, estado: 'SELECCION_EXPERTOS' };

        // 1. loadMySelection executes and populates mySelection
        await component.loadMySelection(testProcess.id);
        expect(session.getMySelection).toHaveBeenCalledWith(testProcess.id);
        expect(component.mySelection).toBeDefined();
        expect(component.mySelection?.reservadas.length).toBe(1);

        const reservada = component.mySelection!.reservadas[0];
        // 2. DTO uses flat categoriaCodigo and categoriaNombre, and keeps codigoOriginal, reservadaAt
        expect(reservada.codigoOriginal).toBe('CIR-001');
        expect(reservada.categoriaCodigo).toBe('CIRUGIA_GENERAL');
        expect(reservada.categoriaNombre).toBe('Cirugía General');
        expect(reservada.reservadaAt).toBe('2026-09-28T12:00:00.000Z');
        expect(reservada.preguntaId).toBe(testSelectionDto.preguntaId);
        expect((reservada as any).categoria).toBeUndefined();
        expect((reservada as any).universidad).toBeUndefined();

        // 3. Confirm modal flow: openConfirmModal does NOT immediately invoke confirm POST
        component.openConfirmModal(reservada.preguntaId, reservada.codigoOriginal);
        expect(component.showConfirmModal).toBeTrue();
        expect(component.pendingConfirmQuestionId).toBe(reservada.preguntaId);
        expect(component.pendingConfirmQuestionCode).toBe(reservada.codigoOriginal);
        expect(session.confirmReservation).not.toHaveBeenCalled();

        // 4. Cancel confirm modal closes without sending request
        component.cancelConfirmModal();
        expect(component.showConfirmModal).toBeFalse();
        expect(component.pendingConfirmQuestionId).toBeNull();
        expect(component.pendingConfirmQuestionCode).toBe('');
        expect(session.confirmReservation).not.toHaveBeenCalled();

        // 5. Open again and confirm definitely invokes real flow with preguntaId
        component.openConfirmModal(reservada.preguntaId, reservada.codigoOriginal);
        expect(component.showConfirmModal).toBeTrue();
        await component.executeConfirmedReservation();
        expect(component.showConfirmModal).toBeFalse();
        expect(session.confirmReservation).toHaveBeenCalledWith(testProcess.id, reservada.preguntaId);
        expect(component.notice).toContain('confirmada definitivamente');

        // 6. After confirmation success, refreshes question bank, selection progress and mySelection
        expect(session.getQuestionBank).toHaveBeenCalled();
        expect(session.getSelectionProgress).toHaveBeenCalledWith(testProcess.id);
        expect(session.getMySelection).toHaveBeenCalledWith(testProcess.id);

        // 7. Release reservation operates directly with preguntaId and refreshes
        await component.releaseReservation(reservada.preguntaId, reservada.codigoOriginal);
        expect(session.releaseReservation).toHaveBeenCalledWith(testProcess.id, reservada.preguntaId);
        expect(component.notice).toContain('liberada exitosamente');

        component.ngOnDestroy();
    });
});

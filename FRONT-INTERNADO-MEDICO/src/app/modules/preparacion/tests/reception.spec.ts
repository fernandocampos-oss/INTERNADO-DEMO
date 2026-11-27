import { TestBed, ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Subject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PrepProfile, PrepCorrectionRequest, PreparacionSessionService } from '../preparacion-session.service';
import {
    profile,
    uniUser,
    testUni,
    testCat,
    testProcess,
    testProcessContent,
    testResponsible,
    testCompliance,
    testUploadBatch,
    testCorrectionRequest,
    testMyProgress,
    testDashboardSummary,
    testDashboardCategories,
    testDashboardUniversities,
    testDashboardMatrix,
    testDashboardActivity
} from './preparacion-fixtures';

describe('Preparation UI: university process view, member designation and declaration acceptance (Role UNIVERSIDAD)', () => {
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    beforeEach(() => {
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
                if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true, cargo: 'Decano', telefono: '999888777', correoInstitucional: 'decano@unmsm.edu.pe' }] };
                if (path.includes('/compliance')) return testCompliance;
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo(testUploadBatch),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['mock-excel'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('identifies university role and loads institutional view', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isUniversityUser).toBeTrue();
        expect(session.getMyUniversityId).toHaveBeenCalled();
        expect(component.responsible).toEqual(testResponsible);
        expect(component.responsible?.esTitularActual).toBeTrue();
        expect(component.universityMembers.length).toBe(1);
    });

    it('allows designating responsible before SELECCION_EXPERTOS', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();
        expect(component.canDesignateResponsible).toBeTrue();

        component.selectedUserId = uniUser.id;
        component.respCargo = 'Director de Escuela';
        component.respTelefono = '987654321';
        component.respCorreo = 'director@unmsm.edu.pe';
        await component.designateResponsible();

        expect(session.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/my-university/responsible-designations',
            { usuarioId: uniUser.id, cargo: 'Director de Escuela', telefono: '987654321', correo: 'director@unmsm.edu.pe' }
        );
        expect(component.notice).toContain('Responsable oficial designado con éxito');
    });

    it('blocks designating responsible when process reaches SELECCION_EXPERTOS', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'SELECCION_EXPERTOS' };
            if (path.includes('/contents/DECLARACION')) return testProcessContent;
            if (path.includes('/my-university/responsible')) return testResponsible;
            if (path.includes('/users')) return { items: [] };
            if (path.includes('/compliance')) return testCompliance;
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.canDesignateResponsible).toBeFalse();
    });

    it('Scenario A: auto-designates logged in university user and lands on Step 2 (Declaración Jurada)', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true };
            if (path.includes('/contents/DECLARACION')) return testProcessContent;
            if (method === 'GET' && path.includes('/my-university/responsible')) return null;
            if (method === 'POST' && path.includes('/my-university/responsible-designations')) return { ...testResponsible, esTitularActual: true };
            if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true, cargo: 'Decano', telefono: '999888777', correoInstitucional: 'decano@unmsm.edu.pe' }] };
            if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: false, responsableVigente: testResponsible };
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(session.request).toHaveBeenCalledWith(
            'POST',
            jasmine.stringMatching(/responsible-designations/),
            { usuarioId: uniProfile.id }
        );
        expect(component.responsible).not.toBeNull();
        expect(component.universityStep).toBe(2);
        expect(component.contextualUniversityAction.actionLabel).toBe('Ir a Declaración Jurada');
        expect(component.contextualUniversityAction.actionStep).toBe(2);
    });

    it('Scenario A-bis: blocks advancing to Step 3 and Step 4 if Declaración Jurada is not accepted', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true };
            if (path.includes('/contents/DECLARACION')) return testProcessContent;
            if (path.includes('/my-university/responsible')) return { ...testResponsible, esTitularActual: true };
            if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true }] };
            if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: false, responsableVigente: testResponsible };
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.universityStep).toBe(2);
        component.setUniversityStep(3, false);
        expect(component.universityStep).toBe(2);

        component.setUniversityStep(4, false);
        expect(component.universityStep).toBe(2);
        expect(component.canDownloadTemplate).toBeFalse();
    });

    it('Scenario B & C: onContextualActionClick(1) opens designation step and preselects eligible candidate', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true };
            if (path.includes('/contents/DECLARACION')) return testProcessContent;
            if (method === 'GET' && path.includes('/my-university/responsible')) return null;
            if (method === 'POST' && path.includes('/my-university/responsible-designations')) throw new Error('Auto-designation fallback');
            if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true, cargo: 'Coordinador', telefono: '912345678', correoInstitucional: 'coord@unmsm.edu.pe' }] };
            if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: false, responsableVigente: null };
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.universityStep = 3;
        component.selectedUserId = '';
        component.onContextualActionClick(1);

        expect(component.universityStep as number).toBe(1);
        expect(component.selectedUserId).toBe(uniUser.id);
        expect(component.respCargo).toBe('Coordinador');
    });

    it('Scenario D: designateResponsible gives visible validation error when no user is selected', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = '';
        await component.designateResponsible();

        expect(component.error).toContain('Debe seleccionar un usuario');
        expect(session.request).not.toHaveBeenCalledWith(
            'POST',
            jasmine.stringMatching(/responsible-designations/),
            jasmine.anything()
        );
    });

    it('Scenario E: successful designation advances step to 2, hides rotation form and refreshes process data', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
            if (path.includes('/my-university/responsible-designations')) return testResponsible;
            if (path.includes('/my-university/responsible')) return testResponsible;
            if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true, cargo: 'Decano', telefono: '999888777', correoInstitucional: 'decano@unmsm.edu.pe' }] };
            if (path.includes('/compliance')) return testCompliance;
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = uniUser.id;
        component.showRotationForm = true;
        await component.designateResponsible();

        expect(component.notice).toContain('Responsable oficial designado con éxito');
        expect(component.showRotationForm).toBeFalse();
        expect(component.universityStep).toBe(2);
    });

    it('Scenario F: ADMIN role cannot designate responsible and sees informational banner without action button', async () => {
        const adminProfile: PrepProfile = { id: 'admin-id', dni: '00002002', nombres: 'Admin', apellidos: 'Test', rol: 'ADMIN' };
        session.profile = new BehaviorSubject(adminProfile);
        session.administrative = true;
        session.getMyUniversityId.and.resolveTo(null);

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.isUniversityUser).toBeFalse();
        expect(component.canDesignateResponsible).toBeFalse();
        expect(component.contextualUniversityAction.actionStep).toBeUndefined();
        expect(component.contextualUniversityAction.actionLabel).toBeUndefined();
        expect(component.contextualUniversityAction.title).toBe('Supervisión de Recepción');

        component.selectedUserId = 'some-user-id';
        await component.designateResponsible();
        expect(component.error).toContain('No tiene permisos para designar al responsable oficial');
    });

    it('Scenario G: user without university affiliation cannot designate responsible', async () => {
        session.getMyUniversityId.and.resolveTo(null);
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.canDesignateResponsible).toBeFalse();
    });

    it('Scenario H: blocks designation in SELECCION_EXPERTOS stage and reports visible error if triggered', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'SELECCION_EXPERTOS' };
            if (path.includes('/my-university/responsible')) return testResponsible;
            if (path.includes('/users')) return { items: [] };
            if (path.includes('/compliance')) return testCompliance;
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.canDesignateResponsible).toBeFalse();
        component.selectedUserId = uniUser.id;
        await component.designateResponsible();
        expect(component.error).toContain('No tiene permisos para designar al responsable oficial o la etapa actual no lo permite');
    });

    it('Scenario I: handles network/server errors during designation with visible user feedback', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.includes('/my-university/responsible-designations')) {
                throw new HttpErrorResponse({ status: 422, error: { error: { code: 'TARGET_NOT_ELIGIBLE', message: 'Target user not eligible' } } });
            }
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
            if (path.includes('/my-university/responsible')) return null;
            if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true, cargo: 'Decano', telefono: '999888777', correoInstitucional: 'decano@unmsm.edu.pe' }] };
            if (path.includes('/compliance')) return testCompliance;
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = uniUser.id;
        await component.designateResponsible();

        expect(component.error).toBeTruthy();
        expect(component.error).toContain('El usuario debe pertenecer a su misma universidad');
        expect(component.busy).toBeFalse();
    });

    it('active responsible accepts declaration during RECEPCION_PREGUNTAS with checkbox', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.process?.estado).toBe('RECEPCION_PREGUNTAS');
        expect(component.responsible?.esTitularActual).toBeTrue();
        expect(component.compliance?.declaracionAceptada).toBeFalse();

        // Acceptance requires checking the confirmation checkbox
        component.aceptoDeclaration = true;
        await component.acceptDeclaration();

        expect(session.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/my-university/declaration-acceptances',
            {
                versionId: testProcessContent.versionId,
                digest: testProcessContent.textoDigest,
                acepto: true
            }
        );
        expect(component.notice).toContain('Declaración Jurada aceptada formalmente');
    });

    it('handles acceptance error when non-titular attempts to accept declaration', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.includes('/declaration-acceptances')) {
                throw new HttpErrorResponse({ status: 403, error: { error: { code: 'RESPONSIBLE_REQUIRED' } } });
            }
            if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
            if (path.includes('/contents/DECLARACION')) return testProcessContent;
            if (path.includes('/my-university/responsible')) return { ...testResponsible, esTitularActual: false };
            return {};
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.aceptoDeclaration = true;
        await component.acceptDeclaration();
        expect(component.error).toContain('Solo el responsable oficial activo puede firmar');
    });
});

describe('Preparation UI: Phase 4C question reception, upload and corrections', () => {
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', modo: 'A', etapaAbierta: true };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible')) return testResponsible;
                if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true }] };
                if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: true };
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo(testUploadBatch),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['test-xlsx-content'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo({ ...testCorrectionRequest, estado: 'APROBADA' }),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
            getDashboard: jasmine.createSpy().and.resolveTo(testDashboardSummary),
            getDashboardCategories: jasmine.createSpy().and.resolveTo(testDashboardCategories),
            getDashboardUniversities: jasmine.createSpy().and.resolveTo(testDashboardUniversities),
            getDashboardMatrix: jasmine.createSpy().and.resolveTo(testDashboardMatrix),
            getDashboardActivity: jasmine.createSpy().and.resolveTo(testDashboardActivity),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('evaluates canUploadQuestions correctly: only when titular, accepted DJ, and RECEPCION_PREGUNTAS', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.canUploadQuestions).toBeTrue();

        // In Mode B, upload is permitted
        component.process = { ...component.process!, modo: 'B' };
        expect(component.canUploadQuestions).toBeTrue();

        // If not in RECEPCION_PREGUNTAS, upload is blocked
        component.process = { ...component.process!, estado: 'BORRADOR' };
        expect(component.canUploadQuestions).toBeFalse();
        component.process = { ...component.process!, estado: 'RECEPCION_PREGUNTAS' };

        // If DJ is not accepted, upload is blocked
        component.compliance = { ...component.compliance!, declaracionAceptada: false };
        expect(component.canUploadQuestions).toBeFalse();

        // If not titular, upload is blocked
        component.compliance = { ...component.compliance!, declaracionAceptada: true };
        component.responsible = { ...component.responsible!, esTitularActual: false };
        expect(component.canUploadQuestions).toBeFalse();
    });

    it('downloads official Excel template when requested', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        spyOn(window.URL, 'createObjectURL').and.returnValue('blob:http://localhost/test-blob');
        spyOn(window.URL, 'revokeObjectURL');

        await component.downloadTemplate();
        expect(session.downloadProcessTemplate).toHaveBeenCalledWith(testProcess.id);
        expect(window.URL.createObjectURL).toHaveBeenCalled();
        expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/test-blob');
    });

    it('validates file selection: requires .xlsx extension and enforces 5MB limit', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        // Reject non-xlsx
        component.onFileSelected({ target: { files: [new File(['dummy'], 'preguntas.pdf', { type: 'application/pdf' })] } });
        expect(component.error).toContain('.xlsx');
        expect(component.selectedFile).toBeNull();

        // Reject > 5MB
        const largeContent = new Uint8Array(5 * 1024 * 1024 + 1024);
        component.onFileSelected({ target: { files: [new File([largeContent], 'preguntas_grandes.xlsx')] } });
        expect(component.error).toContain('5 MB');
        expect(component.selectedFile).toBeNull();

        // Accept valid .xlsx
        component.onFileSelected({ target: { files: [new File(['data'], 'preguntas_oficiales.xlsx')] } });
        expect(component.error).toBe('');
        expect(component.selectedFile).not.toBeNull();
        expect(component.selectedFile?.name).toBe('preguntas_oficiales.xlsx');
    });

    it('successfully uploads valid question batch and updates current lote', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const file = new File(['valid-bytes'], 'preguntas_oficiales.xlsx');
        component.selectedFile = file;
        await component.uploadBatch();

        expect(session.uploadQuestionBatch).toHaveBeenCalledWith(testProcess.id, file, jasmine.any(String));
        expect(component.notice).toContain('validada y registrada con éxito');
        expect(component.selectedFile).toBeNull();
        expect(component.validationErrors.length).toBe(0);
    });

    it('handles 422 VALIDATION_FAILED with structured errors without plaintext statements', async () => {
        const validationDetails = [
            { fila: 3, campo: 'ENUNCIADO', codigoError: 'QUESTION_STATEMENT_EMPTY', mensaje: 'El enunciado no puede estar vacío' },
            { fila: 7, campo: 'CATEGORIA', codigoError: 'CATEGORY_UNKNOWN', mensaje: 'Categoría no reconocida' }
        ];
        session.uploadQuestionBatch.and.rejectWith(new HttpErrorResponse({
            status: 422,
            error: {
                error: {
                    code: 'VALIDATION_FAILED',
                    message: 'El archivo contiene errores de validación',
                    details: { totalErrores: 2, errores: validationDetails }
                }
            }
        }));

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedFile = new File(['invalid-bytes'], 'preguntas_erroneas.xlsx');
        await component.uploadBatch();

        expect(component.error).toContain('errores de validación');
        expect(component.validationErrors.length).toBe(2);
        expect(component.validationErrors[0].fila).toBe(3);
        expect(component.validationErrors[0].codigoError).toBe('QUESTION_STATEMENT_EMPTY');
        expect(component.validationErrors[1].campo).toBe('CATEGORIA');
    });

    it('submits correction request with valid motivo (1-500 chars)', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.motivoCorreccion = 'Se identificó una errata tipográfica en la categoría de Cirugía General';
        await component.submitCorrection();

        expect(session.createCorrectionRequest).toHaveBeenCalledWith(
            testProcess.id,
            'Se identificó una errata tipográfica en la categoría de Cirugía General',
            jasmine.any(String)
        );
        expect(component.notice).toContain('Solicitud de corrección enviada con éxito');
        expect(component.motivoCorreccion).toBe('');
    });

    it('enables replacement batch upload when correction request is approved', async () => {
        const approvedCorrection: PrepCorrectionRequest = {
            ...testCorrectionRequest,
            estado: 'APROBADA',
            respuestaMotivo: 'Autorizado por el comité organizador'
        };
        session.getCorrectionRequests.and.resolveTo([approvedCorrection]);
        session.getProcessUploads.and.resolveTo([testUploadBatch]);

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.currentLote).not.toBeNull();
        expect(component.activeCorrection?.estado).toBe('APROBADA');
        expect(component.canUploadQuestions).toBeTrue();

        // Upload replacement batch
        const file = new File(['replacement-bytes'], 'preguntas_v2.xlsx');
        component.selectedFile = file;
        await component.uploadBatch();

        expect(session.uploadQuestionBatch).toHaveBeenCalledWith(testProcess.id, file, jasmine.any(String));
        expect(component.notice).toContain('validada y registrada con éxito');
    });

    it('administrative view: lists correction requests and resolves with approval or rejection', async () => {
        const adminProfile: PrepProfile = { id: profile.id, dni: profile.dni, nombres: profile.nombres, apellidos: profile.apellidos, rol: 'ADMIN' };
        session.profile.next(adminProfile);
        session.administrative = true;
        session.getCorrectionRequests.and.resolveTo([testCorrectionRequest]);

        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.adminCorrections.length).toBe(1);
        expect(component.adminCorrections[0].estado).toBe('PENDIENTE');

        // Open resolution modal
        component.openResolutionModal(component.adminCorrections[0], 'APROBAR');
        expect(component.resolvingCorrection?.id).toBe(testCorrectionRequest.id);
        expect(component.resolutionDecision).toBe('APROBAR');

        // Submit approval
        component.resolutionMotivo = 'Solicitud justificada conforme al reglamento';
        await component.submitResolution();

        expect(session.resolveCorrectionRequest).toHaveBeenCalledWith(
            testProcess.id,
            testCorrectionRequest.id,
            'APROBAR',
            'Solicitud justificada conforme al reglamento',
            jasmine.any(String)
        );
        expect(component.notice).toContain('aprobada con éxito');
        expect(component.resolvingCorrection).toBeNull();
    });
});

describe('Preparation UI DOM: Real click on "Designar responsable" and DOM form submission', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    beforeEach(async () => {
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible-designations') && method === 'POST') return testResponsible;
                if (path.includes('/my-university/responsible')) return null;
                if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true, cargo: 'Decano', telefono: '999888777', correoInstitucional: 'decano@unmsm.edu.pe' }] };
                if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: false, responsableVigente: null };
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo(testUploadBatch),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['mock-excel'])),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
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

        router = TestBed.inject(Router);
        spyOn(router, 'navigate').and.resolveTo(true);
        spyOn(router, 'navigateByUrl').and.resolveTo(true);

        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        await component.load();
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('clicking the rendered banner button via native DOM click() displays candidate select and submit button', async () => {
        // Find the banner action button in the DOM
        const buttons = fixture.debugElement.queryAll(By.css('.banner-action button'));
        expect(buttons.length).toBe(1);
        const bannerButton = buttons[0];
        expect(bannerButton.nativeElement.textContent.trim()).toBe('Designar responsable');

        // Click real DOM button
        bannerButton.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        // Verify that the designation form section is in DOM
        const formSection = fixture.debugElement.query(By.css('#designation-form-section'));
        expect(formSection).not.toBeNull();

        // Verify select dropdown exists in DOM
        const selectEl = fixture.debugElement.query(By.css('#designation-form-section select[name="selectedUserId"]'));
        expect(selectEl).not.toBeNull();

        // Verify submit button exists in DOM and has text
        const submitBtn = fixture.debugElement.query(By.css('#designation-form-section button[type="submit"]'));
        expect(submitBtn).not.toBeNull();
        expect(submitBtn.nativeElement.textContent).toContain('Designar como Responsable Oficial');
        expect(submitBtn.nativeElement.disabled).toBeFalse();
    });

    it('submitting the designation form via native DOM button.click() triggers POST to responsible-designations', async () => {
        // Ensure candidates and selected user are present in component
        component.selectedUserId = uniUser.id;
        component.respCargo = 'Decano';
        component.respTelefono = '999888777';
        component.respCorreo = 'decano@unmsm.edu.pe';
        fixture.detectChanges();
        await fixture.whenStable();

        const form = fixture.debugElement.query(By.css('#designation-form-section form'));
        expect(form).not.toBeNull();
        const submitBtn = fixture.debugElement.query(By.css('#designation-form-section button[type="submit"]'));
        expect(submitBtn).not.toBeNull();
        expect(submitBtn.nativeElement.disabled).toBeFalse();

        // Trigger form submit via DOM opens confirmation modal
        form.triggerEventHandler('submit', null);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.showDesignationConfirmModal).toBeTrue();
        const confirmBtn = fixture.debugElement.query(By.css('.prep-modal-backdrop button.btn-primary'));
        expect(confirmBtn).not.toBeNull();
        confirmBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        // Verify HTTP POST request was made
        expect(session.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/my-university/responsible-designations',
            jasmine.objectContaining({
                usuarioId: uniUser.id,
                cargo: 'Decano'
            })
        );
    });

    it('verifies that Teléfono and Correo institucional maintain .field-feedback-area in DOM for aligned layout', async () => {
        const feedbackAreas = fixture.debugElement.queryAll(By.css('#designation-form-section .grid-2 .field-feedback-area'));
        expect(feedbackAreas.length).toBe(2);

        // Case 1: Neither touched -> no error messages rendered inside feedback areas
        const errorMsgsInitial = fixture.debugElement.queryAll(By.css('#designation-form-section .grid-2 .field-error-msg'));
        expect(errorMsgsInitial.length).toBe(0);

        // Case 2: Only Teléfono touched and invalid
        component.respTelefono = 'abc';
        component.respTelefonoTouched = true;
        component.respCorreo = 'decano@unmsm.edu.pe';
        component.respCorreoTouched = true;
        fixture.detectChanges();
        await fixture.whenStable();

        const telError = fixture.debugElement.query(By.css('#designation-form-section input[name="respTelefono"] ~ .field-feedback-area .field-error-msg'));
        const mailError = fixture.debugElement.query(By.css('#designation-form-section input[name="respCorreo"] ~ .field-feedback-area .field-error-msg'));
        expect(telError).not.toBeNull();
        expect(mailError).toBeNull();
        const feedbackAreasCase2 = fixture.debugElement.queryAll(By.css('#designation-form-section .grid-2 .field-feedback-area'));
        expect(feedbackAreasCase2.length).toBe(2);

        // Case 3: Only Correo touched and invalid
        component.respTelefono = '999888777';
        component.respCorreo = 'invalid-email';
        fixture.detectChanges();
        await fixture.whenStable();

        const telErrorCase3 = fixture.debugElement.query(By.css('#designation-form-section input[name="respTelefono"] ~ .field-feedback-area .field-error-msg'));
        const mailErrorCase3 = fixture.debugElement.query(By.css('#designation-form-section input[name="respCorreo"] ~ .field-feedback-area .field-error-msg'));
        expect(telErrorCase3).toBeNull();
        expect(mailErrorCase3).not.toBeNull();
        const feedbackAreasCase3 = fixture.debugElement.queryAll(By.css('#designation-form-section .grid-2 .field-feedback-area'));
        expect(feedbackAreasCase3.length).toBe(2);

        // Case 4: Both invalid
        component.respTelefono = '12';
        component.respCorreo = 'bad';
        fixture.detectChanges();
        await fixture.whenStable();
        const feedbackAreasCase4 = fixture.debugElement.queryAll(By.css('#designation-form-section .grid-2 .field-feedback-area'));
        expect(feedbackAreasCase4.length).toBe(2);
        const errorMsgsBoth = fixture.debugElement.queryAll(By.css('#designation-form-section .grid-2 .field-error-msg'));
        expect(errorMsgsBoth.length).toBe(2);
    });
});

describe('Preparation UI DOM: Real click on "Ir a Declaración Jurada" and navigation scrolling', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    beforeEach(async () => {
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible')) return { ...testResponsible, esTitularActual: true };
                if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true }] };
                if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: false, responsableVigente: testResponsible };
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo(testUploadBatch),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['mock-excel'])),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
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

        router = TestBed.inject(Router);
        spyOn(router, 'navigate').and.resolveTo(true);
        spyOn(router, 'navigateByUrl').and.resolveTo(true);

        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        await component.load();
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('displays banner CTA "Ir a Declaración Jurada" when responsible is active and declaration is pending', () => {
        expect(component.responsible).not.toBeNull();
        expect(component.compliance?.declaracionAceptada).toBeFalse();
        expect(component.contextualUniversityAction.actionLabel).toBe('Ir a Declaración Jurada');
        expect(component.contextualUniversityAction.actionStep).toBe(2);

        const bannerBtn = fixture.debugElement.query(By.css('.banner-action button'));
        expect(bannerBtn).not.toBeNull();
        expect(bannerBtn.nativeElement.textContent.trim()).toBe('Ir a Declaración Jurada');
    });

    it('clicking "Ir a Declaración Jurada" when universityStep == 2 triggers scroll and focus to declarationSection', async () => {
        expect(component.universityStep).toBe(2);

        const declSection = fixture.debugElement.query(By.css('#declarationSection'));
        expect(declSection).not.toBeNull();

        const scrollSpy = spyOn(declSection.nativeElement, 'scrollIntoView').and.callThrough();

        const bannerBtn = fixture.debugElement.query(By.css('.banner-action button'));
        bannerBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.universityStep).toBe(2);
        expect(scrollSpy).toHaveBeenCalled();
    });

    it('clicking "Ir a Declaración Jurada" when universityStep != 2 changes step to 2 and scrolls to declarationSection', async () => {
        component.universityStep = 1;
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.universityStep as number).toBe(1);

        const scrollSpy = spyOn(HTMLElement.prototype, 'scrollIntoView').and.callThrough();

        const bannerBtn = fixture.debugElement.query(By.css('.banner-action button'));
        bannerBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.universityStep as number).toBe(2);
        const declSection = fixture.debugElement.query(By.css('#declarationSection'));
        expect(declSection).not.toBeNull();
        expect(scrollSpy).toHaveBeenCalled();
    });
});

describe('Preparation UI DOM: Wizard sequential flow 1 -> 2 -> 3 -> 4 without skipping Step 3', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    const testProgressPendingUploads = {
        ...testMyProgress,
        loteVigenteId: null,
        numeroVersion: null,
        recibidoAt: null,
        preguntasRecibidas: 0,
        porcentaje: 0,
        categorias: [
            {
                categoriaId: testCat.id,
                procesoCategoriaId: 'pc-1',
                codigo: 'CIRUGIA_GENERAL',
                nombre: 'Cirugía General',
                orden: 1,
                esperado: 25,
                recibido: 0,
                faltante: 25,
                completo: false
            }
        ]
    };

    beforeEach(async () => {
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible')) return { ...testResponsible, esTitularActual: true };
                if (path.includes('/users')) return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD', habilitado: true }] };
                if (path.includes('/compliance')) return { ...testCompliance, declaracionAceptada: true, responsableVigente: testResponsible };
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo(testUploadBatch),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['mock-excel'])),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            getMyProgress: jasmine.createSpy().and.resolveTo(testProgressPendingUploads),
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

        router = TestBed.inject(Router);
        spyOn(router, 'navigate').and.resolveTo(true);
        spyOn(router, 'navigateByUrl').and.resolveTo(true);

        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        await component.load();
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('Caso A: Responsible active + declaration accepted + uploads pending -> universityStep expected = 3 and contextual banner offers Step 3', () => {
        expect(component.responsible).not.toBeNull();
        expect(component.compliance?.declaracionAceptada).toBeTrue();
        expect(component.hasUploadedQuestions).toBeFalse();
        expect(component.universityStep as number).toBe(3);

        expect(component.contextualUniversityAction.actionStep).toBe(3);
        expect(component.contextualUniversityAction.actionLabel).toBe('Ir a preparar archivo');

        const bannerBtn = fixture.debugElement.query(By.css('.banner-action button'));
        expect(bannerBtn).not.toBeNull();
        expect(bannerBtn.nativeElement.textContent.trim()).toBe('Ir a preparar archivo');
    });

    it('Caso B: Button in Step 2 after declaration acceptance shows "Continuar a preparar archivo", real click navigates to #prepareFileSection', async () => {
        component.setUniversityStep(2, false);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.universityStep as number).toBe(2);

        const nextStepBtn = fixture.debugElement.query(By.css('#declarationSection .prep-btn-primary'));
        expect(nextStepBtn).not.toBeNull();
        expect(nextStepBtn.nativeElement.textContent.trim()).toBe('Continuar a preparar archivo');

        const scrollSpy = spyOn(HTMLElement.prototype, 'scrollIntoView').and.callThrough();

        nextStepBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.universityStep as number).toBe(3);
        const prepSection = fixture.debugElement.query(By.css('#prepareFileSection'));
        expect(prepSection).not.toBeNull();
        expect(scrollSpy).toHaveBeenCalled();
    });

    it('Caso C: from Step 3 -> CTA "Continuar a carga oficial" real click transitions to Step 4 and scrolls to #officialUploadSection', async () => {
        expect(component.universityStep as number).toBe(3);

        const continueBtn = fixture.debugElement.query(By.css('#prepareFileSection .prep-btn-primary'));
        expect(continueBtn).not.toBeNull();
        expect(continueBtn.nativeElement.textContent.trim()).toBe('Continuar a carga oficial');

        const scrollSpy = spyOn(HTMLElement.prototype, 'scrollIntoView').and.callThrough();

        continueBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.universityStep as number).toBe(4);
        const uploadSection = fixture.debugElement.query(By.css('#officialUploadSection'));
        expect(uploadSection).not.toBeNull();
        expect(scrollSpy).toHaveBeenCalled();
    });

    it('Caso D: verifies that no CTA skips from 2 -> 4 directly', async () => {
        component.setUniversityStep(2, false);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.universityStep as number).toBe(2);

        const declButtons = fixture.debugElement.queryAll(By.css('#declarationSection button'));
        for (const btn of declButtons) {
            const text = btn.nativeElement.textContent.trim();
            expect(text).not.toContain('Continuar a Carga Oficial');
            expect(text).not.toContain('Ir a Carga Oficial');
        }

        const nextStepBtn = fixture.debugElement.query(By.css('#declarationSection .prep-btn-primary'));
        nextStepBtn.nativeElement.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.universityStep as number).not.toBe(4);
        expect(component.universityStep as number).toBe(3);
    });

    it('Caso E: Step 2 Institutional Declaration displays clean layout without exposing SHA-256 digest, while keeping version, publication date, legal text, and reactive CTA', async () => {
        // Set state to pending declaration acceptance during RECEPCION_PREGUNTAS
        component.compliance = { ...component.compliance, declaracionAceptada: false } as any;
        component.setUniversityStep(2, false);
        fixture.detectChanges();
        await fixture.whenStable();

        const declSection = fixture.debugElement.query(By.css('#declarationSection'));
        expect(declSection).not.toBeNull();

        // 1. Digest SHA-256 is not rendered in the template
        expect(declSection.nativeElement.textContent).not.toContain(testProcessContent.textoDigest);
        expect(declSection.nativeElement.textContent).not.toContain('Digest SHA-256');

        // 2. Version and publication date remain visible in the meta bar
        const metaBar = declSection.query(By.css('.declaration-meta-bar'));
        expect(metaBar).not.toBeNull();
        expect(metaBar.nativeElement.textContent).toContain('Versión v1');

        // 3. Notice box text is clear and sober
        const noticeBox = declSection.query(By.css('.declaration-notice-box'));
        expect(noticeBox).not.toBeNull();
        expect(noticeBox.nativeElement.textContent).toContain('Lea detenidamente la Declaración Jurada antes de aceptarla en representación de su institución.');

        // 4. Legal text is intact in .declaration-text-box within .declaration-reading-container
        const readingContainer = declSection.query(By.css('.declaration-reading-container'));
        expect(readingContainer).not.toBeNull();
        expect(readingContainer.query(By.css('.declaration-notice-box'))).toBeNull();
        expect(readingContainer.query(By.css('.declaration-meta-bar'))).toBeNull();

        const textBox = readingContainer.query(By.css('pre.declaration-text-box'));
        expect(textBox).not.toBeNull();
        expect(textBox.nativeElement.textContent.trim()).toBe(testProcessContent.texto.trim());

        // 5. Consent card with checkbox is present inside reading container
        const consentCard = readingContainer.query(By.css('.declaration-consent-card'));
        expect(consentCard).not.toBeNull();
        expect(consentCard.nativeElement.textContent).toContain('He leído y acepto expresamente los términos');

        // 6. Acceptance CTA button is disabled before checking consent
        const ctaBtn = declSection.query(By.css('.declaration-accept-btn'));
        expect(ctaBtn).not.toBeNull();
        expect(ctaBtn.nativeElement.disabled).toBeTrue();

        // 7. Checking consent enables the CTA button
        component.aceptoDeclaration = true;
        fixture.detectChanges();
        await fixture.whenStable();
        expect(ctaBtn.nativeElement.disabled).toBeFalse();

        // 8. Clicking submit invokes acceptDeclaration sending intact digest in background
        const acceptSpy = spyOn(component, 'acceptDeclaration').and.stub();
        ctaBtn.nativeElement.click();
        expect(acceptSpy).toHaveBeenCalled();

        // 9. Redundant 'Paso anterior' button is commented out/removed, but stepper allows returning to Step 1
        const pasoAnteriorBtn = declSection.query(By.css('.prep-btn-outline'));
        expect(pasoAnteriorBtn).toBeNull();

        component.setUniversityStep(1, false);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.universityStep as number).toBe(1);
    });

    it('Caso F: Step 4 displays human-centric layout, hides redundant top download button and technical codes, renders unified progress card and accessible upload dropzone', async () => {
        component.setUniversityStep(4, false);
        fixture.detectChanges();
        await fixture.whenStable();

        const uploadSection = fixture.debugElement.query(By.css('#officialUploadSection'));
        expect(uploadSection).not.toBeNull();

        // 1. "Descargar plantillas" superior no se renderiza (está comentado)
        const headerButtons = uploadSection.queryAll(By.css('h3 + div button'));
        expect(headerButtons.length).toBe(0);

        // 2. Precondiciones texto simplificado
        expect(uploadSection.nativeElement.textContent).toContain('Requisitos previos completos');
        expect(uploadSection.nativeElement.textContent).not.toContain('Requisitos previos: Completos (5 de 5)');

        // 3. Tabs muestran nombre humano (Cirugía General) y NO código técnico (CIRUGIA_GENERAL)
        const tabBtn = uploadSection.query(By.css('.prep-cat-tab-btn'));
        expect(tabBtn).not.toBeNull();
        const tabName = tabBtn.query(By.css('.tab-name'));
        expect(tabName).not.toBeNull();
        expect(tabName.nativeElement.textContent.trim()).toBe('Cirugía General');
        expect(tabBtn.query(By.css('.tab-code'))).toBeNull();

        // 4. Panel de categoría seleccionada no muestra código técnico ni orden oficial
        const panelHeader = uploadSection.query(By.css('.cat-panel-header'));
        expect(panelHeader.nativeElement.textContent).toContain('Cirugía General');
        expect(panelHeader.nativeElement.textContent).not.toContain('CIRUGIA_GENERAL');
        expect(panelHeader.nativeElement.textContent).not.toContain('Orden oficial');

        // 5. Progreso unificado conserva valores correctos (0 de 25 preguntas recibidas, Faltan 25)
        const progressCard = uploadSection.query(By.css('.prep-category-progress-card'));
        expect(progressCard).not.toBeNull();
        expect(progressCard.nativeElement.textContent).toContain('0 de 25 preguntas recibidas');
        expect(progressCard.nativeElement.textContent).toContain('Faltan 25 preguntas por cargar');
        expect(progressCard.nativeElement.textContent).toContain('0%');

        // 6. Descarga contextual sigue visible con texto humano
        const downloadBtn = uploadSection.query(By.css('.cat-actions-toolbar .prep-btn-outline'));
        expect(downloadBtn).not.toBeNull();
        expect(downloadBtn.nativeElement.textContent.trim()).toContain('Descargar plantilla de Cirugía General');
        expect(downloadBtn.nativeElement.textContent).not.toContain('CIRUGIA_GENERAL');

        // 7. Input file accesible en DOM y dropzone inicial
        const fileInput = uploadSection.query(By.css('input[type="file"]'));
        expect(fileInput).not.toBeNull();
        expect(fileInput.nativeElement.accept).toBe('.xlsx');
        expect(uploadSection.query(By.css('.prep-upload-dropzone'))).not.toBeNull();
        expect(uploadSection.nativeElement.textContent).toContain('Selecciona el archivo XLSX desde tu equipo');

        // 8. CTA de subida inicial está deshabilitado si no hay archivo y muestra texto humano
        const uploadBtn = uploadSection.query(By.css('.prep-btn-upload'));
        expect(uploadBtn).not.toBeNull();
        expect(uploadBtn.nativeElement.disabled).toBeTrue();
        expect(uploadBtn.nativeElement.textContent.trim()).toBe('Subir preguntas de Cirugía General');

        // 9. Simulación de selección de archivo: muestra nombre y tamaño, y habilita CTA
        const fakeFile = new File(['mock content'], 'preguntas_cirugia.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        component.onCategoryFileSelected({ target: { files: [fakeFile] } }, testCat.id);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(uploadSection.query(By.css('.prep-upload-dropzone'))).toBeNull();
        const selectedFileCard = uploadSection.query(By.css('.prep-upload-selected-file'));
        expect(selectedFileCard).not.toBeNull();
        expect(selectedFileCard.nativeElement.textContent).toContain('preguntas_cirugia.xlsx');
        expect(selectedFileCard.nativeElement.textContent).toContain('Cambiar archivo');
        expect(uploadBtn.nativeElement.disabled).toBeFalse();

        // 10. Click en upload ejecuta lógica existente de uploadQuestionBatch
        const uploadBatchSpy = spyOn(component, 'uploadCategoryBatch').and.callThrough();
        uploadBtn.nativeElement.click();
        expect(uploadBatchSpy).toHaveBeenCalled();
        expect(session.uploadQuestionBatch).toHaveBeenCalledWith(testProcess.id, fakeFile, testCat.id, jasmine.any(String));
    });
});

describe('Preparation UI: University Responsible Official designation flow (Step 1 enhancements)', () => {
    let session: any;
    let router: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    const memberWithData = {
        id: uniUser.id,
        dni: uniUser.dni,
        nombres: 'Fernando',
        apellidos: 'Campos',
        rol: 'UNIVERSIDAD',
        habilitado: true,
        cargo: 'Decano',
        telefono: '999888777',
        correoInstitucional: 'decano@unmsm.edu.pe'
    };

    const memberWithoutData = {
        id: 'member-empty-id',
        dni: '00003001',
        nombres: 'María',
        apellidos: 'López',
        rol: 'UNIVERSIDAD',
        habilitado: true,
        cargo: undefined,
        telefono: undefined,
        correoInstitucional: undefined
    };

    const memberB = {
        id: 'member-b-id',
        dni: '00004002',
        nombres: 'Carlos',
        apellidos: 'Gómez',
        rol: 'UNIVERSIDAD',
        habilitado: true,
        cargo: 'Director Académico',
        telefono: '+51 987 654 321',
        correoInstitucional: 'director@unmsm.edu.pe'
    };

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible-designations')) return testResponsible;
                if (path.includes('/my-university/responsible')) return null;
                if (path.includes('/users')) return { items: [memberWithData, memberWithoutData, memberB] };
                if (path.includes('/compliance')) return testCompliance;
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo(testUploadBatch),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['mock-excel'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            resolveCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
            extractValidationErrors: (err: any) => err?.error?.error?.details || []
        };
    });

    it('1. formulario inicia correctamente', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(component.showDesignationConfirmModal).toBeFalse();
        expect(component.respCargoTouched).toBeFalse();
        expect(component.respTelefonoTouched).toBeFalse();
        expect(component.respCorreoTouched).toBeFalse();
        expect(component.pendingDesignationMember).toBeNull();
    });

    it('2. selección de miembro', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberB.id;
        component.onResponsibleUserChange(memberB.id);

        expect(component.selectedUserId).toBe(memberB.id);
    });

    it('3. autocompleta cargo si existe', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);

        expect(component.respCargo).toBe('Decano');
        expect(component.isRespCargoValid).toBeTrue();
    });

    it('4. autocompleta teléfono si existe', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);

        expect(component.respTelefono).toBe('999888777');
        expect(component.isRespTelefonoValid).toBeTrue();
    });

    it('5. autocompleta correo si existe', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);

        expect(component.respCorreo).toBe('decano@unmsm.edu.pe');
        expect(component.isRespCorreoValid).toBeTrue();
    });

    it('6. miembro sin datos deja campos editables/vacíos', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithoutData.id;
        component.onResponsibleUserChange(memberWithoutData.id);

        expect(component.respCargo).toBe('');
        expect(component.respTelefono).toBe('');
        expect(component.respCorreo).toBe('');
        expect(component.respCargoTouched).toBeFalse();
        expect(component.respTelefonoTouched).toBeFalse();
        expect(component.respCorreoTouched).toBeFalse();

        component.respCargo = 'Coordinador de Internado';
        expect(component.respCargo).toBe('Coordinador de Internado');
    });

    it('7. cargo obligatorio', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.respCargo = '';
        expect(component.isRespCargoValid).toBeFalse();

        component.respCargo = '   ';
        expect(component.isRespCargoValid).toBeFalse();
    });

    it('8. cargo inválido rechazado', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.respCargo = 'ab';
        expect(component.isRespCargoValid).toBeFalse();

        component.respCargo = '12345';
        expect(component.isRespCargoValid).toBeFalse();

        component.respCargo = '---+++***';
        expect(component.isRespCargoValid).toBeFalse();

        component.respCargo = 'Rector';
        expect(component.isRespCargoValid).toBeTrue();

        component.respCargo = 'Decano';
        expect(component.isRespCargoValid).toBeTrue();

        component.respCargo = 'Director Académico';
        expect(component.isRespCargoValid).toBeTrue();

        component.respCargo = 'Coordinador de Internado';
        expect(component.isRespCargoValid).toBeTrue();

        component.respCargo = 'Responsable de Internado Médico';
        expect(component.isRespCargoValid).toBeTrue();
    });

    it('9. teléfono válido aceptado', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const validTelephones = ['999888777', '01 2654321', '+51 999 888 777', '(01) 2654321', '999-888-777'];
        for (const tel of validTelephones) {
            component.respTelefono = tel;
            expect(component.isRespTelefonoValid).withContext(tel).toBeTrue();
        }
    });

    it('10. teléfono con letras rechazado', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const invalidTelephones = ['999888abc', 'telefono', '12345', '+++---()', '', '   '];
        for (const tel of invalidTelephones) {
            component.respTelefono = tel;
            expect(component.isRespTelefonoValid).withContext(tel).toBeFalse();
        }
    });

    it('11. correo válido aceptado', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const validEmails = [
            'rector@universidad.edu.pe',
            'responsable@universidad.pe',
            'usuario@institucion.gob.pe',
            'responsable@gmail.com',
            'decano@outlook.com'
        ];
        for (const email of validEmails) {
            component.respCorreo = email;
            expect(component.isRespCorreoValid).withContext(email).toBeTrue();
        }
    });

    it('12. correo inválido rechazado', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const invalidEmails = ['invalido', 'invalido@', '@dominio.com', 'correo@dominio', '', '   '];
        for (const email of invalidEmails) {
            component.respCorreo = email;
            expect(component.isRespCorreoValid).withContext(email).toBeFalse();
        }
    });

    it('13. botón deshabilitado con formulario inválido', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = '';
        component.respCargo = 'Decano';
        component.respTelefono = '999888777';
        component.respCorreo = 'decano@unmsm.edu.pe';
        expect(component.isDesignationFormValid).toBeFalse();

        component.selectedUserId = memberWithData.id;
        component.respCargo = '';
        expect(component.isDesignationFormValid).toBeFalse();

        component.respCargo = 'Decano';
        component.respTelefono = 'invalido';
        expect(component.isDesignationFormValid).toBeFalse();

        component.respTelefono = '999888777';
        component.respCorreo = 'invalido';
        expect(component.isDesignationFormValid).toBeFalse();

        component.respCorreo = 'decano@unmsm.edu.pe';
        expect(component.isDesignationFormValid).toBeTrue();
    });

    it('14. submit válido abre confirmación', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);

        session.request.calls.reset();

        component.initiateDesignation();

        expect(component.showDesignationConfirmModal).toBeTrue();
        expect(component.pendingDesignationMember).toEqual(memberWithData);
        expect(session.request).not.toHaveBeenCalledWith(
            'POST',
            jasmine.stringMatching(/responsible-designations/),
            jasmine.anything()
        );
    });

    it('15. cancelar confirmación NO llama al backend', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);
        component.initiateDesignation();
        expect(component.showDesignationConfirmModal).toBeTrue();

        session.request.calls.reset();

        component.cancelDesignation();

        expect(component.showDesignationConfirmModal).toBeFalse();
        expect(component.pendingDesignationMember).toBeNull();
        expect(session.request).not.toHaveBeenCalled();
    });

    it('16. confirmar ejecuta una sola designación', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);
        component.initiateDesignation();

        session.request.calls.reset();

        await component.confirmDesignation();

        expect(component.showDesignationConfirmModal).toBeFalse();
        const designationCalls = session.request.calls.all().filter((c: any) =>
            c.args[0] === 'POST' && c.args[1].includes('/responsible-designations')
        );
        expect(designationCalls.length).toBe(1);
        expect(designationCalls[0].args[2]).toEqual({
            usuarioId: memberWithData.id,
            cargo: 'Decano',
            telefono: '999888777',
            correo: 'decano@unmsm.edu.pe'
        });
        expect(component.notice).toContain('Responsable oficial designado con éxito');
    });

    it('17. cambio de miembro actualiza datos correctamente', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);

        expect(component.respCargo).toBe('Decano');
        expect(component.respTelefono).toBe('999888777');
        expect(component.respCorreo).toBe('decano@unmsm.edu.pe');

        component.selectedUserId = memberB.id;
        component.onResponsibleUserChange(memberB.id);

        expect(component.respCargo).toBe('Director Académico');
        expect(component.respTelefono).toBe('+51 987 654 321');
        expect(component.respCorreo).toBe('director@unmsm.edu.pe');
    });

    it('18. no hay doble submit', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);
        component.busy = true;

        session.request.calls.reset();

        await component.confirmDesignation();
        await component.designateResponsible();

        expect(session.request).not.toHaveBeenCalledWith(
            'POST',
            jasmine.stringMatching(/responsible-designations/),
            jasmine.anything()
        );
    });

    it('19. caso de auto-designación sigue funcionando', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        expect(session.profile.value.id).toBe(memberWithData.id);
        component.selectedUserId = memberWithData.id;
        component.onResponsibleUserChange(memberWithData.id);

        expect(component.isDesignationFormValid).toBeTrue();

        await component.confirmDesignation();

        expect(session.request).toHaveBeenCalledWith(
            'POST',
            '/processes/' + testProcess.id + '/my-university/responsible-designations',
            {
                usuarioId: memberWithData.id,
                cargo: 'Decano',
                telefono: '999888777',
                correo: 'decano@unmsm.edu.pe'
            }
        );
        expect(component.notice).toContain('Responsable oficial designado con éxito');
    });

    it('20. sanitiza teléfono eliminando letras y caracteres especiales no válidos', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        expect(component.sanitizeTelefono('abc999xyz888#@!777')).toBe('999888777');
        expect(component.sanitizeTelefono('abc')).toBe('');
        expect(component.sanitizeTelefono(null)).toBe('');
        expect(component.sanitizeTelefono(undefined)).toBe('');
    });

    it('21. conserva formatos válidos (+51, espacios, guiones, paréntesis)', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        expect(component.sanitizeTelefono('999888777')).toBe('999888777');
        expect(component.sanitizeTelefono('+51 999 888 777')).toBe('+51 999 888 777');
        expect(component.sanitizeTelefono('(01) 2654321')).toBe('(01) 2654321');
        expect(component.sanitizeTelefono('999-888-777')).toBe('999-888-777');
    });

    it('22. limita teléfono a un máximo de 20 caracteres', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        const longInput = '123456789012345678901234567890';
        expect(component.sanitizeTelefono(longInput).length).toBe(20);
        expect(component.sanitizeTelefono(longInput)).toBe('12345678901234567890');
    });

    it('23. onTelefonoInput sanitiza en tiempo real y sincroniza respTelefono e input.value', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        const inputEl = document.createElement('input');
        inputEl.value = 'abc999888777xyz';
        const event = { target: inputEl } as unknown as Event;

        component.onTelefonoInput(event);

        expect(component.respTelefono).toBe('999888777');
        expect(inputEl.value).toBe('999888777');
    });

    it('24. onTelefonoKeyDown bloquea letras pero permite números, caracteres permitidos y teclas de control', () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);

        // Letters should be prevented
        const letterEvent = { key: 'a', preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(letterEvent);
        expect(letterEvent.preventDefault).toHaveBeenCalled();

        // Disallowed symbols should be prevented
        const symbolEvent = { key: '@', preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(symbolEvent);
        expect(symbolEvent.preventDefault).toHaveBeenCalled();

        // Allowed characters should NOT be prevented
        const digitEvent = { key: '9', preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(digitEvent);
        expect(digitEvent.preventDefault).not.toHaveBeenCalled();

        const plusEvent = { key: '+', preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(plusEvent);
        expect(plusEvent.preventDefault).not.toHaveBeenCalled();

        const parenEvent = { key: '(', preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(parenEvent);
        expect(parenEvent.preventDefault).not.toHaveBeenCalled();

        // Control keys should NOT be prevented
        const backspaceEvent = { key: 'Backspace', preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(backspaceEvent);
        expect(backspaceEvent.preventDefault).not.toHaveBeenCalled();

        // Modifier shortcuts (Ctrl+C, Ctrl+V) should NOT be prevented
        const ctrlVEvent = { key: 'v', ctrlKey: true, preventDefault: jasmine.createSpy('preventDefault') } as any;
        component.onTelefonoKeyDown(ctrlVEvent);
        expect(ctrlVEvent.preventDefault).not.toHaveBeenCalled();
    });

    it('25. autocompleta teléfono sanitizándolo si el perfil contenía caracteres inválidos', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const dirtyMember = {
            id: 'dirty-phone-user',
            dni: '00005005',
            nombres: 'Roberto',
            apellidos: 'Díaz',
            rol: 'UNIVERSIDAD',
            habilitado: true,
            cargo: 'Secretario Académico',
            telefono: '(01) 265-4321 anexo 10',
            correoInstitucional: 'secretario@unmsm.edu.pe'
        };
        component.universityMembers.push(dirtyMember as any);

        component.selectedUserId = dirtyMember.id;
        component.onResponsibleUserChange(dirtyMember.id);

        expect(component.respTelefono).toBe('(01) 265-4321  10');
        expect(component.isRespTelefonoValid).toBeTrue();
    });
});

describe('Preparation UI: Toast notifications for DJ acceptance and per-category XLSX upload', () => {
    let session: any;
    let router: any;
    let messageService: any;
    const uniProfile: PrepProfile = { id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' };

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        messageService = {
            add: jasmine.createSpy('add')
        };
        session = {
            profile: new BehaviorSubject(uniProfile),
            state: 'NORMAL',
            administrative: false,
            getMyUniversityId: jasmine.createSpy().and.resolveTo(testUni.id),
            request: jasmine.createSpy().and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) return { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
                if (path.includes('/contents/DECLARACION')) return testProcessContent;
                if (path.includes('/my-university/responsible')) return testResponsible;
                if (path.includes('/users')) return { items: [] };
                if (path.includes('/compliance')) return testCompliance;
                if (path.includes('/declaration-acceptances')) return { id: 'acc-1', aceptado: true };
                return {};
            }),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            uploadQuestionBatch: jasmine.createSpy().and.resolveTo({
                loteId: 'lote-123',
                numeroVersion: 1,
                conteoPreguntas: 25,
                archivoNombreOriginal: 'preguntas.xlsx',
                archivoSha256Hex: 'abc123sha'
            }),
            downloadProcessTemplate: jasmine.createSpy().and.resolveTo(new Blob(['mock'])),
            createCorrectionRequest: jasmine.createSpy().and.resolveTo(testCorrectionRequest),
            getMyProgress: jasmine.createSpy().and.resolveTo(testMyProgress),
            extractValidationErrors: (err: any) => []
        };
    });

    it('emits success Toast when accepting Declaración Jurada and does NOT show inline notice', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router, messageService);
        await component.load();

        component.aceptoDeclaration = true;
        await component.acceptDeclaration();

        expect(messageService.add).toHaveBeenCalledWith({
            severity: 'success',
            summary: 'Declaración Jurada aceptada',
            detail: 'Declaración Jurada aceptada formalmente con éxito.',
            life: 5000
        });
        expect(component.notice).toBe('');
    });

    it('falls back to component.notice when accepting Declaración Jurada without MessageService', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        component.aceptoDeclaration = true;
        await component.acceptDeclaration();

        expect(component.notice).toBe('Declaración Jurada aceptada formalmente con éxito.');
    });

    it('emits success Toast with category name when uploading per-category batch and does NOT show inline notice', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router, messageService);
        await component.load();

        const fakeFile = new File(['mock'], 'cirugia.xlsx');
        component.categorySelectedFiles['cat-1'] = fakeFile;

        await component.uploadCategoryBatch({
            categoriaId: 'cat-1',
            codigo: 'CIR-01',
            nombre: 'Cirugía General'
        });

        expect(messageService.add).toHaveBeenCalledWith({
            severity: 'success',
            summary: 'Carga registrada correctamente',
            detail: 'Cirugía General: 25 preguntas registradas en la carga oficial v1.',
            life: 5000
        });
        expect(component.notice).toBe('');
    });

    it('emits success Toast using category code if name is absent', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router, messageService);
        await component.load();

        const fakeFile = new File(['mock'], 'cirugia.xlsx');
        component.categorySelectedFiles['cat-1'] = fakeFile;

        await component.uploadCategoryBatch({
            categoriaId: 'cat-1',
            codigo: 'CIR-01'
        });

        expect(messageService.add).toHaveBeenCalledWith({
            severity: 'success',
            summary: 'Carga registrada correctamente',
            detail: 'CIR-01: 25 preguntas registradas en la carga oficial v1.',
            life: 5000
        });
        expect(component.notice).toBe('');
    });

    it('falls back to component.notice when uploading per-category batch without MessageService', async () => {
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testProcess.id } } } as any;
        const component = new PreparacionProcessComponent(session, route, router);
        await component.load();

        const fakeFile = new File(['mock'], 'cirugia.xlsx');
        component.categorySelectedFiles['cat-1'] = fakeFile;

        await component.uploadCategoryBatch({
            categoriaId: 'cat-1',
            codigo: 'CIR-01',
            nombre: 'Cirugía General'
        });

        expect(component.notice).toBe('Cirugía General: 25 preguntas registradas en la carga oficial v1.');
    });
});






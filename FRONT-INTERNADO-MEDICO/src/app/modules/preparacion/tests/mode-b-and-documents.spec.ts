import { BehaviorSubject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import {
    testProcess,
    testProcessCategory,
    testProcessUniversity,
    adminProfile,
} from './preparacion-fixtures';

describe('Preparation UI: Phase 9 Mode B & Official PDF Exam Documents', () => {
    let session: any;
    let router: any;
    let activatedRoute: any;
    let component: PreparacionProcessComponent;

    beforeEach(() => {
        router = {
            navigate: jasmine.createSpy('navigate').and.resolveTo(true),
            navigateByUrl: jasmine.createSpy('navigateByUrl').and.resolveTo(true)
        };
        activatedRoute = {
            snapshot: {
                data: { creating: false },
                paramMap: {
                    get: jasmine.createSpy('get').and.returnValue(testProcess.id)
                }
            }
        };
        const mockProcess = { ...testProcess, modo: 'B', estado: 'GENERADO', revision: '1' };
        session = {
            profile: new BehaviorSubject({ ...adminProfile, rol: 'SUPERADMIN' }),
            state: 'NORMAL',
            administrative: true,
            getMyUniversityId: jasmine.createSpy('getMyUniversityId').and.resolveTo(null),
            request: jasmine.createSpy('request').and.callFake(async (method: string, path: string) => {
                if (path === '/processes/' + testProcess.id) {
                    return { ...mockProcess };
                }
                if (path.includes('/categories')) return { items: [testProcessCategory] };
                if (path.includes('/universities')) return { items: [testProcessUniversity] };
                return {};
            }),
            downloadExamDocument: jasmine.createSpy('downloadExamDocument').and.resolveTo(new Blob(['dummy-pdf'], { type: 'application/pdf' })),
            downloadExamAnswerKey: jasmine.createSpy('downloadExamAnswerKey').and.resolveTo(new Blob(['dummy-key-pdf'], { type: 'application/pdf' })),
            getModeBReadiness: jasmine.createSpy('getModeBReadiness').and.resolveTo({
                procesoId: testProcess.id,
                modo: 'B',
                ready: true,
                totalRequeridas: 100,
                preguntasEfectivas: 100,
                respuestasProtegidas: 100,
                faltantes: 0,
                categorias: []
            }),
            revealProtectedAnswer: jasmine.createSpy('revealProtectedAnswer').and.resolveTo({
                versionId: 'v-123',
                posicion: 3,
                letra: 'C'
            }),
            getCorrectionRequests: jasmine.createSpy('getCorrectionRequests').and.resolveTo([]),
            getProcessUploads: jasmine.createSpy('getProcessUploads').and.resolveTo([]),
            getDashboard: jasmine.createSpy('getDashboard').and.resolveTo(null),
            getProcessSelectionConfig: jasmine.createSpy('getProcessSelectionConfig').and.resolveTo(null),
            getProcessExperts: jasmine.createSpy('getProcessExperts').and.resolveTo([]),
            getAvailableExperts: jasmine.createSpy('getAvailableExperts').and.resolveTo([]),
            getSelectionProgress: jasmine.createSpy('getSelectionProgress').and.resolveTo(null),
            getReviewSummary: jasmine.createSpy('getReviewSummary').and.resolveTo(null),
            getReviewQuestions: jasmine.createSpy('getReviewQuestions').and.resolveTo([]),
            getReviewReadiness: jasmine.createSpy('getReviewReadiness').and.resolveTo(null),
            listAvailableDeclarations: jasmine.createSpy('listAvailableDeclarations').and.resolveTo([]),
            getProcessReadiness: jasmine.createSpy('getProcessReadiness').and.resolveTo(null),
            getProcessSelectionReadiness: jasmine.createSpy('getProcessSelectionReadiness').and.resolveTo(null)
        };

        component = new PreparacionProcessComponent(session, activatedRoute, router);
        component.process = mockProcess as any;
    });

    it('1. Mode B enables template download and question upload', () => {
        component.process!.modo = 'B';
        component.process!.estado = 'RECEPCION_PREGUNTAS';
        component.process!.etapaAbierta = true;
        component.compliance = { declaracionAceptada: true } as any;
        component.responsible = { esTitularActual: true } as any;
        session.profile.next({ ...adminProfile, rol: 'UNIVERSIDAD' });

        expect(component.canDownloadTemplate).toBeTrue();
        expect(component.canUploadQuestions).toBeTrue();
        expect(component.allPreconditionsMet).toBeTrue();
    });

    it('2. downloadExamDocument calls session service and updates notice', async () => {
        spyOn(component, 'notifySuccess');
        spyOn(window.URL, 'createObjectURL').and.returnValue('blob:dummy');
        spyOn(window.URL, 'revokeObjectURL').and.callThrough();

        await component.downloadExamDocument();

        expect(session.downloadExamDocument).toHaveBeenCalledWith(testProcess.id);
        expect(component.notifySuccess).toHaveBeenCalledWith('Descarga completada', 'Cuadernillo de examen descargado correctamente en formato PDF.', 3000);
        expect(component.notice).toBe('');
        expect(component.downloadingDocument).toBeFalse();
    });

    it('3. downloadExamAnswerKey calls session service for SUPERADMIN in Mode B', async () => {
        spyOn(window.URL, 'createObjectURL').and.returnValue('blob:dummy-key');
        spyOn(window.URL, 'revokeObjectURL').and.callThrough();

        await component.downloadExamAnswerKey();

        expect(session.downloadExamAnswerKey).toHaveBeenCalledWith(testProcess.id);
        expect(component.notice).toContain('Clave oficial de respuestas descargada');
        expect(component.downloadingAnswerKey).toBeFalse();
    });

    it('4. revealProtectedAnswer loads single answer and closeRevealedAnswer resets state (Zero-Decrypt)', async () => {
        expect(component.revealedAnswer).toBeNull();

        await component.revealProtectedAnswer('v-123');

        expect(session.revealProtectedAnswer).toHaveBeenCalledWith(testProcess.id, 'v-123');
        expect(component.revealedAnswer).toEqual({
            versionId: 'v-123',
            posicion: 3,
            letra: 'C'
        });

        component.closeRevealedAnswer();
        expect(component.revealedAnswer).toBeNull();
    });

    it('5. closeReviewQuestionModal clears revealedAnswer immediately to prevent persistent exposure', () => {
        component.revealedAnswer = {
            versionId: 'v-123',
            posicion: 3,
            letra: 'C'
        };

        component.closeReviewQuestionModal();

        expect(component.revealedAnswer).toBeNull();
    });
});

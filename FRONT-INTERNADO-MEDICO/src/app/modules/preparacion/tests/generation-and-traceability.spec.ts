import { BehaviorSubject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import {
    testProcess,
    testProcessCategory,
    testProcessUniversity,
    adminProfile,
    testExamGenerationSummary,
    testTraceabilityItem,
    testQuestionLineage
} from './preparacion-fixtures';

describe('Preparation UI: Phase 8 Formal Closure, Immutable Exam Generation & Administrative Traceability', () => {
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
        const mockProcess = { ...testProcess, estado: 'REVISION_EXAMEN', revision: '1' };
        session = {
            profile: new BehaviorSubject(adminProfile),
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
            closeProcess: jasmine.createSpy('closeProcess').and.callFake(async () => {
                mockProcess.estado = 'CERRADO';
                mockProcess.revision = '2';
                return {
                    procesoId: testProcess.id,
                    estado: 'CERRADO',
                    rowVersion: '2'
                };
            }),
            generateExam: jasmine.createSpy('generateExam').and.callFake(async () => {
                mockProcess.estado = 'GENERADO';
                mockProcess.revision = '3';
                return testExamGenerationSummary;
            }),
            getExamGenerationSummary: jasmine.createSpy('getExamGenerationSummary').and.resolveTo(testExamGenerationSummary),
            getTraceabilityMap: jasmine.createSpy('getTraceabilityMap').and.resolveTo({
                data: [testTraceabilityItem],
                total: 1
            }),
            getQuestionLineage: jasmine.createSpy('getQuestionLineage').and.resolveTo(testQuestionLineage),
            downloadTraceabilityXlsx: jasmine.createSpy('downloadTraceabilityXlsx').and.resolveTo(new Blob([new Uint8Array([0x50, 0x4b, 3, 4])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
            downloadAnswerKeyTemplate: jasmine.createSpy('downloadAnswerKeyTemplate').and.resolveTo(new Blob([new Uint8Array([0x50, 0x4b, 3, 4])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })),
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

    it('1. closeProcess performs formal closure and updates state to CERRADO', async () => {
        expect(component.closingProcess).toBeFalse();
        await component.closeProcess();

        expect(session.closeProcess).toHaveBeenCalledWith(testProcess.id, '1');
        expect(component.process?.estado).toBe('CERRADO');
        expect(component.process?.revision).toBe('2');
        expect(component.notice).toContain('cerrado formalmente');
        expect(component.closingProcess).toBeFalse();
    });

    it('2. generateExam triggers atomic composition and loads generation summary', async () => {
        component.process!.estado = 'CERRADO';
        await component.generateExam();

        expect(session.generateExam).toHaveBeenCalledWith(testProcess.id, '1');
        expect(component.generationSummary).toEqual(testExamGenerationSummary);
        expect(component.notice).toContain('generado y sellado');
        expect(component.generatingExam).toBeFalse();
    });

    it('3. loadGenerationSummary retrieves the canonical digest and breakdown', async () => {
        await component.loadGenerationSummary(testProcess.id);

        expect(session.getExamGenerationSummary).toHaveBeenCalledWith(testProcess.id);
        expect(component.generationSummary?.composicionDigest).toBe(testExamGenerationSummary.composicionDigest);
        expect(component.generationSummary?.categorias.length).toBe(1);
        expect(component.generationSummary?.categorias[0].rangoNumeros).toEqual({ inicio: 1, fin: 40 });
    });

    it('4. loadTraceability loads items complying with Zero-Decrypt and supports filtering', async () => {
        component.traceabilityCatFilter = 'cat-cirugia';
        component.traceabilitySearch = 'CIR-L1';

        await component.loadTraceability(testProcess.id, true);

        expect(session.getTraceabilityMap).toHaveBeenCalledWith(testProcess.id, {
            categoriaId: 'cat-cirugia',
            universidadId: undefined,
            search: 'CIR-L1'
        });
        expect(component.traceabilityItems.length).toBe(1);
        expect(component.traceabilityTotal).toBe(1);
        expect(component.traceabilityItems[0].numeroFinal).toBe(1);
        expect(component.traceabilityItems[0].codigoPreguntaSnapshot).toBe('CIR-L1-P01');

        // Verify Zero-Decrypt: no plaintext question body exposed
        const item = component.traceabilityItems[0] as any;
        expect(item.enunciado).toBeUndefined();
        expect(item.alternativas).toBeUndefined();
    });

    it('5. viewQuestionLineage opens modal and loads forensic lineage', async () => {
        expect(component.lineageModalOpen).toBeFalse();
        await component.viewQuestionLineage(1);

        expect(session.getQuestionLineage).toHaveBeenCalledWith(testProcess.id, 1);
        expect(component.lineageModalOpen).toBeTrue();
        expect(component.selectedQuestionLineage).toEqual(testQuestionLineage);
        expect(component.selectedQuestionLineage?.loteSha256).toBeDefined();
        expect(component.selectedQuestionLineage?.eventosAuditoria.length).toBe(1);

        component.closeLineageModal();
        expect(component.lineageModalOpen).toBeFalse();
        expect(component.selectedQuestionLineage).toBeNull();
    });

    it('6. exportTraceability downloads official XLSX file', async () => {
        spyOn(URL, 'createObjectURL').and.returnValue('blob:traceability');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');
        spyOn(component, 'notifySuccess');
        expect(component.downloadingTraceabilityXlsx).toBeFalse();
        await component.exportTraceability();

        expect(session.downloadTraceabilityXlsx).toHaveBeenCalledWith(testProcess.id);
        expect(component.notifySuccess).toHaveBeenCalledWith('Descarga completada', 'Reporte oficial de trazabilidad descargado correctamente.', 3000);
        expect(component.downloadingTraceabilityXlsx).toBeFalse();
    });

    it('7. nextState reflects transitions for CERRADO and GENERADO', () => {
        component.process!.estado = 'REVISION_EXAMEN';
        expect(component.nextState).toBe('CERRADO');

        component.process!.estado = 'CERRADO';
        expect(component.nextState).toBe('GENERADO');

        component.process!.estado = 'GENERADO';
        expect(component.nextState).toBeNull();
    });

    it('8. canDownloadAnswerTemplate reflects Mode A and GENERADO administrative gating', () => {
        component.process!.estado = 'GENERADO';
        component.process!.modo = 'A';
        session.administrative = true;
        expect(component.canDownloadAnswerTemplate).toBeTrue();

        // Non-administrative (EXPERTO / UNIVERSIDAD)
        session.administrative = false;
        expect(component.canDownloadAnswerTemplate).toBeFalse();

        // Administrative but Mode B
        session.administrative = true;
        component.process!.modo = 'B';
        expect(component.canDownloadAnswerTemplate).toBeFalse();

        // Administrative Mode A but not GENERADO
        component.process!.modo = 'A';
        component.process!.estado = 'CERRADO';
        expect(component.canDownloadAnswerTemplate).toBeFalse();
        component.process!.estado = 'REVISION_EXAMEN';
        expect(component.canDownloadAnswerTemplate).toBeFalse();
    });

    it('9. downloadAnswerKeyTemplate downloads official template and notifies success', async () => {
        component.process!.estado = 'GENERADO';
        component.process!.modo = 'A';
        session.administrative = true;

        spyOn(URL, 'createObjectURL').and.returnValue('blob:answer-template');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');
        spyOn(component, 'notifySuccess');

        expect(component.downloadingAnswerTemplate).toBeFalse();
        await component.downloadAnswerKeyTemplate();

        expect(session.downloadAnswerKeyTemplate).toHaveBeenCalledWith(testProcess.id);
        expect(URL.createObjectURL).toHaveBeenCalled();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:answer-template');
        expect(component.notifySuccess).toHaveBeenCalledWith(
            'Descarga completada',
            'Plantilla para elaboración de clave descargada correctamente.',
            3000
        );
        expect(component.downloadingAnswerTemplate).toBeFalse();
    });

    it('10. downloadAnswerKeyTemplate handles errors and notifies failure', async () => {
        component.process!.estado = 'GENERADO';
        component.process!.modo = 'A';
        session.administrative = true;
        session.downloadAnswerKeyTemplate.and.rejectWith(new Error('Network error'));
        spyOn<any>(component, 'notify');

        expect(component.downloadingAnswerTemplate).toBeFalse();
        await component.downloadAnswerKeyTemplate();

        expect((component as any).notify).toHaveBeenCalledWith(
            'error',
            'Error de descarga',
            jasmine.stringMatching(/No se pudo descargar la plantilla/),
            3000
        );
        expect(component.downloadingAnswerTemplate).toBeFalse();
    });
});

import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PreparacionSessionService } from '../preparacion-session.service';
import { adminProfile, testProcess, testExamGenerationSummary, testTraceabilityItem, testQuestionLineage } from './preparacion-fixtures';

describe('Traceability download and contextual lineage dialog', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let http: HttpTestingController;
    let messages: jasmine.SpyObj<MessageService>;
    const base = '/api/preparacion/v1/processes/' + testProcess.id + '/traceability';
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const workbook = () => new Blob([new Uint8Array([0x50, 0x4b, 3, 4, 0])], { type: mime });
    const success = 'Reporte oficial de trazabilidad descargado correctamente.';
    const error = 'No se pudo descargar el reporte oficial de trazabilidad. Inténtelo nuevamente.';
    beforeEach(async () => {
        messages = jasmine.createSpyObj<MessageService>('MessageService', ['add']);
        spyOn(PreparacionProcessComponent.prototype, 'ngOnInit');
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule, HttpClientTestingModule],
            declarations: [PreparacionProcessComponent],
            providers: [PreparacionSessionService, { provide: MessageService, useValue: messages }]
        }).compileComponents();
        const session = TestBed.inject(PreparacionSessionService);
        session.profile.next(adminProfile);
        session.state = 'NORMAL';
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        component.initialDetailLoading = false;
        component.process = { ...testProcess, estado: 'GENERADO' };
        component.generationSummary = testExamGenerationSummary;
        component.traceabilityItems = [testTraceabilityItem];
        fixture.detectChanges();
    });
    afterEach(() => { fixture.destroy(); http.verify(); });
    const dialog = () => document.querySelector<HTMLElement>('.prep-lineage-modal')!;

    it('renders the thirty authoritative API items once with their persisted numbers', async () => {
        const items = Array.from({ length: 30 }, (_, i) => ({ ...testTraceabilityItem, numeroFinal: i + 1 }));
        const pending = component.loadTraceability(testProcess.id, true);
        http.expectOne(base).flush({ data: items, total: 30 });
        await pending;
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        expect(root.textContent).toMatch(/Total preguntas en trazabilidad:\s*30/);
        const action = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Ver Linaje'))!;
        const numbers = Array.from(action.closest('table')!.querySelectorAll('tbody tr')).map(row => row.querySelector('td')!.textContent!.trim());
        expect(numbers).toEqual(items.map(q => '#' + q.numeroFinal));
        expect(new Set(numbers).size).toBe(30);
    });

    it('distinguishes question v1 from batch v2 and preserves every historical selection cycle', async () => {
        const pending = component.viewQuestionLineage(3);
        http.expectOne(base + '/3').flush({ data: {
            ...testQuestionLineage, numeroFinal: 3, preguntaVersionNumero: 1,
            lote: { ...testQuestionLineage.lote, numeroVersion: 2 },
            historialSelecciones: ['LIBERADA', 'LIBERADA', 'CONFIRMADA'].map((estado, i) => ({
                id: 'selection-' + i, estado, experto: { id: 'expert', nombres: 'Experto', apellidos: 'Prueba' },
                reservadaAt: '2026-10-01T10:00:00Z',
                liberadaAt: estado === 'LIBERADA' ? '2026-10-01T10:15:00Z' : null,
                confirmadaAt: estado === 'CONFIRMADA' ? '2026-10-01T10:30:00Z' : null
            }))
        } });
        await pending;
        fixture.detectChanges();
        expect(dialog().textContent).toMatch(/Versión de Pregunta:\s*1/);
        expect(dialog().textContent).toMatch(/Versión del Lote:\s*2/);
        expect(dialog().querySelectorAll('.prep-lineage-selection-history').length).toBe(3);
        expect(dialog().textContent).toContain('Pregunta seleccionada y confirmada directamente');
        const history = Array.from(dialog().querySelectorAll('.prep-lineage-selection-history'));
        expect(history[0].textContent).toContain('LIBERADA');
        expect(history[1].textContent).toContain('LIBERADA');
        expect(history[2].textContent).toContain('CONFIRMADA');
        expect(dialog().textContent).toContain(testQuestionLineage.loteSha256);
    });

    it('requests a Blob once, dispatches a named download before toast and releases URL', async () => {
        const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:traceability-test');
        const revoke = spyOn(URL, 'revokeObjectURL');
        let downloaded = '';
        spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) {
            expect(this.isConnected).toBeTrue();
            expect(this.href).toBe('blob:traceability-test');
            expect(messages.add).not.toHaveBeenCalled();
            downloaded = this.download;
        });
        const pending = component.exportTraceability();
        void component.exportTraceability();
        fixture.detectChanges();
        const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(b => b.textContent?.includes('Exportar Trazabilidad'))!;
        expect(button.disabled).toBeTrue();
        const req = http.expectOne(base + '/export');
        expect(req.request.method).toBe('GET');
        expect(req.request.responseType).toBe('blob');
        expect(req.request.withCredentials).toBeTrue();
        req.flush(workbook());
        await pending;
        expect(create).toHaveBeenCalledTimes(1);
        expect(downloaded).toBe('trazabilidad-examen-' + testProcess.anio + '.xlsx');
        expect(revoke).toHaveBeenCalledOnceWith('blob:traceability-test');
        expect(document.querySelector('a[download="' + downloaded + '"]')).toBeNull();
        expect(messages.add).toHaveBeenCalledOnceWith({ severity: 'success', summary: 'Descarga completada', detail: success, life: 3000 });
        expect(component.notice).toBe('');
        expect(component.error).toBe('');
        expect(component.downloadingTraceabilityXlsx).toBeFalse();
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(success);
    });
    for (const [label, blob] of [
        ['empty', new Blob([], { type: mime })],
        ['JSON', new Blob(['{}'], { type: 'application/json' })],
        ['non-ZIP', new Blob(['invalid spreadsheet'], { type: mime })]
    ] as const) {
        it('rejects ' + label + ' response without success or download', async () => {
            const create = spyOn(URL, 'createObjectURL');
            const pending = component.exportTraceability();
            http.expectOne(base + '/export').flush(blob);
            await pending;
            expect(create).not.toHaveBeenCalled();
            expect(messages.add).toHaveBeenCalledOnceWith({ severity: 'error', summary: 'Error de descarga', detail: error, life: 3000 });
            expect(component.notice).toBe('');
            expect(component.downloadingTraceabilityXlsx).toBeFalse();
        });
    }
    it('reports HTTP failure through toast and restores loading', async () => {
        const pending = component.exportTraceability();
        http.expectOne(base + '/export').flush(null, { status: 500, statusText: 'Error' });
        await pending;
        expect(messages.add.calls.mostRecent().args[0].detail).toBe(error);
        expect(component.error).toBe('');
        expect(component.notice).toBe('');
        expect(component.downloadingTraceabilityXlsx).toBeFalse();
    });
    it('cleans the object URL and reports failure if dispatch fails', async () => {
        spyOn(URL, 'createObjectURL').and.returnValue('blob:failure');
        const revoke = spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click').and.throwError('dispatch failed');
        const pending = component.exportTraceability();
        http.expectOne(base + '/export').flush(workbook());
        await pending;
        expect(revoke).toHaveBeenCalledWith('blob:failure');
        expect(messages.add.calls.mostRecent().args[0].severity).toBe('error');
    });
    it('opens from the row, shows contextual loading and preserves all lineage sections', async () => {
        const open = spyOn(component, 'viewQuestionLineage').and.callThrough();
        const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(b => b.textContent?.includes('Ver Linaje'))!;
        button.focus();
        button.click();
        fixture.detectChanges();
        expect(dialog().getAttribute('role')).toBe('dialog');
        expect(dialog().getAttribute('aria-modal')).toBe('true');
        expect(dialog().getAttribute('aria-labelledby')).toBe('lineage-title');
        expect(dialog().querySelector('[role="status"]')).not.toBeNull();
        expect(dialog().textContent).toContain('Pregunta N° Final #1');
        expect(document.activeElement).toBe(dialog());
        expect(document.body.style.overflow).toBe('hidden');
        const req = http.expectOne(base + '/1');
        expect(req.request.method).toBe('GET');
        req.flush({ data: testQuestionLineage });
        await open.calls.mostRecent().returnValue;
        fixture.detectChanges();
        for (const value of ['Código Snapshot', 'Especialidad', 'Universidad de Origen', 'Versión de Pregunta', 'Lote de Carga', 'Fecha de Carga', 'Cargado Por', 'Hash SHA-256', 'Selección y Sustituciones', 'Historial de Observaciones Técnicas', 'Eventos Forenses de Auditoría', testQuestionLineage.loteSha256!, testQuestionLineage.codigoPreguntaSnapshot, testQuestionLineage.preguntaVersionId, 'processes.traceability.list']) {
            expect(dialog().textContent).toContain(value);
        }
        expect(fixture.nativeElement.querySelector('.modal-box #lineage-title')).toBeNull();
        dialog().querySelector<HTMLButtonElement>('[aria-label="Cerrar linaje"]')!.click();
        fixture.detectChanges();
        expect(dialog()).toBeNull();
        expect(document.body.style.overflow).not.toBe('hidden');
        expect(document.activeElement).toBe(button);
    });
    it('keeps errors inside the dialog and closes with the footer', async () => {
        const pending = component.viewQuestionLineage(1);
        http.expectOne(base + '/1').flush(null, { status: 500, statusText: 'Error' });
        await pending;
        fixture.detectChanges();
        expect(dialog().querySelector('[role="alert"]')?.textContent).toBe('No se pudo cargar el linaje de esta pregunta.');
        expect(component.error).toBe('');
        expect(component.lineageLoading).toBeFalse();
        dialog().querySelector<HTMLButtonElement>('footer button')!.click();
        fixture.detectChanges();
        expect(dialog()).toBeNull();
    });
    it('preserves substitution, observation resolution and forensic event details', async () => {
        const pending = component.viewQuestionLineage(1);
        http.expectOne(base + '/1').flush({ data: {
            ...testQuestionLineage, esReemplazo: true,
            sustitucion: { id: 'replacement-test', motivo: 'Motivo técnico de prueba', preguntaDescartadaCodigo: 'ORIGINAL-TEST', sustituidoPor: { id: 'actor', nombres: 'Revisor', apellidos: 'Fixture' }, sustituidoAt: '2026-10-12T00:00:00Z' },
            observaciones: [{ id: 'observation-test', motivo: 'Observación de prueba', estado: 'SUBSANADA', creadoPor: { id: 'actor', nombres: 'Revisor', apellidos: 'Fixture', rol: 'ADMIN' }, creadoEn: '2026-10-12T00:00:00Z', resueltoPor: { id: 'actor', nombres: 'Revisor', apellidos: 'Fixture' }, resolucionMotivo: 'Resolución de prueba', resueltoEn: '2026-10-12T00:00:00Z' }]
        } });
        await pending;
        fixture.detectChanges();
        for (const text of ['Motivo técnico de prueba', 'ORIGINAL-TEST', 'Revisor Fixture', 'Observación de prueba', 'Resolución de prueba', 'SUBSANADA', 'processes.traceability.list']) expect(dialog().textContent).toContain(text);
    });
    it('ignores late responses after close/reopen and has only one dialog', async () => {
        const first = component.viewQuestionLineage(1);
        const reqA = http.expectOne(base + '/1');
        component.closeLineageModal();
        const second = component.viewQuestionLineage(11);
        http.expectOne(base + '/11').flush({ data: { ...testQuestionLineage, numeroFinal: 11 } });
        await second;
        reqA.flush({ data: testQuestionLineage });
        await first;
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('.prep-lineage-modal-backdrop').length).toBe(1);
        expect(component.selectedQuestionLineage?.numeroFinal).toBe(11);
        expect(dialog().textContent).toContain('Pregunta N° Final #11');
        dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        fixture.detectChanges();
        expect(dialog()).toBeNull();
    });
    it('traps Tab within the dialog and restores background scrolling on destruction', async () => {
        const previous = document.body.style.overflow;
        const pending = component.viewQuestionLineage(1);
        http.expectOne(base + '/1').flush({ data: testQuestionLineage });
        await pending;
        fixture.detectChanges();
        const first = dialog().querySelector<HTMLButtonElement>('header button')!;
        const last = dialog().querySelector<HTMLButtonElement>('footer button')!;
        last.focus();
        last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(first);
        first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(last);
        fixture.destroy();
        expect(document.body.style.overflow).toBe(previous);
    });
});

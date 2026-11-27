import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { RouterTestingModule } from '@angular/router/testing';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PreparacionSessionService } from '../preparacion-session.service';
import { adminProfile, testProcess } from './preparacion-fixtures';

describe('Sealed exam booklet downloads', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let http: HttpTestingController;
    let messages: jasmine.SpyObj<MessageService>;
    beforeEach(async () => {
        messages = jasmine.createSpyObj<MessageService>('MessageService', ['add']);
        spyOn(PreparacionProcessComponent.prototype, 'ngOnInit');
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule, HttpClientTestingModule],
            declarations: [PreparacionProcessComponent], providers: [PreparacionSessionService, { provide: MessageService, useValue: messages }]
        }).compileComponents();
        const session = TestBed.inject(PreparacionSessionService);
        session.profile.next(adminProfile);
        session.state = 'NORMAL';
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
        component.initialDetailLoading = false;
        component.process = { ...testProcess, estado: 'GENERADO' };
        component.generationSummary = {
            examenId: 'sealed-exam', procesoId: testProcess.id, totalPreguntas: 5,
            composicionDigest: 'administrative-digest', generadoAt: '2026-10-12T00:00:00Z',
            generadoPor: { id: 'admin', nombres: 'Admin', apellidos: 'Demo', rol: 'ADMIN' },
            categorias: [{ procesoCategoriaId: 'cat', categoriaCodigo: 'CUIDADOS_INTEGRALES', categoriaNombre: 'Cuidados Integrales', orden: 1, cuotaExamen: 5, preguntasGeneradas: 5, rangoNumeros: { inicio: 1, fin: 5 } }]
        };
    });
    afterEach(() => { fixture.destroy(); http.verify(); });
    it('preserves the separate closed-process generation section', () => {
        component.process = { ...testProcess, estado: 'CERRADO' };
        component.generationSummary = null;
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        expect(root.querySelector('.prep-generated-header')).toBeNull();
        expect(root.textContent).toContain('Generar Examen Definitivo');
    });
    it('shows a concise header with actual range, seal, downloads and no refresh', () => {
        const category = component.generationSummary!.categorias[0];
        component.generationSummary = { ...component.generationSummary!, totalPreguntas: 30,
            categorias: [category, { ...category, rangoNumeros: { inicio: 6, fin: 30 } }] };
        fixture.detectChanges();
        const header: HTMLElement = fixture.nativeElement.querySelector('.prep-generated-header');
        expect(header.querySelector('h3')?.textContent?.trim()).toBe('Examen Generado');
        expect(header.querySelector('.prep-generated-title .badge')?.textContent).toContain('SELLADO INMUTABLE');
        expect(header.textContent).toContain('Numeración secuencial del 1 al 30 y protegida contra modificaciones.');
        for (const text of ['1..30', 'triggers', 'Refrescar', 'Examen Generado y Sellado Inmutable']) expect(header.textContent).not.toContain(text);
        expect(header.querySelectorAll('.prep-generated-downloads button').length).toBe(2);
        component.generationSummary = { ...component.generationSummary, categorias: [{ ...category, rangoNumeros: { inicio: 7, fin: 12 } }] };
        expect(component.generatedNumberRange).toEqual({ inicio: 7, fin: 12 });
        component.generationSummary = null;
        expect(component.generatedNumberRange).toBeNull();
    });
    it('renders three stable human-facing columns and preserves seal/digest', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        const table = root.querySelector('.prep-booklet-structure')!;
        expect(Array.from(table.querySelectorAll('th')).map(n => n.textContent?.trim())).toEqual(['Especialidad', 'Preguntas', 'Rango de Numeración']);
        expect(table.querySelectorAll('col').length).toBe(3);
        expect(table.textContent).toContain('Cuidados Integrales');
        expect(table.textContent).toContain('1 – 5');
        expect(table.textContent).not.toContain('CUIDADOS_INTEGRALES');
        expect(root.textContent).toContain('administrative-digest');
        expect(root.textContent).toContain('SELLADO INMUTABLE');
    });
    it('PDF and Word buttons invoke distinct handlers', () => {
        spyOn(component, 'downloadExamDocument');
        spyOn(component, 'downloadExamWord');
        fixture.detectChanges();
        const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
        buttons.find(b => b.textContent?.includes('Cuadernillo (PDF)'))!.click();
        buttons.find(b => b.textContent?.includes('Cuadernillo (Word)'))!.click();
        expect(component.downloadExamDocument).toHaveBeenCalledTimes(1);
        expect(component.downloadExamWord).toHaveBeenCalledTimes(1);
    });
    for (const format of ['PDF', 'Word'] as const) {
        it('downloads ' + format + ' with cookies, Blob, safe filename and success message', fakeAsync(() => {
            spyOn(component, 'load');
            const create = spyOn(URL, 'createObjectURL').and.returnValue('blob:booklet-test');
            const revoke = spyOn(URL, 'revokeObjectURL');
            const anchor = document.createElement('a');
            spyOn(anchor, 'click');
            const originalCreate = document.createElement.bind(document);
            spyOn(document, 'createElement').and.callFake((tag: string) => tag === 'a' ? anchor : originalCreate(tag));
            if (format === 'PDF') void component.downloadExamDocument();
            else void component.downloadExamWord();
            const req = http.expectOne('/api/preparacion/v1/processes/' + testProcess.id + '/exam/document' + (format === 'Word' ? '/docx' : ''));
            expect(req.request.method).toBe('GET');
            expect(req.request.withCredentials).toBeTrue();
            expect(req.request.responseType).toBe('blob');
            req.flush(new Blob(['fixture']));
            flushMicrotasks();
            expect(create).toHaveBeenCalled();
            expect(anchor.download).toBe('cuadernillo-examen-' + (testProcess.anio || 'oficial') + (format === 'Word' ? '.docx' : '.pdf'));
            expect(revoke).toHaveBeenCalledWith('blob:booklet-test');
            const detail = 'Cuadernillo de examen descargado correctamente en formato ' + format + '.';
            expect(messages.add).toHaveBeenCalledOnceWith({ severity: 'success', summary: 'Descarga completada', detail, life: 3000 });
            expect(component.notice).toBe('');
            fixture.detectChanges();
            expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(detail);
            expect(component.load).not.toHaveBeenCalled();
            expect(component.activeToasts.length).toBe(1);
            tick(3000);
            expect(component.activeToasts.length).toBe(0);
            expect(component.downloadingWord).toBeFalse();
            expect(component.downloadingDocument).toBeFalse();
        }));
    }
    it('handles Word errors and repeated clicks without changing the sealed exam', fakeAsync(() => {
        const summary = component.generationSummary;
        void component.downloadExamWord();
        void component.downloadExamWord();
        http.expectOne('/api/preparacion/v1/processes/' + testProcess.id + '/exam/document/docx').flush(null, { status: 500, statusText: 'Error' });
        flushMicrotasks();
        expect(component.error).toContain('No se pudo descargar el cuadernillo en formato Word.');
        expect(component.notice).toBeFalsy();
        expect(component.downloadingWord).toBeFalse();
        expect(component.generationSummary).toBe(summary);
        expect(component.process?.estado).toBe('GENERADO');
    }));
});

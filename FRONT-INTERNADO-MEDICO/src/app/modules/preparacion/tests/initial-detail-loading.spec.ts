import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PreparacionSessionService } from '../preparacion-session.service';

describe('Initial process detail presentation', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: any;
    let resolveProgress: (value: any) => void;
    const process = { id: 'test-process', nombre: 'Proceso ficticio', anio: 2026,
        estado: 'RECEPCION_PREGUNTAS', etapaAbierta: true, revision: '1' };
    const progress = { categorias: [], preguntasRecibidas: 0, preguntasEsperadas: 10, porcentaje: 0 };

    beforeEach(async () => {
        session = {
            profile: new BehaviorSubject({ id: 'test-user', rol: 'UNIVERSIDAD' }),
            administrative: false,
            request: jasmine.createSpy().and.callFake(async (_method: string, path: string) => {
                if (path === '/processes/test-process') return process;
                if (path.endsWith('/responsible')) return { esTitularActual: true };
                if (path.endsWith('/compliance')) return { declaracionAceptada: true };
                if (path.endsWith('/users')) return { items: [] };
                return { numero: 1 };
            }),
            getMyUniversityId: jasmine.createSpy().and.resolveTo('test-university'),
            getProcessUploads: jasmine.createSpy().and.resolveTo([]),
            getCorrectionRequests: jasmine.createSpy().and.resolveTo([]),
            getMyProgress: jasmine.createSpy().and.callFake(() => new Promise(resolve => resolveProgress = resolve)),
            getQuestionBank: jasmine.createSpy().and.resolveTo({ items: [], resumen: null, pagination: null })
        };
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule],
            declarations: [PreparacionProcessComponent],
            providers: [
                { provide: PreparacionSessionService, useValue: session },
                { provide: ActivatedRoute, useValue: { snapshot: { data: {}, paramMap: { get: () => 'test-process' } } } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(PreparacionProcessComponent);
        component = fixture.componentInstance;
    });

    it('hides provisional content and delays the spinner until 150ms', fakeAsync(() => {
        fixture.detectChanges();
        flushMicrotasks();
        fixture.detectChanges();
        expect(component.process).toBeDefined();
        expect(component.initialDetailLoading).toBeTrue();
        expect(fixture.nativeElement.querySelector('.process-hero')).toBeNull();
        expect(fixture.nativeElement.querySelector('.step-indicator')).toBeNull();
        expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
        tick(149);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.pi-spinner')).toBeNull();
        tick(1);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Cargando información');
        resolveProgress(progress);
        flushMicrotasks();
        fixture.detectChanges();
        expect(component.initialDetailLoading).toBeFalse();
        expect(component.initialDetailSpinnerVisible).toBeFalse();
        expect(component.universityStep).toBe(3);
        expect(fixture.nativeElement.querySelector('.process-hero').textContent).toContain('Proceso ficticio');
        expect(fixture.nativeElement.querySelector('.prep-initial-detail-loading')).toBeNull();
    }));

    it('never shows a spinner after a fast load', fakeAsync(() => {
        session.getMyProgress.and.resolveTo(progress);
        fixture.detectChanges();
        flushMicrotasks();
        tick(200);
        expect(component.initialDetailLoading).toBeFalse();
        expect(component.initialDetailSpinnerVisible).toBeFalse();
    }));

    it('ends loading and renders the principal error and retry', fakeAsync(() => {
        session.request.and.rejectWith(new Error('test failure'));
        fixture.detectChanges();
        flushMicrotasks();
        tick(200);
        fixture.detectChanges();
        expect(component.initialDetailLoading).toBeFalse();
        expect(component.initialDetailSpinnerVisible).toBeFalse();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
        expect(fixture.nativeElement.textContent).toContain('Volver a consultar');
    }));

    it('keeps the initial barrier off during later reloads and bank refreshes', fakeAsync(() => {
        session.getMyProgress.and.resolveTo(progress);
        fixture.detectChanges();
        flushMicrotasks();
        component.setUniversityStep(2, false);
        let resolveBank!: (value: any) => void;
        session.getQuestionBank.and.callFake(() => new Promise(resolve => resolveBank = resolve));
        void component.load();
        flushMicrotasks();
        tick(200);
        fixture.detectChanges();
        expect(component.bankLoading).toBeTrue();
        expect(component.initialDetailLoading).toBeFalse();
        expect(component.initialDetailSpinnerVisible).toBeFalse();
        expect(fixture.nativeElement.querySelector('.process-hero')).not.toBeNull();
        expect(component.universityStep).toBe(2);
        resolveBank({ items: [] });
        flushMicrotasks();
        expect(component.bankLoading).toBeFalse();
    }));

    it('waits for the initial bank request as well', fakeAsync(() => {
        session.getMyProgress.and.resolveTo(progress);
        let resolveBank!: (value: any) => void;
        session.getQuestionBank.and.callFake(() => new Promise(resolve => resolveBank = resolve));
        fixture.detectChanges();
        flushMicrotasks();
        expect(component.bankLoading).toBeTrue();
        expect(component.initialDetailLoading).toBeTrue();
        resolveBank({ items: [] });
        flushMicrotasks();
        expect(component.initialDetailLoading).toBeFalse();
    }));

    it('preserves the category upload indicator without covering the loaded detail', fakeAsync(() => {
        session.getMyProgress.and.resolveTo(progress);
        fixture.detectChanges();
        flushMicrotasks();
        let resolveUpload!: (value: any) => void;
        session.uploadQuestionBatch = jasmine.createSpy().and.callFake(() => new Promise(resolve => resolveUpload = resolve));
        component.categorySelectedFiles['test-category'] = new File(['test'], 'test.xlsx');
        void component.uploadCategoryBatch({ categoriaId: 'test-category', codigo: 'TEST' });
        expect(component.categoryUploading['test-category']).toBeTrue();
        expect(component.initialDetailLoading).toBeFalse();
        resolveUpload({ numeroVersion: 1, conteoPreguntas: 1 });
        flushMicrotasks();
        expect(component.categoryUploading['test-category']).toBeFalse();
        expect(component.initialDetailLoading).toBeFalse();
    }));

    it('settles the barrier when institutional progress fails', fakeAsync(() => {
        session.getMyProgress.and.rejectWith(new Error('test failure'));
        fixture.detectChanges();
        flushMicrotasks();
        tick(200);
        expect(component.initialDetailLoading).toBeFalse();
        expect(component.progressError).toBeTruthy();
        expect(component.initialDetailSpinnerVisible).toBeFalse();
    }));

    it('cancels the pending timer when destroyed', fakeAsync(() => {
        fixture.detectChanges();
        flushMicrotasks();
        fixture.destroy();
        tick(200);
        expect(component.initialDetailSpinnerVisible).toBeFalse();
        resolveProgress(progress);
        flushMicrotasks();
        expect(component.initialDetailSpinnerVisible).toBeFalse();
    }));

    it('does not wait for detail data on the creation screen', fakeAsync(() => {
        TestBed.inject(ActivatedRoute).snapshot.data['creating'] = true;
        fixture.detectChanges();
        tick(200);
        expect(component.initialDetailLoading).toBeFalse();
        expect(session.request).not.toHaveBeenCalled();
    }));
});

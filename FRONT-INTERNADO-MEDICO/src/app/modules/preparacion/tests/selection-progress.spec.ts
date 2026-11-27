import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { PreparacionSessionService, SelectionProgressDto } from '../preparacion-session.service';
import { adminProfile, testProcess, testSelectionProgress, testSelectionConfig } from './preparacion-fixtures';

describe('Administrative selection progress: actual API contract', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: PreparacionSessionService;
    let http: HttpTestingController;
    const progress: SelectionProgressDto = {
        procesoId: testProcess.id, procesoNombre: testProcess.nombre, procesoEstado: 'SELECCION_EXPERTOS',
        totalRequerido: 30, totalConfirmadas: 30, totalReservadas: 0, totalBanco: 30, listoParaRevision: true,
        categorias: Array.from({ length: 6 }, (_, i) => ({
            ...testSelectionProgress.categorias[0], procesoCategoriaId: 'category-' + i,
            nombre: 'Especialidad ' + (i + 1), orden: i + 1, cuotaExamen: 5, bancoTotal: 5,
            confirmadas: 5, reservadas: 0, disponibles: 0, restanteCuota: 0, completada: true, porcentajeAvance: 100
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
        component.process = { ...testProcess, estado: 'SELECCION_EXPERTOS' };
        component.selectionProgress = progress;
        component.selectionConfig = { ...testSelectionConfig, categorias: [{ ...testSelectionConfig.categorias[0], cuotaCubierta: true, expertosCubiertos: true, expertosAsignados: 2 }] };
    });
    afterEach(() => { fixture.destroy(); http.verify(); });
    const text = (element: Element) => element.textContent?.trim();

    it('consumes the actual HTTP envelope without fictitious fields', fakeAsync(() => {
        void component.loadSelectionProgress();
        http.expectOne('/api/preparacion/v1/processes/' + testProcess.id + '/selection-progress').flush({ data: progress, meta: {} });
        flushMicrotasks();
        expect(component.selectionProgress).toEqual(progress);
        expect(Object.keys(component.selectionProgress || {})).not.toContain('totalPreguntas');
        expect(Object.keys(progress)).not.toContain('porcentajeAvance');
        expect(Object.keys(progress.categorias[0])).not.toContain('faltantes');
    }));
    for (const [required, confirmed, expected] of [[30, 30, 100], [30, 15, 50], [30, 0, 0], [0, 30, 0], [30, 40, 100], [30, -1, 0]]) {
        it('derives progress ' + confirmed + '/' + required + ' = ' + expected, () => {
            component.selectionProgress = { ...progress, totalRequerido: required, totalConfirmadas: confirmed };
            expect(component.selectionGlobalProgressPercent).toBe(expected);
        });
    }
    for (const rol of ['ADMIN', 'SUPERADMIN'] as const) {
        it('renders three KPIs, real percentage and seven columns for ' + rol, () => {
            session.profile.next({ ...adminProfile, rol });
            fixture.detectChanges();
            const root: HTMLElement = fixture.nativeElement;
            expect(Array.from(root.querySelectorAll('.prep-selection-kpis .kpi-value')).map(text)).toEqual(['30', '30', '0']);
            expect(root.querySelector('.prep-selection-kpis')?.textContent).not.toContain('% Avance');
            const bar = root.querySelector('.progress-bar-container[role="progressbar"]');
            expect(bar?.getAttribute('aria-valuenow')).toBe('100');
            expect(bar?.textContent?.trim()).toBe('100%');
            expect(bar?.querySelector<HTMLElement>('.progress-bar-fill')?.style.width).toBe('100%');
            expect(Array.from(root.querySelectorAll('.prep-selection-summary-table th')).map(text)).toEqual([
                'Especialidad', 'Cuota Requerida', 'Preguntas en Banco', 'Confirmadas', 'Reservadas', 'Faltantes', 'Estado'
            ]);
            const rows = root.querySelectorAll('.prep-selection-summary-table tbody tr');
            expect(rows.length).toBe(6);
            rows.forEach((row, i) => {
                expect(text(row.children[0])).toBe('Especialidad ' + (i + 1));
                expect(text(row.children[5])).toBe('0');
                expect(text(row.children[6])).toContain('Completada');
            });
            expect(Array.from(root.querySelectorAll('.prep-selection-coverage-table th')).map(text)).toEqual([
                'Especialidad', 'Banco Suficiente', 'Expertos Asignados', 'Cobertura de Expertos'
            ]);
            const coverage = root.querySelector('.prep-selection-coverage-table tbody tr');
            expect(coverage?.textContent).toContain('Suficiente');
            expect(coverage?.textContent).toContain('Cubierta');
            expect(coverage?.children[2].textContent?.trim()).toBe('2');
        });
    }
    it('distinguishes insufficient bank and missing expert coverage', () => {
        component.selectionConfig = { ...testSelectionConfig, categorias: [{ ...testSelectionConfig.categorias[0], cuotaCubierta: false, expertosCubiertos: false }] };
        fixture.detectChanges();
        const table: HTMLElement = fixture.nativeElement.querySelector('.prep-selection-coverage-table');
        expect(table.textContent).toContain('Insuficiente');
        expect(table.textContent).toContain('Sin cobertura');
    });
    it('keeps Finalizar dependent on readiness and busy, never on percentage', () => {
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        const button = Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Finalizar Selecci'));
        expect(button).toBeDefined();
        expect(button?.disabled).toBeFalse();
        component.selectionProgress = { ...progress, listoParaRevision: false };
        fixture.detectChanges();
        expect(component.selectionGlobalProgressPercent).toBe(100);
        expect(button?.disabled).toBeTrue();
        component.selectionProgress = progress;
        component.busy = true;
        fixture.detectChanges();
        expect(button?.disabled).toBeTrue();
    });
    for (const rol of ['EXPERTO', 'UNIVERSIDAD'] as const) {
        it('does not render administrative summaries for ' + rol, () => {
            session.profile.next({ ...adminProfile, rol });
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('.prep-selection-summary-table')).toBeNull();
            expect(fixture.nativeElement.querySelector('.prep-selection-coverage-table')).toBeNull();
        });
    }
});

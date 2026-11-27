import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { PreparacionProcessComponent } from '../preparacion-processes.component';
import { AvailableExpertDto, PreparacionSessionService } from '../preparacion-session.service';
import { adminProfile, expertProfile, testExpert, testProcess, testProcessCategory, testSelectionConfig, testMySelection, testSelectionDto } from './preparacion-fixtures';

describe('Expert HTTP contract through the real service and process template', () => {
    let fixture: ComponentFixture<PreparacionProcessComponent>;
    let component: PreparacionProcessComponent;
    let session: PreparacionSessionService;
    let http: HttpTestingController;
    const base = '/api/preparacion/v1/processes/' + testProcess.id;
    const experts: AvailableExpertDto[] = [4, 5].map(n => ({
        id: '20000000-0000-4000-8000-00000000000' + n,
        dni: '0000200' + n, nombres: 'EXPERTO_' + (n - 3) + '_TEST', apellidos: 'Demo',
        correoInstitucional: null, telefono: null, habilitado: true, alreadyAssigned: false
    }));
    const assigned = { ...testExpert, usuarioId: experts[0].id, dni: experts[0].dni,
        nombres: experts[0].nombres, apellidos: experts[0].apellidos };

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
        component.process = { ...testProcess, estado: 'RECEPCION_PREGUNTAS' };
        component.processCategories = [testProcessCategory];
    });

    afterEach(() => { fixture.destroy(); http.verify(); });

    it('unwraps real data.items into options with UUID values and assigned disabling', fakeAsync(() => {
        void component.loadAvailableExperts(testProcess.id);
        http.expectOne(base + '/available-experts').flush({ data: { items: experts }, meta: {} });
        flushMicrotasks();
        expect(Array.isArray(component.availableExperts)).toBeTrue();
        expect(() => fixture.detectChanges()).not.toThrow();
        const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[name="expertUserSelect"]');
        expect(select.options.length).toBe(3);
        expect(select.options[1].textContent).toContain('EXPERTO_1_TEST Demo');
        expect(select.options[2].textContent).toContain('EXPERTO_2_TEST Demo');
        expect(select.options[1].value).toBe(experts[0].id);
        expect(select.options[2].value).toBe(experts[1].id);
        void component.loadAvailableExperts(testProcess.id);
        http.expectOne(base + '/available-experts').flush({ data: { items: [{ ...experts[0], alreadyAssigned: true }, experts[1]] } });
        flushMicrotasks(); fixture.detectChanges();
        expect(select.options[1].disabled).toBeTrue();
        expect(select.options[1].textContent).toContain('Ya asignado');
        expect(select.options[2].disabled).toBeFalse();
    }));

    it('selects, posts usuarioId, then renders the assigned expert from data.items', fakeAsync(() => {
        void component.loadAvailableExperts(testProcess.id);
        http.expectOne(base + '/available-experts').flush({ data: { items: experts } });
        flushMicrotasks(); fixture.detectChanges(); flushMicrotasks();
        const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[name="expertUserSelect"]');
        select.value = experts[0].id;
        select.dispatchEvent(new Event('change'));
        expect(component.selectedExpertUserId).toBe(experts[0].id);
        void component.assignExpertToProcess();
        const post = http.expectOne(base + '/experts');
        expect(post.request.method).toBe('POST');
        expect(post.request.body).toEqual({ usuarioId: experts[0].id });
        post.flush({ data: assigned }); flushMicrotasks();
        http.expectOne(base + '/experts').flush({ data: { items: [assigned] } });
        http.expectOne(base + '/available-experts').flush({ data: { items: [{ ...experts[0], alreadyAssigned: true }, experts[1]] } });
        http.expectOne(base + '/selection-config').flush({ data: testSelectionConfig });
        flushMicrotasks();
        http.expectOne(base).flush({ data: component.process }); flushMicrotasks();
        http.expectOne(base + '/selection-readiness').flush({ data: { ready: false, checks: [] } });
        flushMicrotasks(); fixture.detectChanges();
        expect(component.assignedExperts).toEqual([assigned]);
        expect(fixture.nativeElement.textContent).toContain('Expertos Asignados al Proceso (1)');
        const root: HTMLElement = fixture.nativeElement;
        expect(Array.from(root.querySelectorAll('tbody tr')).some(row =>
            row.textContent?.includes('EXPERTO_1_TEST Demo') && row.textContent.includes('00002004')
        )).toBeTrue();
        expect(component.availableExperts[0].alreadyAssigned).toBeTrue();

        // Check table structure, colgroup (5 cols) and header (5 cols)
        const table = root.querySelector('.prep-assigned-experts-table');
        expect(table).toBeTruthy();
        const colgroup = table?.querySelector('colgroup');
        expect(colgroup).toBeTruthy();
        const cols = Array.from(colgroup?.querySelectorAll('col') || []);
        expect(cols.length).toBe(5);
        expect(cols[0].classList.contains('col-dni')).toBeTrue();
        expect(cols[1].classList.contains('col-expert')).toBeTrue();
        expect(cols[2].classList.contains('col-state')).toBeTrue();
        expect(cols[3].classList.contains('col-categories')).toBeTrue();
        expect(cols[4].classList.contains('col-actions')).toBeTrue();

        const headers = Array.from(table?.querySelectorAll('thead th') || []).map(th => th.textContent?.trim());
        expect(headers).toEqual(['DNI', 'Experto', 'Estado', 'Categorías Asignadas', 'Acciones']);

        // Check human category name visible and technical code not rendered
        const chipsContainer = table?.querySelector('.prep-expert-chips-container');
        expect(chipsContainer).toBeTruthy();
        const chip = chipsContainer?.querySelector('.chip');
        expect(chip?.textContent?.trim()).toBe('Cirugía General');
        expect(chipsContainer?.textContent).not.toContain('CIRUGIA_GENERAL');

        // Check grouped actions cell and buttons
        const actionsCell = table?.querySelector('.prep-expert-actions-cell');
        expect(actionsCell).toBeTruthy();
        const actionButtons = Array.from(actionsCell?.querySelectorAll('button') || []);
        expect(actionButtons.length).toBeGreaterThanOrEqual(2);
        expect(actionButtons[0].textContent?.trim()).toContain('Categorías');
        expect(actionButtons[1].textContent?.trim()).toContain('Deshabilitar');

        // Toggle status: click "Deshabilitar" -> sends PUT /enabled with expert.id, then updates to "Habilitar"
        actionButtons[1].click();
        const putEnabled = http.expectOne(base + '/experts/' + assigned.id + '/enabled');
        expect(putEnabled.request.method).toBe('PUT');
        expect(putEnabled.request.body).toEqual({ habilitado: false });
        expect(putEnabled.request.headers.get('If-Match')).toBe('"' + assigned.revision + '"');
        expect(assigned.id).not.toBe(assigned.usuarioId);
        expect(assigned.id).not.toBe(assigned.dni);
        putEnabled.flush({ data: { ...assigned, habilitado: false, revision: '2' } });
        flushMicrotasks();
        http.expectOne(base + '/experts').flush({ data: { items: [{ ...assigned, habilitado: false, revision: '2' }] } });
        http.expectOne(base + '/selection-config').flush({ data: testSelectionConfig });
        flushMicrotasks();
        http.expectOne(base).flush({ data: component.process });
        flushMicrotasks();
        fixture.detectChanges();
        const updatedToggleBtn = table?.querySelector('.prep-expert-actions-cell button:nth-child(2)');
        expect(updatedToggleBtn?.textContent?.trim()).toContain('Habilitar');
    }));

    it('sends process category IDs, including multiple and empty selections, and refreshes coverage', fakeAsync(() => {
        const secondId = '60000000-0000-4000-8000-000000000002';
        component.processCategories = [testProcessCategory, { ...testProcessCategory, id: secondId, codigoSnapshot: 'OTRA' }];
        component.openCategoryEditor(assigned);
        expect(component.selectedProcessCategoryIdsForExpert[testProcessCategory.id]).toBeTrue();
        component.selectedProcessCategoryIdsForExpert[secondId] = true;
        for (const ids of [[testProcessCategory.id, secondId], []]) {
            if (!ids.length) {
                component.openCategoryEditor(assigned);
                component.selectedProcessCategoryIdsForExpert = {};
            }
            void component.saveExpertCategories();
            const put = http.expectOne(base + '/experts/' + assigned.id + '/categories');
            expect(put.request.method).toBe('PUT');
            expect(put.request.body).toEqual({ procesoCategoriaIds: ids });
            expect(put.request.body.categoryCodes).toBeUndefined();
            put.flush({ data: assigned }); flushMicrotasks();
            http.expectOne(base + '/experts').flush({ data: { items: [assigned] } });
            http.expectOne(base + '/selection-config').flush({ data: testSelectionConfig });
            flushMicrotasks();
            http.expectOne(base).flush({ data: component.process }); flushMicrotasks();
            http.expectOne(base + '/selection-readiness').flush({ data: { ready: false, checks: [{ code: 'EXPERTOS_ASIGNADOS', completed: !!ids.length }] } });
            flushMicrotasks();
            expect(component.selectionConfig).toEqual(testSelectionConfig);
            expect(component.selectionReadiness?.checks[0].completed).toBe(!!ids.length);
        }
    }));

    it('distinguishes HTTP errors from empty available and assigned lists', fakeAsync(() => {
        void component.loadAvailableExperts(testProcess.id);
        http.expectOne(base + '/available-experts').flush({ error: { message: 'Consulta fallida' } }, { status: 500, statusText: 'Error' });
        void component.loadAssignedExperts(testProcess.id);
        http.expectOne(base + '/experts').flush({ error: { message: 'Consulta fallida' } }, { status: 500, statusText: 'Error' });
        flushMicrotasks(); fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No se pudo consultar expertos disponibles');
        expect(fixture.nativeElement.textContent).toContain('No se pudo consultar expertos asignados');
        expect(fixture.nativeElement.textContent).not.toContain('No hay expertos asignados actualmente');
        expect(fixture.nativeElement.querySelector('select[name="expertUserSelect"]')).toBeNull();
        void component.loadAvailableExperts(testProcess.id);
        http.expectOne(base + '/available-experts').flush({ data: { items: [] } });
        flushMicrotasks(); fixture.detectChanges();
        expect(component.availableExpertsError).toBe('');
        expect(fixture.nativeElement.textContent).toContain('No hay expertos habilitados disponibles');
    }));

    it('renders "Mis Preguntas en Selección" cleanly for EXPERTO without technical codes or unmapped objects', fakeAsync(() => {
        session.profile.next(expertProfile);
        component.process = { ...testProcess, estado: 'SELECCION_EXPERTOS', etapaAbierta: true };
        component.mySelection = testMySelection;
        fixture.detectChanges();

        const root: HTMLElement = fixture.nativeElement;
        const text = root.textContent || '';

        // 1. Title verification
        expect(text).toContain('Mis Preguntas en Selección');
        expect(text).not.toContain('CU-17');
        expect(text).not.toContain('CU-18');
        expect(text).not.toContain('CU-19');

        // 2. Subtitles verification: no "por Mí"
        expect(text).toContain('Preguntas Reservadas (1)');
        expect(text).toContain('Preguntas Confirmadas (0)');
        expect(text).not.toContain('Preguntas Reservadas por Mí');
        expect(text).not.toContain('Preguntas Confirmadas por Mí');

        // 3. No "Refrescar Mis Selecciones" button in DOM
        expect(text).not.toContain('Refrescar Mis Selecciones');

        // 4. No "Universidad de Origen"
        expect(text).not.toContain('Universidad de Origen');

        // 5. Reserved table columns and rows
        const tables = root.querySelectorAll('section.card table');
        expect(tables.length).toBeGreaterThanOrEqual(1);
        const reservadasTable = tables[0];
        const headers = Array.from(reservadasTable.querySelectorAll('th')).map(th => th.textContent?.trim());
        expect(headers).toEqual(['Código', 'Categoría', 'Reservada el', 'Acciones']);

        const firstRowCells = Array.from(reservadasTable.querySelectorAll('tbody tr:first-child td')).map(td => td.textContent?.trim());
        expect(firstRowCells[0]).toContain('CIR-001');
        expect(firstRowCells[1]).toBe('Cirugía General');
        expect(firstRowCells[2]).toContain('28/09/2026');

        // 6. Empty state for confirmadas
        expect(text).toContain('No ha confirmado preguntas de forma definitiva todavía en este proceso.');

        // 7. Confirm modal flow
        expect(component.showConfirmModal).toBeFalse();
        expect(root.querySelector('.prep-modal-backdrop')).toBeNull();

        // Click "Confirmar" in the table
        const confirmBtn: HTMLButtonElement | null = reservadasTable.querySelector('.actions-bar .btn-success');
        expect(confirmBtn).toBeTruthy();
        confirmBtn?.click();
        fixture.detectChanges();

        expect(component.showConfirmModal).toBeTrue();
        expect(component.pendingConfirmQuestionId).toBe(testSelectionDto.preguntaId);
        expect(component.pendingConfirmQuestionCode).toBe('CIR-001');

        const modalBackdrop = root.querySelector('.prep-modal-backdrop');
        expect(modalBackdrop).toBeTruthy();
        const modalDialog = root.querySelector('.prep-modal-dialog');
        expect(modalDialog).toBeTruthy();
        expect(modalDialog?.getAttribute('role')).toBe('dialog');
        expect(modalDialog?.getAttribute('aria-modal')).toBe('true');
        expect(modalDialog?.textContent).toContain('Confirmar pregunta para el examen');
        expect(modalDialog?.textContent).toContain('CIR-001');

        // Click "Cancelar" closes modal
        const cancelBtn: HTMLButtonElement | null = modalDialog?.querySelector('.actions-bar .prep-btn-outline') as any;
        expect(cancelBtn).toBeTruthy();
        cancelBtn?.click();
        fixture.detectChanges();

        expect(component.showConfirmModal).toBeFalse();
        expect(root.querySelector('.prep-modal-backdrop')).toBeNull();

        // 8. Empty state for reservadas
        component.mySelection = { ...testMySelection, reservadas: [], totalReservadas: 0 };
        fixture.detectChanges();
        expect(root.textContent).toContain('No tiene preguntas reservadas actualmente. Navegue al Banco de Preguntas para revisar y reservar preguntas disponibles.');
    }));
});


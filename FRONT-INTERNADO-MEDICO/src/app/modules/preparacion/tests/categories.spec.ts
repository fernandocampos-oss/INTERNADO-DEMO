import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import {
    PreparacionCategoriesComponent,
    PreparacionCategoryComponent
} from '../preparacion-categories.component';
import { PrepCategory } from '../preparacion-session.service';
import { profile, testCat } from './preparacion-fixtures';

describe('Preparation UI: master categories catalog', () => {
    let session: any;
    let router: any;

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(profile),
            state: 'NORMAL',
            administrative: true,
            request: jasmine.createSpy().and.resolveTo({ items: [testCat], nextCursor: null })
        };
    });

    it('lists categories and filters by status', async () => {
        const component = new PreparacionCategoriesComponent(session);
        component.enabled = 'true';
        await component.load();
        expect(session.request).toHaveBeenCalledWith('GET', '/categories?limit=20&habilitada=true');
        expect(component.categories).toEqual([testCat]);
    });

    it('creates category with uppercase normalized code and navigates to detail', async () => {
        session.request.and.resolveTo(testCat);
        const route = { snapshot: { data: { creating: true }, paramMap: { get: () => null } } } as any;
        const component = new PreparacionCategoryComponent(session, route, router);
        component.ngOnInit();
        component.codigo = ' cirugia_general ';
        component.nombre = 'Cirugía General';
        await component.save();
        expect(session.request).toHaveBeenCalledWith('POST', '/categories', { codigo: 'CIRUGIA_GENERAL', nombre: 'Cirugía General' });
        expect(router.navigate).toHaveBeenCalledWith(['/preparacion/categories', testCat.id]);
    });

    it('edits category name and toggles enabled with If-Match revision', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (method === 'PATCH') return { ...testCat, nombre: 'Cirugía Pediátrica', revision: '2' };
            if (method === 'PUT') return { ...testCat, habilitada: false, revision: '3' };
            return testCat;
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testCat.id } } } as any;
        const component = new PreparacionCategoryComponent(session, route, router);
        await component.load();
        expect(component.nombre).toBe(testCat.nombre);

        component.nombre = 'Cirugía Pediátrica';
        await component.save();
        expect(session.request).toHaveBeenCalledWith('PATCH', '/categories/' + testCat.id, { nombre: 'Cirugía Pediátrica' }, '1');
        expect(component.category?.revision).toBe('2');

        component.motivo = 'Deshabilitada temporalmente';
        await component.toggleEnabled();
        expect(session.request).toHaveBeenCalledWith('PUT', '/categories/' + testCat.id + '/enabled', { enabled: false, motivo: 'Deshabilitada temporalmente' }, '2');
        expect(component.category?.habilitada).toBeFalse();
    });

    it('handles 412 REVISION_MISMATCH on category update', async () => {
        session.request.and.callFake(async (method: string) => {
            if (method === 'GET') return testCat;
            throw new HttpErrorResponse({ status: 412 });
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testCat.id } } } as any;
        const component = new PreparacionCategoryComponent(session, route, router);
        await component.load();
        component.nombre = 'Nuevo Nombre Conflicto';
        await component.save();
        expect(component.error).toContain('Otra operación cambió este registro');
    });

    it('computes KPI counts (total, habilitadas, deshabilitadas) and filters displayedCategories locally', () => {
        const catDisabled: PrepCategory = {
            id: '50000000-0000-4000-8000-000000000002',
            codigo: 'PEDIATRIA',
            nombre: 'Pediatría',
            habilitada: false,
            revision: '1'
        };
        const component = new PreparacionCategoriesComponent(session);
        component.categories = [testCat, catDisabled];

        expect(component.totalCount).toBe(2);
        expect(component.habilitadasCount).toBe(1);
        expect(component.deshabilitadasCount).toBe(1);

        // No search term
        expect(component.displayedCategories.length).toBe(2);

        // Search by name
        component.searchTerm = 'pediat';
        expect(component.displayedCategories.length).toBe(1);
        expect(component.displayedCategories[0].codigo).toBe('PEDIATRIA');

        // Search by code
        component.searchTerm = 'CIRUGIA';
        expect(component.displayedCategories.length).toBe(1);
        expect(component.displayedCategories[0].codigo).toBe('CIRUGIA_GENERAL');

        // Search no match
        component.searchTerm = 'inexistente';
        expect(component.displayedCategories.length).toBe(0);
    });

    it('clears filters and reloads categories on clearFilters()', () => {
        const component = new PreparacionCategoriesComponent(session);
        spyOn(component, 'load').and.resolveTo();
        component.enabled = 'false';
        component.searchTerm = 'pediat';

        component.clearFilters();

        expect(component.enabled).toBe('');
        expect(component.searchTerm).toBe('');
        expect(component.load).toHaveBeenCalled();
    });
});

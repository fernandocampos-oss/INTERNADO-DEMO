import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import {
    PreparacionUniversitiesComponent,
    PreparacionUniversityComponent
} from '../preparacion-pages.component';
import { profile, testUni } from './preparacion-fixtures';

describe('Preparation UI: universities catalog and members', () => {
    let session: any;
    let router: any;

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(profile),
            state: 'NORMAL',
            administrative: true,
            request: jasmine.createSpy().and.resolveTo({ items: [testUni], nextCursor: null })
        };
    });

    it('lists universities, filters by code and status, and forwards pagination cursor', async () => {
        const component = new PreparacionUniversitiesComponent(session);
        component.codigo = 'unmsm';
        component.habilitada = 'true';
        await component.load();
        expect(session.request).toHaveBeenCalledWith('GET', '/universities?limit=20&codigo=UNMSM&habilitada=true');
        expect(component.universities).toEqual([testUni]);

        await component.load('next-uuid');
        expect(session.request.calls.mostRecent().args[1]).toContain('cursor=next-uuid');
    });

    it('creates university with uppercase code, and navigates on success', async () => {
        session.request.and.resolveTo(testUni);
        const route = { snapshot: { data: { creating: true }, paramMap: { get: () => null } } } as any;
        const component = new PreparacionUniversityComponent(session, route, router);
        component.ngOnInit();
        component.codigo = ' unmsm ';
        component.nombre = ' Universidad Nacional Mayor de San Marcos ';
        await component.save();
        expect(session.request).toHaveBeenCalledWith('POST', '/universities', { codigo: 'UNMSM', nombre: 'Universidad Nacional Mayor de San Marcos' });
        expect(router.navigate).toHaveBeenCalledWith(['/preparacion/universities', testUni.id]);
    });

    it('edits university name and toggles enabled with If-Match revision', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.includes('/users')) return { items: [] };
            if (method === 'PATCH') return { ...testUni, nombre: 'Nombre Editado', revision: '2' };
            if (method === 'PUT') return { ...testUni, habilitada: false, revision: '3' };
            return testUni;
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testUni.id } } } as any;
        const component = new PreparacionUniversityComponent(session, route, router);
        await component.load();
        expect(component.nombre).toBe(testUni.nombre);

        component.nombre = 'Nombre Editado';
        await component.save();
        expect(session.request).toHaveBeenCalledWith('PATCH', '/universities/' + testUni.id, { nombre: 'Nombre Editado' }, '1');
        expect(component.university?.revision).toBe('2');

        component.motivo = 'Deshabilitación temporal';
        await component.enabled();
        expect(session.request).toHaveBeenCalledWith('PUT', '/universities/' + testUni.id + '/enabled', { enabled: false, motivo: 'Deshabilitación temporal' }, '2');
        expect(component.university?.habilitada).toBeFalse();
    });

    it('shows actionable conflict message on 412 REVISION_MISMATCH for university', async () => {
        session.request.and.callFake(async (method: string) => {
            if (method === 'GET') return testUni;
            throw new HttpErrorResponse({ status: 412 });
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testUni.id } } } as any;
        const component = new PreparacionUniversityComponent(session, route, router);
        await component.load();
        component.nombre = 'Nombre Conflicto';
        await component.save();
        expect(component.error).toContain('Otra operación cambió este registro');
    });
});

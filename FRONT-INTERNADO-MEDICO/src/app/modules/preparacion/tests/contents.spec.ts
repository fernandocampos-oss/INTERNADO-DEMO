import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import {
    PreparacionContentsComponent,
    PreparacionContentComponent
} from '../preparacion-pages.component';
import { PrepContent, PrepVersion } from '../preparacion-session.service';
import { profile, testContent, testVersion } from './preparacion-fixtures';

describe('Preparation UI: functional contents and immutable versioning', () => {
    let session: any;
    let router: any;

    beforeEach(() => {
        router = { navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(profile),
            state: 'NORMAL',
            administrative: true,
            request: jasmine.createSpy().and.resolveTo({ items: [testContent], nextCursor: null })
        };
    });

    it('lists contents, filters by type, status and code', async () => {
        const component = new PreparacionContentsComponent(session);
        component.tipo = 'DECLARACION';
        component.habilitado = 'true';
        component.codigo = 'declaracion';
        await component.load();
        expect(session.request).toHaveBeenCalledWith('GET', '/contents?limit=20&tipo=DECLARACION&habilitado=true&codigo=DECLARACION');
        expect(component.contents).toEqual([testContent]);
    });

    it('creates content with normalized code and navigates on success', async () => {
        session.request.and.resolveTo(testContent);
        const route = { snapshot: { data: { creating: true }, paramMap: { get: () => null } } } as any;
        const component = new PreparacionContentComponent(session, route, router);
        component.ngOnInit();
        component.codigo = ' declaracion_jurada ';
        component.tipo = 'DECLARACION';
        component.nombre = 'Declaración Jurada';
        await component.save();
        expect(session.request).toHaveBeenCalledWith('POST', '/contents', { codigo: 'DECLARACION_JURADA', tipo: 'DECLARACION', nombre: 'Declaración Jurada' });
        expect(router.navigate).toHaveBeenCalledWith(['/preparacion/contents', testContent.id]);
    });

    it('publishes a new immutable version and updates version list', async () => {
        const newV2: PrepVersion = {
            id: '40000000-0000-4000-8000-000000000002',
            contenidoId: testContent.id,
            numero: 2,
            texto: 'Segunda versión de la Declaración Jurada para el examen.',
            textoDigest: 'abcd1234',
            autorId: profile.id,
            publicadaAt: '2026-09-24T12:30:00.000Z'
        };
        let loadCount = 0;
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.includes('/versions?')) return { items: [testContent.ultimaVersion!] };
            if (path.endsWith('/versions') && method === 'POST') return newV2;
            if (method === 'GET' && path === '/contents/' + testContent.id) {
                loadCount++;
                return loadCount === 1 ? testContent : { ...testContent, revision: '3', ultimaVersionNumero: 2 };
            }
            return testContent;
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testContent.id } } } as any;
        const component = new PreparacionContentComponent(session, route, router);
        await component.load();
        expect(component.versions.length).toBe(1);

        component.nuevoTexto = 'Segunda versión de la Declaración Jurada para el examen.';
        await component.publishVersion();
        expect(session.request).toHaveBeenCalledWith('POST', '/contents/' + testContent.id + '/versions', { texto: 'Segunda versión de la Declaración Jurada para el examen.' }, '2');
        expect(component.selectedVersion).toEqual(newV2);
        expect(component.notice).toContain('Versión v2 publicada con éxito');
    });

    it('displays historical version as plain text safely, cannot be edited, and allows draft reuse', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.includes('/versions/1')) return testVersion;
            if (path.includes('/versions?')) return { items: [testContent.ultimaVersion!] };
            return testContent;
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testContent.id } } } as any;
        const component = new PreparacionContentComponent(session, route, router);
        await component.load();

        await component.viewVersion(1);
        expect(session.request).toHaveBeenCalledWith('GET', '/contents/' + testContent.id + '/versions/1');
        expect(component.selectedVersion?.texto).toBe(testVersion.texto);

        // Cannot mutate published version directly; can only copy to draft for a new version
        component.useAsDraft(component.selectedVersion!.texto);
        expect(component.nuevoTexto).toBe(testVersion.texto);
        expect(component.notice).toContain('Texto cargado en el editor');
    });

    it('handles 422 INVALID_TEXT on executable HTML injection attempt', async () => {
        session.request.and.callFake(async (method: string) => {
            if (method === 'GET') return testContent;
            throw new HttpErrorResponse({ status: 422, error: { error: { code: 'INVALID_TEXT' } } });
        });
        const route = { snapshot: { data: { creating: false }, paramMap: { get: () => testContent.id } } } as any;
        const component = new PreparacionContentComponent(session, route, router);
        await component.load();

        component.nuevoTexto = '<script>alert(1)</script>';
        await component.publishVersion();
        expect(component.error).toContain('HTML ejecutable');
    });

    it('computes contents KPIs and filters displayedContents locally with searchTerm', () => {
        const component = new PreparacionContentsComponent(session);
        const item1: PrepContent = { ...testContent, id: '1', codigo: 'DECL_1', tipo: 'DECLARACION', nombre: 'Declaración A', habilitado: true };
        const item2: PrepContent = { ...testContent, id: '2', codigo: 'INST_1', tipo: 'INSTRUCCIONES', nombre: 'Instrucciones B', habilitado: false };
        const item3: PrepContent = { ...testContent, id: '3', codigo: 'INFO_1', tipo: 'INFORMATIVO', nombre: 'Información C', habilitado: true };
        component.contents = [item1, item2, item3];

        expect(component.totalCount).toBe(3);
        expect(component.habilitadosCount).toBe(2);
        expect(component.declaracionesCount).toBe(1);
        expect(component.instruccionesCount).toBe(1);

        component.searchTerm = 'instrucciones';
        expect(component.displayedContents.length).toBe(1);
        expect(component.displayedContents[0].codigo).toBe('INST_1');

        component.searchTerm = 'DECL_1';
        expect(component.displayedContents.length).toBe(1);
        expect(component.displayedContents[0].nombre).toBe('Declaración A');

        component.searchTerm = '';
        expect(component.displayedContents.length).toBe(3);
    });

    it('maps content type public labels, icons and badges accurately in both components', () => {
        const contentsComp = new PreparacionContentsComponent(session);
        expect(contentsComp.getTypeLabel('DECLARACION')).toBe('Declaración Jurada');
        expect(contentsComp.getTypeLabel('INSTRUCCIONES')).toBe('Instrucciones');
        expect(contentsComp.getTypeLabel('INFORMATIVO')).toBe('Informativo');
        expect(contentsComp.getTypeBadgeClass('DECLARACION')).toBe('prep-badge-purple');
        expect(contentsComp.getTypeIcon('DECLARACION')).toBe('pi pi-shield');

        const route = { snapshot: { data: { creating: true }, paramMap: { get: () => null } } } as any;
        const contentComp = new PreparacionContentComponent(session, route, router);
        expect(contentComp.getTypeLabel('DECLARACION')).toBe('Declaración Jurada');
        expect(contentComp.getTypeLabel('INSTRUCCIONES')).toBe('Instrucciones');
        expect(contentComp.getTypeLabel('INFORMATIVO')).toBe('Informativo');
        expect(contentComp.getTypeBadgeClass('DECLARACION')).toBe('prep-badge-purple');
        expect(contentComp.getTypeIcon('DECLARACION')).toBe('pi pi-shield');
    });

    it('clears filters and reloads contents', async () => {
        const component = new PreparacionContentsComponent(session);
        component.tipo = 'DECLARACION';
        component.habilitado = 'true';
        component.codigo = 'TEST';
        component.searchTerm = 'search';

        component.clearFilters();
        expect(component.tipo).toBe('');
        expect(component.habilitado).toBe('');
        expect(component.codigo).toBe('');
        expect(component.searchTerm).toBe('');
        expect(session.request).toHaveBeenCalledWith('GET', '/contents?limit=20');
    });
});

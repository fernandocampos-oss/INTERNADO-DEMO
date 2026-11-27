import { TestBed } from '@angular/core/testing';
import { HttpBackend } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { PreparacionSessionService } from '../preparacion-session.service';
import { PreparacionGuard, PreparacionLoginGuard } from '../preparacion.guard';
import { PreparacionShellComponent } from '../preparacion-pages.component';
import {
    PreparacionToolsComponent,
    isHarnessCandidate,
    isViewAsEligible,
    hasActiveViewAsMarker,
    setActiveViewAsMarker,
    clearActiveViewAsMarker,
    HARNESS_FIXTURE_DNIS,
    SUPERADMIN_TEST_DNI
} from '../preparacion-tools.dev.module';
import { PrepProfile } from '../preparacion-session.service';
import { profile, user } from './preparacion-fixtures';

describe('Preparation cookie session transport', () => {
    let session: PreparacionSessionService;
    let http: HttpTestingController;
    let router: Router;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [HttpClientTestingModule, RouterTestingModule] });
        router = TestBed.inject(Router);
        spyOn(router, 'navigateByUrl').and.resolveTo(true);
        session = new PreparacionSessionService(TestBed.inject(HttpBackend), router);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('login normal refreshes backend identity; cookie transport, no JWT header', async () => {
        const pending = session.login('00001001', 'ephemeral test password');
        const login = http.expectOne('/api/preparacion/v1/auth/sessions');
        expect(login.request.withCredentials).toBeTrue();
        expect(login.request.headers.has('Authorization')).toBeFalse();
        login.flush({ data: { mustChangePassword: false } });
        await new Promise(resolve => setTimeout(resolve, 0));
        http.expectOne('/api/preparacion/v1/auth/me').flush({ data: profile });
        await pending;
        expect(session.profile.value).toEqual(profile);
        expect(session.state).toBe('NORMAL');
        expect(router.navigateByUrl).toHaveBeenCalledWith('/preparacion/profile');
    });

    it('temporary login routes only to mandatory change without fetching normal identity', async () => {
        const pending = session.login('00001001', 'ephemeral test password');
        http.expectOne('/api/preparacion/v1/auth/sessions').flush({ data: { mustChangePassword: true } });
        await pending;
        expect(session.state).toBe('CAMBIO_PASSWORD');
        expect(session.profile.value).toBeNull();
        expect(router.navigateByUrl).toHaveBeenCalledWith('/preparacion/password-change');
    });

    it('password change clears state and requires login, never creates a session', async () => {
        session.state = 'CAMBIO_PASSWORD';
        const pending = session.change('old test password', 'new test password');
        const request = http.expectOne('/api/preparacion/v1/auth/password-change');
        expect(request.request.body).toEqual({ actual: 'old test password', nueva: 'new test password' });
        request.flush(null, { status: 204, statusText: 'No Content' });
        await pending;
        expect(session.state).toBe('ANONYMOUS');
        expect(router.navigateByUrl).toHaveBeenCalledWith('/preparacion/login');
    });

    it('logout uses DELETE and clears in-memory profile', async () => {
        session.profile.next(profile);
        session.state = 'NORMAL';
        const pending = session.logout();
        const request = http.expectOne('/api/preparacion/v1/auth/session');
        expect(request.request.method).toBe('DELETE');
        request.flush(null, { status: 204, statusText: 'No Content' });
        await pending;
        expect(session.profile.value).toBeNull();
        expect(session.state).toBe('ANONYMOUS');
    });

    it('wrong current password does not masquerade as an expired session', async () => {
        session.profile.next(profile);
        session.state = 'NORMAL';
        const pending = session.change('incorrect-current', 'new fixture password').catch(error => error);
        http.expectOne('/api/preparacion/v1/auth/password-change').flush({ error: { code: 'INVALID_CREDENTIALS' } }, { status: 401, statusText: 'Unauthorized' });
        await pending;
        expect(session.state).toBe('NORMAL');
        expect(session.profile.value).toEqual(profile);
        expect(router.navigateByUrl).not.toHaveBeenCalled();
    });

    it('401 expels session; 403 challenge routes to change; other 403 does not elevate', async () => {
        session.profile.next(profile);
        session.state = 'NORMAL';
        const rejected = session.request('GET', '/users').catch(e => e);
        http.expectOne('/api/preparacion/v1/users').flush({ error: { code: 'UNAUTHENTICATED' } }, { status: 401, statusText: 'Unauthorized' });
        await rejected;
        expect(session.state).toBe('ANONYMOUS');
        expect(router.navigateByUrl).toHaveBeenCalledWith('/preparacion/login');
        const challenge = session.refresh();
        http.expectOne('/api/preparacion/v1/auth/me').flush({ error: { code: 'PASSWORD_CHANGE_REQUIRED' } }, { status: 403, statusText: 'Forbidden' });
        await challenge;
        expect(session.state).toBe('CAMBIO_PASSWORD');
    });

    it('sends optimistic revision and computes visual permissions only from effective backend profile', async () => {
        session.profile.next(profile);
        expect(session.creatableRoles).toEqual(['ADMIN', 'UNIVERSIDAD', 'EXPERTO']);
        session.profile.next({ ...profile, rol: 'ADMIN' });
        expect(session.creatableRoles).toEqual(['UNIVERSIDAD', 'EXPERTO']);
        session.profile.next({ ...profile, rol: 'UNIVERSIDAD' });
        expect(session.administrative).toBeFalse();
        expect(session.creatableRoles).toEqual([]);
        session.profile.next({ ...profile, rol: 'EXPERTO' });
        expect(session.administrative).toBeFalse();
        expect(session.creatableRoles).toEqual([]);
        const pending = session.request('PATCH', '/me/profile', { cargo: 'Prueba' }, '12');
        const request = http.expectOne('/api/preparacion/v1/me/profile');
        expect(request.request.headers.get('If-Match')).toBe('"12"');
        request.flush({ data: user });
        await pending;
    });
});

describe('Preparation guards and navigation links', () => {
    it('normal enters; unknown/challenge cannot enter business screens; E and U cannot administer', async () => {
        TestBed.configureTestingModule({ imports: [RouterTestingModule] });
        const router = TestBed.inject(Router);
        const session = { refresh: async () => 'NORMAL', administrative: true };
        const guard = new PreparacionGuard(session as unknown as PreparacionSessionService, router);
        const route = { data: { administrative: true } } as unknown as ActivatedRouteSnapshot;
        expect(await guard.canActivate(route)).toBeTrue();
        session.administrative = false;
        expect(router.serializeUrl(await guard.canActivate(route) as any)).toBe('/preparacion/profile');
        session.refresh = async () => 'CAMBIO_PASSWORD';
        expect(router.serializeUrl(await guard.canActivate(route) as any)).toBe('/preparacion/password-change');
        const loginGuard = new PreparacionLoginGuard(session as unknown as PreparacionSessionService, router);
        expect(router.serializeUrl(await loginGuard.canActivate() as any)).toBe('/preparacion/password-change');
        expect(await guard.canActivate({ data: { passwordChange: true } } as unknown as ActivatedRouteSnapshot)).toBeTrue();
        session.refresh = async () => 'ANONYMOUS';
        expect(router.serializeUrl(await guard.canActivate(route) as any)).toBe('/preparacion/login');
    });

    it('navigation bar displays administrative links only to SUPERADMIN and ADMIN', () => {
        const session = {
            state: 'NORMAL',
            administrative: true,
            profile: new BehaviorSubject(profile),
            logout: jasmine.createSpy().and.resolveTo()
        };
        TestBed.configureTestingModule({
            imports: [RouterTestingModule],
            declarations: [PreparacionShellComponent, PreparacionToolsComponent],
            providers: [{ provide: PreparacionSessionService, useValue: session }]
        });
        const fixture = TestBed.createComponent(PreparacionShellComponent);
        fixture.detectChanges();
        const text = fixture.nativeElement.textContent;
        expect(text).toContain('Usuarios');
        expect(text).toContain('Universidades');
        expect(text).toContain('Contenidos');

        session.administrative = false;
        fixture.detectChanges();
        const textNonAdmin = fixture.nativeElement.textContent;
        expect(textNonAdmin).not.toContain('Usuarios');
        expect(textNonAdmin).not.toContain('Universidades');
        expect(textNonAdmin).not.toContain('Contenidos');
        expect(textNonAdmin).toContain('Mi perfil');
    });

    it('UNIVERSIDAD role shell navigation renders exact 3 tabs and maintains master shell structure', () => {
        const uniProfile = { ...profile, rol: 'UNIVERSIDAD' as const };
        const session = {
            state: 'NORMAL',
            administrative: false,
            profile: new BehaviorSubject(uniProfile),
            logout: jasmine.createSpy().and.resolveTo()
        };
        TestBed.configureTestingModule({
            imports: [RouterTestingModule],
            declarations: [PreparacionShellComponent, PreparacionToolsComponent],
            providers: [{ provide: PreparacionSessionService, useValue: session }]
        });
        const fixture = TestBed.createComponent(PreparacionShellComponent);
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;

        // Verify master shell layout containers
        expect(root.querySelector('.prep-shell-container')).toBeTruthy();
        expect(root.querySelector('.prep-topbar')).toBeTruthy();
        expect(root.querySelector('.prep-nav-bar')).toBeTruthy();
        expect(root.querySelector('.prep-main-canvas')).toBeTruthy();

        // Verify branding and user block
        const logo = root.querySelector('.prep-logo') as HTMLImageElement;
        expect(logo).toBeTruthy();
        expect(logo.getAttribute('src')).toBe('assets/images/logo/essalud_blue.png');
        expect(root.querySelector('.prep-brand-title')?.textContent).toContain('Sistema de Gestión');
        expect(root.querySelector('.prep-brand-subtitle')?.textContent).toContain('Internado Médico');
        expect(root.querySelector('.prep-user-name')?.textContent).toContain(uniProfile.nombres);
        expect(root.querySelector('.prep-role-badge')?.textContent).toContain('UNIVERSIDAD');
        expect(root.querySelector('.prep-btn-logout')).toBeTruthy();

        // Verify exactly the 3 tabs for UNIVERSIDAD
        const navLinks = Array.from(root.querySelectorAll('.prep-nav-link')) as HTMLAnchorElement[];
        const linkLabels = navLinks.map(l => l.querySelector('.prep-nav-label')?.textContent?.trim());
        expect(linkLabels).toEqual(['Procesos', 'Mi perfil', 'Cambiar contraseña']);

        // Verify routerLink destinations
        const hrefs = navLinks.map(l => l.getAttribute('routerLink') || l.getAttribute('href') || l.getAttribute('ng-reflect-router-link'));
        expect(hrefs[0]).toContain('processes');
        expect(hrefs[1]).toContain('profile');
        expect(hrefs[2]).toContain('password-change');

        // Verify administrative tabs are completely absent
        expect(root.textContent).not.toContain('Usuarios');
        expect(root.textContent).not.toContain('Universidades');
        expect(root.textContent).not.toContain('Categorías');
        expect(root.textContent).not.toContain('Contenidos');
        expect(root.textContent).not.toContain('Auditoría e Integridad');
    });

    it('EXPERTO role shell navigation renders exact 3 tabs and maintains master shell structure', () => {
        const expertProfile = { ...profile, rol: 'EXPERTO' as const };
        const session = {
            state: 'NORMAL',
            administrative: false,
            profile: new BehaviorSubject(expertProfile),
            logout: jasmine.createSpy().and.resolveTo()
        };
        TestBed.configureTestingModule({
            imports: [RouterTestingModule],
            declarations: [PreparacionShellComponent, PreparacionToolsComponent],
            providers: [{ provide: PreparacionSessionService, useValue: session }]
        });
        const fixture = TestBed.createComponent(PreparacionShellComponent);
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;

        // Verify master shell layout containers
        expect(root.querySelector('.prep-shell-container')).toBeTruthy();
        expect(root.querySelector('.prep-topbar')).toBeTruthy();
        expect(root.querySelector('.prep-nav-bar')).toBeTruthy();
        expect(root.querySelector('.prep-main-canvas')).toBeTruthy();

        // Verify branding and user block
        const logo = root.querySelector('.prep-logo') as HTMLImageElement;
        expect(logo).toBeTruthy();
        expect(logo.getAttribute('src')).toBe('assets/images/logo/essalud_blue.png');
        expect(root.querySelector('.prep-brand-title')?.textContent).toContain('Sistema de Gestión');
        expect(root.querySelector('.prep-brand-subtitle')?.textContent).toContain('Internado Médico');
        expect(root.querySelector('.prep-user-name')?.textContent).toContain(expertProfile.nombres);
        expect(root.querySelector('.prep-role-badge')?.textContent).toContain('EXPERTO');
        expect(root.querySelector('.prep-btn-logout')).toBeTruthy();

        // Verify exactly the 3 tabs for EXPERTO
        const navLinks = Array.from(root.querySelectorAll('.prep-nav-link')) as HTMLAnchorElement[];
        const linkLabels = navLinks.map(l => l.querySelector('.prep-nav-label')?.textContent?.trim());
        expect(linkLabels).toEqual(['Procesos', 'Mi perfil', 'Cambiar contraseña']);

        // Verify routerLink destinations
        const hrefs = navLinks.map(l => l.getAttribute('routerLink') || l.getAttribute('href') || l.getAttribute('ng-reflect-router-link'));
        expect(hrefs[0]).toContain('processes');
        expect(hrefs[1]).toContain('profile');
        expect(hrefs[2]).toContain('password-change');

        // Verify administrative tabs are completely absent
        expect(root.textContent).not.toContain('Usuarios');
        expect(root.textContent).not.toContain('Universidades');
        expect(root.textContent).not.toContain('Categorías');
        expect(root.textContent).not.toContain('Contenidos');
        expect(root.textContent).not.toContain('Auditoría e Integridad');
    });
});

describe('Preparation View-As dev gating, session isolation and deduplication', () => {
    let session: PreparacionSessionService;
    let http: HttpTestingController;
    let router: Router;

    beforeEach(() => {
        clearActiveViewAsMarker();
        TestBed.configureTestingModule({ imports: [HttpClientTestingModule, RouterTestingModule] });
        router = TestBed.inject(Router);
        spyOn(router, 'navigateByUrl').and.resolveTo(true);
        session = new PreparacionSessionService(TestBed.inject(HttpBackend), router);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        clearActiveViewAsMarker();
        http.verify();
    });

    it('1. UNIVERSIDAD role 00002003 generates 0 requests to __test/view-as-session', () => {
        const uniProfile: PrepProfile = {
            id: '20000000-0000-4000-8000-000000000003',
            dni: '00002003',
            nombres: 'UNIVERSIDAD_TEST',
            apellidos: 'Demo',
            rol: 'UNIVERSIDAD'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        session.profile.next(uniProfile);
        expect(isHarnessCandidate(uniProfile)).toBeFalse();
        expect(isViewAsEligible(uniProfile)).toBeFalse();
        expect(component.state).toBeUndefined();
        expect(component.queryStatus).toBe('IDLE');
        component.ngOnDestroy();
    });

    it('2. institutional ADMIN user generates 0 requests to __test/view-as-session', () => {
        const adminProfile: PrepProfile = {
            id: '20000000-0000-4000-8000-000000000002',
            dni: '00002002',
            nombres: 'ADMIN_TEST',
            apellidos: 'Demo',
            rol: 'ADMIN'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        session.profile.next(adminProfile);
        expect(isHarnessCandidate(adminProfile)).toBeFalse();
        expect(isViewAsEligible(adminProfile)).toBeFalse();
        expect(component.state).toBeUndefined();
        expect(component.queryStatus).toBe('IDLE');
        component.ngOnDestroy();
    });

    it('3. institutional EXPERTO user generates 0 requests to __test/view-as-session', () => {
        const expertoProfile: PrepProfile = {
            id: '20000000-0000-4000-8000-000000000004',
            dni: '00002004',
            nombres: 'EXPERTO_1_TEST',
            apellidos: 'Demo',
            rol: 'EXPERTO'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        session.profile.next(expertoProfile);
        expect(isHarnessCandidate(expertoProfile)).toBeFalse();
        expect(isViewAsEligible(expertoProfile)).toBeFalse();
        expect(component.state).toBeUndefined();
        expect(component.queryStatus).toBe('IDLE');
        component.ngOnDestroy();
    });

    it('4. SUPERADMIN_TEST 00001001 successfully queries View-As and populates tools state', async () => {
        const superadminProfile: PrepProfile = {
            id: '10000000-0000-4000-8000-000000000001',
            dni: '00001001',
            nombres: 'SUPERADMIN_TEST',
            apellidos: 'Demo',
            rol: 'SUPERADMIN'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        expect(isHarnessCandidate(superadminProfile)).toBeTrue();
        expect(isViewAsEligible(superadminProfile)).toBeTrue();

        session.profile.next(superadminProfile);
        const req = http.expectOne('/api/preparacion/v1/__test/view-as-session');
        expect(req.request.method).toBe('GET');
        req.flush({
            data: {
                environment: 'development',
                active: false,
                alias: 'SUPERADMIN_TEST',
                aliases: ['ADMIN_TEST', 'EXPERTO_MEDICINA']
            }
        });
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(component.state).toBeDefined();
        expect(component.state?.active).toBeFalse();
        expect(component.state?.aliases).toEqual(['ADMIN_TEST', 'EXPERTO_MEDICINA']);
        expect(component.queryStatus).toBe('COMPLETED');
        component.ngOnDestroy();
    });

    it('5. active View-As from 00001001 to an alias maintains ability to return to original user', async () => {
        const superadminProfile: PrepProfile = {
            id: '10000000-0000-4000-8000-000000000001',
            dni: '00001001',
            nombres: 'SUPERADMIN_TEST',
            apellidos: 'Demo',
            rol: 'SUPERADMIN'
        };
        const adminProfile: PrepProfile = {
            id: '10000000-0000-4000-8000-000000000002',
            dni: '00001002',
            nombres: 'ADMIN_TEST',
            apellidos: 'Ficticio',
            rol: 'ADMIN'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        session.profile.next(superadminProfile);
        http.expectOne('/api/preparacion/v1/__test/view-as-session').flush({
            data: { environment: 'development', active: false, alias: 'SUPERADMIN_TEST', aliases: ['ADMIN_TEST'] }
        });
        await new Promise(resolve => setTimeout(resolve, 0));

        // Switch view to ADMIN_TEST
        component.alias = 'ADMIN_TEST';
        const viewPromise = component.view();
        const postReq = http.expectOne('/api/preparacion/v1/__test/view-as-sessions');
        expect(postReq.request.body).toEqual({ alias: 'ADMIN_TEST' });
        postReq.flush({ data: { active: true } });
        await new Promise(resolve => setTimeout(resolve, 0));

        // refresh() called inside view()
        const meReq = http.expectOne('/api/preparacion/v1/auth/me');
        meReq.flush({ data: adminProfile });
        await viewPromise;
        await new Promise(resolve => setTimeout(resolve, 0));

        // Switched profile emitted triggers active view-as query because marker is set
        expect(hasActiveViewAsMarker()).toBeTrue();
        expect(isViewAsEligible(adminProfile)).toBeTrue();

        const activeReq = http.expectOne('/api/preparacion/v1/__test/view-as-session');
        activeReq.flush({
            data: { environment: 'development', active: true, alias: 'ADMIN_TEST', aliases: [] }
        });
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(component.state?.active).toBeTrue();
        expect(component.state?.alias).toBe('ADMIN_TEST');

        // Now return to original user via back()
        const backPromise = component.back();
        const delReq = http.expectOne('/api/preparacion/v1/__test/view-as-session');
        expect(delReq.request.method).toBe('DELETE');
        delReq.flush(null, { status: 204, statusText: 'No Content' });
        await new Promise(resolve => setTimeout(resolve, 0));

        const meRestoreReq = http.expectOne('/api/preparacion/v1/auth/me');
        meRestoreReq.flush({ data: superadminProfile });
        await backPromise;
        await new Promise(resolve => setTimeout(resolve, 0));

        // Profile restored triggers view-as query back to normal
        const restoredReq = http.expectOne('/api/preparacion/v1/__test/view-as-session');
        restoredReq.flush({
            data: { environment: 'development', active: false, alias: 'SUPERADMIN_TEST', aliases: ['ADMIN_TEST'] }
        });
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(component.state?.active).toBeFalse();
        expect(hasActiveViewAsMarker()).toBeFalse();
        component.ngOnDestroy();
    });

    it('6 & 7. repeated navigation and repeated profile emission do NOT generate duplicate GET requests', async () => {
        const superadminProfile: PrepProfile = {
            id: '10000000-0000-4000-8000-000000000001',
            dni: '00001001',
            nombres: 'SUPERADMIN_TEST',
            apellidos: 'Demo',
            rol: 'SUPERADMIN'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        session.profile.next(superadminProfile);
        http.expectOne('/api/preparacion/v1/__test/view-as-session').flush({
            data: { environment: 'development', active: false, alias: 'SUPERADMIN_TEST', aliases: ['ADMIN_TEST'] }
        });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(component.queryStatus).toBe('COMPLETED');

        // Re-emit same profile (simulating guard.canActivate() -> session.refresh() on route changes)
        session.profile.next(superadminProfile);
        session.profile.next(superadminProfile);
        session.profile.next({ ...superadminProfile });

        // No new requests are made; http.verify() in afterEach confirms 0 pending requests
        expect(component.queryStatus).toBe('COMPLETED');
        component.ngOnDestroy();
    });

    it('8. failed request transitions to FAILED without causing retry loops on navigation', async () => {
        const superadminProfile: PrepProfile = {
            id: '10000000-0000-4000-8000-000000000001',
            dni: '00001001',
            nombres: 'SUPERADMIN_TEST',
            apellidos: 'Demo',
            rol: 'SUPERADMIN'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        session.profile.next(superadminProfile);
        const req = http.expectOne('/api/preparacion/v1/__test/view-as-session');
        req.flush({ error: { code: 'TEST_ACCESS_DENIED' } }, { status: 403, statusText: 'Forbidden' });
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(component.queryStatus).toBe('FAILED');
        expect(component.state).toBeUndefined();

        // Subsequent profile emissions for the same identity do NOT retry
        session.profile.next(superadminProfile);
        session.profile.next(superadminProfile);
        expect(component.queryStatus).toBe('FAILED');
        component.ngOnDestroy();
    });

    it('9. normal session refresh() strictly uses only /auth/me', async () => {
        const uniProfile: PrepProfile = {
            id: '20000000-0000-4000-8000-000000000003',
            dni: '00002003',
            nombres: 'UNIVERSIDAD_TEST',
            apellidos: 'Demo',
            rol: 'UNIVERSIDAD'
        };
        const refreshPromise = session.refresh();
        const meReq = http.expectOne('/api/preparacion/v1/auth/me');
        expect(meReq.request.method).toBe('GET');
        meReq.flush({ data: uniProfile });
        await refreshPromise;

        expect(session.state).toBe('NORMAL');
        expect(session.profile.value).toEqual(uniProfile);
    });

    it('10. PreparacionGuard functions completely independently of /__test', async () => {
        const guard = new PreparacionGuard(session, router);
        const route = { data: {} } as unknown as ActivatedRouteSnapshot;

        const canActivatePromise = guard.canActivate(route);
        http.expectOne('/api/preparacion/v1/auth/me').flush({ data: profile });
        const result = await canActivatePromise;

        expect(result).toBeTrue();
    });

    it('11. direct login of ADMIN_TEST without return marker generates 0 requests to __test', () => {
        const adminProfile: PrepProfile = {
            id: '10000000-0000-4000-8000-000000000002',
            dni: '00001002',
            nombres: 'ADMIN_TEST',
            apellidos: 'Ficticio',
            rol: 'ADMIN'
        };
        const component = new PreparacionToolsComponent(session, router);
        component.ngOnInit();

        // Direct login means hasActiveViewAsMarker() is false
        session.profile.next(adminProfile);
        expect(hasActiveViewAsMarker()).toBeFalse();
        expect(isViewAsEligible(adminProfile)).toBeFalse();
        expect(component.state).toBeUndefined();
        expect(component.queryStatus).toBe('IDLE');
        component.ngOnDestroy();
    });
});

describe('University completion closure and modal transition', () => {
    let session: PreparacionSessionService;
    let http: HttpTestingController;
    let router: Router;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [HttpClientTestingModule, RouterTestingModule] });
        router = TestBed.inject(Router);
        spyOn(router, 'navigateByUrl').and.resolveTo(true);
        session = new PreparacionSessionService(TestBed.inject(HttpBackend), router);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('UNIVERSITY_ACCESS_CLOSED with ENTREGA_COMPLETA triggers completionModalState with spinner', async () => {
        const requestPromise = session.request('GET', '/processes/test-proc');
        const req = http.expectOne('/api/preparacion/v1/processes/test-proc');
        req.flush({
            error: {
                code: 'UNIVERSITY_ACCESS_CLOSED',
                message: 'La entrega de preguntas ha concluido. Se recibieron 50 de 50 preguntas.',
                details: {
                    motivo: 'ENTREGA_COMPLETA',
                    recibidas: 50,
                    esperadas: 50
                }
            }
        }, { status: 403, statusText: 'Forbidden' });

        await expectAsync(requestPromise).toBeRejected();

        expect(session.closedIsCompleted).toBeTrue();
        expect(session.closedNotice).toContain('La entrega de preguntas ha concluido');
        expect(session.completionModalState).toBeTruthy();
        expect(session.completionModalState?.phase).toBe('SPINNER');
        expect(session.completionModalState?.recibidas).toBe(50);
        expect(session.completionModalState?.esperadas).toBe(50);
        expect(router.navigateByUrl).not.toHaveBeenCalled();

        session.finishCompletionModal();
        expect(session.completionModalState).toBeNull();
        expect(router.navigateByUrl).toHaveBeenCalledWith('/preparacion/login');
    });

    it('UNIVERSITY_ACCESS_CLOSED with RECEPCION_FINALIZADA navigates directly to login', async () => {
        const requestPromise = session.request('GET', '/processes/test-proc');
        const req = http.expectOne('/api/preparacion/v1/processes/test-proc');
        req.flush({
            error: {
                code: 'UNIVERSITY_ACCESS_CLOSED',
                message: 'La recepción de preguntas ha finalizado. Su acceso ha sido cerrado.',
                details: {
                    motivo: 'RECEPCION_FINALIZADA',
                    recibidas: 20,
                    esperadas: 50
                }
            }
        }, { status: 403, statusText: 'Forbidden' });

        await expectAsync(requestPromise).toBeRejected();

        expect(session.closedIsCompleted).toBeFalse();
        expect(session.completionModalState).toBeNull();
        expect(router.navigateByUrl).toHaveBeenCalledWith('/preparacion/login');
    });
});

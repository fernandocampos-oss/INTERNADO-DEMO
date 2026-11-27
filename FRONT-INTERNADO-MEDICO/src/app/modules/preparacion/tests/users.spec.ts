import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute, NavigationStart, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { BehaviorSubject, Subject } from 'rxjs';
import { PreparacionSessionService } from '../preparacion-session.service';
import {
    PreparacionLoginComponent,
    PreparacionPasswordComponent,
    PreparacionUserComponent,
    PreparacionUsersComponent,
    PreparacionUniversitiesComponent,
    PreparacionUniversityComponent,
    PreparacionContentsComponent,
    PreparacionContentComponent
} from '../preparacion-pages.component';
import { PreparacionToolsComponent } from '../preparacion-tools.dev.module';
import { profile, user, uniUser, testUni } from './preparacion-fixtures';

describe('Preparation UI forms: users and university membership', () => {
    let session: any;
    let navigation: Subject<NavigationStart>;
    let router: any;

    beforeEach(async () => {
        navigation = new Subject();
        router = { events: navigation, navigate: jasmine.createSpy().and.resolveTo(true), navigateByUrl: jasmine.createSpy().and.resolveTo(true) };
        session = {
            profile: new BehaviorSubject(profile),
            state: 'NORMAL',
            administrative: true,
            creatableRoles: ['ADMIN', 'UNIVERSIDAD', 'EXPERTO'],
            request: jasmine.createSpy().and.resolveTo(user),
            login: jasmine.createSpy().and.resolveTo(),
            change: jasmine.createSpy().and.resolveTo(),
            refresh: jasmine.createSpy().and.resolveTo('NORMAL')
        };
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, RouterTestingModule],
            declarations: [
                PreparacionLoginComponent,
                PreparacionPasswordComponent,
                PreparacionUserComponent,
                PreparacionUsersComponent,
                PreparacionUniversitiesComponent,
                PreparacionUniversityComponent,
                PreparacionContentsComponent,
                PreparacionContentComponent,
                PreparacionToolsComponent
            ],
            providers: [
                { provide: PreparacionSessionService, useValue: session },
                { provide: Router, useValue: router },
                { provide: ActivatedRoute, useValue: { snapshot: { data: { creating: true }, paramMap: { get: () => user.id } } } }
            ]
        }).compileComponents();
    });

    it('login submits DNI/password and erases password after response', async () => {
        const fixture = TestBed.createComponent(PreparacionLoginComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.dni = '00001001';
        component.password = 'test-only password';
        component.aceptaConfidencialidad = true;
        await component.submit();
        expect(session.login).toHaveBeenCalledWith('00001001', 'test-only password');
        expect(component.password).toBe('');
    });

    it('change requires confirmation and clears all secrets', async () => {
        const fixture = TestBed.createComponent(PreparacionPasswordComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.actual = 'old';
        component.nueva = 'new';
        component.confirmation = 'other';
        await component.submit();
        expect(session.change).not.toHaveBeenCalled();
        component.confirmation = 'new';
        await component.submit();
        expect(session.change).toHaveBeenCalledWith('old', 'new');
        expect(component.nueva + component.actual + component.confirmation).toBe('');
    });

    it('password change UI toggles visibility for each field independently', async () => {
        const fixture = TestBed.createComponent(PreparacionPasswordComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        const compiled = fixture.nativeElement as HTMLElement;

        const inputs = compiled.querySelectorAll<HTMLInputElement>('input.prep-password-input');
        expect(inputs.length).toBe(3);
        expect(inputs[0].type).toBe('password');
        expect(inputs[1].type).toBe('password');
        expect(inputs[2].type).toBe('password');

        const toggleButtons = compiled.querySelectorAll<HTMLButtonElement>('button.prep-password-toggle-btn');
        expect(toggleButtons.length).toBe(3);

        toggleButtons[0].click();
        fixture.detectChanges();
        expect(component.showActual).toBeTrue();
        expect(inputs[0].type).toBe('text');
        expect(inputs[1].type).toBe('password');

        toggleButtons[1].click();
        fixture.detectChanges();
        expect(component.showNueva).toBeTrue();
        expect(inputs[1].type).toBe('text');

        toggleButtons[2].click();
        fixture.detectChanges();
        expect(component.showConfirmation).toBeTrue();
        expect(inputs[2].type).toBe('text');
    });

    it('password change UI reflects matching and requirement feedback dynamically', async () => {
        const fixture = TestBed.createComponent(PreparacionPasswordComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        const compiled = fixture.nativeElement as HTMLElement;

        component.actual = 'current-password-123';
        component.nueva = 'short';
        component.confirmation = 'mismatch';
        fixture.detectChanges();

        expect(compiled.querySelector('.prep-match-msg.match-error')?.textContent).toContain('Las contraseñas no coinciden');

        component.confirmation = 'short';
        fixture.detectChanges();
        expect(compiled.querySelector('.prep-match-msg.match-success')?.textContent).toContain('Las contraseñas coinciden');

        const submitBtn = compiled.querySelector<HTMLButtonElement>('button[type="submit"]');
        expect(submitBtn).not.toBeNull();
    });

    it('password change displays error banner if change throws', async () => {
        session.change.and.rejectWith(new HttpErrorResponse({
            status: 401,
            error: { error: { code: 'INVALID_CREDENTIALS' } }
        }));
        const fixture = TestBed.createComponent(PreparacionPasswordComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.actual = 'old-password-123';
        component.nueva = 'new-password-123';
        component.confirmation = 'new-password-123';

        await component.submit();
        fixture.detectChanges();

        expect(component.error).toBe('Credenciales incorrectas. Revise los datos ingresados.');
        const errorBanner = fixture.nativeElement.querySelector('.prep-banner.prep-banner-danger');
        expect(errorBanner?.textContent).toContain('Credenciales incorrectas');
    });

    it('password change renders balanced 2-column layout and structural tags A/B', () => {
        const fixture = TestBed.createComponent(PreparacionPasswordComponent);
        fixture.detectChanges();
        const compiled = fixture.nativeElement as HTMLElement;

        const sectionTags = compiled.querySelectorAll('.prep-section-tag');
        expect(sectionTags.length).toBe(2);
        expect(sectionTags[0].querySelector('.prep-section-tag-text')?.textContent?.trim()).toBe('A');
        expect(sectionTags[1].querySelector('.prep-section-tag-text')?.textContent?.trim()).toBe('B');

        const grid = compiled.querySelector('.prep-new-pwd-grid');
        expect(grid).not.toBeNull();
        expect(grid?.querySelector('.prep-new-pwd-fields')).not.toBeNull();
        expect(grid?.querySelector('.prep-new-pwd-aside .prep-password-requirements-card')).not.toBeNull();

        const submitBtn = compiled.querySelector('.prep-btn-submit');
        expect(submitBtn).not.toBeNull();
    });

    it('UNIVERSIDAD role is enabled, requires universityId, and loads enabled universities', async () => {
        session.request.and.callFake(async (method: string, path: string) => {
            if (path.startsWith('/universities?habilitada=true')) return { items: [testUni] };
            return { usuario: { ...uniUser }, temporal: 'ephemeral-uni-secret' };
        });
        const fixture = TestBed.createComponent(PreparacionUserComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        expect(fixture.nativeElement.querySelector('option[value="UNIVERSIDAD"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('option[value="UNIVERSIDAD"]').disabled).toBeFalse();

        // Switch role to UNIVERSIDAD
        component.rol = 'UNIVERSIDAD';
        component.onRoleChange();
        await fixture.whenStable();
        fixture.detectChanges();

        // University select is visible
        expect(fixture.nativeElement.querySelector('select[name="universidadId"]')).not.toBeNull();

        component.dni = '00001003';
        component.nombres = 'Uni';
        component.apellidos = 'Representante';
        component.universidadId = testUni.id;

        await component.save();
        fixture.detectChanges();
        expect(session.request).toHaveBeenCalledWith('POST', '/users', jasmine.objectContaining({
            dni: '00001003', rol: 'UNIVERSIDAD', universidadId: testUni.id
        }));
        expect(fixture.nativeElement.querySelector('output').textContent).toBe('ephemeral-uni-secret');
    });

    it('ADMIN or EXPERTO creation does NOT send universidadId', async () => {
        session.request.and.resolveTo({ usuario: user, temporal: 'ephemeral-admin-secret' });
        const fixture = TestBed.createComponent(PreparacionUserComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.rol = 'EXPERTO';
        component.dni = '00001004';
        component.nombres = 'Exp';
        component.apellidos = 'Prueba';
        await component.save();
        const sentPayload = session.request.calls.mostRecent().args[2];
        expect(sentPayload.universidadId).toBeUndefined();
    });

    it('edit payload excludes DNI/role, stale revision shows actionable error', async () => {
        const fixture = TestBed.createComponent(PreparacionUserComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.creating = false;
        component.user = user;
        component.dni = user.dni;
        component.rol = 'SUPERADMIN';
        component.nombres = 'Permitido';
        session.request.and.rejectWith(new HttpErrorResponse({ status: 412 }));
        await component.save();
        const args = session.request.calls.mostRecent().args;
        expect(args[3]).toBe('1');
        expect(args[2].dni).toBeUndefined();
        expect(args[2].rol).toBeUndefined();
        expect(component.error).toContain('Vuelva a consultar');
    });

    it('UNIVERSIDAD user viewing own profile can query own university members strictly without arbitrary ID', async () => {
        const route = TestBed.inject(ActivatedRoute);
        route.snapshot.data = { own: true };
        session.profile.next({ id: uniUser.id, dni: uniUser.dni, nombres: uniUser.nombres, apellidos: uniUser.apellidos, rol: 'UNIVERSIDAD' });
        session.request.and.callFake(async (method: string, path: string) => {
            if (path === '/users/' + uniUser.id) return uniUser;
            if (path === '/universities/' + testUni.id + '/users') return { items: [{ id: uniUser.id, dni: uniUser.dni, nombres: 'Uni', apellidos: 'Representante', rol: 'UNIVERSIDAD', habilitado: true }] };
            return user;
        });
        const fixture = TestBed.createComponent(PreparacionUserComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const component = fixture.componentInstance;
        expect(component.user?.universidadId).toBe(testUni.id);
        await component.loadOwnMembers();
        fixture.detectChanges();
        expect(session.request).toHaveBeenCalledWith('GET', '/universities/' + testUni.id + '/users');
        expect(component.ownMembers.length).toBe(1);
    });

    it('reloads newly created user by returned ID after the one-time secret is cleared', async () => {
        const route = TestBed.inject(ActivatedRoute);
        spyOn(route.snapshot.paramMap, 'get').and.returnValue(null);
        const fixture = TestBed.createComponent(PreparacionUserComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        session.request.and.resolveTo({ usuario: user, temporal: 'fixture-only-once' });
        await component.save();
        component.clearOnPageExit();
        session.request.and.resolveTo(user);
        await component.load();
        expect(session.request).toHaveBeenCalledWith('GET', '/users/' + user.id);
        expect(component.temporary).toBe('');
    });

    it('reset/enabled use revision and explicit reason; own profile sends contact only', async () => {
        const fixture = TestBed.createComponent(PreparacionUserComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.creating = false;
        component.user = user;
        component.motivo = 'Prueba';
        session.request.and.resolveTo({ usuario: { ...user, revision: '2' }, temporal: 'fixture-once' });
        await component.reset();
        expect(session.request).toHaveBeenCalledWith('POST', '/users/' + user.id + '/password-resets', { motivo: 'Prueba' }, '1');
        expect(component.temporary).toBe('fixture-once');
        component.clearOnPageExit();
        expect(component.temporary).toBe('');
        component.motivo = 'Prueba';
        session.request.and.resolveTo({ ...user, revision: '3', habilitado: false });
        await component.enabled();
        expect(session.request).toHaveBeenCalledWith('PUT', '/users/' + user.id + '/enabled', { enabled: false, motivo: 'Prueba' }, '2');
        component.own = true;
        component.cargo = 'Contacto';
        await component.save();
        const args = session.request.calls.mostRecent().args;
        expect(args[1]).toBe('/me/profile');
        expect(Object.keys(args[2]).sort()).toEqual(['cargo', 'correoInstitucional', 'telefono']);
    });
});

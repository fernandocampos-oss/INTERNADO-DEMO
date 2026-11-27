import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, UrlTree } from '@angular/router';
import { PreparacionSessionService } from './preparacion-session.service';

@Injectable()
export class PreparacionGuard implements CanActivate {
    constructor(private readonly session: PreparacionSessionService, private readonly router: Router) {}
    async canActivate(route: ActivatedRouteSnapshot): Promise<boolean | UrlTree> {
        try {
            const state = await this.session.refresh();
            if (state === 'CAMBIO_PASSWORD') return route.data['passwordChange'] === true || this.router.parseUrl('/preparacion/password-change');
            if (state !== 'NORMAL') return this.router.parseUrl('/preparacion/login');
            if (route.data['administrative'] && !this.session.administrative) return this.router.parseUrl('/preparacion/profile');
            return true;
        } catch { return this.router.parseUrl('/preparacion/login'); }
    }
}

@Injectable()
export class PreparacionLoginGuard implements CanActivate {
    constructor(private readonly session: PreparacionSessionService, private readonly router: Router) {}
    async canActivate(): Promise<boolean | UrlTree> {
        try {
            let state = this.session.state;
            if (state === undefined && typeof (this.session as any).refresh === 'function') {
                state = await this.session.refresh();
            }
            if (state === 'NORMAL') {
                const target = this.session.profile.value?.rol === 'EXPERTO' || this.session.profile.value?.rol === 'UNIVERSIDAD' ? '/preparacion/processes' : '/preparacion/profile';
                return this.router.parseUrl(target);
            }
            if (state === 'CAMBIO_PASSWORD') return this.router.parseUrl('/preparacion/password-change');
        } catch { /* Login can display a connection error on submission. */ }
        return true;
    }
}

@Injectable()
export class PreparacionRootGuard implements CanActivate {
    constructor(private readonly session: PreparacionSessionService, private readonly router: Router) {}
    async canActivate(): Promise<boolean | UrlTree> {
        try {
            const state = await this.session.refresh();
            if (state === 'CAMBIO_PASSWORD') return this.router.parseUrl('/preparacion/password-change');
            if (state !== 'NORMAL') return this.router.parseUrl('/preparacion/login');
            const target = this.session.profile.value?.rol === 'EXPERTO' || this.session.profile.value?.rol === 'UNIVERSIDAD' ? '/preparacion/processes' : '/preparacion/profile';
            return this.router.parseUrl(target);
        } catch {
            return this.router.parseUrl('/preparacion/login');
        }
    }
}

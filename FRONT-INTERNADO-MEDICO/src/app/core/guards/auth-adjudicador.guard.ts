import { Injectable } from '@angular/core';
import {
    ActivatedRouteSnapshot,
    CanActivate,
    CanActivateChild,
    Router,
    RouterStateSnapshot,
    UrlTree,
} from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { ModulesPath } from '@core/constants/modules-path.constant';
import { AuthModulePath } from '@core/constants/modules-pages-path.constant';
import { Observable } from 'rxjs';
// import { UsuarioRolEnum } from '@core/enums/usuario-rol.enum';
import { UsuarioInterno } from '@core/enums/UsuarioExamenInternado';

@Injectable({
    providedIn: 'root',
})
export class AuthAdjudicadorGuard implements CanActivate, CanActivateChild {
    constructor(private _authService: AuthService) {}

    canActivate(
        route: ActivatedRouteSnapshot,
        state: RouterStateSnapshot
    ):
        | Observable<boolean | UrlTree>
        | Promise<boolean | UrlTree>
        | boolean
        | UrlTree {
        return this.$canActivate();
    }

    canActivateChild(
        childRoute: ActivatedRouteSnapshot,
        state: RouterStateSnapshot
    ):
        | Observable<boolean | UrlTree>
        | Promise<boolean | UrlTree>
        | boolean
        | UrlTree {
        return this.$canActivate();
    }

    $canActivate(): boolean {
        let result = false;

        if (this._authService.hasRol(UsuarioInterno.ADJUDICADOR)) {
            result = true;
        } else {
            this._authService.logout();
        }
        return result;
    }
}

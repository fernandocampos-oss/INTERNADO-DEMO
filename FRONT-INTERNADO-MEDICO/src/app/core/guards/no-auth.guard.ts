import { Injectable, inject } from '@angular/core';
import {
    ActivatedRouteSnapshot,
    CanActivate,
    Router,
    RouterStateSnapshot,
    UrlTree,
} from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { Observable } from 'rxjs';
import { ModulesPath } from '@core/constants/modules-path.constant';
import { DataLocalStorage } from '@core/enums/DataLocalStorage.enum';
import { UsuarioInterno } from '@core/enums/UsuarioExamenInternado';
import { OperadorModulePath } from '@core/constants/modules-pages-path.constant';
// import {PacienteModulePath, TvModulePath} from "@core/constants/modules-pages-path.constant";

@Injectable({
    providedIn: 'root',
})
export class NoAuthGuard implements CanActivate {
    // private authSvc = inject(AuthService);
    localRol = localStorage.getItem(DataLocalStorage.ROL);
    constructor(private _authService: AuthService, private _router: Router) {}

    canActivate(
        route: ActivatedRouteSnapshot,
        state: RouterStateSnapshot
    ):
        | Observable<boolean | UrlTree>
        | Promise<boolean | UrlTree>
        | boolean
        | UrlTree {
        if (!this._authService.isAuthenticated()) {
            return true;
        }
        if (parseInt(this.localRol!) === UsuarioInterno.ADMINISTRADOR) {
            this._router.navigate([ModulesPath.ADMIN_EVALUADOR]);
        }
        if (parseInt(this.localRol!) === UsuarioInterno.MEDICO) {
            this._router.navigate([
                ModulesPath.OPERADOR,
                OperadorModulePath.EVALUACIONS,
            ]);
        }
        return false;
    }
}

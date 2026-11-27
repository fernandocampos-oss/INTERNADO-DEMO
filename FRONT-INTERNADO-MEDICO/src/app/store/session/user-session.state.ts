import {
    Action,
    NgxsOnInit,
    Selector,
    State,
    StateContext,
    Store,
} from '@ngxs/store';
import { UserSession } from '@core/models/auth/user-session.model';
import {
    LocalStorageKey,
    LocalStorageService,
} from '@core/services/common/local-storage.service';
import { Login, Logout, SetUserSession } from './user-session.action';
import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { StateResetAll } from 'ngxs-reset-plugin';
import { ModulesPath } from '@core/constants/modules-path.constant';
import {
    AdminGeneralModulePath,
    AdminRedModulePath,
    AuthModulePath,
    OperadorModulePath,
} from '@core/constants/modules-pages-path.constant';

// import { TipoMarcacion } from '@core/enums/tipo-marcacion.enum';
// import { UsuarioRolEnum } from '@core/enums/usuario-rol.enum';
import { UserUtil } from '@core/utils/user.util';

@State<UserSession>({
    name: 'user_session',
    defaults: null!,
})
@Injectable()
export class UserSessionState implements NgxsOnInit {
    constructor(
        private _ls: LocalStorageService,
        private _store: Store,
        private _zone: NgZone,
        private _router: Router
    ) {}

    ngxsOnInit(ctx: StateContext<any>): void {
        const user = this._ls.getDecrypted<UserSession>(
            LocalStorageKey.USER_SESSION
        );
        if (user) {
            ctx.dispatch(new SetUserSession(user));
        }
        // console.log('*** UserSessionState-ngxsOnInit', user);
    }

    /*********************************************/
    /* SELECTORS */
    /*********************************************/

    @Selector()
    static user(state: UserSession): UserSession {
        return state;
    }

    @Selector()
    static nombre(state: UserSession): string {
        return state.username;
    }

    /*********************************************/
    /* ACTIONS */
    /*********************************************/

    @Action(SetUserSession)
    setUserSession(
        ctx: StateContext<UserSession>,
        { payload: user }: SetUserSession
    ) {
        //this._ls.setEncrypted(LocalStorageKey.USER_SESSION, user);
        ctx.patchState(user);
    }

    @Action(Login)
    login(ctx: StateContext<UserSession>, { payload: data }: Login) {
        // console.log('login-data', data);

        this._ls.setEncrypted(LocalStorageKey.USER_SESSION, data);
        ctx.patchState(data);

        // const isOperador = data.codPerfil == UsuarioRolEnum.OPERADOR;
        // const isAdmRed = data.codPerfil == UsuarioRolEnum.ADM_RED;
        // const isAdmGeneral = data.codPerfil == UsuarioRolEnum.ADM_GENERAL;

        // if (isOperador) {
        //     this._zone?.run(() => {
        //         this._router?.navigate([`/${ModulesPath.OPERADOR}/${OperadorModulePath.EVALUACIONS}`]);
        //     });
        // }
        // else if (isAdmRed) {
        //     this._zone?.run(() => {
        //         this._router?.navigate([`/${ModulesPath.ADM_RED}/${AdminRedModulePath.HOME}`]);
        //     });
        // }
        // else if (isAdmGeneral) {
        //     this._zone?.run(() => {
        //         this._router?.navigate([`/${ModulesPath.ADM_GENERAL}/${AdminGeneralModulePath.HOME}`]);
        //     });
        // }
    }

    @Action(Logout)
    logout() {
        this._ls.removeItem(LocalStorageKey.TOKEN);
        this._ls.removeItem(LocalStorageKey.USER_SESSION);
        this._store.dispatch(new StateResetAll());

        this._zone?.run(() => {
            this._router?.navigate([
                `/${ModulesPath.AUTH}/${AuthModulePath.LOGIN}`,
            ]);
        });
    }
}

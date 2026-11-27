import { Injectable } from '@angular/core';
import { environment } from '@env';
import {
    HttpClient,
    HttpErrorResponse,
    HttpHeaders,
} from '@angular/common/http';
import {
    LocalStorageKey,
    LocalStorageService,
} from '@core/services/common/local-storage.service';

import { LoginRequest } from '@core/interfaces/LoginRequest.model';
import { UserSession } from '@core/models/auth/user-session.model';
import { Router } from '@angular/router';
import { JwtService } from './common/jwt.service';
import { DateUtil } from '@core/utils/date.util';
import { Store } from '@ngxs/store';
import { Login, Logout } from '../../store/session/user-session.action';
import { catchError, tap } from 'rxjs/operators';
import { Observable, of, throwError } from 'rxjs';
import { ResUsuarioDato } from '@core/models/usuario/UsuarioEvaluacion';
import { DataLocalStorage } from '@core/enums/DataLocalStorage.enum';

@Injectable({ providedIn: 'root' })
export class AuthService {
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;
    constructor(
        private _httpClient: HttpClient,
        private _ls: LocalStorageService,

        private _jwtService: JwtService,
        private _store: Store,
        private _router: Router
    ) {}

    login(
        request: LoginRequest
    ): Observable<{ codResultado: number; mensaje: string; token: string }> {
        const headers = this._authBasic(request.username, request.password);
        const url = new URL(this.URL_EVALUACION + '/auth/login');
        return this._httpClient
            .post<{ codResultado: number; mensaje: string; token: string }>(
                url.href,
                null,
                { headers }
            )
            .pipe(catchError(this.handlerError));
    }

    verificarUsuarioEvaluacion({
        username,
    }: {
        username: string;
    }): Observable<ResUsuarioDato> {
        const url = new URL(this.URL_EVALUACION + '/usuario/dato');
        url.searchParams.set('username', username);
        return this._httpClient
            .get<ResUsuarioDato>(url.href)
            .pipe(catchError(this.handlerError));
    }

    private _utf8ToBase64(str: string) {
        return btoa(unescape(encodeURIComponent(str)));
    }

    private _authBasic(username: string, password: string) {
        const header = new HttpHeaders().append(
            'Authorization',
            'Basic ' + btoa(`${username}:${password}`)
        );
        return header;
    }

    OnLoginSuccess(token: string, username: string) {
        const data = this._jwtService.getTokenData(token);
        // console.log(data);
        data.username = username;
        this._ls.setEncrypted(LocalStorageKey.TOKEN, token);
        this._store.dispatch(new Login(data));
    }

    logout() {
        localStorage.removeItem(DataLocalStorage.USERNAME);
        localStorage.removeItem(DataLocalStorage.ROL);
        localStorage.removeItem(DataLocalStorage.ESPECIALIDAD);
        this._store.dispatch(new Logout());
    }

    isAuthenticated(): boolean {
        const userSession = this._getUserSession();
        return userSession != null;
    }

    removeUserToken() {
        this._ls.removeItem(LocalStorageKey.TOKEN);
    }

    getUserToken(): string {
        return this._ls.getDecrypted<string>(LocalStorageKey.TOKEN);
    }

    private _getUserSession(): UserSession {
        const user = this._ls.getDecrypted<UserSession>(
            LocalStorageKey.USER_SESSION
        );
        return user;
    }

    hasRole(role: string): boolean {
        const user = this._getUserSession();
        if (!user) return false;
        return false;
    }

    hasRol(role: number): boolean {
        const rol = localStorage.getItem(DataLocalStorage.ROL);
        if (!rol) return false;
        if (parseInt(rol) !== role) return false;
        return true;
    }

    getTokenExpirationMinutesLeft(): number {
        const sToken = this.getUserToken();
        if (!sToken) return 0;

        const dExpirationDate = this._jwtService.getTokenExpirationDate(sToken);
        const nTokenExpMinLeft = DateUtil.datesDiffInMinutes(
            new Date(),
            dExpirationDate
        );
        return Math.round(nTokenExpMinLeft);
    }

    isSessionTimeNearToExpire(nTokenExpMinLeft: number): boolean {
        const SESSION_MINUTES_LEFT_TO_EXPIRE = 5;
        if (
            nTokenExpMinLeft >= 1 &&
            nTokenExpMinLeft <= SESSION_MINUTES_LEFT_TO_EXPIRE
        ) {
            return true;
        }
        return false;
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }
}

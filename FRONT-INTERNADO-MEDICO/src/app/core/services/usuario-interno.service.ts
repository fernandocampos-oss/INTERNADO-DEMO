import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
    ReqActualizacionEtapa,
    ReqActualizacionHora,
    ResUsuarioInternoDato,
} from '@core/models/usuario/UsuarioEvaluacion';
import { environment } from '@env';
import { Observable, catchError, throwError } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class UsuarioInternoService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {}

    getUsuariosInternos(): Observable<ResUsuarioInternoDato> {
        const url = new URL(this.URL_EVALUACION + '/usuario');
        return this.http
            .get<ResUsuarioInternoDato>(url.href)
            .pipe(catchError(this.handlerError));
    }

    actualizarHora(
        username: string,
        data: ReqActualizacionHora
    ): Observable<ResUsuarioInternoDato> {
        const url = new URL(this.URL_EVALUACION + '/usuario/actualizarHora');
        url.searchParams.set('username', username);
        return this.http
            .patch<ResUsuarioInternoDato>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    actualizarEtapa(
        username: string,
        data: ReqActualizacionEtapa
    ): Observable<ResUsuarioInternoDato> {
        const url = new URL(this.URL_EVALUACION + '/usuario/actualizarEtapa');
        url.searchParams.set('username', username);
        return this.http
            .patch<ResUsuarioInternoDato>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }
}

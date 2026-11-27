import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';

import {environment} from '@env';
import {catchError, Observable, throwError} from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class AssignedService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }

    guardarAsigando(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/asignado');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    actualizarDesistir(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/asignado/desistir');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    desistirAdjudicado(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/asignado/desistir-adjudicado');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    reasignar(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/asignado/reasignar');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    renunciarSinAdjudicar(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/asignado/renunciar-sin-adjudicar');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    marcarAusente(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/asignado/marcar-ausente');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }


}

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
    ReqDataPregunta,
    ReqImportArchivo,
    ReqPreguntasPorUnivPorEsp,
    ResContenidoExcel,
    ResPreguntasPorUnivPorEsp,
} from '@core/models/datosEvaluacion/ContenidoExcel.model';
import { environment } from '@env';
import { Observable, catchError, throwError } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class DatosEvaluacionService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {}

    getPreguntas(): Observable<ResPreguntasPorUnivPorEsp> {
        const url = new URL(this.URL_EVALUACION + '/datos');
        return this.http
            .get<ResPreguntasPorUnivPorEsp>(url.href)
            .pipe(catchError(this.handlerError));
    }

    getPreguntasByUniversidadByEspecialidad(
        data: ReqPreguntasPorUnivPorEsp
    ): Observable<ResPreguntasPorUnivPorEsp> {
        const url = new URL(this.URL_EVALUACION + '/datos/preguntas');
        url.searchParams.set('idUni', data.idUni);
        url.searchParams.set('idEsp', data.idEsp);
        return this.http
            .get<ResPreguntasPorUnivPorEsp>(url.href)
            .pipe(catchError(this.handlerError));
    }

    verContenidoExcel(formData: FormData): Observable<ResContenidoExcel> {
        const url = new URL(this.URL_EVALUACION + '/datos/verContenidoExcel');
        return this.http
            .post<ResContenidoExcel>(url.href, formData)
            .pipe(catchError(this.handlerError));
    }

    importarArchivoExcel(data: any): Observable<ResContenidoExcel> {
        const url = new URL(this.URL_EVALUACION + '/datos/importarExcel');
        return this.http
            .post<ResContenidoExcel>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    // importarArchivoExcel2(data: any): Observable<ResContenidoExcel> {
    //     const url = new URL(this.URL_EVALUACION + '/datos/importarExcel');
    //     return this.http
    //         .post<ResContenidoExcel>(url.href, data)
    //         .pipe(catchError(this.handlerError));
    // }

    actualizarPreguntas(data: ReqDataPregunta): Observable<ResContenidoExcel> {
        const url = new URL(this.URL_EVALUACION + '/datos/guardarPreguntas');
        return this.http
            .post<ResContenidoExcel>(url.href, data)
            .pipe(catchError(this.handlerError));
    }

    resetearTruePreguntas(): Observable<ResContenidoExcel> {
        const url = new URL(this.URL_EVALUACION + '/datos/reiniciarActiva');
        return this.http
            .patch<ResContenidoExcel>(url.href, {})
            .pipe(catchError(this.handlerError));
    }

    eliminarPreguntas(): Observable<ResContenidoExcel> {
        const url = new URL(this.URL_EVALUACION + '/datos/eliminarPreguntas');
        return this.http
            .delete<ResContenidoExcel>(url.href)
            .pipe(catchError(this.handlerError));
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }
}

import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';

import {environment} from '@env';
import {catchError, Observable, throwError} from 'rxjs';
import {ResContenidoExcelApproved} from "@core/models/approved/approved";
import {ReqDataPregunta, ResContenidoExcel} from "@core/models/datosEvaluacion/ContenidoExcel.model";
import {ResVacant} from "@core/models/vacants/Vacants.model";

@Injectable({
    providedIn: 'root',
})
export class ApprovedService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }
    getAprobados(idSede:string): Observable<ResContenidoExcelApproved> {
        const url = new URL(this.URL_EVALUACION + '/aprobado');
        url.searchParams.set('idSede', idSede);
        return this.http
            .get<ResContenidoExcelApproved>(url.href)
            .pipe(catchError(this.handlerError));
    }

    verContenidoExcel(formData: FormData): Observable<ResContenidoExcelApproved> {
        const url = new URL(this.URL_EVALUACION + '/aprobado/importarExcel');
        return this.http
            .post<ResContenidoExcelApproved>(url.href, formData)
            .pipe(catchError(this.handlerError));
    }
    agregarExcel(formData: FormData): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/aprobado/agregarExcel');
        return this.http
            .post<any>(url.href, formData)
            .pipe(catchError(this.handlerError));
    }
    guardarAprobados(data: any): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/aprobado/guardarAprobados');
        return this.http
            .post<any>(url.href, data)
            .pipe(catchError(this.handlerError));
    }
    
    marcarComoAntiguo(): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/aprobado/marcarComoAntiguo');
        return this.http
            .put<any>(url.href, {})
            .pipe(catchError(this.handlerError));
    }
    
    getAprobadosTotal(): Observable<ResContenidoExcelApproved> {
        const url = new URL(this.URL_EVALUACION + '/aprobado/total');
        return this.http
            .get<ResContenidoExcelApproved>(url.href)
            .pipe(catchError(this.handlerError));
    }
    
    getReporteAgrupado(): Observable<any> {
        const url = new URL(this.URL_EVALUACION + '/aprobado/reporte-agrupado');
        return this.http
            .get<any>(url.href)
            .pipe(catchError(this.handlerError));
    }
}

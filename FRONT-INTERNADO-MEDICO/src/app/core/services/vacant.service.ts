import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {ResEspecialidad} from '@core/models/especialidad/Especialidad.model';

import {environment} from '@env';
import {catchError, Observable, throwError} from 'rxjs';
import {ResVacant} from "@core/models/vacants/Vacants.model";

@Injectable({
    providedIn: 'root',
})
export class VacantService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {
    }
    getVacants(idSede:string): Observable<ResVacant> {
        const url = new URL(this.URL_EVALUACION + '/vacante');
        url.searchParams.set('idSede', idSede);
        return this.http
            .get<ResVacant>(url.href)
            .pipe(catchError(this.handlerError));
    }
    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }


}

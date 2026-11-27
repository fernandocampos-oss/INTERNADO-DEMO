import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ResEspecialidad } from '@core/models/especialidad/Especialidad.model';
import { environment } from '@env';
import { Observable, catchError, throwError } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class EspecialidadService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {}

    getEspecialidades(): Observable<ResEspecialidad> {
        const url = new URL(this.URL_EVALUACION + '/especialidad');

        return this.http
            .get<ResEspecialidad>(url.href)
            .pipe(catchError(this.handlerError));
    }

    // getEspecialidad(): Observable<ResEspecialidad> {
    //     const url = new URL(this.URL_EVALUACION + '/especialidad');

    //     return this.http
    //         .get<ResEspecialidad>(url.href)
    //         .pipe(catchError(this.handlerError));
    // }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }
}

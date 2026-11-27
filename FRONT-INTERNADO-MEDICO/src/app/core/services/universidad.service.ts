import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ResUniversidad } from '@core/models/universidad/Universidad.model';
import { environment } from '@env';
import { Observable, catchError, throwError } from 'rxjs';

@Injectable({
    providedIn: 'root',
})
export class UniversidadService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {}

    getUniversidades(): Observable<ResUniversidad> {
        const url = new URL(this.URL_EVALUACION + '/universidad');

        return this.http
            .get<ResUniversidad>(url.href)
            .pipe(catchError(this.handlerError));
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }
}

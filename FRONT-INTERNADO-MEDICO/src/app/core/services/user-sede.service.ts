import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';

import {environment} from '@env';
import {catchError, Observable, throwError} from 'rxjs';
import {ResVacant} from "@core/models/vacants/Vacants.model";
import {ResUserSede} from "@core/models/userSede/UserSede.model";

@Injectable({
    providedIn: 'root',
})
export class UserSedeService {
    private http = inject(HttpClient);
    URL_EVALUACION = `${environment.apiUrlEvaluacion}`;

    constructor() {
    }

    private handlerError(error: HttpErrorResponse): Observable<never> {
        return throwError(() => error);
    }

    getUserSede(username: string | null): Observable<ResUserSede> {
        const url = new URL(this.URL_EVALUACION + '/usuarioSede');
        if (typeof username === "string") {
            url.searchParams.set('username', username);
        }
        return this.http
            .get<ResUserSede>(url.href)
            .pipe(catchError(this.handlerError));
    }
}

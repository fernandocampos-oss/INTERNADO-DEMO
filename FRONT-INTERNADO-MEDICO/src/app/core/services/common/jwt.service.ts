import { Injectable } from '@angular/core';
import { JwtHelperService } from '@auth0/angular-jwt';
import { UserSession } from '@core/models/auth/user-session.model';

@Injectable({
    providedIn: 'root',
})
export class JwtService {
    constructor() {}

    getTokenData(sToken: string): UserSession {
        return new JwtHelperService().decodeToken(sToken)!;
    }

    isTokenExpired(sToken: string) {
        return new JwtHelperService().isTokenExpired(sToken);
    }

    getTokenExpirationDate(sToken: string): Date {
        return new JwtHelperService().getTokenExpirationDate(sToken)!;
    }
}

import {UserSession} from "@core/models/auth/user-session.model";

export class SetUserSession {
    static readonly type = 'SET_USER';
    constructor(public payload: UserSession) { }
}

export class Login {
    static readonly type = 'LOGIN';
    constructor(public payload: UserSession) { }
}

export class Logout {
    static readonly type = 'LOGOUT';
}

import {LoginRol} from "@core/models/auth/login-rol.model";

export class UserUtil {

    static hasRole(role: string, roles: LoginRol[]): boolean {
        const item = roles.find(x => x.codigo == role);
        return (item != null);
    }

}

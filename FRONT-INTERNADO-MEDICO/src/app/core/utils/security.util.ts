export class SecurityUtil {

  public static verifyPassword(password: string) {
    if (password.search(/[A-Z]/) < 0) {
      return "La contraseña debe tener almenos una letra en mayuscula";
    }
    if (password.search(/[a-z]/) < 0) {
      return "La contraseña debe tener almenos una letra en minuscula";
    }
    if (password.search(/[0-9]/) < 0) {
      return "La contraseña debe tener almenos un numero";
    }
    if (password.search(/.*[!@#$%^&*].*/) < 0) {
      return "La contraseña debe tener almenos un caracter especial: !@#$%^&*";
    }
    return null; //Es Ok
  }

}
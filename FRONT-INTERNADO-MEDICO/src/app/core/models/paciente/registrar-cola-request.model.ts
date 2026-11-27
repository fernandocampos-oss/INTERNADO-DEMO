import {PacienteGenericRequestModel} from "@core/models/paciente/paciente-generic-request.model";

export class RegistrarColaRequestModel extends PacienteGenericRequestModel {
    tipo!: number;
    sobreescribir!: boolean;
}

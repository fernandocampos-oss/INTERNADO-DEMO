import {ConsultarResponseModel} from "@core/models/paciente/consultar-response.model";

export class SetConsultarResponse {
    static readonly type = 'SET_CONSULTAR_RESPONSE';
    constructor(public payload: ConsultarResponseModel) {
    }
}

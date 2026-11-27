import {Injectable} from "@angular/core";
import {Action, NgxsOnInit, Selector, State, StateContext, Store} from "@ngxs/store";
import {ConsultarResponseModel} from "@core/models/paciente/consultar-response.model";
import {SetConsultarResponse} from "./paciente.action";

@State<ConsultarResponseModel>({
    name: 'consultar_response',
    defaults: null!
})
@Injectable()
export class PacienteState implements NgxsOnInit {

    constructor(private _store: Store) {
    }

    ngxsOnInit(ctx: StateContext<any>): void {
        console.log('*** PacienteState-ngxsOnInit');
    }

    /*********************************************/
    /* SELECTORS */
    /*********************************************/

    @Selector()
    static consultarResponse(state: ConsultarResponseModel): ConsultarResponseModel {
        return state;
    }

    /*********************************************/
    /* ACTIONS */
    /*********************************************/

    @Action(SetConsultarResponse)
    setConsultarResponse(ctx: StateContext<ConsultarResponseModel>, { payload: consultarResponse }: SetConsultarResponse) {
        ctx.patchState(consultarResponse);
    }

}

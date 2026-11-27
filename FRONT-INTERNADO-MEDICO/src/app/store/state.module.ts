import { NgModule } from "@angular/core";
import {CommonModule} from "@angular/common";
import {NgxsModule} from "@ngxs/store";
import {environment} from "@env";
import {NgxsReduxDevtoolsPluginModule} from "@ngxs/devtools-plugin";
import {NgxsResetPluginModule} from "ngxs-reset-plugin";
import {UserSessionState} from "./session/user-session.state";
import {PacienteState} from "./paciente/paciente.state";

const states = [
    UserSessionState,
    PacienteState
];

@NgModule({
    declarations: [],
    imports: [
        CommonModule,
        NgxsReduxDevtoolsPluginModule.forRoot(),
        NgxsModule.forRoot(states, {
            developmentMode: !environment.production,
        }),
        NgxsResetPluginModule.forRoot(),
    ],
})
export class StateModule {}

import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';
import {AdjudicadorModulePath} from '@core/constants/modules-pages-path.constant';
import {AdjudicadorComponent} from "@modules/adjudicador/adjudicador.component";
import {AwardComponent} from "@modules/adjudicador/award/award.component";


const routes: Routes = [
    {
        path: '',
        component: AdjudicadorComponent,

        children: [
            {
                path: AdjudicadorModulePath.ADJUDICACION,
                data: {breadcrumb: 'Adjudicacion'},
                component: AwardComponent,
            }, //{ path: OperadorModulePath.LINEAMIENTOS, data: { breadcrumb: 'Niño Global' } , component: EvaluacionComponent
        ],

    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class AdjudicadorRoutingModule {
}

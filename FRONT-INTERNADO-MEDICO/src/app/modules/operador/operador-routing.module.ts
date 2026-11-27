import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OperadorComponent } from '@modules/operador/operador.component';
import { OperadorModulePath } from '@core/constants/modules-pages-path.constant';
import { EvaluacionComponent } from './pages/evaluacion/evaluacion.component';

const routes: Routes = [
    {
        path: '',
        component: OperadorComponent,
        children: [
            {
                path: OperadorModulePath.EVALUACIONS,
                data: { breadcrumb: 'Medicos' },
                component: EvaluacionComponent,
            }, //{ path: OperadorModulePath.LINEAMIENTOS, data: { breadcrumb: 'Niño Global' } , component: EvaluacionComponent
        ],
    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class OperadorRoutingModule {}

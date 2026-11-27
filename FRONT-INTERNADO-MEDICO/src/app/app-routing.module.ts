import { NgModule } from '@angular/core';
import { ExtraOptions, RouterModule, Routes } from '@angular/router';
import { AppLayoutComponent } from '@layout/app.layout.component';
import { ModulesPath } from '@core/constants/modules-path.constant';
import { AuthOperadorGuard } from '@core/guards/auth-operador.guard';
import { AuthAdminGaGuard } from '@core/guards/auth-adminga.guard';
import { AuthGuard } from '@core/guards/auth.guard';
import { NoAuthGuard } from '@core/guards/no-auth.guard';
import {AuthAdjudicadorGuard} from "@core/guards/auth-adjudicador.guard";

const routerOptions: ExtraOptions = {
    anchorScrolling: 'enabled',
};

const routes: Routes = [
    {
        path: 'preparacion',
        loadChildren: () => import('@modules/preparacion/preparacion.module').then(m => m.PreparacionModule),
    },
    {
        path: '',
        redirectTo: ModulesPath.AUTH,
        pathMatch: 'full',
    },
    {
        path: ModulesPath.AUTH,
        data: { breadcrumb: 'Auth' },
        canActivate: [NoAuthGuard],
        loadChildren: () =>
            import('@modules/auth/auth.module').then((m) => m.AuthModule),
    },
    {
        path: ModulesPath.ADMIN_EVALUADOR,
        component: AppLayoutComponent,
        data: { breadcrumb: 'Admin-Evaluador' },
        canActivate: [AuthGuard, AuthAdminGaGuard],
        children: [
            {
                path: '',
                loadChildren: () =>
                    import('@modules/admin/admin.module').then(
                        (m) => m.AdminModule
                    ),
            },
        ],
    },

    {
        path: ModulesPath.ADJUDICADOR,
        component: AppLayoutComponent,
        data: { breadcrumb: 'Adjudicador' },
        canActivate: [AuthGuard, AuthAdjudicadorGuard],
        children: [
            {
                path: '',
                loadChildren: () =>
                    import('@modules/adjudicador/adjudicador.module').then(
                        (m) => m.AdjudicadorModule
                    ),
            },
        ],
    },
    {
        path: ModulesPath.OPERADOR,
        component: AppLayoutComponent,
        data: { breadcrumb: 'Operador' },
        canActivate: [AuthGuard, AuthOperadorGuard],
        children: [
            {
                path: '',
                loadChildren: () =>
                    import('@modules/operador/operador.module').then(
                        (m) => m.OperadorModule
                    ),
            },
        ],
    },
    {
        path: 'notfound',
        loadChildren: () =>
            import('./demo/components/notfound/notfound.module').then(
                (m) => m.NotfoundModule
            ),
    },
    { path: '**', redirectTo: '/notfound' },
];

@NgModule({
    imports: [RouterModule.forRoot(routes, routerOptions)],
    exports: [RouterModule],
})
export class AppRoutingModule {}

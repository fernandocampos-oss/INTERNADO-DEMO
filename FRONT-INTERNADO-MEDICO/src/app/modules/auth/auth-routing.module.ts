import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from '@modules/auth/pages/login/login.component';
import { AuthModulePath } from '@core/constants/modules-pages-path.constant';
import { NoAuthGuard } from '@core/guards/no-auth.guard';

const routes: Routes = [
    {
        path: '',
        redirectTo: AuthModulePath.LOGIN,
        pathMatch: 'full',
    },
    {
        path: AuthModulePath.LOGIN,
        component: LoginComponent,
        canActivate: [NoAuthGuard],
    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class AuthRoutingModule {}

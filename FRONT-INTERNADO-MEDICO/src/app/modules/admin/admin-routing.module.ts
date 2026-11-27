import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminComponent } from '@modules/admin/admin.component';
import { HomeComponent } from '@modules/admin/pages/home/home.component';

const routes: Routes = [
    {
        path: '',
        component: AdminComponent,
        children: [
            {
                path: '',
                data: { breadcrumb: 'Home' },
                component: HomeComponent,
            },
            // { path: AdminModulePath.GESTIONAR_OFICINAS, data: { breadcrumb: 'Gestionar Oficinas' } , component: OficinaComponent },
            // { path: AdminModulePath.GESTIONAR_USUARIOS, data: { breadcrumb: 'Gestionar Usuarios' } , component: UsuarioComponent }
        ],
    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class AdminRoutingModule {}

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { RouterModule, Routes } from '@angular/router';
import { PreparacionSessionService } from './preparacion-session.service';
import { PreparacionGuard, PreparacionLoginGuard, PreparacionRootGuard } from './preparacion.guard';
import { PreparacionToolsModule } from './preparacion-tools.module';
import {
    PreparacionShellComponent,
    PreparacionLoginComponent,
    PreparacionPasswordComponent,
    PreparacionUsersComponent,
    PreparacionUserComponent,
    PreparacionUniversitiesComponent,
    PreparacionUniversityComponent,
    PreparacionContentsComponent,
    PreparacionContentComponent
} from './preparacion-pages.component';
import {
    PreparacionCategoriesComponent,
    PreparacionCategoryComponent
} from './preparacion-categories.component';
import {
    PreparacionProcessesComponent,
    PreparacionProcessComponent
} from './preparacion-processes.component';
import { PreparacionAuditComponent } from './audit/audit.component';

export const preparacionRoutes: Routes = [{ path: '', component: PreparacionShellComponent, children: [
    { path: 'login', component: PreparacionLoginComponent, canActivate: [PreparacionLoginGuard] },
    { path: 'password-change', component: PreparacionPasswordComponent, canActivate: [PreparacionGuard], data: { passwordChange: true } },
    { path: 'profile', component: PreparacionUserComponent, canActivate: [PreparacionGuard], data: { own: true } },
    { path: 'users', component: PreparacionUsersComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'users/new', component: PreparacionUserComponent, canActivate: [PreparacionGuard], data: { administrative: true, creating: true } },
    { path: 'users/:id', component: PreparacionUserComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'universities', component: PreparacionUniversitiesComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'universities/new', component: PreparacionUniversityComponent, canActivate: [PreparacionGuard], data: { administrative: true, creating: true } },
    { path: 'universities/:id', component: PreparacionUniversityComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'categories', component: PreparacionCategoriesComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'categories/new', component: PreparacionCategoryComponent, canActivate: [PreparacionGuard], data: { administrative: true, creating: true } },
    { path: 'categories/:id', component: PreparacionCategoryComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'contents', component: PreparacionContentsComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'contents/new', component: PreparacionContentComponent, canActivate: [PreparacionGuard], data: { administrative: true, creating: true } },
    { path: 'contents/:id', component: PreparacionContentComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: 'processes', component: PreparacionProcessesComponent, canActivate: [PreparacionGuard] },
    { path: 'processes/new', component: PreparacionProcessComponent, canActivate: [PreparacionGuard], data: { administrative: true, creating: true } },
    { path: 'processes/:id', component: PreparacionProcessComponent, canActivate: [PreparacionGuard] },
    { path: 'audit', component: PreparacionAuditComponent, canActivate: [PreparacionGuard], data: { administrative: true } },
    { path: '', pathMatch: 'full', canActivate: [PreparacionRootGuard], children: [] },
    { path: '**', redirectTo: 'profile' }
]}];

@NgModule({
    declarations: [
        PreparacionShellComponent,
        PreparacionLoginComponent,
        PreparacionPasswordComponent,
        PreparacionUsersComponent,
        PreparacionUserComponent,
        PreparacionUniversitiesComponent,
        PreparacionUniversityComponent,
        PreparacionContentsComponent,
        PreparacionContentComponent,
        PreparacionCategoriesComponent,
        PreparacionCategoryComponent,
        PreparacionProcessesComponent,
        PreparacionProcessComponent,
        PreparacionAuditComponent
    ],
    imports: [CommonModule, FormsModule, HttpClientModule, PreparacionToolsModule, RouterModule.forChild(preparacionRoutes)],
    providers: [PreparacionSessionService, PreparacionGuard, PreparacionLoginGuard, PreparacionRootGuard]
})
export class PreparacionModule {}


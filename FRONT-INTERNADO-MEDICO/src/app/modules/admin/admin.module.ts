


import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {SharedModule} from '@shared/shared.module';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {PrimeNgComponentsModule} from '../../prime-ng-components.module';
import {CoreModule} from '@core/core.module';
import {AdminComponent} from '@modules/admin/admin.component';
import {AdminRoutingModule} from '@modules/admin/admin-routing.module';
import {HomeComponent} from './pages/home/home.component';/*
import {OficinaComponent} from './pages/oficina/oficina.component';
import {UsuarioComponent} from './pages/usuario/usuario.component';
import {VideoUploaderDialogComponent} from './dialogs/video-uploader-dialog/video-uploader-dialog.component';*/
import {CardModule} from 'primeng/card';
import {TabViewModule} from 'primeng/tabview';
import {TreeSelectModule} from 'primeng/treeselect';


import {FileUploadModule} from 'primeng/fileupload';
import {AwardComponent} from "@modules/admin/pages/components/award/award.component";

@NgModule({
    declarations: [
        AdminComponent,
        HomeComponent,
        /*OficinaComponent,
        UsuarioComponent,
        VideoUploaderDialogComponent,*/
        AwardComponent
    ],

    imports: [
        CommonModule,
        AdminRoutingModule,
        SharedModule,
        FormsModule,
        ReactiveFormsModule,
        PrimeNgComponentsModule,
        CoreModule,
        CardModule,
        TabViewModule,
        TreeSelectModule,
        FileUploadModule,
    ],
    exports: [],
})
export class AdminModule {
}

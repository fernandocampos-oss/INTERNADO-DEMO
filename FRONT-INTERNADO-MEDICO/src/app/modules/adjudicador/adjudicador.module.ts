import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {SharedModule} from '@shared/shared.module';
import {FormsModule, ReactiveFormsModule} from '@angular/forms';
import {PrimeNgComponentsModule} from '../../prime-ng-components.module';
import {CoreModule} from '@core/core.module';

import {TabViewModule} from 'primeng/tabview';
import {CardModule} from 'primeng/card';
import {TreeSelectModule} from 'primeng/treeselect';

import {FileUploadModule} from 'primeng/fileupload';
import {AdjudicadorComponent} from "@modules/adjudicador/adjudicador.component";
import {AwardComponent} from "@modules/adjudicador/award/award.component";
import {AdjudicadorRoutingModule} from "@modules/adjudicador/adjudicador-routing.module";

@NgModule({
    declarations: [AdjudicadorComponent, AwardComponent],
    imports: [
        CommonModule,
        AdjudicadorRoutingModule,
        SharedModule,
        FormsModule,
        ReactiveFormsModule,
        PrimeNgComponentsModule,
        TabViewModule,
        CoreModule,
        CardModule,
        TreeSelectModule,
        FileUploadModule,
    ],
    exports: [],
})
export class AdjudicadorModule {
}

import { NgModule } from '@angular/core';
import { OperadorComponent } from '@modules/operador/operador.component';
import { CommonModule } from '@angular/common';
import { SharedModule } from '@shared/shared.module';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { PrimeNgComponentsModule } from '../../prime-ng-components.module';
import { CoreModule } from '@core/core.module';
import { OperadorRoutingModule } from '@modules/operador/operador-routing.module';

import { EvaluacionComponent } from '@modules/operador/pages/evaluacion/evaluacion.component';

import { TabViewModule } from 'primeng/tabview';
import { CardModule } from 'primeng/card';
import { TreeSelectModule } from 'primeng/treeselect';

import { FileUploadModule } from 'primeng/fileupload';

@NgModule({
    declarations: [OperadorComponent, EvaluacionComponent],
    imports: [
        CommonModule,
        OperadorRoutingModule,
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
export class OperadorModule {}

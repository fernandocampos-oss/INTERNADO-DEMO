import { NgModule } from '@angular/core';
import { AuthRoutingModule } from '@modules/auth/auth-routing.module';
import { CommonModule } from '@angular/common';
import { LoginComponent } from '@modules/auth/pages/login/login.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

//PrimeNg Components
import { CoreModule } from '@core/core.module';
import { PrimeNgComponentsModule } from '../../prime-ng-components.module';
import { SharedModule } from '@shared/shared.module';
import { CheckboxModule } from 'primeng/checkbox';

@NgModule({
    declarations: [LoginComponent],
    imports: [
        CommonModule,
        AuthRoutingModule,
        FormsModule,
        ReactiveFormsModule,
        CoreModule,
        PrimeNgComponentsModule,
        SharedModule,
        CheckboxModule,
    ],
    exports: [],
})
export class AuthModule {}

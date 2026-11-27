import { LOCALE_ID, NgModule } from '@angular/core';
import {
    HashLocationStrategy,
    LocationStrategy,
    registerLocaleData,
} from '@angular/common';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { AppLayoutModule } from '@layout/app.layout.module';
import { SharedModule } from '@shared/shared.module';
import { ToastModule } from 'primeng/toast';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { StateModule } from '@store/state.module';
import { DialogService } from 'primeng/dynamicdialog';
import localePE from '@angular/common/locales/es-PE';
registerLocaleData(localePE);

@NgModule({
    declarations: [AppComponent],
    imports: [
        AppRoutingModule,
        AppLayoutModule,
        SharedModule,
        ToastModule,
        ConfirmDialogModule,
        StateModule,
    ],
    providers: [
        MessageService,
        ConfirmationService,
        DialogService,
        { provide: LOCALE_ID, useValue: 'es-PE' },
        { provide: LocationStrategy, useClass: HashLocationStrategy },
    ],
    bootstrap: [AppComponent],
})
export class AppModule {}

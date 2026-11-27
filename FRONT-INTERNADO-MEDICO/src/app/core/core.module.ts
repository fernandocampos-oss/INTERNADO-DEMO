import { NgModule } from '@angular/core';

// Directives
import { UppercaseDirective } from '@core/directives/upper-case.directive';
import { LowercaseDirective } from '@core/directives/lower-case.directive';
import { NumericDirective } from '@core/directives/numeric.directive';
import { AlphanumericSpecialDirective } from '@core/directives/alphanumeric-special.directive';
import { AlphanumericDirective } from '@core/directives/alphanumeric.directive';
import { DisableControlDirective } from '@core/directives/disable-control.directive';

// Pipes
import { CapitalizePipe } from '@core/pipes/capitalize.pipe';
import { SpecialityIconPipe } from '@core/pipes/speciality-icon.pipe';
// import {DocumentTypePipe} from "@core/pipes/document-type.pipe";
import { SafePipe } from '@core/pipes/safe.pipe';
import { NotificationIconPipe } from '@core/pipes/notification-icon.pipe';
import { ImageBase64Pipe } from '@core/pipes/image-base64.pipe';

const DIRECTIVES = [
    UppercaseDirective,
    LowercaseDirective,
    NumericDirective,
    AlphanumericSpecialDirective,
    AlphanumericDirective,
    DisableControlDirective,
];

const PIPES = [
    CapitalizePipe,
    SafePipe,
    ImageBase64Pipe,
    // DocumentTypePipe,
    NotificationIconPipe,
    SpecialityIconPipe,
];

const DECLARATIONS = [...DIRECTIVES, ...PIPES];

@NgModule({
    declarations: DECLARATIONS,
    imports: [],
    exports: DECLARATIONS,
})
export class CoreModule {}

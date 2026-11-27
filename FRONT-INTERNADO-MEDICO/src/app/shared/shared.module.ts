import { NgModule } from '@angular/core';

import { EnvironmentIndicatorComponent } from '@shared/environment-indicator/environment-indicator.component';
import { CommonModule } from '@angular/common';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SpinnerComponent } from '@shared/spinner/spinner.component';
import { BlockUIModule } from 'primeng/blockui';

import { AvatarModule } from 'primeng/avatar';

import { PrimeNgComponentsModule } from '../prime-ng-components.module';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
// import {YoutubeVideoComponent} from "@shared/youtube-video/youtube-video.component";
import { FlexColumnComponent } from '@shared/flex/flex-column/flex-column.component';
import { FlexRowComponent } from '@shared/flex/flex-row/flex-row.component';
import { FlexColumnItemComponent } from '@shared/flex/flex-column-item/flex-column-item.component';
import { FlexRowItemComponent } from '@shared/flex/flex-row-item/flex-row-item.component';
import { FlexCommonSettingsComponent } from '@shared/flex/flex-common-settings.component';
import { FlexContainerComponent } from '@shared/flex/flex-container/flex-container.component';
// import {VideoComponent} from "@shared/video/video.component";
import { VgCoreModule } from '@videogular/ngx-videogular/core';
// import {OficinaTituloComponent} from "@shared/oficina-titulo/oficina-titulo.component";
// import { ConfigSpeechVoiceComponent } from '@shared/config-speech-voice/config-speech-voice.component';

// import {HitoComponent} from "@shared/components/hito/hito.component";

import { PopupComponent } from './components/popup/popup.component';

const COMPONENTS = [
    EnvironmentIndicatorComponent,
    SpinnerComponent,

    // YoutubeVideoComponent,
    FlexContainerComponent,
    FlexColumnComponent,
    FlexRowComponent,
    FlexColumnItemComponent,
    FlexRowItemComponent,
    FlexCommonSettingsComponent,
    // VideoComponent,
    // OficinaTituloComponent,
    // ConfigSpeechVoiceComponent,

    // HitoComponent,

    PopupComponent,
];

@NgModule({
    declarations: COMPONENTS,
    imports: [
        CommonModule,
        ProgressSpinnerModule,
        BlockUIModule,
        AvatarModule,
        FormsModule,
        ReactiveFormsModule,
        PrimeNgComponentsModule,
        VgCoreModule,
    ],
    exports: COMPONENTS,
})
export class SharedModule {}

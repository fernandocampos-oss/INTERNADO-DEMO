import { Component, OnInit } from '@angular/core';
import {FlexCommonSettingsComponent} from "@shared/flex/flex-common-settings.component";

@Component({
  selector: 'flex-container',
  templateUrl: './flex-container.component.html',
  styleUrls: ['./flex-container.component.scss']
})
export class FlexContainerComponent extends FlexCommonSettingsComponent implements OnInit {

    constructor() {
        super();
    }

    ngOnInit(): void {
    }

}

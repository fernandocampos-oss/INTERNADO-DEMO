import { Component, OnInit } from '@angular/core';
import {FlexCommonSettingsComponent} from "@shared/flex/flex-common-settings.component";

@Component({
  selector: 'flex-column',
  templateUrl: './flex-column.component.html',
  styleUrls: ['./flex-column.component.scss']
})
export class FlexColumnComponent extends FlexCommonSettingsComponent implements OnInit {

    constructor() {
        super();
    }

    ngOnInit(): void {
    }

}

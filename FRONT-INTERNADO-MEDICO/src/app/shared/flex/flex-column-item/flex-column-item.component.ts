import {Component, Input, OnInit} from '@angular/core';
import {FlexCommonSettingsComponent} from "@shared/flex/flex-common-settings.component";

@Component({
  selector: 'flex-column-item',
  templateUrl: './flex-column-item.component.html',
  styleUrls: ['./flex-column-item.component.scss']
})
export class FlexColumnItemComponent extends FlexCommonSettingsComponent implements OnInit {

    constructor() {
        super();
    }

    ngOnInit(): void {
    }

}

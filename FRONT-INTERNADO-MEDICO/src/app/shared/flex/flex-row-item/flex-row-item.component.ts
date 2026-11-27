import { Component, OnInit } from '@angular/core';
import {FlexCommonSettingsComponent} from "@shared/flex/flex-common-settings.component";

@Component({
  selector: 'flex-row-item',
  templateUrl: './flex-row-item.component.html',
  styleUrls: ['./flex-row-item.component.scss']
})
export class FlexRowItemComponent extends FlexCommonSettingsComponent implements OnInit {

    constructor() {
        super();
    }

    ngOnInit(): void {
    }

}

import { Component, OnInit } from '@angular/core';
import {FlexCommonSettingsComponent} from "@shared/flex/flex-common-settings.component";

@Component({
  selector: 'flex-row',
  templateUrl: './flex-row.component.html',
  styleUrls: ['./flex-row.component.scss']
})
export class FlexRowComponent  extends FlexCommonSettingsComponent implements OnInit {

    constructor() {
        super();
    }

    ngOnInit(): void {
    }

}

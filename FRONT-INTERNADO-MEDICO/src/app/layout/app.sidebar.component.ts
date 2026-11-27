import { Component, ElementRef } from '@angular/core';
import { LayoutService } from './service/app.layout.service';
import {OperadorModulePath} from "@core/constants/modules-pages-path.constant";
import {ModulesPath} from "@core/constants/modules-path.constant";

@Component({
    selector: 'app-sidebar',
    templateUrl: './app.sidebar.component.html'
})
export class AppSidebarComponent {

    HOME_URL = `/${ModulesPath.OPERADOR}/${OperadorModulePath.EVALUACIONS}`;

    constructor(public layoutService: LayoutService, public el: ElementRef) { }

}

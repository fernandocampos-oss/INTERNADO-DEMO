import { Component, OnInit } from '@angular/core';
import { LayoutService } from './service/app.layout.service';
import { AuthService } from '@core/services/auth.service';
import { ConfirmationService } from 'primeng/api';
import { Store } from '@ngxs/store';
// import {UserSessionState} from "../store/session/user-session.state";

@Component({
    selector: 'app-profilemenu',
    templateUrl: './app.profilesidebar.component.html',
})
export class AppProfileSidebarComponent implements OnInit {
    nombre: string = '';

    constructor(
        public layoutService: LayoutService,
        private _authService: AuthService,
        private _confirmationService: ConfirmationService,
        private _store: Store
    ) {}

    ngOnInit(): void {
        // this.nombre = this._store.selectSnapshot(UserSessionState.nombre);
    }

    get visible(): boolean {
        return this.layoutService.state.profileSidebarVisible;
    }

    set visible(_val: boolean) {
        this.layoutService.state.profileSidebarVisible = _val;
    }

    logout() {
        this._confirmationService.confirm({
            message: '¿Esta seguro de salir del sistema?',
            accept: () => {
                this._authService.logout();
            },
        });
    }
}

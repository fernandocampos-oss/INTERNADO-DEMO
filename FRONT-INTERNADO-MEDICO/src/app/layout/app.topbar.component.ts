import {Component, ElementRef, OnInit, ViewChild} from '@angular/core';
import {LayoutService} from 'src/app/layout/service/app.layout.service';
import {Store} from '@ngxs/store';
import {DataLocalStorage} from "@core/enums/DataLocalStorage.enum";

// import {UserSessionState} from "../store/session/user-session.state";

@Component({
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html',
})
export class AppTopbarComponent implements OnInit {
    @ViewChild('menubutton') menuButton!: ElementRef;

    avatar: string = '';
    public title: string = '';
    public rol?: string | null;

    constructor(public layoutService: LayoutService, private _store: Store) {
    }

    ngOnInit(): void {
        // this.avatar = StringUtil.avatarLetter(this._store.selectSnapshot(UserSessionState.nombre));
        this.rol = localStorage.getItem(DataLocalStorage.ROL);
        console.log(localStorage.getItem(DataLocalStorage.ROL));
        if (this.rol === '3') {
            this.title = 'PROCESO DE ADJUDICACIÓN';
        } else {
            this.title = 'SISTEMA DE GESTIÓN INTERNADO MÉDICO';
        }

    }

    onMenuButtonClick() {
        this.layoutService.onMenuToggle();
    }

    onProfileButtonClick() {
        this.layoutService.showProfileSidebar();
    }
}

import {Component, Input} from "@angular/core";

@Component({ template: `` })
export class FlexCommonSettingsComponent {

    @Input() alignItemsCenter: boolean = false;
    @Input() alignContentCenter: boolean = false;
    @Input() justifyContentCenter: boolean = false;
    @Input() flexWrap: boolean = false;

    get flexClassSettings(): string {
        let sClass = '';

        if (this.alignItemsCenter)
            sClass += ' align-items-center';

        if (this.alignContentCenter)
            sClass += ' align-content-center';

        if (this.justifyContentCenter)
            sClass += ' justify-content-center';

        if (this.flexWrap)
            sClass += ' flex-wrap';

        return sClass;
    }

}

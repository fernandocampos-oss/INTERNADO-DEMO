import { NgControl } from '@angular/forms';
import {Directive, Input} from "@angular/core";

@Directive({
    selector: '[disableControl]'
})
export class DisableControlDirective {

    constructor(private ngControl: NgControl) { }

    @Input() set disableControl(condition: boolean) {
        if (this.ngControl?.control == null) return;
        const action = condition ? 'disable' : 'enable';
        this.ngControl.control[action]();
    }

}

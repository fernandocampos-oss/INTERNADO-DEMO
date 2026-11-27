import { FormGroup, AbstractControl } from '@angular/forms';

export class FormGroupUtil {

    public static getAllDirtyControls(form: FormGroup) {
        const fields: any = [];
        Object.keys(form.controls).forEach(name => {
            const control: AbstractControl = form.controls[name];
            if (control.dirty) {
                fields.push(name);
            }
        });
        return fields;
    }

    public static markAllAsDirty(form: FormGroup){
        Object.keys(form.controls).forEach(name => {
            const control: AbstractControl = form.controls[name];
            control?.markAsDirty();
        });
    }

    public static markAllAsTouchedAndDirty(form: FormGroup){
        form.markAllAsTouched();
        this.markAllAsDirty(form);
    }

    public static isControlWithErrors(form: FormGroup, name: string) {
        return form.controls[name].errors && form.controls[name].touched;
    }

}

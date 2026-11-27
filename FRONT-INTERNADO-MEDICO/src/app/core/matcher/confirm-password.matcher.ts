import { ErrorStateMatcher } from '@angular/material/core';
import { FormGroupDirective, NgForm, FormControl } from '@angular/forms';

export class ConfirmPasswordMatcher implements ErrorStateMatcher {
  isErrorState(
    control: FormControl | null,
    form: FormGroupDirective | NgForm | null
  ): boolean {
    const invalidCtrl = !!control?.invalid;
    const invalidParent = !!(
      control.touched && control?.parent?.hasError('notSame')
    );

    return invalidCtrl || invalidParent;
  }
}

import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'capitalize',
})
export class CapitalizePipe implements PipeTransform {
  transform(value: string): string {
    if (value) {
      value = value.toLowerCase();
      value = this._capitalize(value, ' ');
      value = this._capitalize(value, '.');
      value = this._capitalize(value, '-');
    }
    return value!;
  }

  private _capitalize(value: string, separator: string) {
    const splitStr = value.split(separator);
    for (let i = 0; i < splitStr.length; i++) {
      splitStr[i] =
        splitStr[i].charAt(0).toUpperCase() + splitStr[i].substring(1);
    }
    return splitStr.join(separator);
  }
}

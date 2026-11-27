import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'imageBase64',
})
export class ImageBase64Pipe implements PipeTransform {
  transform(value: string): unknown {
    if (value.length <= 40) return value;
    return `data:image/jpg;base64,${value}`;
  }
}
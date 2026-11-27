import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'specialityIcon',
})
export class SpecialityIconPipe implements PipeTransform {
  transform(value: string): unknown {
    let pathImage = 'assets/icons/';
    switch (value) {
      case 'F31':
        pathImage += 'im_f31_p.png';
        break;
      case 'F11':
        pathImage += 'im_f11_p.png';
        break;
      case 'F21':
        pathImage += 'im_f21_p.png';
        break;
      case 'E11':
        pathImage += 'im_e11_p.png';
        break;
      default:
        pathImage = 'assets/svg/specialty.svg';
        break;
    }
    return pathImage;
  }
}

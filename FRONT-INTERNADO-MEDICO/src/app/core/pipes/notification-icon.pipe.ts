import { Pipe, PipeTransform } from '@angular/core';

import { NotificationType } from '@core/enums/notification-type.enum';

@Pipe({
  name: 'notificationIcon',
})
export class NotificationIconPipe implements PipeTransform {
  transform(value: NotificationType) {
    const urlBase = 'assets/icons/';
    let icon = 'error.png';
    switch (value) {
      case NotificationType.SUCCESS:
        icon = 'success.png';
        break;
      case NotificationType.WARNING:
        icon = 'warning.png';
        break;
      case NotificationType.ERROR:
        icon = 'error.png';
        break;
      default:
        icon = 'error.png';
        break;
    }
    return urlBase + icon;
  }
}

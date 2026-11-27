import * as moment from 'moment';

import { DateFormat } from '@core/configs/date-format.config';

export class DateUtil {

  static currentDate() {
    return moment().format(DateFormat.DDMMYYYY);
  }

    static currentDateString(format: string = DateFormat.DDMMYYYY): string {
        const date = this.currentDate();
        return this.format(date, format);
    }

  static calculateAge(birthdate: string | Date) {
    let age!: number;
    if (birthdate) {
      if (typeof birthdate === 'string') {
        age = moment().diff(moment(birthdate, DateFormat.DDMMYYYY), 'years');
      } else {
        age = moment().diff(moment(birthdate), 'years');
      }
    }
    return age;
  }

  static currentYear() {
    return new Date().getFullYear();
  }

  static format(value: string | Date, format: string) {
    return typeof value === 'string' ? value : moment(value).format(format);
  }

  static stringToDate(date: string, format: string = DateFormat.DDMMYYYY): Date {
    const result = moment(date, format);
    let resultDate = result.toDate();
    resultDate.setHours(0, 0, 0, 0);
    return resultDate;
  }

  static timeToDate(time: string) {
    const result = moment(time, 'HH:mm');
    return result.toDate();
  }

  ///////////////////////////////

  static addDays(date: string | Date, amount: number, format: string = DateFormat.DDMMYYYY): Date {
    return moment(date, format).add(amount, 'days').toDate();
  }

  static addMonths(date: string | Date, amount: number, format: string = DateFormat.DDMMYYYY): Date {
    return moment(date, format).add(amount, 'months').toDate();
  }

  static diffInDays(startDate: string, endDate: string) {
    const start = moment(startDate, DateFormat.DDMMYYYY);
    const end = moment(endDate, DateFormat.DDMMYYYY);
    return moment.duration(start.diff(end)).asDays();
  }

  static datesDiffInDays(startDate: Date, endDate: Date): number {
    const mStartDate = moment(startDate);
    const mEndDate = moment(endDate);

    const duration = moment.duration(mEndDate.diff(mStartDate));
    const days = duration.asDays();
    return days;
  }

  static datesDiffInMinutes(startDate: Date, endDate: Date): number {
    const mStartDate = moment(startDate);
    const mEndDate = moment(endDate);

    const duration = moment.duration(mEndDate.diff(mStartDate));
    const minutes = duration.asMinutes();
    return minutes;
  }
}

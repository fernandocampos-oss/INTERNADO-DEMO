export class StringUtil {
  static leftPad(padString: string, length: number): string {
    let result = '';
    for (let i = 0; i < length; i++) {
      result += padString;
    }
    return result;
  }

  static sanitizeUrlMeet(url: string): string {
    const CHARACTERS_TO_REMOVE = [' ', '/', ':'];
    return url
      .split('')
      .filter((x) => !CHARACTERS_TO_REMOVE.includes(x))
      .join('');
  }

  static reverse(str: string) {
    return str.split('').reverse().join('');
  }

  static contains(sValue: string, sSearch: string): boolean {
    return sValue.toLowerCase().includes(sSearch.toLowerCase());
  }

    static avatarLetter(value: string): string {
      if (!value)
          return '-';

      const firstLetter = value.substring(0,1).toUpperCase();
      const secondLetter = value.substring(1,2);
      return `${firstLetter}${secondLetter}`;
    }
}

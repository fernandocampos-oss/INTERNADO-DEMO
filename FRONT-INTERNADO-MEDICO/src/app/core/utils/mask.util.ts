import { StringUtil } from "./string.util";

const DIVISOR = 2;
const LEFT_PAD_CHARACTER = '*'

export class MaskUtil {

  private static MaskString(value: string, startPos: number = 0, maxDigits: number = 0): string {
    let result = '';

    if (value) {
      if (maxDigits == 0) {
        maxDigits = value.length;
      }

      const partDigits = Math.trunc(maxDigits / DIVISOR);
      const middlePos = (startPos + (partDigits));
      const endPos = (middlePos + partDigits);
      const endPosRest = (middlePos + partDigits);
      const restCharacters = value.substr((endPosRest + partDigits), value.length);

      result = `${value.substr(startPos, partDigits)}${StringUtil.leftPad(LEFT_PAD_CHARACTER, partDigits)}${value.substr(endPos, partDigits)}${restCharacters}`;

      /* DEBUG
      console.log('maxDigits: ', maxDigits);
      console.log('partDigits: ' , partDigits);
      console.log('middlePos: ' , middlePos);
      console.log('endPos: ', endPos);
      console.log('endPosRest: ', endPosRest);
      console.log('restCharacters: ', restCharacters);*/
    }

    return result;
  }

  public static MaskPhone(value: string): string {
    return MaskUtil.MaskString(value);
  }

  public static MaskEmail(value: string): string {
    const startPos = 0;
    const endPos = (value.indexOf('@') - 1)
    return MaskUtil.MaskString(value, startPos, endPos);
  }

}

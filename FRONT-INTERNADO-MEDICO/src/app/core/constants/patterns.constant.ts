export class Patterns {
  static readonly EMAIL = '^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$';
  static readonly DIGITS = `[0-9]*`;
  static readonly ALPHANUMERIC_SPECIAL = `^[A-Za-z0-9 _.#]+$`;
  static readonly ALPHANUMERIC = `^[A-Za-z0-9]+$`;
  static readonly CELL_PHONE = '^9([0-9]){8}$';
  static readonly STRONG_PASSWORD =
    '^(?=.*[A-Z].*[A-Z])(?=.*[!@#$&*])(?=.*[0-9].*[0-9])(?=.*[a-z].*[a-z].*[a-z]).{8}$';
}

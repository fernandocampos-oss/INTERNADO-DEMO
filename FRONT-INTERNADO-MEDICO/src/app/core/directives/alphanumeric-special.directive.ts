import { Directive, ElementRef, HostListener } from '@angular/core';

const REGEX_ALPHANUMERIC = '^[A-Za-z0-9 _.#]+$';
const REGEX_ALPHANUMERIC_NEGATIVE = '/^(?![A-Za-z0-9 _]+$)/g';

@Directive({
  selector: '[appAlphanumericSpecial]',
})
export class AlphanumericSpecialDirective {

  private _navigationKeys = [
    'Backspace',
    'Delete',
    'Tab',
    'Escape',
    'Enter',
    'Home',
    'End',
    'ArrowLeft',
    'ArrowRight',
    'Clear',
    'Copy',
    'Paste',
  ];
  private _allowCtrlKeys = [
    'a', // Ctrl+A
    'c', // Ctrl+C
    'v', // Ctrl+V
    'x', // Ctrl+X
  ];

  private _allowCmdKeys = [
    'a', // Cmd+A (Mac)
    'c', // Cmd+C (Mac)
    'v', // Cmd+V (Mac)
    'x', // Cmd+X (Mac)
  ];
  constructor(private el: ElementRef) {}

  @HostListener('keypress', ['$event'])
  onKeyDown(e: KeyboardEvent) {
    const isKeyAllow =
      this._navigationKeys.indexOf(e.key) > -1 ||
      (this._allowCtrlKeys.includes(e.key) && e.ctrlKey) ||
      (this._allowCmdKeys.includes(e.key) && e.metaKey);
    if (isKeyAllow) {
      return;
    }

    const regex = new RegExp(REGEX_ALPHANUMERIC).test(e.key);
    return regex;
  }
  @HostListener('paste', ['$event'])
  onPaste(event: ClipboardEvent) {
    event.preventDefault();
      const pastedInput: string = event.clipboardData!
      .getData('text/plain')
      .replace(/\W/g, '');

    document.execCommand('insertText', false, pastedInput);
  }
  @HostListener('drop', ['$event'])
  onDrop(event: DragEvent) {
    event.preventDefault();
      const textData = event.dataTransfer!
      .getData('text')
      .replace(/\W/g, '');

    this.el.nativeElement.focus();
    document.execCommand('insertText', false, textData);
  }
}

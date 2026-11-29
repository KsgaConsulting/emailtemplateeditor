import { Component, input } from '@angular/core';

const PATHS: Record<string, string> = {
  plus: 'M8 3v10M3 8h10',
  chev: 'M4 6l4 4 4-4',
  chevr: 'M6 4l4 4-4 4',
  x: 'M4 4l8 8M12 4l-8 8',
  color: 'M5 10.5L8 3l3 7.5M6 8h4M3 14h10',
  mark: 'M9.5 3.5l3 3-5.5 5.5H4v-3zM3 14h4',
  ul: 'M6 4h7M6 8h7M6 12h7M3 4v.1M3 8v.1M3 12v.1',
  ol: 'M7 4h6M7 8h6M7 12h6M3 3.2l1-.5v3M3 9.6h2L3 12h2',
  left: 'M3 4h10M3 7h7M3 10h10M3 13h7',
  center: 'M3 4h10M4.5 7h7M3 10h10M4.5 13h7',
  right: 'M3 4h10M6 7h7M3 10h10M6 13h7',
  clear: 'M5 3.5h7M8.5 3.5L6 12.5M3 13.5l10-10',
  undo: 'M5 6.5h5a3 3 0 010 6H6M5 6.5L7.5 4M5 6.5L7.5 9',
  redo: 'M11 6.5H6a3 3 0 000 6h4M11 6.5L8.5 4M11 6.5L8.5 9',
  indent: 'M3 3.5h10M7 7h6M7 10.5h6M3 14h10M3 6.5l2.5 2L3 10.5',
  outdent: 'M3 3.5h10M7 7h6M7 10.5h6M3 14h10M5.5 6.5L3 8.5l2.5 2',
  link: 'M7 9a2.5 2.5 0 003.5 0l2-2a2.5 2.5 0 00-3.5-3.5l-.7.7M9 7a2.5 2.5 0 00-3.5 0l-2 2A2.5 2.5 0 007 12.5l.7-.7',
};

@Component({
  selector: 'ks-i',
  template: `<svg class="i" [class.s]="small()" viewBox="0 0 16 16" aria-hidden="true"><path [attr.d]="d()" /></svg>`,
})
export class Icon {
  readonly name = input.required<string>();
  readonly small = input(false);
  d(): string {
    return PATHS[this.name()] ?? '';
  }
}

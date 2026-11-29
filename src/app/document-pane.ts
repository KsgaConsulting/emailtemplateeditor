import { Component, inject } from '@angular/core';
import { Store } from './store';
import { tr } from './i18n';

@Component({
  selector: 'ks-document-pane',
  template: `
    <div class="card" style="flex:1;min-height:0;display:flex;flex-direction:column;padding:16px 18px;gap:12px;margin-bottom:18px">
      <div style="display:flex;align-items:center">
        <span style="font-size:15px;font-weight:650">{{ tr('Document (ksga_jsontemplate)') }}</span><span class="spacer"></span>
        <button class="btn" [disabled]="!store.def()" (click)="format()">{{ tr('Formater') }}</button>
      </div>
      <textarea class="json" [attr.aria-label]="tr('Document JSON du template')" spellcheck="false" [value]="store.jsonText()" (input)="onInput($event)"></textarea>
    </div>
  `,
})
export class DocumentPane {
  protected readonly tr = tr;
  readonly store = inject(Store);

  onInput(e: Event): void {
    this.store.jsonText.set((e.target as HTMLTextAreaElement).value);
  }

  format(): void {
    const d = this.store.def();
    if (d) this.store.jsonText.set(JSON.stringify(d, null, 2));
  }
}

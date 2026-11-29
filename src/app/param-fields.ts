import { Component, inject, input, output } from '@angular/core';
import { ParamDef } from './model';
import { dateBounds, paramIssues, paramRules } from './params';
import { Repository } from './repository';
import { tr } from './i18n';

export interface ParamChange {
  key: string;
  value: string;
  name?: string;
  lookup?: boolean;
}

@Component({
  selector: 'ks-param-fields',
  template: `
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:12px 16px">
      @for (p of params(); track p.key) {
        <div style="display:flex;flex-direction:column;gap:4px">
          <label class="hint" style="color:#38415a" [for]="'prm-' + p.key">{{ p.label }}@if (p.required) { <span aria-hidden="true"> *</span> }</label>
          @switch (p.type) {
            @case ('int') { <input class="inp" type="number" step="1" [attr.min]="p.min" [attr.max]="p.max" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('decimal') { <input class="inp" type="number" step="any" [attr.min]="p.min" [attr.max]="p.max" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('float') { <input class="inp" type="number" step="any" [attr.min]="p.min" [attr.max]="p.max" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('money') { <input class="inp" type="number" step="0.01" [attr.min]="p.min" [attr.max]="p.max" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('date') {
              @if (p.withTime) { <input class="inp" type="datetime-local" [attr.min]="bounds(p).min" [attr.max]="bounds(p).max" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
              @else { <input class="inp" type="date" [attr.min]="bounds(p).min" [attr.max]="bounds(p).max" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            }
            @case ('email') { <input class="inp" type="email" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('url') { <input class="inp" type="url" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('phone') { <input class="inp" type="tel" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            @case ('choice') {
              <select class="sel" [id]="'prm-' + p.key" (change)="set(p, $any($event.target).value)">
                <option value="" [selected]="value(p) === ''">—</option>
                @for (o of p.choices ?? []; track o.value) { <option [value]="o.value" [selected]="value(p) === o.value">{{ o.label }}</option> }
              </select>
            }
            @case ('choices') {
              <div style="display:flex;flex-wrap:wrap;gap:4px 12px">
                @for (o of p.choices ?? []; track o.value) {
                  <label class="radio"><input type="checkbox" [checked]="picked(p, o.value)" (change)="toggle(p, o.value, $any($event.target).checked)" /> {{ o.label }}</label>
                }
              </div>
            }
            @case ('lookup') {
              <div style="display:flex;gap:6px;align-items:center">
                @if (repo.canPick) {
                  <button class="btn" style="height:34px" (click)="pickLookup(p)">{{ tr('Choisir…') }}</button>
                  <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ names()[p.key] || (value(p) ? value(p) : '—') }}</span>
                  @if (value(p)) { <button class="btn xs" [attr.aria-label]="tr('Effacer')" (click)="clearLookup(p)">×</button> }
                } @else {
                  <input class="inp" type="text" [id]="'prm-' + p.key" [value]="value(p)" [placeholder]="tr('identifiant (GUID)')" (change)="setLookup(p, $any($event.target).value.trim(), '')" />
                }
              </div>
              @if (p.lookupTable) { <span class="hint" style="font-size:11.5px">{{ p.lookupTable }}@if (p.lookupViewId) { · {{ tr('vue') }} } · {{ tr('max {0} résultats', p.maxRecords ?? 50) }}</span> }
            }
            @default {
              @if ((p.lines ?? 1) > 1) { <textarea class="inp" style="padding:6px 8px;height:auto" [attr.rows]="p.lines" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)"></textarea> }
              @else { <input class="inp" type="text" [id]="'prm-' + p.key" [value]="value(p)" (input)="set(p, $any($event.target).value)" /> }
            }
          }
          @for (m of rules(p); track m) { <span class="hint" style="font-size:11.5px">{{ m }}</span> }
          @if (p.hint) { <span class="hint" style="font-size:11.5px">{{ p.hint }}</span> }
          @for (m of issues(p); track m) { <span style="font-size:11.5px;color:#8f1d12" role="alert">{{ m }}</span> }
        </div>
      }
    </div>
  `,
})
export class ParamFields {
  protected readonly tr = tr;
  protected readonly repo = inject(Repository);

  readonly params = input.required<ParamDef[]>();
  readonly values = input.required<Record<string, string>>();
  readonly names = input<Record<string, string>>({});
  readonly changed = output<ParamChange>();
  readonly failed = output<string>();

  value(p: ParamDef): string { return this.values()[p.key] ?? ''; }
  rules(p: ParamDef): string[] { return paramRules(p); }
  bounds(p: ParamDef): { min?: string; max?: string } { return dateBounds(p); }
  issues(p: ParamDef): string[] { return this.value(p).trim() ? paramIssues(p, this.value(p)) : []; }

  set(p: ParamDef, v: string): void { this.changed.emit({ key: p.key, value: v }); }

  picked(p: ParamDef, v: string): boolean { return this.value(p).split(';').includes(v); }

  toggle(p: ParamDef, v: string, on: boolean): void {
    const cur = this.value(p).split(';').filter(Boolean).filter((x) => x !== v);
    this.set(p, (on ? [...cur, v] : cur).join(';'));
  }

  async pickLookup(p: ParamDef): Promise<void> {
    if (!p.lookupTable) return;
    try {
      const hit = await this.repo.pickRecord(p.lookupTable, p.lookupViewId);
      if (hit) this.setLookup(p, hit.id, hit.name);
    } catch (e) {
      this.failed.emit((e as Error).message);
    }
  }

  clearLookup(p: ParamDef): void { this.setLookup(p, '', ''); }

  setLookup(p: ParamDef, id: string, name: string): void { this.changed.emit({ key: p.key, value: id, name, lookup: true }); }
}

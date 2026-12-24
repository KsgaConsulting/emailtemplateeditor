import { Component, computed, inject, input, output, signal } from '@angular/core';
import { resolveRef } from './condition-dialog';
import { Def, labelOf } from './model';
import { Repository } from './repository';
import { Store } from './store';
import { formatCell, formatSettings } from './test-engine';
import { tr } from './i18n';

export interface TagOptionsResult {
  options: Def | null;
}

const NUMBER_PATTERNS = ['#,##0.00', '#,##0', '#,##0.0', '0.00', '0', '0.0', '000000'];
const MONEY_PATTERNS = ['#,##0.00', '#,##0', '0.00', '#,##0.00 €', '#,##0.00 $', '€ #,##0.00', '$ #,##0.00'];
const BOOL_PAIRS: [string, string][] = [['Oui', 'Non'], ['Yes', 'No'], ['Vrai', 'Faux'], ['True', 'False'], ['1', '0'], ['✓', '✗']];
const DATE_PATTERNS =['dd/MM/yyyy', 'dd/MM/yy', 'yyyy-MM-dd', 'yyyyMMdd', 'dd.MM.yyyy', 'dd-MM-yyyy', 'dd/MM', 'MM/yyyy'];
const DATETIME_PATTERNS = ['dd/MM/yyyy HH:mm', 'dd/MM/yyyy HH:mm:ss', 'yyyy-MM-dd HH:mm', 'yyyyMMddHHmm', 'yyyyMMddHHmmss', 'HH:mm'];

@Component({
  selector: 'ks-tag-dialog',
  template: `
    <div class="scrim modal">
      <div class="dlg" style="width:560px;max-width:100%" role="dialog" aria-modal="true" [attr.aria-label]="tr('Options de la donnée')" (click)="$event.stopPropagation()">
        <div class="dh"><h2>{{ tr('Options de la donnée') }}</h2><p>{{ label() }}</p></div>
        <div class="db">
          <div class="fs">
            <span class="lg">{{ tr('Afficher') }}</span>
            <div>
              <label class="radio"><input type="radio" name="tagmode" [checked]="mode() === 'value'" (change)="mode.set('value')" /> {{ tr('La valeur') }}</label>
              <label class="radio"><input type="radio" name="tagmode" [checked]="mode() === 'fieldLabel'" (change)="mode.set('fieldLabel')" /> {{ tr('Le nom du champ') }}</label>
            </div>
          </div>

          @if (mode() === 'value') {
            <div class="fs">
              <span class="lg">{{ tr('Format de la valeur') }}</span>
              <select class="sel lg" [attr.aria-label]="tr('Format de la donnée')" (change)="onKind($any($event.target).value)">
                <option value="" [selected]="kind() === ''">{{ tr('Automatique (texte de Dataverse)') }}</option>
                <option value="number" [selected]="kind() === 'number'">{{ tr('Nombre') }}</option>
                <option value="money" [selected]="kind() === 'money'">{{ tr('Montant') }}</option>
                <option value="date" [selected]="kind() === 'date'">{{ tr('Date') }}</option>
                <option value="datetime" [selected]="kind() === 'datetime'">{{ tr('Date et heure') }}</option>
                <option value="boolean" [selected]="kind() === 'boolean'">{{ tr('Oui / Non') }}</option>
              </select>
              @if (suggested() && suggested() !== kind()) { <span class="hint">{{ tr('Conseil : ce champ est de type « {0} » dans Dataverse.', tr(typeNames[suggested()])) }}</span> }

              @if (kind() === 'number' || kind() === 'money') {
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                  <span class="hint">{{ tr('Présentation') }}</span>
                  <select class="sel" [attr.aria-label]="tr('Présentation du nombre')" (change)="onPatternSelect($any($event.target).value)">
                    <option value="" [selected]="!custom() && pattern() === ''">{{ tr('Selon les décimales et la devise') }}</option>
                    @for (p of patterns(); track p) { <option [value]="p" [selected]="!custom() && pattern() === p">{{ p }}</option> }
                    <option value="__custom" [selected]="custom()">{{ tr('Format personnalisé…') }}</option>
                  </select>
                  @if (custom()) {
                    <input class="inp" style="width:200px;height:32px" [attr.aria-label]="tr('Format personnalisé')" placeholder="#,##0.00" [value]="pattern()" (input)="pattern.set($any($event.target).value)" />
                  }
                </div>
                @if (custom()) {
                  <span class="hint">{{ tr('Modèle : 0 = chiffre obligatoire, # = chiffre facultatif, virgule = séparateur de milliers, point = décimales. Le texte autour est conservé : 000000, #,##0.00 €, 0.0 %…') }}</span>
                }
              }
              @if ((kind() === 'number' || kind() === 'money') && !custom() && pattern() === '') {
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                  <span class="hint">{{ tr('Décimales') }}</span>
                  <select class="sel" [attr.aria-label]="tr('Nombre de décimales')" (change)="decimals.set($any($event.target).value)">
                    <option value="" [selected]="decimals() === ''">{{ tr('Auto') }}</option>
                    @for (d of [0, 1, 2, 3, 4]; track d) { <option [value]="d" [selected]="decimals() === '' + d">{{ d }}</option> }
                  </select>
                  @if (kind() === 'money') {
                    <span class="hint">{{ tr('Devise') }}</span>
                    <select class="sel" [attr.aria-label]="tr('Devise')" (change)="currency.set($any($event.target).value)">
                      <option value="" [selected]="currency() === ''">{{ tr('Sans symbole') }}</option>
                      @for (c of currencies; track c) { <option [value]="c" [selected]="currency() === c">{{ c }}</option> }
                    </select>
                  }
                </div>
              }
              @if (kind() === 'date' || kind() === 'datetime') {
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                  <span class="hint">{{ tr('Présentation') }}</span>
                  <select class="sel" [attr.aria-label]="tr('Présentation de la date')" (change)="onPatternSelect($any($event.target).value)">
                    <option value="" [selected]="!custom() && pattern() === ''">{{ tr('Réglage du document') }}</option>
                    @for (p of patterns(); track p) { <option [value]="p" [selected]="!custom() && pattern() === p">{{ p }}</option> }
                    <option value="__custom" [selected]="custom()">{{ tr('Format personnalisé…') }}</option>
                  </select>
                  @if (custom()) {
                    <input class="inp" style="width:200px;height:32px" [attr.aria-label]="tr('Format personnalisé')" placeholder="yyyyMMdd" [value]="pattern()" (input)="pattern.set($any($event.target).value)" />
                  }
                </div>
                @if (custom()) {
                  <span class="hint">{{ tr('Lettres reconnues : yyyy (année), yy (année sur 2 chiffres), MM (mois), dd (jour), HH (heure), mm (minutes), ss (secondes). Le reste est gardé tel quel : yyyyMMdd, dd.MM.yyyy, yyyy/MM/dd HH:mm…') }}</span>
                }
              }
              @if (kind() === 'boolean') {
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                  <span class="hint">{{ tr('Présentation') }}</span>
                  <select class="sel" [attr.aria-label]="tr('Présentation oui / non')" (change)="onBool($any($event.target).value)">
                    <option value="" [selected]="boolSel() === ''">{{ tr('Automatique (texte de Dataverse)') }}</option>
                    @for (p of boolPairs; track $index) { <option [value]="$index" [selected]="boolSel() === '' + $index">{{ p[0] }} / {{ p[1] }}</option> }
                    <option value="custom" [selected]="boolSel() === 'custom'">{{ tr('Format personnalisé…') }}</option>
                  </select>
                </div>
                @if (boolSel() === 'custom') {
                  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                    <span class="hint">{{ tr('Vrai') }}</span>
                    <input class="inp" style="width:130px;height:32px" [attr.aria-label]="tr('Texte pour vrai')" [placeholder]="tr('Oui')" [value]="trueLabel()" (input)="trueLabel.set($any($event.target).value)" />
                    <span class="hint">{{ tr('Faux') }}</span>
                    <input class="inp" style="width:130px;height:32px" [attr.aria-label]="tr('Texte pour faux')" [placeholder]="tr('Non')" [value]="falseLabel()" (input)="falseLabel.set($any($event.target).value)" />
                  </div>
                }
              }
              @if (kind() !== '') { <span class="hint">{{ tr('Exemple :') }} <strong>{{ sample() }}</strong></span> }
            </div>
          }

          <div class="fs">
            <span class="lg">{{ tr('Si la donnée est vide') }}</span>
            <input class="inp" [attr.aria-label]="tr('Texte si la donnée est vide')" [placeholder]="tr('Laisser vide pour reprendre le réglage du document (par défaut : rien)')" [value]="ifEmpty()" (input)="ifEmpty.set($any($event.target).value)" />
            <span class="hint">{{ tr('Ce texte remplace la donnée quand elle est vide, par exemple « Non renseigné » ou « — ».') }}</span>
          </div>
        </div>
        <div class="df">
          <button class="btn" (click)="reset()">{{ tr('Rétablir les valeurs par défaut') }}</button>
          <span class="spacer"></span>
          <button class="btn" (click)="closed.emit()">{{ tr('Annuler') }}</button>
          <button class="btn primary" (click)="confirm()">{{ tr('Enregistrer') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class TagDialog {
  protected readonly tr = tr;
  private readonly store = inject(Store);
  private readonly repo = inject(Repository);

  readonly ref = input.required<string>();
  readonly initial = input<Def | null>(null);
  readonly saved = output<TagOptionsResult>();
  readonly closed = output<void>();

  readonly mode = signal<'value' | 'fieldLabel'>('value');
  readonly kind = signal<string>('');
  readonly decimals = signal('');
  readonly currency = signal('');
  readonly pattern = signal('');
  readonly custom = signal(false);
  readonly trueLabel = signal('');
  readonly falseLabel = signal('');
  readonly ifEmpty = signal('');
  readonly suggested = signal('');
  readonly currencies = ['EUR', 'USD', 'GBP', 'CHF', 'MAD', 'CAD'];
  readonly typeNames: Record<string, string> = { number: 'nombre', money: 'montant', date: 'date', boolean: 'oui / non' };

  readonly label = computed(() => labelOf(this.store.def() ?? {}, this.ref()));
  readonly boolPairs = BOOL_PAIRS;
  readonly boolCustom = signal(false);
  readonly boolSel = computed(() => {
    if (this.boolCustom()) return 'custom';
    const t = this.trueLabel().trim(), f = this.falseLabel().trim();
    if (!t && !f) return '';
    const i = BOOL_PAIRS.findIndex((p) => p[0] === t && p[1] === f);
    return i >= 0 ? String(i) : 'custom';
  });
  readonly patterns = computed(() => this.patternsFor(this.kind()));

  private patternsFor(kind: string): string[] {
    return kind === 'datetime' ? DATETIME_PATTERNS : kind === 'number' ? NUMBER_PATTERNS : kind === 'money' ? MONEY_PATTERNS : DATE_PATTERNS;
  }

  onKind(v: string): void {
    if (v !== this.kind()) {
      this.pattern.set('');
      this.custom.set(false);
      this.boolCustom.set(false);
    }
    this.kind.set(v);
  }

  onBool(v: string): void {
    this.boolCustom.set(v === 'custom');
    if (v === '') {
      this.trueLabel.set('');
      this.falseLabel.set('');
    } else if (v !== 'custom') {
      const p = BOOL_PAIRS[Number(v)];
      this.trueLabel.set(p[0]);
      this.falseLabel.set(p[1]);
    }
  }

  readonly sample = computed(() => {
    const opts = this.build();
    const kind = this.kind();
    const raw = kind === 'boolean' ? true : kind === 'date' || kind === 'datetime' ? new Date().toISOString() : 1234.5;
    return formatCell({ raw, text: String(raw) }, opts ?? undefined, formatSettings(this.store.def() ?? {}));
  });

  constructor() {
    queueMicrotask(() => this.init());
  }

  private init(): void {
    const o = this.initial();
    if (o) {
      this.mode.set(o['mode'] === 'fieldLabel' ? 'fieldLabel' : 'value');
      const f = o['format'] ?? {};
      this.kind.set(f.kind ?? '');
      this.decimals.set(typeof f.decimals === 'number' ? String(f.decimals) : '');
      this.currency.set(f.currency ?? '');
      this.pattern.set(f.pattern ?? '');
      this.custom.set(!!f.pattern && !this.patternsFor(f.kind ?? '').includes(f.pattern));
      this.trueLabel.set(f.trueLabel ?? '');
      this.falseLabel.set(f.falseLabel ?? '');
      this.ifEmpty.set(o['ifEmpty'] ?? '');
    }
    void resolveRef(this.store.def(), this.store.record()?.entityName ?? '', this.repo, this.ref()).then((r) => {
      const s = r.kind === 'number' ? 'number' : r.kind === 'money' ? 'money' : r.kind === 'date' ? 'date' : r.kind === 'boolean' ? 'boolean' : '';
      this.suggested.set(s);
      if (s && !this.kind() && !this.initial()?.['format']) this.kind.set(s);
    });
  }

  private build(): Def | null {
    const out: Def = {};
    if (this.mode() === 'fieldLabel') out['mode'] = 'fieldLabel';
    else if (this.kind()) {
      const f: Def = { kind: this.kind() };
      if ((this.kind() === 'number' || this.kind() === 'money') && this.decimals() !== '') f['decimals'] = Number(this.decimals());
      if (this.kind() === 'money' && this.currency()) f['currency'] = this.currency();
      if (this.kind() !== 'boolean' && this.pattern().trim()) f['pattern'] = this.pattern();
      if (this.kind() === 'boolean') {
        if (this.trueLabel().trim()) f['trueLabel'] = this.trueLabel().trim();
        if (this.falseLabel().trim()) f['falseLabel'] = this.falseLabel().trim();
      }
      out['format'] = f;
    }
    if (this.ifEmpty().trim() !== '') out['ifEmpty'] = this.ifEmpty();
    return Object.keys(out).length ? out : null;
  }

  onPatternSelect(v: string): void {
    if (v === '__custom') {
      this.custom.set(true);
      return;
    }
    this.custom.set(false);
    this.pattern.set(v);
  }

  reset(): void {
    this.custom.set(false);
    this.boolCustom.set(false);
    this.mode.set('value');
    this.kind.set('');
    this.decimals.set('');
    this.currency.set('');
    this.pattern.set('');
    this.trueLabel.set('');
    this.falseLabel.set('');
    this.ifEmpty.set('');
  }

  confirm(): void {
    this.saved.emit({ options: this.build() });
  }
}

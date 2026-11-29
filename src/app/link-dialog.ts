import { Component, computed, inject, input, output, signal } from '@angular/core';
import { BUTTON_COLORS, ButtonStyle, CatItem, Def, buttonCss, buttonStyleOf, catalog, labelOf, readableOn } from './model';
import { Store } from './store';
import { tr } from './i18n';

export interface LinkResult {
  options: Def;
  label: string;
}

type Seg = { kind: 'text'; value: string } | { kind: 'tag'; ref: string };

const SCHEME = /^(https?:|mailto:|tel:)/i;

const URL_MODELS: { label: string; segs: Seg[] }[] = [
  { label: 'Lien vers l’enregistrement', segs: [{ kind: 'tag', ref: 'ctx.recordUrl' }] },
  { label: 'Site web + une donnée', segs: [{ kind: 'text', value: 'https://' }, { kind: 'tag', ref: '' }] },
  { label: 'Adresse e-mail (mailto:)', segs: [{ kind: 'text', value: 'mailto:' }, { kind: 'tag', ref: '' }] },
  { label: 'Téléphone (tel:)', segs: [{ kind: 'text', value: 'tel:' }, { kind: 'tag', ref: '' }] },
  { label: 'Page + paramètre', segs: [{ kind: 'text', value: 'https://exemple.fr/page?id=' }, { kind: 'tag', ref: '' }, { kind: 'text', value: '&nom=' }, { kind: 'tag', ref: '' }] },
];

@Component({
  selector: 'ks-seg-editor',
  template: `
    @for (s of segs(); track $index; let i = $index) {
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
        @if (s.kind === 'text') {
          <span class="ty" style="min-width:64px;justify-content:center">{{ tr('Texte') }}</span>
          <input class="inp" style="flex:1;min-width:0" [attr.aria-label]="tr('{0}, morceau {1} (texte)', label(), i + 1)" [placeholder]="i === 0 ? placeholder() : ''" [value]="s.value" (input)="setText(i, $any($event.target).value)" />
        } @else {
          <span class="ty" style="min-width:64px;justify-content:center;background:var(--accent-soft)">{{ tr('Donnée') }}</span>
          <select class="sel lg" style="flex:1;min-width:0" [attr.aria-label]="tr('{0}, morceau {1} (donnée)', label(), i + 1)" (change)="setRef(i, $any($event.target).value)">
            <option value="" [selected]="s.ref === ''">{{ tr('Choisir une donnée…') }}</option>
            @for (g of groups(); track g.name) {
              <optgroup [label]="tr(g.name)">@for (c of g.items; track c.ref) { <option [value]="c.ref" [selected]="c.ref === s.ref">{{ c.label }}</option> }</optgroup>
            }
          </select>
        }
        <button class="mini" type="button" [attr.aria-label]="tr('Monter le morceau {0}', (i + 1))" [disabled]="i === 0" (click)="move(i, -1)">↑</button>
        <button class="mini" type="button" [attr.aria-label]="tr('Descendre le morceau {0}', (i + 1))" [disabled]="i === segs().length - 1" (click)="move(i, 1)">↓</button>
        <button class="mini" type="button" [attr.aria-label]="tr('Retirer le morceau {0}', (i + 1))" (click)="remove(i)">×</button>
      </div>
    }
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <button class="btn xs soft" type="button" (click)="add({ kind: 'text', value: '' })">{{ tr('+ Texte') }}</button>
      <button class="btn xs soft" type="button" (click)="add({ kind: 'tag', ref: '' })">{{ tr('+ Donnée') }}</button>
      @if (models().length) {
        <select class="sel" [attr.aria-label]="tr('Modèle : {0}', label())" (change)="applyModel($any($event.target))">
          <option value="">{{ tr('Modèle…') }}</option>
          @for (m of models(); track m.label; let k = $index) { <option [value]="k">{{ tr(m.label) }}</option> }
        </select>
      }
    </div>
  `,
})
export class SegEditor {
  protected readonly tr = tr;
  readonly segs = input.required<Seg[]>();
  readonly groups = input.required<{ name: string; items: CatItem[] }[]>();
  readonly label = input('Morceaux');
  readonly placeholder = input('');
  readonly models = input<{ label: string; segs: Seg[] }[]>([]);
  readonly changed = output<Seg[]>();

  private emit(next: Seg[]): void { this.changed.emit(next); }
  add(s: Seg): void { this.emit([...this.segs(), s]); }
  remove(i: number): void { this.emit(this.segs().filter((_, k) => k !== i)); }
  move(i: number, d: number): void {
    const a = [...this.segs()];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    this.emit(a);
  }
  setText(i: number, value: string): void { this.emit(this.segs().map((s, k) => (k === i && s.kind === 'text' ? { ...s, value } : s))); }
  setRef(i: number, ref: string): void { this.emit(this.segs().map((s, k) => (k === i && s.kind === 'tag' ? { ...s, ref } : s))); }
  applyModel(sel: HTMLSelectElement): void {
    const m = this.models()[Number(sel.value)];
    sel.value = '';
    if (m) this.emit(m.segs.map((s) => ({ ...s })));
  }
}

@Component({
  selector: 'ks-link-dialog',
  imports: [SegEditor],
  template: `
    <div class="scrim modal">
      <div class="dlg" style="width:680px;max-width:100%" role="dialog" aria-modal="true" [attr.aria-label]="tr('Lien dynamique')" (click)="$event.stopPropagation()">
        <div class="dh"><h2>{{ tr('Lien dynamique') }}</h2><p>{{ tr('Le texte et l’adresse se composent de texte fixe et de données du message, dans l’ordre que vous voulez.') }}</p></div>
        <div class="db">
          <div class="fs">
            <span class="lg">{{ tr('Texte du lien') }}</span>
            <ks-seg-editor [label]="tr('Texte du lien')" [placeholder]="tr('Voir le dossier de ')" [segs]="textSegs()" [groups]="groups()" (changed)="textSegs.set($event)" />
            <span class="hint">{{ tr('Aperçu :') }} <strong>{{ textPreview() || '—' }}</strong></span>
          </div>

          <div class="fs">
            <span class="lg">{{ tr('Adresse (URL)') }}</span>
            <ks-seg-editor [label]="tr('Adresse')" [placeholder]="tr('https://')" [segs]="hrefSegs()" [groups]="groups()" [models]="urlModels" (changed)="hrefSegs.set($event)" />
            <span class="hint">{{ tr('Aperçu :') }} <strong style="word-break:break-all">{{ hrefPreview() || '—' }}</strong></span>
            @if (hrefWarning()) { <span class="hint" style="color:#b3261e">{{ hrefWarning() }}</span> }
            <span class="hint">{{ tr('Une adresse peut commencer par du texte (https://, mailto:, tel:) ou par une donnée qui contient déjà l’adresse complète. Seuls https, http, mailto et tel sont acceptés à l’envoi.') }}</span>
          </div>

          <label class="radio"><input type="checkbox" [checked]="newTab()" (change)="newTab.set($any($event.target).checked)" /> {{ tr('Ouvrir dans un nouvel onglet') }}</label>
          <label class="radio"><input type="checkbox" [checked]="asButton()" (change)="asButton.set($any($event.target).checked)" /> {{ tr('Afficher comme bouton') }}</label>
          @if (asButton()) {
            <div class="fs">
              <span class="lg">{{ tr('Apparence du bouton') }}</span>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                <span class="hint">{{ tr('Fond') }}</span>
                @for (c of colors; track c) {
                  <button class="sw" type="button" [style.background]="c" [attr.aria-label]="tr('Fond du bouton {0}', c)" (click)="setBg(c)"></button>
                }
                <input class="inp" style="width:96px;height:30px" [attr.aria-label]="tr('Couleur de fond (hexadécimal)')" placeholder="#2748c9" [value]="btn().bg" (change)="setBg($any($event.target).value)" />
                <span class="hint">{{ tr('Texte') }}</span>
                <input class="inp" style="width:96px;height:30px" [attr.aria-label]="tr('Couleur du texte (hexadécimal)')" [placeholder]="tr('#ffffff')" [value]="btn().color" (change)="setColor($any($event.target).value)" />
              </div>
              <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <select class="sel" [attr.aria-label]="tr('Taille du bouton')" (change)="setBtn('size', $any($event.target).value)">
                  <option value="sm" [selected]="btn().size === 'sm'">{{ tr('Petit') }}</option><option value="md" [selected]="btn().size === 'md'">{{ tr('Moyen') }}</option><option value="lg" [selected]="btn().size === 'lg'">{{ tr('Grand') }}</option>
                </select>
                <select class="sel" [attr.aria-label]="tr('Coins du bouton')" [title]="tr('Les coins arrondis s’affichent partout sauf dans Outlook pour Windows, où le bouton reste carré')" (change)="setBtn('radius', +$any($event.target).value)">
                  <option value="0" [selected]="btn().radius === 0">{{ tr('Coins carrés') }}</option><option value="6" [selected]="btn().radius === 6">{{ tr('Coins arrondis') }}</option><option value="24" [selected]="btn().radius === 24">{{ tr('Pilule') }}</option>
                </select>
                <select class="sel" [attr.aria-label]="tr('Position du bouton')" (change)="setBtn('align', $any($event.target).value)">
                  <option value="left" [selected]="btn().align === 'left'">{{ tr('À gauche') }}</option><option value="center" [selected]="btn().align === 'center'">{{ tr('Centré') }}</option><option value="right" [selected]="btn().align === 'right'">{{ tr('À droite') }}</option>
                </select>
                <label class="radio" style="margin:0"><input type="checkbox" [checked]="btn().full" (change)="setBtn('full', $any($event.target).checked)" /> {{ tr('Pleine largeur') }}</label>
              </div>
              <div style="padding:10px 0"><span [attr.style]="preview()">{{ textPreview() || 'Cliquez ici' }}</span></div>
              <span class="hint">{{ tr('Le bouton est un tableau d’une cellule colorée : il s’affiche correctement dans Outlook (Windows, Mac, web) et dans l’e-mail de Dynamics 365.') }}</span>
            </div>
          }
        </div>
        <div class="df">
          <button class="btn" (click)="closed.emit()">{{ tr('Annuler') }}</button>
          <button class="btn primary" [disabled]="!valid()" (click)="confirm()">{{ editing() ? tr('Enregistrer le lien') : tr('Insérer le lien') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class LinkDialog {
  protected readonly tr = tr;
  private readonly store = inject(Store);

  readonly initial = input<Def | null>(null);
  readonly editing = input(false);
  readonly saved = output<LinkResult>();
  readonly closed = output<void>();

  readonly urlModels = URL_MODELS;
  readonly textSegs = signal<Seg[]>([{ kind: 'text', value: '' }]);
  readonly hrefSegs = signal<Seg[]>([{ kind: 'text', value: 'https://' }]);
  readonly newTab = signal(true);
  readonly asButton = signal(false);
  readonly btn = signal<ButtonStyle>(buttonStyleOf({}));
  readonly colors = BUTTON_COLORS;

  readonly groups = computed(() => {
    const map = new Map<string, CatItem[]>();
    for (const c of catalog(this.store.def() ?? {})) map.set(c.group, [...(map.get(c.group) ?? []), c]);
    return Array.from(map, ([name, items]) => ({ name, items }));
  });

  private compose(segs: Seg[], tag: (ref: string) => string): string {
    return segs.map((s) => (s.kind === 'text' ? s.value : s.ref ? tag(s.ref) : '')).join('');
  }

  readonly textPreview = computed(() => this.compose(this.textSegs(), (r) => labelOf(this.store.def() ?? {}, r)).trim());
  readonly hrefPreview = computed(() => this.compose(this.hrefSegs(), (r) => `{${labelOf(this.store.def() ?? {}, r)}}`).trim());

  readonly hrefWarning = computed(() => {
    const first = this.hrefSegs().find((s) => (s.kind === 'text' ? s.value.trim() !== '' : s.ref !== ''));
    if (first?.kind === 'text' && !SCHEME.test(first.value.trim())) return 'L’adresse doit commencer par https://, http://, mailto: ou tel:.';
    return '';
  });

  readonly valid = computed(() => {
    const has = (segs: Seg[]) => segs.some((s) => (s.kind === 'text' ? s.value.trim() !== '' : s.ref !== ''));
    return has(this.textSegs()) && has(this.hrefSegs()) && !this.hrefWarning() && !this.hrefSegs().some((s) => s.kind === 'tag' && s.ref === '' ) ;
  });

  constructor() {
    queueMicrotask(() => this.init());
  }

  private init(): void {
    const o = this.initial();
    if (!o) {
      const first = this.groups()[0]?.items[0]?.ref ?? '';
      this.textSegs.set(first ? [{ kind: 'tag', ref: first }] : [{ kind: 'text', value: '' }]);
      return;
    }
    const clean = (v: unknown): Seg[] =>
      (Array.isArray(v) ? (v as Def[]) : [])
        .filter((s) => s && (s.kind === 'text' || s.kind === 'tag'))
        .map((s) => (s.kind === 'text' ? { kind: 'text' as const, value: String(s.value ?? '') } : { kind: 'tag' as const, ref: String(s.ref ?? '') }));
    const text = clean(o['text']);
    const href = clean(o['href']);
    if (text.length) this.textSegs.set(text);
    if (href.length) this.hrefSegs.set(href);
    this.newTab.set(o['newTab'] !== false);
    this.asButton.set(!!o['asButton']);
    this.btn.set(buttonStyleOf(o));
  }

  setBtn<K extends keyof ButtonStyle>(k: K, v: ButtonStyle[K]): void {
    this.btn.update((b) => ({ ...b, [k]: v }));
  }

  setBg(v: string): void {
    const hex = v.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) this.btn.update((b) => ({ ...b, bg: hex, color: readableOn(hex) }));
  }

  setColor(v: string): void {
    if (/^#[0-9a-fA-F]{6}$/.test(v.trim())) this.setBtn('color', v.trim());
  }

  preview(): string {
    return buttonCss({ ...this.btn(), full: false });
  }

  confirm(): void {
    if (!this.valid()) return;
    const keep = (segs: Seg[]): Seg[] => segs.filter((s) => (s.kind === 'text' ? s.value !== '' : s.ref !== ''));
    const text = keep(this.textSegs());
    const href = keep(this.hrefSegs()).map((s, i) => (i === 0 && s.kind === 'text' ? { ...s, value: s.value.trimStart() } : s));
    const options: Def = { text, href, newTab: this.newTab(), asButton: this.asButton() };
    if (this.asButton()) options['buttonStyle'] = { ...this.btn() };
    this.saved.emit({ options, label: this.textPreview() });
  }
}

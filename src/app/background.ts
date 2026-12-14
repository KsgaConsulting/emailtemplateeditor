import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Def } from './model';
import { Store } from './store';
import { tr } from './i18n';

export interface Bg {
  color: string;
  src: string;
  opacity: number;
  w: number;
  h: number;
  size: 'cover' | 'contain' | 'stretch' | 'auto';
  repeat: boolean;
  pos: 'center' | 'top' | 'bottom' | 'left' | 'right';
  pad: number;
  out: string;
}

export const BG_DEFAULT: Bg = { color: '', src: '', opacity: 100, w: 0, h: 0, size: 'cover', repeat: false, pos: 'center', pad: 20, out: '' };

const HEX = /^#[0-9a-fA-F]{6}$/;
const IMG_DATA = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i;
const IMG_URL = /^https:\/\/\S+$/i;

export function isImageSource(v: string): boolean {
  return IMG_DATA.test(v) || IMG_URL.test(v);
}

export function tint(color: string, opacity: number): string {
  if (!HEX.test(color)) return '';
  const o = Math.max(0, Math.min(100, opacity)) / 100;
  const mix = (i: number) => Math.round(255 - (255 - parseInt(color.slice(i, i + 2), 16)) * o).toString(16).padStart(2, '0');
  return `#${mix(1)}${mix(3)}${mix(5)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https:/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image illisible'));
    img.src = src;
  });
}

export async function fileToDataUrl(file: File, maxWidth = 1600): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('lecture impossible'));
    r.readAsDataURL(file);
  });
  const img = await loadImage(raw);
  if (img.width <= maxWidth && raw.length < 1_500_000) return raw;
  const w = Math.min(maxWidth, img.width);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = Math.round((img.height * w) / img.width);
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.86);
}

export async function bakeImage(src: string, color: string, opacity: number): Promise<string> {
  if (!src || opacity >= 100) return src;
  const img = await loadImage(src);
  const w = Math.min(img.width, 1600);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = Math.round((img.height * w) / img.width);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas indisponible');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.globalAlpha = opacity / 100;
  if (HEX.test(color)) {
    g.fillStyle = color;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.88);
}

function sizeCss(s: Bg['size']): string {
  return s === 'stretch' ? '100% 100%' : s;
}

export function bgPaperCss(bg: Bg | null): string {
  if (!bg || (!bg.color && !bg.out)) return '';
  const parts: string[] = [];
  const c = tint(bg.color, bg.opacity);
  if (c) parts.push(`background-color:${c}`);
  if (bg.out) {
    parts.push(`background-image:url("${bg.out}")`, `background-repeat:${bg.repeat ? 'repeat' : 'no-repeat'}`, `background-size:${sizeCss(bg.size)}`, `background-position:${bg.pos}`);
  }
  return parts.join(';');
}

const VML_START = '<!--[if gte mso 9]>';
const VML_END = '<![endif]-->';

export function wrapBackground(html: string, bg: Bg | null): string {
  if (!bg || (!bg.color && !bg.out)) return html;
  const color = tint(bg.color, bg.opacity);
  const table = document.createElement('table');
  table.setAttribute('data-bg', JSON.stringify({ color: bg.color, opacity: bg.opacity, w: bg.w, h: bg.h, size: bg.size, repeat: bg.repeat, pos: bg.pos, pad: bg.pad }));
  table.setAttribute('role', 'presentation');
  table.setAttribute('cellpadding', '0');
  table.setAttribute('cellspacing', '0');
  table.setAttribute('border', '0');
  table.setAttribute('width', bg.w ? String(bg.w) : '100%');
  if (bg.w) table.setAttribute('align', 'center');
  if (color) table.setAttribute('bgcolor', color);
  table.setAttribute('style', `border-collapse:collapse;width:${bg.w ? `${bg.w}px;max-width:100%` : '100%'}${color ? `;background-color:${color}` : ''}`);
  const tbody = document.createElement('tbody');
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.setAttribute('valign', 'top');
  if (color) td.setAttribute('bgcolor', color);
  if (bg.h) td.setAttribute('height', String(bg.h));
  const css: string[] = [];
  if (color) css.push(`background-color:${color}`);
  if (bg.out) {
    td.setAttribute('background', bg.out);
    css.push(`background-image:url('${bg.out}')`, `background-repeat:${bg.repeat ? 'repeat' : 'no-repeat'}`, `background-size:${sizeCss(bg.size)}`, `background-position:${bg.pos}`);
  }
  css.push(`padding:${bg.pad}px`, 'vertical-align:top');
  if (bg.h) css.push(`height:${bg.h}px`);
  td.setAttribute('style', css.join(';'));
  const vml = !!bg.out && /^https:/i.test(bg.out) && bg.w > 0 && bg.h > 0;
  td.innerHTML =
    (vml
      ? `${VML_START}<v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${bg.w}px;height:${bg.h}px;"><v:fill type="${bg.repeat ? 'tile' : 'frame'}" src="${bg.out}" color="${color || '#ffffff'}" /><v:textbox inset="0,0,0,0">${VML_END}`
      : '') +
    html +
    (vml ? `${VML_START}</v:textbox></v:rect>${VML_END}` : '');
  tr.appendChild(td);
  tbody.appendChild(tr);
  table.appendChild(tbody);
  return table.outerHTML;
}

export function splitBackground(body: string, def: Def): { inner: string; bg: Bg | null } {
  const doc = new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html');
  const kids = Array.from(doc.body.childNodes).filter((n) => !(n.nodeType === Node.TEXT_NODE && !(n.textContent ?? '').trim()));
  const first = kids[0];
  if (kids.length !== 1 || !(first instanceof HTMLTableElement) || !first.hasAttribute('data-bg')) return { inner: body, bg: null };
  let cfg: Def = {};
  try { cfg = JSON.parse(first.getAttribute('data-bg') ?? '{}'); } catch {  }
  const td = first.querySelector('td');
  if (!td) return { inner: body, bg: null };
  const out = td.getAttribute('background') ?? '';
  Array.from(td.childNodes).forEach((n) => { if (n.nodeType === Node.COMMENT_NODE && /\[if gte mso 9\]/.test(n.textContent ?? '')) n.remove(); });
  const opacity = typeof cfg.opacity === 'number' ? Math.max(10, Math.min(100, Math.round(cfg.opacity))) : 100;
  const original = typeof def?.backgroundSource === 'string' && opacity < 100 && isImageSource(def.backgroundSource) ? def.backgroundSource : out;
  const bg: Bg = {
    color: HEX.test(cfg.color ?? '') ? cfg.color : '',
    src: original,
    opacity,
    w: Math.max(0, Math.min(1200, Math.round(Number(cfg.w) || 0))),
    h: Math.max(0, Math.min(3000, Math.round(Number(cfg.h) || 0))),
    size: ['cover', 'contain', 'stretch', 'auto'].includes(cfg.size) ? cfg.size : 'cover',
    repeat: !!cfg.repeat,
    pos: ['center', 'top', 'bottom', 'left', 'right'].includes(cfg.pos) ? cfg.pos : 'center',
    pad: [0, 10, 20, 30, 40].includes(Number(cfg.pad)) ? Number(cfg.pad) : 20,
    out,
  };
  return { inner: td.innerHTML, bg };
}

@Component({
  selector: 'ks-background-dialog',
  template: `
    <div class="scrim modal">
      <div class="dlg" style="width:700px;max-width:100%" role="dialog" aria-modal="true" [attr.aria-label]="tr('Arrière-plan du message')" (click)="$event.stopPropagation()">
        <div class="dh"><h2>{{ tr('Arrière-plan du message') }}</h2><p>{{ tr('Une couleur, une image, ou les deux : elles se placent derrière tout le message.') }}</p></div>
        <div class="db">
          <div class="fs">
            <span class="lg">{{ tr('Couleur') }}</span>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <label class="radio" style="margin:0"><input type="checkbox" [checked]="useColor()" (change)="toggleColor($any($event.target).checked)" /> {{ tr('Utiliser une couleur') }}</label>
              @if (useColor()) {
                <input type="color" [attr.aria-label]="tr('Couleur de l’arrière-plan')" [value]="color()" (input)="color.set($any($event.target).value)" />
                <input class="inp" style="width:96px;height:30px" [attr.aria-label]="tr('Couleur (hexadécimal)')" [value]="color()" (change)="setHex($any($event.target).value)" />
                @for (c of swatches(); track c) {
                  <button class="sw" type="button" [style.background]="c" [attr.aria-label]="'Couleur ' + c" (click)="color.set(c)"></button>
                }
              }
            </div>
          </div>

          <div class="fs">
            <span class="lg">{{ tr('Image') }}</span>
            <div>
              <label class="radio"><input type="radio" name="bgsrc" [checked]="source() === 'none'" (change)="source.set('none')" /> {{ tr('Aucune') }}</label>
              <label class="radio"><input type="radio" name="bgsrc" [checked]="source() === 'file'" (change)="source.set('file')" /> {{ tr('Importer un fichier') }}</label>
              <label class="radio"><input type="radio" name="bgsrc" [checked]="source() === 'url'" (change)="source.set('url')" /> {{ tr('Adresse https') }}</label>
            </div>
            @if (source() === 'file') {
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" [attr.aria-label]="tr('Choisir l’image de fond')" (change)="pickFile($event)" />
              <span class="hint">{{ tr('Le fichier est incorporé au message (base64). Outlook pour Windows n’affiche pas ces images : préférez une adresse https pour lui.') }}</span>
            }
            @if (source() === 'url') {
              <input class="inp" [attr.aria-label]="tr('Adresse de l’image de fond')" [placeholder]="tr('https://…/fond.jpg')" [value]="url()" (input)="url.set($any($event.target).value)" />
            }
            @if (image()) { <img [src]="image()" alt="" style="max-height:70px;max-width:160px;border:1px solid var(--line);border-radius:6px" /> }
          </div>

          <div class="fs">
            <span class="lg">{{ tr('Visibilité (opacité)') }}</span>
            <div style="display:flex;gap:10px;align-items:center">
              <input type="range" min="10" max="100" step="5" style="flex:1" [attr.aria-label]="tr('Visibilité de l’arrière-plan en pourcentage')" [value]="opacity()" (input)="opacity.set(+$any($event.target).value)" />
              <input class="inp" type="number" min="10" max="100" style="width:72px;height:30px" [attr.aria-label]="tr('Visibilité en pourcentage')" [value]="opacity()" (change)="setOpacity($any($event.target).value)" />
              <span class="hint">%</span>
            </div>
            <span class="hint">{{ tr('100 % = couleur et image à pleine intensité ; moins = plus clair, comme s’il était fondu dans le blanc du message.') }}</span>
          </div>

          <div class="fs">
            <span class="lg">{{ tr('Dimensions') }}</span>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
              <span class="hint">{{ tr('Largeur') }}</span>
              <select class="sel" [attr.aria-label]="tr('Largeur du message')" (change)="width.set($any($event.target).value)">
                <option value="0" [selected]="width() === '0'">{{ tr('Pleine largeur') }}</option>
                @for (w of widths; track w) { <option [value]="w" [selected]="width() === '' + w">{{ w }} px</option> }
              </select>
              <span class="hint">{{ tr('Hauteur min.') }}</span>
              <input class="inp" type="number" min="0" max="3000" step="50" style="width:86px;height:32px" [attr.aria-label]="tr('Hauteur minimale en pixels')" [value]="height()" (change)="height.set(+$any($event.target).value || 0)" />
              <span class="hint">{{ tr('px (0 = selon le contenu)') }}</span>
            </div>
            @if (hasImage()) {
              <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <select class="sel" [attr.aria-label]="tr('Taille de l’image')" (change)="size.set($any($event.target).value)">
                  <option value="cover" [selected]="size() === 'cover'">{{ tr('Remplir (rogne si besoin)') }}</option>
                  <option value="contain" [selected]="size() === 'contain'">{{ tr('Ajuster (image entière)') }}</option>
                  <option value="stretch" [selected]="size() === 'stretch'">{{ tr('Étirer à la zone') }}</option>
                  <option value="auto" [selected]="size() === 'auto'">{{ tr('Taille réelle') }}</option>
                </select>
                <select class="sel" [attr.aria-label]="tr('Position de l’image')" (change)="pos.set($any($event.target).value)">
                  <option value="center" [selected]="pos() === 'center'">{{ tr('Centrée') }}</option><option value="top" [selected]="pos() === 'top'">{{ tr('En haut') }}</option>
                  <option value="bottom" [selected]="pos() === 'bottom'">{{ tr('En bas') }}</option><option value="left" [selected]="pos() === 'left'">{{ tr('À gauche') }}</option><option value="right" [selected]="pos() === 'right'">{{ tr('À droite') }}</option>
                </select>
                <label class="radio" style="margin:0"><input type="checkbox" [checked]="repeat()" (change)="repeat.set($any($event.target).checked)" /> {{ tr('Répéter l’image') }}</label>
              </div>
            }
            <div style="display:flex;gap:10px;align-items:center">
              <span class="hint">{{ tr('Marge intérieure') }}</span>
              <select class="sel" [attr.aria-label]="tr('Marge intérieure')" (change)="pad.set(+$any($event.target).value)">
                @for (p of pads; track p) { <option [value]="p" [selected]="pad() === p">{{ p }} px</option> }
              </select>
            </div>
            @if (hasImage() && source() === 'url' && !(width() !== '0' && height() > 0)) {
              <span class="hint">{{ tr('Pour qu’Outlook pour Windows affiche l’image, indiquez une largeur et une hauteur.') }}</span>
            }
          </div>

          <div class="fs">
            <span class="lg">{{ tr('Aperçu') }}</span>
            <div style="position:relative;height:120px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff">
              <div style="position:absolute;inset:0" [attr.style]="previewStyle()"></div>
              <div style="position:relative;padding:14px;font-size:13px">{{ tr('Bonjour, voici un aperçu du texte du message sur cet arrière-plan.') }}</div>
            </div>
          </div>
          @if (error()) { <p class="errbox">{{ error() }}</p> }
        </div>
        <div class="df">
          @if (initial()) { <button class="btn" (click)="remove()">{{ tr('Retirer l’arrière-plan') }}</button> }
          <span class="spacer"></span>
          <button class="btn" (click)="closed.emit()">{{ tr('Annuler') }}</button>
          <button class="btn primary" [disabled]="busy() || !canApply()" (click)="apply()">{{ busy() ? tr('Traitement…') : tr('Appliquer') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class BackgroundDialog {
  protected readonly tr = tr;
  private readonly store = inject(Store);

  readonly initial = input<Bg | null>(null);
  readonly saved = output<Bg | null>();
  readonly closed = output<void>();

  readonly useColor = signal(true);
  readonly color = signal('#eef3ff');
  readonly source = signal<'none' | 'file' | 'url'>('none');
  readonly file = signal('');
  readonly url = signal('');
  readonly opacity = signal(100);
  readonly width = signal('0');
  readonly height = signal(0);
  readonly size = signal<Bg['size']>('cover');
  readonly pos = signal<Bg['pos']>('center');
  readonly repeat = signal(false);
  readonly pad = signal(20);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly widths = [480, 560, 600, 640, 700, 800];
  readonly pads = [0, 10, 20, 30, 40];

  readonly swatches = computed<string[]>(() => ['#ffffff', '#f4f6fb', '#eef3ff', '#e1f4e8', '#fff8e8', '#fdeceb', '#2748c9', '#1b2030', ...(this.store.def()?.palette ?? [])]);
  readonly image = computed(() => (this.source() === 'file' ? this.file() : this.source() === 'url' && IMG_URL.test(this.url().trim()) ? this.url().trim() : ''));
  readonly hasImage = computed(() => !!this.image());
  readonly canApply = computed(() => (this.useColor() && HEX.test(this.color())) || !!this.image());

  readonly previewStyle = computed(() => {
    const parts = [`opacity:${this.opacity() / 100}`];
    if (this.useColor() && HEX.test(this.color())) parts.push(`background-color:${this.color()}`);
    if (this.image()) parts.push(`background-image:url("${this.image()}")`, `background-repeat:${this.repeat() ? 'repeat' : 'no-repeat'}`, `background-size:${this.size() === 'stretch' ? '100% 100%' : this.size()}`, `background-position:${this.pos()}`);
    return parts.join(';');
  });

  constructor() {
    queueMicrotask(() => this.init());
  }

  private init(): void {
    const b = this.initial();
    if (!b) return;
    this.useColor.set(!!b.color);
    if (b.color) this.color.set(b.color);
    if (b.src) {
      if (/^data:/i.test(b.src)) { this.source.set('file'); this.file.set(b.src); } else { this.source.set('url'); this.url.set(b.src); }
    }
    this.opacity.set(b.opacity);
    this.width.set(String(b.w));
    this.height.set(b.h);
    this.size.set(b.size);
    this.pos.set(b.pos);
    this.repeat.set(b.repeat);
    this.pad.set(b.pad);
  }

  toggleColor(on: boolean): void { this.useColor.set(on); }
  setHex(v: string): void { if (HEX.test(v.trim())) this.color.set(v.trim().toLowerCase()); }
  setOpacity(v: string): void { this.opacity.set(Math.max(10, Math.min(100, Math.round(Number(v)) || 100))); }

  async pickFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    this.error.set('');
    try {
      this.file.set(await fileToDataUrl(f));
    } catch {
      this.error.set(tr('Cette image ne peut pas être lue.'));
    }
  }

  async apply(): Promise<void> {
    if (!this.canApply()) return;
    this.error.set('');
    const color = this.useColor() && HEX.test(this.color()) ? this.color() : '';
    const src = this.image();
    let out = src;
    this.busy.set(true);
    try {
      out = await bakeImage(src, color, this.opacity());
    } catch {
      this.busy.set(false);
      this.opacity.set(100);
      this.error.set(tr('Cette image vient d’un site qui n’autorise pas son traitement : la visibilité ne peut pas lui être appliquée. Elle est remise à 100 % ; importez plutôt le fichier pour pouvoir la régler.'));
      return;
    }
    this.busy.set(false);
    this.saved.emit({
      color,
      src,
      opacity: this.opacity(),
      w: Number(this.width()) || 0,
      h: Math.max(0, Math.min(3000, this.height())),
      size: this.size(),
      repeat: this.repeat(),
      pos: this.pos(),
      pad: this.pad(),
      out,
    });
  }

  remove(): void {
    this.saved.emit(null);
  }
}

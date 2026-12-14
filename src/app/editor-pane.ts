import { Component, ElementRef, HostListener, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ConditionDialog, ConditionResult } from './condition-dialog';
import { Icon } from './icon';
import * as ops from './table-ops';
import { LinkDialog, LinkResult } from './link-dialog';
import { CatItem, Def, NAMED_PROPS, buttonStyleOf, catalog, styleButtonTable, conditionParts, esc, labelOf, nextConditionId, nextId } from './model';
import { Store } from './store';
import { TableDialog } from './table-dialog';
import { BackgroundDialog, Bg, bgPaperCss, splitBackground, wrapBackground } from './background';
import { TagDialog, TagOptionsResult } from './tag-dialog';
import { tr } from './i18n';

type Target = 'body' | 'subject';

const PATTERNS: Record<string, Record<string, string>> = {
  bar: { 'border-left': '4px solid #cfd5e3', padding: '4px 12px' },
  info: { 'background-color': '#eef3ff', 'border-left': '4px solid #2748c9', padding: '8px 12px', 'border-radius': '4px' },
  success: { 'background-color': '#e1f4e8', 'border-left': '4px solid #1f7a4d', padding: '8px 12px', 'border-radius': '4px' },
  warning: { 'background-color': '#fff8e8', 'border-left': '4px solid #e3b54f', padding: '8px 12px', 'border-radius': '4px' },
  danger: { 'background-color': '#fdeceb', 'border-left': '4px solid #c0392b', padding: '8px 12px', 'border-radius': '4px' },
  quote: { 'border-left': '3px solid #9aa3b5', padding: '2px 14px', 'font-style': 'italic' },
};
const PATTERN_ICONS: Record<string, string> = { info: 'ℹ️ ', success: '✅ ', warning: '⚠️ ', danger: '⛔ ' };
const PATTERN_PROPS =['background-color', 'border-left', 'padding', 'border-radius', 'font-style'];
const HR_STYLES: Record<string, string> = {
  thin: 'border:0;border-top:1px solid #cfd5e3;margin:12px 0',
  thick: 'border:0;border-top:3px solid #2748c9;margin:12px 0',
  dotted: 'border:0;border-top:2px dotted #9aa3b5;margin:12px 0',
  dashed: 'border:0;border-top:2px dashed #9aa3b5;margin:12px 0',
  double: 'border:0;border-top:4px double #9aa3b5;margin:12px 0',
};

const TAG_FORMATS = new Set(['spanStyle', 'bold', 'italic', 'underline', 'strikeThrough', 'foreColor', 'hiliteColor', 'fontName', 'fontSize', 'superscript', 'subscript', 'removeFormat']);
const TAG_SIZES: Record<string, string> = { '1': '10px', '2': '13px', '3': '16px', '4': '18px', '5': '24px', '6': '32px' };
type RcpKey = 'to' | 'cc' | 'bcc';


function condHeader(def: Def, id: string): string {
  const p = conditionParts(def, id);
  const actions =
    '<span class="grow"></span>' +
    `<button type="button" class="mod" data-action="add-elseif" title="${esc(tr('Ajouter une branche « Sinon si » entre « Alors » et « Sinon »'))}">${esc(tr('+ Sinon si'))}</button>` +
    `<button type="button" class="mod" data-action="edit-cond">${esc(tr('Modifier'))}</button>` +
    `<button type="button" class="mod" data-action="del-cond" aria-label="${esc(tr('Supprimer la condition'))}">${esc(tr('Supprimer'))}</button>`;
  if (!p) return `<span>Condition introuvable : ${esc(id)}</span>${actions}`;
  return '<span>SI</span>' + p.items.map((t, i) => (i ? `<span>${p.logic}</span>` : '') + `<span class="tag am">${esc(t)}</span>`).join('') + actions;
}

function elseifHeader(def: Def, id: string): string {
  const p = conditionParts(def, id);
  const actions =
    '<span class="grow"></span>' +
    `<button type="button" class="mod" data-action="edit-elseif">${esc(tr('Modifier'))}</button>` +
    `<button type="button" class="mod" data-action="del-elseif" aria-label="${esc(tr('Supprimer la branche Sinon si'))}">${esc(tr('Supprimer'))}</button>`;
  if (!p) return `<span>SINON SI : condition introuvable ${esc(id)}</span>${actions}`;
  return '<span>SINON SI</span>' + p.items.map((t, i) => (i ? `<span>${p.logic}</span>` : '') + `<span class="tag am">${esc(t)}</span>`).join('') + actions;
}

function elseifUi(def: Def, id: string): HTMLElement {
  const head = document.createElement('div');
  head.className = 'bh';
  head.setAttribute('data-ui', '');
  head.setAttribute('contenteditable', 'false');
  head.innerHTML = elseifHeader(def, id);
  return head;
}

function condBlock(def: Def, id: string): string {
  const part = (name: string) => `<div data-ksga-part="${name}" contenteditable="true"><p><br></p></div>`;
  return (
    `<div data-ksga="if" data-cond="${esc(id)}" class="blk c" contenteditable="false">` +
    `<div class="bh" data-ui>${condHeader(def, id)}</div>${part('then')}${part('else')}</div><p><br></p>`
  );
}

function tableHeader(def: Def, id: string): string {
  const t = (def.model?.tables ?? []).find((x: Def) => x.id === id);
  const actions =
    '<span class="grow"></span>' +
    `<button type="button" class="mod" data-action="edit-table">${esc(tr('Modifier'))}</button>` +
    `<button type="button" class="mod" data-action="del-table" aria-label="${esc(tr('Supprimer le tableau'))}">${esc(tr('Supprimer'))}</button>`;
  if (!t) return `<div class="bh" data-ui><span>TABLEAU introuvable : ${esc(id)}</span>${actions}</div>`;
  const heads = (t.columns ?? []).map((c: Def) => `<th>${esc(c.header ?? c.ref)}</th>`).join('');
  return (
    `<div class="bh" data-ui><span>TABLEAU</span><span style="font-weight:450">une ligne par ${esc(t.label ?? t.id)}</span>${actions}</div>` +
    `<div class="tw" data-ui><table class="ttab"><tr>${heads}</tr></table></div>`
  );
}

function tableBlock(def: Def, id: string): string {
  return `<div data-ksga="table" data-table="${esc(id)}" class="blk t" contenteditable="false">${tableHeader(def, id)}</div>`;
}

const BLOCK_TAGS = /^(UL|OL|TABLE|DIV|HR|BLOCKQUOTE|H1|H2|H3|H4)$/;

function normalizeBlocks(root: HTMLElement): void {
  root.querySelectorAll('ul > ul, ul > ol, ol > ul, ol > ol').forEach((inner) => {
    const parent = inner.parentElement;
    if (!parent) return;
    const prev = inner.previousElementSibling;
    if (prev && prev.tagName === 'LI') prev.appendChild(inner);
    else {
      const li = document.createElement('li');
      parent.insertBefore(li, inner);
      li.appendChild(inner);
    }
  });
  Array.from(root.querySelectorAll('p')).forEach((p) => {
    if (!Array.from(p.children).some((c) => BLOCK_TAGS.test(c.tagName))) return;
    const frag = document.createDocumentFragment();
    let run: HTMLElement | null = null;
    for (const n of Array.from(p.childNodes)) {
      if (n.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.test(n.nodeName)) {
        run = null;
        frag.appendChild(n);
      } else {
        if (!run) {
          run = document.createElement('p');
          const st = p.getAttribute('style');
          if (st) run.setAttribute('style', st);
          frag.appendChild(run);
        }
        run.appendChild(n);
      }
    }
    Array.from(frag.children).filter((c) => c.tagName === 'P').forEach((r) => {
      const last = r.lastChild;
      if (last?.nodeName === 'BR' && (r.textContent ?? '').trim()) last.remove();
      if (!(r.textContent ?? '').trim() && !r.querySelector('[data-ksga],img')) r.remove();
    });
    p.replaceWith(frag);
  });
}

function applyLinkLook(a: HTMLElement, o: Def | undefined): void {
  const wrap = a.closest('table[data-btn]') as HTMLElement | null;
  const d = a.ownerDocument;
  if (!o?.asButton) {
    a.removeAttribute('style');
    if (wrap) {
      const p = d.createElement('p');
      wrap.replaceWith(p);
      p.appendChild(a);
    }
    return;
  }
  let table = wrap;
  if (!table) {
    table = d.createElement('table');
    table.innerHTML = '<tbody><tr><td></td></tr></tbody>';
    const parent = a.parentElement;
    if (parent && /^(P|H1|H2|H3|H4)$/.test(parent.tagName)) {
      const clean = (n: Node | null) => (n?.textContent ?? '').replace(/[\s ]/g, '');
      const onlyLink = clean(parent) === clean(a) && !parent.querySelector('img,[data-ksga="tag"]');
      table.querySelector('td')!.appendChild(a);
      if (onlyLink) parent.replaceWith(table); else parent.after(table);
    } else {
      a.before(table);
      table.querySelector('td')!.appendChild(a);
    }
    if (!table.nextElementSibling) {
      const p = d.createElement('p');
      p.innerHTML = '<br>';
      table.after(p);
    }
  }
  styleButtonTable(table, buttonStyleOf(o));
}

function bodyToEditor(body: string, def: Def): string {
  const doc = new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html');
  const root = doc.body;
  normalizeBlocks(root);
  root.querySelectorAll('[data-ksga="tag"]').forEach((el) => {
    el.classList.add('tag', 'big');
    el.setAttribute('contenteditable', 'false');
  });
  root.querySelectorAll('[data-ksga="link"]').forEach((el) => {
    el.classList.add('tag', 'big');
    el.setAttribute('contenteditable', 'false');
    applyLinkLook(el as HTMLElement, def.linkOptions?.[el.getAttribute('data-id') ?? '']);
  });
  root.querySelectorAll('[data-ksga="if"]').forEach((el) => {
    el.classList.add('blk', 'c');
    el.setAttribute('contenteditable', 'false');
    const head = doc.createElement('div');
    head.className = 'bh';
    head.setAttribute('data-ui', '');
    head.innerHTML = condHeader(def, el.getAttribute('data-cond') ?? '');
    el.prepend(head);
    el.querySelectorAll(':scope > [data-ksga-part]').forEach((p) => p.setAttribute('contenteditable', 'true'));
    el.querySelectorAll(':scope > [data-ksga-part="elseif"]').forEach((p) => p.prepend(elseifUi(def, p.getAttribute('data-cond') ?? '')));
  });
  root.querySelectorAll('[data-ksga="table"]').forEach((el) => {
    el.classList.add('blk', 't');
    el.setAttribute('contenteditable', 'false');
    el.innerHTML = tableHeader(def, el.getAttribute('data-table') ?? '');
  });
  return root.innerHTML;
}

function editorToBody(el: HTMLElement): string {
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll('[data-ui]').forEach((n) => n.remove());
  c.querySelectorAll('[data-ksga],[data-ksga-part]').forEach((n) => {
    n.removeAttribute('contenteditable');
    n.classList.remove('tag', 'big', 'blk', 'c', 't');
    if (!n.classList.length) n.removeAttribute('class');
  });
  c.querySelectorAll('[data-ksga="link"]').forEach((n) => { if (!n.closest('table[data-btn]')) n.removeAttribute('style'); });
  c.querySelectorAll('.cur-cell,.cur-table').forEach((n) => {
    n.classList.remove('cur-cell', 'cur-table');
    if (!n.classList.length) n.removeAttribute('class');
  });
  c.querySelectorAll('[class=""]').forEach((n) => n.removeAttribute('class'));
  c.querySelectorAll('[style=""]').forEach((n) => n.removeAttribute('style'));
  normalizeBlocks(c);
  c.querySelectorAll('img').forEach((img) => {
    const s = img.getAttribute('style') ?? '';
    if (!/max-width/i.test(s)) img.setAttribute('style', `max-width:100%;height:auto${s ? ';' + s.replace(/^;+/, '') : ''}`);
  });
  return c.innerHTML;
}

function subjectToEditor(segs: Def[], def: Def): string {
  return segs
    .map((s) => {
      if (s?.kind === 'text') return esc(s.value);
      if (s?.kind === 'tag') return `<span class="tag" contenteditable="false" data-ref="${esc(s.ref)}">${esc(labelOf(def, s.ref))}</span>`;
      return `<span class="tag" contenteditable="false" data-raw="${esc(JSON.stringify(s))}">${esc(s?.kind ?? '?')}</span>`;
    })
    .join('');
}

function editorToSubject(el: HTMLElement, prev: Def[]): Def[] {
  const prevTags = prev.filter((s) => s?.kind === 'tag');
  let tagIndex = 0;
  const out: Def[] = [];
  const pushText = (t: string) => {
    const v = t.replace(/ /g, ' ');
    if (!v) return;
    const last = out[out.length - 1];
    if (last?.kind === 'text') last.value += v;
    else out.push({ kind: 'text', value: v });
  };
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) pushText(n.textContent ?? '');
    else if (n instanceof HTMLElement) {
      const raw = n.getAttribute('data-raw');
      const ref = n.getAttribute('data-ref');
      if (raw) {
        try { out.push(JSON.parse(raw)); } catch {  }
      } else if (ref) {
        const old = prevTags.find((t, i) => i >= tagIndex && t.ref === ref);
        tagIndex = old ? prevTags.indexOf(old) + 1 : tagIndex;
        out.push(old ? { ...old, ref } : { kind: 'tag', ref });
      } else if (n.tagName !== 'BR') pushText(n.textContent ?? '');
    }
  });
  return out;
}


const IMAGE_MAX_WIDTH = 800;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

function isImageFile(f: File): boolean {
  return IMAGE_TYPES.has(f.type);
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = src;
  });
}

async function prepareImage(file: File, maxWidth = IMAGE_MAX_WIDTH): Promise<{ src: string; width: number; height: number }> {
  const src = await readDataUrl(file);
  const img = await loadImage(src);
  const w = img.naturalWidth || maxWidth;
  const nh = img.naturalHeight || w;
  if (w <= maxWidth || file.type === 'image/gif') {
    const width = Math.min(w, maxWidth);
    return { src, width, height: Math.round((nh * width) / w) };
  }
  const canvas = document.createElement('canvas');
  canvas.width = maxWidth;
  canvas.height = Math.round((img.naturalHeight * maxWidth) / w);
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  return { src: canvas.toDataURL(type, 0.85), width: maxWidth, height: canvas.height };
}

@Component({
  selector: 'ks-editor-pane',
  imports: [Icon, ConditionDialog, LinkDialog, TableDialog, TagDialog, BackgroundDialog],
  template: `
    @if (!store.def()) {
      <div class="card notice">{{ tr('Le document JSON est invalide : corrigez-le dans l’onglet « Document ».') }}</div>
    } @else {
      <div class="card hdr">
        @for (row of rows; track row.key) {
          @if (row.key !== 'bcc' || recipients(row.key).length) {
            <div class="hrow">
              <span class="k">{{ tr(row.label) }}</span>
              @for (r of recipients(row.key); track $index) {
                <span class="tag">{{ rcpLabel(r) }}
                  <button class="x" [attr.aria-label]="tr('Retirer {0}', rcpLabel(r))" (click)="removeRcp(row.key, $index)"><ks-i name="x" [small]="true" /></button></span>
              }
              <input class="fld" type="email" [placeholder]="tr('adresse@exemple.fr')" [attr.aria-label]="tr('Adresse {0}', tr(row.label))" (keydown.enter)="addAddress(row.key, $event)" />
              <select class="sel" [attr.aria-label]="tr('Ajouter une donnée à {0}', tr(row.label))" (change)="addRef(row.key, $event)">
                <option value="">{{ tr('+ donnée') }}</option>
                @for (g of groups(); track g.name) {
                  <optgroup [label]="tr(g.name)">
                    @for (c of g.items; track c.ref) { <option [value]="c.ref">{{ c.label }}</option> }
                  </optgroup>
                }
              </select>
            </div>
          }
        }
        <div class="hrow" style="font-size:14px">
          <span class="k">{{ tr('Objet') }}</span>
          <div #subj class="subj" contenteditable="true" role="textbox" [attr.aria-label]="tr('Objet du message')" (input)="syncSubject()" (keydown.enter)="$event.preventDefault()"></div>
        </div>
      </div>

      <div class="card edwrap">
        <div class="insbar">
          <span class="lb">{{ tr('Insérer') }}</span>
          <select class="sel" [attr.aria-label]="tr('Insérer un champ')" (change)="insertFromSelect($event)">
            <option value="">{{ '{}' }} {{ tr('Champ…') }}</option>
            @for (g of groups(); track g.name) {
              <optgroup [label]="tr(g.name)">
                @for (c of g.items; track c.ref) { <option [value]="c.ref">{{ c.label }}</option> }
              </optgroup>
            }
          </select>
          <button class="ins" (mousedown)="$event.preventDefault()" (click)="linkDlg.set({ id: null })"><ks-i name="link" [small]="true" />{{ tr('Lien dynamique') }}</button>
          <button class="ins c" (mousedown)="$event.preventDefault()" (click)="openCondition(null)">{{ tr('Condition') }}</button>
          <button class="ins t" (mousedown)="$event.preventDefault()" (click)="tableDlg.set({ id: null })">{{ tr('Tableau') }}</button>
          <button class="ins" style="background:#fff;border-color:var(--line);color:var(--ink)" [title]="tr('Insérer une image (le logo à gauche, une zone de texte à droite)')" (mousedown)="$event.preventDefault()" (click)="imageInput.click()">{{ tr('Image') }}</button>
          <input #imageInput type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden [attr.aria-label]="tr('Choisir une image')" (change)="pickImage($event)" />
          <button class="ins" style="background:#fff;border-color:var(--line);color:var(--ink)" [title]="tr('Ajouter une bannière (image centrée, cliquable) à la fin du message : marketing, promotion, événement…')" (mousedown)="$event.preventDefault()" (click)="bannerInput.click()">{{ tr('Bannière') }}</button>
          <input #bannerInput type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden [attr.aria-label]="tr('Choisir l’image de la bannière')" (change)="pickBanner($event)" />
          <button class="ins" style="background:#fff;border-color:var(--line);color:var(--ink)" [title]="tr('Arrière-plan du message : couleur et/ou image, dimensions, visibilité')" (mousedown)="$event.preventDefault()" (click)="bgDlg.set(true)">{{ tr('Arrière-plan') }}</button>
          <select class="sel" [attr.aria-label]="tr('Insérer un bloc prêt à l’emploi')" [title]="tr('Blocs de mise en page prêts à remplir')" (change)="insertBlock($event)">
            <option value="">{{ tr('Bloc…') }}</option>
            <option value="cols2">{{ tr('2 colonnes') }}</option><option value="cols3">{{ tr('3 colonnes') }}</option>
            <option value="promo">{{ tr('Encadré promotion') }}</option><option value="footer">{{ tr('Pied de page (fin du message)') }}</option>
          </select>
          <span class="hint" style="margin-left:auto">{{ tr('Double-clic sur une donnée : format et valeur si vide') }}</span>
        </div>

        <div #body class="paper" [class.no-guides]="!store.tableGuides()" contenteditable="true" role="textbox" aria-multiline="true" [attr.aria-label]="tr('Corps du message')" [attr.style]="paperBg()" (input)="syncBody()" (click)="onPaperClick($event)" (dblclick)="onPaperDblClick($event)" (keydown)="onPaperKey($event)" (scroll)="imgSel.set(null)" (paste)="onPaste($event)" (drop)="onDrop($event)" (dragover)="onDragOver($event)"></div>
      </div>
    }
    @if (imgSel(); as s) {
      <div class="imgpop" role="dialog" [attr.aria-label]="tr('Taille et position de l’image')" [style.left.px]="s.left" [style.top.px]="s.top">
        <div class="imgpop-row"><span class="cap">{{ tr('Taille') }}</span>
          <input class="inp" type="number" min="16" max="800" style="width:78px;height:30px;font-size:13px" [attr.aria-label]="tr('Largeur de l’image en pixels')" [value]="s.width" (input)="setImgSize('w', $any($event.target).value)" />
          <span class="hint">×</span>
          <input class="inp" type="number" min="16" max="1600" style="width:78px;height:30px;font-size:13px" [attr.aria-label]="tr('Hauteur de l’image en pixels')" [value]="s.height" (input)="setImgSize('h', $any($event.target).value)" />
          <span class="hint">{{ tr('px') }}</span></div>
        <label class="radio" style="margin:0"><input type="checkbox" [checked]="s.lock" (change)="setImgLock($any($event.target).checked)" /> {{ tr('Garder les proportions') }}</label>
        <div class="imgpop-row">@for (w of imgPresets; track w) { <button class="btn xs" (click)="setImgSize('w', w)">{{ w }}</button> }</div>
        <div class="imgpop-row"><span class="cap">{{ tr('Texte') }}</span>
          <button class="btn xs" [class.soft]="s.wrap === 'none'" (click)="setImgWrap('none')">{{ tr('Dessous') }}</button>
          <button class="btn xs" [class.soft]="s.wrap === 'left'" (click)="setImgWrap('left')">{{ tr('À droite') }}</button>
          <button class="btn xs" [class.soft]="s.wrap === 'right'" (click)="setImgWrap('right')">{{ tr('À gauche') }}</button></div>
        @if (s.wrap === 'none') {
          <div class="imgpop-row"><span class="cap">{{ tr('Position') }}</span>
            <button class="btn xs" [class.soft]="s.align === 'left'" (click)="setImgAlign('left')">{{ tr('Gauche') }}</button>
            <button class="btn xs" [class.soft]="s.align === 'center'" (click)="setImgAlign('center')">{{ tr('Centre') }}</button>
            <button class="btn xs" [class.soft]="s.align === 'right'" (click)="setImgAlign('right')">{{ tr('Droite') }}</button>
            <button class="btn xs" [title]="tr('600 px, centrée : la largeur standard d’un e-mail')" (click)="setImgBanner()">{{ tr('Bannière 600') }}</button></div>
        }
        <div class="imgpop-row"><span class="cap">{{ tr('Lien') }}</span>
          <input class="inp" style="flex:1;min-width:0;height:30px;font-size:13px" [placeholder]="tr('https://… (image cliquable)')" [attr.aria-label]="tr('Adresse du lien de l’image')" [value]="s.href" (change)="setImgHref($any($event.target).value)" /></div>
        <div class="imgpop-row"><button class="btn xs" (click)="removeImg()">{{ tr('Supprimer l’image') }}</button><span class="spacer"></span><button class="btn xs primary" (click)="imgSel.set(null)">{{ tr('OK') }}</button></div>
      </div>
    }
    @if (linkDlg(); as d) {
      <ks-link-dialog [initial]="linkOptions(d.id)" [editing]="d.id !== null" (saved)="saveLink(d.id, $event)" (closed)="linkDlg.set(null)" />
    }
    @if (tableDlg(); as d) {
      <ks-table-dialog [initial]="tableDef(d.id)" [editing]="d.id !== null" (saved)="saveTable(d.id, $event)" (closed)="tableDlg.set(null)" />
    }
    @if (bgDlg()) {
      <ks-background-dialog [initial]="bg()" (saved)="saveBackground($event)" (closed)="bgDlg.set(false)" />
    }
    @if (tagDlg(); as d) {
      <ks-tag-dialog [ref]="d.ref" [initial]="tagOptions(d.id)" (saved)="saveTagOptions(d.id, $event)" (closed)="tagDlg.set(null)" />
    }
    @if (condDlg(); as d) {
      <ks-condition-dialog [initial]="conditionGroup(d.id)" [editing]="d.id !== null" [elseIf]="!!d.block || !!d.elseif" (saved)="saveCondition(d.id, $event)" (closed)="condDlg.set(null)" />
    }
  `,
})
export class EditorPane {
  protected readonly tr = tr;
  readonly store = inject(Store);
  private readonly bodyEl = viewChild<ElementRef<HTMLElement>>('body');
  private readonly subjEl = viewChild<ElementRef<HTMLElement>>('subj');

  readonly rows: { key: RcpKey; label: string }[] = [
    { key: 'to', label: 'À' },
    { key: 'cc', label: 'Cc' },
    { key: 'bcc', label: 'Cci' },
  ];
  readonly fonts = ['Segoe UI', 'Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Verdana', 'Tahoma', 'Courier New'];
  readonly sizes = [{ v: '1', l: '10 px' }, { v: '2', l: '13 px' }, { v: '3', l: '16 px' }, { v: '4', l: '18 px' }, { v: '5', l: '24 px' }, { v: '6', l: '32 px' }];

  readonly condDlg = signal<{ id: string | null; block?: HTMLElement; elseif?: boolean } | null>(null);
  readonly bg = signal<Bg | null>(null);
  readonly bgDlg = signal(false);
  readonly paperBg = computed(() => bgPaperCss(this.bg()));
  readonly tagDlg = signal<{ id: string; ref: string } | null>(null);
  readonly linkDlg = signal<{ id: string | null } | null>(null);
  readonly imgSel = signal<{ width: number; height: number; ratio: number; lock: boolean; wrap: 'none' | 'left' | 'right'; align: 'left' | 'center' | 'right'; href: string; left: number; top: number } | null>(null);
  readonly imgPresets = [80, 120, 160, 240, 320, 480, 800];
  private imgEl: HTMLImageElement | null = null;
  readonly tableDlg = signal<{ id: string | null } | null>(null);

  private target: Target = 'body';
  private saved: Range | null = null;
  private lastBody: string | null = null;
  private lastSubject: string | null = null;
  private lastCond: string | null = null;

  constructor() {
    this.store.tagInserter = (ref) => this.insertTag(ref);
    this.store.tableInserter = (id) => this.insertTable(id);
    this.store.textInserter = (text) => this.insertPlainText(text);
    this.store.formatter = (cmd, value) => this.exec(cmd, value);
    this.store.tableCmd = (cmd, arg) => this.tableCmd(cmd, arg);
    this.store.blockCmd = (cmd, arg) => this.blockCmd(cmd, arg);
    effect(() => {
      const def = this.store.def();
      const body = this.bodyEl()?.nativeElement;
      const subj = this.subjEl()?.nativeElement;
      if (!def || !body || !subj) return;
      untracked(() => {
        const b = String(def.body ?? '');
        const cond = JSON.stringify([def.conditions, def.labels, def.valueLabels, def.model?.tables]);
        if (b !== this.lastBody) {
          const split = splitBackground(b, def);
          this.bg.set(split.bg);
          body.innerHTML = bodyToEditor(split.inner, def);
          this.lastBody = b;
          this.lastCond = cond;
        } else if (cond !== this.lastCond) {
          this.lastCond = cond;
          body.querySelectorAll('[data-ksga="if"]').forEach((el) => {
            const head = el.querySelector(':scope > .bh[data-ui]');
            if (head) head.innerHTML = condHeader(def, el.getAttribute('data-cond') ?? '');
          });
          body.querySelectorAll('[data-ksga-part="elseif"]').forEach((el) => {
            const head = el.querySelector(':scope > .bh[data-ui]');
            if (head) head.innerHTML = elseifHeader(def, el.getAttribute('data-cond') ?? '');
          });
          body.querySelectorAll('[data-ksga="table"]').forEach((el) => {
            el.innerHTML = tableHeader(def, el.getAttribute('data-table') ?? '');
          });
        }
        const s = JSON.stringify(def.subject ?? []);
        if (s !== this.lastSubject) {
          subj.innerHTML = subjectToEditor(def.subject ?? [], def);
          this.lastSubject = s;
        }
      });
    });
  }

  groups(): { name: string; items: CatItem[] }[] {
    const map = new Map<string, CatItem[]>();
    for (const c of catalog(this.store.def() ?? {})) map.set(c.group, [...(map.get(c.group) ?? []), c]);
    return Array.from(map, ([name, items]) => ({ name, items }));
  }


  recipients(key: RcpKey): Def[] {
    return this.store.def()?.recipients?.[key] ?? [];
  }

  rcpLabel(r: Def): string {
    if (r?.kind === 'tag') return labelOf(this.store.def() ?? {}, r.ref);
    if (r?.kind === 'address') return String(r.value);
    return JSON.stringify(r);
  }

  private mutateRcp(key: RcpKey, fn: (list: Def[]) => Def[]): void {
    this.store.update((d) => {
      d.recipients = d.recipients ?? { from: { type: 'currentUser' }, to: [], cc: [], bcc: [] };
      d.recipients[key] = fn(d.recipients[key] ?? []);
    });
  }

  removeRcp(key: RcpKey, index: number): void {
    this.mutateRcp(key, (l) => l.filter((_, i) => i !== index));
  }

  addAddress(key: RcpKey, e: Event): void {
    e.preventDefault();
    const input = e.target as HTMLInputElement;
    const value = input.value.trim();
    if (!value) return;
    if (!input.checkValidity()) {
      input.reportValidity();
      return;
    }
    this.mutateRcp(key, (l) => [...l, { kind: 'address', value }]);
    input.value = '';
  }

  addRef(key: RcpKey, e: Event): void {
    const sel = e.target as HTMLSelectElement;
    const ref = sel.value;
    sel.value = '';
    if (!ref) return;
    this.store.ensureLabel(ref);
    this.mutateRcp(key, (l) => [...l, { kind: 'tag', ref }]);
  }


  @HostListener('document:selectionchange')
  onSelectionChange(): void {
    const sel = window.getSelection();
    if (!sel?.rangeCount) return;
    const body = this.bodyEl()?.nativeElement;
    const subj = this.subjEl()?.nativeElement;
    if (body?.contains(sel.anchorNode)) {
      this.target = 'body';
      this.saved = sel.getRangeAt(0).cloneRange();
      this.refreshTableState();
    } else if (subj?.contains(sel.anchorNode)) {
      this.target = 'subject';
      this.saved = sel.getRangeAt(0).cloneRange();
    }
  }

  private active(): HTMLElement | null {
    return (this.target === 'subject' ? this.subjEl() : this.bodyEl())?.nativeElement ?? null;
  }

  private restore(el: HTMLElement): void {
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (this.saved && el.contains(this.saved.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(this.saved);
    } else if (!sel.rangeCount || !el.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }

  exec(cmd: string, value?: string): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    this.target = 'body';
    this.restore(el);
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const tags = TAG_FORMATS.has(cmd) ? this.tagsInRange(el) : [];
    const before = tags.map((t) => this.tagState(t, el));
    document.execCommand('styleWithCSS', false, cmd === 'foreColor' || cmd === 'hiliteColor' ? 'true' : 'false');
    if (cmd === 'spanStyle') {
      let css: Record<string, string> = {};
      try { css = JSON.parse(value ?? '{}'); } catch {  }
      this.styleSelection(css);
    } else document.execCommand(cmd, false, value);
    if (tags.length) {
      this.formatTags(tags, cmd, value, before, el);
      const after = window.getSelection();
      if (after && (!after.rangeCount || after.getRangeAt(0).collapsed)) {
        const outer = (t: HTMLElement) => (t.parentElement?.hasAttribute('style') && t.parentElement.tagName === 'SPAN' && !t.parentElement.hasAttribute('data-ksga') ? t.parentElement : t);
        const r = document.createRange();
        r.setStartBefore(outer(tags[0]));
        r.setEndAfter(outer(tags[tags.length - 1]));
        after.removeAllRanges();
        after.addRange(r);
      }
    }
    this.syncBody();
  }

  private styleSelection(css: Record<string, string>): void {
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.getRangeAt(0).collapsed) return;
    const range = sel.getRangeAt(0);
    const root = range.commonAncestorContainer.nodeType === Node.TEXT_NODE ? range.commonAncestorContainer.parentNode! : range.commonAncestorContainer;
    const texts: Text[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n as Text;
      if (!range.intersectsNode(t) || !(t.textContent ?? '').length) continue;
      if (t.parentElement?.closest('[data-ksga],[data-ui]')) continue;
      texts.push(t);
    }
    if (!texts.length) return;
    const { startContainer, startOffset, endContainer, endOffset } = range;
    const last = texts.length - 1;
    if (texts[last] === endContainer && endOffset < texts[last].length) texts[last].splitText(endOffset);
    if (texts[0] === startContainer && startOffset > 0) texts[0] = texts[0].splitText(startOffset);
    const wrapped: HTMLElement[] = [];
    for (const t of texts) {
      if (!(t.textContent ?? '').length) continue;
      const p = t.parentElement;
      let span: HTMLElement;
      if (p && p.tagName === 'SPAN' && !p.hasAttribute('data-ksga') && p.childNodes.length === 1) span = p;
      else {
        span = document.createElement('span');
        t.replaceWith(span);
        span.appendChild(t);
      }
      for (const [k, v] of Object.entries(css)) if (v) span.style.setProperty(k, v);
      wrapped.push(span);
    }
    if (wrapped.length) {
      const r = document.createRange();
      r.setStartBefore(wrapped[0]);
      r.setEndAfter(wrapped[wrapped.length - 1]);
      sel.removeAllRanges();
      sel.addRange(r);
      this.saved = r.cloneRange();
    }
  }

  private tagsInRange(el: HTMLElement): HTMLElement[] {
    const sel = window.getSelection();
    if (!sel?.rangeCount) return [];
    const range = sel.getRangeAt(0);
    return (Array.from(el.querySelectorAll('[data-ksga="tag"]')) as HTMLElement[]).filter((t) => range.intersectsNode(t));
  }

  private tagState(tag: HTMLElement, root: HTMLElement): { bold: boolean; italic: boolean; underline: boolean; strike: boolean } {
    const cs = window.getComputedStyle(tag);
    const deco = (kind: string): boolean => {
      for (let n: HTMLElement | null = tag; n && n !== root; n = n.parentElement) if (window.getComputedStyle(n).textDecorationLine.includes(kind)) return true;
      return false;
    };
    return { bold: parseInt(cs.fontWeight, 10) >= 600, italic: cs.fontStyle === 'italic', underline: deco('underline'), strike: deco('line-through') };
  }

  private formatTags(tags: HTMLElement[], cmd: string, value: string | undefined, before: { bold: boolean; italic: boolean; underline: boolean; strike: boolean }[], root: HTMLElement): void {
    tags.forEach((tag, i) => {
      const pre = before[i];
      const parent = tag.parentElement;
      let wrap: HTMLElement | null =
        parent && parent.tagName === 'SPAN' && !parent.hasAttribute('data-ksga') && parent.hasAttribute('style') && parent.childNodes.length === 1 ? parent : null;
      const ensure = (): HTMLElement => {
        if (!wrap) {
          wrap = document.createElement('span');
          tag.replaceWith(wrap);
          wrap.appendChild(tag);
        }
        return wrap;
      };
      const now = this.tagState(tag, root);
      const toggleProp = (key: 'bold' | 'italic'): void => {
        const want = !pre[key];
        if (now[key] === want) return;
        const w = ensure();
        const prop = key === 'bold' ? 'font-weight' : 'font-style';
        if (want) w.style.setProperty(prop, key === 'bold' ? '700' : 'italic');
        else {
          w.style.removeProperty(prop);
          const still = this.tagState(tag, root)[key];
          if (still) w.style.setProperty(prop, key === 'bold' ? '400' : 'normal');
        }
      };
      const toggleDeco = (key: 'underline' | 'strike', kind: 'underline' | 'line-through'): void => {
        const want = !pre[key];
        if (now[key] === want) return;
        const w = ensure();
        const set = new Set((w.style.textDecorationLine || '').split(' ').filter(Boolean));
        if (want) set.add(kind); else set.delete(kind);
        if (set.size) w.style.textDecorationLine = [...set].join(' '); else w.style.removeProperty('text-decoration-line');
      };
      switch (cmd) {
        case 'bold': toggleProp('bold'); break;
        case 'italic': toggleProp('italic'); break;
        case 'underline': toggleDeco('underline', 'underline'); break;
        case 'strikeThrough': toggleDeco('strike', 'line-through'); break;
        case 'foreColor': if (value) ensure().style.color = value; break;
        case 'hiliteColor':
          if (value === 'transparent') wrap?.style.removeProperty('background-color');
          else if (value) ensure().style.backgroundColor = value;
          break;
        case 'fontName': if (value) ensure().style.fontFamily = value; break;
        case 'fontSize': if (value && TAG_SIZES[value]) ensure().style.fontSize = TAG_SIZES[value]; break;
        case 'spanStyle': {
          let css: Record<string, string> = {};
          try { css = JSON.parse(value ?? '{}'); } catch {  }
          for (const [k, v] of Object.entries(css)) if (v) ensure().style.setProperty(k, v);
          break;
        }
        case 'superscript': ensure().style.verticalAlign = 'super'; break;
        case 'subscript': ensure().style.verticalAlign = 'sub'; break;
        case 'removeFormat': wrap?.removeAttribute('style'); break;
        default: break;
      }
      const w = wrap as HTMLElement | null;
      if (w && !w.getAttribute('style')?.trim()) w.replaceWith(...Array.from(w.childNodes));
    });
  }

  private insertHtmlAtCaret(el: HTMLElement, html: string, opts: { block?: boolean } = {}): Element | null {
    this.restore(el);
    const sel = window.getSelection();
    if (!sel?.rangeCount) return null;
    let range = sel.getRangeAt(0);
    const startEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const zone = startEl?.closest('[contenteditable]');
    if (zone && zone !== el && zone.getAttribute('contenteditable') === 'false' && el.contains(zone)) {
      range = document.createRange();
      range.setStartAfter(zone);
      range.collapse(true);
    } else if (!range.collapsed) {
      range.deleteContents();
    }
    if (opts.block) {
      const para = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)?.closest('p,li,h1,h2,h3,h4,blockquote');
      if (para && el.contains(para)) {
        range = document.createRange();
        range.setStartAfter(para);
        range.collapse(true);
      }
    }
    const frag = range.createContextualFragment(html);
    let nodes = Array.from(frag.childNodes);
    if (range.startContainer === el && nodes.some((n) => n.nodeType === Node.TEXT_NODE || ['SPAN', 'A', 'IMG'].includes(n.nodeName))) {
      const p = document.createElement('p');
      p.appendChild(frag);
      range.insertNode(p);
      nodes = [p];
    } else {
      range.insertNode(frag);
    }
    const last = nodes[nodes.length - 1];
    if (last) {
      const after = document.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
    }
    return (nodes.find((n) => n.nodeType === Node.ELEMENT_NODE) as Element | undefined) ?? null;
  }


  private tableContext(): { el: HTMLElement; table: HTMLTableElement; cell: HTMLTableCellElement; cells: HTMLTableCellElement[] } | null {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return null;
    const sel = window.getSelection();
    let range: Range | null = null;
    if (sel?.rangeCount && el.contains(sel.anchorNode)) range = sel.getRangeAt(0);
    else if (this.saved && el.contains(this.saved.commonAncestorContainer)) range = this.saved;
    if (!range) return null;
    const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const cell = start?.closest('td,th') as HTMLTableCellElement | null;
    if (!cell || !el.contains(cell) || cell.closest('[data-ksga]')) return null;
    const table = cell.closest('table') as HTMLTableElement | null;
    if (!table) return null;
    const touched = range.collapsed
      ? [cell]
      : (Array.from(table.querySelectorAll('td,th')) as HTMLTableCellElement[]).filter((c) => c.closest('table') === table && range.intersectsNode(c));
    return { el, table, cell, cells: touched.length ? touched : [cell] };
  }

  private refreshTableState(): void {
    const c = this.tableContext();
    const next = {
      inTable: !!c,
      multi: !!c && c.cells.length > 1,
      merged: !!c && (c.cell.colSpan > 1 || c.cell.rowSpan > 1),
      nested: !!c && !!this.parentCell(c.table),
    };
    this.markCurrent(c);
    if (c) {
      const b = ops.readBorders(c.table);
      const old = this.store.tableBorders();
      if (b.mode !== old.mode || b.style !== old.style || b.width !== old.width || b.color !== old.color) this.store.tableBorders.set(b);
      const l = ops.readLook(c.table);
      const ol = this.store.tableLook();
      if (l.header !== ol.header || l.zebra !== ol.zebra || l.accent !== ol.accent || l.pad !== ol.pad || l.full !== ol.full) this.store.tableLook.set(l);
    }
    const cur = this.store.tableCtx();
    if (cur.inTable !== next.inTable || cur.multi !== next.multi || cur.merged !== next.merged || cur.nested !== next.nested) this.store.tableCtx.set(next);
  }

  private markCurrent(c: { el: HTMLElement; table: HTMLTableElement; cell: HTMLTableCellElement } | null): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    if (c && c.cell.classList.contains('cur-cell') && c.table.classList.contains('cur-table')) return;
    el.querySelectorAll('.cur-cell,.cur-table').forEach((n) => {
      n.classList.remove('cur-cell', 'cur-table');
      if (!n.classList.length) n.removeAttribute('class');
    });
    c?.cell.classList.add('cur-cell');
    c?.table.classList.add('cur-table');
  }

  private parentCell(table: HTMLTableElement): HTMLTableCellElement | null {
    const el = this.bodyEl()?.nativeElement;
    const cell = table.parentElement?.closest('td,th') as HTMLTableCellElement | null;
    return cell && el?.contains(cell) && !cell.closest('[data-ksga]') ? cell : null;
  }

  private placeCaret(cell: Element): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(cell);
    r.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
    this.saved = r.cloneRange();
  }

  tableCmd(cmd: string, arg?: unknown): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    if (cmd === 'insert') {
      const a = arg as { rows: number; cols: number; borders?: ops.BorderCfg; look?: ops.TableLook; where?: 'caret' | 'cell' | 'after' };
      const rows = Math.max(1, Math.min(20, a.rows));
      const cols = Math.max(1, Math.min(10, a.cols));
      this.target = 'body';
      const ctx = this.tableContext();
      let html = ops.newTableHtml(rows, cols);
      if (a.where === 'cell' && ctx) {
        const only = ctx.cell.childNodes.length === 1 && ctx.cell.firstChild?.nodeName === 'BR';
        if (only) ctx.cell.innerHTML = '';
        const r = document.createRange();
        r.selectNodeContents(ctx.cell);
        r.collapse(false);
        this.saved = r;
        html = ops.newTableHtml(rows, cols, { trailing: false });
      } else if (a.where === 'after' && ctx) {
        const r = document.createRange();
        r.setStartAfter(ctx.table);
        r.collapse(true);
        this.saved = r;
        html = ops.newTableHtml(rows, cols, { trailing: !this.parentCell(ctx.table) });
      }
      const table = this.insertHtmlAtCaret(el, html, { block: a.where !== 'after' && a.where !== 'cell' });
      if (table instanceof HTMLTableElement) {
        ops.applyBorders(table, a.borders ?? ops.DEFAULT_BORDERS);
        const look = a.look ?? this.store.tableLook();
        if (look.header || look.zebra || look.pad !== ops.DEFAULT_LOOK.pad || !look.full) ops.applyLook(table, look);
      }
      this.syncBody();
      const first = table?.querySelector('td');
      if (first) this.placeCaret(first);
      this.refreshTableState();
      return;
    }
    if (cmd === 'parent') {
      const inner = this.tableContext();
      const up = inner ? this.parentCell(inner.table) : null;
      if (up) {
        this.placeCaret(up);
        this.refreshTableState();
      }
      return;
    }
    const ctx = this.tableContext();
    if (!ctx) return;
    const { table, cell, cells } = ctx;
    const gc = ops.gridCellOf(ops.buildGrid(table), cell);
    if (!gc) return;
    let focus: Element | null = cell;
    switch (cmd) {
      case 'row-above': focus = ops.insertRow(table, gc, false); break;
      case 'row-below': focus = ops.insertRow(table, gc, true); break;
      case 'row-del': focus = ops.deleteRow(table, gc); break;
      case 'col-left': focus = ops.insertColumn(table, gc, false); break;
      case 'col-right': focus = ops.insertColumn(table, gc, true); break;
      case 'col-del': focus = ops.deleteColumn(table, gc); break;
      case 'merge': focus = cells.length > 1 ? ops.mergeCells(table, cells) : ops.mergeNeighbor(table, gc, 'right'); break;
      case 'merge-down': focus = ops.mergeNeighbor(table, gc, 'down'); break;
      case 'split': focus = ops.splitCell(table, gc); break;
      case 'align-cell': ops.alignCells(cells, arg as 'left' | 'center' | 'right'); break;
      case 'valign': ops.verticalAlign(cells, arg as 'top' | 'middle' | 'bottom'); break;
      case 'bg': ops.setBackground(cells, (arg as string | null) || null); break;
      case 'borders': {
        ops.applyBorders(table, arg as ops.BorderCfg);
        break;
      }
      case 'look': ops.applyLook(table, arg as ops.TableLook); break;
      case 'table-del': table.remove(); focus = null; break;
      default: return;
    }
    if (['row-above', 'row-below', 'row-del', 'col-left', 'col-right', 'col-del', 'merge', 'merge-down', 'split'].includes(cmd)) {
      const t = (focus?.closest('table') ?? (table.isConnected ? table : null)) as HTMLTableElement | null;
      if (t) { ops.reapplyBorders(t); ops.reapplyLook(t); }
    }
    if (focus) this.placeCaret(focus);
    this.syncBody();
    this.refreshTableState();
  }


  insertFromSelect(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    const ref = sel.value;
    sel.value = '';
    if (ref) this.insertTag(ref);
  }

  insertTag(ref: string): void {
    const el = this.active();
    const def = this.store.def();
    if (!el || !def) return;
    this.store.ensureLabel(ref);
    const label = labelOf(this.store.def() ?? def, ref);
    this.restore(el);
    if (this.target === 'subject') {
      document.execCommand('insertHTML', false, `<span class="tag" contenteditable="false" data-ref="${esc(ref)}">${esc(label)}</span>&nbsp;`);
      this.syncSubject();
    } else {
      const id = nextId(editorBodyDef(def, this.bodyEl()?.nativeElement), 't');
      this.insertHtmlAtCaret(el, `<span data-ksga="tag" data-id="${id}" data-ref="${esc(ref)}" class="tag big" contenteditable="false">${esc(label)}</span>&nbsp;`);
      this.syncBody();
    }
  }

  insertPlainText(text: string): void {
    const el = this.active();
    if (!el) return;
    this.restore(el);
    if (this.target === 'subject') {
      document.execCommand('insertText', false, text);
      this.syncSubject();
    } else {
      this.insertHtmlAtCaret(el, esc(text));
      this.syncBody();
    }
  }

  insertTable(id: string): void {
    const el = this.bodyEl()?.nativeElement;
    const def = this.store.def();
    if (!el || !def) return;
    this.target = 'body';
    this.restore(el);
    this.insertHtmlAtCaret(el, tableBlock(def, id) + '<p><br></p>', { block: true });
    this.syncBody();
  }


  openCondition(id: string | null): void {
    this.condDlg.set({ id });
  }

  conditionGroup(id: string | null): Def | null {
    const c = id ? this.store.def()?.conditions?.[id] : null;
    if (!c) return null;
    return Array.isArray(c.rules) ? c : { logic: 'and', rules: [c] };
  }

  saveCondition(id: string | null, res: ConditionResult): void {
    const def = this.store.def();
    if (!def) return;
    const cid = id ?? nextConditionId(def);
    const ctx = this.condDlg();
    for (const r of res.group.rules) {
      if (r['ref']) this.store.ensureLabel(r['ref']);
    }
    this.store.update((d) => {
      const old = { ...(d.conditions?.[cid] ?? { scope: 'record' }) };
      for (const k of ['ref', 'op', 'value', 'valueRef', 'table']) delete old[k];
      d.conditions = { ...(d.conditions ?? {}), [cid]: { ...old, scope: old.scope ?? 'record', logic: res.group.logic, rules: res.group.rules } };
      if (Object.keys(res.valueLabels).length) d.valueLabels = { ...(d.valueLabels ?? {}), ...res.valueLabels };
    });
    this.condDlg.set(null);
    if (id !== null) return;
    const el = this.bodyEl()?.nativeElement;
    const fresh = this.store.def();
    if (!el || !fresh) return;
    if (ctx?.block) {
      const block = ctx.block;
      if (!block.isConnected) return;
      const part = document.createElement('div');
      part.setAttribute('data-ksga-part', 'elseif');
      part.setAttribute('data-cond', cid);
      part.setAttribute('contenteditable', 'true');
      part.append(elseifUi(fresh, cid));
      part.insertAdjacentHTML('beforeend', '<p><br></p>');
      const other = block.querySelector(':scope > [data-ksga-part="else"]');
      if (other) block.insertBefore(part, other); else block.appendChild(part);
      this.syncBody();
      return;
    }
    this.target = 'body';
    this.restore(el);
    this.insertHtmlAtCaret(el, condBlock(fresh, cid), { block: true });
    this.syncBody();
  }

  onPaperClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    if (target instanceof HTMLImageElement) {
      this.selectImage(target);
      return;
    }
    this.imgSel.set(null);
    const linkEl = target.closest('[data-ksga="link"]');
    if (linkEl) {
      this.linkDlg.set({ id: linkEl.getAttribute('data-id') });
      return;
    }
    const tableBtn = target.closest('[data-action$="-table"]');
    if (tableBtn) {
      this.onTableAction(tableBtn);
      return;
    }
    const btn = target.closest('[data-action]');
    const block = btn?.closest('[data-ksga="if"]');
    if (!btn || !block) return;
    const action = btn.getAttribute('data-action');
    const id = block.getAttribute('data-cond') ?? '';
    if (action === 'edit-cond') {
      this.condDlg.set({ id });
    } else if (action === 'add-elseif') {
      this.condDlg.set({ id: null, block: block as HTMLElement });
    } else if (action === 'edit-elseif') {
      this.condDlg.set({ id: btn.closest('[data-ksga-part="elseif"]')?.getAttribute('data-cond') ?? '', elseif: true });
    } else if (action === 'del-elseif') {
      const part = btn.closest('[data-ksga-part="elseif"]');
      const pid = part?.getAttribute('data-cond') ?? '';
      part?.remove();
      this.syncBody();
      this.dropUnusedConditions([pid]);
    } else if (action === 'del-cond') {
      const ids = [id, ...Array.from(block.querySelectorAll('[data-ksga-part="elseif"]')).map((p) => p.getAttribute('data-cond') ?? '')];
      block.remove();
      this.syncBody();
      this.dropUnusedConditions(ids);
    }
  }

  private dropUnusedConditions(ids: string[]): void {
    const body = String(this.store.def()?.body ?? '');
    const gone = ids.filter((i) => i && !body.includes(`data-cond="${i}"`));
    if (gone.length) this.store.update((d) => { if (d.conditions) gone.forEach((i) => delete d.conditions[i]); });
  }

  saveBackground(bg: Bg | null): void {
    this.bg.set(bg);
    this.bgDlg.set(false);
    this.store.update((d) => {
      if (bg && bg.opacity < 100 && /^data:/i.test(bg.src)) d.backgroundSource = bg.src; else delete d.backgroundSource;
    });
    this.syncBody();
  }


  onPaperDblClick(e: MouseEvent): void {
    const tag = (e.target as HTMLElement).closest('[data-ksga="tag"]');
    if (!tag || !this.bodyEl()?.nativeElement.contains(tag)) return;
    const id = tag.getAttribute('data-id');
    const ref = tag.getAttribute('data-ref');
    if (id && ref) this.tagDlg.set({ id, ref });
  }

  tagOptions(id: string): Def | null {
    return this.store.def()?.tagOptions?.[id] ?? null;
  }

  saveTagOptions(id: string, res: TagOptionsResult): void {
    this.store.update((d) => {
      const all = { ...(d.tagOptions ?? {}) };
      if (res.options) all[id] = res.options; else delete all[id];
      if (Object.keys(all).length) d.tagOptions = all; else delete d.tagOptions;
    });
    this.tagDlg.set(null);
  }


  linkOptions(id: string | null): Def | null {
    return id ? (this.store.def()?.linkOptions?.[id] ?? null) : null;
  }

  saveLink(id: string | null, res: LinkResult): void {
    const def = this.store.def();
    if (!def) return;
    const lid = id ?? nextId(def, 'l');
    for (const seg of [...res.options['text'], ...res.options['href']]) {
      if (seg.kind === 'tag') this.store.ensureLabel(seg.ref);
    }
    this.store.update((d) => {
      d.linkOptions = { ...(d.linkOptions ?? {}), [lid]: { ...(d.linkOptions?.[lid] ?? {}), ...res.options } };
    });
    this.linkDlg.set(null);
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    if (id !== null) {
      const a = el.querySelector(`[data-ksga="link"][data-id="${id}"]`);
      if (a) { a.textContent = res.label; applyLinkLook(a as HTMLElement, res.options); }
      this.syncBody();
      return;
    }
    this.target = 'body';
    this.restore(el);
    const ins = this.insertHtmlAtCaret(el, `<a data-ksga="link" data-id="${esc(lid)}" class="tag big" contenteditable="false">${esc(res.label)}</a>&nbsp;`);
    const a = el.querySelector(`[data-ksga="link"][data-id="${lid}"]`) ?? ins;
    if (a instanceof HTMLElement) applyLinkLook(a, res.options);
    this.syncBody();
  }


  tableDef(id: string | null): Def | null {
    return id ? ((this.store.def()?.model?.tables ?? []) as Def[]).find((t) => t.id === id) ?? null : null;
  }

  saveTable(id: string | null, table: Def): void {
    const def = this.store.def();
    if (!def) return;
    const tid = id ?? String(table['id']);
    table['id'] = tid;
    this.store.update((d) => {
      d.model.tables = d.model.tables ?? [];
      const i = d.model.tables.findIndex((t: Def) => t.id === tid);
      if (i >= 0) d.model.tables[i] = table; else d.model.tables.push(table);
    });
    this.tableDlg.set(null);
    if (id !== null) return;
    this.insertTable(tid);
  }

  private onTableAction(btn: Element): void {
    const block = btn.closest('[data-ksga="table"]');
    if (!block) return;
    const id = block.getAttribute('data-table') ?? '';
    if (btn.getAttribute('data-action') === 'edit-table') {
      this.tableDlg.set({ id });
      return;
    }
    block.remove();
    this.syncBody();
    if (!String(this.store.def()?.body ?? '').includes(`data-table="${id}"`)) {
      this.store.update((d) => { d.model.tables = (d.model.tables ?? []).filter((t: Def) => t.id !== id); });
    }
  }


  async onPaste(e: ClipboardEvent): Promise<void> {
    const files = Array.from(e.clipboardData?.files ?? []).filter(isImageFile);
    if (!files.length) return;
    e.preventDefault();
    for (const f of files) await this.insertImageFile(f);
  }

  onDragOver(e: DragEvent): void {
    if (Array.from(e.dataTransfer?.items ?? []).some((i) => i.kind === 'file')) e.preventDefault();
  }

  async onDrop(e: DragEvent): Promise<void> {
    const files = Array.from(e.dataTransfer?.files ?? []).filter(isImageFile);
    if (!files.length) return;
    e.preventDefault();
    for (const f of files) await this.insertImageFile(f);
  }

  async pickImage(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = Array.from(input.files ?? []).find(isImageFile);
    input.value = '';
    const el = this.bodyEl()?.nativeElement;
    if (!file || !el) return;
    const img = await prepareImage(file, 320);
    const w = Math.min(img.width, 200);
    const h = Math.round((img.height * w) / img.width);
    this.target = 'body';
    const table = this.insertHtmlAtCaret(
      el,
      '<table style="border-collapse:collapse"><tbody><tr>' +
        `<td style="padding:0 16px 0 0;vertical-align:top"><img src="${img.src}" width="${w}" height="${h}" style="max-width:100%;height:auto" alt=""></td>` +
        '<td style="vertical-align:top"><p style="margin:0"><br></p></td></tr></tbody></table><p><br></p>',
      { block: true },
    );
    this.syncBody();
    const cell = table?.querySelectorAll('td')[1]?.querySelector('p');
    if (cell) {
      const r = document.createRange();
      r.setStart(cell, 0);
      r.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
    const logo = table?.querySelector('img');
    if (logo) this.selectImage(logo);
  }

  private async insertImageFile(file: File): Promise<void> {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    const { src, width, height } = await prepareImage(file);
    this.target = 'body';
    this.insertHtmlAtCaret(el, `<img src="${src}" width="${width}" height="${height}" style="max-width:100%;height:auto" alt="">`);
    this.syncBody();
    const img = Array.from(el.querySelectorAll('img')).find((i) => i.getAttribute('src') === src);
    if (img) this.selectImage(img);
  }


  private selectImage(img: HTMLImageElement): void {
    this.imgEl = img;
    const rect = img.getBoundingClientRect();
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const width = Number(img.getAttribute('width')) || Math.round(rect.width) || nw || 100;
    const height = Number(img.getAttribute('height')) || (nw && nh ? Math.round((width * nh) / nw) : Math.round(rect.height)) || width;
    const ratio = nw && nh ? nw / nh : width / height;
    const align = img.getAttribute('align');
    const stretched = Math.abs(width / height - ratio) > 0.02;
    this.imgSel.set({
      width,
      height,
      ratio,
      lock: !stretched,
      wrap: align === 'left' ? 'left' : align === 'right' ? 'right' : 'none',
      align: this.imgAlignment(img),
      href: img.closest('a')?.getAttribute('href') ?? '',
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 320)),
      top: Math.max(64, Math.min(rect.bottom + 8, window.innerHeight - 230)),
    });
    if (!img.getAttribute('width') || !img.getAttribute('height')) this.writeImg();
  }

  private writeImg(): void {
    const img = this.imgEl;
    const s = this.imgSel();
    if (!img || !s) return;
    img.setAttribute('width', String(s.width));
    img.setAttribute('height', String(s.height));
    if (s.wrap === 'none') img.removeAttribute('align');
    else img.setAttribute('align', s.wrap);
    const stretched = Math.abs(s.width / s.height - s.ratio) > 0.02;
    const base = stretched ? `width:${s.width}px;height:${s.height}px` : 'max-width:100%;height:auto';
    const margin = s.wrap === 'left' ? ';margin:0 14px 6px 0' : s.wrap === 'right' ? ';margin:0 0 6px 14px' : '';
    img.setAttribute('style', base + margin);
    this.syncBody();
  }

  setImgSize(dim: 'w' | 'h', value: number | string): void {
    const s = this.imgSel();
    if (!s) return;
    const n = Math.round(Number(value)) || 16;
    let width = s.width;
    let height = s.height;
    if (dim === 'w') {
      width = Math.max(16, Math.min(800, n));
      if (s.lock) height = Math.max(1, Math.round(width / s.ratio));
    } else {
      height = Math.max(16, Math.min(1600, n));
      if (s.lock) {
        width = Math.max(16, Math.round(height * s.ratio));
        if (width > 800) {
          width = 800;
          height = Math.round(width / s.ratio);
        }
      }
    }
    this.imgSel.set({ ...s, width, height });
    this.writeImg();
  }

  setImgLock(lock: boolean): void {
    const s = this.imgSel();
    if (!s) return;
    this.imgSel.set(lock ? { ...s, lock, height: Math.max(1, Math.round(s.width / s.ratio)) } : { ...s, lock });
    this.writeImg();
  }

  setImgWrap(wrap: 'none' | 'left' | 'right'): void {
    const s = this.imgSel();
    if (!s) return;
    this.imgSel.set({ ...s, wrap });
    this.writeImg();
  }

  private imgBlock(img: HTMLImageElement): HTMLElement | null {
    const root = this.bodyEl()?.nativeElement;
    if (!root) return null;
    const holder: HTMLElement = img.closest('a') ?? img;
    const b = holder.parentElement?.closest('p,td,th,li,h1,h2,h3,h4,div:not([data-ksga]):not([data-ksga-part])') as HTMLElement | null;
    if (b && b !== root) return b;
    const p = document.createElement('p');
    holder.replaceWith(p);
    p.appendChild(holder);
    return p;
  }

  private imgAlignment(img: HTMLImageElement): 'left' | 'center' | 'right' {
    const root = this.bodyEl()?.nativeElement;
    const b = (img.closest('a') ?? img).parentElement?.closest('p,td,th,li,div') as HTMLElement | null;
    const t = b && b !== root ? b.style.textAlign || b.getAttribute('align') : '';
    return t === 'center' ? 'center' : t === 'right' ? 'right' : 'left';
  }

  setImgAlign(align: 'left' | 'center' | 'right'): void {
    const img = this.imgEl;
    const s = this.imgSel();
    if (!img || !s) return;
    const b = this.imgBlock(img);
    if (!b) return;
    b.style.textAlign = align === 'left' ? '' : align;
    if (!b.getAttribute('style')) b.removeAttribute('style');
    this.imgSel.set({ ...s, align });
    this.syncBody();
  }

  setImgBanner(): void {
    this.setImgSize('w', 600);
    this.setImgAlign('center');
  }

  setImgHref(value: string): void {
    const img = this.imgEl;
    const s = this.imgSel();
    if (!img || !s) return;
    const v = value.trim();
    const a = img.closest('a');
    if (!v) {
      if (a && !a.hasAttribute('data-ksga')) { a.replaceWith(img); }
      this.imgSel.set({ ...s, href: '' });
    } else if (/^(https?:|mailto:|tel:)/i.test(v)) {
      let link = a;
      if (!link) {
        link = document.createElement('a');
        img.replaceWith(link);
        link.appendChild(img);
      }
      link.setAttribute('href', v);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
      this.imgSel.set({ ...s, href: v });
    } else return;
    this.syncBody();
  }

  insertBlock(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    const kind = sel.value;
    sel.value = '';
    const el = this.bodyEl()?.nativeElement;
    if (!kind || !el) return;
    this.target = 'body';
    if (kind === 'footer') {
      el.insertAdjacentHTML(
        'beforeend',
        `<hr style="${HR_STYLES['thin']}"><p style="font-size:11px;color:#7b8499;line-height:1.4">${esc(tr('Mentions légales : nom de la société, adresse, numéro d’immatriculation. Vous recevez ce message dans le cadre de votre relation avec nous.'))}</p>`,
      );
      this.syncBody();
      el.querySelector('p:last-of-type')?.scrollIntoView({ block: 'center' });
      return;
    }
    let html: string;
    if (kind === 'promo') {
      html =
        '<table style="border-collapse:collapse;width:100%"><tbody><tr><td style="background-color:#eef3ff;padding:24px;text-align:center">' +
        '<p style="font-size:22px;font-weight:700;margin:0 0 8px">Titre de la promotion</p>' +
        `<p style="margin:0 0 12px">${esc(tr('Décrivez votre offre en une ou deux phrases.'))}</p>` +
        '<p style="margin:0"><br></p></td></tr></tbody></table><p><br></p>';
    } else {
      const n = kind === 'cols3' ? 3 : 2;
      const w = Math.floor(100 / n);
      const cell = `<td style="width:${w}%;padding:0 8px;vertical-align:top"><p style="margin:0"><br></p></td>`;
      html = `<table style="border-collapse:collapse;width:100%"><tbody><tr>${cell.repeat(n)}</tr></tbody></table><p><br></p>`;
    }
    this.restore(el);
    const table = this.insertHtmlAtCaret(el, html, { block: true });
    if (table instanceof HTMLTableElement) {
      ops.applyBorders(table, { ...ops.DEFAULT_BORDERS, mode: 'none' });
      this.syncBody();
      const first = table.querySelector('td');
      if (first) this.placeCaret(first);
      this.refreshTableState();
    } else this.syncBody();
  }

  async pickBanner(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = Array.from(input.files ?? []).find(isImageFile);
    input.value = '';
    const el = this.bodyEl()?.nativeElement;
    if (!file || !el) return;
    const img = await prepareImage(file, 1200);
    const w = 600;
    const h = Math.round((img.height * w) / img.width);
    this.target = 'body';
    el.insertAdjacentHTML('beforeend', `<p style="text-align:center;margin-top:16px"><img src="${img.src}" width="${w}" height="${h}" style="max-width:100%;height:auto" alt=""></p><p><br></p>`);
    this.syncBody();
    const added = el.querySelectorAll('img');
    const banner = added[added.length - 1];
    if (banner) {
      banner.scrollIntoView({ block: 'center' });
      setTimeout(() => this.selectImage(banner), 300);
    }
  }

  removeImg(): void {
    this.imgEl?.remove();
    this.imgEl = null;
    this.imgSel.set(null);
    this.syncBody();
  }


  private blocksInRange(el: HTMLElement): HTMLElement[] {
    const sel = window.getSelection();
    if (!sel?.rangeCount) return [];
    const range = sel.getRangeAt(0);
    const isBlock = (n: Element) => /^(P|LI|H1|H2|H3|H4|BLOCKQUOTE)$/.test(n.tagName) || (n.tagName === 'DIV' && !n.hasAttribute('data-ksga') && !n.hasAttribute('data-ksga-part') && !n.querySelector('p,li,h1,h2,h3,h4,blockquote,div,ul,ol,table'));
    const hits = (Array.from(el.querySelectorAll('p,li,h1,h2,h3,h4,blockquote,div')) as HTMLElement[]).filter(
      (b) => isBlock(b) && range.intersectsNode(b) && !b.closest('[data-ui],[contenteditable="false"]'),
    );
    return hits.filter((b) => !hits.some((o) => o !== b && b.contains(o)));
  }

  private applyToBlocks(el: HTMLElement, fn: (b: HTMLElement) => void): void {
    this.blocksInRange(el).forEach((b) => {
      fn(b);
      if (!b.getAttribute('style')?.trim()) b.removeAttribute('style');
    });
  }

  private listsInRange(el: HTMLElement): HTMLElement[] {
    const lists = new Set<HTMLElement>();
    this.blocksInRange(el).forEach((b) => {
      const l = (b.tagName === 'LI' ? b.parentElement : b.closest('ul,ol')) as HTMLElement | null;
      if (l && el.contains(l)) lists.add(l);
    });
    return [...lists];
  }

  private inListItem(el: HTMLElement): boolean {
    const sel = window.getSelection();
    const n = sel?.anchorNode;
    const start = n instanceof Element ? n : n?.parentElement;
    return !!start?.closest('li') && el.contains(start);
  }

  onPaperKey(e: KeyboardEvent): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    if (e.key !== 'Tab' || !this.inListItem(el)) return;
    e.preventDefault();
    this.blockCmd(e.shiftKey ? 'indent-less' : 'indent-more');
  }

  private selectedItems(el: HTMLElement): HTMLLIElement[] {
    return this.blocksInRange(el).filter((b) => b.tagName === 'LI') as HTMLLIElement[];
  }

  private retag(list: HTMLElement, kind: 'ul' | 'ol'): HTMLElement {
    const n = document.createElement(kind);
    for (const a of Array.from(list.attributes)) {
      if (a.name === 'start' && kind === 'ul') continue;
      n.setAttribute(a.name, a.value);
    }
    n.style.removeProperty('list-style-type');
    if (!n.getAttribute('style')?.trim()) n.removeAttribute('style');
    while (list.firstChild) n.appendChild(list.firstChild);
    list.replaceWith(n);
    return n;
  }

  private convertItems(items: HTMLLIElement[], kind: 'ul' | 'ol'): HTMLElement[] {
    const groups = new Map<HTMLElement, HTMLLIElement[]>();
    items.forEach((li) => {
      const p = li.parentElement as HTMLElement;
      groups.set(p, [...(groups.get(p) ?? []), li]);
    });
    const out: HTMLElement[] = [];
    for (const [parent, its] of groups) {
      if (parent.tagName.toLowerCase() === kind) {
        out.push(parent);
        continue;
      }
      const kids = Array.from(parent.children);
      const first = kids.indexOf(its[0]);
      const last = kids.indexOf(its[its.length - 1]);
      if (first === 0 && last === kids.length - 1) {
        out.push(this.retag(parent, kind));
        continue;
      }
      const mid = document.createElement(kind);
      kids.slice(first, last + 1).forEach((k) => mid.appendChild(k));
      const tail = kids.slice(last + 1);
      parent.after(mid);
      if (tail.length) {
        const t = parent.cloneNode(false) as HTMLElement;
        tail.forEach((k) => t.appendChild(k));
        mid.after(t);
      }
      if (!parent.children.length) parent.remove();
      out.push(mid);
    }
    return out;
  }

  private caretInto(node: Node | undefined): void {
    if (!node) return;
    const r = document.createRange();
    r.selectNodeContents(node);
    r.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
    this.saved = r.cloneRange();
  }

  blockCmd(cmd: string, arg?: unknown): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    this.target = 'body';
    this.restore(el);
    switch (cmd) {
      case 'indent-more':
      case 'indent-less': {
        if (this.inListItem(el)) {
          document.execCommand(cmd === 'indent-more' ? 'indent' : 'outdent', false);
        } else {
          this.applyToBlocks(el, (b) => {
            const cur = parseInt(b.style.marginLeft || '0', 10) || 0;
            const next = Math.max(0, cur + (cmd === 'indent-more' ? 24 : -24));
            if (next) b.style.marginLeft = `${next}px`; else b.style.removeProperty('margin-left');
          });
        }
        break;
      }
      case 'first-indent':
        this.applyToBlocks(el, (b) => { if (b.style.textIndent) b.style.removeProperty('text-indent'); else b.style.textIndent = '24px'; });
        break;
      case 'line-height': this.applyToBlocks(el, (b) => { if (arg) b.style.lineHeight = String(arg); else b.style.removeProperty('line-height'); }); break;
      case 'space-before': this.applyToBlocks(el, (b) => { if (arg !== '' && arg != null) b.style.marginTop = `${arg}px`; else b.style.removeProperty('margin-top'); }); break;
      case 'space-after': this.applyToBlocks(el, (b) => { if (arg !== '' && arg != null) b.style.marginBottom = `${arg}px`; else b.style.removeProperty('margin-bottom'); }); break;
      case 'pattern': {
        const key = String(arg);
        const withIcon = key.endsWith('+i');
        const base = withIcon ? key.slice(0, -2) : key;
        const preset = PATTERNS[base];
        this.applyToBlocks(el, (b) => {
          if (b.tagName === 'LI') return;
          PATTERN_PROPS.forEach((p) => b.style.removeProperty(p));
          if (preset) Object.entries(preset).forEach(([k, v]) => b.style.setProperty(k, v));
          const first = b.firstChild;
          const icons = Object.values(PATTERN_ICONS);
          if (first?.nodeType === Node.TEXT_NODE) {
            const t = first.textContent ?? '';
            const known = icons.find((i) => t.startsWith(i));
            if (known && (!withIcon || known !== PATTERN_ICONS[base])) first.textContent = t.slice(known.length);
          }
          if (withIcon && PATTERN_ICONS[base]) {
            const f = b.firstChild;
            if (f?.nodeType === Node.TEXT_NODE && !(f.textContent ?? '').startsWith(PATTERN_ICONS[base])) f.textContent = PATTERN_ICONS[base] + (f.textContent ?? '');
            else if (!f || f.nodeType !== Node.TEXT_NODE) b.prepend(document.createTextNode(PATTERN_ICONS[base]));
          }
        });
        break;
      }
      case 'named': {
        const css = (arg ?? {}) as Record<string, string>;
        this.applyToBlocks(el, (b) => {
          if (b.tagName === 'LI') return;
          NAMED_PROPS.forEach((p) => b.style.removeProperty(p));
          Object.entries(css).forEach(([k, v]) => b.style.setProperty(k, v));
          if (!b.getAttribute('style')) b.removeAttribute('style');
        });
        break;
      }
      case 'save-style': {
        const name = String(arg ?? '').trim();
        const b = this.blocksInRange(el)[0];
        if (!name || !b) return;
        const css: Record<string, string> = {};
        NAMED_PROPS.forEach((p) => { const v = b.style.getPropertyValue(p); if (v) css[p] = v; });
        if (!Object.keys(css).length) return;
        this.store.update((d) => { d.paragraphStyles = { ...(d.paragraphStyles ?? {}), [name]: css }; });
        return;
      }
      case 'delete-style': {
        const name = String(arg ?? '');
        this.store.update((d) => {
          const all = { ...(d.paragraphStyles ?? {}) };
          delete all[name];
          if (Object.keys(all).length) d.paragraphStyles = all; else delete d.paragraphStyles;
        });
        return;
      }
      case 'palette-add': {
        const c = String(arg ?? '').toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(c)) return;
        this.store.update((d) => {
          const cur: string[] = d.palette ?? [];
          if (!cur.includes(c)) d.palette = [...cur, c].slice(-10);
        });
        return;
      }
      case 'palette-remove': {
        const c = String(arg ?? '').toLowerCase();
        this.store.update((d) => {
          const left = (d.palette ?? []).filter((x: string) => x !== c);
          if (left.length) d.palette = left; else delete d.palette;
        });
        return;
      }
      case 'list-type': {
        const kind = (arg as { kind: 'ul' | 'ol' }).kind;
        const items = this.selectedItems(el);
        if (!items.length) {
          document.execCommand(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false);
        } else if (items.every((li) => li.parentElement?.tagName.toLowerCase() === kind)) {
          if (items.some((li) => li.parentElement?.closest('li'))) document.execCommand('outdent', false);
          else document.execCommand(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false);
        } else {
          this.convertItems(items, kind);
          this.caretInto(items[0]);
        }
        break;
      }
      case 'list-style': {
        const a = arg as { kind: 'ul' | 'ol'; style: string };
        let items = this.selectedItems(el);
        if (!items.length) {
          document.execCommand(a.kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false);
          items = this.selectedItems(el);
        }
        const lists = this.convertItems(items, a.kind);
        lists.forEach((l) => { if (a.style) l.style.listStyleType = a.style; else l.style.removeProperty('list-style-type'); });
        this.caretInto(items[0]);
        break;
      }
      case 'list-start': {
        const n = Math.max(1, Math.floor(Number(arg)) || 1);
        const lists = new Set<HTMLElement>();
        this.selectedItems(el).forEach((li) => { const p = li.parentElement; if (p && p.tagName === 'OL') lists.add(p); });
        lists.forEach((l) => { if (n > 1) l.setAttribute('start', String(n)); else l.removeAttribute('start'); });
        break;
      }
      case 'hr': {
        const sp = /^space-(\d+)$/.exec(String(arg));
        if (sp) {
          const h = Math.min(120, Number(sp[1]));
          this.insertHtmlAtCaret(el, `<div style="height:${h}px;line-height:${h}px;mso-line-height-rule:exactly;font-size:1px">&nbsp;</div><p><br></p>`, { block: true });
          break;
        }
        const s = HR_STYLES[String(arg)];
        if (!s) return;
        this.insertHtmlAtCaret(el, `<hr style="${s}"><p><br></p>`, { block: true });
        break;
      }
      default: return;
    }
    this.syncBody();
  }


  syncBody(): void {
    const el = this.bodyEl()?.nativeElement;
    if (!el) return;
    const html = wrapBackground(editorToBody(el), this.bg());
    if (html === this.lastBody) return;
    this.lastBody = html;
    this.store.update((d) => { d.body = html; });
  }

  syncSubject(): void {
    const el = this.subjEl()?.nativeElement;
    const def = this.store.def();
    if (!el || !def) return;
    const segs = editorToSubject(el, def.subject ?? []);
    const key = JSON.stringify(segs);
    if (key === this.lastSubject) return;
    this.lastSubject = key;
    this.store.update((d) => { d.subject = segs; });
  }
}

function editorBodyDef(def: Def, body: HTMLElement | undefined): Def {
  return body ? { ...def, body: editorToBody(body) } : def;
}

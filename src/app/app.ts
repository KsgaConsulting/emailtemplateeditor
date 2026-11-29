import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { DataTree } from './data-tree';
import { DocumentPane } from './document-pane';
import { EditorPane } from './editor-pane';
import { FormatPanel } from './format-panel';
import { Picker } from './picker';
import { Store, Tab } from './store';
import { TestPane } from './test-pane';
import { LANGS, lang, setLang, tr } from './i18n';

@Component({
  selector: 'app-root',
  imports: [DataTree, DocumentPane, EditorPane, FormatPanel, Picker, TestPane],
  template: `
    <div class="ks">
      @if (store.contextError(); as err) {
        <div class="notice" role="alert">{{ err }}</div>
      } @else {
        <div class="topbar">
          <h1>{{ store.record()?.name || tr('Chargement…') }}</h1>
          @if (store.record()?.entityName) { <span class="pill">{{ store.record()?.entityName }}</span> }
          @for (c of store.record()?.categories ?? []; track c) { <span class="pill cat">{{ c }}</span> }
          <div class="seg" role="tablist">
            @for (t of tabs; track t.id) {
              <button role="tab" [attr.aria-selected]="store.tab() === t.id" [class.on]="store.tab() === t.id" (click)="store.tab.set(t.id)">{{ tr(t.label) }}</button>
            }
          </div>
          <div class="spacer"></div>
          <select class="sel" style="height:30px;width:auto" [attr.aria-label]="tr('Langue')" [title]="tr('Langue de l’éditeur')" (change)="setLang($any($event.target).value)">
            @for (l of langs; track l.code) { <option [value]="l.code" [selected]="lang() === l.code">{{ l.label }}</option> }
          </select>
          @if (store.isLocal) { <span class="pill" [title]="tr('Aucun Xrm détecté : l’enregistrement va dans le navigateur')">{{ tr('Mode local') }}</span> }
          @if (store.message(); as m) { <span class="msg" [class.err]="m.error" role="status">{{ m.text }}</span> }
          @if (!shown().length) {
            <span class="pill ok" role="status" [title]="tr('Le document est cohérent')">{{ tr('✓ Aucun problème') }}</span>
          } @else {
            <button class="pill warn" [attr.aria-expanded]="showProblems()" aria-controls="problems-list" (click)="showProblems.set(!showProblems())">
              ⚠ {{ shown().length }} {{ shown().length > 1 ? tr('problèmes') : tr('problème') }}</button>
          }
          <button class="btn primary" [disabled]="!store.canSave()" (click)="store.save()">
            {{ store.status() === 'saving' ? tr('Enregistrement…') : tr('Enregistrer') }}</button>
          @if (showProblems() && shown().length) {
            <div class="pop-problems" id="problems-list" role="region" [attr.aria-label]="tr('Problèmes du document')">
              <span class="cap">{{ tr('Problèmes ({0})', shown().length) }}</span>
              <ul class="problems">@for (p of shown(); track p) { <li>{{ p }}</li> }</ul>
            </div>
          }
        </div>

        <div class="body" [style.grid-template-columns]="columns()">
          @if (dataOpen()) {
            <div class="left"><ks-data-tree /></div>
          } @else {
            <button class="rail left-rail" aria-expanded="false" [attr.aria-label]="tr('Afficher le panneau Données')" [title]="tr('Afficher les données')" (click)="store.setSide('data')"><span>{{ tr('» Données') }}</span></button>
          }

          <div class="center">
            @switch (store.tab()) {
              @case ('editor') { <ks-editor-pane /> }
              @case ('document') { <ks-document-pane /> }
              @case ('test') { <ks-test-pane /> }
            }
          </div>

          @if (store.tab() === 'editor') {
            @if (store.side() === 'format') {
              <ks-format-panel class="right fmt" />
            } @else {
              <button class="rail right-rail" aria-expanded="false" [attr.aria-label]="tr('Afficher le panneau Mise en forme')" [title]="tr('Afficher la mise en forme')" (click)="store.setSide('format')"><span>{{ tr('« Mise en forme') }}</span></button>
            }
          }
        </div>

        @if (store.picker(); as p) {
          <ks-picker [mode]="p.mode" [path]="p.path" (closed)="store.picker.set(null)" />
        }
      }
    </div>
  `,
})
export class App {
  protected readonly tr = tr;
  protected readonly lang = lang;
  protected readonly langs = LANGS;
  protected readonly setLang = setLang;
  readonly store = inject(Store);
  readonly showProblems = signal(false);

  readonly dataOpen = computed(() => this.store.tab() !== 'editor' || this.store.side() === 'data');
  readonly columns = computed(() => {
    const left = this.dataOpen() ? 300 : 40;
    if (this.store.tab() !== 'editor') return `${left}px minmax(0,1fr)`;
    const right = this.store.side() === 'format' ? (this.store.tableCtx().inTable ? 196 : 148) : 40;
    return `${left}px minmax(0,1fr) ${right}px`;
  });
  readonly tabs: { id: Tab; label: string }[] = [
    { id: 'editor', label: 'Éditeur' },
    { id: 'document', label: 'Document' },
    { id: 'test', label: 'Test' },
  ];

  constructor() {
    effect(() => { document.documentElement.lang = lang(); });
    void this.store.init();
  }

  shown(): string[] {
    return this.store.problems().map((p) => p.replace(/^STRUCTURE /, ''));
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.showProblems.set(false);
  }

  @HostListener('window:beforeunload', ['$event'])
  onUnload(e: BeforeUnloadEvent): void {
    if (this.store.dirty()) e.preventDefault();
  }
}

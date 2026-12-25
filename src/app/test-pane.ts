import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { composeMessage, paramBlockers } from './compose';
import { TestData } from './model';
import { ParamChange, ParamFields } from './param-fields';
import { Repository } from './repository';
import { Store } from './store';
import { Rendered, previewDocument } from './test-engine';
import { tr } from './i18n';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Component({
  selector: 'ks-test-pane',
  imports: [ParamFields],
  template: `
    @if (!store.def()) {
      <div class="card notice">{{ tr('Le document JSON est invalide : corrigez-le dans l’onglet « Document ».') }}</div>
    } @else {
      <div class="card" style="padding:18px 18px 16px 18px;display:flex;flex-direction:column;gap:12px;flex:none">
        <div>
          <div style="font-size:15px;font-weight:650;margin-bottom:6px">{{ tr('Enregistrement de test') }}</div>
          <div class="hint" style="font-size:13px">{{ tr('Le message est calculé avec les vraies données de l’enregistrement choisi. Rien n’est envoyé ni enregistré. Les appels API ne sont pas exécutés.') }}</div>
        </div>

        <div style="display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap">
          @if (repo.canPick) {
            <button class="btn" style="height:40px" [disabled]="busy()" (click)="pick()">{{ tr('Choisir dans une vue…') }}</button>
          }
          <div style="flex:1;min-width:260px;display:flex;flex-direction:column;gap:4px">
            <label class="hint" for="guid" style="color:#38415a">{{ repo.canPick ? tr('ou identifiant (GUID)') : tr('Identifiant (GUID)') }}</label>
            <input id="guid" class="inp" style="font-size:13px" placeholder="00000000-0000-0000-0000-000000000000" spellcheck="false"
              [value]="guid()" (input)="setGuid($any($event.target).value)" />
          </div>
        </div>
        @if (pickedName() && guidValid()) { <div style="font-size:13px"><strong>{{ pickedName() }}</strong></div> }
        @if (error()) { <div class="errbox" role="alert">{{ error() }}</div> }
      </div>

      @if (params().length) {
        <div class="card" style="padding:16px 18px;display:flex;flex-direction:column;gap:10px;flex:none">
          <div>
            <div style="font-size:15px;font-weight:650;margin-bottom:4px">{{ tr('Paramètres du template') }}</div>
            <div class="hint" style="font-size:13px">{{ tr('Valeurs que l’utilisateur saisira en choisissant ce template. Les champs marqués * sont obligatoires.') }}</div>
          </div>
          <ks-param-fields [params]="params()" [values]="store.paramValues()" [names]="store.paramNames()" (changed)="onParam($event)" (failed)="error.set($event)" />
        </div>
      }

      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex:none">
        @if (ready()) {
          <button class="btn primary" style="height:40px;padding:0 22px" [disabled]="busy()" (click)="runTest()">{{ busy() ? tr('Calcul…') : tr('Tester') }}</button>
        } @else {
          <span class="hint" style="font-size:13px">{{ tr('Pour lancer le test :') }} {{ blockers().join(' · ') }}</span>
        }
      </div>

      @if (rendered(); as r) {
        <div class="card hdr result" style="flex:none">
          <div class="hrow"><span class="k">{{ tr('Enregistrement') }}</span><span>{{ recordName() }}</span><span class="hint">{{ store.testId() }}</span></div>
          <div class="hrow"><span class="k">{{ tr('De') }}</span><span>{{ r.from || '—' }}</span></div>
          <div class="hrow"><span class="k">{{ tr('À') }}</span><span>{{ r.to.length ? r.to.join(', ') : '—' }}</span></div>
          @if (r.cc.length) { <div class="hrow"><span class="k">{{ tr('Cc') }}</span><span>{{ r.cc.join(', ') }}</span></div> }
          @if (r.bcc.length) { <div class="hrow"><span class="k">{{ tr('Cci') }}</span><span>{{ r.bcc.join(', ') }}</span></div> }
          <div class="hrow" style="font-size:14px"><span class="k">{{ tr('Objet') }}</span><strong>{{ r.subject }}</strong></div>
        </div>
        @if (r.notes.length) {
          <ul class="problems" style="margin:0" [attr.aria-label]="tr('Remarques sur le calcul')">@for (n of r.notes; track n) { <li>{{ n }}</li> }</ul>
        }
        <iframe #frame sandbox="" [title]="tr('Aperçu du message')" class="preview-frame"></iframe>
      }
    }
  `,
})
export class TestPane {
  protected readonly tr = tr;
  readonly store = inject(Store);
  readonly repo = inject(Repository);

  readonly guid = signal(this.store.testId());
  readonly pickedName = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly rendered = signal<Rendered | null>(null);
  readonly recordName = signal('');
  private lastData: TestData | null = null;
  readonly params = this.store.allParams;
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  constructor() {
    effect(() => {
      const r = this.rendered();
      const f = this.frame()?.nativeElement;
      if (r && f) f.srcdoc = previewDocument(r.html);
    });
    if (this.store.testId() && this.ready()) queueMicrotask(() => void this.run(this.store.testId()));
  }

  readonly blockers = computed<string[]>(() => {
    const out: string[] = [];
    if (!GUID.test(this.guid().trim().replace(/[{}]/g, ''))) out.push(tr('choisissez l’enregistrement'));
    return [...out, ...paramBlockers(this.params(), this.store.paramValues())];
  });
  readonly ready = computed(() => this.blockers().length === 0);

  onParam(c: ParamChange): void {
    this.store.paramValues.update((m) => ({ ...m, [c.key]: c.value }));
    if (c.lookup) {
      this.store.paramNames.update((m) => ({ ...m, [c.key]: c.name ?? '' }));
      if (this.rendered() && this.ready()) void this.run(this.guid());
    } else {
      this.render();
    }
  }

  private render(): void {
    const def = this.store.def();
    if (!def || !this.lastData) return;
    this.rendered.set(composeMessage(def, this.lastData, this.params(), this.store.paramValues()));
  }

  guidValid(): boolean {
    return GUID.test(this.guid().trim().replace(/[{}]/g, ''));
  }

  setGuid(v: string): void {
    this.guid.set(v);
    this.pickedName.set('');
  }

  async pick(): Promise<void> {
    this.error.set('');
    try {
      const hit = await this.repo.pickRecord(this.entity());
      if (hit) {
        this.guid.set(hit.id);
        this.pickedName.set(hit.name);
      }
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  async runTest(): Promise<void> {
    if (this.ready()) await this.run(this.guid());
  }

  private entity(): string {
    return this.store.record()?.entityName ?? '';
  }

  private async run(raw: string): Promise<void> {
    const def = this.store.def();
    if (!def) return;
    const id = raw.trim().replace(/[{}]/g, '').toLowerCase();
    this.error.set('');
    this.busy.set(true);
    try {
      const values = this.store.paramValues();
      const lookups = Object.fromEntries(this.params().filter((p) => p.type === 'lookup').map((p) => [p.key, values[p.key] ?? '']));
      const data = await this.repo.loadTestData(def, this.entity(), id, lookups);
      this.store.testId.set(id);
      this.recordName.set(data.recordName);
      this.lastData = data;
      this.render();
    } catch (e) {
      this.rendered.set(null);
      this.error.set('Test impossible : ' + (e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}

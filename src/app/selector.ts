import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { composeMessage, paramBlockers } from './compose';
import { GraphOutlook } from './graph';
import { AppSettings, DEFAULT_SETTINGS, Def, Launch, ParamDef, TemplateInfo, TemplateMode, TestData, paramSnapshot } from './model';
import { ParamChange, ParamFields } from './param-fields';
import { Repository, readLaunch } from './repository';
import { Rendered, previewDocument } from './test-engine';
import { LANGS, lang, setLang, tr } from './i18n';

const LOCAL_LAUNCH: Launch = { mode: 'selector', entity: 'opportunity', id: '00000000-0000-0000-0000-0000000000a1', categories: [], params: {} };

type View = 'list' | 'check' | 'done';

const MODE_LABEL: Record<TemplateMode, string> = {
  create: 'Crée l’e-mail',
  check: 'Aperçu, puis création',
  send: 'Aperçu, création et envoi',
};

@Component({
  selector: 'app-root',
  imports: [ParamFields],
  styles: [`
    :host { display: block; height: 100%; }
    .sel-wrap { display: flex; flex-direction: column; height: 100%; background: #f4f6fb; color: #1b2030; font-family: "Segoe UI", sans-serif; }
    .sel-top { display: flex; align-items: center; gap: 14px; padding: 12px 20px; background: #fff; border-bottom: 1px solid #dfe3eb; flex: none; flex-wrap: wrap; }
    .sel-title { font-size: 17px; font-weight: 700; margin: 0; }
    .sel-ctx { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .chip { display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 12px; background: #eef1f7; color: #38415a; font-size: 12px; font-weight: 600; }
    .chip.blue { background: #e8eeff; color: #1b3aa6; }
    .steps { display: flex; align-items: center; gap: 8px; margin-left: auto; font-size: 13px; color: #8a93a6; }
    .step { display: inline-flex; align-items: center; gap: 6px; }
    .step i { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: #dfe3eb; color: #566074; font-style: normal; font-weight: 700; font-size: 12px; }
    .step.on { color: #1b2030; font-weight: 650; }
    .step.on i { background: #2748c9; color: #fff; }
    .step.past i { background: #2e7d4f; color: #fff; }
    .sep { color: #c3cadb; }
    .sel-body { flex: 1; min-height: 0; overflow: auto; padding: 20px; }
    .toolbar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 16px; }
    .search { flex: 1; min-width: 220px; max-width: 420px; height: 38px; padding: 0 12px; border: 1px solid #c9cfdb; border-radius: 8px; font: inherit; background: #fff; }
    .search:focus { outline: 2px solid #2748c9; outline-offset: 1px; }
    .cats { display: flex; gap: 6px; flex-wrap: wrap; }
    .cat-btn { height: 30px; padding: 0 12px; border: 1px solid #c9cfdb; border-radius: 15px; background: #fff; font: inherit; font-size: 13px; cursor: pointer; color: #38415a; }
    .cat-btn.on { background: #2748c9; border-color: #2748c9; color: #fff; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
    .tcard { display: flex; flex-direction: column; gap: 10px; text-align: left; padding: 16px; border: 1px solid #dfe3eb; border-radius: 12px; background: #fff; font: inherit; color: inherit; cursor: pointer; min-height: 168px; transition: border-color .12s, box-shadow .12s; }
    .tcard:hover:not(:disabled) { border-color: #2748c9; box-shadow: 0 4px 14px rgba(39, 72, 201, .12); }
    .tcard:disabled { opacity: .55; cursor: default; }
    .tcard h3 { margin: 0; font-size: 15px; line-height: 1.3; }
    .tcard p { margin: 0; font-size: 13px; line-height: 1.45; color: #566074; flex: 1; }
    .tcard .foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .tcard .pills { display: flex; gap: 4px; flex-wrap: wrap; }
    .mode { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 650; padding: 3px 9px; border-radius: 6px; }
    .mode.create { background: #e6f4ea; color: #1e6b3a; }
    .mode.check { background: #e8eeff; color: #1b3aa6; }
    .mode.send { background: #fff0dc; color: #8a4b00; }
    .empty { padding: 40px 12px; text-align: center; color: #566074; font-size: 14px; }
    
    .sel-body.check { display: flex; flex-direction: column; overflow: hidden; }
    .cols { display: grid; grid-template-columns: minmax(280px, 380px) minmax(0, 1fr); gap: 18px; align-items: stretch; flex: 1; min-height: 0; }
    .cols > .side { display: flex; flex-direction: column; gap: 16px; min-height: 0; overflow: auto; }
    .cols > .main { min-height: 0; overflow: auto; }
    @media (max-width: 900px) { .sel-body.check { overflow: auto; display: block; } .cols { grid-template-columns: minmax(0, 1fr); } .cols > .side, .cols > .main { overflow: visible; } .preview { min-height: 420px; } }
    .panel { background: #fff; border: 1px solid #dfe3eb; border-radius: 12px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
    .panel h2 { margin: 0; font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #566074; }
    .tname { font-size: 18px; font-weight: 700; margin: 0; }
    .muted { color: #566074; font-size: 13px; line-height: 1.45; }
    .mail { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 6px 10px; font-size: 14px; }
    .mail .k { color: #566074; font-weight: 600; }
    .mail .v { word-break: break-word; }
    .mail .none { color: #b3261e; }
    .preview { width: 100%; flex: 1; min-height: 280px; border: 1px solid #dfe3eb; border-radius: 8px; background: #fff; }
    .note { background: #fff7e0; border: 1px solid #f1d98a; color: #6b4f00; border-radius: 8px; padding: 8px 12px; font-size: 13px; }
    .err { background: #fdecea; border: 1px solid #f3b5af; color: #8f1d12; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .bar { position: sticky; bottom: 0; z-index: 2; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 20px; background: #fff; border-top: 1px solid #dfe3eb; flex: none; }
    .bar .grow { flex: 1; min-width: 200px; font-size: 13px; color: #566074; }
    .bar .grow b { color: #1b2030; }
    .btn2 { height: 40px; padding: 0 20px; border-radius: 8px; border: 1px solid #c9cfdb; background: #fff; font: inherit; font-weight: 650; cursor: pointer; color: #1b2030; }
    .btn2:hover:not(:disabled) { background: #f4f6fb; }
    .btn2.primary { background: #2748c9; border-color: #2748c9; color: #fff; }
    .btn2.primary:hover:not(:disabled) { background: #1f3aa6; }
    .btn2.send { background: #b45309; border-color: #b45309; color: #fff; }
    .btn2.send:hover:not(:disabled) { background: #92400e; }
    .btn2:disabled { opacity: .5; cursor: default; }
    .confirm { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; background: #fff0dc; border: 1px solid #f0c98a; border-radius: 10px; padding: 10px 14px; font-size: 14px; color: #6b3a00; }
    .done { max-width: 560px; margin: 40px auto; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 14px; }
    .done .tick { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; background: #e6f4ea; color: #1e6b3a; font-size: 34px; }
    .done .tick.warn { background: #fff0dc; color: #8a4b00; }
    .done h2 { margin: 0; font-size: 22px; }
    .link-btn { background: none; border: 0; padding: 0; font: inherit; color: #2748c9; cursor: pointer; text-decoration: underline; }
  `],
  template: `
    <div class="sel-wrap">
      @if (fatal(); as err) {
        <div class="sel-body"><div class="err" role="alert">{{ err }}</div></div>
      } @else {
        <header class="sel-top">
          <h1 class="sel-title">{{ tr('Choisir un template') }}</h1>
          <div class="sel-ctx">
            @if (launch(); as l) { <span class="chip">{{ l.entity }}</span> }
            @if (recordName()) { <span class="chip blue">{{ recordName() }}</span> }
            @for (c of launch()?.categories ?? []; track c) { <span class="chip" [title]="tr('Catégorie')">{{ c }}</span> }
          </div>
          <nav class="steps" [attr.aria-label]="tr('Étapes')">
            <span class="step" [class.on]="view() === 'list'" [class.past]="view() !== 'list'"><i>1</i>{{ tr('Template') }}</span>
            <span class="sep">›</span>
            <span class="step" [class.on]="view() === 'check'" [class.past]="view() === 'done'"><i>2</i>{{ tr('Vérifier') }}</span>
            <span class="sep">›</span>
            <span class="step" [class.on]="view() === 'done'"><i>3</i>{{ tr('Terminé') }}</span>
          </nav>
          <select class="sel" style="height:30px;width:auto" [attr.aria-label]="tr('Langue')" [title]="tr('Langue de l’éditeur')" (change)="setLang($any($event.target).value)">
            @for (l of langs; track l.code) { <option [value]="l.code" [selected]="lang() === l.code">{{ l.label }}</option> }
          </select>
          @if (repo.isLocal) { <span class="chip" [title]="tr('Aucun Xrm détecté : l’enregistrement va dans le navigateur')">{{ tr('Mode local') }}</span> }
        </header>

        @switch (view()) {
          @case ('list') {
            <main class="sel-body">
              <div class="toolbar">
                <input class="search" type="search" [value]="q()" [placeholder]="tr('Rechercher un template…')" [attr.aria-label]="tr('Rechercher un template…')" (input)="q.set($any($event.target).value)" />
                @if (cats().length > 1) {
                  <div class="cats" role="group" [attr.aria-label]="tr('Catégorie')">
                    <button class="cat-btn" [class.on]="!cat()" (click)="cat.set('')">{{ tr('Toutes') }}</button>
                    @for (c of cats(); track c) { <button class="cat-btn" [class.on]="cat() === c" (click)="cat.set(c)">{{ c }}</button> }
                  </div>
                }
              </div>
              @if (error()) { <div class="err" role="alert" style="margin-bottom:12px">{{ error() }}</div> }
              @if (loading()) { <div class="empty">{{ tr('Chargement…') }}</div> }
              @else if (!templates().length) { <div class="empty">{{ tr('Aucun template pour la table « {0} ».', launch()?.entity ?? '') }}</div> }
              @else if (!shown().length) { <div class="empty">{{ tr('Aucun template ne correspond.') }}</div> }
              @else {
                <div class="grid">
                  @for (t of shown(); track t.id) {
                    <button class="tcard" [disabled]="!!busyId()" (click)="choose(t)">
                      <h3>{{ t.name }}</h3>
                      <p>{{ t.description || tr('Aucune description.') }}</p>
                      <div class="foot">
                        <span class="pills">@for (c of t.categories; track c) { <span class="chip">{{ c }}</span> }</span>
                        <span class="mode" [class]="'mode ' + t.mode">{{ busyId() === t.id ? tr('Création…') : tr(modeLabel(t.mode)) }}</span>
                      </div>
                    </button>
                  }
                </div>
              }
            </main>
          }

          @case ('check') {
            <main class="sel-body check">
              @if (chosen(); as t) {
                <div class="cols">
                  <div class="side">
                    <section class="panel">
                      <h2>{{ tr('Template') }}</h2>
                      <p class="tname">{{ t.name }}</p>
                      @if (t.description) { <p class="muted" style="margin:0">{{ t.description }}</p> }
                      <span class="mode" [class]="'mode ' + t.mode" style="align-self:flex-start">{{ tr(modeLabel(t.mode)) }}</span>
                      @if (!forced()) { <button class="link-btn" style="align-self:flex-start" (click)="back()">{{ tr('Changer de template') }}</button> }
                    </section>
                    @if (params().length) {
                      <section class="panel">
                        <h2>{{ tr('Paramètres') }}</h2>
                        <ks-param-fields [params]="params()" [values]="values()" [names]="names()" (changed)="onParam($event)" (failed)="error.set($event)" />
                      </section>
                    }
                  </div>

                  <section class="panel main" style="min-width:0">
                    <h2>{{ tr('Aperçu du message') }}</h2>
                    @if (error()) { <div class="err" role="alert">{{ error() }}</div> }
                    @if (loadingTemplate()) {
                      <div class="muted">{{ tr('Chargement…') }}</div>
                    } @else if (blockers().length) {
                      <div class="note">{{ tr('Pour afficher le message :') }} {{ blockers().join(' · ') }}</div>
                    } @else if (busy()) {
                      <div class="muted">{{ tr('Calcul…') }}</div>
                    } @else if (rendered(); as r) {
                      <div class="mail">
                        <span class="k">{{ tr('À') }}</span><span class="v" [class.none]="!r.to.length">{{ r.to.length ? r.to.join(', ') : tr('Aucun destinataire') }}</span>
                        @if (r.cc.length) { <span class="k">{{ tr('Cc') }}</span><span class="v">{{ r.cc.join(', ') }}</span> }
                        @if (r.bcc.length) { <span class="k">{{ tr('Cci') }}</span><span class="v">{{ r.bcc.join(', ') }}</span> }
                        <span class="k">{{ tr('Objet') }}</span><span class="v"><strong>{{ r.subject }}</strong></span>
                      </div>
                      @if (r.notes.length) { <div class="note">@for (n of r.notes; track n) { <div>{{ n }}</div> }</div> }
                      <iframe #frame sandbox="" [title]="tr('Aperçu du message')" class="preview"></iframe>
                    }
                  </section>
                </div>
              }
            </main>

            <footer class="bar">
              @if (!forced()) { <button class="btn2" [disabled]="working()" (click)="back()">‹ {{ tr('Retour') }}</button> }
              @if (confirming() && rendered(); as r) {
                <div class="confirm" role="alertdialog" [attr.aria-label]="tr('Confirmer l’envoi')">
                  <span>{{ tr('Envoyer maintenant à {0} destinataire(s) :', r.to.length) }} <b>{{ r.to.join(', ') }}</b></span>
                  <button class="btn2 send" [disabled]="working()" (click)="submit(true)">{{ sending() ? tr('Envoi…') : tr('Oui, envoyer') }}</button>
                  <button class="btn2" [disabled]="working()" (click)="confirming.set(false)">{{ tr('Annuler') }}</button>
                </div>
              } @else {
                <div class="grow">
                  @if (blockers().length) { {{ tr('Pour continuer :') }} <b>{{ blockers().join(' · ') }}</b> }
                  @else if (delivery() === 'graph') { {{ tr('Un brouillon est créé dans Outlook. Rien n’est envoyé.') }} }
                  @else if (mode() === 'send' && !sendAllowed()) { {{ tr('L’envoi est désactivé dans les Paramètres : seul le brouillon est créé.') }} }
                  @else if (mode() === 'send') { {{ tr('L’e-mail sera créé puis envoyé immédiatement.') }} }
                  @else { {{ tr('Un brouillon est créé puis ouvert. Rien n’est envoyé.') }} }
                  @if (repo.isLocal) { · {{ tr('Mode local : aucun e-mail n’est créé.') }} }
                </div>
                @if (delivery() !== 'crm') {
                  @if (outlookReady()) {
                    <button class="btn2" [class.primary]="delivery() === 'graph'" [disabled]="!canSubmit() || working()" (click)="submitOutlook()">{{ outlooking() ? tr('Création dans Outlook…') : tr('Ouvrir dans Outlook') }}</button>
                  } @else {
                    <button class="link-btn" (click)="repo.openSettings()">{{ tr('Configurer Outlook') }}</button>
                  }
                }
                @if (delivery() !== 'graph') {
                  @if (mode() === 'send' && sendAllowed()) {
                    <button class="btn2" [disabled]="!canSubmit() || working()" (click)="submit(false)">{{ creating() ? tr('Création…') : tr('Créer le brouillon seulement') }}</button>
                    <button class="btn2 send" [disabled]="!canSend() || working()" [title]="rendered() && !rendered()?.to?.length ? tr('Aucun destinataire : l’envoi est impossible.') : ''" (click)="confirming.set(true)">{{ tr('Créer et envoyer') }}</button>
                  } @else {
                    <button class="btn2 primary" [disabled]="!canSubmit() || working()" (click)="submit(false)">{{ creating() ? tr('Création…') : tr('Créer l’e-mail') }}</button>
                  }
                }
              }
            </footer>
          }

          @case ('done') {
            <main class="sel-body">
              <div class="done">
                @if (result(); as res) {
                  <div class="tick" [class.warn]="!res.sent">{{ res.sent ? '✓' : '!' }}</div>
                  <h2>{{ res.sent ? tr('E-mail envoyé.') : res.outlook ? tr('Brouillon Outlook créé.') : tr('Brouillon créé.') }}</h2>
                  <p class="muted" style="margin:0">{{ rendered()?.subject }}</p>
                  @if (error()) { <div class="err" role="alert">{{ error() }}</div> }
                  <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
                    <button class="btn2 primary" (click)="openResult()">{{ res.outlook ? tr('Ouvrir dans Outlook') : tr('Ouvrir l’e-mail') }}</button>
                    <button class="btn2" (click)="close()">{{ tr('Fermer') }}</button>
                  </div>
                }
              </div>
            </main>
          }
        }
      }
    </div>
  `,
})
export class SelectorApp {
  protected readonly tr = tr;
  protected readonly lang = lang;
  protected readonly langs = LANGS;
  protected readonly setLang = setLang;
  readonly repo = inject(Repository);

  readonly fatal = signal('');
  readonly launch = signal<Launch | null>(null);
  readonly view = signal<View>('list');
  readonly loading = signal(true);
  readonly templates = signal<TemplateInfo[]>([]);
  readonly q = signal('');
  readonly cat = signal('');
  readonly chosen = signal<TemplateInfo | null>(null);
  readonly forced = computed(() => !!this.launch()?.templateId);
  readonly mode = computed<TemplateMode>(() => this.chosen()?.mode ?? 'check');

  private readonly def = signal<Def | null>(null);
  readonly params = signal<ParamDef[]>([]);
  readonly values = signal<Record<string, string>>({});
  readonly names = signal<Record<string, string>>({});
  readonly rendered = signal<Rendered | null>(null);
  readonly recordName = signal('');
  readonly loadingTemplate = signal(false);
  readonly busy = signal(false);
  readonly busyId = signal('');
  readonly creating = signal(false);
  readonly sending = signal(false);
  readonly confirming = signal(false);
  readonly result = signal<{ id: string; sent: boolean; outlook?: string } | null>(null);
  readonly outlooking = signal(false);
  readonly settings = signal<AppSettings>({ ...DEFAULT_SETTINGS });
  readonly sendAllowed = computed(() => this.settings().allowSend);
  readonly delivery = computed(() => this.settings().delivery);
  private readonly graph = computed(() => new GraphOutlook(this.settings(), this.repo.userName()));
  readonly outlookReady = computed(() => this.graph().configured);
  readonly error = signal('');
  private data: TestData | null = null;
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  readonly working = computed(() => this.creating() || this.sending() || this.outlooking());
  readonly cats = computed(() => [...new Set(this.templates().flatMap((t) => t.categories))].sort((a, b) => a.localeCompare(b)));
  readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    const c = this.cat();
    return this.templates().filter((t) => (!q || `${t.name} ${t.description}`.toLowerCase().includes(q)) && (!c || t.categories.includes(c)));
  });
  readonly blockers = computed(() => paramBlockers(this.params(), this.values()));
  readonly canSubmit = computed(() => !!this.rendered() && !this.blockers().length && !this.busy() && !this.loadingTemplate());
  readonly canSend = computed(() => this.canSubmit() && !!this.rendered()?.to.length);

  constructor() {
    effect(() => { document.documentElement.lang = lang(); });
    effect(() => {
      const r = this.rendered();
      const f = this.frame()?.nativeElement;
      if (r && f) f.srcdoc = previewDocument(r.html);
    });
    void this.init();
  }

  modeLabel(m: TemplateMode): string { return MODE_LABEL[m]; }

  private async init(): Promise<void> {
    const launch = readLaunch(window.location.search) ?? (this.repo.isLocal ? LOCAL_LAUNCH : null);
    if (!launch) {
      this.fatal.set(tr('Sélecteur ouvert sans table ou sans enregistrement valide.'));
      return;
    }
    this.launch.set(launch);
    void this.repo.recordLabel(launch.entity, launch.id).then((n) => this.recordName.set(n));
    try {
      this.settings.set(await this.repo.settings().catch(() => ({ ...DEFAULT_SETTINGS })));
      const all = await this.repo.templates(launch.entity);
      const wanted = launch.categories.map((c) => c.toLowerCase());
      this.templates.set(wanted.length ? all.filter((t) => t.categories.some((c) => wanted.includes(c.toLowerCase()))) : all);
      this.loading.set(false);
      if (launch.templateId) {
        const t = all.find((x) => x.id === launch.templateId) ?? { id: launch.templateId, name: '', categories: [], description: '', mode: 'check' as TemplateMode };
        await this.choose(t);
      } else if (this.templates().length === 1) {
        await this.choose(this.templates()[0], false);
      }
    } catch (e) {
      this.loading.set(false);
      this.fatal.set(tr('Chargement impossible : {0}', (e as Error).message));
    }
  }

  async choose(t: TemplateInfo, auto = true): Promise<void> {
    const launch = this.launch();
    if (!launch) return;
    this.chosen.set(t);
    this.rendered.set(null);
    this.result.set(null);
    this.confirming.set(false);
    this.error.set('');
    const direct = auto && t.mode === 'create' && this.delivery() !== 'both';
    if (direct) this.busyId.set(t.id);
    else {
      this.view.set('check');
      this.loadingTemplate.set(true);
    }
    try {
      const r = await this.repo.load(t.id);
      if (!t.name) this.chosen.set({ ...t, name: r.record.name });
      const def: Def = r.json ? JSON.parse(r.json) : null;
      if (!def?.model?.root) throw new Error(tr('Le document du template est vide ou invalide.'));
      const live = await this.repo.parameters(t.id).catch(() => [] as ParamDef[]);
      const saved = (def.model.params ?? []) as ParamDef[];
      const params = live.map((p) => paramSnapshot(p, saved.find((s) => s.key === p.key)));
      def.model.params = params;
      this.def.set(def);
      this.params.set(params);
      const values: Record<string, string> = {};
      for (const p of params) if (launch.params[p.key] !== undefined) values[p.key] = launch.params[p.key];
      this.values.set(values);
      this.names.set({});
      await this.loadData();
      this.loadingTemplate.set(false);
      if (direct && !this.blockers().length && this.rendered() && params.every((p) => launch.params[p.key] !== undefined)) {
        if (this.delivery() === 'graph' && this.outlookReady()) await this.submitOutlook();
        else if (this.delivery() !== 'graph') await this.submit(false);
        else this.view.set('check');
      } else {
        this.view.set('check');
      }
    } catch (e) {
      this.loadingTemplate.set(false);
      this.error.set((e as Error).message);
      this.view.set(direct ? 'list' : 'check');
    } finally {
      this.busyId.set('');
    }
  }

  back(): void {
    this.view.set('list');
    this.chosen.set(null);
    this.rendered.set(null);
    this.error.set('');
    this.confirming.set(false);
  }

  private async loadData(): Promise<void> {
    const launch = this.launch();
    const def = this.def();
    if (!launch || !def) return;
    const values = this.values();
    const lookups = Object.fromEntries(this.params().filter((p) => p.type === 'lookup').map((p) => [p.key, values[p.key] ?? '']));
    this.data = await this.repo.loadTestData(def, launch.entity, launch.id, lookups);
    if (!this.recordName()) this.recordName.set(this.data.recordName);
    const names = { ...this.names() };
    for (const p of this.params()) if (p.type === 'lookup' && values[p.key] && !names[p.key]) names[p.key] = this.data.cells.get(`param.${p.key}`.toLowerCase())?.text ?? '';
    this.names.set(names);
    this.compose();
  }

  private compose(): void {
    const def = this.def();
    if (!def || !this.data || this.blockers().length) {
      this.rendered.set(null);
      return;
    }
    this.rendered.set(composeMessage(def, this.data, this.params(), this.values()));
  }

  async onParam(c: ParamChange): Promise<void> {
    this.error.set('');
    this.confirming.set(false);
    this.values.update((m) => ({ ...m, [c.key]: c.value }));
    if (c.lookup) {
      this.names.update((m) => ({ ...m, [c.key]: c.name ?? '' }));
      this.busy.set(true);
      try {
        await this.loadData();
      } catch (e) {
        this.error.set((e as Error).message);
      } finally {
        this.busy.set(false);
      }
    } else {
      this.compose();
    }
  }

  async submit(send: boolean): Promise<void> {
    const r = this.rendered();
    const launch = this.launch();
    if (!r || !launch || this.working()) return;
    if (send && !r.to.length) return;
    this.creating.set(true);
    this.error.set('');
    let id = '';
    try {
      id = await this.repo.createDraftEmail({ subject: r.subject, html: r.html, to: r.to, cc: r.cc, bcc: r.bcc, regarding: { entity: launch.entity, id: launch.id } });
    } catch (e) {
      this.error.set(tr('Création impossible : {0}', (e as Error).message));
      this.creating.set(false);
      this.busyId.set('');
      this.view.set('check');
      return;
    }
    this.creating.set(false);
    if (!send) {
      this.result.set({ id, sent: false });
      await this.repo.openEmail(id);
      return;
    }
    this.sending.set(true);
    try {
      await this.repo.sendEmail(id);
      this.result.set({ id, sent: true });
    } catch (e) {
      this.result.set({ id, sent: false });
      this.error.set(tr('Le brouillon est créé mais n’a pas pu être envoyé : {0}', (e as Error).message));
    } finally {
      this.sending.set(false);
      this.confirming.set(false);
      this.view.set('done');
    }
  }

  async submitOutlook(): Promise<void> {
    const r = this.rendered();
    if (!r || this.working()) return;
    this.outlooking.set(true);
    this.error.set('');
    try {
      const d = await this.graph().createDraft({ subject: r.subject, html: r.html, to: r.to, cc: r.cc, bcc: r.bcc, regarding: { entity: this.launch()?.entity ?? '', id: this.launch()?.id ?? '' } });
      this.result.set({ id: d.id, sent: false, outlook: d.webLink });
      if (d.webLink) window.open(d.webLink, '_blank', 'noopener');
      this.view.set('done');
    } catch (e) {
      this.error.set(tr('Création impossible : {0}', (e as Error).message));
    } finally {
      this.outlooking.set(false);
    }
  }

  async openResult(): Promise<void> {
    const res = this.result();
    if (res?.outlook) window.open(res.outlook, '_blank', 'noopener');
    else if (res?.id) await this.repo.openEmail(res.id);
  }

  close(): void {
    this.repo.closeDialog();
  }
}

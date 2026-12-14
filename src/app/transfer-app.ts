import { Component, computed, inject, signal } from '@angular/core';
import { Repository, readTransfer } from './repository';
import { LANGS, lang, setLang, tr } from './i18n';
import { Action, Issue, LogLine, TemplatePlan, TemplateRow, analyze, buildFile, fileName, parseFile, runImport } from './transfer';

@Component({
  selector: 'app-root',
  styles: [`
    :host { display: block; height: 100%; }
    .wrap { height: 100%; overflow: auto; background: #f4f6fb; color: #1b2030; font-family: "Segoe UI", sans-serif; }
    .top { display: flex; align-items: center; gap: 14px; padding: 14px 24px; background: #fff; border-bottom: 1px solid #dfe3eb; position: sticky; top: 0; z-index: 3; }
    h1 { font-size: 18px; margin: 0; flex: 1; }
    .env { font-size: 12px; font-weight: 600; background: #eef3ff; color: #1b3aa6; border-radius: 12px; padding: 4px 11px; }
    .tabs { display: flex; gap: 6px; max-width: 980px; margin: 18px auto 0; padding: 0 24px; }
    .tab { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 20px; border: 1px solid #dfe3eb; border-bottom: 0; border-radius: 10px 10px 0 0; background: #e9edf5; font: inherit; font-weight: 650; color: #566074; cursor: pointer; }
    .tab.on { background: #fff; color: #1b2030; }
    .page { max-width: 980px; margin: 0 auto; padding: 0 24px 24px; display: flex; flex-direction: column; gap: 16px; }
    .card { background: #fff; border: 1px solid #dfe3eb; border-radius: 0 12px 12px 12px; padding: 20px 22px; display: flex; flex-direction: column; gap: 14px; }
    .card > * { flex-shrink: 0; }
    .muted { color: #566074; font-size: 13px; line-height: 1.5; margin: 0; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .btn { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 16px; border-radius: 8px; border: 1px solid #c9cfdb; background: #fff; font: inherit; font-weight: 650; cursor: pointer; color: #1b2030; }
    .btn:hover:not(:disabled) { background: #f4f6fb; }
    .btn.primary { background: #2748c9; border-color: #2748c9; color: #fff; }
    .btn.primary:hover:not(:disabled) { background: #1f3aa6; }
    .btn.small { height: 28px; padding: 0 11px; font-size: 13px; }
    .btn:disabled { opacity: .5; cursor: default; }
    .tlist { display: flex; flex-direction: column; border: 1px solid #dfe3eb; border-radius: 10px; overflow: hidden; max-height: 280px; overflow-y: auto; }
    .item { display: grid; grid-template-columns: 26px minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 8px 14px; border-top: 1px solid #eef0f5; font-size: 13px; cursor: pointer; }
    .item:first-child { border-top: 0; }
    .item:hover { background: #f8f9fd; }
    .item input { width: 16px; height: 16px; }
    .chip { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: 10px; background: #eef1f7; color: #38415a; font-size: 11px; font-weight: 600; margin-right: 4px; }
    .off { color: #8a93a8; }
    textarea { width: 100%; min-height: 200px; border: 1px solid #c9cfdb; border-radius: 8px; padding: 10px 12px; font: 12px/1.45 Consolas, monospace; color: #1b2030; background: #fbfcff; resize: vertical; box-sizing: border-box; }
    .err { background: #fdecea; border: 1px solid #f3b5af; color: #8f1d12; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .info { background: #eef3ff; border: 1px solid #c9d7ff; color: #1b3aa6; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .ok-msg { color: #1e6b3a; font-size: 13px; font-weight: 600; }
    .sum { display: flex; gap: 8px; flex-wrap: wrap; }
    .tpill { font-size: 12px; font-weight: 700; border-radius: 12px; padding: 3px 11px; background: #eef1f7; color: #38415a; }
    .tpill.create { background: #e6f4ea; color: #1e6b3a; }
    .tpill.update { background: #fff4dc; color: #6b4200; }
    .tpill.error { background: #fdecea; color: #b3261e; }
    .plan { border: 1px solid #dfe3eb; border-radius: 10px; overflow: hidden; }
    .trow { display: grid; grid-template-columns: 92px minmax(0, 1.4fr) minmax(0, 1.6fr); gap: 12px; padding: 9px 14px; border-top: 1px solid #eef0f5; font-size: 13px; align-items: start; }
    .trow:first-child { border-top: 0; }
    .trow.child { padding-left: 38px; background: #fbfcff; }
    .trow b { font-weight: 650; }
    .issue { font-size: 12px; margin-top: 3px; }
    .issue.error { color: #b3261e; }
    .issue.warn { color: #8a5a00; }
    .conf { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; padding: 12px 14px; border: 1px solid #f0d28a; background: #fff9e8; border-radius: 10px; }
    .conf input { width: 18px; height: 18px; margin-top: 2px; }
    .log { max-height: 220px; overflow: auto; border: 1px solid #dfe3eb; border-radius: 8px; background: #fbfcff; padding: 8px 12px; font: 12px/1.6 Consolas, monospace; }
    .log .error { color: #b3261e; }
    .log .ok { color: #1e6b3a; }
    input[type=file] { display: none; }
  `],
  template: `
    <div class="wrap">
      <header class="top">
        <h1>{{ tr('Transfert des templates') }}</h1>
        @if (env) { <span class="env" [title]="tr('Environnement')">{{ env }}</span> }
        <select class="sel" style="height:30px;width:auto" [attr.aria-label]="tr('Langue')" (change)="setLang($any($event.target).value)">
          @for (l of langs; track l.code) { <option [value]="l.code" [selected]="lang() === l.code">{{ l.label }}</option> }
        </select>
      </header>

      <div class="tabs" role="tablist">
        <button class="tab" role="tab" [class.on]="tab() === 'export'" [attr.aria-selected]="tab() === 'export'" (click)="tab.set('export')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12M7 11l5 5 5-5M5 20h14"/></svg>{{ tr('Exporter') }}</button>
        <button class="tab" role="tab" [class.on]="tab() === 'import'" [attr.aria-selected]="tab() === 'import'" (click)="tab.set('import')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>{{ tr('Importer') }}</button>
      </div>

      <div class="page">
        @if (tab() === 'export') {
          <section class="card">
            <p class="muted">{{ tr('Cochez les templates à copier : le fichier contient chacun avec ses paramètres. Il s’importe ensuite dans un autre environnement (onglet Importer).') }}</p>
            @if (loading()) {
              <p class="muted">{{ tr('Chargement…') }}</p>
            } @else {
              <div class="row">
                <button class="btn small" (click)="selectAll()">{{ tr('Tout sélectionner') }}</button>
                <button class="btn small" (click)="selectNone()">{{ tr('Aucun') }}</button>
                <span class="muted">{{ tr('{0} sélectionné(s) sur {1}', selected().size, rows().length) }}</span>
              </div>
              <div class="tlist" role="group" [attr.aria-label]="tr('Templates')">
                @for (r of rows(); track r.id) {
                  <label class="item" [class.off]="r.state === 1">
                    <input type="checkbox" [checked]="selected().has(r.id)" (change)="toggle(r.id)" />
                    <span><b>{{ r.name }}</b>@if (r.state === 1) { <span class="chip">{{ tr('Inactif') }}</span> }</span>
                    <span>{{ r.entityName }}</span>
                    <span>@for (c of r.categories; track c) { <span class="chip">{{ c }}</span> }</span>
                    <span class="muted">{{ r.params === 0 ? tr('Aucun paramètre') : r.params === 1 ? tr('1 paramètre') : tr('{0} paramètres', r.params) }}</span>
                  </label>
                } @empty {
                  <p class="muted" style="padding:12px 14px">{{ tr('Aucun template dans cet environnement.') }}</p>
                }
              </div>
              @if (exportError()) { <div class="err" role="alert">{{ exportError() }}</div> }
              @if (exportText()) {
                <textarea readonly [value]="exportText()" [attr.aria-label]="tr('Contenu du fichier d’export')" (focus)="$any($event.target).select()"></textarea>
                <div class="row">
                  <button class="btn" (click)="copy()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>{{ copied() ? tr('Copié') : tr('Copier') }}</button>
                  <button class="btn primary" (click)="download()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12M7 11l5 5 5-5M5 20h14"/></svg>{{ tr('Télécharger le fichier') }}</button>
                </div>
              }
            }
          </section>
        } @else {
          <section class="card">
            <p class="muted">{{ tr('Choisissez un fichier exporté depuis un autre environnement. L’analyse compare le fichier à cet environnement sans rien écrire ; l’import n’a lieu qu’après votre confirmation.') }}</p>
            <div class="row">
              <label class="btn" tabindex="0" (keydown.enter)="picker.click()">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>{{ tr('Choisir un fichier…') }}
                <input #picker type="file" accept=".json,application/json" (change)="choose($event)" />
              </label>
              <span class="muted">{{ fileLabel() || tr('Aucun fichier choisi') }}</span>
              <button class="btn primary" [disabled]="!fileText() || analyzing() || importing()" (click)="runAnalysis()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>{{ analyzing() ? tr('Analyse en cours…') : tr('Analyser') }}</button>
            </div>

            @if (parseIssues().length) {
              <div class="err" role="alert">
                <b>{{ tr('Le fichier n’est pas importable :') }}</b>
                @for (i of parseIssues(); track $index) { <div class="issue">{{ i.path ? i.path + ' — ' : '' }}{{ msg(i) }}</div> }
              </div>
            }

            @if (plans(); as ps) {
              <div class="sum">
                <span class="tpill create">{{ tr('À créer : {0}', counts().create) }}</span>
                <span class="tpill update">{{ tr('À modifier : {0}', counts().update) }}</span>
                <span class="tpill">{{ tr('Identiques : {0}', counts().same) }}</span>
                <span class="tpill error">{{ tr('En erreur : {0}', counts().error) }}</span>
              </div>
              <div class="plan" role="table" [attr.aria-label]="tr('Résultat de l’analyse')">
                @for (p of ps; track p.template.id) {
                  <div class="trow">
                    <span><span class="tpill" [class]="'tpill ' + p.action">{{ actionLabel(p.action) }}</span></span>
                    <span><b>{{ p.template.name }}</b><br /><span class="muted">{{ p.template.entityName }}</span></span>
                    <span>
                      @if (p.changes.length) { <span class="muted">{{ changesText(p.changes) }}</span> }
                      @for (i of p.issues; track $index) { <div class="issue" [class]="'issue ' + i.level">{{ msg(i) }}</div> }
                    </span>
                  </div>
                  @for (q of p.params; track q.param.id) {
                    <div class="trow child">
                      <span><span class="tpill" [class]="'tpill ' + q.action">{{ actionLabel(q.action) }}</span></span>
                      <span>{{ tr('Paramètre') }} <b>{{ q.param.key }}</b> <span class="muted">· {{ q.param.name }}</span></span>
                      <span>
                        @if (q.changes.length) { <span class="muted">{{ changesText(q.changes) }}</span> }
                        @for (i of q.issues; track $index) { <div class="issue" [class]="'issue ' + i.level">{{ msg(i) }}</div> }
                      </span>
                    </div>
                  }
                } @empty {
                  <p class="muted" style="padding:12px 14px">{{ tr('Le fichier ne contient aucun template.') }}</p>
                }
              </div>

              @if (counts().create + counts().update > 0 || paramWrites() > 0) {
                <label class="conf">
                  <input type="checkbox" [checked]="confirmed()" [disabled]="importing() || imported()" (change)="confirmed.set($any($event.target).checked)" />
                  <span>{{ tr('Je confirme l’import dans l’environnement {0}.', env || tr('courant')) }}</span>
                </label>
                <div class="row">
                  <button class="btn primary" [disabled]="!canImport()" (click)="doImport()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>{{ importing() ? tr('Import en cours…') : tr('Importer') }}</button>
                </div>
              } @else {
                <div class="info">{{ tr('Rien à importer : tout est identique ou en erreur.') }}</div>
              }
            }

            @if (log().length) {
              <div class="log" role="log" [attr.aria-label]="tr('Journal')">
                @for (l of log(); track $index) { <div [class]="l.level">{{ msg(l) }}</div> }
              </div>
              <div class="row"><button class="btn small" (click)="copyLog()">{{ logCopied() ? tr('Copié') : tr('Copier le journal') }}</button></div>
            }
          </section>
        }
      </div>
    </div>
  `,
})
export class TransferApp {
  protected readonly tr = tr;
  protected readonly lang = lang;
  protected readonly langs = LANGS;
  protected readonly setLang = setLang;
  private readonly repo = inject(Repository);
  private readonly launch = readTransfer(window.location.search);

  protected readonly env = this.repo.environmentName();
  readonly tab = signal<'export' | 'import'>(this.launch.tab);

  readonly loading = signal(true);
  readonly rows = signal<TemplateRow[]>([]);
  readonly selected = signal<Set<string>>(new Set(this.launch.ids));
  readonly exportText = signal('');
  readonly exportError = signal('');
  readonly copied = signal(false);

  readonly fileText = signal('');
  readonly fileLabel = signal('');
  readonly parseIssues = signal<Issue[]>([]);
  readonly plans = signal<TemplatePlan[] | null>(null);
  readonly analyzing = signal(false);
  readonly confirmed = signal(false);
  readonly importing = signal(false);
  readonly imported = signal(false);
  readonly log = signal<LogLine[]>([]);
  readonly logCopied = signal(false);

  readonly counts = computed(() => {
    const c: Record<Action, number> = { create: 0, update: 0, same: 0, error: 0 };
    (this.plans() ?? []).forEach((p) => c[p.action]++);
    return c;
  });
  readonly paramWrites = computed(() => (this.plans() ?? []).reduce((n, p) => n + p.params.filter((q) => q.action === 'create' || q.action === 'update').length, 0));
  readonly canImport = computed(() => !!this.plans() && this.confirmed() && !this.importing() && !this.imported() && (this.counts().create + this.counts().update + this.paramWrites() > 0));

  constructor() {
    void this.repo.transferList().then((r) => {
      this.rows.set(r);
      const known = new Set(r.map((x) => x.id));
      this.selected.set(new Set([...this.selected()].filter((id) => known.has(id))));
      return this.refreshExport();
    }).catch((e) => this.exportError.set((e as Error).message)).finally(() => this.loading.set(false));
  }

  protected msg(m: { text: string; args: (string | number)[] }): string {
    return tr(m.text, ...m.args);
  }

  protected actionLabel(a: Action): string {
    return a === 'create' ? tr('Créer') : a === 'update' ? tr('Modifier') : a === 'same' ? tr('Identique') : tr('Erreur');
  }

  protected changesText(labels: string[]): string {
    return labels.map((l) => tr(l)).join(', ');
  }

  toggle(id: string): void {
    const s = new Set(this.selected());
    if (s.has(id)) s.delete(id); else s.add(id);
    this.selected.set(s);
    void this.refreshExport();
  }

  selectAll(): void {
    this.selected.set(new Set(this.rows().map((r) => r.id)));
    void this.refreshExport();
  }

  selectNone(): void {
    this.selected.set(new Set());
    void this.refreshExport();
  }

  private async refreshExport(): Promise<void> {
    this.exportError.set('');
    this.copied.set(false);
    const ids = this.rows().filter((r) => this.selected().has(r.id)).map((r) => r.id);
    if (!ids.length) { this.exportText.set(''); return; }
    try {
      const templates = await this.repo.exportTemplates(ids);
      this.exportText.set(JSON.stringify(buildFile(templates, this.env), null, 2));
    } catch (e) {
      this.exportText.set('');
      this.exportError.set(tr('Export impossible : {0}', (e as Error).message));
    }
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.exportText());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {  }
  }

  download(): void {
    const url = URL.createObjectURL(new Blob([this.exportText()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(this.env);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async choose(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    this.plans.set(null);
    this.parseIssues.set([]);
    this.log.set([]);
    this.confirmed.set(false);
    this.imported.set(false);
    if (!file) { this.fileText.set(''); this.fileLabel.set(''); return; }
    this.fileLabel.set(file.name);
    this.fileText.set(await file.text());
    input.value = '';
    await this.runAnalysis();
  }

  async runAnalysis(): Promise<void> {
    this.analyzing.set(true);
    this.plans.set(null);
    this.confirmed.set(false);
    this.imported.set(false);
    this.log.set([]);
    try {
      const parsed = parseFile(this.fileText());
      const blocking = parsed.issues.filter((i) => i.level === 'error');
      this.parseIssues.set(blocking);
      if (!parsed.file || blocking.length) return;
      this.plans.set(await analyze(parsed.file, this.repo.transferTarget()));
    } catch (e) {
      this.parseIssues.set([{ level: 'error', path: '', text: 'Analyse impossible : {0}', args: [(e as Error).message] }]);
    } finally {
      this.analyzing.set(false);
    }
  }

  async doImport(): Promise<void> {
    const plans = this.plans();
    if (!plans || !this.canImport()) return;
    this.importing.set(true);
    this.log.set([]);
    try {
      await runImport(plans, this.repo.transferWriter(), (l) => this.log.update((v) => [...v, l]));
      this.imported.set(true);
      this.plans.set([...plans]);
    } finally {
      this.importing.set(false);
    }
  }

  async copyLog(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.log().map((l) => this.msg(l)).join('\n'));
      this.logCopied.set(true);
      setTimeout(() => this.logCopied.set(false), 1800);
    } catch {  }
  }
}

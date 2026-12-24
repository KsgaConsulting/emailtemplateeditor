import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { AppInfo, BUTTON_ICONS, ButtonAction, ButtonInfo, ButtonSpec, CommandInfo, ImageResource } from './model';
import { Repository } from './repository';
import { tr } from './i18n';

const RULE_SAMPLE = `var Rules = Rules || {};

/* formContext : le contexte du formulaire. Renvoie true (autorisé), false ou un texte (refusé, affiché à l'utilisateur). */
Rules.canOpen = function (formContext) {
    var status = formContext.getAttribute("statecode");

    if (status && status.getValue() !== 0) {
        return "L'enregistrement est inactif.";
    }

    return true;
};`;

interface BarItem { id: string; label: string; ours: boolean; draft: boolean; icon: string }

@Component({
  selector: 'ks-button-dialog',
  styles: [`
    :host { display: contents; }
    .overlay { position: fixed; inset: 0; z-index: 50; background: rgba(20, 24, 38, .5); display: grid; place-items: center; padding: 16px; }
    .panel { width: min(940px, 100%); max-height: 100%; display: flex; flex-direction: column; background: #fff; border-radius: 14px; box-shadow: 0 20px 60px rgba(0, 0, 0, .35); outline: none; overflow: hidden; }
    header { display: flex; align-items: center; gap: 12px; padding: 16px 22px; border-bottom: 1px solid #dfe3eb; }
    header h2 { margin: 0; font-size: 17px; flex: 1; }
    .x { width: 34px; height: 34px; border-radius: 8px; border: 1px solid #c9cfdb; background: #fff; font-size: 16px; cursor: pointer; color: #38415a; }
    .x:hover:not(:disabled) { background: #f4f6fb; }
    .body { padding: 18px 22px; overflow: auto; display: flex; flex-direction: column; gap: 14px; flex: 1; min-height: 0; }
    .body > * { flex-shrink: 0; }
    footer { display: flex; align-items: center; justify-content: flex-end; gap: 10px; flex-wrap: wrap; padding: 12px 22px; border-top: 1px solid #dfe3eb; background: #f8f9fc; flex-shrink: 0; }
    header { flex-shrink: 0; }
    @media (max-height: 760px) {
      .overlay { padding: 6px; }
      header { padding: 8px 16px; }
      header h2 { font-size: 15px; }
      .x { width: 30px; height: 30px; }
      .body { padding: 10px 16px; gap: 10px; }
      footer { padding: 8px 16px; }
      .btn { height: 34px; }
    }
    h3 { margin: 6px 0 0; font-size: 14px; display: flex; align-items: center; gap: 8px; }
    h3 i { width: 22px; height: 22px; border-radius: 50%; background: #2748c9; color: #fff; display: inline-grid; place-items: center; font-style: normal; font-size: 12px; }
    .muted { color: #566074; font-size: 13px; line-height: 1.5; margin: 0; }
    .f { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: #38415a; }
    input.t, select.t { height: 38px; padding: 0 12px; border: 1px solid #c9cfdb; border-radius: 8px; font: inherit; font-weight: 400; color: #1b2030; background: #fff; }
    select.t[size] { height: auto; padding: 4px; }
    input.t:focus, select.t:focus { outline: 2px solid #2748c9; outline-offset: 1px; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .btn { height: 38px; padding: 0 18px; border-radius: 8px; border: 1px solid #c9cfdb; background: #fff; font: inherit; font-weight: 650; cursor: pointer; color: #1b2030; }
    .btn:hover:not(:disabled) { background: #f4f6fb; }
    .btn.primary { background: #2748c9; border-color: #2748c9; color: #fff; }
    .btn.primary:hover:not(:disabled) { background: #1f3aa6; }
    .btn.small { height: 30px; padding: 0 12px; font-size: 13px; }
    .btn:disabled { opacity: .5; cursor: default; }
    .err { background: #fdecea; border: 1px solid #f3b5af; color: #8f1d12; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .info { background: #eef3ff; border: 1px solid #c9d7ff; color: #1b3aa6; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .warn { background: #fff7e0; border: 1px solid #f1d98a; color: #6b4f00; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border-radius: 14px; background: #eef1f7; color: #38415a; font: inherit; font-size: 13px; font-weight: 600; border: 0; cursor: pointer; }
    .chip.on { background: #2748c9; color: #fff; }
    .chip small { font-weight: 500; opacity: .75; }
    .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .tabs { display: flex; gap: 4px; border-bottom: 1px solid #dfe3eb; }
    .tab { height: 34px; padding: 0 14px; border: 0; border-bottom: 3px solid transparent; background: none; font: inherit; font-weight: 650; color: #566074; cursor: pointer; }
    .tab.on { color: #2748c9; border-bottom-color: #2748c9; }
    .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; max-height: 250px; overflow: auto; padding: 2px; }
    .icon { padding: 8px 4px 6px; border: 1px solid #dfe3eb; border-radius: 10px; background: #fff; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; font: inherit; font-size: 11px; color: #566074; min-width: 0; }
    .icon img { width: 32px; height: 32px; object-fit: contain; }
    .icon span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .icon.on { border-color: #2748c9; background: #f3f6ff; color: #1b3aa6; }
    .cur { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: #38415a; }
    .cur img { width: 28px; height: 28px; object-fit: contain; border: 1px solid #dfe3eb; border-radius: 6px; padding: 2px; }
    .cbar { display: flex; align-items: stretch; gap: 2px; padding: 8px; background: #fff; border: 1px solid #c9cfdb; border-radius: 10px; overflow-x: auto; min-height: 64px; box-shadow: inset 0 -2px 0 #eef0f5; }
    .cmd { position: relative; flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-width: 72px; max-width: 110px; padding: 6px 8px; border-radius: 8px; border: 1px solid transparent; font-size: 12px; color: #38415a; text-align: center; user-select: none; }
    .cmd .ph { width: 24px; height: 24px; border-radius: 6px; background: #e3e7ef; }
    .cmd img { width: 28px; height: 28px; object-fit: contain; pointer-events: none; }
    .cmd.ours { background: #f3f6ff; border-color: #c9d7ff; color: #1b3aa6; font-weight: 650; }
    .cmd.draft { background: #fff7e0; border: 2px dashed #e0a800; color: #6b4f00; font-weight: 650; cursor: grab; }
    .cmd.draft:focus-visible { outline: 2px solid #2748c9; outline-offset: 2px; }
    .cmd.drag { opacity: .45; }
    .cmd.before::before, .cmd.after::after { content: ''; position: absolute; top: 2px; bottom: 2px; width: 3px; border-radius: 2px; background: #2748c9; }
    .cmd.before::before { left: -3px; }
    .cmd.after::after { right: -3px; }
    .legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: #566074; }
    .legend span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; background: #e3e7ef; }
    .legend .o::before { background: #c9d7ff; }
    .legend .d::before { background: #ffe39a; }
    .opt { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1px solid #dfe3eb; border-radius: 10px; cursor: pointer; font-size: 14px; }
    .opt.on { border-color: #2748c9; background: #f3f6ff; }
    .opt input { margin-top: 3px; width: 17px; height: 17px; }
    .opt b { display: block; margin-bottom: 2px; }
    pre { margin: 0; padding: 12px 14px; background: #1f2433; color: #e8ebf5; border-radius: 8px; font-size: 12px; line-height: 1.5; overflow: auto; white-space: pre; }
    ol.steps { margin: 0; padding-left: 20px; font-size: 13px; line-height: 1.6; color: #38415a; }
    .ro { font-size: 14px; color: #1b2030; }
  `],
  template: `
    <div class="overlay">
      <div class="panel" role="dialog" aria-modal="true" tabindex="-1" [attr.aria-label]="title()">
        <header>
          <h2>{{ title() }}</h2>
          <button class="x" [attr.aria-label]="tr('Fermer')" [disabled]="busy()" (click)="cancel.emit()">✕</button>
        </header>

        <div class="body">
          <h3><i>1</i>{{ tr('Table') }}</h3>
          @if (edit(); as e) {
            <div class="ro"><b>{{ tableLabel() }}</b> · {{ e.appName }}</div>
          } @else if (!tables().length) {
            <div class="warn">{{ tr('Aucune table n’a encore de template. Créez d’abord un template.') }}</div>
          } @else {
            <div class="row" role="group" [attr.aria-label]="tr('Table')">
              @for (t of tables(); track t.name) {
                <button class="chip" [class.on]="table() === t.name" (click)="pickTable(t.name)">{{ t.label }} <small>· {{ t.count }}</small></button>
              }
            </div>
            <label class="f" style="max-width:420px">{{ tr('Application') }}
              <select class="t" [attr.aria-label]="tr('Application')" (change)="appId.set($any($event.target).value); loadCommands()">
                <option value="">—</option>
                @for (a of apps(); track a.id) { <option [value]="a.id" [selected]="appId() === a.id">{{ a.name }}</option> }
              </select>
            </label>
          }

          @if (table()) {
            <h3><i>2</i>{{ tr('Aspect du bouton') }}</h3>
            <div class="grid2">
              <label class="f">{{ tr('Libellé du bouton') }}
                <input class="t" type="text" [value]="label()" (input)="label.set($any($event.target).value)" />
              </label>
              <label class="f">{{ tr('Tags') }}
                <input class="t" type="text" [value]="categoriesText()" [placeholder]="tr('Tous (séparés par |)')" (input)="categoriesText.set($any($event.target).value)" />
              </label>
            </div>
            <div class="grid2">
              <label class="f">{{ tr('Titre de l’infobulle') }}
                <input class="t" type="text" [value]="tipTitle()" [placeholder]="label()" (input)="tipTitle.set($any($event.target).value)" />
              </label>
              <label class="f">{{ tr('Sous-titre de l’infobulle') }}
                <input class="t" type="text" [value]="tipSubtitle()" (input)="tipSubtitle.set($any($event.target).value)" />
              </label>
            </div>
            <p class="muted">{{ tr('Le titre et le sous-titre s’affichent quand on survole le bouton.') }}</p>
            @if (tableCategories().length) {
              <div class="row" role="group" [attr.aria-label]="tr('Tags')">
                <span class="muted">{{ tr('Tags des templates de cette table :') }}</span>
                @for (c of tableCategories(); track c) { <button class="chip" [class.on]="hasCategory(c)" (click)="toggleCategory(c)">{{ c }}</button> }
              </div>
            }
            <label class="f" style="max-width:520px">{{ tr('Template') }}
              <select class="t" [attr.aria-label]="tr('Template')" (change)="onTemplate($any($event.target).value)">
                <option value="" [selected]="!templateId()">{{ tr('Choisi dans la liste, à chaque clic') }}</option>
                @for (t of templateList(); track t.id) { <option [value]="t.id" [selected]="templateId() === t.id">{{ t.name }}</option> }
              </select>
            </label>
            @if (templateId()) {
              <div class="row" role="radiogroup" [attr.aria-label]="tr('Action du bouton')">
                <button class="chip" role="radio" [attr.aria-checked]="action() === 'open'" [class.on]="action() === 'open'" (click)="action.set('open')">{{ tr('Créer l’e-mail et l’ouvrir') }}</button>
                <button class="chip" role="radio" [attr.aria-checked]="action() === 'send'" [class.on]="action() === 'send'" (click)="action.set('send')">{{ tr('Envoyer directement et afficher le résultat') }}</button>
                <button class="chip" role="radio" [attr.aria-checked]="action() === 'select'" [class.on]="action() === 'select'" (click)="action.set('select')">{{ tr('Ouvrir le sélecteur') }}</button>
              </div>
              <p class="muted">{{ tr('Si le template demande des paramètres, la petite fenêtre s’ouvre pour les saisir, puis l’action est faite.') }}</p>
            }

            <div class="row">
              <b style="font-size:13px;color:#38415a">{{ tr('Icône') }}</b>
              <span class="cur"><img [src]="iconUrl(icon())" alt="" />{{ icon() }}</span>
            </div>
            <div class="tabs" role="tablist">
              <button class="tab" role="tab" [class.on]="iconTab() === 'gallery'" [attr.aria-selected]="iconTab() === 'gallery'" (click)="iconTab.set('gallery')">{{ tr('Icônes proposées') }}</button>
              <button class="tab" role="tab" [class.on]="iconTab() === 'web'" [attr.aria-selected]="iconTab() === 'web'" (click)="iconTab.set('web')">{{ tr('Ressource web image') }}</button>
            </div>
            @if (iconTab() === 'gallery') {
              <div class="icons" role="radiogroup" [attr.aria-label]="tr('Icône')">
                @for (i of icons; track i.file) {
                  <button class="icon" [class.on]="icon() === i.file" role="radio" [attr.aria-checked]="icon() === i.file" (click)="icon.set(i.file)"><img [src]="iconUrl(i.file)" alt="" /><span>{{ tr(i.label) }}</span></button>
                }
              </div>
            } @else {
              <p class="muted">{{ tr('Images SVG ou PNG de l’organisation. Tapez pour chercher parmi toutes les ressources web, y compris celles de Microsoft.') }}</p>
              <div class="row">
                <input class="t" style="flex:1;min-width:200px" type="search" [value]="imageQuery()" [placeholder]="tr('Rechercher une image…')" (input)="imageQuery.set($any($event.target).value)" />
                <button class="btn" [disabled]="uploading()" (click)="svgFile.click()">{{ uploading() ? tr('Import en cours…') : tr('Importer un fichier SVG…') }}</button>
                <input #svgFile type="file" accept=".svg,image/svg+xml" hidden (change)="onSvgFile($event)" />
              </div>
              @if (uploadNote()) { <div class="info" role="status">{{ uploadNote() }}</div> }
              @if (shownImages().length) {
                <div class="icons" role="radiogroup" [attr.aria-label]="tr('Ressource web image')">
                  @for (w of shownImages(); track w.name) {
                    <button class="icon" [class.on]="icon() === w.name" role="radio" [attr.aria-checked]="icon() === w.name" [title]="w.name" (click)="icon.set(w.name)"><img [src]="iconUrl(w.name)" alt="" /><span>{{ w.name }}</span></button>
                  }
                </div>
              } @else {
                <div class="warn">{{ tr('Aucune image trouvée.') }}</div>
              }
            }

            <h3><i>3</i>{{ tr('Position dans la barre de commandes') }}</h3>
            @if (!appId()) {
              <div class="warn">{{ tr('Choisissez une application pour voir sa barre de commandes.') }}</div>
            } @else {
              <p class="muted">{{ tr('Voici la barre de commandes réelle du formulaire. Faites glisser le bouton orange à l’endroit voulu ; les flèches font la même chose.') }}</p>
              <div class="cbar" role="list" (dragover)="$event.preventDefault()" (drop)="onDrop($event)">
                @for (c of bar(); track c.id; let i = $index) {
                  <div class="cmd" role="listitem" [title]="c.label"
                    [class.ours]="c.ours && !c.draft" [class.draft]="c.draft" [class.drag]="dragging() && c.draft"
                    [class.before]="dragging() && over() === i" [class.after]="dragging() && over() === bar().length && i === bar().length - 1"
                    [attr.draggable]="c.draft ? 'true' : null" [attr.tabindex]="c.draft ? 0 : null"
                    (dragstart)="onDragStart(c, $event)" (dragend)="onDragEnd()" (dragover)="onDragOver(i, $event)"
                    (keydown.arrowleft)="move(-1)" (keydown.arrowright)="move(1)">
                    @if (c.icon) { <img [src]="iconUrl(c.icon)" alt="" /> } @else { <span class="ph"></span> }
                    <span>{{ c.label }}</span>
                  </div>
                }
              </div>
              <div class="row">
                <span class="legend"><span>{{ tr('Boutons du CRM') }}</span><span class="o">{{ tr('Boutons Email template existants') }}</span><span class="d">{{ tr('Ce bouton') }}</span></span>
                <span style="flex:1"></span>
                <button class="btn small" (click)="move(-1)" [attr.aria-label]="tr('Déplacer à gauche')">◀</button>
                <button class="btn small" (click)="move(1)" [attr.aria-label]="tr('Déplacer à droite')">▶</button>
              </div>
            }

            <h3><i>4</i>{{ tr('Règle d’accès (facultatif)') }}</h3>
            <div style="display:flex;flex-direction:column;gap:8px" role="radiogroup" [attr.aria-label]="tr('Règle d’accès (facultatif)')">
              <label class="opt" [class.on]="ruleMode() === 'none'">
                <input type="radio" name="rule" [checked]="ruleMode() === 'none'" (change)="ruleMode.set('none')" />
                <span><b>{{ tr('Aucune règle') }}</b><span class="muted">{{ tr('Le bouton ouvre toujours le sélecteur.') }}</span></span>
              </label>
              <label class="opt" [class.on]="ruleMode() === 'js'">
                <input type="radio" name="rule" [checked]="ruleMode() === 'js'" (change)="ruleMode.set('js')" />
                <span><b>{{ tr('Ma fonction JavaScript') }}</b><span class="muted">{{ tr('Au clic, votre fonction décide si le sélecteur s’ouvre. Elle reçoit le contexte du formulaire.') }}</span></span>
              </label>
            </div>
            @if (ruleMode() === 'js') {
              <ol class="steps">
                <li>{{ tr('Écrivez la fonction dans une ressource web JavaScript de votre solution (modèle ci-dessous).') }}</li>
                <li>{{ tr('Choisissez cette ressource web et indiquez le nom complet de la fonction.') }}</li>
                <li>{{ tr('Elle renvoie true (le sélecteur s’ouvre), false (message « non disponible ») ou un texte (affiché à l’utilisateur).') }}</li>
              </ol>
              <div class="grid2">
                <label class="f">{{ tr('Ressource web') }}
                  <input class="t" type="search" [value]="scriptQuery()" [placeholder]="tr('Rechercher une ressource web…')" (input)="scriptQuery.set($any($event.target).value)" />
                  <select class="t" size="6" [attr.aria-label]="tr('Ressource web')" (change)="ruleScript.set($any($event.target).value)">
                    @for (w of shownScripts(); track w) { <option [value]="w" [selected]="ruleScript() === w">{{ w }}</option> }
                  </select>
                  <span class="muted" style="font-weight:400">{{ tr('{0} ressource(s) JavaScript', scripts().length) }}</span>
                </label>
                <label class="f">{{ tr('Fonction') }}
                  <input class="t" type="text" spellcheck="false" placeholder="Rules.canOpen" [value]="ruleFunction()" (input)="ruleFunction.set($any($event.target).value)" />
                  <span class="muted" style="font-weight:400">{{ ruleScript() || tr('Aucune ressource web choisie') }}</span>
                </label>
              </div>
              <details>
                <summary class="muted" style="cursor:pointer">{{ tr('Modèle de fonction à copier') }}</summary>
                <div class="row" style="margin:8px 0"><button class="btn small" (click)="copySample()">{{ copied() ? tr('Copié') : tr('Copier') }}</button></div>
                <pre>{{ sample }}</pre>
              </details>
              <div class="warn">{{ tr('La règle est évaluée au clic : le bouton reste visible. Un bouton moderne ne peut pas être masqué ou grisé par une fonction JavaScript (il faudrait le ruban classique).') }}</div>
            }
            @if (tableTemplates() === 0) { <div class="err" role="alert">{{ tr('Cette table n’a encore aucun template : le bouton ouvrirait une liste vide.') }}</div> }
            @if (!edit() && appId()) {
              <div class="info" role="status">{{ tr('Résultat : le bouton « {0} » sera ajouté à la barre de commandes du formulaire « {1} » dans l’application « {2} »{3}.', label(), tableLabel(), appName(), categoriesText() ? tr(', limité aux catégories : ') + categoriesText().replace('|', ' / ') : '') }}</div>
            }
          }
        </div>

        <footer>
          @if (error()) { <div class="err" role="alert" style="flex:1 1 100%">{{ error() }}</div> }
          <button class="btn" [disabled]="busy()" (click)="cancel.emit()">{{ tr('Annuler') }}</button>
          <button class="btn primary" [disabled]="!canSave() || busy()" (click)="save()">{{ busy() ? tr('Publication en cours…') : edit() ? tr('Enregistrer') : tr('Créer le bouton') }}</button>
        </footer>
      </div>
    </div>
  `,
})
export class ButtonDialog implements OnInit, AfterViewInit, OnDestroy {
  protected readonly tr = tr;
  protected readonly icons = BUTTON_ICONS;
  protected readonly sample = RULE_SAMPLE;
  private readonly repo = inject(Repository);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly edit = input<ButtonInfo | null>(null);
  readonly tables = input<{ name: string; count: number; label: string }[]>([]);
  readonly apps = input<AppInfo[]>([]);
  readonly tableNames = input<Record<string, string>>({});
  readonly saved = output<string>();
  readonly cancel = output<void>();

  readonly scripts = signal<string[]>([]);
  readonly images = signal<ImageResource[]>([]);
  readonly commands = signal<CommandInfo[]>([]);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly copied = signal(false);
  readonly uploading = signal(false);
  readonly uploadNote = signal('');

  readonly table = signal('');
  readonly appId = signal('');
  readonly label = signal('Email template');
  readonly tipTitle = signal('');
  readonly tipSubtitle = signal('Choose an email template for this record.');
  readonly categoriesText = signal('');
  readonly icon = signal(BUTTON_ICONS[0].file);
  readonly iconTab = signal<'gallery' | 'web'>('gallery');
  readonly imageQuery = signal('');
  readonly tableCategories = signal<string[]>([]);
  readonly templateList = signal<{ id: string; name: string }[]>([]);
  readonly templateId = signal('');
  readonly action = signal<ButtonAction>('open');
  readonly tableTemplates = signal(-1);
  readonly draftIndex = signal(0);
  readonly ruleMode = signal<'none' | 'js'>('none');
  readonly ruleScript = signal('');
  readonly ruleFunction = signal('');
  readonly scriptQuery = signal('');
  readonly dragging = signal(false);
  readonly over = signal(-1);

  readonly title = computed(() => (this.edit() ? tr('Modifier le bouton') : tr('Ajouter un bouton')));
  readonly appName = computed(() => this.apps().find((a) => a.id === this.appId())?.name ?? '');
  readonly tableLabel = computed(() => this.tables().find((t) => t.name === this.table())?.label ?? this.tableNames()[this.table()] ?? this.table());
  readonly base = computed(() => this.commands().filter((c) => c.id !== this.edit()?.id));
  readonly bar = computed<BarItem[]>(() => {
    const base: BarItem[] = this.base().map((c) => ({ id: c.id, label: c.label, ours: c.ours, draft: false, icon: c.icon ?? '' }));
    const draft: BarItem = { id: '__draft', label: this.label() || '…', ours: true, draft: true, icon: this.icon() };
    const i = Math.min(this.draftIndex(), base.length);
    return [...base.slice(0, i), draft, ...base.slice(i)];
  });
  readonly shownImages = computed(() => {
    const q = this.imageQuery().trim().toLowerCase();
    const list = this.images().filter((w) => (q ? w.name.toLowerCase().includes(q) : !w.managed));
    return list.slice(0, 60);
  });
  readonly shownScripts = computed(() => {
    const q = this.scriptQuery().trim().toLowerCase();
    const list = this.scripts().filter((w) => !q || w.toLowerCase().includes(q));
    const cur = this.ruleScript();
    return (cur && !list.includes(cur) ? [cur, ...list] : list).slice(0, 300);
  });
  readonly canSave = computed(() => !!this.table() && !!this.appId() && !!this.label().trim() && !!this.icon() && (this.ruleMode() === 'none' || (!!this.ruleScript() && !!this.ruleFunction().trim())));

  constructor() {
    void this.repo.scripts().then((w) => this.scripts.set(w)).catch(() => undefined);
    void this.repo.images().then((w) => this.images.set(w)).catch(() => undefined);
    effect(() => {
      const apps = this.apps();
      untracked(() => {
        if (this.edit() || this.appId()) return;
        const sales = apps.find((x) => /sales hub/i.test(x.name));
        if (sales) this.appId.set(sales.id);
      });
    });
  }

  ngOnInit(): void {
    const e = this.edit();
    if (!e) return;
    this.table.set(e.table);
    this.appId.set(e.appId);
    this.label.set(e.label);
    this.tipTitle.set(e.title && e.title !== e.label ? e.title : '');
    this.tipSubtitle.set(e.subtitle);
    this.categoriesText.set(e.categories.join('|'));
    this.templateId.set(e.templateId ?? '');
    this.action.set(e.templateId ? e.action ?? 'select' : 'open');
    this.icon.set(e.icon || BUTTON_ICONS[0].file);
    this.iconTab.set(BUTTON_ICONS.some((i) => i.file === e.icon) ? 'gallery' : 'web');
    if (e.ruleWebResource && e.ruleFunction) {
      this.ruleMode.set('js');
      this.ruleScript.set(e.ruleWebResource);
      this.ruleFunction.set(e.ruleFunction);
    }
    this.loadTemplatesInfo(e.table);
    this.loadCommands();
  }

  private scroller: HTMLElement | null = null;
  private scrollerOverflow = '';

  ngAfterViewInit(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.panel')?.focus();
    this.scroller = document.querySelector<HTMLElement>('.wrap');
    if (this.scroller) {
      this.scrollerOverflow = this.scroller.style.overflow;
      this.scroller.style.overflow = 'hidden';
    }
  }

  ngOnDestroy(): void {
    if (this.scroller) this.scroller.style.overflow = this.scrollerOverflow;
  }

  iconUrl(file: string): string { return `/WebResources/${file}`; }

  loadCommands(): void {
    if (!this.table() || !this.appId()) { this.commands.set([]); return; }
    void this.repo.commandBar(this.table(), this.appId()).then((c) => {
      this.commands.set(c);
      const e = this.edit();
      if (e && e.table === this.table() && e.appId === this.appId() && !this.positioned) {
        this.positioned = true;
        this.draftIndex.set(c.filter((x) => x.id !== e.id && x.sequence < e.sequence).length);
      }
    }).catch(() => this.commands.set([]));
  }
  private positioned = false;

  private loadTemplatesInfo(table: string): void {
    this.tableCategories.set([]);
    this.templateList.set([]);
    this.tableTemplates.set(-1);
    void this.repo.templates(table).then((list) => {
      this.tableTemplates.set(list.length);
      this.templateList.set(list.map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name)));
      this.tableCategories.set([...new Set(list.flatMap((x) => x.categories))].sort((a, b) => a.localeCompare(b)));
    }).catch(() => undefined);
  }

  pickTable(name: string): void {
    this.table.set(name);
    this.categoriesText.set('');
    this.templateId.set('');
    this.draftIndex.set(0);
    this.loadTemplatesInfo(name);
    this.loadCommands();
  }

  onTemplate(id: string): void {
    this.templateId.set(id);
    if (id && this.action() === 'select') this.action.set('open');
  }

  private categoryList(): string[] { return this.categoriesText().split('|').map((c) => c.trim()).filter(Boolean); }
  hasCategory(c: string): boolean { return this.categoryList().includes(c); }
  toggleCategory(c: string): void {
    const cur = this.categoryList();
    this.categoriesText.set((cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]).join('|'));
  }

  async onSvgFile(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploadNote.set('');
    this.error.set('');
    try {
      if (file.size > 200_000) throw new Error(tr('Fichier trop gros (200 Ko maximum).'));
      const svg = await file.text();
      if (!/<svg[\s>]/i.test(svg)) throw new Error(tr('Ce fichier n’est pas un SVG.'));
      if (/<script|<foreignObject|<iframe|javascript:|\son[a-z]+\s*=/i.test(svg)) throw new Error(tr('Ce SVG contient du code actif (script, événement) : il est refusé.'));
      this.uploading.set(true);
      const name = await this.repo.uploadIcon(file.name, svg);
      this.images.update((l) => (l.some((w) => w.name === name) ? l : [...l, { name, managed: false }].sort((a, b) => a.name.localeCompare(b.name))));
      this.icon.set(name);
      this.imageQuery.set('');
      this.uploadNote.set(tr('Importé : {0}. Il est sélectionné comme icône.', name));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.uploading.set(false);
    }
  }

  async copySample(): Promise<void> {
    try {
      await navigator.clipboard.writeText(RULE_SAMPLE);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch { }
  }


  onDragStart(c: BarItem, ev: DragEvent): void {
    if (!c.draft) { ev.preventDefault(); return; }
    ev.dataTransfer?.setData('text/plain', 'draft');
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
    setTimeout(() => this.dragging.set(true));
  }

  onDragEnd(): void {
    this.dragging.set(false);
    this.over.set(-1);
  }

  onDragOver(i: number, ev: DragEvent): void {
    ev.preventDefault();
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    this.over.set(ev.clientX < rect.left + rect.width / 2 ? i : i + 1);
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    const at = this.over();
    this.onDragEnd();
    if (at < 0) return;
    const from = Math.min(this.draftIndex(), this.base().length);
    this.draftIndex.set(Math.max(0, Math.min(this.base().length, from < at ? at - 1 : at)));
  }

  move(delta: number): void {
    this.draftIndex.set(Math.max(0, Math.min(this.base().length, Math.min(this.draftIndex(), this.base().length) + delta)));
  }

  private sequenceAt(items: { sequence: number }[], k: number): number {
    const prev = items[k - 1];
    const next = items[k];
    if (!prev && !next) return 30;
    if (!prev) return Math.max(1, next.sequence - 1);
    if (!next) return prev.sequence + 1;
    return next.sequence - prev.sequence >= 2 ? Math.floor((prev.sequence + next.sequence) / 2) : prev.sequence;
  }

  private sequencePlan(): { draft: number; others: { id: string; sequence: number }[] } {
    const base = this.base();
    const k = Math.min(this.draftIndex(), base.length);
    const simple = this.sequenceAt(base, k);
    const prev = base[k - 1];
    const next = base[k];
    const clash = (prev && simple === prev.sequence) || (next && simple === next.sequence);
    if (!clash) return { draft: simple, others: [] };
    let a = k;
    let b = k;
    while (a > 0 && base[a - 1].ours) a--;
    while (b < base.length && base[b].ours) b++;
    const run: { id: string; sequence: number }[] = [...base.slice(a, k), { id: '__draft', sequence: -1 }, ...base.slice(k, b)];
    const lo = a > 0 ? base[a - 1].sequence : 0;
    const hi = b < base.length ? base[b].sequence : Number.POSITIVE_INFINITY;
    const existing = base.slice(a, b).map((c) => c.sequence);
    const first = Math.max(lo + 1, existing.length ? Math.min(...existing) : lo + 10);
    const room = Number.isFinite(hi) ? Math.floor((hi - first - 1) / Math.max(1, run.length - 1)) : 10;
    if (Number.isFinite(hi) && (first >= hi || room < 1)) return { draft: simple, others: [] };
    const step = Math.max(1, Math.min(10, room));
    const seqs = run.map((_, i) => first + step * i);
    const others = run.flatMap((c, i) => (c.id !== '__draft' && c.sequence !== seqs[i] ? [{ id: c.id, sequence: seqs[i] }] : []));
    return { draft: seqs[run.findIndex((c) => c.id === '__draft')], others };
  }

  async save(): Promise<void> {
    if (!this.canSave()) return;
    const js = this.ruleMode() === 'js';
    const plan = this.sequencePlan();
    const spec: ButtonSpec = {
      table: this.table(), appId: this.appId(), label: this.label().trim(), title: this.tipTitle().trim(), subtitle: this.tipSubtitle().trim(), categories: this.categoryList(), icon: this.icon(),
      templateId: this.templateId(), action: this.templateId() ? this.action() : 'select',
      sequence: plan.draft,
      ruleWebResource: js ? this.ruleScript() : '', ruleFunction: js ? this.ruleFunction().trim() : '',
    };
    const e = this.edit();
    this.busy.set(true);
    this.error.set('');
    try {
      let publish = true;
      if (e) publish = await this.repo.updateButton(e.id, spec); else await this.repo.createButton(spec);
      for (const o of plan.others) { await this.repo.setButtonSequence(o.id, o.sequence); publish = true; }
      if (publish) await this.repo.publishButtons();
      const where = `${this.tableLabel()} · ${this.appName()}`;
      this.saved.emit(!e ? tr('Bouton créé ({0}).', where) : publish ? tr('Bouton modifié.') : tr('Bouton modifié : pris en compte tout de suite.'));
    } catch (err) {
      this.error.set(tr('Action impossible : {0}', (err as Error).message));
    } finally {
      this.busy.set(false);
    }
  }
}

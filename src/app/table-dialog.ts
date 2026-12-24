import { Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Def, FieldMeta, LookupMeta, RelationMeta, shortLabel } from './model';
import { Repository } from './repository';
import { Resolved, RuleEditor, RuleGroupVm, RuleState, kindOfType, resolveField } from './rule-editor';
import { Store } from './store';
import { TABLE_TEMPLATES, pruneTableLinks, tableFieldList, templateStyle, uniqueTableId } from './table-model';
import { previewTableHtml } from './test-engine';
import { tr } from './i18n';

type Tab = 'columns' | 'rows' | 'group' | 'style';
interface RelItem extends RelationMeta { label: string }
interface LinkVm { key: string; path: string[]; alias: string; label: string; via: string; target: string; depth: number }

const RESERVED = new Set(['record', 'row', 'user', 'ctx']);
const MAX_DEPTH = 2;

@Component({
  selector: 'ks-table-dialog',
  imports: [RuleEditor],
  template: `
    <div class="scrim modal">
      <div class="dlg" style="width:960px;max-width:100%;max-height:94vh" role="dialog" aria-modal="true" [attr.aria-label]="tr('Tableau dynamique')" (click)="$event.stopPropagation()">
        <div class="dh"><h2>{{ tr('Tableau dynamique') }}</h2><p>{{ tr('Une ligne par enregistrement lié (relation 1-N), avec ses propres données.') }}</p></div>

        @if (step() === 'source') {
          <div class="db" style="overflow:auto">
            <div class="h5">{{ tr('Source des lignes') }}</div>
            <div class="seg" role="tablist" style="margin-left:0;align-self:flex-start;margin-bottom:8px">
              <button role="tab" [class.on]="sourceMode() === 'record'" (click)="setSourceMode('record')">{{ tr('Enfants de l’enregistrement') }}</button>
              <button role="tab" [class.on]="sourceMode() === 'parent'" (click)="setSourceMode('parent')">{{ tr('Enfants d’un parent') }}</button>
            </div>
            @if (sourceMode() === 'parent') {
              <div style="display:flex;align-items:center;gap:10px;margin:0 0 8px">
                <label class="hint" for="parentsel" style="white-space:nowrap">{{ tr('Parent') }}</label>
                <select id="parentsel" class="sel" style="flex:1;min-width:0" [attr.aria-label]="tr('Parent')" (change)="pickParentByVia($any($event.target).value)">
                  <option value="" [selected]="!parentPick()">{{ tr('Choisir le parent (champ de recherche de l’enregistrement)…') }}</option>
                  @for (l of parentLookups(); track l.via + '|' + l.target) {
                    <option [value]="l.via + '|' + l.target" [selected]="parentPick()?.via === l.via && parentPick()?.target === l.target">{{ l.label }} — {{ l.target }} · {{ l.via }}</option>
                  }
                </select>
              </div>
            }
            @if (loading()) { <p class="msg">{{ tr('Chargement des relations…') }}</p> }
            @if (error()) { <p class="msg err">{{ error() }}</p> }
            @if (sourceMode() === 'record' || parentPick()) {
            <label class="search"><input type="search" [placeholder]="tr('Rechercher une relation 1-N…')" [attr.aria-label]="tr('Rechercher une relation')" [value]="relQuery()" (input)="relQuery.set($any($event.target).value)" /></label>
            <div class="list" style="max-height:46vh;overflow:auto">
              @for (r of shownRelations(); track r.schemaName) {
                <button class="prow" (click)="pickSource(r)"><span class="rel n">1-N</span><span class="grow"><span>{{ r.label }}</span><span class="t2">{{ r.entity }} · {{ r.lookup }}</span></span></button>
              }
            </div>
            @if (hiddenRelations() > 0) { <p class="more">{{ tr('+ {0} autres : tapez pour filtrer.', hiddenRelations()) }}</p> }
            }
          </div>
          <div class="df"><button class="btn" (click)="closed.emit()">{{ tr('Annuler') }}</button></div>
        } @else {
          <div class="db" style="overflow:auto;gap:12px">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <span class="rel n">1-N</span><strong>{{ entityLabel() }}</strong><span class="hint">{{ draft()['relation']?.entity }} · {{ draft()['relation']?.lookup }}</span>
              @if (draft()['parent']) { <span class="hint">{{ tr('via le parent « {0} »', draft()['parent'].label || draft()['parent'].via) }}</span> }
              <span class="spacer"></span>
              <label class="hint" for="tlabel">{{ tr('Nom du tableau') }}</label>
              <input id="tlabel" class="inp" style="width:240px;height:32px;font-size:13px" [value]="draft()['label']" (input)="set('label', $any($event.target).value)" />
            </div>
            @if (error()) { <p class="msg err">{{ error() }}</p> }

            <div class="seg" role="tablist" style="margin-left:0;align-self:flex-start">
              <button role="tab" [class.on]="tab() === 'columns'" (click)="tab.set('columns')">{{ tr('Colonnes') }}</button>
              <button role="tab" [class.on]="tab() === 'rows'" (click)="tab.set('rows')">{{ tr('Lignes') }}</button>
              <button role="tab" [class.on]="tab() === 'group'" (click)="tab.set('group')">{{ tr('Regroupement') }}</button>
              <button role="tab" [class.on]="tab() === 'style'" (click)="tab.set('style')">{{ tr('Style') }}</button>
            </div>

            @switch (tab()) {
              @case ('columns') {
                <div class="h5">{{ tr('Colonnes dans l’ordre du tableau') }}</div>
                @for (c of columns(); track $index; let i = $index) {
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <span class="ty" style="min-width:90px;max-width:230px;justify-content:flex-start;padding:0 8px;height:26px;overflow:hidden;white-space:nowrap" [title]="c.ref">{{ fieldLabel(c.ref) }}</span>
                    <input class="inp" style="flex:1;min-width:140px;height:32px;font-size:13px" [attr.aria-label]="tr('Titre de la colonne {0}', (i + 1))" [value]="c.header" (input)="setCol(i, 'header', $any($event.target).value)" />
                    <select class="sel" [attr.aria-label]="tr('Alignement de la colonne {0}', (i + 1))" (change)="setCol(i, 'align', $any($event.target).value)">
                      <option value="" [selected]="!c.align || c.align === 'left'">{{ tr('Gauche') }}</option>
                      <option value="center" [selected]="c.align === 'center'">{{ tr('Centré') }}</option>
                      <option value="right" [selected]="c.align === 'right'">{{ tr('Droite') }}</option>
                    </select>
                    <select class="sel" [attr.aria-label]="tr('Format de la colonne {0}', (i + 1))" (change)="setFormat(i, $any($event.target).value)">
                      <option value="" [selected]="!c.format?.kind">{{ tr('Format auto') }}</option>
                      <option value="number" [selected]="c.format?.kind === 'number'">{{ tr('Nombre') }}</option>
                      <option value="money" [selected]="c.format?.kind === 'money'">{{ tr('Montant') }}</option>
                      <option value="date" [selected]="c.format?.kind === 'date'">{{ tr('Date') }}</option>
                      <option value="datetime" [selected]="c.format?.kind === 'datetime'">{{ tr('Date et heure') }}</option>
                      <option value="boolean" [selected]="c.format?.kind === 'boolean'">{{ tr('Oui / Non') }}</option>
                    </select>
                    <button class="mini" [attr.aria-label]="tr('Monter la colonne {0}', (i + 1))" [disabled]="i === 0" (click)="move(i, -1)">↑</button>
                    <button class="mini" [attr.aria-label]="tr('Descendre la colonne {0}', (i + 1))" [disabled]="i === columns().length - 1" (click)="move(i, 1)">↓</button>
                    <button class="mini" [attr.aria-label]="tr('Retirer la colonne {0}', (i + 1))" (click)="removeCol(i)">×</button>
                  </div>
                } @empty {
                  <p class="hint">{{ tr('Aucune colonne : ajoutez au moins un champ.') }}</p>
                }

                <div class="fs">
                  <span class="lg">{{ tr('Ajouter une colonne') }}</span>
                  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
                    <select class="sel lg" style="min-width:260px" [attr.aria-label]="tr('Source du champ')" (change)="setCtx($any($event.target).value)">
                      <option value="" [selected]="ctx() === ''">{{ tr('Champs de la ligne ({0})', entityLabel()) }}</option>
                      @for (l of linkList(); track l.key) {
                        <option [value]="l.key" [selected]="ctx() === l.key">{{ '↳ '.repeat(l.depth) }}{{ l.label }} ({{ l.via }} → {{ l.target }})</option>
                      }
                      @if (canAddRelation()) { <option value="__new">{{ tr('+ Via une relation (lookup)…') }}</option> }
                    </select>
                    @if (newRelOpen()) {
                      <select class="sel lg" style="min-width:260px" [attr.aria-label]="tr('Relation à ajouter')" (change)="addRelation($any($event.target).value)">
                        <option value="">{{ tr('Choisir la relation…') }}</option>
                        @for (l of ctxLookups(); track $index; let k = $index) { <option [value]="k">{{ l.label }} ({{ l.via }} → {{ l.target }})</option> }
                      </select>
                    }
                    <select class="sel lg" style="min-width:260px" [attr.aria-label]="tr('Ajouter une colonne')" (change)="addColumn($event)">
                      <option value="">{{ ctx() ? tr('+ Champ de {0}…', ctxLabel()) : tr('+ Champ…') }}</option>
                      @for (f of availableFields(); track f.name) { <option [value]="f.name">{{ f.label }} ({{ f.name }})</option> }
                    </select>
                  </div>
                  <span class="hint">{{ tr('Une relation (lookup) permet d’afficher les champs de l’enregistrement lié, jusqu’à {0} niveaux.', maxDepth) }}</span>
                </div>
              }

              @case ('rows') {
                <label class="radio"><input type="checkbox" [checked]="filterOn()" (change)="toggleFilter($any($event.target).checked)" /> <strong>{{ tr('Filtre') }}</strong> {{ tr('garder seulement certaines lignes') }}</label>
                @if (filterOn()) {
                  <div class="fs">
                    <ks-rule-editor lead="Garder les lignes si" [groups]="ruleGroups()" [resolve]="resolve" [initial]="draft()['filter'] ?? null" (changed)="onFilterChange($event)" />
                  </div>
                }

                <div class="h5">{{ tr('Tri') }} <small>{{ tr('jusqu’à 3 critères') }}</small></div>
                @for (s of sorts(); track $index; let i = $index) {
                  <div style="display:flex;align-items:center;gap:8px">
                    <select class="sel lg" style="width:300px" [attr.aria-label]="tr('Champ du tri {0}', (i + 1))" (change)="setSort(i, 'ref', $any($event.target).value)">
                      @for (f of refChoices(); track f.ref) { <option [value]="f.ref" [selected]="f.ref === s.ref">{{ f.label }}</option> }
                    </select>
                    <select class="sel lg" style="width:160px" [attr.aria-label]="tr('Sens du tri {0}', (i + 1))" (change)="setSort(i, 'dir', $any($event.target).value)">
                      <option value="asc" [selected]="s.dir !== 'desc'">{{ tr('Croissant') }}</option>
                      <option value="desc" [selected]="s.dir === 'desc'">{{ tr('Décroissant') }}</option>
                    </select>
                    <button class="mini" [attr.aria-label]="tr('Retirer le tri {0}', (i + 1))" (click)="removeSort(i)">×</button>
                  </div>
                }
                @if (sorts().length < 3) { <div><button class="btn sm" style="font-weight:500" (click)="addSort()" [disabled]="!refChoices().length">{{ tr('+ Tri') }}</button></div> }

                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                  <label class="h5" for="tlimit">{{ tr('Limite') }}</label>
                  <input id="tlimit" class="inp" type="number" min="1" max="500" style="width:100px;height:32px;font-size:13px" [value]="draft()['limit'] ?? 50" (input)="setLimit($any($event.target).value)" />
                  <span class="hint">{{ tr('lignes au maximum') }}</span>
                  <span class="spacer"></span>
                  <label class="h5" for="tempty">{{ tr('S’il n’y a aucune ligne') }}</label>
                  <select id="tempty" class="sel lg" (change)="setEmptyMode($any($event.target).value)">
                    <option value="text" [selected]="emptyMode() === 'text'">{{ tr('Afficher un texte') }}</option>
                    <option value="hide" [selected]="emptyMode() === 'hide'">{{ tr('Masquer le tableau') }}</option>
                  </select>
                  @if (emptyMode() === 'text') {
                    <input class="inp" style="width:220px;height:32px;font-size:13px" [attr.aria-label]="tr('Texte si aucune ligne')" [value]="draft()['emptyBehavior']?.text ?? ''" (input)="setEmptyText($any($event.target).value)" />
                  }
                </div>
              }

              @case ('group') {
                <label class="radio"><input type="checkbox" [checked]="!!draft()['groupBy']" (change)="toggleGroup($any($event.target).checked)" /> <strong>{{ tr('Regroupement') }}</strong> {{ tr('un titre par valeur d’un champ') }}</label>
                @if (draft()['groupBy']; as g) {
                  <div class="fs">
                    <span class="lg">{{ tr('Regrouper les lignes par un champ') }}</span>
                    <select class="sel lg" style="width:320px" [attr.aria-label]="tr('Champ de regroupement')" (change)="setGroupRef($any($event.target).value)">
                      @for (f of refChoices(); track f.ref) { <option [value]="f.ref" [selected]="f.ref === g.ref">{{ f.label }}</option> }
                    </select>
                    <span class="lg">{{ tr('Sous-total par groupe') }}</span>
                    <div style="display:flex;gap:16px;flex-wrap:wrap">
                      @for (c of numericColumns(); track c.ref) {
                        <label class="radio"><input type="checkbox" [checked]="(g.subtotal ?? []).includes(c.ref)" (change)="toggleSubtotal(c.ref, $any($event.target).checked)" /> {{ c.header }}</label>
                      } @empty { <span class="hint">{{ tr('Aucune colonne numérique.') }}</span> }
                    </div>
                  </div>
                }
                <div class="fs">
                  <span class="lg">{{ tr('Total général') }}</span>
                  <div style="display:flex;gap:16px;flex-wrap:wrap">
                    @for (c of numericColumns(); track c.ref) {
                      <label class="radio"><input type="checkbox" [checked]="(draft()['grandTotal'] ?? []).includes(c.ref)" (change)="toggleTotal(c.ref, $any($event.target).checked)" /> {{ c.header }}</label>
                    } @empty { <span class="hint">{{ tr('Aucune colonne numérique.') }}</span> }
                  </div>
                </div>
              }

              @case ('style') {
                <div style="display:flex;gap:10px;flex-wrap:wrap">
                  @for (t of templates; track t.id) {
                    <button class="btn" style="height:auto;padding:8px 12px;gap:8px" [class.soft]="style().template === t.id" [attr.aria-pressed]="style().template === t.id" (click)="applyTemplate(t.id)">
                      <span style="width:18px;height:18px;border-radius:4px" [style.background]="t.style.accent"></span>{{ tr(t.label) }}
                    </button>
                  }
                </div>
                <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:center">
                  <label class="radio">{{ tr('Couleur d’accent') }} <input type="color" [value]="style().accent" (input)="setStyle('accent', $any($event.target).value)" /></label>
                  <label class="radio"><input type="checkbox" [checked]="style().coloredHeader" (change)="setStyle('coloredHeader', $any($event.target).checked)" /> {{ tr('En-tête coloré') }}</label>
                  <label class="radio"><input type="checkbox" [checked]="style().borders" (change)="setStyle('borders', $any($event.target).checked)" /> {{ tr('Bordures') }}</label>
                  <label class="radio"><input type="checkbox" [checked]="style().boldFirstColumn" (change)="setStyle('boldFirstColumn', $any($event.target).checked)" /> {{ tr('Première colonne en gras') }}</label>
                  <label class="radio">{{ tr('Lignes') }} <select class="sel" (change)="setStyle('rows', $any($event.target).value)">
                      <option value="alternate" [selected]="style().rows === 'alternate'">{{ tr('Alternées') }}</option>
                      <option value="plain" [selected]="style().rows === 'plain'">{{ tr('Unies') }}</option>
                      <option value="byGroup" [selected]="style().rows === 'byGroup'">{{ tr('Bandes par groupe') }}</option>
                    </select></label>
                  @if (style().rows !== 'plain') {
                    <label class="radio">{{ tr('Couleurs') }} <input type="color" [attr.aria-label]="tr('Couleur de ligne 1')" [value]="style().rowColors[0]" (input)="setRowColor(0, $any($event.target).value)" />
                      <input type="color" [attr.aria-label]="tr('Couleur de ligne 2')" [value]="style().rowColors[1]" (input)="setRowColor(1, $any($event.target).value)" /></label>
                  }
                </div>
              }
            }

            <div class="h5">{{ tr('Aperçu') }} <small>{{ tr('données d’exemple') }}</small></div>
            <iframe #pv sandbox="" [title]="tr('Aperçu du tableau')" style="width:100%;height:170px;border:1px solid var(--line);border-radius:8px;background:#fff"></iframe>
          </div>
          <div class="df">
            <button class="btn" (click)="closed.emit()">{{ tr('Annuler') }}</button>
            <button class="btn primary" [disabled]="!canSave()" (click)="save()">{{ editing() ? tr('Enregistrer') : tr('Insérer le tableau') }}</button>
          </div>
        }
      </div>
    </div>
  `,
})
export class TableDialog {
  protected readonly tr = tr;
  private readonly store = inject(Store);
  private readonly repo = inject(Repository);

  readonly initial = input<Def | null>(null);
  readonly editing = input(false);
  readonly saved = output<Def>();
  readonly closed = output<void>();

  readonly maxDepth = MAX_DEPTH;
  readonly templates = TABLE_TEMPLATES;
  readonly step = signal<'source' | 'edit'>('source');
  readonly tab = signal<Tab>('columns');
  readonly draft = signal<Def>({});
  readonly relations = signal<RelItem[]>([]);
  readonly relQuery = signal('');
  readonly sourceMode = signal<'record' | 'parent'>('record');
  readonly parentLookups = signal<LookupMeta[]>([]);
  readonly parentPick = signal<LookupMeta | null>(null);
  private recordRelations: RelItem[] = [];
  private labels: Record<string, string> = {};
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filterOn = signal(false);
  readonly filterState = signal<RuleState | null>(null);
  readonly entityLabel = signal('');
  readonly entityFields = signal<Record<string, FieldMeta[]>>({});
  readonly lookupsOf = signal<Record<string, LookupMeta[]>>({});
  readonly ctx = signal('');
  readonly newRelOpen = signal(false);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('pv');

  readonly rowEntity = computed<string>(() => this.draft()['relation']?.entity ?? '');
  readonly columns = computed<Def[]>(() => this.draft()['columns'] ?? []);
  readonly sorts = computed<Def[]>(() => this.draft()['sort'] ?? []);
  readonly style = computed(() => ({ ...templateStyle('grid-blue'), ...(this.draft()['style'] ?? {}) }));
  readonly emptyMode = computed(() => this.draft()['emptyBehavior']?.mode ?? 'text');

  readonly linkList = computed<LinkVm[]>(() => {
    const out: LinkVm[] = [];
    const walk = (links: Def[] | undefined, path: string[]) => {
      for (const l of links ?? []) {
        const p = [...path, l.alias];
        out.push({ key: p.join('/'), path: p, alias: l.alias, label: l.label ?? l.alias, via: l.via, target: l.target, depth: p.length });
        walk(l.links, p);
      }
    };
    walk(this.draft()['links'], []);
    return out;
  });
  readonly ctxLink = computed(() => this.linkList().find((l) => l.key === this.ctx()) ?? null);
  readonly ctxEntity = computed(() => (this.ctx() ? (this.ctxLink()?.target ?? '') : this.rowEntity()));
  readonly ctxLabel = computed(() => this.ctxLink()?.label ?? '');
  readonly canAddRelation = computed(() => (this.ctxLink()?.depth ?? 0) < MAX_DEPTH);
  readonly ctxLookups = computed(() => this.lookupsOf()[this.ctxEntity()] ?? []);

  readonly ctxFields = computed(() => this.entityFields()[this.ctxEntity()] ?? []);
  readonly availableFields = computed(() => {
    const used = new Set(this.columns().map((c) => String(c.ref)));
    const prefix = this.ctxLink() ? `row.${this.ctxLink()!.alias}.` : 'row.';
    return this.ctxFields().filter((f) => !used.has(`${prefix}${f.name}`));
  });

  readonly refChoices = computed<{ ref: string; label: string }[]>(() => {
    const out = (this.entityFields()[this.rowEntity()] ?? []).map((f) => ({ ref: `row.${f.name}`, label: f.label }));
    for (const l of this.linkList()) for (const f of this.entityFields()[l.target] ?? []) out.push({ ref: `row.${l.alias}.${f.name}`, label: `${l.label} › ${f.label}` });
    return out;
  });
  readonly ruleGroups = computed<RuleGroupVm[]>(() => {
    const groups: RuleGroupVm[] = [{ name: this.entityLabel(), items: (this.entityFields()[this.rowEntity()] ?? []).map((f) => ({ ref: `row.${f.name}`, label: f.label })) }];
    for (const l of this.linkList()) {
      const items = (this.entityFields()[l.target] ?? []).map((f) => ({ ref: `row.${l.alias}.${f.name}`, label: f.label }));
      if (items.length) groups.push({ name: `${l.label} (relation)`, items });
    }
    return groups;
  });

  readonly numericColumns = computed(() => this.columns().filter((c) => ['number', 'money'].includes(this.kindOf(String(c.ref)))));
  readonly shownRelations = computed(() => {
    const q = this.relQuery().trim().toLowerCase();
    const list = q ? this.relations().filter((r) => `${r.label} ${r.entity} ${r.lookup}`.toLowerCase().includes(q)) : this.relations();
    return list.slice(0, 80);
  });
  readonly hiddenRelations = computed(() => {
    const q = this.relQuery().trim().toLowerCase();
    return (q ? this.relations().filter((r) => `${r.label} ${r.entity} ${r.lookup}`.toLowerCase().includes(q)) : this.relations()).length - 80;
  });
  readonly canSave = computed(
    () => !!String(this.draft()['label'] ?? '').trim() && this.columns().length > 0 && (!this.filterOn() || !this.filterState() || this.filterState()!.valid),
  );

  readonly resolve = (ref: string): Promise<Resolved> => {
    const p = ref.split('.');
    const entity = p.length === 3 ? (this.linkList().find((l) => l.alias === p[1])?.target ?? '') : this.rowEntity();
    return resolveField(this.repo, entity, p[p.length - 1] ?? '');
  };

  constructor() {
    effect(() => {
      const f = this.frame()?.nativeElement;
      const d = this.draft();
      const def = this.store.def();
      this.entityFields();
      if (f && def && this.step() === 'edit') f.srcdoc = previewTableHtml(def, d, (ref) => this.kindOf(ref));
    });
    queueMicrotask(() => void this.start());
  }

  private async start(): Promise<void> {
    const init = this.initial();
    if (init) {
      this.draft.set(structuredClone(init));
      this.filterOn.set(!!init['filter']);
      this.step.set('edit');
      await this.loadEntities();
      return;
    }
    this.loading.set(true);
    try {
      const entity = this.store.record()?.entityName ?? '';
      const [rels, labels] = await Promise.all([this.repo.relations(entity), this.repo.entityLabels().catch(() => ({}) as Record<string, string>)]);
      this.labels = labels;
      this.recordRelations = rels.map((r) => ({ ...r, label: labels[r.entity] || r.entity })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
      this.relations.set(this.recordRelations);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  private async ensureFields(entity: string): Promise<void> {
    if (!entity || this.entityFields()[entity]) return;
    try {
      const list = await this.repo.fields(entity);
      this.entityFields.update((m) => ({ ...m, [entity]: list }));
    } catch (e) {
      this.entityFields.update((m) => ({ ...m, [entity]: [] }));
      this.error.set(tr('Champs indisponibles : {0}', (e as Error).message));
    }
  }

  private async ensureLookups(entity: string): Promise<void> {
    if (!entity || this.lookupsOf()[entity]) return;
    try {
      const list = await this.repo.lookups(entity);
      this.lookupsOf.update((m) => ({ ...m, [entity]: list }));
    } catch (e) {
      this.lookupsOf.update((m) => ({ ...m, [entity]: [] }));
      this.error.set('Relations indisponibles : ' + (e as Error).message);
    }
  }

  private async loadEntities(): Promise<void> {
    const entity = this.rowEntity();
    await Promise.all([this.ensureFields(entity), ...this.linkList().map((l) => this.ensureFields(l.target))]);
    const labels = await this.repo.entityLabels().catch(() => ({}) as Record<string, string>);
    this.entityLabel.set(labels[entity] || entity);
  }

  async setSourceMode(mode: 'record' | 'parent'): Promise<void> {
    this.sourceMode.set(mode);
    this.error.set('');
    this.relQuery.set('');
    if (mode === 'record') {
      this.relations.set(this.recordRelations);
      return;
    }
    this.relations.set([]);
    this.parentPick.set(null);
    if (this.parentLookups().length) return;
    this.loading.set(true);
    try {
      const list = await this.repo.lookups(this.store.record()?.entityName ?? '');
      this.parentLookups.set(list.filter((l) => !l.logical).sort((a, b) => a.label.localeCompare(b.label, 'fr')));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  pickParentByVia(key: string): void {
    const l = this.parentLookups().find((x) => `${x.via}|${x.target}` === key);
    if (l) void this.pickParent(l);
    else {
      this.parentPick.set(null);
      this.relations.set([]);
    }
  }

  async pickParent(l: LookupMeta): Promise<void> {
    this.parentPick.set(l);
    this.relQuery.set('');
    this.relations.set([]);
    this.error.set('');
    this.loading.set(true);
    try {
      const rels = await this.repo.relations(l.target);
      this.relations.set(rels.map((r) => ({ ...r, label: this.labels[r.entity] || r.entity })).sort((a, b) => a.label.localeCompare(b.label, 'fr')));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  pickSource(r: RelItem): void {
    const def = this.store.def() ?? {};
    const parent = this.sourceMode() === 'parent' ? this.parentPick() : null;
    this.draft.set({
      id: uniqueTableId(def, r.entity),
      label: r.label,
      ...(parent ? { parent: { via: parent.via, target: parent.target, label: parent.label } } : {}),
      relation: { entity: r.entity, lookup: r.lookup, relationshipName: r.schemaName },
      fields: [],
      columns: [],
      limit: 50,
      emptyBehavior: { mode: 'text', text: tr('Aucun élément') },
      style: templateStyle('grid-blue'),
    });
    this.step.set('edit');
    this.entityLabel.set(r.label);
    void this.loadEntities();
  }


  private mutate(fn: (d: Def) => void): void {
    const c = structuredClone(this.draft());
    fn(c);
    this.draft.set(c);
  }

  set(key: string, value: unknown): void { this.mutate((d) => { d[key] = value; }); }

  private fieldMeta(ref: string): { meta?: FieldMeta; link?: LinkVm } {
    const p = ref.split('.');
    if (p.length === 3) {
      const link = this.linkList().find((l) => l.alias === p[1]);
      return { link, meta: (this.entityFields()[link?.target ?? ''] ?? []).find((f) => f.name === p[2]) };
    }
    return { meta: (this.entityFields()[this.rowEntity()] ?? []).find((f) => f.name === p[1]) };
  }

  kindOf(ref: string): string {
    const { meta } = this.fieldMeta(ref);
    return meta ? kindOfType(meta.type) : (this.columns().find((c) => c.ref === ref)?.format?.kind ?? 'text');
  }

  fieldLabel(ref: string): string {
    const { meta, link } = this.fieldMeta(ref);
    const name = meta?.label ?? shortLabel(ref.split('.').pop() ?? ref);
    return link ? `${link.label} › ${name}` : name;
  }

  setCtx(value: string): void {
    if (value === '__new') {
      this.newRelOpen.set(true);
      void this.ensureLookups(this.ctxEntity());
      return;
    }
    this.newRelOpen.set(false);
    this.ctx.set(value);
    void this.ensureFields(value ? (this.linkList().find((l) => l.key === value)?.target ?? '') : this.rowEntity());
  }

  addRelation(index: string): void {
    const l = this.ctxLookups()[Number(index)];
    if (!l || index === '') return;
    const taken = new Set<string>(RESERVED);
    this.linkList().forEach((x) => taken.add(x.alias.toLowerCase()));
    const base = (l.label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') || l.via).slice(0, 28);
    let alias = /^[a-z]/.test(base) ? base : `r${base}`;
    for (let i = 2; taken.has(alias); i++) alias = `${base}${i}`;
    const path = this.ctxLink()?.path ?? [];
    this.mutate((d) => {
      const link = { alias, label: l.label, via: l.via, target: l.target, fields: [] as string[] };
      let holder: Def = d;
      for (const a of path) holder = (holder['links'] ?? []).find((x: Def) => x.alias === a);
      holder['links'] = [...(holder['links'] ?? []), link];
    });
    this.newRelOpen.set(false);
    this.ctx.set([...path, alias].join('/'));
    void this.ensureFields(l.target);
  }

  addColumn(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    const meta = this.ctxFields().find((f) => f.name === sel.value);
    sel.value = '';
    if (!meta) return;
    const kind = kindOfType(meta.type);
    const link = this.ctxLink();
    this.mutate((d) => {
      d['columns'] = [
        ...(d['columns'] ?? []),
        {
          ref: link ? `row.${link.alias}.${meta.name}` : `row.${meta.name}`,
          header: link ? `${link.label} › ${meta.label}` : meta.label,
          ...(kind === 'number' || kind === 'money' ? { align: 'right' } : {}),
          ...(kind === 'money' ? { format: { kind: 'money' } } : {}),
        },
      ];
    });
  }

  setCol(i: number, key: string, value: string): void {
    this.mutate((d) => {
      const c = d['columns'][i];
      if (value === '' && key === 'align') delete c[key];
      else c[key] = value;
    });
  }

  setFormat(i: number, kind: string): void {
    this.mutate((d) => {
      const c = d['columns'][i];
      if (!kind) delete c['format'];
      else c['format'] = { ...(c['format'] ?? {}), kind };
    });
  }

  move(i: number, dir: number): void {
    this.mutate((d) => {
      const list = d['columns'];
      const j = i + dir;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
    });
  }

  removeCol(i: number): void {
    this.mutate((d) => {
      const ref = d['columns'][i].ref;
      d['columns'].splice(i, 1);
      d['grandTotal'] = (d['grandTotal'] ?? []).filter((r: string) => r !== ref);
      if (d['groupBy']) d['groupBy'].subtotal = (d['groupBy'].subtotal ?? []).filter((r: string) => r !== ref);
    });
  }

  onFilterChange(s: RuleState): void {
    this.filterState.set(s);
    if (s.valid) this.mutate((d) => { d['filter'] = s.group; });
  }

  toggleFilter(on: boolean): void {
    this.filterOn.set(on);
    if (!on) { this.filterState.set(null); this.mutate((d) => { delete d['filter']; }); }
  }

  addSort(): void { this.mutate((d) => { d['sort'] = [...(d['sort'] ?? []), { ref: this.refChoices()[0]?.ref ?? '', dir: 'asc' }]; }); }
  setSort(i: number, key: string, value: string): void { this.mutate((d) => { d['sort'][i][key] = value; }); }
  removeSort(i: number): void { this.mutate((d) => { d['sort'].splice(i, 1); if (!d['sort'].length) delete d['sort']; }); }

  setLimit(v: string): void { const n = Math.max(1, Math.min(500, Math.floor(Number(v)) || 50)); this.mutate((d) => { d['limit'] = n; }); }
  setEmptyMode(mode: string): void { this.mutate((d) => { d['emptyBehavior'] = { ...(d['emptyBehavior'] ?? {}), mode }; }); }
  setEmptyText(text: string): void { this.mutate((d) => { d['emptyBehavior'] = { ...(d['emptyBehavior'] ?? { mode: 'text' }), text }; }); }

  toggleGroup(on: boolean): void {
    this.mutate((d) => {
      if (on) d['groupBy'] = { ref: this.refChoices()[0]?.ref ?? '', subtotal: [] };
      else delete d['groupBy'];
    });
  }

  setGroupRef(ref: string): void { this.mutate((d) => { d['groupBy'].ref = ref; }); }

  toggleSubtotal(ref: string, on: boolean): void {
    this.mutate((d) => {
      const set = new Set<string>(d['groupBy'].subtotal ?? []);
      if (on) set.add(ref); else set.delete(ref);
      d['groupBy'].subtotal = [...set];
    });
  }

  toggleTotal(ref: string, on: boolean): void {
    this.mutate((d) => {
      const set = new Set<string>(d['grandTotal'] ?? []);
      if (on) set.add(ref); else set.delete(ref);
      if (set.size) d['grandTotal'] = [...set]; else delete d['grandTotal'];
    });
  }

  applyTemplate(id: string): void { this.mutate((d) => { d['style'] = templateStyle(id); }); }
  setStyle(key: string, value: unknown): void { this.mutate((d) => { d['style'] = { ...this.style(), [key]: value, template: this.style().template }; }); }
  setRowColor(i: number, value: string): void {
    this.mutate((d) => {
      const colors = [...this.style().rowColors];
      colors[i] = value.toUpperCase();
      d['style'] = { ...this.style(), rowColors: colors };
    });
  }

  save(): void {
    if (!this.canSave()) return;
    const t = structuredClone(this.draft());
    if (!this.filterOn()) delete t['filter'];
    t['fields'] = tableFieldList(t);
    const links = pruneTableLinks(t);
    if (links.length) t['links'] = links;
    else delete t['links'];
    this.saved.emit(t);
  }
}

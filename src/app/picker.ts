import { Component, computed, inject, input, output, signal } from '@angular/core';
import { EnvVar, FieldMeta, LookupMeta, nodeAt } from './model';
import { Repository } from './repository';
import { Store } from './store';
import { tr } from './i18n';

const BADGE: Record<string, string> = {
  String: 'Aa', Memo: 'Aa', Integer: '#', BigInt: '#', Decimal: '#', Double: '#', Money: '€', DateTime: 'Date',
  Picklist: 'Choix', State: 'Choix', Status: 'Choix', Boolean: 'Choix',
};
const MAX_ROWS = 80;

@Component({
  selector: 'ks-picker',
  template: `
    <div class="scrim modal">
      <div class="dlg" style="width:660px;max-width:100%" role="dialog" aria-modal="true" [attr.aria-label]="title()" (click)="$event.stopPropagation()">
        <div class="dh"><h2>{{ title() }}</h2>@if (mode() === 'env') { <p>{{ tr('Variables de l’environnement. Les secrets ne sont jamais proposés.') }}</p> } @else { <p>{{ tr('Table') }} <b>{{ entity() }}</b>{{ relPath().length ? ' · ' + tr('relation') + ' ' + relPath().join(' › ') : (path()[0] === 'user' ? ' · ' + tr('utilisateur connecté') : path()[0] === 'param' ? ' · ' + tr('paramètre') : '') }}</p> }</div>
        <div class="db">
          <label class="search"><input type="search" [placeholder]="tr('Filtrer…')" [attr.aria-label]="tr('Filtrer')" [value]="q()" (input)="q.set($any($event.target).value)" /></label>
          @if (mode() === 'env') {
            <label class="radio" style="margin:6px 0"><input type="checkbox" [checked]="sys()" (change)="sys.set($any($event.target).checked)" /> {{ tr('Afficher les variables système (msdyn_…)') }}</label>
          }
          @if (loading()) { <p class="msg">{{ tr('Chargement des métadonnées…') }}</p> }
          @if (error()) { <p class="msg err">{{ error() }}</p> }
          <div class="list">
            @if (mode() === 'fields') {
              @for (f of shownFields(); track f.name) {
                <button class="prow" [disabled]="has(f.name)" (click)="addField(f)">
                  <span class="ty">{{ badge(f.type) }}</span><span class="grow"><span>{{ f.label }}</span><span class="t2">{{ f.name }}</span></span>
                  @if (has(f.name)) { <span class="ok">{{ tr('ajouté') }}</span> }
                </button>
              }
            } @else if (mode() === 'env') {
              @for (v of shownEnvs(); track v.name) {
                <button class="prow" [disabled]="hasEnv(v.name)" (click)="addEnv(v)">
                  <span class="ty">{{ envBadge(v.type) }}</span>
                  <span class="grow"><span>{{ v.label }}</span><span class="t2">{{ v.name }} · {{ shortValue(v.value) }}</span></span>
                  @if (hasEnv(v.name)) { <span class="ok">{{ tr('ajoutée') }}</span> }
                </button>
              } @empty {
                @if (!loading()) { <p class="msg">{{ tr('Aucune variable d’environnement trouvée.') }}</p> }
              }
            } @else {
              @for (l of shownLookups(); track l.via + l.target) {
                <button class="prow" (click)="addLink(l)">
                  <span class="rel">N-1</span><span class="grow"><span>{{ l.label }}</span><span class="t2">{{ l.via }} → {{ l.target }}</span></span>
                  @if (linked(l)) { <span class="ok">{{ tr('ajoutée') }}</span> }
                </button>
              }
            }
          </div>
          @if (hidden() > 0) { <p class="more">{{ tr('+ {0} autres : tapez pour filtrer.', hidden()) }}</p> }
        </div>
        <div class="df"><button class="btn primary" (click)="closed.emit()">{{ tr('Fermer') }}</button></div>
      </div>
    </div>
  `,
})
export class Picker {
  protected readonly tr = tr;
  private readonly store = inject(Store);
  private readonly repo = inject(Repository);

  readonly mode = input.required<'fields' | 'relation' | 'env'>();
  readonly path = input.required<string[]>();
  readonly closed = output<void>();

  readonly q = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  private readonly fields = signal<FieldMeta[]>([]);
  private readonly lookups = signal<LookupMeta[]>([]);
  private readonly envs = signal<EnvVar[]>([]);
  readonly sys = signal(false);

  readonly relPath = computed(() => (this.path()[0] === 'user' ? this.path().slice(1) : this.path()[0] === 'param' ? this.path().slice(2) : this.path()));
  readonly title = computed(() => (this.mode() === 'fields' ? tr('Ajouter des champs') : this.mode() === 'env' ? tr('Ajouter des variables d’environnement') : tr('Ajouter une relation')));
  readonly entity = computed(() => this.store.entityOf(this.path()));

  constructor() {
    queueMicrotask(() => void this.load());
  }

  private async load(): Promise<void> {
    try {
      if (this.mode() === 'fields') this.fields.set(await this.repo.fields(this.entity()));
      else if (this.mode() === 'env') this.envs.set(await this.repo.envVariables());
      else this.lookups.set(await this.repo.lookups(this.entity()));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  private filtered<T>(items: T[], text: (i: T) => string): T[] {
    const q = this.q().trim().toLowerCase();
    return q ? items.filter((i) => text(i).toLowerCase().includes(q)) : items;
  }

  private readonly allFields = computed(() => this.filtered(this.fields(), (f) => `${f.label} ${f.name}`));
  private readonly allLookups = computed(() => this.filtered(this.lookups(), (l) => `${l.label} ${l.via} ${l.target}`));
  readonly shownFields = computed(() => this.allFields().slice(0, MAX_ROWS));
  readonly shownLookups = computed(() => this.allLookups().slice(0, MAX_ROWS));
  private readonly allEnvs = computed(() => this.filtered(this.envs().filter((v) => this.sys() || !v.name.toLowerCase().startsWith('msdyn_')), (v) => `${v.label} ${v.name} ${v.value}`));
  readonly shownEnvs = computed(() => this.allEnvs().slice(0, MAX_ROWS));
  readonly hidden = computed(() => (this.mode() === 'fields' ? this.allFields().length : this.mode() === 'env' ? this.allEnvs().length : this.allLookups().length) - MAX_ROWS);

  badge(type: string): string { return tr(BADGE[type] ?? 'Aa'); }

  envBadge(type: string): string { return type === 'Number' ? '#' : type === 'Boolean' ? tr('Choix') : type === 'JSON' ? '{}' : 'Aa'; }

  shortValue(v: string): string { return v.length > 60 ? v.slice(0, 57) + '…' : v || '—'; }

  hasEnv(name: string): boolean {
    return ((this.store.def()?.model?.env ?? []) as EnvVar[]).some((e) => e.name === name);
  }

  addEnv(v: EnvVar): void { this.store.addEnv(v); }

  has(name: string): boolean {
    return (nodeAt(this.store.def(), this.path())?.fields ?? []).includes(name);
  }

  linked(l: LookupMeta): boolean {
    return (nodeAt(this.store.def(), this.path())?.links ?? []).some((x: { via: string; target: string }) => x.via === l.via && x.target === l.target);
  }

  addField(f: FieldMeta): void { this.store.addField(this.path(), f.name, f.label); }

  addLink(l: LookupMeta): void {
    if (!this.linked(l)) this.store.addLink(this.path(), l.via, l.target, l.label);
  }
}

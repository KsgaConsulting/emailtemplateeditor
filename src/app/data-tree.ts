import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Icon } from './icon';
import { CTX_ITEMS, Def, EnvVar, PARAM_TYPE_LABEL, ParamDef, shortLabel, usedRefs, walkLinks } from './model';
import { Repository } from './repository';
import { Store } from './store';
import { tr } from './i18n';

interface Leaf { ref: string; label: string; used: boolean }
interface NodeVm {
  key: string;
  path: string[];
  name: string;
  tech: string;
  top: boolean;
  leaves: Leaf[];
  children: NodeVm[];
  count: number;
}
interface Group { title: string; leaves: Leaf[] }

@Component({
  selector: 'ks-data-tree',
  imports: [NgTemplateOutlet, Icon],
  template: `
    <div class="lhd"><span class="cap">{{ tr('Données') }}</span><span class="spacer"></span><button class="lnk" (click)="toggleAll()">{{ allCollapsed() ? tr('Tout développer') : tr('Tout réduire') }}</button>
      @if (store.tab() === 'editor') {
        <button class="ib" style="width:24px;height:24px;margin-left:6px" [attr.aria-label]="tr('Réduire le panneau Données')" [title]="tr('Réduire pour laisser plus de place au message')" (click)="store.setSide(null)">«</button>
      }
    </div>
    <div class="tree">
      @for (n of roots(); track n.key) {
        <ng-container *ngTemplateOutlet="nodeTpl; context: { $implicit: n }" />
      }

      @for (g of groups(); track g.title) {
        <div class="grp"><ks-i name="chev" [small]="true" /><span class="grow">{{ g.title }}</span><span class="cnt">{{ g.leaves.length }}</span></div>
        @for (l of g.leaves; track l.ref) {
          <div class="leaf"><span class="grow">{{ l.label }}</span>
            <button class="plus" [attr.aria-label]="tr('Insérer {0}', l.label)" (mousedown)="$event.preventDefault()" (click)="insert(l.ref)"><ks-i name="plus" [small]="true" /></button></div>
        }
      }

      <div class="grp"><ks-i name="chev" [small]="true" /><span class="grow">{{ tr('Paramètres') }}</span><span class="cnt">{{ params().length }}</span></div>
      @for (p of params(); track p.key) {
       @if (p.type === 'lookup') {
        <ng-container *ngTemplateOutlet="nodeTpl; context: { $implicit: paramNodes()[p.key] }" />
       } @else {
        <div class="leaf"><span class="grow">{{ p.label }}<span class="t2" style="display:block;font-size:11px">{{ tr(typeLabel(p)) }}@if (p.required) { · {{ tr('obligatoire') }} }@if (p.orphan) { · {{ tr('supprimé') }} }</span></span>
          @if (usedEnv().has('param.' + p.key)) { <span class="used">{{ tr('utilisé') }}</span> }
          <button class="plus" [attr.aria-label]="tr('Insérer {0}', p.label)" [title]="tr('Insérer le paramètre : sa valeur est saisie par l’utilisateur')" (mousedown)="$event.preventDefault()" (click)="insertParam(p)"><ks-i name="plus" [small]="true" /></button></div>
       }
      } @empty {
        <div class="leaf"><span class="t2" style="font-size:11.5px;white-space:normal">{{ tr('Aucun paramètre. Ajoutez-les dans la fiche du template, onglet « Parameters ».') }}</span></div>
      }

      <div class="grp"><ks-i name="chev" [small]="true" /><span class="grow">{{ tr('Variables d’environnement') }}</span><span class="cnt">{{ envs().length }}</span>
        <button class="btn xs soft" [title]="tr('Lire les variables d’environnement de l’organisation et les ajouter au message')" (click)="openEnv()"><ks-i name="plus" [small]="true" />{{ tr('Variables') }}</button></div>
      @for (v of envs(); track v.name) {
        <div class="leaf"><span class="grow">{{ v.label }}<span class="t2" style="display:block;font-size:11px" [title]="envValues()[v.name]">{{ shortEnv(v.name) }}</span></span>
          @if (usedEnv().has('env.' + v.name)) { <span class="used">{{ tr('utilisé') }}</span> }
          <button class="plus" [attr.aria-label]="tr('Insérer {0}', v.label)" [title]="tr('Insérer la variable : sa valeur est lue à l’envoi')" (mousedown)="$event.preventDefault()" (click)="insert('env.' + v.name)"><ks-i name="plus" [small]="true" /></button>
          <button class="plus" style="font-size:11px;font-weight:700" [attr.aria-label]="tr('Insérer la valeur actuelle de {0}', v.label)" [title]="tr('Insérer la valeur actuelle comme texte fixe')" (mousedown)="$event.preventDefault()" (click)="insertValue(v.name)">T</button></div>
      }

      @if (tables().length) {
        <div class="grp"><ks-i name="chev" [small]="true" /><span class="grow">{{ tr('Tableaux 1-N') }}</span><span class="cnt">{{ tables().length }}</span></div>
        @for (t of tables(); track t.id) {
          <div class="leaf" style="padding-left:20px"><span class="rel n">1-N</span><span class="grow">{{ t.label }}</span>
            <button class="btn xs soft" (mousedown)="$event.preventDefault()" (click)="insertTable(t.id)">{{ tr('Insérer') }}</button></div>
        }
      }
    </div>

    <ng-template #nodeTpl let-n>
      <div [class.sub]="!n.top">
        <div class="node" [class.root]="n.top">
          <button class="ib" style="width:20px;height:20px" [attr.aria-label]="tr('Réduire {0}', n.name)" (click)="toggle(n.key)">
            <ks-i [name]="isCollapsed(n.key) ? 'chevr' : 'chev'" [small]="true" /></button>
          <span class="nm">{{ n.name }}</span><span class="tech" [title]="n.tech">{{ n.tech }}</span><span class="grow"></span>
          <span class="cnt">{{ n.count }}</span>
          <button class="btn xs soft" (click)="open('fields', n.path)"><ks-i name="plus" [small]="true" />{{ tr('Champs') }}</button>
          <button class="btn xs soft" (click)="open('relation', n.path)"><ks-i name="plus" [small]="true" />{{ tr('Relation') }}</button>
        </div>
        @if (!isCollapsed(n.key)) {
          @for (l of n.leaves; track l.ref) {
            <div class="leaf"><span class="grow">{{ l.label }}</span>
              @if (l.used) { <span class="used">{{ tr('utilisé') }}</span> }
              <button class="plus" [attr.aria-label]="tr('Insérer {0}', l.label)" (mousedown)="$event.preventDefault()" (click)="insert(l.ref)"><ks-i name="plus" [small]="true" /></button></div>
          }
          @for (c of n.children; track c.key) {
            <ng-container *ngTemplateOutlet="nodeTpl; context: { $implicit: c }" />
          }
        }
      </div>
    </ng-template>
  `,
})
export class DataTree {
  protected readonly tr = tr;
  readonly store = inject(Store);
  private readonly collapsed = signal<Set<string>>(new Set());
  private readonly repo = inject(Repository);

  constructor() {
    void this.repo.envVariables().then((list) => this.envValues.set(Object.fromEntries(list.map((v) => [v.name, v.value])))).catch(() => undefined);
  }

  private readonly used = computed(() => usedRefs(this.store.def() ?? {}));

  private buildNode(d: Def, node: Def, path: string[], prefix: string, top: boolean, name: string, tech: string): NodeVm {
    const leaves: Leaf[] = (node?.fields ?? []).map((f: string) => {
      const ref = `${prefix}.${f}`;
      return { ref, label: shortLabel(d.labels?.[ref] ?? f), used: this.used().has(ref) };
    });
    const children: NodeVm[] = (node?.links ?? []).map((l: Def) =>
      this.buildNode(d, l, [...path, l.alias], l.alias, false, l.label ?? l.alias, `${l.via} → ${l.target}`),
    );
    return { key: path.join('/') || 'root', path, name, tech, top, leaves, children, count: leaves.length };
  }

  readonly roots = computed<NodeVm[]>(() => {
    const d: Def | null = this.store.def();
    if (!d?.model?.root) return [];
    const rec = this.store.record();
    const entity = rec?.entityName ?? tr('Enregistrement');
    return [
      this.buildNode(d, d.model.root, [], 'record', true, entity, entity),
      this.buildNode(d, d.model.user ?? {}, ['user'], 'user', true, tr('Utilisateur connecté'), 'systemuser'),
    ];
  });

  readonly paramNodes = computed<Record<string, NodeVm>>(() => {
    const d: Def | null = this.store.def();
    const out: Record<string, NodeVm> = {};
    if (!d) return out;
    for (const p of this.params()) {
      if (p.type !== 'lookup') continue;
      const saved = ((d.model?.params ?? []) as ParamDef[]).find((x) => x.key === p.key);
      const vm = this.buildNode(d, saved ?? p, ['param', p.key], `param.${p.key}`, true, p.label, p.lookupTable ?? '');
      const ref = `param.${p.key}`;
      vm.leaves.unshift({ ref, label: tr('Nom de l’enregistrement'), used: this.used().has(ref) });
      out[p.key] = vm;
    }
    return out;
  });

  readonly groups = computed<Group[]>(() => {
    const d: Def | null = this.store.def();
    if (!d) return [];
    const out: Group[] = [];
    for (const a of d.model?.apis ?? []) {
      const leaves = (a.output?.attributes ?? []).map((attr: Def) => {
        const ref = `${a.alias}.${attr.name}`;
        return { ref, label: d.labels?.[ref] ?? `${a.alias} › ${attr.name}`, used: false };
      });
      out.push({ title: `${a.alias} · API`, leaves });
    }
    out.push({ title: tr('Contexte'), leaves: CTX_ITEMS.map((c) => ({ ref: c.ref, label: tr(c.label), used: false })) });
    return out;
  });

  readonly envs = computed<EnvVar[]>(() => (this.store.def()?.model?.env ?? []) as EnvVar[]);
  readonly usedEnv = computed(() => this.used());

  private readonly fromTable = computed<ParamDef[]>(() => this.store.liveParams() ?? []);
  readonly params = computed<(ParamDef & { orphan?: boolean })[]>(() => {
    const live = this.fromTable();
    const gone = ((this.store.def()?.model?.params ?? []) as ParamDef[]).filter((p) => !live.some((l) => l.key === p.key)).map((p) => ({ ...p, orphan: true }));
    return [...live, ...gone];
  });
  typeLabel(p: ParamDef): string { return PARAM_TYPE_LABEL[p.type] ?? PARAM_TYPE_LABEL.text; }
  insertParam(p: ParamDef): void {
    this.store.addParam(p);
    this.insert('param.' + p.key);
  }
  readonly envValues = signal<Record<string, string>>({});

  shortEnv(name: string): string {
    const v = this.envValues()[name];
    return v === undefined ? '' : v.length > 40 ? v.slice(0, 37) + '…' : v || '—';
  }

  insertValue(name: string): void {
    const v = this.envValues()[name];
    if (v !== undefined) this.store.textInserter?.(v);
  }

  openEnv(): void { this.store.picker.set({ mode: 'env', path: [] }); }

  readonly tables = computed<{ id: string; label: string }[]>(() =>
    ((this.store.def()?.model?.tables ?? []) as Def[]).map((t) => ({ id: t.id, label: t.label ?? t.id })),
  );

  private allKeys(): string[] {
    const d = this.store.def();
    const keys: string[] = ['root', 'user'];
    walkLinks(d?.model?.root?.links, (_l, path) => keys.push(path.join('/')));
    walkLinks(d?.model?.user?.links, (_l, path) => keys.push(['user', ...path].join('/')));
    for (const p of (d?.model?.params ?? []) as ParamDef[]) {
      if (p.type !== 'lookup') continue;
      keys.push(`param/${p.key}`);
      walkLinks(p.links, (_l, path) => keys.push(['param', p.key, ...path].join('/')));
    }
    return keys;
  }

  readonly allCollapsed = computed(() => this.allKeys().every((k) => this.collapsed().has(k)));
  isCollapsed(key: string): boolean { return this.collapsed().has(key); }
  toggle(key: string): void {
    const s = new Set(this.collapsed());
    if (!s.delete(key)) s.add(key);
    this.collapsed.set(s);
  }
  toggleAll(): void { this.collapsed.set(this.allCollapsed() ? new Set() : new Set(this.allKeys())); }

  insert(ref: string): void {
    if (ref.startsWith('param.')) {
      const p = this.params().find((x) => x.key === ref.split('.')[1]);
      if (p) this.store.addParam(p);
    }
    this.store.tagInserter?.(ref);
  }
  insertTable(id: string): void { this.store.tableInserter?.(id); }
  open(mode: 'fields' | 'relation', path: string[]): void {
    if (path[0] === 'param') {
      const p = this.params().find((x) => x.key === path[1]);
      if (p) this.store.addParam(p);
    }
    this.store.picker.set({ mode, path });
  }
}

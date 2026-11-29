import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Def, ParamDef, catalog, paramKind } from './model';
import { Repository } from './repository';
import { Resolved, RuleEditor, RuleGroupVm, RuleState, resolveField } from './rule-editor';
import { Store } from './store';
import { tr } from './i18n';

export interface ConditionResult {
  group: { logic: string; rules: Def[] };
  valueLabels: Record<string, Record<string, string>>;
}

const KIND_OF_API: Record<string, Resolved['kind']> = {
  integer: 'number', int: 'number', decimal: 'number', double: 'number', float: 'number', money: 'money', boolean: 'boolean', bool: 'boolean', datetime: 'date', date: 'date',
};

export async function resolveRef(def: Def | null, recordEntity: string, repo: Repository, ref: string): Promise<Resolved> {
  if (!def) return { kind: 'text', options: [] };
  const [prefix, ...rest] = ref.split('.');
  const attr = rest.join('.');
  if (prefix === 'param') {
    const [key, ...fieldPath] = rest;
    const prm = ((def.model?.params ?? []) as ParamDef[]).find((x) => x.key === key);
    if (!prm) return { kind: 'text', options: [] };
    if (fieldPath.length) return prm.lookupTable ? resolveField(repo, prm.lookupTable, fieldPath.join('.')) : { kind: 'text', options: [] };
    const kind = paramKind(prm.type);
    return { kind, options: kind === 'choice' ? prm.choices ?? [] : [] };
  }
  const api = (def.model?.apis ?? []).find((a: Def) => String(a.alias).toLowerCase() === prefix.toLowerCase());
  if (api) return { kind: KIND_OF_API[String(api.output?.attributes?.find((a: Def) => a.name === attr)?.type ?? '').toLowerCase()] ?? 'text', options: [] };
  let entity = '';
  if (prefix === 'record') entity = recordEntity;
  else if (prefix === 'user') entity = 'systemuser';
  else {
    const walk = (links: Def[] | undefined) => {
      for (const l of links ?? []) {
        if (String(l.alias).toLowerCase() === prefix.toLowerCase()) entity = l.target;
        walk(l.links);
      }
    };
    walk(def.model?.root?.links);
    walk(def.model?.user?.links);
    for (const prm of (def.model?.params ?? []) as ParamDef[]) walk(prm.links);
  }
  return entity ? resolveField(repo, entity, attr) : { kind: 'text', options: [] };
}

@Component({
  selector: 'ks-condition-dialog',
  imports: [RuleEditor],
  template: `
    <div class="scrim modal">
      <div class="dlg" style="width:820px;max-width:100%" role="dialog" aria-modal="true" [attr.aria-label]="tr('Condition Si / Sinon')" (click)="$event.stopPropagation()">
        <div class="dh">
          <h2>{{ elseIf() ? tr('Condition SINON SI') : tr('Condition Si / Sinon') }}</h2>
          <p>{{ elseIf() ? tr('Cette branche s’affiche si les branches précédentes sont fausses et que ses règles sont vraies.') : tr('Affichez un morceau de message seulement quand les règles sont vraies.') }}</p>
        </div>
        <div class="db">
          <ks-rule-editor [groups]="groups()" [tables]="tables()" [resolve]="resolve" [initial]="initial()" (changed)="state.set($event)" />
        </div>
        <div class="df">
          <button class="btn" (click)="closed.emit()">{{ tr('Annuler') }}</button>
          <button class="btn primary" [disabled]="!state()?.valid" (click)="confirm()">{{ editing() ? tr('Enregistrer la condition') : elseIf() ? tr('Ajouter la branche') : tr('Insérer la condition') }}</button>
        </div>
      </div>
    </div>
  `,
})
export class ConditionDialog {
  protected readonly tr = tr;
  private readonly store = inject(Store);
  private readonly repo = inject(Repository);

  readonly initial = input<Def | null>(null);
  readonly editing = input(false);
  readonly elseIf = input(false);
  readonly saved = output<ConditionResult>();
  readonly closed = output<void>();
  readonly state = signal<RuleState | null>(null);

  readonly groups = computed<RuleGroupVm[]>(() => {
    const map = new Map<string, { ref: string; label: string }[]>();
    for (const c of catalog(this.store.def() ?? {}).filter((x) => !x.ref.startsWith('ctx.'))) map.set(c.group, [...(map.get(c.group) ?? []), { ref: c.ref, label: c.label }]);
    return Array.from(map, ([name, items]) => ({ name, items }));
  });
  readonly tables = computed(() => ((this.store.def()?.model?.tables ?? []) as Def[]).map((t) => ({ id: t.id, label: `${t.label ?? t.id} (lignes)` })));

  readonly resolve = (ref: string): Promise<Resolved> => resolveRef(this.store.def(), this.store.record()?.entityName ?? '', this.repo, ref);

  confirm(): void {
    const s = this.state();
    if (s?.valid) this.saved.emit({ group: s.group, valueLabels: s.valueLabels });
  }
}

import { Component, computed, effect, input, output, signal } from '@angular/core';
import { Def, FieldMeta, OptionMeta } from './model';
import { Repository } from './repository';
import { tr } from './i18n';

export type Kind = 'text' | 'number' | 'money' | 'date' | 'choice' | 'boolean' | 'table';
type Mode = 'none' | 'select' | 'multi' | 'date' | 'number' | 'text';
interface Row { target: string; op: string; value: string; kind: Kind; options: OptionMeta[] }

export interface RuleGroupVm { name: string; items: { ref: string; label: string }[] }
export interface Resolved { kind: Kind; options: OptionMeta[] }

export interface RuleState {
  group: { logic: string; rules: Def[] };
  valueLabels: Record<string, Record<string, string>>;
  valid: boolean;
  advanced: boolean;
}

const OP_LABEL: Record<string, string> = {
  eq: 'est égal à', ne: 'est différent de', gt: 'est supérieur à', ge: 'est supérieur ou égal à', lt: 'est inférieur à', le: 'est inférieur ou égal à',
  contains: 'contient', notContains: 'ne contient pas', startsWith: 'commence par', in: 'est dans la liste', notIn: 'n’est pas dans la liste',
  null: 'est vide', notNull: 'n’est pas vide', hasRows: 'a au moins une ligne', noRows: 'n’a aucune ligne',
};
const OP_BY_KIND: Record<string, Record<string, string>> = {
  choice: { eq: 'est', ne: 'n’est pas', in: 'est l’un de', notIn: 'n’est aucun de' },
  boolean: { eq: 'est', ne: 'n’est pas' },
  date: { eq: 'est le', ne: 'n’est pas le', gt: 'est après', ge: 'est le ou après', lt: 'est avant', le: 'est le ou avant' },
};
const TEXT_OPS = ['eq', 'ne', 'contains', 'notContains', 'startsWith', 'in', 'notIn', 'null', 'notNull'];
const OPS: Record<Kind, string[]> = {
  text: TEXT_OPS,
  number: ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'in', 'notIn', 'null', 'notNull'],
  money: ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'null', 'notNull'],
  date: ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'null', 'notNull'],
  choice: ['in', 'notIn', 'eq', 'ne', 'null', 'notNull'],
  boolean: ['eq', 'ne', 'null', 'notNull'],
  table: ['hasRows', 'noRows'],
};
const KIND_OF_TYPE: Record<string, Kind> = {
  Integer: 'number', BigInt: 'number', Decimal: 'number', Double: 'number', Money: 'money', DateTime: 'date',
  Picklist: 'choice', State: 'choice', Status: 'choice', Boolean: 'boolean',
};

export function kindOfType(type: string): Kind {
  return KIND_OF_TYPE[type] ?? 'text';
}

export async function resolveField(repo: Repository, entity: string, attribute: string): Promise<Resolved> {
  try {
    const meta = (await repo.fields(entity)).find((f: FieldMeta) => f.name === attribute);
    if (!meta) return { kind: 'text', options: [] };
    const kind = kindOfType(meta.type);
    return { kind, options: kind === 'choice' || kind === 'boolean' ? await repo.options(entity, attribute, meta.type) : [] };
  } catch {
    return { kind: 'text', options: [] };
  }
}

function coerce(op: string, text: string): unknown {
  const one = (s: string): unknown => {
    const t = s.trim();
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t === 'true' ? true : t === 'false' ? false : t;
  };
  return op === 'in' || op === 'notIn' ? text.split(',').map(one).filter((v) => v !== '') : one(text);
}

@Component({
  selector: 'ks-rule-editor',
  template: `
    @if (advanced()) {
      <p class="errbox">{{ tr('Ces règles sont avancées (groupes imbriqués ou comparaison à une autre donnée) : l’éditeur ne sait pas encore les modifier. Modifiez-les dans l’onglet « Document ».') }}</p>
    } @else {
      <div style="display:flex;align-items:center;gap:8px">
        <strong>{{ lead() }}</strong>
        <select class="sel lg" [attr.aria-label]="tr('Combinaison des règles')" (change)="logic.set($any($event.target).value)">
          <option value="and" [selected]="logic() === 'and'">{{ tr('toutes') }}</option>
          <option value="or" [selected]="logic() === 'or'">{{ tr('au moins une') }}</option>
        </select>
        <span style="color:#38415a">{{ tr('des règles sont vraies') }}</span>
      </div>

      @for (r of rows(); track $index; let i = $index) {
        <div style="display:flex;align-items:center;gap:8px;margin-top:8px">
          <select class="sel lg" style="width:260px" [attr.aria-label]="tr('Donnée de la règle {0}', (i + 1))" (change)="setTarget(i, $any($event.target).value)">
            @for (g of groups(); track g.name) {
              <optgroup [label]="tr(g.name)">
                @for (c of g.items; track c.ref) { <option [value]="c.ref" [selected]="c.ref === r.target">{{ c.label }}</option> }
              </optgroup>
            }
            @if (tables().length) {
              <optgroup [label]="tr('Tableaux 1-N')">
                @for (t of tables(); track t.id) { <option [value]="'table:' + t.id" [selected]="'table:' + t.id === r.target">{{ t.label }}</option> }
              </optgroup>
            }
          </select>
          <select class="sel lg" style="width:190px" [attr.aria-label]="tr('Opérateur de la règle {0}', (i + 1))" (change)="setOp(i, $any($event.target).value)">
            @for (o of operators(r); track o.op) { <option [value]="o.op" [selected]="o.op === r.op">{{ tr(o.label) }}</option> }
          </select>
          <span style="flex:1;min-width:0;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            @switch (mode(r)) {
              @case ('select') {
                <select class="sel lg" style="flex:1" [attr.aria-label]="tr('Valeur de la règle {0}', (i + 1))" (change)="setValue(i, $any($event.target).value)">
                  <option value="" [selected]="r.value === ''">{{ tr('Choisir…') }}</option>
                  @for (o of r.options; track o.value) { <option [value]="o.value" [selected]="o.value === r.value">{{ o.label }}</option> }
                </select>
              }
              @case ('multi') {
                @for (o of r.options; track o.value) {
                  <label class="radio"><input type="checkbox" [checked]="isOn(r, o.value)" (change)="toggle(i, o.value, $any($event.target).checked)" /> {{ o.label }}</label>
                }
              }
              @case ('date') { <input class="inp" style="flex:1" type="date" [attr.aria-label]="tr('Valeur de la règle {0}', (i + 1))" [value]="r.value" (input)="setValue(i, $any($event.target).value)" /> }
              @case ('number') { <input class="inp" style="flex:1" type="number" step="any" [placeholder]="tr('valeur')" [attr.aria-label]="tr('Valeur de la règle {0}', (i + 1))" [value]="r.value" (input)="setValue(i, $any($event.target).value)" /> }
              @case ('text') {
                <input class="inp" style="flex:1" type="text" [placeholder]="r.op === 'in' || r.op === 'notIn' ? tr('valeurs séparées par des virgules') : tr('valeur')" [attr.aria-label]="tr('Valeur de la règle {0}', (i + 1))" [value]="r.value" (input)="setValue(i, $any($event.target).value)" />
              }
            }
          </span>
          <button class="mini" [attr.aria-label]="tr('Supprimer la règle {0}', (i + 1))" [disabled]="rows().length < 2" (click)="remove(i)">×</button>
        </div>
      }
      <div style="margin-top:8px"><button class="btn sm" style="font-weight:500" (click)="add()">{{ tr('+ Règle') }}</button></div>
      <span class="hint" style="display:block;margin-top:8px">{{ tr('Une comparaison avec une donnée vide est fausse, sauf « est vide », « n’est pas » et « est différent de ».') }}</span>
    }
  `,
})
export class RuleEditor {
  protected readonly tr = tr;
  readonly groups = input.required<RuleGroupVm[]>();
  readonly tables = input<{ id: string; label: string }[]>([]);
  readonly resolve = input.required<(ref: string) => Promise<Resolved>>();
  readonly initial = input<Def | null>(null);
  readonly lead = input('Afficher si');
  readonly changed = output<RuleState>();

  readonly logic = signal('and');
  readonly rows = signal<Row[]>([]);
  readonly advanced = signal(false);

  private readonly firstRef = computed(() => this.groups()[0]?.items[0]?.ref ?? '');

  readonly state = computed<RuleState>(() => {
    const rows = this.rows();
    const valid = !this.advanced() && rows.length > 0 && rows.every((r) => r.target !== '' && (!this.needsValue(r) || r.value.trim() !== ''));
    const rules = rows.map((r) => {
      if (r.target.startsWith('table:')) return { table: r.target.slice(6), op: r.op };
      const rule: Def = { ref: r.target, op: r.op };
      if (this.needsValue(r)) rule['value'] = coerce(r.op, r.value);
      return rule;
    });
    const valueLabels = Object.fromEntries(
      rows.filter((r) => !r.target.startsWith('table:') && r.options.length).map((r) => [r.target, Object.fromEntries(r.options.map((o) => [o.value, o.label]))]),
    );
    return { group: { logic: this.logic(), rules }, valueLabels, valid, advanced: this.advanced() };
  });

  constructor() {
    effect(() => this.changed.emit(this.state()));
    queueMicrotask(() => this.init());
  }

  private init(): void {
    const g = this.initial();
    const rules: Def[] = g?.rules ?? [];
    if (!rules.length) {
      this.rows.set([this.newRow()]);
      void this.resolveKind(0);
      return;
    }
    this.logic.set(g?.logic === 'or' ? 'or' : 'and');
    if (rules.some((r) => 'rules' in r || r.valueRef)) {
      this.advanced.set(true);
      return;
    }
    this.rows.set(
      rules.map((r) =>
        'table' in r
          ? { target: `table:${r.table}`, op: r.op, value: '', kind: 'table' as Kind, options: [] }
          : { target: r.ref, op: r.op, value: Array.isArray(r.value) ? r.value.join(', ') : r.value == null ? '' : String(r.value), kind: 'text' as Kind, options: [] },
      ),
    );
    this.rows().forEach((_r, i) => void this.resolveKind(i, true));
  }

  private newRow(): Row {
    return { target: this.firstRef(), op: 'eq', value: '', kind: 'text', options: [] };
  }

  private async resolveKind(index: number, keepOp = false): Promise<void> {
    const row = this.rows()[index];
    if (!row || row.target.startsWith('table:') || !row.target) return;
    const target = row.target;
    const { kind, options } = await this.resolve()(target).catch(() => ({ kind: 'text' as Kind, options: [] as OptionMeta[] }));
    this.rows.update((rows) =>
      rows.map((r, i) => {
        if (i !== index || r.target !== target) return r;
        const next = { ...r, kind, options };
        if (!keepOp) {
          next.op = OPS[kind][0];
          next.value = '';
        }
        return next;
      }),
    );
  }

  operators(r: Row): { op: string; label: string }[] {
    const ops = OPS[r.kind].includes(r.op) ? OPS[r.kind] : [r.op, ...OPS[r.kind]];
    return ops.map((op) => ({ op, label: OP_BY_KIND[r.kind]?.[op] ?? OP_LABEL[op] ?? op }));
  }

  needsValue(r: Row): boolean {
    return r.kind !== 'table' && !r.target.startsWith('table:') && r.op !== 'null' && r.op !== 'notNull';
  }

  mode(r: Row): Mode {
    if (!this.needsValue(r)) return 'none';
    const list = r.op === 'in' || r.op === 'notIn';
    if (r.kind === 'choice' && r.options.length) return list ? 'multi' : 'select';
    if (r.kind === 'boolean') return 'select';
    if (r.kind === 'date' && !list) return 'date';
    if ((r.kind === 'number' || r.kind === 'money') && !list) return 'number';
    return 'text';
  }

  isOn(r: Row, value: string): boolean {
    return r.value.split(',').map((s) => s.trim()).includes(value);
  }

  private patch(i: number, fn: (r: Row) => Row): void {
    this.rows.update((rows) => rows.map((r, k) => (k === i ? fn(r) : r)));
  }

  setTarget(i: number, target: string): void {
    const isTable = target.startsWith('table:');
    this.patch(i, (r) => ({ ...r, target, kind: isTable ? 'table' : 'text', options: [], op: isTable ? 'hasRows' : 'eq', value: '' }));
    void this.resolveKind(i);
  }

  setOp(i: number, op: string): void {
    this.patch(i, (r) => {
      const was = r.op === 'in' || r.op === 'notIn';
      const now = op === 'in' || op === 'notIn';
      return { ...r, op, value: was && !now ? (r.value.split(',')[0]?.trim() ?? '') : r.value };
    });
  }

  setValue(i: number, value: string): void { this.patch(i, (r) => ({ ...r, value })); }

  toggle(i: number, value: string, on: boolean): void {
    this.patch(i, (r) => {
      const set = new Set(r.value.split(',').map((s) => s.trim()).filter(Boolean));
      if (on) set.add(value); else set.delete(value);
      return { ...r, value: r.options.filter((o) => set.has(o.value)).map((o) => o.value).join(', ') };
    });
  }

  add(): void {
    this.rows.update((rows) => [...rows, this.newRow()]);
    void this.resolveKind(this.rows().length - 1);
  }

  remove(i: number): void { this.rows.update((rows) => rows.filter((_r, k) => k !== i)); }
}

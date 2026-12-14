import { Def } from './model';


export interface TableStyle {
  template: string;
  accent: string;
  rows: 'alternate' | 'plain' | 'byGroup';
  rowColors: [string, string];
  coloredHeader: boolean;
  borders: boolean;
  boldFirstColumn: boolean;
}

const tpl = (id: string, label: string, accent: string, band: string, extra: Partial<TableStyle> = {}) => ({
  id,
  label,
  style: { template: id, accent, rows: 'alternate', rowColors: ['#FFFFFF', band], coloredHeader: true, borders: true, boldFirstColumn: false, ...extra } as TableStyle,
});

export const TABLE_TEMPLATES = [
  tpl('grid-blue', 'Grille bleue', '#2748C9', '#EEF3FF'),
  tpl('grid-green', 'Grille verte', '#1F7A4D', '#EAF6EF'),
  tpl('grid-orange', 'Grille orange', '#C2410C', '#FFF1E6'),
  tpl('grid-purple', 'Grille violette', '#6D3FC4', '#F3EEFC'),
  tpl('grid-gray', 'Grille grise', '#37405A', '#F1F3F8'),
  tpl('list-light', 'Liste claire', '#2748C9', '#F6F8FB', { coloredHeader: false, borders: false, boldFirstColumn: true }),
  tpl('plain', 'Simple', '#2748C9', '#FFFFFF', { coloredHeader: false, rows: 'plain' }),
  tpl('by-group', 'Bandes par groupe', '#2748C9', '#EEF3FF', { rows: 'byGroup' }),
];

export function templateStyle(id: string): TableStyle {
  const t = TABLE_TEMPLATES.find((x) => x.id === id) ?? TABLE_TEMPLATES[0];
  return { ...t.style, rowColors: [...t.style.rowColors] as [string, string] };
}

function ruleRowRefs(node: Def, out: Set<string>): void {
  if (!node) return;
  if (Array.isArray(node.rules)) node.rules.forEach((r: Def) => ruleRowRefs(r, out));
  else {
    if (node.ref) out.add(node.ref);
    if (node.valueRef) out.add(node.valueRef);
  }
}

export function tableRefs(t: Def): Set<string> {
  const refs = new Set<string>();
  (t.columns ?? []).forEach((c: Def) => refs.add(c.ref));
  (t.sort ?? []).forEach((s: Def) => refs.add(s.ref));
  (t.grandTotal ?? []).forEach((r: string) => refs.add(r));
  if (t.groupBy) {
    refs.add(t.groupBy.ref);
    (t.groupBy.subtotal ?? []).forEach((r: string) => refs.add(r));
  }
  ruleRowRefs(t.filter, refs);
  return refs;
}

export function tableFieldList(t: Def): string[] {
  const names: string[] = [];
  for (const r of tableRefs(t)) {
    const p = String(r).split('.');
    if (p.length === 2 && p[0].toLowerCase() === 'row' && !names.includes(p[1])) names.push(p[1]);
  }
  return names;
}

export function pruneTableLinks(t: Def): Def[] {
  const refs = [...tableRefs(t)].map((r) => String(r).split('.'));
  const walk = (links: Def[] | undefined): Def[] => {
    const out: Def[] = [];
    for (const l of links ?? []) {
      const fields = [...new Set(refs.filter((p) => p.length === 3 && p[0].toLowerCase() === 'row' && p[1].toLowerCase() === String(l.alias).toLowerCase()).map((p) => p[2]))];
      const nested = walk(l.links);
      if (fields.length || nested.length) out.push({ alias: l.alias, label: l.label, via: l.via, target: l.target, fields, ...(nested.length ? { links: nested } : {}) });
    }
    return out;
  };
  return walk(t.links);
}

export function uniqueTableId(def: Def, entity: string): string {
  const taken = new Set<string>(((def?.model?.tables ?? []) as Def[]).map((t) => String(t.id).toLowerCase()));
  const base = (entity.replace(/[^a-z0-9]+/gi, '').toLowerCase() || 'table').slice(0, 28);
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}${i}`;
  return id;
}

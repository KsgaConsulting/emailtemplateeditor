import { Def, ParamDef, TestData } from './model';
import { paramCell, paramIssues, paramMissing } from './params';
import { Rendered, renderMessage } from './test-engine';
import { tr } from './i18n';

export function paramBlockers(params: ParamDef[], values: Record<string, string>): string[] {
  const out: string[] = [];
  for (const p of params) {
    const v = values[p.key];
    if (paramMissing(p, v)) out.push(tr('{0} est obligatoire', p.label));
    else out.push(...paramIssues(p, v));
  }
  return out;
}

export function composeMessage(def: Def, data: TestData, params: ParamDef[], values: Record<string, string>): Rendered {
  const cells = new Map(data.cells);
  const warnings = [...data.warnings];
  const culture = def.settings?.format?.culture as string | undefined;
  for (const p of params) {
    const v = values[p.key];
    warnings.push(...paramIssues(p, v));
    const key = `param.${p.key}`.toLowerCase();
    if (p.type === 'lookup') {
      if (!(v ?? '').trim()) for (const k of [...cells.keys()]) if (k === key || k.startsWith(`${key}.`)) cells.delete(k);
      continue;
    }
    const c = paramCell(p, v, culture);
    if (c) cells.set(key, c);
    else cells.delete(key);
  }
  return renderMessage(def, { ...data, cells, warnings });
}

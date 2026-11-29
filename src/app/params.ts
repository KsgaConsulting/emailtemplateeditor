import { Cell, ParamDef } from './model';
import { tr } from './i18n';

export function paramCell(p: ParamDef, value: string | undefined, culture?: string): Cell | undefined {
  const v = (value ?? '').trim();
  if (!v) return undefined;
  const locale = culture || undefined;
  switch (p.type) {
    case 'int':
    case 'decimal':
    case 'float':
    case 'money': {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) ? { raw: n, text: new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(n) } : { raw: v };
    }
    case 'date': {
      if (p.withTime) {
        const d = new Date(v);
        return Number.isNaN(d.getTime()) ? { raw: v } : { raw: d.toISOString(), text: new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(d) };
      }
      const d = new Date(v + 'T00:00:00');
      return Number.isNaN(d.getTime()) ? { raw: v } : { raw: v + 'T00:00:00Z', text: new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(d) };
    }
    case 'choice': {
      const o = (p.choices ?? []).find((c) => c.value === v);
      return { raw: v, text: o?.label ?? v };
    }
    case 'choices': {
      const values = v.split(';').filter(Boolean);
      return { raw: values.join(';'), text: values.map((x) => (p.choices ?? []).find((c) => c.value === x)?.label ?? x).join(', ') };
    }
    default:
      return { raw: v };
  }
}

export function paramRules(p: ParamDef): string[] {
  const out: string[] = [];
  if (p.type === 'int' || p.type === 'decimal' || p.type === 'float' || p.type === 'money') {
    if (p.min !== undefined && p.max !== undefined) out.push(tr('La valeur doit être comprise entre {0} et {1}.', p.min, p.max));
    else if (p.min !== undefined) out.push(tr('La valeur doit être supérieure ou égale à {0}.', p.min));
    else if (p.max !== undefined) out.push(tr('La valeur doit être inférieure ou égale à {0}.', p.max));
  }
  if (p.type === 'date') {
    if (p.datePolicy === 'fromToday') out.push(tr('La date doit être aujourd’hui ou après.'));
    if (p.datePolicy === 'afterToday') out.push(tr('La date doit être après aujourd’hui.'));
    if (p.datePolicy === 'untilToday') out.push(tr('La date doit être aujourd’hui ou avant.'));
    if (p.datePolicy === 'beforeToday') out.push(tr('La date doit être avant aujourd’hui.'));
  }
  return out;
}

export function paramMissing(p: ParamDef, value: string | undefined): boolean {
  return p.required && !(value ?? '').trim();
}

const pad = (n: number): string => String(n).padStart(2, '0');
const day = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (n: number): Date => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

export function dateBounds(p: ParamDef): { min?: string; max?: string } {
  const t = p.withTime;
  switch (p.datePolicy) {
    case 'fromToday': return { min: t ? `${day(addDays(0))}T00:00` : day(addDays(0)) };
    case 'afterToday': return { min: t ? `${day(addDays(1))}T00:00` : day(addDays(1)) };
    case 'untilToday': return { max: t ? `${day(addDays(0))}T23:59` : day(addDays(0)) };
    case 'beforeToday': return { max: t ? `${day(addDays(-1))}T23:59` : day(addDays(-1)) };
    default: return {};
  }
}

export function paramIssues(p: ParamDef, value: string | undefined): string[] {
  const v = (value ?? '').trim();
  if (!v) return p.required ? [tr('Paramètre obligatoire non renseigné : {0}', p.label)] : [];
  const out: string[] = [];
  if (p.type === 'int' || p.type === 'decimal' || p.type === 'float' || p.type === 'money') {
    const n = Number(v.replace(',', '.'));
    if (Number.isFinite(n)) {
      if (p.min !== undefined && n < p.min) out.push(tr('{0} : la valeur doit être supérieure ou égale à {1}.', p.label, p.min));
      if (p.max !== undefined && n > p.max) out.push(tr('{0} : la valeur doit être inférieure ou égale à {1}.', p.label, p.max));
    }
  }
  if (p.type === 'date' && p.datePolicy) {
    const b = dateBounds(p);
    if ((b.min && v < b.min) || (b.max && v > b.max)) out.push(tr('{0} : date non autorisée.', p.label));
  }
  return out;
}

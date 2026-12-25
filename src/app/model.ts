import { tr } from './i18n';
export type Def = any;

export interface RecordInfo {
  id: string;
  name: string;
  entityName: string;
  categories: string[];
}

export interface CatItem {
  ref: string;
  label: string;
  group: string;
}

export interface FieldMeta {
  name: string;
  label: string;
  type: string;
}

export interface LookupMeta {
  via: string;
  label: string;
  target: string;
  logical?: boolean;
}

export const CTX_ITEMS: CatItem[] = [
  { ref: 'ctx.recordUrl', label: 'Lien vers l’enregistrement', group: 'Contexte' },
  { ref: 'ctx.orgUrl', label: 'Adresse de l’organisation', group: 'Contexte' },
  { ref: 'ctx.today', label: 'Date du jour', group: 'Contexte' },
];
const CTX_VALID = new Set(['recordurl', 'orgurl', 'today', 'now']);

export interface EnvVar {
  name: string;
  label: string;
  type: string;
  value: string;
}

export type ParamType = 'text' | 'email' | 'url' | 'phone' | 'int' | 'decimal' | 'float' | 'money' | 'date' | 'choice' | 'choices' | 'lookup';
const PARAM_TYPE_BY_VALUE: Record<number, ParamType> = {
  543210000: 'text', 543210002: 'email', 543210003: 'url', 543210004: 'phone', 543210005: 'int', 543210006: 'decimal', 543210007: 'float',
  543210008: 'money', 543210009: 'date', 543210012: 'choice', 543210013: 'choices', 543210014: 'lookup',
};
export const PARAM_TYPE_LABEL: Record<ParamType, string> = {
  text: 'Texte', email: 'E-mail', url: 'Adresse web', phone: 'Téléphone', int: 'Nombre entier', decimal: 'Nombre décimal', float: 'Nombre flottant',
  money: 'Montant', date: 'Date', choice: 'Choix', choices: 'Choix multiples', lookup: 'Recherche (table)',
};

export type DatePolicy = 'any' | 'fromToday' | 'afterToday' | 'untilToday' | 'beforeToday';
const DATE_POLICY: DatePolicy[] = ['any', 'fromToday', 'afterToday', 'untilToday', 'beforeToday'];

export interface ParamDef {
  key: string;
  label: string;
  type: ParamType;
  required: boolean;
  choices?: OptionMeta[];
  lines?: number;
  min?: number;
  max?: number;
  withTime?: boolean;
  datePolicy?: DatePolicy;
  lookupTable?: string;
  lookupViewId?: string;
  maxRecords?: number;
  fields?: string[];
  links?: Def[];
  hint?: string;
}

export function paramType(value: unknown): ParamType {
  return PARAM_TYPE_BY_VALUE[Number(value)] ?? 'text';
}

export function datePolicy(value: unknown): DatePolicy {
  return DATE_POLICY[Number(value) - 543210000] ?? 'any';
}

export function parseChoices(text: string | null | undefined): OptionMeta[] {
  return String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf('|');
    return i > 0 ? { value: l.slice(0, i).trim(), label: l.slice(i + 1).trim() } : { value: l, label: l };
  });
}

export function paramKind(t: ParamType): 'text' | 'number' | 'money' | 'date' | 'choice' {
  switch (t) {
    case 'int': case 'decimal': case 'float': return 'number';
    case 'money': return 'money';
    case 'date': return 'date';
    case 'choice': return 'choice';
    default: return 'text';
  }
}

export function paramSnapshot(p: ParamDef, from?: ParamDef): ParamDef {
  const copy: ParamDef = { key: p.key, label: p.label, type: p.type, required: p.required };
  for (const k of ['choices', 'lines', 'min', 'max', 'withTime', 'datePolicy', 'lookupTable', 'lookupViewId', 'maxRecords'] as const) {
    const v = p[k];
    if (v !== undefined && v !== null && !(Array.isArray(v) && !v.length)) (copy as unknown as Record<string, unknown>)[k] = v;
  }
  if (from?.fields) copy.fields = from.fields;
  if (from?.links) copy.links = from.links;
  return copy;
}

export function lookupParam(def: Def, key: string): ParamDef | undefined {
  return ((def?.model?.params ?? []) as ParamDef[]).find((x) => x.key === key && x.type === 'lookup');
}

export type TemplateMode = 'create' | 'check' | 'send';
const TEMPLATE_MODE_BY_VALUE: Record<number, TemplateMode> = { 543210000: 'create', 543210001: 'check', 543210002: 'send' };
export function templateMode(value: unknown): TemplateMode {
  return TEMPLATE_MODE_BY_VALUE[Number(value)] ?? 'check';
}

export interface TemplateInfo {
  id: string;
  name: string;
  categories: string[];
  category: string;
  order: number | null;
  description: string;
  mode: TemplateMode;
}

export interface Launch {
  mode: 'selector';
  entity: string;
  id: string;
  categories: string[];
  templateId?: string;
  params: Record<string, string>;
  action?: 'open' | 'send';
}

export type Delivery = 'crm' | 'link' | 'graph' | 'both';
export type SignIn = 'sso' | 'popup';
export type SelectorStyle = 'advanced' | 'simple';

export interface AppSettings {
  delivery: Delivery;
  graphSignIn: SignIn;
  selector: SelectorStyle;
  graphClientId: string;
  graphTenantId: string;
  allowSend: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = { delivery: 'crm', graphSignIn: 'sso', selector: 'advanced', graphClientId: '', graphTenantId: 'organizations', allowSend: false };

export interface ButtonInfo {
  id: string;
  table: string;
  appId: string;
  appName: string;
  label: string;
  title: string;
  subtitle: string;
  categories: string[];
  icon: string;
  sequence: number;
  ruleWebResource: string;
  ruleFunction: string;
  templateId?: string;
  action?: ButtonAction;
}
export type ButtonAction = 'select' | 'open' | 'send';
export type ButtonSpec = Pick<ButtonInfo, 'table' | 'appId' | 'label' | 'categories' | 'icon'> & {
  sequence?: number;
  title?: string;
  subtitle?: string;
  ruleWebResource?: string;
  ruleFunction?: string;
  templateId?: string;
  action?: ButtonAction;
};
export interface ImageResource { name: string; managed: boolean }
export interface CommandInfo { id: string; label: string; sequence: number; ours: boolean; icon?: string }
export interface AppInfo { id: string; name: string }
export interface TableInfo { name: string; label: string; custom: boolean }

export const BUTTON_ICONS: { file: string; label: string }[] = [
  { file: 'ksga_EmailTemplateMailIcon.svg', label: 'E-mail' },
  { file: 'ksga_EmailTemplateIconSend.svg', label: 'Envoi' },
  { file: 'ksga_EmailTemplateIconMegaphone.svg', label: 'Annonce' },
  { file: 'ksga_EmailTemplateIconBell.svg', label: 'Rappel' },
  { file: 'ksga_EmailTemplateIconCalendar.svg', label: 'Rendez-vous' },
  { file: 'ksga_EmailTemplateIconUser.svg', label: 'Contact' },
  { file: 'ksga_EmailTemplateIconStar.svg', label: 'Qualité' },
  { file: 'ksga_EmailTemplateIconDocument.svg', label: 'Document' },
  { file: 'ksga_EmailTemplateIconPhone.svg', label: 'Appel' },
  { file: 'ksga_EmailTemplateIconChat.svg', label: 'Message' },
  { file: 'ksga_EmailTemplateIconHeart.svg', label: 'Remerciement' },
  { file: 'ksga_EmailTemplateIconGift.svg', label: 'Cadeau' },
  { file: 'ksga_EmailTemplateIconFlag.svg', label: 'Drapeau' },
  { file: 'ksga_EmailTemplateIconRocket.svg', label: 'Lancement' },
  { file: 'ksga_EmailTemplateIconTarget.svg', label: 'Objectif' },
  { file: 'ksga_EmailTemplateIconHelp.svg', label: 'Aide' },
  { file: 'ksga_EmailTemplateIconGlobe.svg', label: 'Web' },
  { file: 'ksga_EmailTemplateIconTag.svg', label: 'Étiquette' },
  { file: 'ksga_EmailTemplateIconMoney.svg', label: 'Facture' },
  { file: 'ksga_EmailTemplateIconChart.svg', label: 'Rapport' },
  { file: 'ksga_EmailTemplateIconCheck.svg', label: 'Validé' },
  { file: 'ksga_EmailTemplateIconBriefcase.svg', label: 'Affaire' },
];

export interface DraftEmail {
  subject: string;
  html: string;
  to: string[];
  cc: string[];
  bcc: string[];
  regarding: { entity: string; id: string };
}

export interface RelationMeta {
  entity: string;
  lookup: string;
  schemaName: string;
}

export interface OptionMeta {
  value: string;
  label: string;
}

export const OP_TEXT: Record<string, string> = {
  eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤',
  contains: 'contient', notContains: 'ne contient pas', startsWith: 'commence par',
  in: 'est dans', notIn: 'n’est pas dans',
  null: 'est vide', notNull: 'n’est pas vide', hasRows: 'a au moins une ligne', noRows: 'n’a aucune ligne',
};

export function emptyDefinition(): Def {
  return { schemaVersion: 1, language: 1036, status: 'draft', model: { root: { fields: [] } }, subject: [], body: '' };
}

export function shortLabel(label: string): string {
  const i = label.lastIndexOf(' › ');
  return i >= 0 ? label.slice(i + 3) : label;
}

export function esc(s: unknown): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function walkLinks(links: Def[] | undefined, cb: (link: Def, path: string[]) => void, parent: string[] = []): void {
  for (const l of links ?? []) {
    const path = [...parent, l.alias];
    cb(l, path);
    walkLinks(l.links, cb, path);
  }
}

export function refPrefix(path: string[]): string {
  if (path[0] === 'param' && path.length === 2) return `param.${path[1]}`;
  return path.length === 0 ? 'record' : path[path.length - 1];
}

export function nodeAt(def: Def, path: string[]): Def | null {
  const fromUser = path[0] === 'user';
  const fromParam = path[0] === 'param';
  let node = fromParam ? lookupParam(def, path[1]) : fromUser ? def?.model?.user : def?.model?.root;
  for (const alias of fromParam ? path.slice(2) : fromUser ? path.slice(1) : path) {
    node = (node?.links ?? []).find((l: Def) => String(l.alias).toLowerCase() === alias.toLowerCase());
    if (!node) return null;
  }
  return node ?? null;
}

export function catalog(def: Def): CatItem[] {
  const out: CatItem[] = [];
  const labels = def?.labels ?? {};
  const root = def?.model?.root;
  for (const f of root?.fields ?? []) {
    const ref = `record.${f}`;
    out.push({ ref, label: labels[ref] ?? f, group: tr('Enregistrement') });
  }
  walkLinks(root?.links, (l) => {
    for (const f of l.fields ?? []) {
      const ref = `${l.alias}.${f}`;
      out.push({ ref, label: labels[ref] ?? `${l.label ?? l.alias} › ${f}`, group: l.label ?? l.alias });
    }
  });
  for (const f of def?.model?.user?.fields ?? []) {
    const ref = `user.${f}`;
    out.push({ ref, label: labels[ref] ?? `${tr('Utilisateur')} › ${f}`, group: tr('Utilisateur') });
  }
  walkLinks(def?.model?.user?.links, (l) => {
    for (const f of l.fields ?? []) {
      const ref = `${l.alias}.${f}`;
      out.push({ ref, label: labels[ref] ?? `${l.label ?? l.alias} › ${f}`, group: `${tr('Utilisateur')} › ${l.label ?? l.alias}` });
    }
  });
  for (const a of def?.model?.apis ?? []) {
    for (const attr of a.output?.attributes ?? []) {
      const ref = `${a.alias}.${attr.name}`;
      out.push({ ref, label: labels[ref] ?? `${a.alias} › ${attr.name}`, group: `${a.alias} · API` });
    }
  }
  for (const v of (def?.model?.env ?? []) as EnvVar[]) {
    const ref = `env.${v.name}`;
    out.push({ ref, label: labels[ref] ?? v.label ?? v.name, group: tr('Variables d’environnement') });
  }
  for (const p of (def?.model?.params ?? []) as ParamDef[]) {
    const ref = `param.${p.key}`;
    out.push({ ref, label: labels[ref] ?? p.label ?? p.key, group: tr('Paramètres') });
    for (const f of p.fields ?? []) {
      const r = `${ref}.${f}`;
      out.push({ ref: r, label: labels[r] ?? `${p.label} › ${f}`, group: p.label });
    }
    walkLinks(p.links, (l) => {
      for (const f of l.fields ?? []) {
        const r = `${l.alias}.${f}`;
        out.push({ ref: r, label: labels[r] ?? `${l.label ?? l.alias} › ${f}`, group: `${p.label} › ${l.label ?? l.alias}` });
      }
    });
  }
  return [...out, ...CTX_ITEMS.map((c) => ({ ...c, label: tr(c.label), group: tr(c.group) }))];
}

export function labelOf(def: Def, ref: string): string {
  return catalog(def).find((c) => c.ref === ref)?.label ?? def?.labels?.[ref] ?? ref;
}

function ruleRefs(node: Def, out: Set<string>): void {
  if (!node) return;
  if (Array.isArray(node.rules)) node.rules.forEach((r: Def) => ruleRefs(r, out));
  else {
    if (node.ref) out.add(node.ref);
    if (node.valueRef) out.add(node.valueRef);
  }
}

export function usedRefs(def: Def): Set<string> {
  const out = new Set<string>();
  const seg = (arr: Def[] | undefined) => (arr ?? []).forEach((s) => s?.kind === 'tag' && s.ref && out.add(s.ref));
  seg(def?.subject);
  for (const k of ['to', 'cc', 'bcc']) seg(def?.recipients?.[k]);
  for (const m of String(def?.body ?? '').matchAll(/data-ref="([^"]+)"/g)) out.add(m[1]);
  Object.values(def?.conditions ?? {}).forEach((c) => ruleRefs(c, out));
  Object.values(def?.linkOptions ?? {}).forEach((o: Def) => { seg(o?.text); seg(o?.href); });
  return out;
}

export function nextId(def: Def, prefix: string): string {
  const taken = new Set<string>([
    ...Array.from(String(def?.body ?? '').matchAll(/data-id="([^"]+)"/g)).map((m) => m[1]),
    ...Object.keys(def?.tagOptions ?? {}),
    ...Object.keys(def?.linkOptions ?? {}),
  ]);
  let n = 1;
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

function describeRule(def: Def, r: Def): string {
  if (Array.isArray(r.rules)) {
    const sep = r.logic === 'or' ? ` ${tr('OU')} ` : ` ${tr('ET')} `;
    return '(' + r.rules.map((x: Def) => describeRule(def, x)).join(sep) + ')';
  }
  const op = OP_TEXT[r.op] ? tr(OP_TEXT[r.op]) : r.op;
  if (r.table !== undefined) {
    const t = (def?.model?.tables ?? []).find((x: Def) => String(x.id).toLowerCase() === String(r.table).toLowerCase());
    return `${t?.label ?? r.table} ${op}`;
  }
  const head = `${shortLabel(labelOf(def, r.ref))} ${op}`;
  if (r.op === 'null' || r.op === 'notNull') return head;
  if (r.valueRef) return `${head} ${shortLabel(labelOf(def, r.valueRef))}`;
  const names = def?.valueLabels?.[r.ref] ?? {};
  const name = (v: unknown) => names[String(v)] ?? String(v);
  const value = Array.isArray(r.value) ? r.value.map(name).join(', ') : name(r.value ?? '');
  return `${head} ${value}`.trim();
}

export function conditionParts(def: Def, id: string): { logic: string; items: string[] } | null {
  const c = def?.conditions?.[id];
  if (!c) return null;
  const rules: Def[] = Array.isArray(c.rules) ? c.rules : [c];
  return { logic: c.logic === 'or' ? tr('OU') : tr('ET'), items: rules.map((r) => describeRule(def, r)) };
}

export function withRecipient(list: Def[], next: Def): Def[] {
  const key = (r: Def) => (r?.kind === 'address' ? `address:${String(r.value).toLowerCase()}` : `${r?.kind}:${r?.ref}`);
  return list.some((r) => key(r) === key(next)) ? list : [...list, next];
}

export function nextConditionId(def: Def): string {
  const taken = new Set<string>([
    ...Object.keys(def?.conditions ?? {}),
    ...Array.from(String(def?.body ?? '').matchAll(/data-cond="([^"]+)"/g)).map((m) => m[1]),
  ]);
  let n = 1;
  while (taken.has(`c${n}`)) n++;
  return `c${n}`;
}

export function validate(def: Def): string[] {
  const p: string[] = [];
  const root = def?.model?.root;
  if (def.schemaVersion !== 1) p.push('STRUCTURE schemaVersion doit valoir 1');
  if (!root || !Array.isArray(root.fields)) p.push('STRUCTURE model.root.fields est obligatoire');
  if (!Array.isArray(def.subject)) p.push('STRUCTURE ' + tr('subject doit être un tableau'));
  if (typeof def.body !== 'string') p.push('STRUCTURE ' + tr('body doit être une chaîne'));
  if (p.length) return p;

  const known = new Set(catalog(def).map((c) => c.ref.toLowerCase()));
  CTX_VALID.forEach((c) => known.add(`ctx.${c}`));
  const unknown = new Set<string>();
  usedRefs(def).forEach((r) => {
    if (!r.toLowerCase().startsWith('row.') && !known.has(r.toLowerCase())) unknown.add(r);
  });
  unknown.forEach((r) => p.push(tr('Donnée inconnue du modèle : {0}', r)));

  const body = String(def.body);
  for (const m of body.matchAll(/data-cond="([^"]+)"/g)) {
    if (!def.conditions?.[m[1]]) p.push(`Condition introuvable : ${m[1]}`);
  }
  for (const m of body.matchAll(/data-table="([^"]+)"/g)) {
    if (!(def.model?.tables ?? []).some((t: Def) => t.id === m[1])) p.push(tr('Tableau introuvable : {0}', m[1]));
  }
  return p;
}


export interface Cell {
  raw: unknown;
  text?: string;
}

export interface RecordHit {
  id: string;
  name: string;
}

export interface TestData {
  cells: Map<string, Cell>;
  tables: Map<string, Map<string, Cell>[]>;
  sender: string;
  recordName: string;
  warnings: string[];
  missing: Set<string>;
}


export interface ButtonStyle {
  bg: string;
  color: string;
  radius: number;
  size: 'sm' | 'md' | 'lg';
  full: boolean;
  align: 'left' | 'center' | 'right';
}

export const BUTTON_COLORS = ['#2748c9', '#1f7a4d', '#c0392b', '#e08a00', '#1b2030', '#6b3fa0'];
const HEX = /^#[0-9a-fA-F]{6}$/;

export function buttonStyleOf(o: Def): ButtonStyle {
  const b = o?.buttonStyle ?? {};
  return {
    bg: HEX.test(b.bg ?? '') ? b.bg : '#2748c9',
    color: HEX.test(b.color ?? '') ? b.color : '#ffffff',
    radius: typeof b.radius === 'number' && b.radius >= 0 && b.radius <= 40 ? Math.round(b.radius) : 6,
    size: b.size === 'sm' || b.size === 'lg' ? b.size : 'md',
    full: !!b.full,
    align: b.align === 'center' || b.align === 'right' ? b.align : 'left',
  };
}

export function buttonCss(b: ButtonStyle): string {
  const pad = b.size === 'sm' ? '6px 12px' : b.size === 'lg' ? '14px 28px' : '10px 20px';
  const fs = b.size === 'sm' ? '13px' : b.size === 'lg' ? '17px' : '15px';
  return `display:${b.full ? 'block' : 'inline-block'};padding:${pad};border-radius:${b.radius}px;background-color:${b.bg};color:${b.color};font-size:${fs};text-decoration:none;font-weight:600;text-align:center`;
}

export function buttonCellCss(b: ButtonStyle): string {
  const pad = b.size === 'sm' ? '6px 12px' : b.size === 'lg' ? '14px 28px' : '10px 20px';
  return `background-color:${b.bg};border-radius:${b.radius}px;padding:${pad};text-align:center`;
}

export function buttonLinkCss(b: ButtonStyle): string {
  const fs = b.size === 'sm' ? '13px' : b.size === 'lg' ? '17px' : '15px';
  return `color:${b.color};font-size:${fs};font-weight:600;text-decoration:none;display:inline-block`;
}

export function styleButtonTable(table: HTMLElement, b: ButtonStyle): void {
  table.setAttribute('data-btn', '1');
  table.setAttribute('role', 'presentation');
  table.setAttribute('cellpadding', '0');
  table.setAttribute('cellspacing', '0');
  table.setAttribute('border', '0');
  if (b.align === 'left') table.removeAttribute('align'); else table.setAttribute('align', b.align);
  table.setAttribute('style', `border-collapse:separate${b.full ? ';width:100%' : ''}`);
  const td = table.querySelector('td');
  if (td) {
    td.setAttribute('align', 'center');
    td.setAttribute('bgcolor', b.bg);
    td.setAttribute('style', buttonCellCss(b));
  }
  table.querySelector('a')?.setAttribute('style', buttonLinkCss(b));
}

export function readableOn(bg: string): string {
  if (!HEX.test(bg)) return '#ffffff';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1b2030' : '#ffffff';
}


export const NAMED_PROPS = ['font-size', 'font-weight', 'font-style', 'color', 'line-height', 'text-align', 'letter-spacing', 'text-transform', 'font-family', 'margin-top', 'margin-bottom'];

export const NAMED_STYLES: Record<string, Record<string, string>> = {
  'Titre principal': { 'font-size': '26px', 'font-weight': '700', color: '#1b2030', 'line-height': '1.25', 'margin-bottom': '12px' },
  'Sous-titre': { 'font-size': '18px', 'font-weight': '600', color: '#2748c9', 'line-height': '1.35', 'margin-bottom': '8px' },
  'Accroche': { 'font-size': '20px', 'font-weight': '600', color: '#1b2030', 'line-height': '1.4', 'text-align': 'center' },
  'Texte courant': { 'font-size': '14px', 'font-weight': '400', color: '#1b2030', 'line-height': '1.6' },
  'Étiquette (majuscules)': { 'font-size': '12px', 'font-weight': '700', 'letter-spacing': '1px', 'text-transform': 'uppercase', color: '#2748c9' },
  'Note': { 'font-size': '12px', color: '#5b6478', 'line-height': '1.5' },
  'Mention légale': { 'font-size': '11px', color: '#7b8499', 'line-height': '1.4' },
};

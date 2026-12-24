import { Cell, Def, TestData, buttonCss, buttonLinkCss, buttonStyleOf, esc, labelOf } from './model';
import { tr } from './i18n';


export interface Fmt {
  culture: string;
  timeZone: string;
  datePattern: string;
  dateTimePattern: string;
  onEmpty: { mode?: string; text?: string } | undefined;
}

export interface Rendered {
  from: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  html: string;
  notes: string[];
}

type Scope = { get(ref: string): Cell | undefined; rows(table: string): number; skip?(ref: string): boolean };

export function formatSettings(def: Def): Fmt {
  const f = def?.settings?.format ?? {};
  return {
    culture: f.culture ?? 'fr-FR',
    timeZone: f.timeZone ?? 'Europe/Paris',
    datePattern: f.date ?? 'dd/MM/yyyy',
    dateTimePattern: f.dateTime ?? 'dd/MM/yyyy HH:mm',
    onEmpty: def?.settings?.onEmpty,
  };
}


const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

function toNumber(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return v !== '' && v !== null && Number.isFinite(n) ? n : null;
}

export function formatDate(value: unknown, pattern: string, timeZone: string): string {
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  const parts = (tz?: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  let p;
  try { p = parts(timeZone); } catch { p = parts(undefined); }
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  const map: Record<string, string> = { yyyy: get('year'), yy: get('year').slice(-2), MM: get('month'), dd: get('day'), HH: get('hour'), mm: get('minute'), ss: get('second') };
  return pattern.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, (t) => map[t]);
}

function digits(decimals: number | undefined, fallback?: number) {
  const d = decimals ?? fallback;
  return d === undefined ? {} : { minimumFractionDigits: d, maximumFractionDigits: d };
}

export function formatNumberPattern(n: number, pattern: string, culture: string): string {
  const m = /[#0][#0,.]*/.exec(pattern);
  if (!m) return String(n);
  const mask = m[0];
  const prefix = pattern.slice(0, m.index);
  const suffix = pattern.slice(m.index + mask.length);
  const dot = mask.lastIndexOf('.');
  const intPart = dot >= 0 ? mask.slice(0, dot) : mask;
  const frac = dot >= 0 ? mask.slice(dot + 1).replace(/,/g, '') : '';
  const minFrac = Math.min(20, (frac.match(/0/g) ?? []).length);
  const maxFrac = Math.min(20, Math.max(minFrac, frac.length));
  const minInt = Math.min(21, Math.max(1, (intPart.match(/0/g) ?? []).length));
  try {
    return prefix + new Intl.NumberFormat(culture, { useGrouping: intPart.includes(','), minimumIntegerDigits: minInt, minimumFractionDigits: minFrac, maximumFractionDigits: maxFrac }).format(n) + suffix;
  } catch {
    return String(n);
  }
}

function formatNumber(n: number, f: Def, fmt: Fmt, money: boolean): string {
  if (typeof f.pattern === 'string' && f.pattern) return formatNumberPattern(n, f.pattern, fmt.culture);
  try {
    if (money && f.currency && /^[A-Za-z]{3}$/.test(f.currency)) {
      return new Intl.NumberFormat(fmt.culture, { style: 'currency', currency: String(f.currency).toUpperCase(), ...digits(f.decimals) }).format(n);
    }
    return new Intl.NumberFormat(fmt.culture, digits(f.decimals, money ? 2 : undefined)).format(n);
  } catch {
    return String(n);
  }
}

export function formatCell(cell: Cell | undefined, opts: Def | undefined, fmt: Fmt, label = ''): string {
  if (!cell || isEmpty(cell.raw)) return '';
  if (opts?.mode === 'fieldLabel') return label;
  const f = opts?.format;
  const raw = cell.raw;
  if (!f) return cell.text ?? String(raw);
  switch (f.kind) {
    case 'number':
    case 'money': {
      const n = toNumber(raw);
      return n === null ? cell.text ?? String(raw) : formatNumber(n, f, fmt, f.kind === 'money');
    }
    case 'date':
    case 'datetime':
      return formatDate(raw, f.pattern ?? (f.kind === 'date' ? fmt.datePattern : fmt.dateTimePattern), fmt.timeZone);
    case 'boolean':
      return raw === true || raw === 'true' || raw === 1 ? f.trueLabel ?? cell.text ?? 'Oui' : f.falseLabel ?? cell.text ?? 'Non';
    default:
      return cell.text ?? String(raw);
  }
}

function withEmpty(text: string, opts: Def | undefined, fmt: Fmt): string {
  if (text !== '') return text;
  if (opts?.ifEmpty !== undefined) return opts.ifEmpty;
  return fmt.onEmpty?.mode === 'defaultText' ? fmt.onEmpty.text ?? '' : '';
}


const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'boolean' || typeof b === 'boolean') return String(a).toLowerCase() === String(b).toLowerCase();
  const na = toNumber(a), nb = toNumber(b);
  if (na !== null && nb !== null) return na === nb;
  if (DATE_RE.test(String(a)) && DATE_RE.test(String(b))) {
    return String(b).length <= 10 ? String(a).slice(0, 10) === String(b).slice(0, 10) : new Date(String(a)).getTime() === new Date(String(b)).getTime();
  }
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function order(a: unknown, b: unknown): number {
  const na = toNumber(a), nb = toNumber(b);
  if (na !== null && nb !== null) return na - nb;
  if (DATE_RE.test(String(a)) && DATE_RE.test(String(b))) return new Date(String(a)).getTime() - new Date(String(b)).getTime();
  return String(a).localeCompare(String(b), 'fr', { sensitivity: 'base' });
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

function evalRule(r: Def, scope: Scope): boolean {
  if (r.table !== undefined) {
    const n = scope.rows(String(r.table));
    return r.op === 'hasRows' ? n > 0 : r.op === 'noRows' ? n === 0 : false;
  }
  const raw = scope.get(r.ref)?.raw;
  const empty = isEmpty(raw);
  if (r.op === 'null') return empty;
  if (r.op === 'notNull') return !empty;
  if (empty) return r.op === 'ne' || r.op === 'notIn' || r.op === 'notContains';
  const rhs = r.valueRef ? scope.get(r.valueRef)?.raw : r.value;
  switch (r.op) {
    case 'eq': return same(raw, rhs);
    case 'ne': return !same(raw, rhs);
    case 'gt': return order(raw, rhs) > 0;
    case 'ge': return order(raw, rhs) >= 0;
    case 'lt': return order(raw, rhs) < 0;
    case 'le': return order(raw, rhs) <= 0;
    case 'contains': return String(raw).toLowerCase().includes(String(rhs ?? '').toLowerCase());
    case 'notContains': return !String(raw).toLowerCase().includes(String(rhs ?? '').toLowerCase());
    case 'startsWith': return String(raw).toLowerCase().startsWith(String(rhs ?? '').toLowerCase());
    case 'in': return list(rhs).some((v) => same(raw, v));
    case 'notIn': return !list(rhs).some((v) => same(raw, v));
    default: return false;
  }
}

export function evalNode(node: Def, scope: Scope): boolean {
  if (!node) return false;
  if (Array.isArray(node.rules)) {
    const active: Def[] = node.rules.filter((r: Def) => !(r.ref && scope.skip?.(String(r.ref))));
    if (!active.length) return true;
    const results = active.map((r: Def) => evalNode(r, scope));
    return node.logic === 'or' ? results.some(Boolean) : results.every(Boolean);
  }
  return evalRule(node, scope);
}


const ALLOWED = new Set(['p', 'br', 'div', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'sub', 'sup', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'font', 'img']);
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'template', 'noscript', 'svg', 'math', 'form', 'input', 'button', 'textarea', 'select', 'base', 'frame', 'frameset']);
const STYLE_OK = new Set(['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-align', 'border', 'border-collapse', 'padding', 'width', 'display', 'border-radius', 'margin', 'line-height', 'vertical-align', 'max-width', 'height', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'border-width', 'border-style', 'letter-spacing', 'text-transform', 'font-weight', 'background-size', 'background-repeat', 'background-position', 'list-style-type', 'text-indent', 'margin-left', 'margin-top', 'margin-bottom', 'margin-right', 'padding-left']);
const STYLE_VALUE = /^[#A-Za-z0-9 ,.%'"()-]+$/;
const SCHEME_OK = /^(https?:|mailto:|tel:)/i;
const IMG_SRC_OK = /^(data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+|https?:\/\/\S+)$/i;

function cleanStyle(style: string): string {
  const out: string[] = [];
  const bgImg = /background-image\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(style);
  if (bgImg) {
    if (IMG_SRC_OK.test(bgImg[1].trim())) out.push(`background-image:url("${bgImg[1].trim()}")`);
    style = style.replace(bgImg[0], '');
  }
  for (const decl of style.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const val = decl.slice(i + 1).trim();
    if (STYLE_OK.has(prop) && STYLE_VALUE.test(val) && !/url|expression|javascript/i.test(val)) out.push(`${prop}:${val}`);
  }
  return out.join(';');
}

function clean(node: Element): void {
  for (const child of Array.from(node.children)) {
    const tag = child.tagName.toLowerCase();
    if (DROP.has(tag)) { child.remove(); continue; }
    clean(child);
    if (!ALLOWED.has(tag)) { child.replaceWith(...Array.from(child.childNodes)); continue; }
    for (const a of Array.from(child.attributes)) {
      const name = a.name.toLowerCase();
      if (name === 'style') {
        const s = cleanStyle(a.value);
        if (s) child.setAttribute('style', s); else child.removeAttribute('style');
      } else if (tag === 'img' && name === 'src') {
        if (!IMG_SRC_OK.test(a.value.trim())) child.remove();
      } else if (['table', 'td', 'th'].includes(tag) && ['width', 'height', 'valign'].includes(name)) {
        if (!/^[A-Za-z0-9%]+$/.test(a.value.trim())) child.removeAttribute(a.name);
      } else if (['table', 'td', 'th'].includes(tag) && name === 'bgcolor') {
        if (!/^#[0-9a-fA-F]{6}$/.test(a.value.trim())) child.removeAttribute(a.name);
      } else if (['table', 'td', 'th'].includes(tag) && name === 'background') {
        if (!IMG_SRC_OK.test(a.value.trim())) child.removeAttribute(a.name);
      } else if (name === 'href' && tag === 'a') {
        if (!SCHEME_OK.test(a.value.trim())) child.removeAttribute('href');
      } else if (!(['target', 'rel'].includes(name) && tag === 'a') && !(['face', 'size', 'color'].includes(name) && tag === 'font') && !(['colspan', 'rowspan', 'align'].includes(name)) && !(name === 'start' && tag === 'ol') && !(['width', 'height', 'alt'].includes(name) && tag === 'img')) {
        child.removeAttribute(a.name);
      }
    }
  }
}


export function buildTable(doc: Document, t: Def, rows: Map<string, Cell>[], def: Def, fmt: Fmt, notes: string[], testData: TestData): Node {
  const rowScope = (r: Map<string, Cell>): Scope => ({ get: (ref) => r.get(ref.toLowerCase()), rows: () => 0, skip: (ref) => testData.missing.has(ref.toLowerCase()) });
  let data = rows;
  if (t.filter?.rules?.length) data = data.filter((r) => evalNode(t.filter, rowScope(r)));
  for (const s of [...(t.sort ?? [])].reverse()) {
    const dir = s.dir === 'desc' ? -1 : 1;
    data = [...data].sort((a, b) => {
      const x = a.get(String(s.ref).toLowerCase())?.raw, y = b.get(String(s.ref).toLowerCase())?.raw;
      if (isEmpty(x) || isEmpty(y)) return isEmpty(x) === isEmpty(y) ? 0 : isEmpty(x) ? 1 : -1;
      return dir * order(x, y);
    });
  }
  if (typeof t.limit === 'number') data = data.slice(0, t.limit);
  if (t.rowRules?.length) notes.push(tr('Tableau « {0} » : les règles de couleur de ligne (rowRules) ne sont pas appliquées dans cet aperçu.', t.label ?? t.id));

  if (!data.length) {
    const eb = t.emptyBehavior;
    const p = doc.createElement('p');
    if (eb?.mode === 'text') p.textContent = eb.text ?? '';
    return eb?.mode === 'text' ? p : doc.createDocumentFragment();
  }

  const st = t.style ?? {};
  const accent = /^#[0-9a-fA-F]{6}$/.test(st.accent ?? '') ? st.accent : '#2748C9';
  const border = st.borders === false ? 'border:0' : 'border:1px solid #cfd5e3';
  const table = doc.createElement('table');
  table.setAttribute('style', 'border-collapse:collapse;width:100%');
  const cols: Def[] = t.columns ?? [];
  const tr0 = doc.createElement('tr');
  for (const c of cols) {
    const th = doc.createElement('th');
    th.textContent = c.header ?? c.ref;
    th.setAttribute('style', `${border};padding:6px 10px;text-align:${c.align ?? 'left'};` + (st.coloredHeader ? `background-color:${accent};color:#ffffff` : 'background-color:#f6f7fa'));
    tr0.appendChild(th);
  }
  table.appendChild(tr0);
  const colors: string[] = Array.isArray(st.rowColors) ? st.rowColors.filter((c: string) => /^#[0-9a-fA-F]{6}$/.test(c)) : [];
  const sum = (list: Map<string, Cell>[], ref: string) => list.reduce((acc, r) => acc + (toNumber(r.get(ref.toLowerCase())?.raw) ?? 0), 0);
  const totalRow = (label: string, refs: string[], list: Map<string, Cell>[], bg: string) => {
    const tr = doc.createElement('tr');
    cols.forEach((c, ci) => {
      const td = doc.createElement('td');
      const ref = String(c.ref).toLowerCase();
      if (refs.some((x) => x.toLowerCase() === ref)) td.textContent = formatNumber(sum(list, ref), c.format ?? {}, fmt, c.format?.kind === 'money');
      else if (ci === 0) td.textContent = label;
      td.setAttribute('style', `${border};padding:6px 10px;font-weight:700;text-align:${c.align ?? 'left'};${bg}`);
      tr.appendChild(td);
    });
    return tr;
  };
  const dataRow = (r: Map<string, Cell>, bg: string) => {
    const tr = doc.createElement('tr');
    cols.forEach((c, ci) => {
      const td = doc.createElement('td');
      td.textContent = withEmpty(formatCell(r.get(String(c.ref).toLowerCase()), c, fmt), c, fmt);
      td.setAttribute('style', `${border};padding:6px 10px;text-align:${c.align ?? 'left'};${bg}${st.boldFirstColumn && ci === 0 ? 'font-weight:700' : ''}`);
      tr.appendChild(td);
    });
    return tr;
  };

  const groupRef = t.groupBy?.ref ? String(t.groupBy.ref).toLowerCase() : '';
  if (groupRef) {
    const groups = new Map<string, Map<string, Cell>[]>();
    for (const r of data) {
      const key = String(r.get(groupRef)?.text ?? r.get(groupRef)?.raw ?? '');
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    let gi = 0;
    let rowIndex = 0;
    for (const [key, list] of groups) {
      const band = st.rows === 'byGroup' && colors.length === 2 ? `background-color:${colors[gi % 2]};` : '';
      const head = doc.createElement('tr');
      const td = doc.createElement('td');
      td.setAttribute('colspan', String(Math.max(cols.length, 1)));
      td.textContent = key || '—';
      td.setAttribute('style', `${border};padding:6px 10px;font-weight:700;background-color:#f6f7fa`);
      head.appendChild(td);
      table.appendChild(head);
      for (const r of list) {
        table.appendChild(dataRow(r, st.rows === 'alternate' && colors.length === 2 ? `background-color:${colors[rowIndex % 2]};` : band));
        rowIndex++;
      }
      if ((t.groupBy.subtotal ?? []).length) table.appendChild(totalRow(tr('Sous-total'), t.groupBy.subtotal, list, band));
      gi++;
    }
  } else {
    data.forEach((r, ri) => table.appendChild(dataRow(r, st.rows === 'alternate' && colors.length === 2 ? `background-color:${colors[ri % 2]};` : '')));
  }
  const totals: string[] = t.grandTotal ?? [];
  if (totals.length) table.appendChild(totalRow(tr('Total général'), totals, data, ''));
  return table;
}


export function renderMessage(def: Def, data: TestData): Rendered {
  const fmt = formatSettings(def);
  const notes: string[] = [...data.warnings];
  const apis = new Set<string>((def.model?.apis ?? []).map((a: Def) => String(a.alias).toLowerCase()));
  const apiRefs = new Set<string>();
  const emptyRefs = new Set<string>();

  const cellOf = (ref: string): Cell | undefined => {
    const key = ref.toLowerCase();
    if (apis.has(key.split('.')[0])) {
      apiRefs.add(ref);
      return undefined;
    }
    const c = data.cells.get(key);
    if (c) return c;
    if (key === 'ctx.today' || key === 'ctx.now') {
      const iso = new Date().toISOString();
      return { raw: iso, text: formatDate(iso, key === 'ctx.today' ? fmt.datePattern : fmt.dateTimePattern, fmt.timeZone) };
    }
    return undefined;
  };
  const record: Scope = { get: cellOf, rows: (id) => data.tables.get(id.toLowerCase())?.length ?? 0, skip: (ref) => data.missing.has(ref.toLowerCase()) };

  const tagText = (ref: string, opts: Def | undefined): string => {
    const text = formatCell(cellOf(ref), opts, fmt, labelOf(def, ref));
    if (text === '') emptyRefs.add(ref);
    return withEmpty(text, opts, fmt);
  };
  const segText = (segs: Def[] | undefined): string => (segs ?? []).map((s) => (s?.kind === 'text' ? String(s.value) : s?.ref ? tagText(s.ref, s.options) : '')).join('');

  const subject = segText(def.subject);
  const recipients = (key: 'to' | 'cc' | 'bcc'): string[] =>
    ((def.recipients?.[key] ?? []) as Def[])
      .map((r) => (r.kind === 'address' ? String(r.value) : r.kind === 'tag' ? formatCell(cellOf(r.ref), undefined, fmt).trim() : ''))
      .filter(Boolean);
  const to = recipients('to');
  if (!to.length) notes.push(tr('Aucun destinataire « À » pour cet enregistrement (réglage : {0}).', def.settings?.onNoRecipient ?? tr('non défini')));

  const doc = new DOMParser().parseFromString(`<body>${def.body ?? ''}</body>`, 'text/html');
  const root = doc.body;

  for (let el = root.querySelector('[data-ksga="if"]'); el; el = root.querySelector('[data-ksga="if"]')) {
    const id = el.getAttribute('data-cond') ?? '';
    const cond = def.conditions?.[id];
    if (!cond) notes.push(`Condition introuvable : ${id}`);
    let part: Element | null = null;
    if (cond && evalNode(cond, record)) part = el.querySelector(':scope > [data-ksga-part="then"]');
    else {
      for (const branch of Array.from(el.querySelectorAll(':scope > [data-ksga-part="elseif"]'))) {
        const bid = branch.getAttribute('data-cond') ?? '';
        const bc = def.conditions?.[bid];
        if (!bc) notes.push(`Condition « Sinon si » introuvable : ${bid}`);
        else if (evalNode(bc, record)) { part = branch; break; }
      }
      part = part ?? el.querySelector(':scope > [data-ksga-part="else"]');
    }
    el.replaceWith(...(part ? Array.from(part.childNodes) : []));
  }
  root.querySelectorAll('[data-ksga="table"]').forEach((el) => {
    const t = (def.model?.tables ?? []).find((x: Def) => x.id === el.getAttribute('data-table'));
    if (!t) { notes.push(tr('Tableau introuvable : {0}', el.getAttribute('data-table') ?? '')); el.remove(); return; }
    el.replaceWith(buildTable(doc, t, data.tables.get(String(t.id).toLowerCase()) ?? [], def, fmt, notes, data));
  });
  root.querySelectorAll('a[data-ksga="link"]').forEach((el) => {
    const o = def.linkOptions?.[el.getAttribute('data-id') ?? ''] ?? {};
    const a = doc.createElement('a');
    a.textContent = segText(o.text) || el.textContent || '';
    const href = ((o.href ?? []) as Def[])
      .map((s, i) => (s?.kind === 'text' ? String(s.value) : s?.ref ? (i === 0 ? tagText(s.ref, s.options) : encodeURIComponent(tagText(s.ref, s.options))) : ''))
      .join('')
      .trim();
    if (SCHEME_OK.test(href)) a.setAttribute('href', href);
    else if (href) notes.push(tr('Adresse de lien refusée (seuls https, http, mailto et tel sont acceptés) : {0}', href));
    if (o.newTab) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
    if (o.asButton) a.setAttribute('style', el.closest('table[data-btn]') ? buttonLinkCss(buttonStyleOf(o)) : buttonCss(buttonStyleOf(o)));
    el.replaceWith(a);
  });
  root.querySelectorAll('[data-ksga="tag"]').forEach((el) => {
    const text = tagText(el.getAttribute('data-ref') ?? '', def.tagOptions?.[el.getAttribute('data-id') ?? '']);
    el.replaceWith(doc.createTextNode(text));
  });
  clean(root);

  if (apiRefs.size) notes.push(tr('{0} donnée(s) d’API non calculée(s) (les appels API ne sont pas exécutés dans le test) : {1}.', apiRefs.size, [...apiRefs].join(', ')));
  const realEmpty = [...emptyRefs].filter((r) => !apiRefs.has(r));
  if (realEmpty.length) notes.push(tr('Valeur vide pour cet enregistrement, texte de remplacement utilisé : {0}.', realEmpty.join(', ')));

  return { from: data.sender, to, cc: recipients('cc'), bcc: recipients('bcc'), subject, html: root.innerHTML, notes };
}

export function previewDocument(html: string): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data: https:">' +
    '<style>body{font-family:"Segoe UI",Arial,sans-serif;font-size:14px;line-height:1.6;color:#1b2030;margin:16px}p{margin:0 0 12px}</style>' +
    `</head><body>${html || `<p style="color:#8a93a6">${esc('Le corps du message est vide.')}</p>`}</body></html>`
  );
}

export function previewTableHtml(def: Def, table: Def, kindOf: (ref: string) => string): string {
  const fmt = formatSettings(def);
  const doc = new DOMParser().parseFromString('<body></body>', 'text/html');
  const groupRef = String(table.groupBy?.ref ?? '').toLowerCase();
  const rows = [1, 2, 3].map((n) => {
    const m = new Map<string, Cell>();
    const refs = new Set<string>([...(table.columns ?? []).map((c: Def) => String(c.ref)), ...(table.groupBy?.ref ? [String(table.groupBy.ref)] : [])]);
    for (const ref of refs) {
      const k = kindOf(ref);
      let cell: Cell;
      if (k === 'money') cell = { raw: n * 125.5, text: `${n * 125},50 €` };
      else if (k === 'number') cell = { raw: n * 2, text: String(n * 2) };
      else if (k === 'date') cell = { raw: `2026-0${n}-15T00:00:00Z`, text: `15/0${n}/2026` };
      else if (k === 'boolean') cell = { raw: n % 2 === 1, text: n % 2 === 1 ? 'Oui' : 'Non' };
      else cell = { raw: `Exemple ${n}`, text: ref.toLowerCase() === groupRef ? `Groupe ${n === 3 ? 2 : 1}` : `Exemple ${n}` };
      m.set(ref.toLowerCase(), cell);
    }
    return m;
  });
  const stub: TestData = { cells: new Map(), tables: new Map(), sender: '', recordName: '', warnings: [], missing: new Set() };
  doc.body.appendChild(buildTable(doc, { ...table, filter: undefined, limit: 3 }, rows, def, fmt, [], stub));
  clean(doc.body);
  return previewDocument(doc.body.innerHTML);
}

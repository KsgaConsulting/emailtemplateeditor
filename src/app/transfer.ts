
export const FORMAT = 'ksga-emailtemplate-export';
export const VERSION = 1;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABLE_NAME = /^[a-z_][a-z0-9_]*$/i;
const KEY = /^[a-z0-9_]+$/;
const MODES = [543210000, 543210001, 543210002];
const PARAM_TYPES = [0, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14].map((n) => 543210000 + n);
const NUMERIC_TYPES = [543210005, 543210006, 543210007, 543210008];
const CHOICE_TYPES = [543210012, 543210013];
const LOOKUP_TYPE = 543210014;
const DATE_TYPE = 543210009;
const TEXT_TYPE = 543210000;
const DATE_POLICIES = [543210000, 543210001, 543210002, 543210003, 543210004];

export interface Issue {
  level: 'error' | 'warn';
  path: string;
  text: string;
  args: (string | number)[];
}

export interface ExportParam {
  id: string;
  key: string;
  name: string;
  type: number;
  required: boolean;
  sortOrder: number;
  state: number;
  lines?: number;
  min?: number;
  max?: number;
  withTime?: boolean;
  datePolicy?: number;
  choices?: string;
  lookupTable?: string;
  lookupViewName?: string;
  lookupViewId?: string;
  maxRecords?: number;
  hint?: string;
}

export interface ExportTemplate {
  id: string;
  name: string;
  description: string;
  mode: number;
  entityName: string;
  tags: string[];
  category: string;
  order: number | null;
  state: number;
  document: string | null;
  parameters: ExportParam[];
}

export interface ExportFile {
  format: typeof FORMAT;
  version: typeof VERSION;
  exportedOn: string;
  environment: string;
  templates: ExportTemplate[];
}

const issue = (level: Issue['level'], path: string, text: string, ...args: (string | number)[]): Issue => ({ level, path, text, args });

export interface TemplateRow {
  id: string;
  name: string;
  entityName: string;
  tags: string[];
  state: number;
  params: number;
}


type Row = any;

const cleanGuid = (v: unknown): string => String(v ?? '').replace(/[{}]/g, '').toLowerCase();

export const TEMPLATE_COLUMNS = 'ksga_name,ksga_description,ksga_mode,ksga_entityname,ksga_tags,ksga_categories,ksga_order,ksga_jsontemplate,statecode';
export const PARAM_COLUMNS = 'ksga_name,ksga_key,ksga_type,ksga_required,ksga_choices,ksga_lookuptable,ksga_lookupviewid,ksga_maxrecords,ksga_lines,ksga_min,ksga_max,ksga_withtime,ksga_datepolicy,ksga_hint,ksga_sortorder,statecode';

export function templateFromRow(r: Row, parameters: ExportParam[] = []): ExportTemplate {
  return {
    id: cleanGuid(r.ksga_emailtemplateid),
    name: String(r.ksga_name ?? ''),
    description: String(r.ksga_description ?? ''),
    mode: Number(r.ksga_mode ?? 543210001),
    entityName: String(r.ksga_entityname ?? ''),
    tags: String(r.ksga_tags ?? '').split('|').map((c) => c.trim()).filter(Boolean),
    category: String(r.ksga_categories ?? ''),
    order: r.ksga_order === null || r.ksga_order === undefined ? null : Number(r.ksga_order),
    state: Number(r.statecode ?? 0) === 1 ? 1 : 0,
    document: r.ksga_jsontemplate ?? null,
    parameters,
  };
}

export function paramFromRow(r: Row, viewName?: string): ExportParam {
  const p: ExportParam = {
    id: cleanGuid(r.ksga_emailtemplateparameterid),
    key: String(r.ksga_key ?? ''),
    name: String(r.ksga_name ?? ''),
    type: Number(r.ksga_type),
    required: !!r.ksga_required,
    sortOrder: Number(r.ksga_sortorder ?? 0),
    state: Number(r.statecode ?? 0) === 1 ? 1 : 0,
  };
  const num = (v: unknown): number | undefined => (v === null || v === undefined || v === '' ? undefined : Number(v));
  const set = <K extends keyof ExportParam>(k: K, v: ExportParam[K] | undefined): void => {
    if (v !== undefined && v !== null && v !== '' && v !== false) p[k] = v;
  };
  set('lines', num(r.ksga_lines));
  set('min', num(r.ksga_min));
  set('max', num(r.ksga_max));
  set('withTime', !!r.ksga_withtime);
  set('datePolicy', num(r.ksga_datepolicy));
  set('choices', r.ksga_choices ? String(r.ksga_choices) : undefined);
  set('lookupTable', r.ksga_lookuptable ? String(r.ksga_lookuptable) : undefined);
  set('lookupViewId', r.ksga_lookupviewid ? cleanGuid(r.ksga_lookupviewid) : undefined);
  set('lookupViewName', viewName);
  set('maxRecords', num(r.ksga_maxrecords));
  set('hint', r.ksga_hint ? String(r.ksga_hint) : undefined);
  return p;
}

export function templateColumns(t: ExportTemplate): Row {
  return {
    ksga_name: t.name,
    ksga_description: t.description || null,
    ksga_mode: t.mode,
    ksga_entityname: t.entityName,
    ksga_tags: t.tags.join('|') || null,
    ksga_categories: t.category || null,
    ksga_order: t.order,
    ksga_jsontemplate: t.document,
  };
}

export function paramColumns(p: ExportParam, viewId: string | null): Row {
  return {
    ksga_name: p.name,
    ksga_key: p.key,
    ksga_type: p.type,
    ksga_required: p.required,
    ksga_sortorder: p.sortOrder,
    ksga_lines: p.lines ?? null,
    ksga_min: p.min ?? null,
    ksga_max: p.max ?? null,
    ksga_withtime: p.withTime ?? false,
    ksga_datepolicy: p.datePolicy ?? null,
    ksga_choices: p.choices ?? null,
    ksga_lookuptable: p.lookupTable ?? null,
    ksga_lookupviewid: viewId,
    ksga_maxrecords: p.maxRecords ?? null,
    ksga_hint: p.hint ?? null,
  };
}

export function buildFile(templates: ExportTemplate[], environment: string, now = new Date()): ExportFile {
  return { format: FORMAT, version: VERSION, exportedOn: now.toISOString(), environment, templates };
}


export interface Parsed {
  file: ExportFile | null;
  issues: Issue[];
}

const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

function checkDocument(doc: string, path: string, out: Issue[]): void {
  let def: Row;
  try {
    def = JSON.parse(doc);
  } catch {
    out.push(issue('error', path, 'Le document n’est pas un JSON valide.'));
    return;
  }
  if (!isObj(def)) { out.push(issue('error', path, 'Le document doit être un objet JSON.')); return; }
  if (def['schemaVersion'] !== 1) out.push(issue('error', path, 'Le document : schemaVersion doit valoir 1.'));
  if (!Array.isArray(def['model']?.root?.fields)) out.push(issue('error', path, 'Le document : model.root.fields est obligatoire.'));
  if (!Array.isArray(def['subject'])) out.push(issue('error', path, 'Le document : subject doit être un tableau.'));
  if (typeof def['body'] !== 'string') out.push(issue('error', path, 'Le document : body doit être une chaîne.'));
}

function checkParam(p: unknown, path: string, keys: Set<string>, ids: Set<string>, out: Issue[]): void {
  if (!isObj(p)) { out.push(issue('error', path, 'Un paramètre doit être un objet.')); return; }
  if (!GUID.test(String(p['id'] ?? ''))) out.push(issue('error', `${path}.id`, 'Identifiant (GUID) invalide.'));
  else if (ids.has(cleanGuid(p['id']))) out.push(issue('error', `${path}.id`, 'Identifiant en double dans le fichier : {0}', String(p['id'])));
  else ids.add(cleanGuid(p['id']));
  const key = String(p['key'] ?? '');
  if (!KEY.test(key)) out.push(issue('error', `${path}.key`, 'Clé invalide « {0} » : minuscules, chiffres et _ seulement.', key));
  else if (keys.has(key)) out.push(issue('error', `${path}.key`, 'Clé en double dans ce template : {0}', key));
  else keys.add(key);
  if (!String(p['name'] ?? '').trim()) out.push(issue('error', `${path}.name`, 'Le libellé du paramètre est obligatoire.'));
  const type = Number(p['type']);
  if (!PARAM_TYPES.includes(type)) { out.push(issue('error', `${path}.type`, 'Type de paramètre inconnu : {0}', String(p['type']))); return; }
  if (typeof p['required'] !== 'boolean') out.push(issue('error', `${path}.required`, 'required doit valoir true ou false.'));
  if (p['state'] !== 0 && p['state'] !== 1) out.push(issue('error', `${path}.state`, 'state doit valoir 0 (actif) ou 1 (inactif).'));
  if (NUMERIC_TYPES.includes(type) && p['min'] !== undefined && p['max'] !== undefined && Number(p['min']) > Number(p['max'])) {
    out.push(issue('error', path, 'Le minimum dépasse le maximum.'));
  }
  if (type === TEXT_TYPE && p['lines'] !== undefined && !(Number(p['lines']) >= 1)) out.push(issue('error', `${path}.lines`, 'Le nombre de lignes doit valoir au moins 1.'));
  if (type === DATE_TYPE && p['datePolicy'] !== undefined && !DATE_POLICIES.includes(Number(p['datePolicy']))) out.push(issue('error', `${path}.datePolicy`, 'Dates autorisées inconnues : {0}', String(p['datePolicy'])));
  if (CHOICE_TYPES.includes(type) && !String(p['choices'] ?? '').trim()) out.push(issue('error', `${path}.choices`, 'Un paramètre à choix doit avoir des options.'));
  if (type === LOOKUP_TYPE && !TABLE_NAME.test(String(p['lookupTable'] ?? ''))) out.push(issue('error', `${path}.lookupTable`, 'Un paramètre de recherche doit nommer sa table.'));
}

export function parseFile(text: string): Parsed {
  const out: Issue[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { file: null, issues: [issue('error', '', 'Le fichier n’est pas un JSON valide.')] };
  }
  if (!isObj(raw) || raw['format'] !== FORMAT) return { file: null, issues: [issue('error', 'format', 'Ce fichier n’est pas un export de templates (format « {0} » attendu).', FORMAT)] };
  if (raw['version'] !== VERSION) return { file: null, issues: [issue('error', 'version', 'Version du fichier non prise en charge : {0}.', String(raw['version']))] };
  if (!Array.isArray(raw['templates'])) return { file: null, issues: [issue('error', 'templates', 'Le fichier ne contient pas de liste de templates.')] };
  const ids = new Set<string>();
  const paramIds = new Set<string>();
  (raw['templates'] as unknown[]).forEach((t, i) => {
    const path = `templates[${i}]`;
    if (!isObj(t)) { out.push(issue('error', path, 'Un template doit être un objet.')); return; }
    if (t['tags'] === undefined && Array.isArray(t['categories'])) { t['tags'] = t['categories']; t['category'] = ''; }
    if (t['category'] === undefined) t['category'] = '';
    if (t['order'] === undefined) t['order'] = null;
    if (!GUID.test(String(t['id'] ?? ''))) out.push(issue('error', `${path}.id`, 'Identifiant (GUID) invalide.'));
    else if (ids.has(cleanGuid(t['id']))) out.push(issue('error', `${path}.id`, 'Identifiant en double dans le fichier : {0}', String(t['id'])));
    else ids.add(cleanGuid(t['id']));
    if (!String(t['name'] ?? '').trim()) out.push(issue('error', `${path}.name`, 'Le nom du template est obligatoire.'));
    if (!TABLE_NAME.test(String(t['entityName'] ?? ''))) out.push(issue('error', `${path}.entityName`, 'Nom de table invalide : {0}', String(t['entityName'] ?? '')));
    if (!MODES.includes(Number(t['mode']))) out.push(issue('error', `${path}.mode`, 'Mode inconnu : {0}', String(t['mode'])));
    if (!Array.isArray(t['tags']) || (t['tags'] as unknown[]).some((c) => typeof c !== 'string' || c.includes('|'))) {
      out.push(issue('error', `${path}.tags`, 'Les tags doivent être une liste de textes sans « | ».'));
    }
    if (typeof t['category'] !== 'string') out.push(issue('error', `${path}.category`, 'La catégorie doit être un texte.'));
    if (t['order'] !== null && !Number.isInteger(t['order'])) out.push(issue('error', `${path}.order`, 'L’ordre doit être un entier ou null.'));
    if (t['state'] !== 0 && t['state'] !== 1) out.push(issue('error', `${path}.state`, 'state doit valoir 0 (actif) ou 1 (inactif).'));
    if (t['document'] !== null && typeof t['document'] !== 'string') out.push(issue('error', `${path}.document`, 'document doit être un texte ou null.'));
    else if (typeof t['document'] === 'string') checkDocument(t['document'], `${path}.document`, out);
    if (!Array.isArray(t['parameters'])) out.push(issue('error', `${path}.parameters`, 'parameters doit être une liste.'));
    else {
      const keys = new Set<string>();
      (t['parameters'] as unknown[]).forEach((p, j) => checkParam(p, `${path}.parameters[${j}]`, keys, paramIds, out));
    }
  });
  if (out.some((x) => x.level === 'error' && /^templates\[\d+\]\.id$/.test(x.path))) return { file: null, issues: out };
  const file = raw as unknown as ExportFile;
  file.templates.forEach((t) => {
    t.id = cleanGuid(t.id);
    t.parameters = (t.parameters ?? []).map((p) => ({ ...p, id: cleanGuid(p.id) }));
  });
  return { file, issues: out };
}


export interface Target {
  entityExists(name: string): Promise<boolean>;
  lookupTarget(entity: string, via: string): Promise<string | null>;
  fieldExists(entity: string, attribute: string): Promise<boolean>;
  envExists(schemaName: string): Promise<boolean>;
  template(id: string): Promise<ExportTemplate | null>;
  parameters(templateId: string): Promise<ExportParam[]>;
  viewId(table: string, name: string): Promise<string | null>;
}

export type Action = 'create' | 'update' | 'same' | 'error';

export interface ParamPlan {
  param: ExportParam;
  action: Action;
  changes: string[];
  issues: Issue[];
  viewId: string | null;
}

export interface TemplatePlan {
  template: ExportTemplate;
  action: Action;
  changes: string[];
  issues: Issue[];
  params: ParamPlan[];
}

const sameText = (a: unknown, b: unknown): boolean => String(a ?? '') === String(b ?? '');

export function diffTemplate(old: ExportTemplate, t: ExportTemplate): { labels: string[]; columns: Row; stateChange: boolean } {
  const labels: string[] = [];
  const columns: Row = {};
  const all = templateColumns(t);
  if (!sameText(old.name, t.name)) { labels.push('nom'); columns['ksga_name'] = all['ksga_name']; }
  if (!sameText(old.description, t.description)) { labels.push('description'); columns['ksga_description'] = all['ksga_description']; }
  if (old.mode !== t.mode) { labels.push('mode'); columns['ksga_mode'] = t.mode; }
  if (old.tags.join('|') !== t.tags.join('|')) { labels.push('tags'); columns['ksga_tags'] = all['ksga_tags']; }
  if (!sameText(old.category, t.category)) { labels.push('catégorie'); columns['ksga_categories'] = all['ksga_categories']; }
  if ((old.order ?? null) !== (t.order ?? null)) { labels.push('ordre'); columns['ksga_order'] = all['ksga_order']; }
  if (!sameText(old.document, t.document)) { labels.push('document'); columns['ksga_jsontemplate'] = t.document; }
  return { labels, columns, stateChange: old.state !== t.state };
}

export function diffParam(old: ExportParam, p: ExportParam, viewId: string | null): { labels: string[]; columns: Row; stateChange: boolean } {
  const labels: string[] = [];
  const next = paramColumns(p, viewId);
  const prev = paramColumns(old, old.lookupViewId ?? null);
  const names: Record<string, string> = {
    ksga_name: 'libellé', ksga_key: 'clé', ksga_type: 'type', ksga_required: 'obligatoire', ksga_sortorder: 'ordre', ksga_lines: 'lignes', ksga_min: 'minimum', ksga_max: 'maximum',
    ksga_withtime: 'avec l’heure', ksga_datepolicy: 'dates autorisées', ksga_choices: 'options', ksga_lookuptable: 'table de recherche', ksga_lookupviewid: 'vue', ksga_maxrecords: 'maximum proposé', ksga_hint: 'aide',
  };
  const columns: Row = {};
  for (const k of Object.keys(next)) {
    if (!sameText(prev[k], next[k])) { labels.push(names[k] ?? k); columns[k] = next[k]; }
  }
  return { labels, columns, stateChange: old.state !== p.state };
}

interface Node { fields?: unknown; links?: unknown }

async function checkDocumentAgainst(t: ExportTemplate, target: Target, path: string, out: Issue[]): Promise<void> {
  if (!t.document) return;
  let def: Row;
  try {
    def = JSON.parse(t.document);
  } catch {
    return;
  }
  const missingFields = new Set<string>();
  const missingLinks = new Set<string>();
  const walk = async (entity: string, node: Node | undefined, label: string): Promise<void> => {
    if (!node) return;
    for (const f of (Array.isArray(node.fields) ? node.fields : []) as unknown[]) {
      const name = String(f);
      if (!(await target.fieldExists(entity, name))) missingFields.add(`${label}.${name}`);
    }
    for (const l of (Array.isArray(node.links) ? node.links : []) as Row[]) {
      const via = String(l['via'] ?? '');
      const dest = await target.lookupTarget(entity, via);
      if (!dest) { missingLinks.add(`${label}.${via}`); continue; }
      await walk(dest, l as Node, `${label}.${String(l['alias'] ?? via)}`);
    }
  };
  if (await target.entityExists(t.entityName)) await walk(t.entityName, def['model']?.root, t.entityName);
  if (await target.entityExists('systemuser')) await walk('systemuser', def['model']?.user, 'systemuser');
  missingFields.forEach((m) => out.push(issue('warn', path, 'Champ absent de l’environnement cible : {0}', m)));
  missingLinks.forEach((m) => out.push(issue('warn', path, 'Relation absente de l’environnement cible : {0}', m)));
  for (const e of (Array.isArray(def['model']?.env) ? def['model'].env : []) as Row[]) {
    const name = String(e['name'] ?? '');
    if (name && !(await target.envExists(name))) out.push(issue('warn', path, 'Variable d’environnement absente de la cible : {0}', name));
  }
}

export async function analyze(file: ExportFile, target: Target): Promise<TemplatePlan[]> {
  const plans: TemplatePlan[] = [];
  for (let i = 0; i < file.templates.length; i++) {
    const t = file.templates[i];
    const path = `templates[${i}]`;
    const issues: Issue[] = [];
    let action: Action = 'create';
    let changes: string[] = [];
    if (!(await target.entityExists(t.entityName))) {
      issues.push(issue('error', `${path}.entityName`, 'La table « {0} » n’existe pas dans l’environnement cible.', t.entityName));
    }
    const existing = await target.template(t.id);
    if (existing) {
      if (existing.entityName !== t.entityName) {
        issues.push(issue('error', `${path}.entityName`, 'La table d’un template existant ne peut pas changer ({0} → {1}).', existing.entityName, t.entityName));
      } else {
        const d = diffTemplate(existing, t);
        changes = d.stateChange ? [...d.labels, 'état'] : d.labels;
        action = changes.length ? 'update' : 'same';
      }
    }
    await checkDocumentAgainst(t, target, `${path}.document`, issues);
    const templateFailed = issues.some((x) => x.level === 'error');
    const old = existing ? await target.parameters(t.id) : [];
    const params: ParamPlan[] = [];
    for (let j = 0; j < t.parameters.length; j++) {
      const p = t.parameters[j];
      const ppath = `${path}.parameters[${j}]`;
      const pissues: Issue[] = [];
      let viewId: string | null = null;
      if (p.type === LOOKUP_TYPE && p.lookupTable) {
        if (!(await target.entityExists(p.lookupTable))) pissues.push(issue('error', `${ppath}.lookupTable`, 'La table « {0} » n’existe pas dans l’environnement cible.', p.lookupTable));
        else if (p.lookupViewName) {
          viewId = await target.viewId(p.lookupTable, p.lookupViewName);
          if (!viewId) pissues.push(issue('warn', `${ppath}.lookupViewName`, 'Vue introuvable dans la cible : « {0} » (tous les enregistrements seront proposés).', p.lookupViewName));
        }
      }
      const same = old.find((o) => o.id === p.id);
      const clash = old.find((o) => o.key === p.key && o.id !== p.id);
      if (clash) pissues.push(issue('error', `${ppath}.key`, 'La clé « {0} » est déjà utilisée par un autre paramètre de ce template dans la cible.', p.key));
      let paction: Action = 'create';
      let pchanges: string[] = [];
      if (same) {
        const d = diffParam(same, p, viewId);
        pchanges = d.stateChange ? [...d.labels, 'état'] : d.labels;
        paction = pchanges.length ? 'update' : 'same';
      }
      if (pissues.some((x) => x.level === 'error') || templateFailed) paction = 'error';
      params.push({ param: p, action: paction, changes: pchanges, issues: pissues, viewId });
    }
    plans.push({ template: t, action: templateFailed ? 'error' : action, changes, issues, params });
  }
  return plans;
}


export interface Writer {
  createTemplate(id: string, columns: Row): Promise<void>;
  updateTemplate(id: string, columns: Row): Promise<void>;
  createParam(templateId: string, id: string, columns: Row): Promise<void>;
  updateParam(id: string, columns: Row): Promise<void>;
  setState(table: 'template' | 'parameter', id: string, state: number): Promise<void>;
  existingTemplate(id: string): Promise<ExportTemplate | null>;
  existingParams(templateId: string): Promise<ExportParam[]>;
}

export interface LogLine {
  level: 'info' | 'ok' | 'error';
  text: string;
  args: (string | number)[];
}

const line = (level: LogLine['level'], text: string, ...args: (string | number)[]): LogLine => ({ level, text, args });
const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function runImport(plans: TemplatePlan[], writer: Writer, log: (l: LogLine) => void): Promise<{ done: number; failed: number }> {
  let done = 0;
  let failed = 0;
  const written = new Set<string>();
  const bump = (ok: boolean): void => { if (ok) done++; else failed++; };

  log(line('info', 'Étape 1 : templates'));
  for (const plan of plans) {
    const t = plan.template;
    if (plan.action === 'error') { log(line('error', 'Template ignoré (erreur d’analyse) : {0}', t.name)); failed++; continue; }
    try {
      if (plan.action === 'create') {
        await writer.createTemplate(t.id, templateColumns(t));
        log(line('ok', 'Template créé : {0}', t.name));
        written.add(t.id);
        bump(true);
      } else if (plan.action === 'update') {
        const old = await writer.existingTemplate(t.id);
        const d = old ? diffTemplate(old, t) : { columns: templateColumns(t), labels: [], stateChange: false };
        if (Object.keys(d.columns).length) await writer.updateTemplate(t.id, d.columns);
        log(line('ok', 'Template mis à jour : {0}', t.name));
        written.add(t.id);
        bump(true);
      } else {
        written.add(t.id);
        log(line('info', 'Template identique : {0}', t.name));
      }
    } catch (e) {
      bump(false);
      plan.action = 'error';
      log(line('error', 'Template en erreur : {0} — {1}', t.name, reason(e)));
    }
  }

  log(line('info', 'Étape 2 : paramètres'));
  for (const plan of plans) {
    if (!written.has(plan.template.id)) continue;
    for (const pp of plan.params) {
      const p = pp.param;
      if (pp.action === 'error') { log(line('error', 'Paramètre ignoré (erreur d’analyse) : {0}', p.key)); failed++; continue; }
      try {
        if (pp.action === 'create') {
          await writer.createParam(plan.template.id, p.id, paramColumns(p, pp.viewId));
          log(line('ok', 'Paramètre créé : {0}.{1}', plan.template.name, p.key));
          bump(true);
        } else if (pp.action === 'update') {
          const old = (await writer.existingParams(plan.template.id)).find((o) => o.id === p.id);
          const d = old ? diffParam(old, p, pp.viewId) : { columns: paramColumns(p, pp.viewId), labels: [], stateChange: false };
          if (Object.keys(d.columns).length) await writer.updateParam(p.id, d.columns);
          log(line('ok', 'Paramètre mis à jour : {0}.{1}', plan.template.name, p.key));
          bump(true);
        }
      } catch (e) {
        bump(false);
        pp.action = 'error';
        log(line('error', 'Paramètre en erreur : {0}.{1} — {2}', plan.template.name, p.key, reason(e)));
      }
    }
  }

  log(line('info', 'Étape 3 : état'));
  for (const plan of plans) {
    if (!written.has(plan.template.id)) continue;
    const t = plan.template;
    try {
      const old = await writer.existingTemplate(t.id);
      if (old && old.state !== t.state) {
        await writer.setState('template', t.id, t.state);
        log(line('ok', t.state === 1 ? 'Template désactivé : {0}' : 'Template activé : {0}', t.name));
      }
      const oldParams = await writer.existingParams(t.id);
      for (const pp of plan.params) {
        if (pp.action === 'error') continue;
        const o = oldParams.find((x) => x.id === pp.param.id);
        if (o && o.state !== pp.param.state) {
          await writer.setState('parameter', pp.param.id, pp.param.state);
          log(line('ok', pp.param.state === 1 ? 'Paramètre désactivé : {0}.{1}' : 'Paramètre activé : {0}.{1}', t.name, pp.param.key));
        }
      }
    } catch (e) {
      failed++;
      log(line('error', 'État en erreur : {0} — {1}', t.name, reason(e)));
    }
  }
  log(line(failed ? 'error' : 'ok', 'Terminé : {0} élément(s) écrit(s), {1} en erreur.', done, failed));
  return { done, failed };
}

export function fileName(environment: string, now = new Date()): string {
  const env = environment.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'environnement';
  return `ksga-emailtemplates-${env}-${now.toISOString().slice(0, 10)}.json`;
}

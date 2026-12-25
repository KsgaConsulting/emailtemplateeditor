import { Injectable } from '@angular/core';
import { AppInfo, AppSettings, ButtonAction, ButtonInfo, ButtonSpec, CommandInfo, ImageResource, Cell, TableInfo, DEFAULT_SETTINGS, Def, DraftEmail, EnvVar, Launch, TemplateInfo, templateMode, ParamDef, datePolicy, paramType, parseChoices, FieldMeta, LookupMeta, OptionMeta, RecordHit, RelationMeta, RecordInfo, TestData, catalog, emptyDefinition } from './model';
import { tr } from './i18n';
import { ExportParam, ExportTemplate, PARAM_COLUMNS, TEMPLATE_COLUMNS, Target, TemplateRow, Writer, paramFromRow, templateFromRow } from './transfer';

export interface LoadResult {
  record: RecordInfo;
  json: string | null;
}

export abstract class Repository {
  abstract readonly isLocal: boolean;
  abstract load(id: string): Promise<LoadResult>;
  abstract saveJson(id: string, json: string): Promise<void>;
  abstract fields(entity: string): Promise<FieldMeta[]>;
  abstract lookups(entity: string): Promise<LookupMeta[]>;
  abstract options(entity: string, attribute: string, type: string): Promise<OptionMeta[]>;
  abstract relations(entity: string): Promise<RelationMeta[]>;
  abstract entityLabels(): Promise<Record<string, string>>;
  abstract envVariables(): Promise<EnvVar[]>;
  abstract parameters(templateId: string): Promise<ParamDef[]>;
  abstract readonly canPick: boolean;
  abstract pickRecord(entity: string, viewId?: string): Promise<RecordHit | null>;
  abstract searchRecords(entity: string, text: string): Promise<RecordHit[]>;
  abstract loadTestData(def: Def, entity: string, id: string, paramIds?: Record<string, string>): Promise<TestData>;
  abstract templates(entity: string): Promise<TemplateInfo[]>;
  abstract createDraftEmail(mail: DraftEmail): Promise<string>;
  abstract settings(): Promise<AppSettings>;
  abstract saveSettings(s: AppSettings): Promise<void>;
  abstract tables(): Promise<TableInfo[]>;
  abstract apps(): Promise<AppInfo[]>;
  abstract buttons(): Promise<ButtonInfo[]>;
  abstract createButton(spec: ButtonSpec): Promise<void>;
  abstract commandBar(table: string, appId: string): Promise<CommandInfo[]>;
  abstract scripts(): Promise<string[]>;
  abstract removeButton(id: string): Promise<void>;
  abstract updateButton(id: string, spec: ButtonSpec): Promise<boolean>;
  abstract setButtonSequence(id: string, sequence: number): Promise<void>;
  abstract images(): Promise<ImageResource[]>;
  abstract uploadIcon(fileName: string, svg: string): Promise<string>;
  abstract templateTables(): Promise<{ name: string; count: number }[]>;
  abstract publishButtons(): Promise<void>;
  abstract userName(): string;
  abstract graphIdentity(): Promise<{ hint: string; objectId: string }>;
  abstract sendEmail(id: string): Promise<void>;
  abstract recordLabel(entity: string, id: string): Promise<string>;
  abstract openEmail(id: string): Promise<void>;
  abstract openSettings(): void;
  abstract closeDialog(): boolean;
  abstract environmentName(): string;
  abstract transferList(): Promise<TemplateRow[]>;
  abstract exportTemplates(ids: string[]): Promise<ExportTemplate[]>;
  abstract transferTarget(): Target;
  abstract transferWriter(): Writer;
}

const TABLE = 'ksga_emailtemplate';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function launchMode(search: string): 'selector' | 'settings' | 'transfer' | null {
  const q = new URLSearchParams(search);
  if (q.get('mode') === 'settings') return 'settings';
  if (q.get('mode') === 'transfer') return 'transfer';
  const data = q.get('data');
  if (!data) return null;
  try {
    const m = JSON.parse(data)?.mode;
    return m === 'settings' ? 'settings' : m === 'transfer' ? 'transfer' : readLaunch(search) ? 'selector' : null;
  } catch {
    return null;
  }
}

export function readTransfer(search: string): { tab: 'export' | 'import'; ids: string[] } {
  const q = new URLSearchParams(search);
  let tab: string = q.get('tab') ?? '';
  let ids: unknown[] = [];
  try {
    const o = JSON.parse(q.get('data') ?? '{}');
    if (typeof o.tab === 'string') tab = o.tab;
    if (Array.isArray(o.ids)) ids = o.ids;
  } catch { }
  const clean = ids.map((v) => String(v).replace(/[{}]/g, '').toLowerCase()).filter((v) => GUID.test(v));
  return { tab: tab === 'import' ? 'import' : 'export', ids: [...new Set(clean)] };
}

export function readLaunch(search: string): Launch | null {
  const data = new URLSearchParams(search).get('data');
  if (!data) return null;
  try {
    const o = JSON.parse(data);
    if (o?.mode !== 'selector') return null;
    const id = String(o.id ?? '').replace(/[{}]/g, '').toLowerCase();
    const entity = String(o.entity ?? '');
    if (!GUID.test(id) || !/^[a-z_][a-z0-9_]*$/i.test(entity)) return null;
    const categories = Array.isArray(o.categories) ? o.categories.map((c: unknown) => String(c).trim()).filter(Boolean) : [];
    const tid = o.templateId ? String(o.templateId).replace(/[{}]/g, '').toLowerCase() : '';
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.params ?? {})) if (v !== null && v !== undefined) params[k] = String(v);
    const templateId = GUID.test(tid) ? tid : undefined;
    return { mode: 'selector', entity, id, categories, templateId, params, action: templateId && (o.action === 'open' || o.action === 'send') ? o.action : undefined };
  } catch {
    return null;
  }
}

export function readContext(search: string): { id: string; entity: string } | null {
  const q = new URLSearchParams(search);
  let id = q.get('id') ?? '';
  let entity = TABLE;
  const data = q.get('data');
  if (data) {
    try {
      const o = JSON.parse(data);
      if (typeof o.id === 'string') id = o.id;
      if (typeof o.entity === 'string') entity = o.entity;
    } catch {
      return null;
    }
  }
  id = id.replace(/[{}]/g, '').toLowerCase();
  return GUID.test(id) ? { id, entity } : null;
}

function findXrm(): any {
  const candidates = [() => window, () => window.parent, () => window.top];
  for (const get of candidates) {
    try {
      const x = (get() as any)?.Xrm;
      if (x?.WebApi) return x;
    } catch {
    }
  }
  return null;
}

export function hasXrm(): boolean {
  return findXrm() !== null;
}

const ENV_TYPE: Record<number, string> = { 100000000: 'String', 100000001: 'Number', 100000002: 'Boolean', 100000003: 'JSON', 100000004: 'DataSource' };

const SKIP_TYPES = new Set([
  'Lookup', 'Owner', 'Customer', 'Virtual', 'EntityName', 'Uniqueidentifier', 'ManagedProperty', 'PartyList', 'CalendarRules', 'Image', 'File',
]);

@Injectable({ providedIn: 'root' })
export class XrmRepository extends Repository {
  readonly isLocal = false;
  private readonly xrm = findXrm();
  private readonly cache = new Map<string, Promise<Def>>();

  private get baseUrl(): string {
    return this.xrm.Utility.getGlobalContext().getClientUrl();
  }

  async load(id: string): Promise<LoadResult> {
    const r = await this.xrm.WebApi.retrieveRecord(TABLE, id, '?$select=ksga_name,ksga_entityname,ksga_tags,ksga_jsontemplate');
    const categories = String(r.ksga_tags ?? '').split('|').map((s: string) => s.trim()).filter(Boolean);
    return {
      record: { id, name: String(r.ksga_name ?? ''), entityName: String(r.ksga_entityname ?? ''), categories },
      json: r.ksga_jsontemplate ?? null,
    };
  }

  async saveJson(id: string, json: string): Promise<void> {
    await this.xrm.WebApi.updateRecord(TABLE, id, { ksga_jsontemplate: json });
  }

  private get(path: string): Promise<Def> {
    let p = this.cache.get(path);
    if (!p) {
      p = fetch(`${this.baseUrl}/api/data/v9.2/${path}`, { headers: { Accept: 'application/json' }, credentials: 'include' }).then(async (res) => {
        if (!res.ok) {
          this.cache.delete(path);
          throw new Error(tr('Métadonnées indisponibles ({0})', res.status));
        }
        return res.json();
      });
      this.cache.set(path, p);
    }
    return p;
  }

  async fields(entity: string): Promise<FieldMeta[]> {
    const j = await this.get(
      `EntityDefinitions(LogicalName='${encodeURIComponent(entity)}')/Attributes?$select=LogicalName,AttributeType,DisplayName,AttributeOf,IsValidForRead,IsValidForAdvancedFind,SourceType`,
    );
    return (j.value as Def[])
      .filter((a) => !a.AttributeOf && a.IsValidForRead && (a.IsValidForAdvancedFind?.Value !== false || a.SourceType === 0) && !SKIP_TYPES.has(a.AttributeType))
      .map((a) => ({ name: a.LogicalName, label: a.DisplayName?.UserLocalizedLabel?.Label ?? '', type: a.AttributeType }))
      .filter((a) => a.label)
      .sort((a, b) => Number(a.label.startsWith('(Deprecated)')) - Number(b.label.startsWith('(Deprecated)')) || a.label.localeCompare(b.label, 'fr'));
  }

  async lookups(entity: string): Promise<LookupMeta[]> {
    const j = await this.get(
      `EntityDefinitions(LogicalName='${encodeURIComponent(entity)}')/Attributes/Microsoft.Dynamics.CRM.LookupAttributeMetadata?$select=LogicalName,Targets,DisplayName,AttributeOf,IsValidForRead,IsLogical`,
    );
    const out: LookupMeta[] = [];
    for (const a of j.value as Def[]) {
      if (a.AttributeOf || !a.IsValidForRead) continue;
      const label = a.DisplayName?.UserLocalizedLabel?.Label;
      if (!label) continue;
      for (const target of a.Targets ?? []) out.push({ via: a.LogicalName, label, target, ...(a.IsLogical ? { logical: true } : {}) });
    }
    return out.sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }

  async options(entity: string, attribute: string, type: string): Promise<OptionMeta[]> {
    const cast = { Picklist: 'PicklistAttributeMetadata', State: 'StateAttributeMetadata', Status: 'StatusAttributeMetadata', Boolean: 'BooleanAttributeMetadata' }[type];
    if (!cast) return [];
    const label = (l: Def) => l?.Label?.UserLocalizedLabel?.Label ?? '';
    const j = await this.get(
      `EntityDefinitions(LogicalName='${encodeURIComponent(entity)}')/Attributes(LogicalName='${encodeURIComponent(attribute)}')/Microsoft.Dynamics.CRM.${cast}?$select=LogicalName&$expand=OptionSet`,
    );
    const set = j.OptionSet ?? {};
    if (type === 'Boolean') {
      return [
        { value: 'true', label: label(set.TrueOption) || 'Oui' },
        { value: 'false', label: label(set.FalseOption) || 'Non' },
      ];
    }
    return ((set.Options ?? []) as Def[]).map((o) => ({ value: String(o.Value), label: label(o) || String(o.Value) }));
  }

  async relations(entity: string): Promise<RelationMeta[]> {
    const j = await this.get(`EntityDefinitions(LogicalName='${encodeURIComponent(entity)}')/OneToManyRelationships?$select=SchemaName,ReferencingEntity,ReferencingAttribute`);
    return (j.value as Def[]).map((x) => ({ entity: x.ReferencingEntity, lookup: x.ReferencingAttribute, schemaName: x.SchemaName }));
  }

  async entityLabels(): Promise<Record<string, string>> {
    const j = await this.get('EntityDefinitions?$select=LogicalName,DisplayName');
    return Object.fromEntries((j.value as Def[]).map((e) => [e.LogicalName, e.DisplayName?.UserLocalizedLabel?.Label ?? '']));
  }

  async envVariables(): Promise<EnvVar[]> {
    const j = await this.get(
      'environmentvariabledefinitions?$select=schemaname,displayname,type,defaultvalue&$expand=environmentvariabledefinition_environmentvariablevalue($select=value)&$filter=type ne 100000005&$orderby=schemaname',
    );
    return (j.value as Def[]).map((x) => ({
      name: String(x.schemaname),
      label: String(x.displayname || x.schemaname),
      type: ENV_TYPE[x.type] ?? 'String',
      value: String(x.environmentvariabledefinition_environmentvariablevalue?.[0]?.value ?? x.defaultvalue ?? ''),
    }));
  }

  async parameters(templateId: string): Promise<ParamDef[]> {
    const id = templateId.replace(/[{}]/g, '');
    const j = await this.get(
      `ksga_emailtemplateparameters?$select=ksga_name,ksga_key,ksga_type,ksga_required,ksga_choices,ksga_lookuptable,ksga_lookupviewid,ksga_maxrecords,ksga_lines,ksga_min,ksga_max,ksga_withtime,ksga_datepolicy,ksga_hint,ksga_sortorder&$filter=_ksga_templateid_value eq ${id} and statecode eq 0&$orderby=ksga_sortorder asc,ksga_name asc`,
    );
    return (j.value as Def[]).filter((x) => x.ksga_key).map((x) => {
      const type = paramType(x.ksga_type);
      const p: ParamDef = { key: String(x.ksga_key), label: String(x.ksga_name || x.ksga_key), type, required: !!x.ksga_required };
      if (type === 'choice' || type === 'choices') p.choices = parseChoices(x.ksga_choices);
      if (type === 'text' && Number(x.ksga_lines) > 1) p.lines = Number(x.ksga_lines);
      if ((type === 'int' || type === 'decimal' || type === 'float' || type === 'money')) {
        if (x.ksga_min !== null && x.ksga_min !== undefined) p.min = Number(x.ksga_min);
        if (x.ksga_max !== null && x.ksga_max !== undefined) p.max = Number(x.ksga_max);
      }
      if (type === 'date') {
        if (x.ksga_withtime) p.withTime = true;
        if (datePolicy(x.ksga_datepolicy) !== 'any') p.datePolicy = datePolicy(x.ksga_datepolicy);
      }
      if (type === 'lookup' && x.ksga_lookuptable) {
        p.lookupTable = String(x.ksga_lookuptable);
        if (x.ksga_lookupviewid) p.lookupViewId = String(x.ksga_lookupviewid).replace(/[{}]/g, '').toLowerCase();
        p.maxRecords = Number(x.ksga_maxrecords) > 0 ? Number(x.ksga_maxrecords) : 50;
      }
      if (x.ksga_hint) p.hint = String(x.ksga_hint);
      return p;
    });
  }

  async templates(entity: string): Promise<TemplateInfo[]> {
    if (!SAFE.test(entity)) throw new Error(tr('Nom de table invalide : {0}', entity));
    const filter = encodeURIComponent(`ksga_entityname eq '${entity}' and statecode eq 0`);
    const j = await this.getData(`ksga_emailtemplates?$select=ksga_name,ksga_tags,ksga_categories,ksga_order,ksga_description,ksga_mode&$filter=${filter}&$orderby=ksga_name`);
    const rank = (x: Def): number => (x.ksga_order === null || x.ksga_order === undefined ? Number.MAX_SAFE_INTEGER : Number(x.ksga_order));
    const sorted = [...(j.value as Def[])].sort((a, b) => rank(a) - rank(b) || String(a.ksga_name ?? '').localeCompare(String(b.ksga_name ?? '')));
    return sorted.map((x) => ({
      id: String(x.ksga_emailtemplateid),
      name: String(x.ksga_name ?? ''),
      categories: String(x.ksga_tags ?? '').split('|').map((c) => c.trim()).filter(Boolean),
      category: String(x.ksga_categories ?? '').trim(),
      order: x.ksga_order === null || x.ksga_order === undefined ? null : Number(x.ksga_order),
      description: String(x.ksga_description ?? ''),
      mode: templateMode(x.ksga_mode),
    }));
  }

  async createDraftEmail(mail: DraftEmail): Promise<string> {
    const info = await this.entityInfo(mail.regarding.entity);
    const userId = String(this.xrm.Utility.getGlobalContext().userSettings.userId).replace(/[{}]/g, '').toLowerCase();
    const parties: Def[] = [{ participationtypemask: 1, 'partyid_systemuser@odata.bind': `/systemusers(${userId})` }];
    const found = new Map<string, Def>();
    await Promise.all([...new Set([...mail.to, ...mail.cc, ...mail.bcc])].map(async (a) => { found.set(a.toLowerCase(), await this.resolveParty(a)); }));
    const add = (mask: number, list: string[]) => list.forEach((a) => parties.push({ participationtypemask: mask, addressused: a, ...found.get(a.toLowerCase()) }));
    add(2, mail.to);
    add(3, mail.cc);
    add(4, mail.bcc);
    const body: Def = { subject: mail.subject, description: mail.html, directioncode: true, email_activity_parties: parties };
    body[`regardingobjectid_${mail.regarding.entity}_email@odata.bind`] = `/${info.set}(${mail.regarding.id})`;
    const r = await this.xrm.WebApi.createRecord('email', body);
    return String(r.id).replace(/[{}]/g, '').toLowerCase();
  }

  private async resolveParty(address: string): Promise<Def> {
    const quoted = address.replace(/'/g, "''");
    const tries = [
      { set: 'contacts', id: 'contactid', column: 'emailaddress1', nav: 'contact' },
      { set: 'systemusers', id: 'systemuserid', column: 'internalemailaddress', nav: 'systemuser' },
      { set: 'leads', id: 'leadid', column: 'emailaddress1', nav: 'lead' },
      { set: 'accounts', id: 'accountid', column: 'emailaddress1', nav: 'account' },
    ];
    for (const t of tries) {
      try {
        const filter = encodeURIComponent(`${t.column} eq '${quoted}'`);
        const j = await this.getData(`${t.set}?$select=${t.id}&$filter=${filter}&$top=1`);
        const hit = (j.value as Def[])[0];
        if (hit) return { [`partyid_${t.nav}@odata.bind`]: `/${t.set}(${hit[t.id]})` };
      } catch {
      }
    }
    return {};
  }

  userName(): string {
    try {
      return String(this.xrm.Utility.getGlobalContext().userSettings.userName ?? '');
    } catch {
      return '';
    }
  }

  async graphIdentity(): Promise<{ hint: string; objectId: string }> {
    const fallback = this.userName();
    try {
      const id = String(this.xrm.Utility.getGlobalContext().userSettings.userId).replace(/[{}]/g, '');
      if (!GUID_RE.test(id)) return { hint: fallback, objectId: '' };
      const j = await this.getData(`systemusers(${id})?$select=domainname,azureactivedirectoryobjectid`);
      return { hint: String(j.domainname || fallback), objectId: String(j.azureactivedirectoryobjectid ?? '') };
    } catch {
      return { hint: fallback, objectId: '' };
    }
  }

  async settings(): Promise<AppSettings> {
    const j = await this.getData(`environmentvariabledefinitions?$select=schemaname,defaultvalue&$expand=environmentvariabledefinition_environmentvariablevalue($select=value)&$filter=startswith(schemaname,'ksga_')`);
    const v = (name: string, fallback: string): string => {
      const d = (j.value as Def[]).find((x) => x.schemaname === name);
      return String(d?.environmentvariabledefinition_environmentvariablevalue?.[0]?.value ?? d?.defaultvalue ?? fallback);
    };
    return {
      delivery: ((): AppSettings['delivery'] => { const d = v('ksga_Delivery', 'crm').trim().toLowerCase(); return d === 'graph' || d === 'both' || d === 'link' ? d : 'crm'; })(),
      graphSignIn: v('ksga_GraphSignIn', 'sso').trim().toLowerCase() === 'popup' ? 'popup' : 'sso',
      selector: v('ksga_SelectorStyle', 'advanced').trim().toLowerCase() === 'simple' ? 'simple' : 'advanced',
      graphClientId: v('ksga_GraphClientId', '').trim(),
      graphTenantId: v('ksga_GraphTenantId', DEFAULT_SETTINGS.graphTenantId).trim() || DEFAULT_SETTINGS.graphTenantId,
      allowSend: ['yes', 'true', '1'].includes(v('ksga_AllowSend', 'no').trim().toLowerCase()),
    };
  }

  async saveSettings(s: AppSettings): Promise<void> {
    const values: Record<string, string> = { ksga_Delivery: s.delivery, ksga_GraphSignIn: s.graphSignIn, ksga_SelectorStyle: s.selector, ksga_GraphClientId: s.graphClientId.trim(), ksga_GraphTenantId: s.graphTenantId.trim() || DEFAULT_SETTINGS.graphTenantId, ksga_AllowSend: s.allowSend ? 'yes' : 'no' };
    const defs = await this.getData(`environmentvariabledefinitions?$select=schemaname,environmentvariabledefinitionid&$expand=environmentvariabledefinition_environmentvariablevalue($select=environmentvariablevalueid)&$filter=startswith(schemaname,'ksga_')`);
    for (const [name, value] of Object.entries(values)) {
      const d = (defs.value as Def[]).find((x) => x.schemaname === name);
      if (!d) throw new Error(tr('Variable d’environnement introuvable : {0}', name));
      const existing = d.environmentvariabledefinition_environmentvariablevalue?.[0]?.environmentvariablevalueid;
      if (existing) await this.xrm.WebApi.updateRecord('environmentvariablevalue', existing, { value });
      else await this.xrm.WebApi.createRecord('environmentvariablevalue', { value, 'EnvironmentVariableDefinitionId@odata.bind': `/environmentvariabledefinitions(${d.environmentvariabledefinitionid})` });
    }
  }

  async tables(): Promise<TableInfo[]> {
    const j = await this.get('EntityDefinitions?$select=LogicalName,DisplayName,IsCustomEntity,IsManaged&$filter=IsValidForAdvancedFind eq true');
    return (j.value as Def[])
      .map((e) => ({ name: String(e.LogicalName), label: String(e.DisplayName?.UserLocalizedLabel?.Label || e.LogicalName), custom: !!e.IsCustomEntity && !e.IsManaged }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  async apps(): Promise<AppInfo[]> {
    const j = await this.getData('appmodules?$select=name,appmoduleid&$filter=statecode eq 0 and clienttype eq 4&$orderby=name');
    return (j.value as Def[]).map((a) => ({ id: String(a.appmoduleid), name: String(a.name) }));
  }

  async buttons(): Promise<ButtonInfo[]> {
    const apps = await this.apps().catch(() => [] as AppInfo[]);
    const j = await this.getData(`appactions?$select=appactionid,buttonlabeltext,buttontooltiptitle,buttontooltipdescription,contextvalue,fonticon,onclickeventjavascriptparameters,_appmoduleid_value,sequence&$filter=onclickeventjavascriptfunctionname eq 'Ksga.EmailTemplate.Selector.openFromForm'&$orderby=contextvalue,sequence`);
    return (j.value as Def[]).map((a) => {
      let categories: string[] = [];
      let ruleWebResource = '';
      let ruleFunction = '';
      let templateId = '';
      let action: ButtonAction = 'select';
      try {
        const p = (JSON.parse(String(a.onclickeventjavascriptparameters ?? '[]')) as Def[]).find((x) => x.type === 21);
        const strings = (JSON.parse(String(a.onclickeventjavascriptparameters ?? '[]')) as Def[]).filter((x) => x.type === 21).map((x) => String(x.value ?? ''));
        categories = String(p?.value ?? '').split('|').map((c) => c.trim()).filter(Boolean);
        ruleWebResource = strings[3] ?? '';
        ruleFunction = strings[4] ?? '';
        templateId = strings[1] ?? '';
        action = strings[5] === 'open' || strings[5] === 'send' ? strings[5] : 'select';
      } catch { }
      const appId = String(a._appmoduleid_value ?? '');
      return {
        id: String(a.appactionid), table: String(a.contextvalue ?? ''), appId, appName: apps.find((x) => x.id === appId)?.name ?? appId,
        label: String(a.buttonlabeltext ?? ''), title: String(a.buttontooltiptitle ?? ''), subtitle: String(a.buttontooltipdescription ?? ''), categories, icon: String(a.fonticon ?? '').replace('$webresource:', ''),
        sequence: Number(a.sequence ?? 0), ruleWebResource, ruleFunction, templateId, action,
      };
    });
  }

  async createButton(spec: ButtonSpec): Promise<void> {
    if (!SAFE.test(spec.table)) throw new Error(tr('Nom de table invalide : {0}', spec.table));
    const wr = await this.getData("webresourceset?$select=webresourceid&$filter=name eq 'ksga_EmailTemplateButton.js'");
    const wrId = wr.value?.[0]?.webresourceid;
    if (!wrId) throw new Error(tr('La ressource web du sélecteur est introuvable.'));
    const tag = Date.now().toString(36);
    const uniquename = `ksga_EmailTemplateSelector_${spec.table}_${tag}`;
    const rule = !!(spec.ruleWebResource && spec.ruleFunction);
    const params = this.buttonParams([spec.categories.join('|'), spec.templateId ?? '', '', rule ? spec.ruleWebResource ?? '' : '', rule ? spec.ruleFunction ?? '' : '', spec.templateId && spec.action && spec.action !== 'select' ? spec.action : '', uniquename]);
    const body: Def = {
      'AppModuleId@odata.bind': `/appmodules(${spec.appId})`,
      'OnClickEventJavaScriptWebResourceId@odata.bind': `/webresourceset(${wrId})`,
      uniquename, name: `ksga.${spec.table}.EmailTemplateSelector.${tag}`,
      context: 1, contextvalue: spec.table, location: 0, type: 0, sequence: spec.sequence ?? 30, hidden: false, isdisabled: false, visibilitytype: 0,
      buttonlabeltext: spec.label, buttontooltiptitle: spec.title?.trim() || spec.label, buttonaccessibilitytext: spec.label,
      buttontooltipdescription: spec.subtitle?.trim() || 'Choose an email template for this record.',
      fonticon: `$webresource:${spec.icon}`,
      onclickeventtype: 2, onclickeventjavascriptfunctionname: 'Ksga.EmailTemplate.Selector.openFromForm', onclickeventjavascriptparameters: JSON.stringify(params),
    };
    await this.xrm.WebApi.createRecord('appaction', body);
  }

  async commandBar(table: string, appId: string): Promise<CommandInfo[]> {
    if (!SAFE.test(table)) return [];
    const appFilter = GUID_RE.test(appId) ? ` and (_appmoduleid_value eq ${appId} or _appmoduleid_value eq null)` : "";
    const j = await this.getData(`appactions?$select=name,buttonlabeltext,sequence,contextvalue,fonticon,onclickeventjavascriptfunctionname&$filter=location eq 0 and type eq 0 and hidden eq false${appFilter} and (contextvalue eq '${table}' or contains(name,'Mscrm.Form.{!EntityLogicalName}.') or contains(name,'Mscrm.Form.${table}.'))&$orderby=sequence`);
    const seen = new Set<string>();
    return (j.value as Def[])
      .map((a) => ({ id: String(a.appactionid), label: String(a.buttonlabeltext || String(a.name).split('.').pop()), sequence: Number(a.sequence ?? 0), ours: a.onclickeventjavascriptfunctionname === 'Ksga.EmailTemplate.Selector.openFromForm', icon: String(a.fonticon ?? '').startsWith('$webresource:') ? String(a.fonticon).replace('$webresource:', '') : '' }))
      .filter((c) => { if (c.ours) return true; if (/[{}]/.test(c.label) || seen.has(c.label)) return false; seen.add(c.label); return true; });
  }

  async scripts(): Promise<string[]> {
    const j = await this.getData('webresourceset?$select=name&$filter=webresourcetype eq 3&$orderby=name');
    return (j.value as Def[]).map((w) => String(w.name));
  }

  async removeButton(id: string): Promise<void> {
    if (!GUID_RE.test(id)) throw new Error(tr('Identifiant (GUID) invalide.'));
    await this.xrm.WebApi.deleteRecord('appaction', id);
  }

  async updateButton(id: string, spec: ButtonSpec): Promise<boolean> {
    if (!GUID_RE.test(id)) throw new Error(tr('Identifiant (GUID) invalide.'));
    const cur = await this.getData(`appactions(${id})?$select=uniquename,onclickeventjavascriptparameters,buttonlabeltext,buttontooltiptitle,buttontooltipdescription,fonticon,sequence`);
    let old: string[] = [];
    try { old = (JSON.parse(String(cur.onclickeventjavascriptparameters ?? '[]')) as Def[]).filter((x) => x.type === 21).map((x) => String(x.value ?? '')); } catch { }
    const rule = !!(spec.ruleWebResource && spec.ruleFunction);
    const key = old[6] || String(cur.uniquename ?? '');
    const params = this.buttonParams([spec.categories.join('|'), spec.templateId ?? '', old[2] ?? '', rule ? spec.ruleWebResource ?? '' : '', rule ? spec.ruleFunction ?? '' : '', spec.templateId && spec.action && spec.action !== 'select' ? spec.action : '', key]);
    const label = spec.label;
    const title = spec.title?.trim() || spec.label;
    const subtitle = spec.subtitle?.trim() || 'Choose an email template for this record.';
    const fonticon = `$webresource:${spec.icon}`;
    const sequence = Math.max(1, Math.round(spec.sequence ?? 30));
    const needsPublish = !old[6] || String(cur.buttonlabeltext ?? '') !== label || String(cur.buttontooltiptitle ?? '') !== title || String(cur.buttontooltipdescription ?? '') !== subtitle || String(cur.fonticon ?? '') !== fonticon || Number(cur.sequence ?? 0) !== sequence;
    await this.xrm.WebApi.updateRecord('appaction', id, {
      buttonlabeltext: label, buttontooltiptitle: title, buttonaccessibilitytext: label, buttontooltipdescription: subtitle,
      fonticon, sequence, onclickeventjavascriptparameters: JSON.stringify(params),
    });
    return needsPublish;
  }

  async setButtonSequence(id: string, sequence: number): Promise<void> {
    if (!GUID_RE.test(id)) throw new Error(tr('Identifiant (GUID) invalide.'));
    await this.xrm.WebApi.updateRecord('appaction', id, { sequence: Math.max(1, Math.round(sequence)) });
  }

  private buttonParams(strings: string[]): Def[] {
    const s = [...strings];
    while (s.length && !s[s.length - 1]) s.pop();
    return [{ type: 5, value: null }, ...s.map((value) => ({ type: 21, value }))];
  }

  async uploadIcon(fileName: string, svg: string): Promise<string> {
    const slug = fileName.replace(/\.svg$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'icon';
    const name = `ksga_icon_${slug}.svg`;
    const bytes = new TextEncoder().encode(svg);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const content = btoa(bin);
    const found = await this.getData(`webresourceset?$select=webresourceid&$filter=name eq '${name}'`);
    let id = found.value?.[0]?.webresourceid as string | undefined;
    if (id) await this.xrm.WebApi.updateRecord('webresource', id, { content });
    else id = (await this.xrm.WebApi.createRecord('webresource', { name, displayname: name, webresourcetype: 11, content })).id;
    const xml = `<importexportxml><webresources><webresource>{${id}}</webresource></webresources></importexportxml>`;
    const res = await fetch(`${this.baseUrl}/api/data/v9.2/PublishXml`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ParameterXml: xml }) });
    if (!res.ok) throw new Error(tr('Requête refusée ({0})', res.status));
    return name;
  }

  async images(): Promise<ImageResource[]> {
    const j = await this.getData('webresourceset?$select=name,ismanaged&$filter=webresourcetype eq 11 or webresourcetype eq 5&$orderby=name');
    return (j.value as Def[]).map((w) => ({ name: String(w.name), managed: !!w.ismanaged }));
  }

  async templateTables(): Promise<{ name: string; count: number }[]> {
    const j = await this.getData('ksga_emailtemplates?$select=ksga_entityname&$filter=statecode eq 0');
    const counts = new Map<string, number>();
    for (const r of j.value as Def[]) {
      const n = String(r.ksga_entityname ?? '').trim();
      if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    return [...counts.entries()].map(([name, count]) => ({ name, count }));
  }

  async publishButtons(): Promise<void> {
    const res = await fetch(`${this.baseUrl}/api/data/v9.2/PublishAllXml`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!res.ok) throw new Error(tr('Requête refusée ({0})', res.status));
  }

  environmentName(): string {
    try {
      return new URL(this.baseUrl).host;
    } catch {
      return '';
    }
  }

  async transferList(): Promise<TemplateRow[]> {
    const [t, p] = await Promise.all([
      this.getData('ksga_emailtemplates?$select=ksga_name,ksga_entityname,ksga_tags,statecode&$orderby=ksga_entityname,ksga_name'),
      this.getData('ksga_emailtemplateparameters?$select=_ksga_templateid_value'),
    ]);
    const counts = new Map<string, number>();
    for (const r of p.value as Def[]) {
      const k = String(r._ksga_templateid_value ?? '').toLowerCase();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return (t.value as Def[]).map((r) => ({
      id: String(r.ksga_emailtemplateid).toLowerCase(),
      name: String(r.ksga_name ?? ''),
      entityName: String(r.ksga_entityname ?? ''),
      tags: String(r.ksga_tags ?? '').split('|').map((c) => c.trim()).filter(Boolean),
      state: Number(r.statecode) === 1 ? 1 : 0,
      params: counts.get(String(r.ksga_emailtemplateid).toLowerCase()) ?? 0,
    }));
  }

  private async viewName(id: string): Promise<string | undefined> {
    try {
      const j = await this.getData(`savedqueries(${id})?$select=name`);
      return j.name ? String(j.name) : undefined;
    } catch {
      return undefined;
    }
  }

  private async paramsOf(templateId: string, withViewName: boolean): Promise<ExportParam[]> {
    const j = await this.getData(
      `ksga_emailtemplateparameters?$select=ksga_emailtemplateparameterid,${PARAM_COLUMNS}&$filter=_ksga_templateid_value eq ${templateId}&$orderby=ksga_sortorder asc,ksga_name asc`,
    );
    return Promise.all((j.value as Def[]).map(async (r) => paramFromRow(r, withViewName && r.ksga_lookupviewid ? await this.viewName(String(r.ksga_lookupviewid).replace(/[{}]/g, '')) : undefined)));
  }

  async exportTemplates(ids: string[]): Promise<ExportTemplate[]> {
    const out: ExportTemplate[] = [];
    for (const id of ids.filter((x) => GUID_RE.test(x))) {
      const row = await this.getData(`ksga_emailtemplates(${id})?$select=${TEMPLATE_COLUMNS}`);
      out.push(templateFromRow({ ...row, ksga_emailtemplateid: id }, await this.paramsOf(id, true)));
    }
    return out;
  }

  transferTarget(): Target {
    const entities = new Map<string, Promise<boolean>>();
    const attributes = new Map<string, Promise<Set<string>>>();
    const lookups = new Map<string, Promise<Map<string, string>>>();
    let envNames: Promise<Set<string>> | null = null;
    const notFound = (e: unknown): boolean => /404|introuvable|not found|0x80060888/i.test(String((e as Error)?.message ?? e));
    const attrs = (entity: string): Promise<Set<string>> => {
      if (!attributes.has(entity)) {
        attributes.set(entity, this.getData(`EntityDefinitions(LogicalName='${encodeURIComponent(entity)}')/Attributes?$select=LogicalName`).then((j) => new Set((j.value as Def[]).map((a) => String(a.LogicalName).toLowerCase()))).catch(() => new Set<string>()));
      }
      return attributes.get(entity) as Promise<Set<string>>;
    };
    const lookupMap = (entity: string): Promise<Map<string, string>> => {
      if (!lookups.has(entity)) {
        lookups.set(entity, this.getData(`EntityDefinitions(LogicalName='${encodeURIComponent(entity)}')/Attributes/Microsoft.Dynamics.CRM.LookupAttributeMetadata?$select=LogicalName,Targets`).then((j) => new Map((j.value as Def[]).map((a) => [String(a.LogicalName).toLowerCase(), String((a.Targets ?? [])[0] ?? '')] as [string, string]))).catch(() => new Map<string, string>()));
      }
      return lookups.get(entity) as Promise<Map<string, string>>;
    };
    return {
      entityExists: (name) => {
        if (!SAFE.test(name)) return Promise.resolve(false);
        if (!entities.has(name)) entities.set(name, this.getData(`EntityDefinitions(LogicalName='${name}')?$select=LogicalName`).then(() => true).catch(() => false));
        return entities.get(name) as Promise<boolean>;
      },
      lookupTarget: async (entity, via) => (SAFE.test(entity) ? (await lookupMap(entity)).get(via.toLowerCase()) || null : null),
      fieldExists: async (entity, attribute) => SAFE.test(entity) && (await attrs(entity)).has(attribute.toLowerCase()),
      envExists: async (name) => {
        envNames ??= this.getData('environmentvariabledefinitions?$select=schemaname').then((j) => new Set((j.value as Def[]).map((d) => String(d.schemaname).toLowerCase())));
        return (await envNames).has(name.toLowerCase());
      },
      template: async (id) => {
        try {
          const row = await this.getData(`ksga_emailtemplates(${id})?$select=${TEMPLATE_COLUMNS}`);
          return templateFromRow({ ...row, ksga_emailtemplateid: id });
        } catch (e) {
          if (notFound(e)) return null;
          throw e;
        }
      },
      parameters: (templateId) => this.paramsOf(templateId, false),
      viewId: async (table, name) => {
        if (!SAFE.test(table)) return null;
        const j = await this.getData(`savedqueries?$select=savedqueryid&$filter=returnedtypecode eq '${table}' and name eq '${name.replace(/'/g, "''")}' and statecode eq 0&$top=1`);
        const id = (j.value as Def[])[0]?.savedqueryid;
        return id ? String(id).toLowerCase() : null;
      },
    };
  }

  transferWriter(): Writer {
    const target = this.transferTarget();
    const entity = (kind: 'template' | 'parameter'): string => (kind === 'template' ? TABLE : 'ksga_emailtemplateparameter');
    return {
      createTemplate: async (id, columns) => { await this.xrm.WebApi.createRecord(TABLE, { ksga_emailtemplateid: id, ...columns }); },
      updateTemplate: async (id, columns) => { await this.xrm.WebApi.updateRecord(TABLE, id, columns); },
      createParam: async (templateId, id, columns) => {
        await this.xrm.WebApi.createRecord('ksga_emailtemplateparameter', { ksga_emailtemplateparameterid: id, ...columns, 'ksga_templateid@odata.bind': `/ksga_emailtemplates(${templateId})` });
      },
      updateParam: async (id, columns) => { await this.xrm.WebApi.updateRecord('ksga_emailtemplateparameter', id, columns); },
      setState: async (kind, id, state) => { await this.xrm.WebApi.updateRecord(entity(kind), id, { statecode: state, statuscode: state === 1 ? 2 : 1 }); },
      existingTemplate: (id) => target.template(id),
      existingParams: (templateId) => target.parameters(templateId),
    };
  }

  async sendEmail(id: string): Promise<void> {
    if (!GUID_RE.test(id)) throw new Error(tr('Identifiant (GUID) invalide.'));
    const res = await fetch(`${this.baseUrl}/api/data/v9.2/emails(${id})/Microsoft.Dynamics.CRM.SendEmail`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0' },
      body: JSON.stringify({ IssueSend: true }),
    });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error?.message ?? ''; } catch { }
      throw new Error(detail || tr('Requête refusée ({0})', res.status));
    }
  }

  async recordLabel(entity: string, id: string): Promise<string> {
    try {
      const info = await this.entityInfo(entity);
      const j = await this.getData(`${info.set}(${id})?$select=${info.primaryName}`);
      return String(j[info.primaryName] ?? '');
    } catch {
      return '';
    }
  }

  async openEmail(id: string): Promise<void> {
    const xrm = this.xrm;
    const open = () => xrm.Navigation.openForm({ entityName: 'email', entityId: id });
    if (GUID_RE.test(id) && this.closeDialog()) {
      (window.parent as unknown as { setTimeout: (code: string, ms: number) => void }).setTimeout(`Xrm.Navigation.openForm({ entityName: 'email', entityId: '${id}' })`, 800);
    } else {
      await open();
    }
  }

  openSettings(): void {
    void this.xrm.Navigation.navigateTo(
      { pageType: 'webresource', webresourceName: 'ksga_/EmailTemplateEditor/app.html', data: JSON.stringify({ mode: 'settings' }) },
      { target: 2, position: 1, width: { value: 70, unit: '%' }, height: { value: 90, unit: '%' }, title: tr('Paramètres généraux') },
    );
  }

  closeDialog(): boolean {
    try {
      const doc = (window.parent ?? window).document;
      const btn = doc.querySelector<HTMLElement>('[data-id="dialogCloseIconButton"], button[aria-label="Close"][data-id*="dialog"]');
      btn?.click();
      return !!btn;
    } catch {
      return false;
    }
  }


  readonly canPick = typeof this.xrm?.Utility?.lookupObjects === 'function';

  async pickRecord(entity: string, viewId?: string): Promise<RecordHit | null> {
    const opts: Def = { allowMultiSelect: false, defaultEntityType: entity, entityTypes: [entity] };
    if (viewId) { opts['defaultViewId'] = `{${viewId.replace(/[{}]/g, '')}}`; opts['viewIds'] = [opts['defaultViewId']]; }
    const r = await this.xrm.Utility.lookupObjects(opts);
    const hit = r?.[0];
    if (!hit) return null;
    const id = String(hit.id).replace(/[{}]/g, '').toLowerCase();
    return { id, name: String(hit.name ?? '').trim() || id };
  }

  private async getData(path: string): Promise<Def> {
    const res = await fetch(`${this.baseUrl}/api/data/v9.2/${path}`, {
      headers: { Accept: 'application/json', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0', Prefer: 'odata.include-annotations="*"' },
      credentials: 'include',
    });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error?.message ?? ''; } catch { }
      throw new Error(tr('Requête refusée ({0})', res.status) + (detail ? ' : ' + detail : ''));
    }
    return res.json();
  }

  private async entityInfo(entity: string): Promise<EntityInfo> {
    if (!SAFE.test(entity)) throw new Error(tr('Nom de table invalide : {0}', entity));
    const j = await this.get(`EntityDefinitions(LogicalName='${entity}')?$select=EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute`);
    return { set: j.EntitySetName, primaryId: j.PrimaryIdAttribute, primaryName: j.PrimaryNameAttribute };
  }

  async searchRecords(entity: string, text: string): Promise<RecordHit[]> {
    const info = await this.entityInfo(entity);
    const q = text.trim().replace(/'/g, "''");
    const filter = q ? `&$filter=${encodeURIComponent(`contains(${info.primaryName},'${q}')`)}` : '';
    const j = await this.getData(`${info.set}?$select=${info.primaryId},${info.primaryName}${filter}&$orderby=${info.primaryName}&$top=25`);
    return (j.value as Def[]).map((r) => ({ id: String(r[info.primaryId]), name: String(r[info.primaryName] ?? '') || String(r[info.primaryId]) }));
  }

  async loadTestData(def: Def, entity: string, id: string, paramIds: Record<string, string> = {}): Promise<TestData> {
    if (!GUID_RE.test(id)) throw new Error(tr('Identifiant (GUID) invalide.'));
    const cells = new Map<string, Cell>();
    const tables = new Map<string, Map<string, Cell>[]>();
    const warnings: string[] = [];
    const missing = new Set<string>();
    const valid = (names: string[]) => [...new Set(names.filter((n) => SAFE.test(n)))];

    const getSelect = async (build: (select: string[]) => string, fields: string[], label: string, prefix: string): Promise<Def> => {
      let list = [...fields];
      for (let i = 0; i < 12; i++) {
        try {
          return await this.getData(build(list));
        } catch (e) {
          const m = /property named '([^']+)'/.exec((e as Error).message);
          if (!m || !list.includes(m[1])) throw e;
          list = list.filter((f) => f !== m[1]);
          missing.add(`${prefix}.${m[1]}`.toLowerCase());
          warnings.push(tr('{0} : le champ « {1} » n’existe pas dans cette table, il est ignoré (valeur vide ; les règles de filtre qui le visent sont ignorées).', label, m[1]));
        }
      }
      throw new Error(tr('Trop de champs invalides pour {0}.', label));
    };

    const attachLinks = async (pairs: { rec: Def; map: Map<string, Cell> }[], links: Def[], label: string): Promise<void> => {
      for (const l of links) {
        const ids = [...new Set(pairs.map((p) => String(p.rec[`_${l.via}_value`] ?? '')).filter((x) => GUID_RE.test(x)))];
        if (!ids.length || !SAFE.test(String(l.target))) continue;
        const tInfo = await this.entityInfo(l.target);
        const nested: Def[] = l.links ?? [];
        const select = valid([tInfo.primaryId, ...(l.fields ?? []), ...nested.map((n) => `_${n.via}_value`)]);
        const byId = new Map<string, Def>();
        for (let i = 0; i < ids.length; i += 20) {
          const filter = ids.slice(i, i + 20).map((id) => `${tInfo.primaryId} eq ${id}`).join(' or ');
          const j = await getSelect((s) => `${tInfo.set}?$select=${s.join(',')}&$filter=${encodeURIComponent(filter)}`, select, `${label} › ${l.label ?? l.alias}`, `row.${l.alias}`);
          for (const rec of j.value as Def[]) byId.set(String(rec[tInfo.primaryId]).toLowerCase(), rec);
        }
        const next: { rec: Def; map: Map<string, Cell> }[] = [];
        for (const p of pairs) {
          const rec = byId.get(String(p.rec[`_${l.via}_value`] ?? '').toLowerCase());
          if (!rec || p.rec[`_${l.via}_value${LOOKUP_ENTITY}`] !== l.target) continue;
          for (const f of l.fields ?? []) p.map.set(`row.${l.alias}.${f}`.toLowerCase(), toCell(rec, f));
          next.push({ rec, map: p.map });
        }
        if (nested.length && next.length) await attachLinks(next, nested, label);
      }
    };

    const readNode = async (prefix: string, ent: string, recId: string, fields: string[], links: Def[], extra: string[] = []): Promise<Def> => {
      const info = await this.entityInfo(ent);
      const select = valid([info.primaryId, ...extra, ...fields, ...links.map((l) => `_${l.via}_value`)]);
      const rec = await getSelect((s) => `${info.set}(${recId})?$select=${s.join(',')}`, select, ent, prefix);
      for (const f of fields) cells.set(`${prefix}.${f}`.toLowerCase(), toCell(rec, f));
      for (const l of links) {
        const lid = rec[`_${l.via}_value`];
        if (lid && rec[`_${l.via}_value${LOOKUP_ENTITY}`] === l.target) {
          await readNode(l.alias, l.target, String(lid), l.fields ?? [], l.links ?? []);
        }
      }
      return rec;
    };

    const root = def.model?.root ?? { fields: [], links: [] };
    const rootInfo = await this.entityInfo(entity);
    const tableDefs = (def.model?.tables ?? []) as Def[];
    const parentVias = [...new Set(tableDefs.map((t) => String(t.parent?.via ?? '')).filter((v) => SAFE.test(v)))];
    const rootRec = await readNode('record', entity, id, root.fields ?? [], root.links ?? [], [rootInfo.primaryName, ...parentVias.map((v) => `_${v}_value`)]);

    for (const t of tableDefs) {
      const rel = t.relation ?? {};
      if (!SAFE.test(String(rel.entity)) || !SAFE.test(String(rel.lookup))) continue;
      let ownerId = id;
      if (t.parent) {
        const via = String(t.parent.via ?? '');
        const pid = SAFE.test(via) ? String(rootRec[`_${via}_value`] ?? '') : '';
        const sameTarget = !t.parent.target || rootRec[`_${via}_value${LOOKUP_ENTITY}`] === t.parent.target;
        if (!GUID_RE.test(pid) || !sameTarget) {
          warnings.push(
            GUID_RE.test(pid)
              ? tr('Tableau « {0} » : le parent « {1} » n’est pas une table « {2} » pour cet enregistrement, le tableau reste vide.', t.label ?? t.id, via, t.parent.target)
              : tr('Tableau « {0} » : le champ parent « {1} » est vide pour cet enregistrement, le tableau reste vide.', t.label ?? t.id, via),
          );
          tables.set(String(t.id).toLowerCase(), []);
          continue;
        }
        ownerId = pid;
      }
      const info = await this.entityInfo(rel.entity);
      const fields: string[] = t.fields ?? [];
      const rowLinks: Def[] = t.links ?? [];
      const select = valid([info.primaryId, ...fields, ...rowLinks.map((l) => `_${l.via}_value`)]);
      const j = await getSelect(
        (s) => `${info.set}?$select=${s.join(',')}&$filter=${encodeURIComponent(`_${rel.lookup}_value eq ${ownerId}`)}&$top=500`,
        select,
        tr('Tableau « {0} » ({1})', t.label ?? t.id, rel.entity),
        'row',
      );
      const recs = j.value as Def[];
      const maps = recs.map((r) => new Map(fields.map((f) => [`row.${f}`.toLowerCase(), toCell(r, f)] as [string, Cell])));
      await attachLinks(recs.map((rec, i) => ({ rec, map: maps[i] })), rowLinks, tr('Tableau « {0} »', t.label ?? t.id));
      tables.set(String(t.id).toLowerCase(), maps);
    }

    const userId = String(this.xrm.Utility.getGlobalContext().userSettings.userId).replace(/[{}]/g, '').toLowerCase();
    const userModel = def.model?.user ?? { fields: [], links: [] };
    const user = await readNode('user', 'systemuser', userId, userModel.fields ?? [], userModel.links ?? [], ['fullname', 'internalemailaddress']);
    const sender = user.internalemailaddress ? `${user.fullname ?? ''} <${user.internalemailaddress}>`.trim() : String(user.fullname ?? '');

    cells.set('ctx.recordurl', { raw: `${this.baseUrl}/main.aspx?etn=${entity}&id=${id}&pagetype=entityrecord` });
    cells.set('ctx.orgurl', { raw: this.baseUrl });

    for (const prm of (def.model?.params ?? []) as Def[]) {
      const pid = String(paramIds[prm.key] ?? '').replace(/[{}]/g, '').toLowerCase();
      if (prm.type !== 'lookup' || !GUID_RE.test(pid) || !SAFE.test(String(prm.lookupTable))) continue;
      try {
        const pInfo = await this.entityInfo(prm.lookupTable);
        const rec = await readNode(`param.${prm.key}`, prm.lookupTable, pid, prm.fields ?? [], prm.links ?? [], [pInfo.primaryName]);
        cells.set(`param.${prm.key}`.toLowerCase(), { raw: pid, text: String(rec[pInfo.primaryName] ?? '') });
      } catch (e) {
        warnings.push(tr('Paramètre « {0} » : {1}', String(prm.label ?? prm.key), (e as Error).message));
      }
    }

    const wanted = ((def.model?.env ?? []) as EnvVar[]).map((e) => e.name);
    if (wanted.length) {
      const all = await this.envVariables().catch(() => [] as EnvVar[]);
      for (const name of wanted) {
        const v = all.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (v) cells.set(`env.${name}`.toLowerCase(), { raw: v.value, text: v.value });
        else warnings.push(tr('Variable d’environnement introuvable : {0}', name));
      }
    }
    return { cells, tables, sender, recordName: String(rootRec[rootInfo.primaryName] ?? ''), warnings, missing };
  }
}

const SAFE = /^[a-z_][a-z0-9_]*$/i;
const FV = '@OData.Community.Display.V1.FormattedValue';
const LOOKUP_ENTITY = '@Microsoft.Dynamics.CRM.lookuplogicalname';
const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface EntityInfo { set: string; primaryId: string; primaryName: string }

function toCell(rec: Def, field: string): Cell {
  const lookup = `_${field}_value`;
  return { raw: rec[field] ?? rec[lookup] ?? null, text: rec[field + FV] ?? rec[lookup + FV] };
}

const DEV_KEY = 'ksga.emailtemplate.dev';

@Injectable({ providedIn: 'root' })
export class LocalRepository extends Repository {
  readonly isLocal = true;

  async load(id: string): Promise<LoadResult> {
    let json: string | null = null;
    try {
      json = localStorage.getItem(DEV_KEY);
    } catch {
    }
    return {
      record: { id, name: 'Relance offre commerciale (exemple local)', entityName: 'opportunity', categories: ['Commercial', 'Relance'] },
      json: json ?? JSON.stringify(sample(), null, 2),
    };
  }

  async saveJson(_id: string, json: string): Promise<void> {
    localStorage.setItem(DEV_KEY, json);
  }

  async fields(entity?: string): Promise<FieldMeta[]> {
    if (entity === 'opportunityproduct') {
      return [
        { name: 'productname', label: 'Existing Product', type: 'String' }, { name: 'quantity', label: 'Quantity', type: 'Decimal' },
        { name: 'priceperunit', label: 'Price Per Unit', type: 'Money' }, { name: 'extendedamount', label: 'Extended Amount', type: 'Money' },
        { name: 'lineitemnumber', label: 'Line Item Number', type: 'Integer' }, { name: 'description', label: 'Description', type: 'Memo' },
      ];
    }
    if (entity === 'product') {
      return [
        { name: 'name', label: 'Name', type: 'String' }, { name: 'productnumber', label: 'Product ID', type: 'String' }, { name: 'price', label: 'List Price', type: 'Money' },
      ];
    }
    if (entity === 'uom') return [{ name: 'name', label: 'Name', type: 'String' }];
    throw new Error(tr('Les métadonnées ne sont disponibles que dans Dataverse.'));
  }

  async relations(): Promise<RelationMeta[]> {
    return [{ entity: 'opportunityproduct', lookup: 'opportunityid', schemaName: 'opportunity_products' }, { entity: 'task', lookup: 'regardingobjectid', schemaName: 'Opportunity_Tasks' }];
  }

  async entityLabels(): Promise<Record<string, string>> {
    return { opportunityproduct: 'Opportunity Product', task: 'Task' };
  }

  async envVariables(): Promise<EnvVar[]> {
    return [
      { name: 'ksga_siteurl', label: 'Company website', type: 'String', value: 'https://www.exemple.fr' },
      { name: 'ksga_supportemail', label: 'Support email address', type: 'String', value: 'support@exemple.fr' },
      { name: 'ksga_supportphone', label: 'Support phone', type: 'String', value: '+33 1 23 45 67 89' },
      { name: 'ksga_discountrate', label: 'Standard discount rate (%)', type: 'Number', value: '10' },
    ];
  }

  async parameters(): Promise<ParamDef[]> {
    return [
      { key: 'meeting_date', label: 'Meeting date', type: 'date', required: true, datePolicy: 'fromToday' },
      { key: 'discount', label: 'Discount (%)', type: 'decimal', required: false, min: 0, max: 100, hint: 'Between 0 and 100' },
      { key: 'offer', label: 'Offer', type: 'choice', required: true, choices: [{ value: 'std', label: 'Standard' }, { value: 'pre', label: 'Premium' }] },
      { key: 'comment', label: 'Comment', type: 'text', required: false, lines: 4 },
      { key: 'company', label: 'Company', type: 'lookup', required: false, lookupTable: 'account', maxRecords: 50 },
    ];
  }

  async templates(): Promise<TemplateInfo[]> {
    return [
      { id: '00000000-0000-0000-0000-000000000001', name: 'Relance offre commerciale (exemple local)', categories: ['Commercial', 'Relance'], category: 'Commercial', order: 10, description: 'Relance un devis resté sans réponse, avec rappel du montant.', mode: 'check' },
      { id: '00000000-0000-0000-0000-000000000002', name: 'Remerciement après rendez-vous (exemple local)', categories: ['Client'], category: 'Commercial', order: 20, description: 'Remercie le contact après un rendez-vous et résume les points convenus.', mode: 'send' },
      { id: '00000000-0000-0000-0000-000000000003', name: 'Alerte interne (exemple local)', categories: ['Interne'], category: '', order: null, description: 'Prévient l’équipe : le brouillon est créé et ouvert directement.', mode: 'create' },
    ];
  }

  async createDraftEmail(mail: DraftEmail): Promise<string> {
    console.info('[mode local] brouillon d\'e-mail', mail);
    return '00000000-0000-0000-0000-0000000000e1';
  }

  async openEmail(): Promise<void> {
  }

  async sendEmail(): Promise<void> {
  }

  userName(): string {
    return '';
  }

  async graphIdentity(): Promise<{ hint: string; objectId: string }> {
    return { hint: '', objectId: '' };
  }

  async tables(): Promise<TableInfo[]> {
    return [{ name: 'account', label: 'Account', custom: false }, { name: 'contact', label: 'Contact', custom: false }, { name: 'ksga_project', label: 'Project', custom: true }];
  }

  async apps(): Promise<AppInfo[]> {
    return [{ id: '00000000-0000-0000-0000-0000000000aa', name: 'Sales Hub' }];
  }

  private localButtons: ButtonInfo[] = [{ id: '00000000-0000-0000-0000-0000000000b1', table: 'account', appId: '00000000-0000-0000-0000-0000000000aa', appName: 'Sales Hub', label: 'Email template', title: 'Email template', subtitle: 'Choose an email template for this record.', categories: [], icon: 'ksga_EmailTemplateMailIcon.svg', sequence: 20, ruleWebResource: '', ruleFunction: '' }];

  async buttons(): Promise<ButtonInfo[]> {
    return this.localButtons;
  }

  async createButton(spec: ButtonSpec): Promise<void> {
    this.localButtons = [...this.localButtons, { ...spec, id: String(Date.now()), appName: 'Sales Hub', title: spec.title ?? '', subtitle: spec.subtitle ?? '', sequence: spec.sequence ?? 30, ruleWebResource: spec.ruleWebResource ?? '', ruleFunction: spec.ruleFunction ?? '' }];
  }

  async commandBar(_table?: string, _appId?: string): Promise<CommandInfo[]> {
    return [{ id: '1', label: 'Save', sequence: 100100010, ours: false, icon: '' }, { id: '2', label: 'Delete', sequence: 100100065, ours: false, icon: '' }, ...this.localButtons.map((b) => ({ id: b.id, label: b.label, sequence: b.sequence, ours: true, icon: b.icon }))].sort((a, b) => a.sequence - b.sequence);
  }

  async updateButton(id: string, spec: ButtonSpec): Promise<boolean> {
    this.localButtons = this.localButtons.map((b) => (b.id === id ? { ...b, label: spec.label, title: spec.title ?? '', subtitle: spec.subtitle ?? '', icon: spec.icon, categories: spec.categories, sequence: spec.sequence ?? b.sequence, ruleWebResource: spec.ruleWebResource ?? '', ruleFunction: spec.ruleFunction ?? '', templateId: spec.templateId ?? '', action: spec.action ?? 'select' } : b));
    return false;
  }

  async setButtonSequence(id: string, sequence: number): Promise<void> {
    this.localButtons = this.localButtons.map((b) => (b.id === id ? { ...b, sequence } : b));
  }

  async uploadIcon(fileName: string): Promise<string> {
    return 'ksga_icon_' + fileName.replace(/\.svg$/i, '');
  }

  async images(): Promise<ImageResource[]> {
    return [{ name: 'new_logo.svg', managed: false }, { name: 'msdyn_icon.png', managed: true }];
  }

  async templateTables(): Promise<{ name: string; count: number }[]> {
    return [{ name: 'account', count: 3 }, { name: 'contact', count: 2 }];
  }

  async scripts(): Promise<string[]> {
    return ['new_rules.js'];
  }

  async removeButton(id: string): Promise<void> {
    this.localButtons = this.localButtons.filter((b) => b.id !== id);
  }

  private localStore = new Map<string, ExportTemplate>();

  environmentName(): string {
    return 'local';
  }

  private sampleTemplates(): ExportTemplate[] {
    const doc = JSON.stringify({ schemaVersion: 1, language: 1036, status: 'draft', model: { root: { fields: ['name'] }, params: [] }, subject: [], body: '<p>Bonjour</p>' });
    return [
      { id: '00000000-0000-0000-0000-0000000000a1', name: 'Opportunité – Suivi (exemple)', description: 'Exemple local', mode: 543210001, entityName: 'opportunity', tags: ['Client', 'Suivi'], category: '', order: null, state: 0, document: doc, parameters: [{ id: '00000000-0000-0000-0000-0000000000b1', key: 'discount', name: 'Remise', type: 543210006, required: false, sortOrder: 10, state: 0, min: 0, max: 30 }] },
      { id: '00000000-0000-0000-0000-0000000000a2', name: 'Contact – Bienvenue (exemple)', description: '', mode: 543210000, entityName: 'contact', tags: ['Client'], category: '', order: null, state: 0, document: doc, parameters: [] },
      { id: '00000000-0000-0000-0000-0000000000a3', name: 'Compte – Revue (inactif)', description: '', mode: 543210002, entityName: 'account', tags: [], category: '', order: null, state: 1, document: doc, parameters: [] },
    ];
  }

  async transferList(): Promise<TemplateRow[]> {
    return this.sampleTemplates().map((t) => ({ id: t.id, name: t.name, entityName: t.entityName, tags: t.tags, state: t.state, params: t.parameters.length }));
  }

  async exportTemplates(ids: string[]): Promise<ExportTemplate[]> {
    return this.sampleTemplates().filter((t) => ids.includes(t.id));
  }

  transferTarget(): Target {
    const known = ['opportunity', 'contact', 'account', 'systemuser'];
    return {
      entityExists: async (n) => known.includes(n),
      lookupTarget: async () => 'contact',
      fieldExists: async () => true,
      envExists: async () => true,
      template: async (id) => this.localStore.get(id) ?? null,
      parameters: async (id) => this.localStore.get(id)?.parameters ?? [],
      viewId: async () => null,
    };
  }

  transferWriter(): Writer {
    const target = this.transferTarget();
    return {
      createTemplate: async (id, c) => { this.localStore.set(id, { id, name: String(c['ksga_name']), description: String(c['ksga_description'] ?? ''), mode: Number(c['ksga_mode']), entityName: String(c['ksga_entityname']), tags: String(c['ksga_tags'] ?? '').split('|').filter(Boolean), category: String(c['ksga_categories'] ?? ''), order: (c['ksga_order'] as number | null) ?? null, state: 0, document: (c['ksga_jsontemplate'] as string | null) ?? null, parameters: [] }); },
      updateTemplate: async (id, c) => {
        const t = this.localStore.get(id);
        if (t) this.localStore.set(id, { ...t, name: 'ksga_name' in c ? String(c['ksga_name']) : t.name });
      },
      createParam: async (templateId, id, c) => {
        const t = this.localStore.get(templateId);
        if (t) {
          const p: ExportParam = { id, key: String(c['ksga_key']), name: String(c['ksga_name']), type: Number(c['ksga_type']), required: !!c['ksga_required'], sortOrder: Number(c['ksga_sortorder'] ?? 0), state: 0 };
          if (c['ksga_min'] !== null && c['ksga_min'] !== undefined) p.min = Number(c['ksga_min']);
          if (c['ksga_max'] !== null && c['ksga_max'] !== undefined) p.max = Number(c['ksga_max']);
          if (c['ksga_hint']) p.hint = String(c['ksga_hint']);
          t.parameters = [...t.parameters, p];
        }
      },
      updateParam: async () => { },
      setState: async (kind, id, state) => {
        if (kind === 'template') { const t = this.localStore.get(id); if (t) this.localStore.set(id, { ...t, state }); }
      },
      existingTemplate: (id) => target.template(id),
      existingParams: (id) => target.parameters(id),
    };
  }

  async publishButtons(): Promise<void> {
  }

  async settings(): Promise<AppSettings> {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('ksga.settings') ?? '{}') };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  async saveSettings(s: AppSettings): Promise<void> {
    localStorage.setItem('ksga.settings', JSON.stringify(s));
  }

  async recordLabel(): Promise<string> {
    return 'Enregistrement exemple';
  }

  openSettings(): void {
    window.open('?mode=settings', '_blank');
  }

  closeDialog(): boolean {
    return false;
  }

  async lookups(entity?: string): Promise<LookupMeta[]> {
    if (entity === 'opportunityproduct') return [{ via: 'productid', label: 'Existing Product', target: 'product' }, { via: 'uomid', label: 'Unit', target: 'uom' }];
    if (entity === 'product') return [{ via: 'defaultuomid', label: 'Default Unit', target: 'uom' }];
    throw new Error(tr('Les métadonnées ne sont disponibles que dans Dataverse.'));
  }

  async options(): Promise<OptionMeta[]> {
    throw new Error(tr('Les métadonnées ne sont disponibles que dans Dataverse.'));
  }


  readonly canPick = false;

  async pickRecord(): Promise<RecordHit | null> {
    return null;
  }

  async searchRecords(_entity: string, text: string): Promise<RecordHit[]> {
    return [{ id: '00000000-0000-0000-0000-0000000000a1', name: `Enregistrement exemple ${text}`.trim() }];
  }

  async loadTestData(def: Def, _entity: string, _id: string, _paramIds: Record<string, string> = {}): Promise<TestData> {
    const guess = (ref: string): Cell => {
      const k = ref.toLowerCase();
      if (/probab/.test(k)) return { raw: 85, text: '85' };
      if (/country|pays/.test(k)) return { raw: 'France' };
      if (/mail/.test(k)) return { raw: 'exemple@ksga.fr' };
      if (/value|amount|montant|price|prix/.test(k)) return { raw: 1234.5, text: '1 234,50 €' };
      if (/date/.test(k)) return { raw: '2026-12-31T00:00:00Z', text: '31/12/2026' };
      return { raw: `Exemple ${ref.split('.').pop()}` };
    };
    const cells = new Map<string, Cell>();
    for (const c of catalog(def)) cells.set(c.ref.toLowerCase(), guess(c.ref));
    const envs = await this.envVariables();
    for (const e of (def.model?.env ?? []) as EnvVar[]) cells.set(`env.${e.name}`.toLowerCase(), { raw: envs.find((x) => x.name === e.name)?.value ?? '', text: envs.find((x) => x.name === e.name)?.value ?? '' });
    cells.set('ctx.recordurl', { raw: 'https://exemple.crm.dynamics.com/main.aspx?etn=opportunity&id=1' });
    cells.set('ctx.orgurl', { raw: 'https://exemple.crm.dynamics.com' });
    const tables = new Map<string, Map<string, Cell>[]>();
    for (const t of (def.model?.tables ?? []) as Def[]) {
      const rows = [1, 2].map((n) => {
        const m = new Map<string, Cell>((t.fields ?? []).map((f: string) => [`row.${f}`.toLowerCase(), f === 'statecode' ? { raw: 0 } : /name/.test(f) ? { raw: `Produit ${n}` } : { raw: n * 100, text: String(n * 100) }] as [string, Cell]));
        const walkLinks = (links: Def[] | undefined) => { for (const l of links ?? []) { for (const f of l.fields ?? []) m.set(`row.${l.alias}.${f}`.toLowerCase(), { raw: `${l.label ?? l.alias} ${n}` }); walkLinks(l.links); } };
        walkLinks(t.links);
        return m;
      });
      tables.set(String(t.id).toLowerCase(), rows);
    }
    return { cells, tables, sender: 'Utilisateur exemple <utilisateur@ksga.fr>', recordName: 'Enregistrement exemple', warnings: [], missing: new Set<string>() };
  }
}

function sample(): Def {
  const d = emptyDefinition();
  d.labels = {
    'record.name': 'Sujet', 'record.estimatedvalue': 'Montant estimé', 'contact.firstname': 'Contact principal › Prénom',
    'contact.emailaddress1': 'Contact principal › E-mail', 'user.fullname': 'Utilisateur › Nom complet',
  };
  d.recipients = { from: { type: 'currentUser' }, to: [{ kind: 'tag', ref: 'contact.emailaddress1' }], cc: [], bcc: [] };
  d.model = {
    root: { fields: ['name', 'estimatedvalue'], links: [{ alias: 'contact', label: 'Contact principal', via: 'parentcontactid', target: 'contact', fields: ['firstname', 'emailaddress1'] }] },
    user: { fields: ['fullname'] },
  };
  d.subject = [{ kind: 'text', value: 'Votre offre « ' }, { kind: 'tag', ref: 'record.name' }, { kind: 'text', value: ' »' }];
  d.body =
    '<p>Bonjour <span data-ksga="tag" data-id="t1" data-ref="contact.firstname">Contact principal › Prénom</span>,</p>' +
    '<p>Nous vous confirmons notre offre d’un montant de <span data-ksga="tag" data-id="t2" data-ref="record.estimatedvalue">Montant estimé</span>.</p>' +
    '<p>Cordialement,<br><span data-ksga="tag" data-id="t3" data-ref="user.fullname">Utilisateur › Nom complet</span></p>';
  return d;
}

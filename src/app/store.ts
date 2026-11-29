import { Injectable, computed, inject, signal } from '@angular/core';
import { Def, EnvVar, ParamDef, lookupParam, paramSnapshot, RecordInfo, catalog, emptyDefinition, nodeAt, refPrefix, validate, walkLinks } from './model';
import { Repository, readContext } from './repository';
import { BorderCfg, DEFAULT_BORDERS, DEFAULT_LOOK, TableLook } from './table-ops';
import { tr } from './i18n';

export const MAX_JSON = 1048576;

export type Tab = 'editor' | 'document' | 'test';
export type PickerRequest = { mode: 'fields' | 'relation' | 'env'; path: string[] };

function readSide(): 'data' | 'format' | null {
  try {
    const v = localStorage.getItem('ksga.side');
    return v === 'format' ? 'format' : v === 'none' ? null : 'data';
  } catch {
    return 'data';
  }
}

@Injectable({ providedIn: 'root' })
export class Store {
  private readonly repo = inject(Repository);

  readonly isLocal = this.repo.isLocal;
  readonly tab = signal<Tab>('editor');
  readonly record = signal<RecordInfo | null>(null);
  readonly paramValues = signal<Record<string, string>>({});
  readonly paramNames = signal<Record<string, string>>({});
  readonly liveParams = signal<ParamDef[] | null>(null);
  readonly allParams = computed<ParamDef[]>(() => {
    const live = this.liveParams() ?? [];
    const gone = ((this.def()?.model?.params ?? []) as ParamDef[]).filter((p) => !live.some((l) => l.key === p.key));
    return [...live, ...gone];
  });
  readonly effectiveParams = computed<ParamDef[]>(() => {
    const live = this.liveParams();
    return ((this.def()?.model?.params ?? []) as ParamDef[]).map((p) => {
      const l = live?.find((x) => x.key === p.key);
      return l ? paramSnapshot(l, p) : p;
    });
  });
  readonly jsonText = signal('');
  readonly savedText = signal('');
  readonly status = signal<'idle' | 'loading' | 'saving'>('idle');
  readonly message = signal<{ text: string; error: boolean } | null>(null);
  readonly contextError = signal<string | null>(null);
  readonly picker = signal<PickerRequest | null>(null);
  readonly testId = signal('');

  tagInserter: ((ref: string) => void) | null = null;
  tableInserter: ((id: string) => void) | null = null;
  textInserter: ((text: string) => void) | null = null;
  formatter: ((cmd: string, value?: string) => void) | null = null;
  tableCmd: ((cmd: string, arg?: unknown) => void) | null = null;
  blockCmd: ((cmd: string, arg?: unknown) => void) | null = null;
  readonly tableCtx = signal<{ inTable: boolean; multi: boolean; merged: boolean; nested: boolean }>({ inTable: false, multi: false, merged: false, nested: false });
  readonly tableGuides = signal(true);
  readonly tableBorders = signal<BorderCfg>({ ...DEFAULT_BORDERS });
  readonly tableLook = signal<TableLook>({ ...DEFAULT_LOOK });
  readonly side = signal<'data' | 'format' | null>(readSide());
  setSide(v: 'data' | 'format' | null): void {
    this.side.set(v);
    try {
      localStorage.setItem('ksga.side', v ?? 'none');
    } catch {
    }
  }

  readonly parsed = computed<{ def: Def | null; error: string | null }>(() => {
    try {
      const v = JSON.parse(this.jsonText());
      if (!v || typeof v !== 'object' || Array.isArray(v)) return { def: null, error: tr('Le document doit être un objet JSON.') };
      return { def: v, error: null };
    } catch (e) {
      return { def: null, error: 'JSON invalide : ' + (e as Error).message };
    }
  });
  readonly def = computed(() => this.parsed().def);
  readonly problems = computed(() => {
    const p = this.parsed();
    const list = p.def ? validate(p.def) : [p.error ?? tr('JSON invalide')];
    const size = this.jsonText().length;
    if (size > MAX_JSON) list.push('STRUCTURE ' + tr('Le document fait {0} caractères : la colonne n’en accepte que {1}. Réduisez ou retirez des images.', size.toLocaleString(), MAX_JSON.toLocaleString()));
    else if (size > MAX_JSON * 0.85) list.push(tr('Le document fait {0} Ko sur {1} Ko autorisés : attention aux images.', Math.round(size / 1024), Math.round(MAX_JSON / 1024)));
    return list;
  });
  readonly dirty = computed(() => this.jsonText() !== this.savedText());
  readonly canSave = computed(
    () => this.dirty() && !!this.def() && !this.problems().some((p) => p.startsWith('STRUCTURE')) && this.status() === 'idle',
  );

  async init(): Promise<void> {
    const ctx = readContext(window.location.search) ?? (this.repo.isLocal ? { id: '00000000-0000-0000-0000-000000000001', entity: 'ksga_emailtemplate' } : null);
    if (!ctx) {
      this.contextError.set(tr('Aucun template à ouvrir : l’identifiant est absent. Ouvrez l’éditeur avec le bouton « Éditer » du template.'));
      return;
    }
    this.status.set('loading');
    try {
      const r = await this.repo.load(ctx.id);
      this.record.set(r.record);
      void this.repo.parameters(r.record.id).then((l) => this.liveParams.set(l)).catch(() => this.liveParams.set([]));
      const text = r.json && r.json.trim() ? r.json : JSON.stringify(emptyDefinition(), null, 2);
      this.jsonText.set(text);
      this.savedText.set(r.json && r.json.trim() ? r.json : '');
    } catch (e) {
      this.contextError.set(tr('Chargement impossible : {0}', (e as Error).message));
    } finally {
      this.status.set('idle');
    }
  }

  async save(): Promise<void> {
    const rec = this.record();
    if (!rec || !this.canSave()) return;
    this.status.set('saving');
    this.message.set(null);
    this.syncParams();
    const text = this.jsonText();
    try {
      await this.repo.saveJson(rec.id, text);
      this.savedText.set(text);
      this.message.set({ text: tr('Enregistré.'), error: false });
    } catch (e) {
      this.message.set({ text: tr('Enregistrement refusé : {0}', (e as Error).message), error: true });
    } finally {
      this.status.set('idle');
    }
  }

  private syncParams(): void {
    const next = this.effectiveParams();
    const cur = (this.def()?.model?.params ?? []) as ParamDef[];
    if (cur.length && JSON.stringify(next) !== JSON.stringify(cur)) this.update((d) => { d.model.params = next; });
  }

  update(fn: (d: Def) => void): void {
    const cur = this.def();
    if (!cur) return;
    const d = structuredClone(cur);
    fn(d);
    this.jsonText.set(JSON.stringify(d, null, 2));
  }

  entityOf(path: string[]): string {
    if (!path.length) return this.record()?.entityName ?? '';
    if (path.length === 1 && path[0] === 'user') return 'systemuser';
    if (path[0] === 'param' && path.length === 2) return lookupParam(this.def(), path[1])?.lookupTable ?? '';
    const n = nodeAt(this.def(), path);
    return n?.target ?? '';
  }

  ensureLabel(ref: string): void {
    const d = this.def();
    if (!d || d.labels?.[ref]) return;
    const label = catalog(d).find((c) => c.ref === ref)?.label;
    if (label) this.update((x) => { x.labels = { ...(x.labels ?? {}), [ref]: label }; });
  }

  addField(path: string[], name: string, label: string): void {
    this.update((d) => {
      if (path[0] === 'user') d.model.user = d.model.user ?? { fields: [] };
      const node = nodeAt(d, path);
      if (!node) return;
      node.fields = node.fields ?? [];
      if (!node.fields.includes(name)) node.fields.push(name);
      const ref = `${refPrefix(path)}.${name}`;
      const prefix = path.length === 1 && path[0] === 'user' ? tr('Utilisateur') : path.length ? (node.label ?? node.alias) : '';
      d.labels = { ...(d.labels ?? {}), [ref]: prefix ? `${prefix} › ${label}` : label };
    });
  }

  addEnv(v: EnvVar): void {
    this.update((d) => {
      d.model.env = d.model.env ?? [];
      if (!d.model.env.some((x: EnvVar) => x.name === v.name)) d.model.env.push({ name: v.name, label: v.label, type: v.type });
      d.labels = { ...(d.labels ?? {}), [`env.${v.name}`]: v.label };
    });
  }

  addParam(p: ParamDef): void {
    this.update((d) => {
      d.model.params = d.model.params ?? [];
      const old = (d.model.params as ParamDef[]).find((x) => x.key === p.key);
      const copy = paramSnapshot(p, old);
      const i = (d.model.params as ParamDef[]).findIndex((x) => x.key === p.key);
      if (i < 0) d.model.params.push(copy);
      else d.model.params[i] = copy;
      d.labels = { ...(d.labels ?? {}), [`param.${p.key}`]: p.label };
    });
  }

  addLink(path: string[], via: string, target: string, label: string): void {
    this.update((d) => {
      if (path[0] === 'user') d.model.user = d.model.user ?? { fields: [] };
      const node = nodeAt(d, path);
      if (!node) return;
      const taken = new Set<string>(['record', 'user', 'ctx', 'row', 'param', 'env']);
      for (const prm of (d.model.params ?? []) as ParamDef[]) walkLinks(prm.links, (l) => taken.add(String(l.alias).toLowerCase()));
      walkLinks(d.model.root.links, (l) => taken.add(String(l.alias).toLowerCase()));
      walkLinks(d.model.user?.links, (l) => taken.add(String(l.alias).toLowerCase()));
      (d.model.apis ?? []).forEach((a: Def) => taken.add(String(a.alias).toLowerCase()));
      const base = (label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') || via).slice(0, 30);
      let alias = base;
      for (let i = 2; taken.has(alias); i++) alias = `${base}${i}`;
      node.links = node.links ?? [];
      node.links.push({ alias, label, via, target, fields: [] });
    });
  }
}

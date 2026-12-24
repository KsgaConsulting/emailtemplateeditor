import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'ksga-transfer-'));
const out = join(dir, 'transfer.mjs');
await build({ entryPoints: ['src/app/transfer.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
const T = await import(pathToFileURL(out).href);

let passed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    console.error('FAIL ' + name + '\n  ' + (e instanceof Error ? e.message : e));
    process.exitCode = 1;
  }
};

const G = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const doc = (extra = {}) => JSON.stringify({ schemaVersion: 1, language: 1036, status: 'draft', model: { root: { fields: ['name'], links: [{ alias: 'c', via: 'parentcontactid', target: 'contact', fields: ['emailaddress1'] }] }, env: [{ name: 'ksga_Base' }] }, subject: [], body: '<p>x</p>', ...extra });
const param = (n, over = {}) => ({ id: G(100 + n), key: `p${n}`, name: `P${n}`, type: 543210000, required: false, sortOrder: n * 10, state: 0, ...over });
const template = (n, over = {}) => ({ id: G(n), name: `T${n}`, description: 'd', mode: 543210001, entityName: 'opportunity', tags: ['A', 'B'], category: '', order: null, state: 0, document: doc(), parameters: [param(n)], ...over });
const file = (templates) => ({ format: 'ksga-emailtemplate-export', version: 1, exportedOn: '2026-12-14T00:00:00.000Z', environment: 'dev', templates });

const target = (over = {}) => {
  const store = new Map();
  const params = new Map();
  return {
    store,
    params,
    entityExists: async (n) => ['opportunity', 'contact', 'systemuser', 'account'].includes(n),
    lookupTarget: async (e, via) => (e === 'opportunity' && via === 'parentcontactid' ? 'contact' : null),
    fieldExists: async (e, a) => !(e === 'opportunity' && a === 'missingfield'),
    envExists: async (n) => n === 'ksga_Base',
    template: async (id) => store.get(id) ?? null,
    parameters: async (id) => params.get(id) ?? [],
    viewId: async (t, name) => (name === 'Actifs' ? G(900) : null),
    ...over,
  };
};

await test('lecture : un fichier valide est accepté', () => {
  const r = T.parseFile(JSON.stringify(file([template(1)])));
  assert.ok(r.file);
  assert.equal(r.issues.length, 0);
});

await test('lecture : JSON invalide, format et version', () => {
  assert.ok(T.parseFile('{').issues[0].text.includes('JSON'));
  assert.ok(T.parseFile('{"format":"autre"}').issues[0].text.includes('export de templates'));
  assert.ok(T.parseFile('{"format":"ksga-emailtemplate-export","version":2}').issues[0].text.includes('Version'));
});

await test('lecture : erreurs de structure avec leur chemin', () => {
  const bad = file([template(1, { id: 'x', mode: 5, entityName: '1abc', tags: ['a|b'], state: 3, document: '{"schemaVersion":2}' })]);
  const paths = T.parseFile(JSON.stringify(bad)).issues.map((i) => i.path);
  for (const p of ['templates[0].id', 'templates[0].entityName', 'templates[0].mode', 'templates[0].tags', 'templates[0].state', 'templates[0].document']) assert.ok(paths.includes(p), p);
});

await test('lecture : paramètres (clé, doublons, type, bornes, options, recherche)', () => {
  const t = template(1, {
    parameters: [
      param(1, { key: 'A b' }),
      param(2, { key: 'dup' }),
      param(3, { key: 'dup', id: G(103) }),
      param(4, { type: 12345 }),
      param(5, { type: 543210005, min: 5, max: 1 }),
      param(6, { type: 543210012 }),
      param(7, { type: 543210014 }),
    ],
  });
  const msgs = T.parseFile(JSON.stringify(file([t]))).issues.map((i) => i.path + ' ' + i.text);
  assert.ok(msgs.some((m) => m.includes('parameters[0].key')));
  assert.ok(msgs.some((m) => m.includes('parameters[2].key') && m.includes('double')));
  assert.ok(msgs.some((m) => m.includes('parameters[3].type')));
  assert.ok(msgs.some((m) => m.includes('minimum')));
  assert.ok(msgs.some((m) => m.includes('parameters[5].choices')));
  assert.ok(msgs.some((m) => m.includes('parameters[6].lookupTable')));
});

await test('lecture : identifiants de template en double', () => {
  const r = T.parseFile(JSON.stringify(file([template(1), template(1)])));
  assert.equal(r.file, null);
});

await test('analyse : tout est créé dans un environnement vide', async () => {
  const plans = await T.analyze(file([template(1)]), target());
  assert.equal(plans[0].action, 'create');
  assert.equal(plans[0].params[0].action, 'create');
  assert.equal(plans[0].issues.length, 0);
});

await test('analyse : table absente = erreur, et ses paramètres aussi', async () => {
  const plans = await T.analyze(file([template(1, { entityName: 'inconnue' })]), target());
  assert.equal(plans[0].action, 'error');
  assert.equal(plans[0].params[0].action, 'error');
});

await test('analyse : champ, relation et variable absents = avertissements', async () => {
  const d = JSON.stringify({ schemaVersion: 1, model: { root: { fields: ['missingfield'], links: [{ alias: 'x', via: 'nolookup', target: 'contact' }] }, env: [{ name: 'ksga_Autre' }] }, subject: [], body: '' });
  const plans = await T.analyze(file([template(1, { document: d })]), target());
  const warns = plans[0].issues.filter((i) => i.level === 'warn').map((i) => i.text);
  assert.equal(plans[0].action, 'create');
  assert.ok(warns.some((w) => w.includes('Champ absent')));
  assert.ok(warns.some((w) => w.includes('Relation absente')));
  assert.ok(warns.some((w) => w.includes('Variable')));
});

await test('analyse : identique, modifié, et table non modifiable', async () => {
  const t = target();
  const same = template(1);
  t.store.set(same.id, { ...same, parameters: [] });
  t.params.set(same.id, same.parameters);
  assert.equal((await T.analyze(file([same]), t))[0].action, 'same');
  const changed = template(1, { name: 'Autre', tags: ['Z'], state: 1 });
  const p = (await T.analyze(file([changed]), t))[0];
  assert.equal(p.action, 'update');
  assert.deepEqual(p.changes, ['nom', 'catégories', 'état']);
  const moved = (await T.analyze(file([template(1, { entityName: 'account' })]), t))[0];
  assert.equal(moved.action, 'error');
});

await test('analyse : paramètre modifié, clé prise par un autre paramètre', async () => {
  const t = target();
  const tpl = template(1, { parameters: [param(1), param(2)] });
  t.store.set(tpl.id, { ...tpl, parameters: [] });
  t.params.set(tpl.id, [param(1), param(3, { key: 'p2' })]);
  const plan = (await T.analyze(file([tpl]), t))[0];
  assert.equal(plan.params[0].action, 'same');
  assert.equal(plan.params[1].action, 'error');
  const changed = template(1, { parameters: [param(1, { name: 'Nouveau', required: true })] });
  t.params.set(tpl.id, [param(1)]);
  const p2 = (await T.analyze(file([changed]), t))[0];
  assert.deepEqual(p2.params[0].changes, ['libellé', 'obligatoire']);
});

await test('analyse : vue retrouvée par son nom, sinon avertissement', async () => {
  const lookup = (name) => param(1, { type: 543210014, lookupTable: 'contact', lookupViewName: name, lookupViewId: G(1) });
  const found = (await T.analyze(file([template(1, { parameters: [lookup('Actifs')] })]), target()))[0].params[0];
  assert.equal(found.viewId, G(900));
  const lost = (await T.analyze(file([template(1, { parameters: [lookup('Perdue')] })]), target()))[0].params[0];
  assert.equal(lost.viewId, null);
  assert.ok(lost.issues.some((i) => i.level === 'warn' && i.text.includes('Vue introuvable')));
});

const writerFor = (t, calls) => ({
  createTemplate: async (id, c) => { calls.push(['createTemplate', id]); if (c.ksga_name === 'BOOM') throw new Error('refusé'); t.store.set(id, { ...template(1), id, name: c.ksga_name, entityName: c.ksga_entityname, state: 0, parameters: [] }); },
  updateTemplate: async (id, c) => { calls.push(['updateTemplate', id, Object.keys(c).join(',')]); },
  createParam: async (tid, id) => { calls.push(['createParam', id]); t.params.set(tid, [...(t.params.get(tid) ?? []), { ...param(1), id, state: 0 }]); },
  updateParam: async (id, c) => { calls.push(['updateParam', id, Object.keys(c).join(',')]); },
  setState: async (kind, id, s) => { calls.push(['setState', kind, id, s]); },
  existingTemplate: async (id) => t.store.get(id) ?? null,
  existingParams: async (id) => t.params.get(id) ?? [],
});

await test('import : création, puis état inactif appliqué en dernier', async () => {
  const t = target();
  const calls = [];
  const logs = [];
  const f = file([template(1, { state: 1, parameters: [param(1, { state: 1 })] })]);
  const plans = await T.analyze(f, t);
  const r = await T.runImport(plans, writerFor(t, calls), (l) => logs.push(l));
  assert.deepEqual(r, { done: 2, failed: 0 });
  assert.deepEqual(calls.map((c) => c[0]), ['createTemplate', 'createParam', 'setState', 'setState']);
  assert.equal(calls[2][1], 'template');
  assert.equal(calls[3][1], 'parameter');
});

await test('import : un template en erreur ne bloque pas les autres, ses paramètres sont ignorés', async () => {
  const t = target();
  const calls = [];
  const f = file([template(1, { name: 'BOOM' }), template(2)]);
  const plans = await T.analyze(f, t);
  const r = await T.runImport(plans, writerFor(t, calls), () => {});
  assert.equal(r.failed, 1);
  assert.equal(r.done, 2);
  assert.ok(!calls.some((c) => c[0] === 'createParam' && c[1] === G(101)));
  assert.ok(calls.some((c) => c[0] === 'createParam' && c[1] === G(102)));
});

await test('import : une mise à jour n\'écrit que les colonnes modifiées', async () => {
  const t = target();
  const calls = [];
  const base = template(1);
  t.store.set(base.id, { ...base, parameters: [] });
  t.params.set(base.id, base.parameters);
  const plans = await T.analyze(file([template(1, { name: 'Autre', parameters: [param(1, { hint: 'aide' })] })]), t);
  await T.runImport(plans, writerFor(t, calls), () => {});
  assert.deepEqual(calls.find((c) => c[0] === 'updateTemplate').slice(2), ['ksga_name']);
  assert.deepEqual(calls.find((c) => c[0] === 'updateParam').slice(2), ['ksga_hint']);
});

await test('import : un élément identique n\'écrit rien', async () => {
  const t = target();
  const calls = [];
  const base = template(1);
  t.store.set(base.id, { ...base, parameters: [] });
  t.params.set(base.id, base.parameters);
  const plans = await T.analyze(file([base]), t);
  const r = await T.runImport(plans, writerFor(t, calls), () => {});
  assert.deepEqual(calls, []);
  assert.deepEqual(r, { done: 0, failed: 0 });
});

await test('lignes Dataverse : aller-retour d\'un template et d\'un paramètre', () => {
  const row = { ksga_emailtemplateid: '{ABC00000-0000-0000-0000-000000000001}', ksga_name: 'N', ksga_description: null, ksga_mode: 543210002, ksga_entityname: 'contact', ksga_tags: 'a|b', ksga_categories: 'cat', ksga_order: 5, ksga_jsontemplate: '{}', statecode: 1 };
  const tpl = T.templateFromRow(row);
  assert.equal(tpl.id, 'abc00000-0000-0000-0000-000000000001');
  assert.deepEqual(tpl.tags, ['a', 'b']); assert.equal(tpl.category, 'cat'); assert.equal(tpl.order, 5);
  assert.equal(tpl.state, 1);
  assert.equal(T.templateColumns(tpl).ksga_tags, 'a|b'); assert.equal(T.templateColumns(tpl).ksga_categories, 'cat'); assert.equal(T.templateColumns(tpl).ksga_order, 5);
  const p = T.paramFromRow({ ksga_emailtemplateparameterid: G(5), ksga_key: 'k', ksga_name: 'K', ksga_type: 543210014, ksga_required: true, ksga_lookuptable: 'contact', ksga_lookupviewid: `{${G(7).toUpperCase()}}`, ksga_maxrecords: 50, ksga_lines: null, statecode: 0 }, 'Actifs');
  assert.equal(p.lookupViewId, G(7));
  assert.equal(p.lookupViewName, 'Actifs');
  assert.equal(p.lines, undefined);
  assert.equal(T.paramColumns(p, G(9)).ksga_lookupviewid, G(9));
});

await test('nom de fichier', () => {
  assert.equal(T.fileName('ksga-dev.crm4.dynamics.com', new Date('2026-12-14T10:00:00Z')), 'ksga-emailtemplates-ksga-dev-crm4-dynamics-com-2026-12-14.json');
  assert.equal(T.fileName('', new Date('2026-12-14T10:00:00Z')), 'ksga-emailtemplates-environnement-2026-12-14.json');
});

console.log(`\n${passed} test(s) réussi(s)`);
writeFileSync(join(dir, 'done'), 'x');

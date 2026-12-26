import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'ksga-display-'));
const entry = join(dir, 'entry.ts');
const out = join(dir, 'display.mjs');
const source = (name) => JSON.stringify(resolve('src/app', name).replace(/\\/g, '/'));
writeFileSync(entry, ['block-headers', 'model', 'i18n', 'i18n-dict'].map((n) => `export * from ${source(n)};`).join('\n'));
await build({ entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', nodePaths: [resolve('node_modules')], logLevel: 'silent' });
const T = await import(pathToFileURL(out).href);

const read = (path) => readFileSync(path, 'utf8');

let passed = 0;
const test = (name, fn) => {
  try {
    T.setLang('en');
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    console.error('FAIL ' + name + '\n  ' + (e instanceof Error ? e.message : e));
    process.exitCode = 1;
  }
};

const def = {
  model: { root: { fields: ['firstname'] }, tables: [{ id: 't1', label: 'Opportunity', columns: [] }] },
  labels: {},
  conditions: { c1: { logic: 'and', rules: [{ ref: 'firstname', op: 'eq', value: 'Ana' }] } },
};
const labels = (html) => [...html.matchAll(/<span(?: style="[^"]*")?>([^<]+)<\/span>/g)].map((m) => m[1]);

test('en-tête de condition en anglais', () => assert.deepEqual(labels(T.condHeader(def, 'c1')).slice(0, 1), ['IF']));
test('condition introuvable en anglais', () => assert.match(T.condHeader(def, 'zz'), /<span>Condition not found: zz<\/span>/));
test('en-tête « Sinon si » en anglais', () => assert.equal(labels(T.elseifHeader(def, 'c1'))[0], 'ELSE IF'));
test('branche « Sinon si » introuvable en anglais', () => assert.match(T.elseifHeader(def, 'zz'), /ELSE IF: condition not found zz/));
test('en-tête de tableau en anglais', () => assert.deepEqual(labels(T.tableHeader(def, 't1')).slice(0, 2), ['TABLE', 'one row per Opportunity']));
test('tableau introuvable en anglais', () => assert.match(T.tableHeader(def, 'zz'), /TABLE not found: zz/));
test('en-têtes inchangés en français', () => {
  T.setLang('fr');
  assert.equal(labels(T.condHeader(def, 'c1'))[0], 'SI');
  assert.deepEqual(labels(T.tableHeader(def, 't1')).slice(0, 2), ['TABLEAU', 'une ligne par Opportunity']);
});

test('libellés « ALORS » et « SINON » traduits dans chaque langue', () => {
  const css = read('src/styles.scss');
  for (const l of ['en', 'es', 'pt', 'it']) {
    for (const part of ['then', 'else']) {
      assert.match(css, new RegExp(`html\\[lang=${l}\\] \\.paper \\[data-ksga-part=${part}\\]::before\\{content:'[^']+'\\}`), `${l} / ${part}`);
    }
  }
});

test('les en-têtes de blocs suivent un changement de langue', () => {
  assert.match(read('src/app/editor-pane.ts'), /const cond = JSON\.stringify\(\[language,/);
});

test('l’interrupteur d’envoi n’hérite d’aucune classe globale', () => {
  const settings = read('src/app/settings.ts');
  const name = settings.match(/<label class="([\w-]+)">\s*<input type="checkbox" \[checked\]="s\(\)\.allowSend"/)?.[1];
  assert.ok(name, 'libellé de l’interrupteur introuvable');
  assert.doesNotMatch(read('src/styles.scss'), new RegExp(`\\.${name}(?![\\w-])`), `la classe « ${name} » existe aussi dans styles.scss`);
});

test('la page des réglages a le même titre que le menu', () => {
  const key = read('src/app/settings.ts').match(/<h1>\{\{ tr\('([^']+)'\) \}\}<\/h1>/)?.[1];
  assert.equal(T.tr(key), 'Settings');
});

test('une donnée déjà en destinataire n’est pas ajoutée deux fois', () => {
  const list = [{ kind: 'tag', ref: 'emailaddress1' }];
  assert.deepEqual(T.withRecipient(list, { kind: 'tag', ref: 'emailaddress1' }), list);
});
test('une adresse déjà saisie n’est pas ajoutée deux fois, quelle que soit la casse', () => {
  const list = [{ kind: 'address', value: 'ana@example.com' }];
  assert.deepEqual(T.withRecipient(list, { kind: 'address', value: 'Ana@Example.com' }), list);
});
test('un nouveau destinataire est ajouté à la suite', () => {
  const list = [{ kind: 'tag', ref: 'emailaddress1' }];
  const next = { kind: 'address', value: 'bo@example.com' };
  assert.deepEqual(T.withRecipient(list, next), [...list, next]);
});

test('les libellés de l’aperçu de test sont tous traduits', () => {
  const written = [...read('src/app/test-pane.ts').matchAll(/<span class="k">([^<]*)<\/span>/g)].map((m) => m[1].trim());
  assert.ok(written.length >= 5, 'libellés de l’aperçu introuvables');
  assert.deepEqual(written.filter((t) => !/^\{\{ tr\('[^']+'\) \}\}$/.test(t)), []);
});

test('la colonne des libellés de l’aperçu contient le plus long d’entre eux', () => {
  const card = read('src/app/test-pane.ts').match(/<div class="card hdr ([\w-]+)"/)?.[1];
  assert.ok(card, 'l’aperçu n’a pas sa propre largeur de libellés');
  const rule = read('src/styles.scss').match(new RegExp(`\\.hdr\\.${card} \\.k\\{([^}]*)\\}`))?.[1] ?? '';
  const width = Number(rule.match(/(?:^|;)width:(\d+)px/)?.[1]);
  assert.ok(width >= 90, `largeur ${width || 'absente'} : « Enregistrement » demande 84 px`);
  assert.match(rule, /(?:^|;)flex:none/);
});

test('les champs modifiés annoncés à l’import sont traduits', () => {
  const src = read('src/app/transfer.ts');
  const names = src.match(/const names: Record<string, string> = \{([\s\S]*?)\};/)?.[1] ?? '';
  const labels = new Set([...src.matchAll(/labels\.push\('([^']+)'\)/g), ...names.matchAll(/: '([^']+)'/g)].map((m) => m[1]));
  assert.ok(labels.size >= 20, 'champs comparés introuvables');
  assert.deepEqual([...labels].filter((l) => T.DICT[l]?.filter(Boolean).length !== 4), []);
});

test('un champ inséré n’est suivi d’aucune espace', () => {
  const body = read('src/app/editor-pane.ts').match(/\n  insertTag\(ref: string\): void \{([\s\S]*?)\n  \}/)?.[1] ?? '';
  const inserted = [...body.matchAll(/`(<span [^`]*)`/g)].map((m) => m[1]);
  assert.equal(inserted.length, 2, 'insertions dans l’objet et dans le corps introuvables');
  assert.deepEqual(inserted.filter((html) => !html.endsWith('</span>')), []);
});

test('le curseur reste utilisable après un champ placé à la fin de l’objet', () => {
  const body = read('src/app/editor-pane.ts').match(/\n  insertTag\(ref: string\): void \{([\s\S]*?)\n  \}/)?.[1] ?? '';
  assert.doesNotMatch(body, /execCommand\('insertHTML'/, 'Chrome laisse le curseur dans le champ, où la frappe est perdue');
  const rule = read('src/styles.scss').match(/\.hrow \.subj\{([^}]*)\}/)?.[1];
  assert.ok(rule, 'style de l’objet introuvable');
  assert.doesNotMatch(rule, /display:flex/, 'en flex, le curseur placé après le dernier champ repart au début');
});

test('un lien inséré n’est suivi d’aucune espace', () => {
  const body = read('src/app/editor-pane.ts').match(/\n  saveLink\(id: string \| null, res: LinkResult\): void \{([\s\S]*?)\n  \}/)?.[1] ?? '';
  const inserted = [...body.matchAll(/`(<a [^`]*)`/g)].map((m) => m[1]);
  assert.equal(inserted.length, 1, 'insertion du lien introuvable');
  assert.deepEqual(inserted.filter((html) => !html.endsWith('</a>')), []);
});

console.log(`\n${passed} test(s) réussi(s)`);

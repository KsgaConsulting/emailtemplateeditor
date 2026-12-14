const fs = require('fs');
const dir = 'C:/Users/33612/Documents/CRM/ksga/Ksga/Ksga.EmailTemplateEditor/src/app';
const dictKeys = new Map();
for (const f of ['i18n-dict-1.ts', 'i18n-dict-2.ts', 'i18n-dict-3.ts', 'i18n-dict-4.ts', 'i18n-dict-5.ts']) {
  const s = fs.readFileSync(`${dir}/${f}`, 'utf8');
  for (const m of s.matchAll(/^\s+"((?:[^"\\]|\\.)*)": \[((?:"(?:[^"\\]|\\.)*"(?:, )?){4})\],?$/gm)) dictKeys.set(m[1], m[2]);
  const lines = s.split('\n').filter((l) => /^\s+"/.test(l));
  const parsed = [...s.matchAll(/^\s+"((?:[^"\\]|\\.)*)": \[/gm)].length;
  if (lines.length !== parsed) console.log(f, 'lignes mal formées :', lines.length - parsed);
}
const used = new Map();
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.startsWith('i18n'))) {
  const s = fs.readFileSync(`${dir}/${f}`, 'utf8');
  for (const m of s.matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) used.set(m[1].replace(/\\'/g, "'"), f);
}
const core = fs.readFileSync(`${dir}/transfer.ts`, 'utf8');
for (const m of core.matchAll(/issue\('(?:error|warn)', (?:'[^']*'|`[^`]*`|[^,'`]+), '((?:[^'\\]|\\.)*)'/g)) used.set(m[1], 'transfer.ts');
for (const m of core.matchAll(/line\((?:'[a-z]+'|[^,]+), '((?:[^'\\]|\\.)*)'/g)) used.set(m[1], 'transfer.ts');
const missing = [...used.keys()].filter((k) => !dictKeys.has(k));
const unused = [...dictKeys.keys()].filter((k) => !used.has(k));
console.log('clés du code :', used.size, '· entrées du dictionnaire :', dictKeys.size, '· manquantes :', missing.length);
console.log(missing.slice(0, 60).map((k) => `  ${used.get(k)}: ${k.slice(0, 90)}`).join('\n'));
if (process.argv[2] === 'unused') console.log('non utilisées :', unused.length, unused.slice(0, 80).join(' | '));
let bad = 0;
for (const [k, v] of dictKeys) {
  const ph = (k.match(/\{\d+\}/g) || []).sort().join();
  const cols = [...v.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  cols.forEach((c, i) => { if ((c.match(/\{\d+\}/g) || []).sort().join() !== ph) { bad++; console.log('PLACEHOLDER', i, k.slice(0, 60)); } });
}
console.log('placeholders incohérents :', bad);

import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist', 'ksga-email-template-editor', 'browser');
const target = join(root, 'solution', 'WebResources', 'ksga_', 'EmailTemplateEditor');
const files = ['main.js', 'polyfills.js', 'styles.css'];

for (const f of files) {
  if (!existsSync(join(dist, f))) throw new Error(`${f} introuvable dans ${dist} : lancer « ng build » (configuration production, sans hash).`);
}
mkdirSync(target, { recursive: true });
for (const f of files) copyFileSync(join(dist, f), join(target, f));

const page = (prefix) => `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Éditeur de template e-mail</title>
  <base href="./">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="${prefix}styles.css">
</head>
<body>
  <app-root></app-root>
<script src="${prefix}polyfills.js" type="module"></script><script src="${prefix}main.js" type="module"></script></body>
</html>
`;
writeFileSync(join(target, 'app.html'), page('/WebResources/ksga_/EmailTemplateEditor/'));
writeFileSync(join(target, 'index.html'), page(''));
console.log('Ressources web écrites dans', target);

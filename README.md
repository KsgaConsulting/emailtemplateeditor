# Ksga.EmailTemplateEditor

Éditeur de templates d'e-mail pour Dynamics 365 / Dataverse.

Une application Angular, livrée comme ressource web, permet de composer un template (destinataires, objet, corps,
conditions, tableaux dynamiques, paramètres) et de l'enregistrer dans la colonne `ksga_jsontemplate` de la table
`ksga_emailtemplate`. Un sélecteur, appelé depuis un bouton de la barre de commandes d'un formulaire, permet ensuite de
choisir un template, de renseigner ses paramètres et de créer l'e-mail (brouillon CRM ou brouillon Outlook).

## Télécharger la solution

Le dossier [`download/`](download) contient la solution Dataverse `KsgaEmailTemplate` (version 1.0.0.0), prête à importer :
[`KsgaEmailTemplate_1_0_0_0_managed.zip`](download/KsgaEmailTemplate_1_0_0_0_managed.zip) (solution gérée).

Import : Power Apps > Solutions > Importer une solution, ou

```bash
pac solution import --path download/KsgaEmailTemplate_1_0_0_0_managed.zip --publish-changes
```

La solution contient les tables `ksga_emailtemplate` et `ksga_emailtemplateparameter`, l'application modèle « Éditeur KSGA »
(Email templates et Settings), les ressources web et les variables d'environnement `ksga_Delivery`, `ksga_GraphSignIn`,
`ksga_GraphClientId`, `ksga_GraphTenantId` et `ksga_AllowSend`. L'envoi automatique est désactivé par défaut. Les boutons de
barre de commandes se créent ensuite depuis l'écran Settings.

## Contenu

| Dossier | Rôle |
|---|---|
| `src/` | Application Angular 20 (éditeur, sélecteur, écran de paramètres) |
| `scripts/` | Packaging des ressources web, contrôle de la couverture des traductions |
| `seed/` | Générateur de templates d'exemple |
| `solution/` | Solution Dataverse décompressée (tables, application modèle, plan de site, ressources web) |

Langues de l'interface : anglais, français, espagnol, portugais, italien.

## Développement

```bash
npm install
npm start
```

L'application est servie sur `http://localhost:4200/`. Sans Dynamics 365, elle s'ouvre en mode local avec des données
d'exemple. Pour ouvrir un écran précis :

- éditeur : `http://localhost:4200/`
- sélecteur : `http://localhost:4200/?data={"mode":"selector","entity":"account","id":"<guid>"}`
- paramètres : `http://localhost:4200/?data={"mode":"settings"}`

Contrôle des traductions :

```bash
node scripts/i18n-coverage.cjs
```

## Compilation et déploiement

```bash
npm run package
pac solution pack --zipfile out/ksga_new.zip --folder solution --packagetype Unmanaged
pac solution import --path out/ksga_new.zip --publish-changes
```

`npm run package` compile l'application et copie `main.js`, `polyfills.js` et `styles.css` dans
`solution/WebResources/ksga_/EmailTemplateEditor`, avec les pages `app.html` et `index.html`. Ces cinq fichiers sont
générés et ne sont pas versionnés.

## Boutons « Email template »

Les boutons de barre de commandes sont créés depuis l'écran Paramètres de l'application (table, application modèle,
libellé, catégories, icône, position, règle facultative). Ce sont des actions d'application (`appaction`) : elles ne font
pas partie de la solution et se publient dans l'environnement où elles sont créées.

## Copier des templates entre environnements

Dans la liste Email Templates, le bouton **Export** (avec des templates sélectionnés) et le bouton **Import** (sans sélection) ouvrent l'écran de transfert. Les templates et leurs paramètres s'exportent dans un fichier JSON (`ksga-emailtemplate-export`, version 1). À l'import, une analyse indique pour chaque élément s'il sera créé, modifié, identique ou en erreur, sans rien écrire ; l'import n'a lieu qu'après confirmation et ne supprime jamais rien. Ces deux boutons font partie de la solution (ruban de la table).

## Appeler le sélecteur

La ressource web `ksga_EmailTemplateSelector.js` expose deux points d'entrée :

- `Ksga.EmailTemplate.Selector.open({ entity, id, categories, templateId, params })` : depuis n'importe quel contexte ;
- `Ksga.EmailTemplate.Selector.openFromForm(PrimaryControl, categories, templateId, paramsJson, ruleWebResource, ruleFunction)` :
  fonction de bouton de formulaire. `categories` est une liste séparée par `|`, `paramsJson` un objet JSON de valeurs de
  paramètres (une valeur `@colonne` est lue sur le formulaire). Si `ruleWebResource` et `ruleFunction` sont renseignés, la
  fonction reçoit le contexte du formulaire au clic : `true` ouvre le sélecteur, `false` affiche « non disponible », un texte
  est affiché à l'utilisateur.

## Templates d'exemple

```bash
node seed/build-templates.mjs
```

Génère `seed/templates.json` (templates sur les tables contact, compte et opportunité) et `seed/param-templates.json`
(templates avec paramètres).

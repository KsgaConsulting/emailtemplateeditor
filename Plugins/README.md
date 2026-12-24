# Custom API `ksga_CreateEmailFromTemplate`

Crée l'e-mail d'un template pour un enregistrement, comme le sélecteur de template, mais depuis du code ou un flux :
**brouillon** (`Send` = false, défaut) ou **e-mail envoyé** (`Send` = true). Renvoie l'identifiant de l'e-mail.
Le même résultat que le sélecteur : destinataires, objet et corps sont calculés par un moteur C# qui reprend celui de l'éditeur
(corps identique à l'octet près sur les templates d'exemple).

## Contrat

| | Nom | Type | Obligatoire | Rôle |
|---|---|---|---|---|
| Entrée | `EntityName` | Texte | oui | Nom logique de la table de l'enregistrement (`contact`) |
| Entrée | `EntityId` | Guid | oui | Enregistrement concerné (champ « Concerne » de l'e-mail) |
| Entrée | `TemplateId` | Guid | oui | `ksga_emailtemplate` : actif et fait pour cette table |
| Entrée | `Send` | Booléen | non (faux) | Vrai : l'e-mail est envoyé après sa création |
| Entrée | `Parameters` | Texte | non | Objet JSON `{"clé":"valeur"}` : valeurs des paramètres du template |
| Entrée | `To`, `Cc`, `Bcc` | Texte | non | Adresses (séparées par `;`, `,` ou un saut de ligne) ajoutées à l'e-mail si elles n'y sont pas déjà |
| Sortie | `EmailId` | Guid | | Activité e-mail créée |

Action globale (non liée à une table), exécutée avec les droits de l'appelant ; l'expéditeur (« De ») est l'utilisateur qui appelle.

### Destinataires supplémentaires

L'e-mail est d'abord calculé avec les destinataires du template ; les adresses de `To`, `Cc` et `Bcc` y sont ensuite ajoutées, **sauf si l'adresse figure déjà dans l'e-mail** (dans À, Cc ou Cci, sans tenir compte des majuscules). Les adresses sont rapprochées d'un contact, utilisateur, prospect ou compte du CRM quand c'est possible. Une adresse mal formée fait échouer l'appel avant toute création. L'envoi (`Send`) se fait après cet ajout.

### Paramètres du template

Les clés sont celles de la table `ksga_emailtemplateparameter` du template. Valeurs : texte tel quel, nombres `12.5`,
date `AAAA-MM-JJ` (avec heure : `AAAA-MM-JJThh:mm`), choix = la **valeur** de l'option, choix multiples = valeurs séparées par `;`
(ou tableau JSON), recherche = GUID de l'enregistrement. Les règles du template s'appliquent (obligatoire, bornes, dates autorisées,
valeurs permises) ; une clé inconnue est refusée. Toute erreur renvoie une réponse 400 avec un message explicite.

## Utilisation

Power Automate : action « Effectuer une action non liée » (Dataverse), nom `ksga_CreateEmailFromTemplate`, puis renseigner les entrées.

Plugin C# :

```csharp
var request = new OrganizationRequest("ksga_CreateEmailFromTemplate")
{
    ["EntityName"] = "contact",
    ["EntityId"] = contactId,
    ["TemplateId"] = templateId,
    ["Send"] = false,
    ["Parameters"] = "{\"offer\":\"pro\",\"discount\":\"10\"}",
};
var emailId = (Guid)service.Execute(request)["EmailId"];
```

API Web : `POST /api/data/v9.2/ksga_CreateEmailFromTemplate` avec le même contenu en JSON.

## À savoir

- **Envoi** : `Send` = true envoie réellement l'e-mail avec la boîte de l'utilisateur. Le réglage `ksga_AllowSend` (qui protège les utilisateurs du sélecteur) ne s'applique pas ici : c'est l'appelant qui décide. Sans aucun destinataire (ni ceux du template, ni `To`/`Cc`/`Bcc`), rien n'est créé et l'appel échoue. Si l'envoi échoue, le brouillon reste créé et son identifiant figure dans le message d'erreur.
- **Modes du template** (`ksga_mode`) : sans effet, ils ne concernent que le sélecteur.
- **Droits** : lecture de `ksga_emailtemplate` et de ses paramètres, des tables lues par le template, création d'e-mails.
- **Appel depuis un plugin synchrone** : l'e-mail est créé dans la transaction de l'appelant ; préférer `Send` = false en pré-opération et envoyer ensuite, ou un plugin asynchrone.
- **Non calculé** : les appels API du template (`model.apis`) ne sont pas exécutés (valeur vide), comme dans l'aperçu.
- **Mise en forme** : formats, fuseau et culture viennent du template (`settings.format`).

## Projets

| Dossier | Rôle |
|---|---|
| `Ksga.EmailTemplate.Plugins` | .NET Framework 4.6.2, signé, isolation bac à sable. `Engine/` : moteur de rendu (port de `src/app/test-engine.ts`, `params.ts`, `compose.ts`) ; `Dataverse/` : lecture des données (`DataLoader`) et création/envoi (`TemplateEmailService`) ; `CreateEmailFromTemplatePlugin` : point d'entrée de la Custom API. HtmlAgilityPack est fusionné (ILRepack, `ILRepack.targets`) ; les assemblages du SDK Dataverse ne le sont pas. |
| `Ksga.EmailTemplate.Plugins.Tests` | MSTest (.NET Framework 4.8) : JSON, balises, conditions, tableaux, liens, assainissement, formats, paramètres. |

```bash
dotnet build -c Release Ksga.EmailTemplate.Plugins    # dll dans bin/Release/net462
dotnet test Ksga.EmailTemplate.Plugins.Tests
```

## Signature

Dataverse demande un assemblage signé. Placer la clé `ksgaConsulting.snk` (ou la vôtre sous ce nom) dans `Ksga.EmailTemplate.Plugins/` avant de compiler ; sans clé, le projet compile et les tests passent, mais l’assemblage n’est pas signé.

## Enregistrement dans Dataverse (fait en dev, dans la solution `KsgaEmailTemplate`)

1. Assemblage `Ksga.EmailTemplate.Plugins` (isolation bac à sable, jeton `2de5d86a67d3f2a3`), type `Ksga.EmailTemplate.CreateEmailFromTemplatePlugin`.
2. Custom API `ksga_CreateEmailFromTemplate` : liaison globale, action, type de plugin ci-dessus, aucune étape de traitement autorisée ; 5 paramètres de requête et la propriété de réponse `EmailId`.

Mise à jour du code : modifier le contenu de l'assemblage (`PATCH pluginassemblies(<id>)`, colonne `content`) ou `pac plugin push`.

## Cohérence avec l'éditeur

Toute évolution du moteur de rendu de l'éditeur (`test-engine.ts`, `compose.ts`, `params.ts`, `loadTestData`) doit être reportée dans `Engine/` et `Dataverse/DataLoader.cs`.
Contrôle utilisé : créer le même e-mail avec le sélecteur et avec l'API sur la même fiche et comparer le corps.

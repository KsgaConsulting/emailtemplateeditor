var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.Messages = {

    language: "en",

    primaryLanguages: { 9: "en", 12: "fr" },

    catalogs: {
        en: {
            "command.saveFirst": "Save the template before editing it.",
            "command.saveFailed": "Saving failed: {0}",
            "command.editorFailed": "The editor could not be opened: {0}",
            "editor.title": "Email template editor",

            "entity.hint": "Choose the table this template is for. It cannot be changed after creation.",
            "entity.search": "Search a table (name or logical name)…",
            "entity.loading": "Loading tables…",
            "entity.empty": "No table matches “{0}”.",
            "entity.custom": "Custom",
            "entity.change": "Change",
            "entity.error": "The tables could not be loaded: {0}",
            "lookup.entityHint": "Choose the table the user will search in.",
            "view.hint": "Choose a view of this table: only its records are offered to the user. Leave on “All records” for no filter.",
            "view.label": "View",
            "view.all": "All records",
            "view.default": "default",
            "view.noTable": "Choose the table first.",
            "view.loading": "Loading views…",
            "view.error": "The views could not be loaded: {0}",
            "param.rangeError": "The maximum must be greater than or equal to the minimum.",
            "form.tab.general": "General",
            "form.tab.parameters": "Parameters",
            "choices.hint": "Options offered to the user, as they will read them. To store a value different from the label, type value|label.",
            "choices.empty": "No option",
            "choices.placeholder": "Add an option…",
            "choices.add": "Add",
            "choices.remove": "Remove the option {0}",
            "choices.error.empty": "Enter an option.",
            "choices.error.duplicate": "The option “{0}” already exists.",
            "choices.error.tooLong": "Too many options: the limit is {0} characters.",
            "selector.title": "Choose a template",
            "selector.saveFirst": "Save the record before choosing a template.",
            "selector.invalid": "The selector needs a table and a valid record.",
            "selector.failed": "The selector could not be opened: {0}",
            "selector.badParams": "The button parameters are not valid JSON: {0}",

            "categories.empty": "No category",
            "categories.placeholder": "Add a category…",
            "categories.add": "Add",
            "categories.remove": "Remove the category {0}",
            "categories.error.empty": "Enter a category name.",
            "categories.error.separator": "The | character is not allowed in a category.",
            "categories.error.duplicate": "The category \"{0}\" already exists.",
            "categories.error.tooLong": "Too many categories: the limit is {0} characters.",

            "preview.empty": "This template has no content yet. Click Edit to create it.",
            "preview.invalid": "The template JSON cannot be read: {0}",
            "preview.subject": "Subject",
            "preview.to": "To",
            "preview.cc": "Cc",
            "preview.bcc": "Bcc",
            "preview.if": "IF",
            "preview.then": "THEN",
            "preview.else": "ELSE",
            "preview.elseif": "ELSE IF",
            "preview.table": "TABLE",
            "preview.tableRowPer": "one row per {0}",
            "preview.image": "Image",
            "preview.unknown": "unknown",

            "logic.and": "AND",
            "logic.or": "OR",

            "op.eq": "=",
            "op.ne": "≠",
            "op.gt": ">",
            "op.ge": "≥",
            "op.lt": "<",
            "op.le": "≤",
            "op.contains": "contains",
            "op.notContains": "does not contain",
            "op.startsWith": "starts with",
            "op.in": "is in",
            "op.notIn": "is not in",
            "op.null": "is empty",
            "op.notNull": "is not empty",
            "op.hasRows": "has at least one row",
            "op.noRows": "has no row"
        },
        fr: {
            "command.saveFirst": "Enregistrez le template avant de l'éditer.",
            "command.saveFailed": "L'enregistrement a échoué : {0}",
            "command.editorFailed": "Impossible d'ouvrir l'éditeur : {0}",
            "editor.title": "Éditeur de template e-mail",

            "entity.hint": "Choisissez la table concernée par ce template. Elle ne pourra plus être modifiée après la création.",
            "entity.search": "Rechercher une table (nom ou nom logique)…",
            "entity.loading": "Chargement des tables…",
            "entity.empty": "Aucune table ne correspond à « {0} ».",
            "entity.custom": "Personnalisée",
            "entity.change": "Changer",
            "entity.error": "Impossible de charger les tables : {0}",
            "lookup.entityHint": "Choisissez la table dans laquelle l'utilisateur cherchera.",
            "view.hint": "Choisissez une vue de cette table : seuls ses enregistrements seront proposés à l'utilisateur. « Tous les enregistrements » = aucun filtre.",
            "view.label": "Vue",
            "view.all": "Tous les enregistrements",
            "view.default": "par défaut",
            "view.noTable": "Choisissez d'abord la table.",
            "view.loading": "Chargement des vues…",
            "view.error": "Impossible de charger les vues : {0}",
            "param.rangeError": "Le maximum doit être supérieur ou égal au minimum.",
            "form.tab.general": "Général",
            "form.tab.parameters": "Paramètres",
            "choices.hint": "Options proposées à l'utilisateur, telles qu'il les lira. Pour enregistrer une valeur différente du libellé, saisissez valeur|libellé.",
            "choices.empty": "Aucune option",
            "choices.placeholder": "Ajouter une option…",
            "choices.add": "Ajouter",
            "choices.remove": "Retirer l'option {0}",
            "choices.error.empty": "Saisissez une option.",
            "choices.error.duplicate": "L'option « {0} » existe déjà.",
            "choices.error.tooLong": "Trop d'options : la limite est de {0} caractères.",
            "selector.title": "Choisir un template",
            "selector.saveFirst": "Enregistrez l'enregistrement avant de choisir un template.",
            "selector.invalid": "Le sélecteur a besoin d'une table et d'un enregistrement valides.",
            "selector.failed": "Impossible d'ouvrir le sélecteur : {0}",
            "selector.badParams": "Les paramètres du bouton ne sont pas un JSON valide : {0}",

            "categories.empty": "Aucune catégorie",
            "categories.placeholder": "Ajouter une catégorie…",
            "categories.add": "Ajouter",
            "categories.remove": "Retirer la catégorie {0}",
            "categories.error.empty": "Saisissez un nom de catégorie.",
            "categories.error.separator": "Le caractère | n'est pas autorisé dans une catégorie.",
            "categories.error.duplicate": "La catégorie « {0} » existe déjà.",
            "categories.error.tooLong": "Trop de catégories : la limite est de {0} caractères.",

            "preview.empty": "Ce template n'a pas encore de contenu. Cliquez sur Éditer pour le créer.",
            "preview.invalid": "Le JSON du template est illisible : {0}",
            "preview.subject": "Objet",
            "preview.to": "À",
            "preview.cc": "Cc",
            "preview.bcc": "Cci",
            "preview.if": "SI",
            "preview.then": "ALORS",
            "preview.else": "SINON",
            "preview.elseif": "SINON SI",
            "preview.table": "TABLEAU",
            "preview.tableRowPer": "une ligne par {0}",
            "preview.image": "Image",
            "preview.unknown": "inconnu",

            "logic.and": "ET",
            "logic.or": "OU",

            "op.eq": "=",
            "op.ne": "≠",
            "op.gt": ">",
            "op.ge": "≥",
            "op.lt": "<",
            "op.le": "≤",
            "op.contains": "contient",
            "op.notContains": "ne contient pas",
            "op.startsWith": "commence par",
            "op.in": "est dans",
            "op.notIn": "n'est pas dans",
            "op.null": "est vide",
            "op.notNull": "n'est pas vide",
            "op.hasRows": "a au moins une ligne",
            "op.noRows": "n'a aucune ligne"
        }
    },

    setLanguage: function (language) {

        this.language = this.catalogs[language] ? language : "en";

        return this.language;

    },

    languageFromLcid: function (lcid) {

        var primary = Number(lcid) & 0x3FF;

        return this.primaryLanguages[primary] || "en";

    },

    detectLanguage: function () {

        try {
            var xrm = typeof Xrm !== "undefined" ? Xrm : window.parent.Xrm;
            var lcid = xrm.Utility.getGlobalContext().userSettings.languageId;
            return this.setLanguage(this.languageFromLcid(lcid));
        } catch (e) {
            return this.setLanguage("en");
        }

    },

    t: function (code, args) {

        var text = this.catalogs[this.language][code];

        if (text === undefined) {
            text = this.catalogs.en[code];
        }

        if (text === undefined) {
            return code;
        }

        var values = args || [];

        return text.replace(/\{(\d+)\}/g, function (match, index) {
            return values[index] === undefined ? match : String(values[index]);
        });

    },

    error: function (code, args) {

        var error = new Error(this.t(code, args));
        error.code = code;
        error.args = args || [];

        return error;

    }
};

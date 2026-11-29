var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.Selector = {

    webResource: "ksga_/EmailTemplateEditor/app.html",

    guid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,

    clean: function (id) {

        return String(id || "").replace(/[{}]/g, "").toLowerCase();

    },

    texts: {
        en: {
            title: "Choose a template",
            saveFirst: "Save the record before choosing a template.",
            invalid: "The selector needs a table and a valid record.",
            failed: "The selector could not be opened: {0}",
            badParams: "The button parameters are not valid JSON: {0}",
            saveFailed: "Saving failed: {0}",
            notAllowed: "This action is not available for this record.",
            custom: "{0}",
            ruleFailed: "The rule of this button could not be evaluated: {0}"
        },
        fr: {
            title: "Choisir un template",
            saveFirst: "Enregistrez l'enregistrement avant de choisir un template.",
            invalid: "Le sélecteur a besoin d'une table et d'un enregistrement valides.",
            failed: "Impossible d'ouvrir le sélecteur : {0}",
            badParams: "Les paramètres du bouton ne sont pas un JSON valide : {0}",
            saveFailed: "L'enregistrement a échoué : {0}",
            notAllowed: "Cette action n'est pas disponible pour cet enregistrement.",
            custom: "{0}",
            ruleFailed: "La règle de ce bouton n'a pas pu être évaluée : {0}"
        }
    },

    t: function (code, args) {

        var lcid = 1033;

        try {
            lcid = Xrm.Utility.getGlobalContext().userSettings.languageId;
        } catch (e) {
            lcid = 1033;
        }

        var catalog = Ksga.EmailTemplate.Selector.texts[lcid === 1036 ? "fr" : "en"];
        var text = catalog[code] || code;

        (args || []).forEach(function (value, i) {
            text = text.replace("{" + i + "}", value);
        });

        return text;

    },

    alert: function (code, args) {

        return Xrm.Navigation.openAlertDialog({ text: Ksga.EmailTemplate.Selector.t(code, args) });

    },

    open: function (options) {

        var self = Ksga.EmailTemplate.Selector;
        var o = options || {};

        var id = self.clean(o.id);

        if (!o.entity || !/^[a-z_][a-z0-9_]*$/i.test(o.entity) || !self.guid.test(id)) {
            return self.alert("invalid");
        }

        var data = {
            mode: "selector",
            entity: o.entity,
            id: id,
            categories: o.categories || [],
            templateId: o.templateId ? self.clean(o.templateId) : "",
            params: o.params || {}
        };

        return Xrm.Navigation.navigateTo(
            { pageType: "webresource", webresourceName: self.webResource, data: JSON.stringify(data) },
            { target: 2, position: 1, width: { value: 90, unit: "%" }, height: { value: 92, unit: "%" }, title: self.t("title") }
        ).catch(function (error) {
            return self.alert("failed", [error && error.message ? error.message : error]);
        });

    },

    fieldValue: function (formContext, name) {

        var attribute = formContext.getAttribute(name);
        var value = attribute ? attribute.getValue() : null;

        if (value === null || value === undefined) {
            return null;
        }

        if (Array.isArray(value)) {
            return value.length && value[0].id ? Ksga.EmailTemplate.Selector.clean(value[0].id) : null;
        }

        if (value instanceof Date) {
            return value.toISOString();
        }

        return String(value);

    },

    loadRule: function (webResource, functionName) {

        function resolve() {
            var target = window;
            String(functionName).split(".").forEach(function (part) { target = target ? target[part] : undefined; });
            return typeof target === "function" ? target : null;
        }

        var found = resolve();

        if (found) {
            return Promise.resolve(found);
        }

        return new Promise(function (done, fail) {

            var script = document.createElement("script");

            script.src = "/WebResources/" + String(webResource).replace(/^\/+/, "");

            script.onload = function () {
                var fn = resolve();
                if (fn) { done(fn); } else { fail(new Error(functionName)); }
            };

            script.onerror = function () { fail(new Error(webResource)); };

            document.head.appendChild(script);
        });

    },

    openFromForm: function (formContext, categories, templateId, paramsJson, ruleWebResource, ruleFunction) {

        var self = Ksga.EmailTemplate.Selector;
        var id = self.clean(formContext.data.entity.getId());

        if (id === "") {
            return self.alert("saveFirst");
        }

        var params = {};

        if (paramsJson) {
            try {
                var raw = typeof paramsJson === "string" ? JSON.parse(paramsJson) : paramsJson;
                Object.keys(raw).forEach(function (key) {
                    var v = raw[key];
                    var value = typeof v === "string" && v.charAt(0) === "@" ? self.fieldValue(formContext, v.slice(1)) : v;
                    if (value !== null && value !== undefined && value !== "") {
                        params[key] = value;
                    }
                });
            } catch (e) {
                return self.alert("badParams", [e.message]);
            }
        }

        if (ruleWebResource && ruleFunction) {

            return self.loadRule(ruleWebResource, ruleFunction).then(function (rule) {

                return rule(formContext);

            }).then(function (allowed) {

                if (allowed === true) {
                    return self.openFromForm(formContext, categories, templateId, paramsJson);
                }

                return typeof allowed === "string" && allowed ? self.alert("custom", [allowed]) : self.alert("notAllowed");

            }, function (error) {

                return self.alert("ruleFailed", [error && error.message ? error.message : error]);

            });
        }

        var list = String(categories || "").split("|").map(function (c) { return c.trim(); }).filter(Boolean);
        var saved = formContext.data.entity.getIsDirty() ? formContext.data.save() : Promise.resolve();

        return Promise.resolve(saved).then(function () {

            return self.open({ entity: formContext.data.entity.getEntityName(), id: id, categories: list, templateId: templateId || "", params: params });

        }, function (error) {

            return self.alert("saveFailed", [error && error.message ? error.message : error]);

        });

    }
};

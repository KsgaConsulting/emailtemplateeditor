var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.Commands = {

    entityName: "ksga_emailtemplate",

    editorWebResource: "ksga_/EmailTemplateEditor/app.html",

    formTypeUpdate: 2,

    isEditEnabled: function (formContext) {

        return !!formContext && formContext.ui.getFormType() === Ksga.EmailTemplate.Commands.formTypeUpdate;

    },

    recordId: function (formContext) {

        var id = formContext.data.entity.getId();

        return id ? id.replace(/[{}]/g, "").toLowerCase() : "";

    },

    alert: function (code, args) {

        var text = Ksga.EmailTemplate.Messages.t(code, args);

        return Xrm.Navigation.openAlertDialog({ text: text });

    },

    openEditor: function (formContext) {

        var self = Ksga.EmailTemplate.Commands;
        var messages = Ksga.EmailTemplate.Messages;

        messages.detectLanguage();

        var id = this.recordId(formContext);

        if (id === "") {
            return this.alert("command.saveFirst");
        }

        var saved = formContext.data.entity.getIsDirty() ? formContext.data.save() : Promise.resolve();

        return Promise.resolve(saved).then(function () {

            return self.navigate(id).catch(function (error) {
                return self.alert("command.editorFailed", [error && error.message ? error.message : error]);
            });

        }, function (error) {

            return self.alert("command.saveFailed", [error && error.message ? error.message : error]);

        }).then(function () {

            return formContext.data.refresh(false);

        }).then(function () {

            if (Ksga.EmailTemplate.Form) {
                return Ksga.EmailTemplate.Form.refreshPreview(formContext);
            }

        });

    },

    transferTexts: {
        en: {
            title: "Copy email templates between environments",
            selectFirst: "Select at least one template to export.",
            failed: "The transfer page could not be opened: {0}"
        },
        fr: {
            title: "Copier des templates e-mail entre environnements",
            selectFirst: "Sélectionnez au moins un template à exporter.",
            failed: "Impossible d'ouvrir la page de transfert : {0}"
        }
    },

    transferText: function (code, args) {

        var self = Ksga.EmailTemplate.Commands;
        var lcid = Xrm.Utility.getGlobalContext().userSettings.languageId;
        var catalog = self.transferTexts[lcid === 1036 ? "fr" : "en"];
        var text = catalog[code] || code;

        (args || []).forEach(function (value, index) {
            text = text.split("{" + index + "}").join(String(value));
        });

        return text;

    },

    transferAlert: function (code, args) {

        return Xrm.Navigation.openAlertDialog({ text: Ksga.EmailTemplate.Commands.transferText(code, args) });

    },

    selectedIds: function (selection) {

        var ids = [];

        function add(value) {
            var id = String(value || "").replace(/[{}]/g, "").toLowerCase();
            if (id !== "" && ids.indexOf(id) < 0) {
                ids.push(id);
            }
        }

        if (Array.isArray(selection)) {
            selection.forEach(function (item) {
                add(typeof item === "string" ? item : item && (item.Id || item.id));
            });
        } else if (selection && typeof selection.getGrid === "function") {
            selection.getGrid().getSelectedRows().forEach(function (row) {
                add(row.getData().getEntity().getId());
            });
        }

        return ids;

    },

    openExport: function (selection) {

        var self = Ksga.EmailTemplate.Commands;

        var ids = self.selectedIds(selection);

        if (ids.length === 0) {
            return self.transferAlert("selectFirst");
        }

        return self.navigateTransfer("export", ids);

    },

    openImport: function () {

        return Ksga.EmailTemplate.Commands.navigateTransfer("import", []);

    },

    navigateTransfer: function (tab, ids) {

        var self = Ksga.EmailTemplate.Commands;

        var pageInput = {
            pageType: "webresource",
            webresourceName: self.editorWebResource,
            data: JSON.stringify({ mode: "transfer", tab: tab, ids: ids })
        };

        var navigationOptions = {
            target: 2,
            position: 1,
            width: { value: 100, unit: "%" },
            height: { value: 100, unit: "%" },
            title: self.transferText("title")
        };

        return Xrm.Navigation.navigateTo(pageInput, navigationOptions).catch(function (error) {
            return self.transferAlert("failed", [error && error.message ? error.message : error]);
        });

    },

    navigate: function (id) {

        var pageInput = {
            pageType: "webresource",
            webresourceName: this.editorWebResource,
            data: JSON.stringify({ id: id, entity: this.entityName })
        };

        var navigationOptions = {
            target: 2,
            position: 1,
            width: { value: 100, unit: "%" },
            height: { value: 100, unit: "%" },
            title: Ksga.EmailTemplate.Messages.t("editor.title")
        };

        return Xrm.Navigation.navigateTo(pageInput, navigationOptions);

    }
};

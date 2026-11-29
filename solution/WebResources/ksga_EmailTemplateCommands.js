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

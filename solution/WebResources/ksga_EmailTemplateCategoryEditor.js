var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.CategoryEditor = {

    attribute: null,
    list: [],
    readOnly: false,

    isReady: function () {

        return document.readyState === "complete" && !!document.getElementById("categoryInput");

    },

    init: function (formContext, fieldName) {

        var self = this;
        var attribute = formContext.getAttribute(fieldName);

        if (attribute && attribute === this.attribute) {
            return;
        }

        this.attribute = attribute;
        this.readOnly = !this.canUpdate();

        this.applyTexts();
        this.bindEvents();
        this.load();

        if (this.attribute) {
            this.attribute.addOnChange(function () {
                self.load();
            });
        }

    },

    canUpdate: function () {

        try {
            return !this.attribute || this.attribute.getUserPrivilege().canUpdate !== false;
        } catch (e) {
            return true;
        }

    },

    element: function (id) {

        return document.getElementById(id);

    },

    applyTexts: function () {

        var messages = Ksga.EmailTemplate.Messages;

        this.element("categoryInput").setAttribute("placeholder", messages.t("categories.placeholder"));
        this.element("categoryInput").setAttribute("aria-label", messages.t("categories.placeholder"));
        this.element("categoryAdd").textContent = messages.t("categories.add");

        this.element("categoryInput").disabled = this.readOnly;
        this.element("categoryAdd").disabled = this.readOnly;

    },

    bindEvents: function () {

        var self = this;

        this.element("categoryAdd").onclick = function () {
            self.handleAdd();
        };

        this.element("categoryInput").onkeydown = function (event) {
            if (event.key === "Enter") {
                event.preventDefault();
                self.handleAdd();
            }
        };

    },

    load: function () {

        var text = this.attribute ? this.attribute.getValue() : "";

        this.list = Ksga.EmailTemplate.Categories.parse(text);

        this.render();

    },

    handleAdd: function () {

        var input = this.element("categoryInput");
        var result = Ksga.EmailTemplate.Categories.add(this.list, input.value);

        if (!result.ok) {
            this.showError(Ksga.EmailTemplate.Messages.t("categories.error." + result.error, result.args));
            return;
        }

        input.value = "";
        this.showError("");
        this.commit(result.list);

    },

    handleRemove: function (name) {

        this.showError("");
        this.commit(Ksga.EmailTemplate.Categories.remove(this.list, name));

    },

    commit: function (list) {

        var value = Ksga.EmailTemplate.Categories.serialize(list);

        this.list = list;

        if (this.attribute) {
            this.attribute.setValue(value === "" ? null : value);
            this.attribute.setSubmitMode("always");
        }

        this.render();

    },

    showError: function (text) {

        this.element("categoryError").textContent = text;

    },

    render: function () {

        var self = this;
        var messages = Ksga.EmailTemplate.Messages;
        var container = this.element("categoryTags");

        container.textContent = "";

        if (this.list.length === 0) {
            var empty = document.createElement("li");
            empty.className = "empty";
            empty.textContent = messages.t("categories.empty");
            container.appendChild(empty);
            return;
        }

        this.list.forEach(function (name) {

            var item = document.createElement("li");
            item.className = "tag";

            var label = document.createElement("span");
            label.textContent = name;
            item.appendChild(label);

            var remove = document.createElement("button");
            remove.type = "button";
            remove.className = "remove";
            remove.textContent = "×";
            remove.setAttribute("aria-label", messages.t("categories.remove", [name]));
            remove.disabled = self.readOnly;
            remove.onclick = function () {
                self.handleRemove(name);
            };
            item.appendChild(remove);

            container.appendChild(item);
        });

    }
};

Ksga.EmailTemplate.CategoryEditor.autoAttach = function () {

    var editor = Ksga.EmailTemplate.CategoryEditor;

    if (editor.attribute) {
        return;
    }

    try {
        Ksga.EmailTemplate.Messages.detectLanguage();
        editor.init(window.parent.Xrm.Page, "ksga_categories");
    } catch (e) {
    }

};

if (window.parent !== window) {
    window.addEventListener("load", function () {
        setTimeout(Ksga.EmailTemplate.CategoryEditor.autoAttach, 1500);
    });
}

var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.Form = {

    formContext: null,
    isCreate: false,

    fields: {
        name: "ksga_name",
        categories: "ksga_categories",
        tags: "ksga_tags",
        order: "ksga_order",
        description: "ksga_description",
        mode: "ksga_mode",
        entityName: "ksga_entityname",
        json: "ksga_jsontemplate"
    },

    controls: {
        categoriesEditor: "WebResource_Categories",
        entityPicker: "WebResource_Entity",
        preview: "WebResource_Preview"
    },

    formTypeCreate: 1,

    onLoad: function (executionContext) {

        var self = Ksga.EmailTemplate.Form;

        self.formContext = executionContext.getFormContext();
        self.isCreate = self.formContext.ui.getFormType() === self.formTypeCreate;

        Ksga.EmailTemplate.Messages.detectLanguage();
        Ksga.EmailTemplate.Form.labelTabs(self.formContext);

        self.lockControls();
        self.hideTagsField();
        self.initCategories();
        self.initEntityPicker();
        self.refreshPreview();

    },

    labelTabs: function (formContext) {

        var labels = { tab_general: "form.tab.general", tab_parameters: "form.tab.parameters" };

        Object.keys(labels).forEach(function (name) {
            var tab = formContext.ui.tabs.get(name);

            if (tab) {
                tab.setLabel(Ksga.EmailTemplate.Messages.t(labels[name]));
            }
        });

    },

    editableFields: function () {

        var editable = [this.fields.name, this.fields.categories, this.fields.tags, this.fields.order, this.fields.description, this.fields.mode];

        if (this.isCreate) {
            editable.push(this.fields.entityName);
        }

        return editable;

    },

    lockControls: function () {

        var editable = this.editableFields();

        this.formContext.ui.controls.forEach(function (control) {

            if (typeof control.getAttribute !== "function" || typeof control.setDisabled !== "function") {
                return;
            }

            var attribute = control.getAttribute();

            if (!attribute) {
                return;
            }

            control.setDisabled(editable.indexOf(attribute.getName()) < 0);
        });

    },

    hideTagsField: function () {

        var control = this.formContext.getControl(this.fields.tags);

        if (control) {
            control.setVisible(false);
        }

    },

    pollDelay: 150,

    pollAttempts: 100,

    pollTimeout: 1500,

    waitForWindow: function (formContext, controlName, isReady) {

        var self = Ksga.EmailTemplate.Form;
        var attempts = 0;

        return new Promise(function (resolve, reject) {

            function retry(error) {

                attempts++;

                if (attempts >= self.pollAttempts) {
                    reject(error || new Error("web resource not ready: " + controlName));
                    return;
                }

                setTimeout(poll, self.pollDelay);

            }

            function poll() {

                var control = formContext.getControl(controlName);

                if (!control || typeof control.getContentWindow !== "function") {
                    reject(new Error("web resource control not found: " + controlName));
                    return;
                }

                var waiting = new Promise(function (done) { setTimeout(function () { done(null); }, self.pollTimeout); });

                Promise.race([control.getContentWindow(), waiting]).then(function (win) {

                    if (!win) {
                        retry();
                        return;
                    }

                    var ready = false;

                    try {
                        ready = isReady(win);
                    } catch (e) {
                        ready = false;
                    }

                    if (ready) {
                        resolve(win);
                    } else {
                        retry();
                    }

                }, retry);

            }

            poll();

        });

    },

    categoriesReady: function (win) {

        var editor = win.Ksga.EmailTemplate.CategoryEditor;

        return !!editor && (typeof editor.isReady !== "function" || editor.isReady());

    },

    previewReady: function (win) {

        var page = win.Ksga.EmailTemplate.PreviewPage;

        return !!page && (typeof page.isReady !== "function" || page.isReady());

    },

    initCategories: function () {

        var self = this;

        return this.waitForWindow(this.formContext, this.controls.categoriesEditor, this.categoriesReady).then(function (win) {
            win.Ksga.EmailTemplate.CategoryEditor.init(self.formContext, self.fields.tags);
        }).catch(function () {
            var control = self.formContext.getControl(self.fields.tags);
            if (control) {
                control.setVisible(true);
            }
        });

    },

    entityPickerReady: function (win) {

        var picker = win.Ksga.EmailTemplate.EntityPicker;

        return !!picker && (typeof picker.isReady !== "function" || picker.isReady());

    },

    initEntityPicker: function () {

        var self = this;
        var textControl = this.formContext.getControl(this.fields.entityName);
        var pickerControl = this.formContext.getControl(this.controls.entityPicker);

        if (!pickerControl) {
            return Promise.resolve();
        }

        if (!this.isCreate) {
            pickerControl.setVisible(false);
            return Promise.resolve();
        }

        if (textControl) {
            textControl.setVisible(false);
        }

        return this.waitForWindow(this.formContext, this.controls.entityPicker, this.entityPickerReady).then(function (win) {
            return win.Ksga.EmailTemplate.EntityPicker.init(self.formContext, self.fields.entityName);
        }).catch(function () {
            pickerControl.setVisible(false);
            if (textControl) {
                textControl.setVisible(true);
            }
        });

    },

    refreshPreview: function (formContext) {

        var self = this;
        var context = formContext || this.formContext;

        if (!context) {
            return Promise.resolve();
        }

        var attribute = context.getAttribute(this.fields.json);
        var json = attribute ? attribute.getValue() : null;

        return this.waitForWindow(context, this.controls.preview, this.previewReady).then(function (win) {
            win.Ksga.EmailTemplate.PreviewPage.render(json);
        }).catch(function () {
            return self;
        });

    }
};


Ksga.EmailTemplate.ParameterForm = {

    types: { text: 543210000, email: 543210002, url: 543210003, phone: 543210004, int: 543210005, decimal: 543210006, float: 543210007, money: 543210008, date: 543210009, choice: 543210012, choices: 543210013, lookup: 543210014 },

    tab: "tab_general",

    controls: { tableText: "ksga_lookuptable", viewText: "ksga_lookupviewid", tablePicker: "WebResource_LookupEntity", viewPicker: "WebResource_LookupView" },

    slug: function (text) {

        var s = String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

        s = s.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

        if (/^[0-9]/.test(s)) {
            s = "p_" + s;
        }

        return s.substring(0, 100);

    },

    sectionsFor: function (type) {

        var t = this.types;
        var isNumber = type === t.int || type === t.decimal || type === t.float || type === t.money;

        return {
            section_text: type === t.text,
            section_number: isNumber,
            section_date: type === t.date,
            section_choices: type === t.choice || type === t.choices,
            section_lookup: type === t.lookup,
            section_value: type !== t.lookup
        };

    },

    refresh: function (formContext) {

        var P = Ksga.EmailTemplate.ParameterForm;
        var type = formContext.getAttribute("ksga_type").getValue();
        var tab = formContext.ui.tabs.get(P.tab);
        var visible = P.sectionsFor(type);

        Object.keys(visible).forEach(function (name) {
            var section = tab && tab.sections.get(name);
            if (section) {
                section.setVisible(visible[name]);
            }
        });

        [["ksga_choices", visible.section_choices], [P.controls.tableText, visible.section_lookup]].forEach(function (item) {
            var attribute = formContext.getAttribute(item[0]);
            if (attribute) {
                attribute.setRequiredLevel(item[1] ? "required" : "none");
            }
        });

    },

    initPicker: function (formContext, controlName, pageObject, init, onFail) {

        var attempts = 0;
        var maxAttempts = 40;

        function pause(ms) {
            return new Promise(function (resolve) { setTimeout(resolve, ms); });
        }

        function attempt() {

            attempts++;

            var control = formContext.getControl(controlName);

            if (!control || typeof control.getContentWindow !== "function") {
                return Promise.reject(new Error("control not found: " + controlName));
            }

            return Promise.race([control.getContentWindow(), pause(1500).then(function () { return null; })]).then(function (win) {

                var page = null;

                try {
                    page = win && win.Ksga.EmailTemplate[pageObject];
                } catch (e) {
                    page = null;
                }

                if (page && (typeof page.isReady !== "function" || page.isReady())) {
                    return init(win);
                }

                if (attempts >= maxAttempts) {
                    throw new Error("web resource not ready: " + controlName);
                }

                return pause(500).then(attempt);
            });
        }

        return attempt().catch(onFail);

    },

    pickersStarted: false,

    initLookupPickers: function (formContext) {

        var P = Ksga.EmailTemplate.ParameterForm;
        var M = Ksga.EmailTemplate.Messages;

        if (P.pickersStarted || formContext.getAttribute("ksga_type").getValue() !== P.types.lookup) {
            return;
        }

        P.pickersStarted = true;

        [P.controls.tableText, P.controls.viewText].forEach(function (name) {
            var c = formContext.getControl(name);
            if (c) { c.setVisible(false); }
        });

        function fallback(picker, text) {
            return function () {
                var pc = formContext.getControl(picker);
                var tc = formContext.getControl(text);
                if (pc) { pc.setVisible(false); }
                if (tc) { tc.setVisible(true); }
            };
        }

        P.initPicker(formContext, P.controls.tablePicker, "EntityPicker", function (win) {
            return win.Ksga.EmailTemplate.EntityPicker.init(formContext, P.controls.tableText, { hint: M.t("lookup.entityHint") });
        }, fallback(P.controls.tablePicker, P.controls.tableText));

        P.initPicker(formContext, P.controls.viewPicker, "ViewPicker", function (win) {
            return win.Ksga.EmailTemplate.ViewPicker.init(formContext, P.controls.viewText, P.controls.tableText);
        }, fallback(P.controls.viewPicker, P.controls.viewText));

    },

    initChoices: function (formContext) {

        var P = Ksga.EmailTemplate.ParameterForm;
        var memo = formContext.getControl("ksga_choices");

        if (!formContext.getControl("WebResource_Choices")) {
            return;
        }

        if (memo) {
            memo.setVisible(false);
        }

        P.initPicker(formContext, "WebResource_Choices", "ChoicesEditor", function (win) {
            return win.Ksga.EmailTemplate.ChoicesEditor.init(formContext, "ksga_choices");
        }, function () {
            var page = formContext.getControl("WebResource_Choices");
            if (page) { page.setVisible(false); }
            if (memo) { memo.setVisible(true); }
        });

    },

    onLoad: function (executionContext) {

        var P = Ksga.EmailTemplate.ParameterForm;
        var formContext = executionContext.getFormContext();

        Ksga.EmailTemplate.Messages.detectLanguage();
        Ksga.EmailTemplate.Form.labelTabs(formContext);
        P.refresh(formContext);
        P.initChoices(formContext);
        P.initLookupPickers(formContext);

    },

    onTypeChange: function (executionContext) {
        var formContext = executionContext.getFormContext();
        Ksga.EmailTemplate.ParameterForm.refresh(formContext);
        Ksga.EmailTemplate.ParameterForm.initLookupPickers(formContext);
    },

    onTableChange: function (executionContext) {

        var P = Ksga.EmailTemplate.ParameterForm;
        var formContext = executionContext.getFormContext();
        var control = formContext.getControl(P.controls.viewPicker);

        if (!control || typeof control.getContentWindow !== "function") {
            return;
        }

        control.getContentWindow().then(function (win) {
            if (win.Ksga && win.Ksga.EmailTemplate && win.Ksga.EmailTemplate.ViewPicker) {
                win.Ksga.EmailTemplate.ViewPicker.reload();
            }
        });

    },

    onRangeChange: function (executionContext) {

        var formContext = executionContext.getFormContext();
        var min = formContext.getAttribute("ksga_min").getValue();
        var max = formContext.getAttribute("ksga_max").getValue();
        var control = formContext.getControl("ksga_max");
        var bad = min !== null && max !== null && max < min;

        if (bad) {
            control.setNotification(Ksga.EmailTemplate.Messages.t("param.rangeError"), "ksga_range");
        } else {
            control.clearNotification("ksga_range");
        }

    },

    onKeyChange: function (executionContext) {

        var attribute = executionContext.getFormContext().getAttribute("ksga_key");
        var value = attribute.getValue();
        var clean = Ksga.EmailTemplate.ParameterForm.slug(value);

        if (value && value !== clean) {
            attribute.setValue(clean);
        }

    },

    onNameChange: function (executionContext) {

        var formContext = executionContext.getFormContext();
        var key = formContext.getAttribute("ksga_key");

        if (key && !key.getValue()) {
            key.setValue(Ksga.EmailTemplate.ParameterForm.slug(formContext.getAttribute("ksga_name").getValue()) || null);
        }

    }
};

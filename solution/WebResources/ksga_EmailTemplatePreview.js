var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.Preview = {

    allowedTags: {
        p: 1, br: 1, div: 1, span: 1, strong: 1, b: 1, em: 1, i: 1, u: 1, s: 1, sub: 1, sup: 1,
        ul: 1, ol: 1, li: 1, h1: 1, h2: 1, h3: 1, h4: 1, blockquote: 1, hr: 1,
        table: 1, thead: 1, tbody: 1, tr: 1, th: 1, td: 1
    },

    droppedTags: {
        script: 1, style: 1, iframe: 1, object: 1, embed: 1, link: 1, meta: 1, template: 1, noscript: 1,
        svg: 1, math: 1, form: 1, input: 1, button: 1, textarea: 1, select: 1, base: 1, frame: 1, frameset: 1
    },

    allowedStyleProperties: {
        "color": 1, "background-color": 1, "font-family": 1, "font-size": 1, "font-weight": 1,
        "font-style": 1, "text-decoration": 1, "text-align": 1
    },

    safeStyleValue: /^[#A-Za-z0-9 ,.%'"()-]+$/,


    parseDefinition: function (text) {

        if (text === null || text === undefined || String(text).trim() === "") {
            return { empty: true };
        }

        try {
            var definition = JSON.parse(text);

            if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
                throw new Error("object expected");
            }

            return { definition: definition };
        } catch (e) {
            return { error: e.message };
        }

    },


    label: function (ref, definition) {

        var labels = (definition && definition.labels) || {};

        if (Object.prototype.hasOwnProperty.call(labels, ref)) {
            return labels[ref];
        }

        return String(ref).split(".").join(" › ");

    },

    tableLabel: function (id, definition) {

        var tables = (definition && definition.model && definition.model.tables) || [];

        for (var i = 0; i < tables.length; i++) {
            if (String(tables[i].id).toLowerCase() === String(id).toLowerCase()) {
                return tables[i].label || tables[i].id;
            }
        }

        return null;

    },

    formatValue: function (value, names) {

        var self = this;

        if (Array.isArray(value)) {
            return value.map(function (item) {
                return self.formatValue(item, names);
            }).join(", ");
        }

        if (value === null || value === undefined) {
            return "";
        }

        if (names && Object.prototype.hasOwnProperty.call(names, String(value))) {
            return String(names[String(value)]);
        }

        return String(value);

    },

    describeRule: function (rule, definition) {

        var messages = Ksga.EmailTemplate.Messages;
        var op = messages.t("op." + rule.op);

        if (rule.table) {
            return (this.tableLabel(rule.table, definition) || rule.table) + " " + op;
        }

        var text = this.label(rule.ref, definition) + " " + op;

        if (rule.op === "null" || rule.op === "notNull") {
            return text;
        }

        if (rule.valueRef) {
            return text + " " + this.label(rule.valueRef, definition);
        }

        return text + " " + this.formatValue(rule.value, (definition.valueLabels || {})[rule.ref]);

    },


    element: function (doc, tag, className, text) {

        var node = doc.createElement(tag);

        if (className) {
            node.className = className;
        }

        if (text !== undefined) {
            node.textContent = text;
        }

        return node;

    },

    chip: function (doc, text, kind) {

        return this.element(doc, "span", "chip" + (kind ? " " + kind : ""), text);

    },

    segmentNodes: function (doc, segments, definition) {

        var self = this;

        return (segments || []).map(function (segment) {

            if (segment.kind === "tag") {
                return self.chip(doc, self.label(segment.ref, definition));
            }

            return doc.createTextNode(segment.value);
        });

    },

    ruleNodes: function (doc, group, definition, nodes) {

        var self = this;
        var messages = Ksga.EmailTemplate.Messages;
        var logic = messages.t(group.logic === "or" ? "logic.or" : "logic.and");

        (group.rules || []).forEach(function (rule, index) {

            if (index > 0) {
                nodes.push(self.element(doc, "span", "logic", logic));
            }

            if (rule.rules) {
                nodes.push(doc.createTextNode("("));
                self.ruleNodes(doc, rule, definition, nodes);
                nodes.push(doc.createTextNode(")"));
            } else {
                nodes.push(self.chip(doc, self.describeRule(rule, definition), "cond"));
            }
        });

        return nodes;

    },

    safeStyle: function (value) {

        var kept = [];

        String(value || "").split(";").forEach(function (declaration) {

            var colon = declaration.indexOf(":");

            if (colon < 0) {
                return;
            }

            var property = declaration.slice(0, colon).trim().toLowerCase();
            var content = declaration.slice(colon + 1).trim();

            if (this.allowedStyleProperties[property] && this.safeStyleValue.test(content) && !/url|expression|javascript/i.test(content)) {
                kept.push(property + ":" + content);
            }
        }, this);

        return kept.join(";");

    },

    copyChildren: function (doc, source, target, definition) {

        var self = this;

        Array.prototype.forEach.call(source.childNodes, function (child) {

            if (child.nodeType === 3) {
                target.appendChild(doc.createTextNode(child.nodeValue));
            } else if (child.nodeType === 1) {
                self.convertElement(doc, child, target, definition);
            }
        });

    },

    convertElement: function (doc, el, target, definition) {

        var tag = el.tagName.toLowerCase();
        var kind = el.getAttribute("data-ksga");

        if (kind === "tag") {
            var ref = el.getAttribute("data-ref") || "";
            var text = ref ? this.label(ref, definition) : el.textContent;
            target.appendChild(this.chip(doc, text || el.textContent));
            return;
        }

        if (kind === "link") {
            this.appendLink(doc, el, target, definition);
            return;
        }

        if (kind === "if") {
            this.appendCondition(doc, el, target, definition);
            return;
        }

        if (kind === "table") {
            this.appendTable(doc, el, target, definition);
            return;
        }

        if (this.droppedTags[tag]) {
            return;
        }

        if (tag === "img") {
            target.appendChild(this.element(doc, "span", "image", Ksga.EmailTemplate.Messages.t("preview.image")));
            return;
        }

        if (tag === "a") {
            var link = this.element(doc, "span", "plainlink");
            this.copyChildren(doc, el, link, definition);
            target.appendChild(link);
            return;
        }

        if (!this.allowedTags[tag]) {
            this.copyChildren(doc, el, target, definition);
            return;
        }

        var copy = doc.createElement(tag);
        var style = this.safeStyle(el.getAttribute("style"));

        if (style !== "") {
            copy.setAttribute("style", style);
        }

        if (tag === "td" || tag === "th") {
            ["colspan", "rowspan"].forEach(function (name) {
                var value = el.getAttribute(name);
                if (value && /^\d{1,2}$/.test(value)) {
                    copy.setAttribute(name, value);
                }
            });
        }

        this.copyChildren(doc, el, copy, definition);
        target.appendChild(copy);

    },

    appendLink: function (doc, el, target, definition) {

        var options = (definition.linkOptions || {})[el.getAttribute("data-id")];
        var chip = this.chip(doc, "", "link");

        if (!options) {
            chip.textContent = el.textContent;
            target.appendChild(chip);
            return;
        }

        this.segmentNodes(doc, options.text, definition).forEach(function (node) {
            chip.appendChild(node);
        });

        chip.appendChild(this.element(doc, "span", "arrow", " → "));

        this.segmentNodes(doc, options.href, definition).forEach(function (node) {
            chip.appendChild(node);
        });

        target.appendChild(chip);

    },

    appendCondition: function (doc, el, target, definition) {

        var messages = Ksga.EmailTemplate.Messages;
        var condition = (definition.conditions || {})[el.getAttribute("data-cond")];
        var block = this.element(doc, "div", "blk c");
        var head = this.element(doc, "div", "bh");

        head.appendChild(this.element(doc, "strong", "", messages.t("preview.if")));

        if (condition) {
            this.ruleNodes(doc, condition, definition, []).forEach(function (node) {
                head.appendChild(node);
            });
        } else {
            head.appendChild(this.chip(doc, messages.t("preview.unknown"), "err"));
        }

        block.appendChild(head);

        var self = this;

        Array.prototype.forEach.call(el.children, function (part) {

            var which = part.getAttribute("data-ksga-part");

            if (which !== "then" && which !== "elseif" && which !== "else") {
                return;
            }

            var content = self.element(doc, "div", "content");
            self.copyChildren(doc, part, content, definition);

            if (which === "elseif") {

                var branch = self.element(doc, "div", "bb elseif");
                var branchHead = self.element(doc, "div", "eh");
                var branchCondition = (definition.conditions || {})[part.getAttribute("data-cond")];

                branchHead.appendChild(self.element(doc, "span", "kw", messages.t("preview.elseif")));

                if (branchCondition) {
                    self.ruleNodes(doc, branchCondition, definition, []).forEach(function (node) {
                        branchHead.appendChild(node);
                    });
                } else {
                    branchHead.appendChild(self.chip(doc, messages.t("preview.unknown"), "err"));
                }

                branch.appendChild(branchHead);
                branch.appendChild(content);
                block.appendChild(branch);

                return;
            }

            var section = self.element(doc, "div", "bb" + (which === "else" ? " else" : ""));
            section.appendChild(self.element(doc, "span", "kw", messages.t(which === "then" ? "preview.then" : "preview.else")));
            section.appendChild(content);

            block.appendChild(section);
        });

        target.appendChild(block);

    },

    appendTable: function (doc, el, target, definition) {

        var messages = Ksga.EmailTemplate.Messages;
        var id = el.getAttribute("data-table");
        var tables = (definition.model && definition.model.tables) || [];
        var table = null;

        tables.forEach(function (candidate) {
            if (String(candidate.id).toLowerCase() === String(id).toLowerCase()) {
                table = candidate;
            }
        });

        var block = this.element(doc, "div", "blk t");
        var head = this.element(doc, "div", "bh");

        head.appendChild(this.element(doc, "strong", "", messages.t("preview.table")));
        head.appendChild(this.element(doc, "span", "", messages.t("preview.tableRowPer", [table ? (table.label || table.id) : id])));

        if (!table) {
            head.appendChild(this.chip(doc, messages.t("preview.unknown"), "err"));
            block.appendChild(head);
            target.appendChild(block);
            return;
        }

        block.appendChild(head);

        var grid = doc.createElement("table");
        var headerRow = doc.createElement("tr");
        var dataRow = doc.createElement("tr");

        var self = this;

        (table.columns || []).forEach(function (column) {

            var th = self.element(doc, "th", column.align === "right" ? "r" : "", column.header);
            headerRow.appendChild(th);

            var td = self.element(doc, "td", column.align === "right" ? "r" : "");
            var known = Object.prototype.hasOwnProperty.call(definition.labels || {}, column.ref);
            td.appendChild(self.chip(doc, known ? self.label(column.ref, definition) : column.header, "grn"));
            dataRow.appendChild(td);
        });

        grid.appendChild(headerRow);
        grid.appendChild(dataRow);

        var body = this.element(doc, "div", "bb");
        body.appendChild(grid);
        block.appendChild(body);

        target.appendChild(block);

    },

    renderBody: function (doc, html, definition) {

        var parser = new doc.defaultView.DOMParser();
        var parsed = parser.parseFromString("<body>" + String(html || "") + "</body>", "text/html");
        var fragment = doc.createDocumentFragment();

        this.copyChildren(doc, parsed.body, fragment, definition);

        return fragment;

    },

    recipientRow: function (doc, labelCode, items, definition) {

        var self = this;
        var row = this.element(doc, "div", "hrow");

        row.appendChild(this.element(doc, "span", "k", Ksga.EmailTemplate.Messages.t(labelCode)));

        (items || []).forEach(function (item) {
            row.appendChild(self.chip(doc, item.kind === "tag" ? self.label(item.ref, definition) : item.value));
        });

        return row;

    },

    render: function (doc, root, jsonText) {

        var messages = Ksga.EmailTemplate.Messages;
        var parsed = this.parseDefinition(jsonText);

        root.textContent = "";

        if (parsed.empty) {
            root.appendChild(this.element(doc, "p", "message", messages.t("preview.empty")));
            return "empty";
        }

        if (parsed.error) {
            root.appendChild(this.element(doc, "p", "message error", messages.t("preview.invalid", [parsed.error])));
            return "invalid";
        }

        var definition = parsed.definition;
        var recipients = definition.recipients || {};
        var header = this.element(doc, "div", "hdr");

        header.appendChild(this.recipientRow(doc, "preview.to", recipients.to, definition));
        header.appendChild(this.recipientRow(doc, "preview.cc", recipients.cc, definition));

        if ((recipients.bcc || []).length > 0) {
            header.appendChild(this.recipientRow(doc, "preview.bcc", recipients.bcc, definition));
        }

        var subject = this.element(doc, "div", "hrow");
        subject.appendChild(this.element(doc, "span", "k", messages.t("preview.subject")));

        this.segmentNodes(doc, definition.subject, definition).forEach(function (node) {
            subject.appendChild(node);
        });

        header.appendChild(subject);
        root.appendChild(header);

        var paper = this.element(doc, "div", "paper");
        paper.appendChild(this.renderBody(doc, definition.body, definition));
        root.appendChild(paper);

        return "ok";

    }
};

Ksga.EmailTemplate.PreviewPage = {

    rendered: false,

    isReady: function () {

        return document.readyState === "complete" && !!document.getElementById("preview");

    },

    render: function (jsonText) {

        var state = Ksga.EmailTemplate.Preview.render(document, document.getElementById("preview"), jsonText);

        this.rendered = true;

        return state;

    },

    autoAttach: function () {

        var page = Ksga.EmailTemplate.PreviewPage;

        if (page.rendered) {
            return;
        }

        try {
            Ksga.EmailTemplate.Messages.detectLanguage();

            var attribute = window.parent.Xrm.Page.getAttribute("ksga_jsontemplate");

            page.render(attribute ? attribute.getValue() : null);
        } catch (e) {
        }

    }
};

if (window.parent !== window) {
    window.addEventListener("load", function () {
        setTimeout(Ksga.EmailTemplate.PreviewPage.autoAttach, 1500);
    });
}

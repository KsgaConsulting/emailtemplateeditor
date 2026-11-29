var Ksga = Ksga || {};
Ksga.EmailTemplate = Ksga.EmailTemplate || {};

Ksga.EmailTemplate.Categories = {

    separator: "|",

    maxLength: 1000,

    parse: function (text) {

        var result = [];
        var seen = {};

        String(text || "").split(this.separator).forEach(function (part) {

            var name = part.trim();
            var key = name.toLowerCase();

            if (name !== "" && !seen[key]) {
                seen[key] = true;
                result.push(name);
            }
        });

        return result;

    },

    serialize: function (list) {

        return (list || []).join(this.separator);

    },

    add: function (list, input) {

        var name = String(input || "").trim();
        var current = list || [];

        if (name === "") {
            return { ok: false, error: "empty", args: [] };
        }

        if (name.indexOf(this.separator) >= 0) {
            return { ok: false, error: "separator", args: [] };
        }

        var key = name.toLowerCase();

        for (var i = 0; i < current.length; i++) {
            if (current[i].toLowerCase() === key) {
                return { ok: false, error: "duplicate", args: [current[i]] };
            }
        }

        var next = current.concat([name]);

        if (this.serialize(next).length > this.maxLength) {
            return { ok: false, error: "tooLong", args: [this.maxLength] };
        }

        return { ok: true, list: next };

    },

    remove: function (list, name) {

        var key = String(name || "").toLowerCase();

        return (list || []).filter(function (item) {
            return item.toLowerCase() !== key;
        });

    }
};

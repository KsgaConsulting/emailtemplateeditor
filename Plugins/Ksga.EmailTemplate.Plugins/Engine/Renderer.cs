using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using HtmlAgilityPack;

namespace Ksga.EmailTemplate.Engine
{
    public static class Renderer
    {
        private sealed class RecordScope : IScope
        {
            private readonly Func<string, Cell> get;
            private readonly RenderData data;

            public RecordScope(Func<string, Cell> get, RenderData data) { this.get = get; this.data = data; }

            public Cell Get(string reference) => get(reference);

            public int Rows(string table)
            {
                List<Row> rows;
                return data.Tables.TryGetValue(table.ToLowerInvariant(), out rows) ? rows.Count : 0;
            }

            public bool Skip(string reference) => data.Missing.Contains(reference.ToLowerInvariant());
        }

        private static string LabelOf(Dictionary<string, object> def, string reference)
        {
            var labels = Json.Obj(Json.Get(def, "labels"));
            if (labels != null && labels.ContainsKey(reference) && Json.Truthy(labels[reference])) return Json.Str(labels[reference]);
            return reference.StartsWith("record.", StringComparison.Ordinal) ? reference.Substring(7) : reference;
        }

        public static Rendered Render(Dictionary<string, object> def, RenderData data)
        {
            var fmt = Fmt.From(def);
            var notes = new List<string>(data.Warnings);
            var apis = new HashSet<string>(Json.Objs(Json.Path(def, "model", "apis")).Select(a => Json.S(a, "alias").ToLowerInvariant()));
            var apiRefs = new HashSet<string>();
            var emptyRefs = new HashSet<string>();

            Func<string, Cell> cellOf = reference =>
            {
                var key = reference.ToLowerInvariant();
                if (apis.Contains(key.Split('.')[0])) { apiRefs.Add(reference); return null; }
                Cell c;
                if (data.Cells.TryGetValue(key, out c)) return c;
                if (key == "ctx.today" || key == "ctx.now")
                {
                    var iso = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", CultureInfo.InvariantCulture);
                    return new Cell(iso, Values.FormatDate(iso, key == "ctx.today" ? fmt.DatePattern : fmt.DateTimePattern, fmt.TimeZone));
                }
                return null;
            };
            var record = new RecordScope(cellOf, data);

            Func<string, Dictionary<string, object>, string> tagText = (reference, opts) =>
            {
                var text = Values.FormatCell(cellOf(reference), opts, fmt, LabelOf(def, reference));
                if (text.Length == 0) emptyRefs.Add(reference);
                return Values.WithEmpty(text, opts, fmt);
            };
            Func<object, string> segText = segs => string.Concat(Json.Objs(segs).Select(s =>
                Json.S(s, "kind") == "text" ? Json.S(s, "value") : Json.Truthy(Json.Get(s, "ref")) ? tagText(Json.S(s, "ref"), Json.Obj(Json.Get(s, "options"))) : string.Empty));

            var subject = segText(Json.Get(def, "subject"));
            Func<string, List<string>> recipients = key => Json.Objs(Json.Path(def, "recipients", key))
                .Select(r => Json.S(r, "kind") == "address" ? Json.S(r, "value") : Json.S(r, "kind") == "tag" ? Values.FormatCell(cellOf(Json.S(r, "ref")), null, fmt).Trim() : string.Empty)
                .Where(a => a.Length > 0).ToList();
            var to = recipients("to");
            if (to.Count == 0) notes.Add("No 'To' recipient for this record (setting: " + (Json.Truthy(Json.Path(def, "settings", "onNoRecipient")) ? Json.S(Json.Obj(Json.Get(def, "settings")), "onNoRecipient") : "not set") + ").");

            var doc = Html.Parse(Json.S(def, "body"));
            var root = doc.DocumentNode;

            while (true)
            {
                var el = root.Descendants().FirstOrDefault(n => n.NodeType == HtmlNodeType.Element && Html.AttrValue(n, "data-ksga") == "if");
                if (el == null) break;
                var id = Html.AttrValue(el, "data-cond") ?? string.Empty;
                var conditions = Json.Obj(Json.Get(def, "conditions"));
                var cond = Json.Get(conditions, id);
                if (cond == null) notes.Add("Condition not found: " + id);
                Func<string, HtmlNode> part = name => el.ChildNodes.FirstOrDefault(n => n.NodeType == HtmlNodeType.Element && Html.AttrValue(n, "data-ksga-part") == name);
                HtmlNode chosen = null;
                if (cond != null && Conditions.Eval(cond, record)) chosen = part("then");
                else
                {
                    foreach (var branch in el.ChildNodes.Where(n => n.NodeType == HtmlNodeType.Element && Html.AttrValue(n, "data-ksga-part") == "elseif").ToList())
                    {
                        var bid = Html.AttrValue(branch, "data-cond") ?? string.Empty;
                        var bc = Json.Get(conditions, bid);
                        if (bc == null) notes.Add("'Else if' condition not found: " + bid);
                        else if (Conditions.Eval(bc, record)) { chosen = branch; break; }
                    }
                    chosen = chosen ?? part("else");
                }
                Html.ReplaceWith(el, chosen == null ? Enumerable.Empty<HtmlNode>() : chosen.ChildNodes);
            }

            foreach (var el in Html.Descendants(root, n => Html.AttrValue(n, "data-ksga") == "table"))
            {
                var tid = Html.AttrValue(el, "data-table") ?? string.Empty;
                var t = Json.Objs(Json.Path(def, "model", "tables")).FirstOrDefault(x => Json.S(x, "id") == tid);
                if (t == null) { notes.Add("Table not found: " + tid); el.Remove(); continue; }
                List<Row> rows;
                data.Tables.TryGetValue(Json.S(t, "id").ToLowerInvariant(), out rows);
                var built = TableBuilder.Build(doc, t, rows ?? new List<Row>(), fmt, notes, data);
                Html.ReplaceWith(el, built == null ? Enumerable.Empty<HtmlNode>() : new[] { built });
            }

            foreach (var el in Html.Descendants(root, n => n.Name == "a" && Html.AttrValue(n, "data-ksga") == "link"))
            {
                var o = Json.Obj(Json.Get(Json.Get(def, "linkOptions"), Html.AttrValue(el, "data-id") ?? string.Empty)) ?? new Dictionary<string, object>();
                var a = doc.CreateElement("a");
                var text = segText(Json.Get(o, "text"));
                a.AppendChild(Html.Text(doc, text.Length > 0 ? text : Html.TextContent(el)));
                var hrefParts = Json.Objs(Json.Get(o, "href")).ToList();
                var href = string.Concat(hrefParts.Select((s, i) =>
                    Json.S(s, "kind") == "text" ? Json.S(s, "value")
                    : Json.Truthy(Json.Get(s, "ref")) ? (i == 0 ? tagText(Json.S(s, "ref"), Json.Obj(Json.Get(s, "options"))) : Uri.EscapeDataString(tagText(Json.S(s, "ref"), Json.Obj(Json.Get(s, "options")))))
                    : string.Empty)).Trim();
                if (Html.SchemeAllowed(href)) Html.SetAttr(a, "href", href);
                else if (href.Length > 0) notes.Add("Link address refused (only https, http, mailto and tel are accepted): " + href);
                if (Json.Truthy(Json.Get(o, "newTab"))) { Html.SetAttr(a, "target", "_blank"); Html.SetAttr(a, "rel", "noopener"); }
                if (Json.Truthy(Json.Get(o, "asButton")))
                {
                    var style = ButtonStyle.Of(o);
                    Html.SetAttr(a, "style", Html.Closest(el, "table", "data-btn") != null ? style.LinkCss() : style.Css());
                }
                Html.ReplaceWith(el, new[] { a });
            }

            var tagOptions = Json.Obj(Json.Get(def, "tagOptions"));
            foreach (var el in Html.Descendants(root, n => Html.AttrValue(n, "data-ksga") == "tag"))
            {
                var text = tagText(Html.AttrValue(el, "data-ref") ?? string.Empty, Json.Obj(Json.Get(tagOptions, Html.AttrValue(el, "data-id") ?? string.Empty)));
                Html.ReplaceWith(el, new[] { Html.Text(doc, text) });
            }
            Html.Clean(root);

            if (apiRefs.Count > 0) notes.Add(apiRefs.Count + " API value(s) not computed (API calls are not executed): " + string.Join(", ", apiRefs) + ".");
            var realEmpty = emptyRefs.Where(r => !apiRefs.Contains(r)).ToList();
            if (realEmpty.Count > 0) notes.Add("Empty value for this record, fallback text used: " + string.Join(", ", realEmpty) + ".");

            return new Rendered
            {
                From = data.Sender,
                To = to,
                Cc = recipients("cc"),
                Bcc = recipients("bcc"),
                Subject = subject,
                Html = Html.InnerHtml(root),
                Notes = notes,
            };
        }
    }
}

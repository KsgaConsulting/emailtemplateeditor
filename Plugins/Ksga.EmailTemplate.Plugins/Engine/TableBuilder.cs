using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using HtmlAgilityPack;

namespace Ksga.EmailTemplate.Engine
{
    public static class TableBuilder
    {
        private static readonly Regex Hex = new Regex("^#[0-9a-fA-F]{6}\\z", RegexOptions.CultureInvariant);

        private sealed class RowScope : IScope
        {
            private readonly Row row;
            private readonly RenderData data;

            public RowScope(Row row, RenderData data) { this.row = row; this.data = data; }

            public Cell Get(string reference)
            {
                Cell c;
                return row.TryGetValue(reference.ToLowerInvariant(), out c) ? c : null;
            }

            public int Rows(string table) => 0;

            public bool Skip(string reference) => data.Missing.Contains(reference.ToLowerInvariant());
        }

        private sealed class ByColumn : IComparer<Row>
        {
            private readonly string key;
            private readonly int dir;

            public ByColumn(string key, int dir) { this.key = key; this.dir = dir; }

            public int Compare(Row a, Row b)
            {
                Cell ca, cb;
                a.TryGetValue(key, out ca);
                b.TryGetValue(key, out cb);
                var x = ca?.Raw;
                var y = cb?.Raw;
                var ex = Values.IsEmpty(x);
                var ey = Values.IsEmpty(y);
                if (ex || ey) return ex == ey ? 0 : ex ? 1 : -1;
                return dir * Values.Order(x, y);
            }
        }

        private static string StyleAlign(Dictionary<string, object> c) => Json.Get(c, "align") == null ? "left" : Json.S(c, "align");

        public static HtmlNode Build(HtmlDocument doc, Dictionary<string, object> t, List<Row> rows, Fmt fmt, List<string> notes, RenderData data)
        {
            IEnumerable<Row> list = rows;
            var filter = Json.Obj(Json.Get(t, "filter"));
            if (filter != null && Json.Arr(Json.Get(filter, "rules")).Count > 0) list = list.Where(r => Conditions.Eval(filter, new RowScope(r, data)));
            var sorts = Json.Objs(Json.Get(t, "sort")).ToList();
            sorts.Reverse();
            var ordered = list.ToList();
            foreach (var s in sorts)
            {
                var key = Json.S(s, "ref").ToLowerInvariant();
                ordered = ordered.OrderBy(r => r, new ByColumn(key, Json.S(s, "dir") == "desc" ? -1 : 1)).ToList();
            }
            var limit = Json.Get(t, "limit") as double?;
            if (limit.HasValue) ordered = ordered.Take((int)Math.Max(0, limit.Value)).ToList();
            if (Json.Arr(Json.Get(t, "rowRules")).Count > 0) notes.Add("Table '" + (Json.Truthy(Json.Get(t, "label")) ? Json.S(t, "label") : Json.S(t, "id")) + "': row color rules (rowRules) are not applied.");

            if (ordered.Count == 0)
            {
                var eb = Json.Obj(Json.Get(t, "emptyBehavior"));
                if (Json.S(eb, "mode") == "text")
                {
                    var p = doc.CreateElement("p");
                    p.AppendChild(Html.Text(doc, Json.S(eb, "text")));
                    return p;
                }
                return null;
            }

            var st = Json.Obj(Json.Get(t, "style")) ?? new Dictionary<string, object>();
            var accentValue = Json.S(st, "accent");
            var accent = Hex.IsMatch(accentValue) ? accentValue : "#2748C9";
            var border = Json.Get(st, "borders") is bool && !(bool)Json.Get(st, "borders") ? "border:0" : "border:1px solid #cfd5e3";
            var table = doc.CreateElement("table");
            Html.SetAttr(table, "style", "border-collapse:collapse;width:100%");
            var cols = Json.Objs(Json.Get(t, "columns")).ToList();
            var head = doc.CreateElement("tr");
            foreach (var c in cols)
            {
                var th = doc.CreateElement("th");
                th.AppendChild(Html.Text(doc, Json.Get(c, "header") != null ? Json.S(c, "header") : Json.S(c, "ref")));
                Html.SetAttr(th, "style", border + ";padding:6px 10px;text-align:" + StyleAlign(c) + ";" + (Json.Truthy(Json.Get(st, "coloredHeader")) ? "background-color:" + accent + ";color:#ffffff" : "background-color:#f6f7fa"));
                head.AppendChild(th);
            }
            table.AppendChild(head);
            var colors = Json.Arr(Json.Get(st, "rowColors")).OfType<string>().Where(c => Hex.IsMatch(c)).ToList();
            var banded = colors.Count == 2;
            var boldFirst = Json.Truthy(Json.Get(st, "boldFirstColumn"));

            Func<IEnumerable<Row>, string, double> sum = (rowsToSum, reference) => rowsToSum.Sum(r =>
            {
                Cell c;
                return r.TryGetValue(reference.ToLowerInvariant(), out c) ? Values.ToNumber(c.Raw) ?? 0 : 0;
            });

            Func<string, List<string>, List<Row>, string, HtmlNode> totalRow = (label, refs, subset, bg) =>
            {
                var tr = doc.CreateElement("tr");
                for (var ci = 0; ci < cols.Count; ci++)
                {
                    var c = cols[ci];
                    var td = doc.CreateElement("td");
                    var reference = Json.S(c, "ref").ToLowerInvariant();
                    if (refs.Any(x => x.ToLowerInvariant() == reference))
                    {
                        var f = Json.Obj(Json.Get(c, "format")) ?? new Dictionary<string, object>();
                        td.AppendChild(Html.Text(doc, Values.FormatNumber(sum(subset, reference), f, fmt, Json.S(f, "kind") == "money")));
                    }
                    else if (ci == 0) td.AppendChild(Html.Text(doc, label));
                    Html.SetAttr(td, "style", border + ";padding:6px 10px;font-weight:700;text-align:" + StyleAlign(c) + ";" + bg);
                    tr.AppendChild(td);
                }
                return tr;
            };

            Func<Row, string, HtmlNode> dataRow = (r, bg) =>
            {
                var tr = doc.CreateElement("tr");
                for (var ci = 0; ci < cols.Count; ci++)
                {
                    var c = cols[ci];
                    var td = doc.CreateElement("td");
                    Cell cell;
                    r.TryGetValue(Json.S(c, "ref").ToLowerInvariant(), out cell);
                    td.AppendChild(Html.Text(doc, Values.WithEmpty(Values.FormatCell(cell, FormatOptions(c), fmt), c, fmt)));
                    Html.SetAttr(td, "style", border + ";padding:6px 10px;text-align:" + StyleAlign(c) + ";" + bg + (boldFirst && ci == 0 ? "font-weight:700" : string.Empty));
                    tr.AppendChild(td);
                }
                return tr;
            };

            var alternate = Json.S(st, "rows") == "alternate" && banded;
            var byGroup = Json.S(st, "rows") == "byGroup" && banded;
            var groupBy = Json.Obj(Json.Get(t, "groupBy"));
            var groupRef = groupBy != null && Json.Truthy(Json.Get(groupBy, "ref")) ? Json.S(groupBy, "ref").ToLowerInvariant() : string.Empty;
            if (groupRef.Length > 0)
            {
                var order = new List<string>();
                var groups = new Dictionary<string, List<Row>>();
                foreach (var r in ordered)
                {
                    Cell gc;
                    r.TryGetValue(groupRef, out gc);
                    var key = gc == null ? string.Empty : gc.Text ?? Json.Str(gc.Raw);
                    if (!groups.ContainsKey(key)) { groups[key] = new List<Row>(); order.Add(key); }
                    groups[key].Add(r);
                }
                var gi = 0;
                var rowIndex = 0;
                var subtotal = Json.Arr(Json.Get(groupBy, "subtotal")).Select(Json.Str).ToList();
                foreach (var key in order)
                {
                    var band = byGroup ? "background-color:" + colors[gi % 2] + ";" : string.Empty;
                    var headRow = doc.CreateElement("tr");
                    var td = doc.CreateElement("td");
                    Html.SetAttr(td, "colspan", Math.Max(cols.Count, 1).ToString());
                    td.AppendChild(Html.Text(doc, key.Length > 0 ? key : "—"));
                    Html.SetAttr(td, "style", border + ";padding:6px 10px;font-weight:700;background-color:#f6f7fa");
                    headRow.AppendChild(td);
                    table.AppendChild(headRow);
                    foreach (var r in groups[key])
                    {
                        table.AppendChild(dataRow(r, alternate ? "background-color:" + colors[rowIndex % 2] + ";" : band));
                        rowIndex++;
                    }
                    if (subtotal.Count > 0) table.AppendChild(totalRow(fmt.SubtotalLabel, subtotal, groups[key], band));
                    gi++;
                }
            }
            else
            {
                for (var ri = 0; ri < ordered.Count; ri++) table.AppendChild(dataRow(ordered[ri], alternate ? "background-color:" + colors[ri % 2] + ";" : string.Empty));
            }
            var totals = Json.Arr(Json.Get(t, "grandTotal")).Select(Json.Str).ToList();
            if (totals.Count > 0) table.AppendChild(totalRow(fmt.TotalLabel, totals, ordered, string.Empty));
            return table;
        }

        private static Dictionary<string, object> FormatOptions(Dictionary<string, object> column) => column;
    }
}

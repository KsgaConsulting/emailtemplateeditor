using System;
using System.Collections.Generic;
using System.Linq;
using Ksga.EmailTemplate.Engine;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace Ksga.EmailTemplate.Tests
{
    [TestClass]
    public class EngineTests
    {
        private static Dictionary<string, object> Def(string json) => Json.Obj(Json.Parse(json));

        private static RenderData Data(params object[] pairs)
        {
            var d = new RenderData();
            for (var i = 0; i < pairs.Length; i += 2) d.Cells[(string)pairs[i]] = (Cell)pairs[i + 1];
            return d;
        }

        private const string Tag = "<span data-ksga=\"tag\" data-id=\"t1\" data-ref=\"record.name\">Nom</span>";

        [TestMethod]
        public void Json_reads_nested_values_and_escapes()
        {
            var o = Def("{\"a\":[1,2.5,\"x\\u00e9\\n\"],\"b\":{\"c\":true,\"d\":null}}");
            Assert.AreEqual("1", Json.Str(Json.Arr(Json.Get(o, "a"))[0]));
            Assert.AreEqual("2.5", Json.Str(Json.Arr(Json.Get(o, "a"))[1]));
            Assert.AreEqual("xé\n", Json.Str(Json.Arr(Json.Get(o, "a"))[2]));
            Assert.AreEqual("true", Json.S(Json.Get(o, "b"), "c"));
            Assert.IsNull(Json.Path(o, "b", "d"));
        }

        [TestMethod]
        public void Subject_recipients_and_tags_are_computed()
        {
            var def = Def("{\"subject\":[{\"kind\":\"text\",\"value\":\"Bonjour \"},{\"kind\":\"tag\",\"ref\":\"record.name\"}],\"recipients\":{\"to\":[{\"kind\":\"tag\",\"ref\":\"record.mail\"},{\"kind\":\"address\",\"value\":\"x@y.fr\"}],\"cc\":[],\"bcc\":[]},\"body\":\"<p>" + Tag.Replace("\"", "\\\"") + "</p>\"}");
            var r = Renderer.Render(def, Data("record.name", new Cell("Zoltán"), "record.mail", new Cell("z@a.fr")));
            Assert.AreEqual("Bonjour Zoltán", r.Subject);
            CollectionAssert.AreEqual(new[] { "z@a.fr", "x@y.fr" }, r.To);
            Assert.AreEqual("<p>Zoltán</p>", r.Html);
        }

        [TestMethod]
        public void Empty_value_uses_default_text_and_escapes_html()
        {
            var def = Def("{\"settings\":{\"onEmpty\":{\"mode\":\"defaultText\",\"text\":\"-\"}},\"body\":\"<p>" + Tag.Replace("\"", "\\\"") + "</p>\"}");
            Assert.AreEqual("<p>-</p>", Renderer.Render(def, Data()).Html);
            Assert.AreEqual("<p>A &amp; &lt;b&gt;</p>", Renderer.Render(def, Data("record.name", new Cell("A & <b>"))).Html);
        }

        [TestMethod]
        public void Condition_keeps_then_elseif_or_else()
        {
            var body = "<div data-ksga=\\\"if\\\" data-cond=\\\"c1\\\"><div data-ksga-part=\\\"then\\\"><p>ALORS</p></div><div data-ksga-part=\\\"elseif\\\" data-cond=\\\"c2\\\"><p>SINONSI</p></div><div data-ksga-part=\\\"else\\\"><p>SINON</p></div></div>";
            var def = Def("{\"conditions\":{\"c1\":{\"ref\":\"record.n\",\"op\":\"gt\",\"value\":100},\"c2\":{\"rules\":[{\"ref\":\"record.n\",\"op\":\"ge\",\"value\":10},{\"ref\":\"record.s\",\"op\":\"eq\",\"value\":\"Oui\"}],\"logic\":\"and\"}},\"body\":\"" + body + "\"}");
            Assert.AreEqual("<p>ALORS</p>", Renderer.Render(def, Data("record.n", new Cell(150d), "record.s", new Cell("oui"))).Html);
            Assert.AreEqual("<p>SINONSI</p>", Renderer.Render(def, Data("record.n", new Cell(50d), "record.s", new Cell(" OUI "))).Html);
            Assert.AreEqual("<p>SINON</p>", Renderer.Render(def, Data("record.n", new Cell(50d), "record.s", new Cell("non"))).Html);
            Assert.AreEqual("<p>SINON</p>", Renderer.Render(def, Data()).Html);
        }

        [TestMethod]
        public void Comparison_with_empty_is_false_except_negations()
        {
            var scope = new Scope();
            Assert.IsFalse(Conditions.Eval(Def("{\"ref\":\"x\",\"op\":\"eq\",\"value\":\"a\"}"), scope));
            Assert.IsTrue(Conditions.Eval(Def("{\"ref\":\"x\",\"op\":\"ne\",\"value\":\"a\"}"), scope));
            Assert.IsTrue(Conditions.Eval(Def("{\"ref\":\"x\",\"op\":\"null\"}"), scope));
            Assert.IsTrue(Conditions.Eval(Def("{\"rules\":[]}"), scope));
        }

        private sealed class Scope : IScope
        {
            public Cell Get(string reference) => null;

            public int Rows(string table) => 0;

            public bool Skip(string reference) => false;
        }

        [TestMethod]
        public void Dynamic_table_filters_sorts_groups_and_totals()
        {
            var table = "{\"id\":\"t1\",\"label\":\"Lignes\",\"columns\":[{\"ref\":\"row.name\",\"header\":\"Nom\"},{\"ref\":\"row.amount\",\"header\":\"Montant\",\"align\":\"right\",\"format\":{\"kind\":\"money\",\"currency\":\"EUR\"}}],"
                + "\"filter\":{\"rules\":[{\"ref\":\"row.amount\",\"op\":\"gt\",\"value\":0}],\"logic\":\"and\"},\"sort\":[{\"ref\":\"row.amount\",\"dir\":\"desc\"}],\"grandTotal\":[\"row.amount\"],\"style\":{\"coloredHeader\":true,\"accent\":\"#112233\"}}";
            var def = Def("{\"settings\":{\"format\":{\"culture\":\"fr-FR\"}},\"model\":{\"tables\":[" + table + "]},\"body\":\"<p>avant</p><div data-ksga=\\\"table\\\" data-table=\\\"t1\\\"></div>\"}");
            var data = new RenderData();
            AddRows(data, "t1", ("A", 10d), ("B", 0d), ("C", 1234.5d), ("D", 5d));
            var html = Renderer.Render(def, data).Html;
            StringAssert.Contains(html, "background-color:#112233;color:#ffffff");
            Assert.IsFalse(html.Contains(">B<"), "la ligne à 0 est filtrée");
            Assert.IsTrue(html.IndexOf(">C<") < html.IndexOf(">A<") && html.IndexOf(">A<") < html.IndexOf(">D<"), "tri décroissant");
            StringAssert.Contains(html, "1\u202F234,50&nbsp;€");
            StringAssert.Contains(html, "1\u202F249,50&nbsp;€");
            StringAssert.Contains(html, "Total général");
        }

        private static void AddRows(RenderData d, string table, params (string, double)[] rows)
        {
            d.Tables[table] = rows.Select(r =>
            {
                var row = new Row();
                row["row.name"] = new Cell(r.Item1);
                row["row.amount"] = new Cell(r.Item2);
                return row;
            }).ToList();
        }

        [TestMethod]
        public void Table_rows_condition_uses_row_count()
        {
            var def = Def("{\"conditions\":{\"c1\":{\"table\":\"t1\",\"op\":\"hasRows\"}},\"body\":\"<div data-ksga=\\\"if\\\" data-cond=\\\"c1\\\"><div data-ksga-part=\\\"then\\\">OUI</div><div data-ksga-part=\\\"else\\\">NON</div></div>\"}");
            var data = new RenderData();
            Assert.AreEqual("NON", Renderer.Render(def, data).Html);
            AddRows(data, "t1", ("A", 1d));
            Assert.AreEqual("OUI", Renderer.Render(def, data).Html);
        }

        [TestMethod]
        public void Dynamic_link_becomes_a_safe_anchor_and_refuses_other_schemes()
        {
            var link = "<a data-ksga=\\\"link\\\" data-id=\\\"l1\\\">x</a>";
            var def = Def("{\"linkOptions\":{\"l1\":{\"text\":[{\"kind\":\"text\",\"value\":\"Ouvrir\"}],\"href\":[{\"kind\":\"text\",\"value\":\"https://ex.fr/?q=\"},{\"kind\":\"tag\",\"ref\":\"record.name\"}],\"newTab\":true,\"asButton\":true}},\"body\":\"<p>" + link + "</p>\"}");
            var html = Renderer.Render(def, Data("record.name", new Cell("a b&c"))).Html;
            StringAssert.Contains(html, "href=\"https://ex.fr/?q=a%20b%26c\"");
            StringAssert.Contains(html, "target=\"_blank\"");
            StringAssert.Contains(html, "background-color:#2748c9");
            var bad = Def("{\"linkOptions\":{\"l1\":{\"text\":[{\"kind\":\"text\",\"value\":\"x\"}],\"href\":[{\"kind\":\"text\",\"value\":\"javascript:alert(1)\"}]}},\"body\":\"" + link + "\"}");
            var r = Renderer.Render(bad, Data());
            Assert.IsFalse(r.Html.Contains("href"));
            Assert.IsTrue(r.Notes.Any(n => n.Contains("refused")));
        }

        [TestMethod]
        public void Output_is_sanitized()
        {
            var def = Def("{\"body\":\"<p onclick=\\\"x()\\\" style=\\\"color:red;position:absolute;background:url(javascript:1)\\\">a<script>alert(1)</script><iframe src=\\\"x\\\"></iframe><img src=\\\"javascript:1\\\"><img src=\\\"https://ex.fr/a.png\\\" width=\\\"10\\\" onerror=\\\"x\\\"><font color=\\\"red\\\"><center>c</center></font></p>\"}");
            var html = Renderer.Render(def, Data()).Html;
            Assert.IsFalse(html.Contains("script") || html.Contains("iframe") || html.Contains("onclick") || html.Contains("onerror") || html.Contains("javascript") || html.Contains("position"));
            StringAssert.Contains(html, "style=\"color:red\"");
            StringAssert.Contains(html, "<img src=\"https://ex.fr/a.png\" width=\"10\">");
            StringAssert.Contains(html, "<font color=\"red\">c</font>");
        }

        [TestMethod]
        public void Dates_numbers_and_booleans_follow_the_tag_options()
        {
            Func<string, string> body = id => "<p><span data-ksga=\\\"tag\\\" data-id=\\\"" + id + "\\\" data-ref=\\\"record.v\\\">v</span></p>";
            Func<string, string> with = options => "{\"settings\":{\"format\":{\"culture\":\"fr-FR\",\"timeZone\":\"Europe/Paris\"}},\"tagOptions\":{\"a\":" + options + "},\"body\":\"" + body("a") + "\"}";
            Assert.AreEqual("<p>21/12/2026 00:30</p>", Renderer.Render(Def(with("{\"format\":{\"kind\":\"datetime\"}}")), Data("record.v", new Cell("2026-12-20T23:30:00Z"))).Html);
            Assert.AreEqual("<p>007</p>", Renderer.Render(Def(with("{\"format\":{\"kind\":\"number\",\"pattern\":\"000\"}}")), Data("record.v", new Cell(7d))).Html);
            Assert.AreEqual("<p>12,5</p>", Renderer.Render(Def(with("{\"format\":{\"kind\":\"number\"}}")), Data("record.v", new Cell(12.5d))).Html);
            Assert.AreEqual("<p>Oui</p>", Renderer.Render(Def(with("{\"format\":{\"kind\":\"boolean\",\"trueLabel\":\"Oui\"}}")), Data("record.v", new Cell(true))).Html);
            Assert.AreEqual("<p>Non</p>", Renderer.Render(Def(with("{\"format\":{\"kind\":\"boolean\",\"falseLabel\":\"Non\"}}")), Data("record.v", new Cell(false))).Html);
            Assert.AreEqual("<p>texte formaté</p>", Renderer.Render(Def(with("{}")), Data("record.v", new Cell(5d, "texte formaté"))).Html);
            Assert.AreEqual("<p>defaut</p>", Renderer.Render(Def(with("{\"ifEmpty\":\"defaut\"}")), Data()).Html);
        }


        [TestMethod]
        public void Extra_recipients_are_added_without_duplicates()
        {
            var m = new Rendered();
            m.To.Add("a@x.fr");
            m.Cc.Add("b@x.fr");
            var added = Recipients.Merge(m, Recipients.Parse("A@x.fr; c@x.fr", "To"), Recipients.Parse("b@x.fr, d@x.fr\n e@x.fr", "Cc"), Recipients.Parse("c@x.fr,f@x.fr", "Bcc"));
            Assert.AreEqual(4, added);
            CollectionAssert.AreEqual(new[] { "a@x.fr", "c@x.fr" }, m.To);
            CollectionAssert.AreEqual(new[] { "b@x.fr", "d@x.fr", "e@x.fr" }, m.Cc);
            CollectionAssert.AreEqual(new[] { "f@x.fr" }, m.Bcc);
        }

        [TestMethod]
        [ExpectedException(typeof(FormatException))]
        public void Invalid_extra_address_is_refused()
        {
            Recipients.Parse("pas une adresse", "To");
        }

        private static ParamDef P(string type, bool required = false) => new ParamDef { Key = "k", Label = "L", Type = type, Required = required };

        [TestMethod]
        public void Parameters_are_checked_and_converted()
        {
            Assert.AreEqual(1, ParamRules.Issues(P("text", true), "", "Europe/Paris").Count);
            var n = P("decimal");
            n.Min = 0;
            n.Max = 30;
            Assert.AreEqual(0, ParamRules.Issues(n, "12,5", "Europe/Paris").Count);
            Assert.AreEqual(1, ParamRules.Issues(n, "31", "Europe/Paris").Count);
            Assert.AreEqual(1, ParamRules.Issues(n, "abc", "Europe/Paris").Count);
            var d = P("date");
            d.DatePolicy = "afterToday";
            Assert.AreEqual(1, ParamRules.Issues(d, "2000-01-01", "Europe/Paris").Count);
            Assert.AreEqual(0, ParamRules.Issues(d, "2999-01-01", "Europe/Paris").Count);
            var c = P("choice");
            c.Choices = ParamDef.ParseChoices("pro|Pro\nessentiel");
            Assert.AreEqual(0, ParamRules.Issues(c, "pro", "Europe/Paris").Count);
            Assert.AreEqual(1, ParamRules.Issues(c, "autre", "Europe/Paris").Count);
            Assert.AreEqual("Pro", ParamRules.ToCell(c, "pro", "fr-FR").Text);
            Assert.AreEqual("12,5", ParamRules.ToCell(n, "12.5", "fr-FR").Text);
            Assert.AreEqual("20/12/2026", ParamRules.ToCell(d, "2026-12-20", "fr-FR").Text);
            Assert.AreEqual("2026-12-20T00:00:00Z", ParamRules.ToCell(d, "2026-12-20", "fr-FR").Raw);
        }
    }
}

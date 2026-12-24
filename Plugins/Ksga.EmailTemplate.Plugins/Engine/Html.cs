using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using HtmlAgilityPack;

namespace Ksga.EmailTemplate.Engine
{
    public static class Html
    {
        static Html()
        {
            HtmlNode.ElementsFlags.Remove("form");
        }

        public static HtmlDocument Parse(string body)
        {
            var doc = new HtmlDocument { OptionFixNestedTags = true, OptionAutoCloseOnEnd = true, OptionCheckSyntax = false };
            doc.LoadHtml(body ?? string.Empty);
            return doc;
        }

        public static string EscapeText(string s) => (s ?? string.Empty).Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace("\u00A0", "&nbsp;");

        public static string EscapeAttr(string s) => (s ?? string.Empty).Replace("&", "&amp;").Replace("\"", "&quot;").Replace("\u00A0", "&nbsp;");

        public static HtmlNode Text(HtmlDocument doc, string text) => doc.CreateTextNode(EscapeText(text));

        public static string AttrValue(HtmlNode n, string name)
        {
            var a = n.Attributes[name];
            return a == null ? null : HtmlEntity.DeEntitize(a.Value);
        }

        public static void SetAttr(HtmlNode n, string name, string value)
        {
            n.SetAttributeValue(name, EscapeAttr(value));
        }

        public static string TextContent(HtmlNode n) => HtmlEntity.DeEntitize(n.InnerText);

        public static HtmlNode Closest(HtmlNode n, string tag, string attribute)
        {
            for (var p = n.ParentNode; p != null; p = p.ParentNode)
                if (p.NodeType == HtmlNodeType.Element && p.Name == tag && p.Attributes[attribute] != null) return p;
            return null;
        }

        public static void ReplaceWith(HtmlNode node, IEnumerable<HtmlNode> nodes)
        {
            var parent = node.ParentNode;
            if (parent == null) return;
            foreach (var n in nodes.ToList())
            {
                n.Remove();
                parent.InsertBefore(n, node);
            }
            parent.RemoveChild(node);
        }

        public static IEnumerable<HtmlNode> Descendants(HtmlNode root, Func<HtmlNode, bool> test) => root.Descendants().Where(n => n.NodeType == HtmlNodeType.Element && test(n)).ToList();

        public static string InnerHtml(HtmlNode root) => root.InnerHtml;

        private static readonly HashSet<string> Allowed = new HashSet<string>
        {
            "p", "br", "div", "span", "strong", "b", "em", "i", "u", "s", "strike", "sub", "sup", "ul", "ol", "li", "h1", "h2", "h3", "h4", "blockquote", "hr",
            "table", "thead", "tbody", "tr", "th", "td", "a", "font", "img",
        };

        private static readonly HashSet<string> Drop = new HashSet<string>
        {
            "script", "style", "iframe", "object", "embed", "link", "meta", "template", "noscript", "svg", "math", "form", "input", "button", "textarea", "select", "base", "frame", "frameset",
        };

        private static readonly HashSet<string> StyleOk = new HashSet<string>
        {
            "color", "background-color", "font-family", "font-size", "font-weight", "font-style", "text-decoration", "text-align", "border", "border-collapse", "padding", "width", "display",
            "border-radius", "margin", "line-height", "vertical-align", "max-width", "height", "border-top", "border-right", "border-bottom", "border-left", "border-color", "border-width",
            "border-style", "letter-spacing", "text-transform", "background-size", "background-repeat", "background-position", "list-style-type", "text-indent", "margin-left", "margin-top",
            "margin-bottom", "margin-right", "padding-left",
        };

        private const RegexOptions Opt = RegexOptions.CultureInvariant;
        private static readonly Regex StyleValue = new Regex("^[#A-Za-z0-9 ,.%'\"()-]+\\z", Opt);
        private static readonly Regex BadStyle = new Regex("url|expression|javascript", Opt | RegexOptions.IgnoreCase);
        private static readonly Regex SchemeOk = new Regex("^(https?:|mailto:|tel:)", Opt | RegexOptions.IgnoreCase);
        private static readonly Regex ImgSrcOk = new Regex("^(data:image/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+|https?://\\S+)\\z", Opt | RegexOptions.IgnoreCase);
        private static readonly Regex BgImg = new Regex("background-image\\s*:\\s*url\\(\\s*['\"]?([^'\")]+)['\"]?\\s*\\)", Opt | RegexOptions.IgnoreCase);
        private static readonly Regex Token = new Regex("^[A-Za-z0-9%]+\\z", Opt);
        private static readonly Regex Hex = new Regex("^#[0-9a-fA-F]{6}\\z", Opt);

        public static bool SchemeAllowed(string href) => SchemeOk.IsMatch(href ?? string.Empty);

        public static string CleanStyle(string style)
        {
            var output = new List<string>();
            var bg = BgImg.Match(style);
            if (bg.Success)
            {
                var url = bg.Groups[1].Value.Trim();
                if (ImgSrcOk.IsMatch(url)) output.Add("background-image:url(\"" + url + "\")");
                style = style.Replace(bg.Value, string.Empty);
            }
            foreach (var decl in style.Split(';'))
            {
                var i = decl.IndexOf(':');
                if (i < 0) continue;
                var prop = decl.Substring(0, i).Trim().ToLowerInvariant();
                var val = decl.Substring(i + 1).Trim();
                if (StyleOk.Contains(prop) && StyleValue.IsMatch(val) && !BadStyle.IsMatch(val)) output.Add(prop + ":" + val);
            }
            return string.Join(";", output);
        }

        public static void Clean(HtmlNode node)
        {
            foreach (var child in node.ChildNodes.Where(c => c.NodeType == HtmlNodeType.Element).ToList())
            {
                var tag = child.Name.ToLowerInvariant();
                if (Drop.Contains(tag)) { child.Remove(); continue; }
                Clean(child);
                if (!Allowed.Contains(tag)) { ReplaceWith(child, child.ChildNodes); continue; }
                var table = tag == "table" || tag == "td" || tag == "th";
                foreach (var a in child.Attributes.ToList())
                {
                    var name = a.Name.ToLowerInvariant();
                    var value = HtmlEntity.DeEntitize(a.Value).Trim();
                    if (name == "style")
                    {
                        var s = CleanStyle(HtmlEntity.DeEntitize(a.Value));
                        if (s.Length > 0) a.Value = EscapeAttr(s); else a.Remove();
                    }
                    else if (tag == "img" && name == "src")
                    {
                        if (!ImgSrcOk.IsMatch(value)) { child.Remove(); break; }
                    }
                    else if (table && (name == "width" || name == "height" || name == "valign"))
                    {
                        if (!Token.IsMatch(value)) a.Remove();
                    }
                    else if (table && name == "bgcolor")
                    {
                        if (!Hex.IsMatch(value)) a.Remove();
                    }
                    else if (table && name == "background")
                    {
                        if (!ImgSrcOk.IsMatch(value)) a.Remove();
                    }
                    else if (name == "href" && tag == "a")
                    {
                        if (!SchemeOk.IsMatch(value)) a.Remove();
                    }
                    else if ((tag == "a" && (name == "target" || name == "rel"))
                        || (tag == "font" && (name == "face" || name == "size" || name == "color"))
                        || name == "colspan" || name == "rowspan" || name == "align"
                        || (name == "start" && tag == "ol")
                        || (tag == "img" && (name == "width" || name == "height" || name == "alt")))
                    {
                    }
                    else a.Remove();
                }
            }
        }
    }

    public sealed class ButtonStyle
    {
        public string Bg = "#2748c9";
        public string Color = "#ffffff";
        public int Radius = 6;
        public string Size = "md";
        public bool Full;
        public string Align = "left";

        private static readonly Regex Hex = new Regex("^#[0-9a-fA-F]{6}\\z", RegexOptions.CultureInvariant);

        public static ButtonStyle Of(Dictionary<string, object> o)
        {
            var b = Json.Obj(Json.Get(o, "buttonStyle"));
            var s = new ButtonStyle();
            var bg = Json.S(b, "bg");
            if (Hex.IsMatch(bg)) s.Bg = bg;
            var color = Json.S(b, "color");
            if (Hex.IsMatch(color)) s.Color = color;
            var r = Json.Get(b, "radius") as double?;
            if (r.HasValue && r.Value >= 0 && r.Value <= 40) s.Radius = (int)Math.Round(r.Value, MidpointRounding.AwayFromZero);
            var size = Json.S(b, "size");
            s.Size = size == "sm" || size == "lg" ? size : "md";
            s.Full = Json.Truthy(Json.Get(b, "full"));
            var align = Json.S(b, "align");
            s.Align = align == "center" || align == "right" ? align : "left";
            return s;
        }

        public string Css()
        {
            var pad = Size == "sm" ? "6px 12px" : Size == "lg" ? "14px 28px" : "10px 20px";
            var fs = Size == "sm" ? "13px" : Size == "lg" ? "17px" : "15px";
            return "display:" + (Full ? "block" : "inline-block") + ";padding:" + pad + ";border-radius:" + Radius + "px;background-color:" + Bg + ";color:" + Color + ";font-size:" + fs + ";text-decoration:none;font-weight:600;text-align:center";
        }

        public string LinkCss()
        {
            var fs = Size == "sm" ? "13px" : Size == "lg" ? "17px" : "15px";
            return "color:" + Color + ";font-size:" + fs + ";font-weight:600;text-decoration:none;display:inline-block";
        }
    }
}

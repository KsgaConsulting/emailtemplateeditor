using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Ksga.EmailTemplate.Engine
{
    public static class Json
    {
        public static object Parse(string text)
        {
            var p = new Parser(text ?? string.Empty);
            p.SkipSpace();
            var v = p.ReadValue();
            p.SkipSpace();
            if (!p.End) throw new FormatException("Unexpected data after the JSON value.");
            return v;
        }

        public static Dictionary<string, object> Obj(object v) => v as Dictionary<string, object>;

        public static List<object> Arr(object v) => v as List<object> ?? new List<object>();

        public static IEnumerable<Dictionary<string, object>> Objs(object v)
        {
            foreach (var o in Arr(v))
            {
                var d = o as Dictionary<string, object>;
                if (d != null) yield return d;
            }
        }

        public static object Get(object o, string key)
        {
            var d = o as Dictionary<string, object>;
            object v;
            return d != null && d.TryGetValue(key, out v) ? v : null;
        }

        public static object Path(object o, params string[] keys)
        {
            foreach (var k in keys)
            {
                o = Get(o, k);
                if (o == null) return null;
            }
            return o;
        }

        public static string Str(object v)
        {
            if (v == null) return string.Empty;
            var s = v as string;
            if (s != null) return s;
            if (v is bool) return (bool)v ? "true" : "false";
            if (v is double) return Num((double)v);
            if (v is decimal) return ((decimal)v).ToString(CultureInfo.InvariantCulture);
            if (v is float || v is int || v is long || v is short || v is byte) return Convert.ToString(v, CultureInfo.InvariantCulture);
            return Convert.ToString(v, CultureInfo.InvariantCulture);
        }

        public static string S(object o, string key) => Str(Get(o, key));

        public static string Num(double d)
        {
            if (double.IsNaN(d)) return "NaN";
            if (d == Math.Floor(d) && Math.Abs(d) < 1e15) return ((long)d).ToString(CultureInfo.InvariantCulture);
            return d.ToString("R", CultureInfo.InvariantCulture);
        }

        public static bool Truthy(object v)
        {
            if (v == null) return false;
            var s = v as string;
            if (s != null) return s.Length > 0;
            if (v is bool) return (bool)v;
            if (v is double) return (double)v != 0 && !double.IsNaN((double)v);
            return true;
        }

        private sealed class Parser
        {
            private readonly string t;
            private int i;

            public Parser(string text) { t = text; }

            public bool End => i >= t.Length;

            public void SkipSpace()
            {
                while (i < t.Length && (t[i] == ' ' || t[i] == '\t' || t[i] == '\r' || t[i] == '\n' || t[i] == '\uFEFF')) i++;
            }

            public object ReadValue()
            {
                if (i >= t.Length) throw new FormatException("Unexpected end of JSON.");
                var c = t[i];
                if (c == '{') return ReadObject();
                if (c == '[') return ReadArray();
                if (c == '"') return ReadString();
                if (c == 't') { Expect("true"); return true; }
                if (c == 'f') { Expect("false"); return false; }
                if (c == 'n') { Expect("null"); return null; }
                return ReadNumber();
            }

            private void Expect(string word)
            {
                if (string.CompareOrdinal(t, i, word, 0, word.Length) != 0) throw new FormatException("Invalid JSON at " + i + ".");
                i += word.Length;
            }

            private object ReadNumber()
            {
                var start = i;
                while (i < t.Length && "+-0123456789.eE".IndexOf(t[i]) >= 0) i++;
                double d;
                if (i == start || !double.TryParse(t.Substring(start, i - start), NumberStyles.Float, CultureInfo.InvariantCulture, out d))
                    throw new FormatException("Invalid JSON number at " + start + ".");
                return d;
            }

            private string ReadString()
            {
                i++;
                var sb = new StringBuilder();
                while (true)
                {
                    if (i >= t.Length) throw new FormatException("Unterminated JSON string.");
                    var c = t[i++];
                    if (c == '"') break;
                    if (c != '\\') { sb.Append(c); continue; }
                    if (i >= t.Length) throw new FormatException("Unterminated JSON string.");
                    var e = t[i++];
                    switch (e)
                    {
                        case 'n': sb.Append('\n'); break;
                        case 'r': sb.Append('\r'); break;
                        case 't': sb.Append('\t'); break;
                        case 'b': sb.Append('\b'); break;
                        case 'f': sb.Append('\f'); break;
                        case 'u':
                            if (i + 4 > t.Length) throw new FormatException("Invalid JSON escape.");
                            sb.Append((char)Convert.ToInt32(t.Substring(i, 4), 16));
                            i += 4;
                            break;
                        default: sb.Append(e); break;
                    }
                }
                return sb.ToString();
            }

            private List<object> ReadArray()
            {
                var list = new List<object>();
                i++;
                SkipSpace();
                if (i < t.Length && t[i] == ']') { i++; return list; }
                while (true)
                {
                    SkipSpace();
                    list.Add(ReadValue());
                    SkipSpace();
                    if (i >= t.Length) throw new FormatException("Unterminated JSON array.");
                    if (t[i] == ',') { i++; continue; }
                    if (t[i] == ']') { i++; return list; }
                    throw new FormatException("Invalid JSON array at " + i + ".");
                }
            }

            private Dictionary<string, object> ReadObject()
            {
                var d = new Dictionary<string, object>();
                i++;
                SkipSpace();
                if (i < t.Length && t[i] == '}') { i++; return d; }
                while (true)
                {
                    SkipSpace();
                    if (i >= t.Length || t[i] != '"') throw new FormatException("Invalid JSON object at " + i + ".");
                    var k = ReadString();
                    SkipSpace();
                    if (i >= t.Length || t[i] != ':') throw new FormatException("Invalid JSON object at " + i + ".");
                    i++;
                    SkipSpace();
                    d[k] = ReadValue();
                    SkipSpace();
                    if (i >= t.Length) throw new FormatException("Unterminated JSON object.");
                    if (t[i] == ',') { i++; continue; }
                    if (t[i] == '}') { i++; return d; }
                    throw new FormatException("Invalid JSON object at " + i + ".");
                }
            }
        }
    }
}

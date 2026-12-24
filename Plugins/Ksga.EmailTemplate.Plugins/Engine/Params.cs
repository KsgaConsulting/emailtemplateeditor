using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace Ksga.EmailTemplate.Engine
{
    public sealed class Choice
    {
        public string Value;
        public string Label;
    }

    public sealed class ParamDef
    {
        public string Key;
        public string Label;
        public string Type = "text";
        public bool Required;
        public List<Choice> Choices = new List<Choice>();
        public double? Min;
        public double? Max;
        public bool WithTime;
        public string DatePolicy = "any";
        public string LookupTable;
        public List<string> Fields = new List<string>();
        public List<Dictionary<string, object>> Links = new List<Dictionary<string, object>>();

        public bool IsNumber => Type == "int" || Type == "decimal" || Type == "float" || Type == "money";

        private static readonly Dictionary<int, string> TypeByValue = new Dictionary<int, string>
        {
            { 543210000, "text" }, { 543210002, "email" }, { 543210003, "url" }, { 543210004, "phone" }, { 543210005, "int" }, { 543210006, "decimal" },
            { 543210007, "float" }, { 543210008, "money" }, { 543210009, "date" }, { 543210012, "choice" }, { 543210013, "choices" }, { 543210014, "lookup" },
        };

        private static readonly string[] Policies = { "any", "fromToday", "afterToday", "untilToday", "beforeToday" };

        public static string TypeOf(int? value) => value.HasValue && TypeByValue.ContainsKey(value.Value) ? TypeByValue[value.Value] : "text";

        public static string PolicyOf(int? value)
        {
            var i = value.HasValue ? value.Value - 543210000 : 0;
            return i >= 0 && i < Policies.Length ? Policies[i] : "any";
        }

        public static List<Choice> ParseChoices(string text)
        {
            var list = new List<Choice>();
            foreach (var raw in (text ?? string.Empty).Split('\n'))
            {
                var l = raw.Trim();
                if (l.Length == 0) continue;
                var i = l.IndexOf('|');
                list.Add(i > 0 ? new Choice { Value = l.Substring(0, i).Trim(), Label = l.Substring(i + 1).Trim() } : new Choice { Value = l, Label = l });
            }
            return list;
        }
    }

    public static class ParamRules
    {
        public static Cell ToCell(ParamDef p, string value, string culture)
        {
            var v = (value ?? string.Empty).Trim();
            if (v.Length == 0) return null;
            CultureInfo ci;
            try { ci = string.IsNullOrEmpty(culture) ? CultureInfo.CurrentCulture : CultureInfo.GetCultureInfo(culture); }
            catch (CultureNotFoundException) { ci = CultureInfo.InvariantCulture; }
            switch (p.Type)
            {
                case "int":
                case "decimal":
                case "float":
                case "money":
                {
                    double n;
                    if (double.TryParse(v.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out n))
                        return new Cell(n, Values.Number(n, ci, 0, 6, 1, true));
                    return new Cell(v);
                }
                case "date":
                {
                    DateTime d;
                    if (p.WithTime)
                    {
                        if (!DateTime.TryParse(v, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out d)) return new Cell(v);
                        return new Cell(d.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", CultureInfo.InvariantCulture), d.ToString("g", ci));
                    }
                    if (!DateTime.TryParse(v, CultureInfo.InvariantCulture, DateTimeStyles.None, out d)) return new Cell(v);
                    return new Cell(d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) + "T00:00:00Z", d.ToString("d", ci));
                }
                case "choice":
                {
                    var o = p.Choices.FirstOrDefault(c => c.Value == v);
                    return new Cell(v, o != null ? o.Label : v);
                }
                case "choices":
                {
                    var values = v.Split(';').Where(x => x.Length > 0).ToList();
                    return new Cell(string.Join(";", values), string.Join(", ", values.Select(x => p.Choices.FirstOrDefault(c => c.Value == x)?.Label ?? x)));
                }
                default:
                    return new Cell(v);
            }
        }

        public static bool Missing(ParamDef p, string value) => p.Required && string.IsNullOrWhiteSpace(value);

        public static List<string> Issues(ParamDef p, string value, string timeZone)
        {
            var v = (value ?? string.Empty).Trim();
            var output = new List<string>();
            if (v.Length == 0)
            {
                if (p.Required) output.Add("Required parameter not provided: " + p.Label + " (" + p.Key + ").");
                return output;
            }
            if (p.IsNumber)
            {
                double n;
                if (!double.TryParse(v.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out n)) output.Add(p.Label + " (" + p.Key + "): not a valid number.");
                else
                {
                    if (p.Min.HasValue && n < p.Min.Value) output.Add(p.Label + " (" + p.Key + "): the value must be greater than or equal to " + Json.Num(p.Min.Value) + ".");
                    if (p.Max.HasValue && n > p.Max.Value) output.Add(p.Label + " (" + p.Key + "): the value must be less than or equal to " + Json.Num(p.Max.Value) + ".");
                }
            }
            if (p.Type == "date")
            {
                DateTime parsed;
                if (!DateTime.TryParse(v, CultureInfo.InvariantCulture, DateTimeStyles.None, out parsed)) output.Add(p.Label + " (" + p.Key + "): not a valid date.");
                else if (p.DatePolicy != "any")
                {
                    var today = Values.FormatDate(DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture), "yyyy-MM-dd", timeZone);
                    var day = parsed.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                    var t = DateTime.ParseExact(today, "yyyy-MM-dd", CultureInfo.InvariantCulture);
                    bool ok;
                    switch (p.DatePolicy)
                    {
                        case "fromToday": ok = string.CompareOrdinal(day, today) >= 0; break;
                        case "afterToday": ok = string.CompareOrdinal(day, t.AddDays(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)) >= 0; break;
                        case "untilToday": ok = string.CompareOrdinal(day, today) <= 0; break;
                        default: ok = string.CompareOrdinal(day, t.AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)) <= 0; break;
                    }
                    if (!ok) output.Add(p.Label + " (" + p.Key + "): date not allowed (" + p.DatePolicy + ").");
                }
            }
            if (p.Type == "choice" && p.Choices.Count > 0 && p.Choices.All(c => c.Value != v)) output.Add(p.Label + " (" + p.Key + "): '" + v + "' is not one of the allowed values (" + string.Join(", ", p.Choices.Select(c => c.Value)) + ").");
            if (p.Type == "lookup")
            {
                Guid g;
                if (!Guid.TryParse(v, out g)) output.Add(p.Label + " (" + p.Key + "): a record id (GUID) is expected.");
            }
            return output;
        }
    }
}

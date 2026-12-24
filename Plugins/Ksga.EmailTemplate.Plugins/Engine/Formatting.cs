using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Ksga.EmailTemplate.Engine
{
    public sealed class Fmt
    {
        public string Culture = "fr-FR";
        public string TimeZone = "Europe/Paris";
        public string DatePattern = "dd/MM/yyyy";
        public string DateTimePattern = "dd/MM/yyyy HH:mm";
        public string OnEmptyMode;
        public string OnEmptyText;
        public string SubtotalLabel = "Sous-total";
        public string TotalLabel = "Total général";

        public CultureInfo CultureInfo
        {
            get
            {
                try { return CultureInfo.GetCultureInfo(Culture); }
                catch (CultureNotFoundException) { return CultureInfo.InvariantCulture; }
            }
        }

        public static Fmt From(Dictionary<string, object> def)
        {
            var f = Json.Path(def, "settings", "format");
            var fmt = new Fmt();
            Func<string, string, string> pick = (key, fallback) => { var v = Json.Get(f, key); return v == null ? fallback : Json.Str(v); };
            fmt.Culture = pick("culture", fmt.Culture);
            fmt.TimeZone = pick("timeZone", fmt.TimeZone);
            fmt.DatePattern = pick("date", fmt.DatePattern);
            fmt.DateTimePattern = pick("dateTime", fmt.DateTimePattern);
            var e = Json.Path(def, "settings", "onEmpty");
            fmt.OnEmptyMode = Json.Get(e, "mode") == null ? null : Json.S(e, "mode");
            fmt.OnEmptyText = Json.Get(e, "text") == null ? null : Json.S(e, "text");
            switch ((int)(Values.ToNumber(Json.Get(def, "language")) ?? 1036))
            {
                case 1033: case 2057: case 4105: fmt.SubtotalLabel = "Subtotal"; fmt.TotalLabel = "Grand total"; break;
                case 1034: case 3082: fmt.SubtotalLabel = "Subtotal"; fmt.TotalLabel = "Total general"; break;
                case 1046: case 2070: fmt.SubtotalLabel = "Subtotal"; fmt.TotalLabel = "Total geral"; break;
                case 1040: fmt.SubtotalLabel = "Subtotale"; fmt.TotalLabel = "Totale generale"; break;
            }
            return fmt;
        }
    }

    public static class Values
    {
        public static bool IsEmpty(object v) => v == null || (v is string && ((string)v).Length == 0);

        public static double? ToNumber(object v)
        {
            if (v == null) return null;
            double d;
            if (v is double) d = (double)v;
            else if (v is decimal) d = (double)(decimal)v;
            else if (v is int) d = (int)v;
            else if (v is long) d = (long)v;
            else if (v is float) d = (float)v;
            else if (v is bool) d = (bool)v ? 1 : 0;
            else
            {
                var s = Json.Str(v).Trim();
                if (s.Length == 0 || !double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return null;
            }
            return double.IsNaN(d) || double.IsInfinity(d) ? (double?)null : d;
        }

        private static readonly Regex DateRe = new Regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}", RegexOptions.CultureInvariant);

        public static bool LooksLikeDate(object v) => DateRe.IsMatch(Json.Str(v));

        public static bool TryDate(object value, out DateTime utc)
        {
            DateTimeOffset o;
            if (DateTimeOffset.TryParse(Json.Str(value), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out o))
            {
                utc = o.UtcDateTime;
                return true;
            }
            utc = default(DateTime);
            return false;
        }

        private static TimeZoneInfo Zone(string id)
        {
            var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { "Europe/Paris", "Romance Standard Time" }, { "Europe/Brussels", "Romance Standard Time" }, { "Europe/Madrid", "Romance Standard Time" },
                { "Europe/Rome", "W. Europe Standard Time" }, { "Europe/Berlin", "W. Europe Standard Time" }, { "Europe/Amsterdam", "W. Europe Standard Time" },
                { "Europe/Zurich", "W. Europe Standard Time" }, { "Europe/Lisbon", "GMT Standard Time" }, { "Europe/London", "GMT Standard Time" },
                { "Europe/Dublin", "GMT Standard Time" }, { "UTC", "UTC" }, { "Africa/Casablanca", "Morocco Standard Time" },
                { "America/New_York", "Eastern Standard Time" }, { "America/Chicago", "Central Standard Time" }, { "America/Los_Angeles", "Pacific Standard Time" },
                { "America/Montreal", "Eastern Standard Time" }, { "America/Toronto", "Eastern Standard Time" },
            };
            foreach (var candidate in new[] { id, map.ContainsKey(id ?? string.Empty) ? map[id] : null })
            {
                if (string.IsNullOrEmpty(candidate)) continue;
                try { return TimeZoneInfo.FindSystemTimeZoneById(candidate); }
                catch (TimeZoneNotFoundException) { }
                catch (InvalidTimeZoneException) { }
            }
            return TimeZoneInfo.Utc;
        }

        private static readonly Regex DateTokens = new Regex("yyyy|yy|MM|dd|HH|mm|ss", RegexOptions.CultureInvariant);

        public static string FormatDate(object value, string pattern, string timeZone)
        {
            DateTime utc;
            if (!TryDate(value, out utc)) return Json.Str(value);
            var d = TimeZoneInfo.ConvertTimeFromUtc(utc, Zone(timeZone));
            return DateTokens.Replace(pattern, m =>
            {
                switch (m.Value)
                {
                    case "yyyy": return d.Year.ToString("0000", CultureInfo.InvariantCulture);
                    case "yy": return (d.Year % 100).ToString("00", CultureInfo.InvariantCulture);
                    case "MM": return d.Month.ToString("00", CultureInfo.InvariantCulture);
                    case "dd": return d.Day.ToString("00", CultureInfo.InvariantCulture);
                    case "HH": return d.Hour.ToString("00", CultureInfo.InvariantCulture);
                    case "mm": return d.Minute.ToString("00", CultureInfo.InvariantCulture);
                    default: return d.Second.ToString("00", CultureInfo.InvariantCulture);
                }
            });
        }

        private static string Group(string digits, CultureInfo c)
        {
            var sep = c.NumberFormat.NumberGroupSeparator;
            if (sep == "\u00A0" && c.TwoLetterISOLanguageName == "fr" && !c.Name.EndsWith("-CA", StringComparison.OrdinalIgnoreCase)) sep = "\u202F";
            var sb = new StringBuilder();
            for (var i = 0; i < digits.Length; i++)
            {
                if (i > 0 && (digits.Length - i) % 3 == 0) sb.Append(sep);
                sb.Append(digits[i]);
            }
            return sb.ToString();
        }

        public static string Number(double n, CultureInfo culture, int minFrac, int maxFrac, int minInt, bool grouping)
        {
            maxFrac = Math.Max(minFrac, Math.Min(20, maxFrac));
            decimal dec;
            try { dec = Math.Round((decimal)n, Math.Min(maxFrac, 28), MidpointRounding.AwayFromZero); }
            catch (OverflowException) { return Json.Num(n); }
            var negative = dec < 0;
            var s = Math.Abs(dec).ToString("F" + Math.Min(maxFrac, 28), CultureInfo.InvariantCulture);
            var dot = s.IndexOf('.');
            var intPart = dot < 0 ? s : s.Substring(0, dot);
            var frac = dot < 0 ? string.Empty : s.Substring(dot + 1);
            while (frac.Length > minFrac && frac.EndsWith("0", StringComparison.Ordinal)) frac = frac.Substring(0, frac.Length - 1);
            if (intPart.Length < minInt) intPart = new string('0', minInt - intPart.Length) + intPart;
            var text = (grouping ? Group(intPart, culture) : intPart) + (frac.Length > 0 ? culture.NumberFormat.NumberDecimalSeparator + frac : string.Empty);
            var isZero = dec == 0;
            return negative && !isZero ? culture.NumberFormat.NegativeSign + text : text;
        }

        private static readonly Regex Mask = new Regex("[#0][#0,.]*", RegexOptions.CultureInvariant);

        public static string NumberPattern(double n, string pattern, string culture)
        {
            var m = Mask.Match(pattern);
            if (!m.Success) return Json.Num(n);
            var mask = m.Value;
            var prefix = pattern.Substring(0, m.Index);
            var suffix = pattern.Substring(m.Index + mask.Length);
            var dot = mask.LastIndexOf('.');
            var intPart = dot >= 0 ? mask.Substring(0, dot) : mask;
            var frac = dot >= 0 ? mask.Substring(dot + 1).Replace(",", string.Empty) : string.Empty;
            var minFrac = Math.Min(20, frac.Count(ch => ch == '0'));
            var maxFrac = Math.Min(20, Math.Max(minFrac, frac.Length));
            var minInt = Math.Min(21, Math.Max(1, intPart.Count(ch => ch == '0')));
            return prefix + Number(n, Culture(culture), minFrac, maxFrac, minInt, intPart.IndexOf(',') >= 0) + suffix;
        }

        private static CultureInfo Culture(string name)
        {
            try { return CultureInfo.GetCultureInfo(name); }
            catch (CultureNotFoundException) { return CultureInfo.InvariantCulture; }
        }

        private static Dictionary<string, string> symbols;

        private static string CurrencySymbol(string iso)
        {
            if (symbols == null)
            {
                var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                foreach (var c in CultureInfo.GetCultures(CultureTypes.SpecificCultures))
                {
                    try
                    {
                        var r = new RegionInfo(c.Name);
                        if (!d.ContainsKey(r.ISOCurrencySymbol)) d[r.ISOCurrencySymbol] = r.CurrencySymbol;
                    }
                    catch (ArgumentException) { }
                }
                symbols = d;
            }
            string s;
            return symbols.TryGetValue(iso, out s) ? s : iso.ToUpperInvariant();
        }

        public static string FormatNumber(double n, Dictionary<string, object> f, Fmt fmt, bool money)
        {
            var pattern = Json.Get(f, "pattern") as string;
            if (!string.IsNullOrEmpty(pattern)) return NumberPattern(n, pattern, fmt.Culture);
            var culture = fmt.CultureInfo;
            var decimals = ToNumber(Json.Get(f, "decimals"));
            var currency = Json.Get(f, "currency") as string;
            if (money && currency != null && Regex.IsMatch(currency, "^[A-Za-z]{3}$", RegexOptions.CultureInvariant))
            {
                var d = decimals.HasValue ? (int)decimals.Value : 2;
                var body = Number(Math.Abs(n), culture, d, d, 1, true);
                var sym = CurrencySymbol(currency);
                var nf = culture.NumberFormat;
                var positive = nf.CurrencyPositivePattern;
                string text;
                switch (positive)
                {
                    case 0: text = sym + body; break;
                    case 2: text = sym + "\u00A0" + body; break;
                    case 3: text = body + "\u00A0" + sym; break;
                    default: text = body + sym; break;
                }
                return n < 0 ? nf.NegativeSign + text : text;
            }
            if (decimals.HasValue) return Number(n, culture, (int)decimals.Value, (int)decimals.Value, 1, true);
            return money ? Number(n, culture, 2, 2, 1, true) : Number(n, culture, 0, 3, 1, true);
        }

        public static string FormatCell(Cell cell, Dictionary<string, object> opts, Fmt fmt, string label = "")
        {
            if (cell == null || IsEmpty(cell.Raw)) return string.Empty;
            if (Json.S(opts, "mode") == "fieldLabel" && Json.Get(opts, "mode") != null) return label;
            var f = Json.Obj(Json.Get(opts, "format"));
            var raw = cell.Raw;
            if (f == null) return cell.Text ?? Json.Str(raw);
            switch (Json.S(f, "kind"))
            {
                case "number":
                case "money":
                {
                    var n = ToNumber(raw);
                    return n == null ? cell.Text ?? Json.Str(raw) : FormatNumber(n.Value, f, fmt, Json.S(f, "kind") == "money");
                }
                case "date":
                case "datetime":
                {
                    var kind = Json.S(f, "kind");
                    var p = Json.Get(f, "pattern") as string;
                    return FormatDate(raw, p ?? (kind == "date" ? fmt.DatePattern : fmt.DateTimePattern), fmt.TimeZone);
                }
                case "boolean":
                {
                    var yes = (raw is bool && (bool)raw) || Json.Str(raw) == "true" || ToNumber(raw) == 1 && !(raw is bool) && !(raw is string);
                    return yes
                        ? (Json.Get(f, "trueLabel") != null ? Json.S(f, "trueLabel") : cell.Text ?? "Oui")
                        : (Json.Get(f, "falseLabel") != null ? Json.S(f, "falseLabel") : cell.Text ?? "Non");
                }
                default:
                    return cell.Text ?? Json.Str(raw);
            }
        }

        public static string WithEmpty(string text, Dictionary<string, object> opts, Fmt fmt)
        {
            if (text.Length > 0) return text;
            if (opts != null && opts.ContainsKey("ifEmpty") && opts["ifEmpty"] != null) return Json.Str(opts["ifEmpty"]);
            return fmt.OnEmptyMode == "defaultText" ? fmt.OnEmptyText ?? string.Empty : string.Empty;
        }

        public static bool Same(object a, object b)
        {
            if (a is bool || b is bool) return string.Equals(Json.Str(a), Json.Str(b), StringComparison.OrdinalIgnoreCase);
            var na = ToNumber(a);
            var nb = ToNumber(b);
            if (na != null && nb != null) return na.Value == nb.Value;
            if (LooksLikeDate(a) && LooksLikeDate(b))
            {
                var sb = Json.Str(b);
                if (sb.Length <= 10) return Json.Str(a).Substring(0, 10) == sb.Substring(0, Math.Min(10, sb.Length));
                DateTime da, db;
                return TryDate(a, out da) && TryDate(b, out db) && da == db;
            }
            return string.Equals(Json.Str(a).Trim(), Json.Str(b).Trim(), StringComparison.OrdinalIgnoreCase);
        }

        public static int Order(object a, object b)
        {
            var na = ToNumber(a);
            var nb = ToNumber(b);
            if (na != null && nb != null) return na.Value.CompareTo(nb.Value);
            if (LooksLikeDate(a) && LooksLikeDate(b))
            {
                DateTime da, db;
                if (TryDate(a, out da) && TryDate(b, out db)) return da.CompareTo(db);
            }
            return string.Compare(Json.Str(a), Json.Str(b), CultureInfo.GetCultureInfo("fr-FR"), CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace);
        }
    }
}

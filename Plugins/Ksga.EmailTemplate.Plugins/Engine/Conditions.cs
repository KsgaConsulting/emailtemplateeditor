using System;
using System.Collections.Generic;
using System.Linq;

namespace Ksga.EmailTemplate.Engine
{
    public interface IScope
    {
        Cell Get(string reference);

        int Rows(string table);

        bool Skip(string reference);
    }

    public static class Conditions
    {
        private static IEnumerable<object> List(object v)
        {
            var arr = v as List<object>;
            if (arr != null) return arr;
            return Json.Str(v).Split(',').Select(s => s.Trim()).Where(s => s.Length > 0).Cast<object>();
        }

        private static bool Rule(Dictionary<string, object> r, IScope scope)
        {
            if (r.ContainsKey("table") && r["table"] != null)
            {
                var n = scope.Rows(Json.S(r, "table"));
                var op = Json.S(r, "op");
                return op == "hasRows" ? n > 0 : op == "noRows" && n == 0;
            }
            var raw = scope.Get(Json.S(r, "ref"))?.Raw;
            var empty = Values.IsEmpty(raw);
            var o = Json.S(r, "op");
            if (o == "null") return empty;
            if (o == "notNull") return !empty;
            if (empty) return o == "ne" || o == "notIn" || o == "notContains";
            var rhs = Json.Truthy(Json.Get(r, "valueRef")) ? scope.Get(Json.S(r, "valueRef"))?.Raw : Json.Get(r, "value");
            var sRaw = Json.Str(raw).ToLowerInvariant();
            var sRhs = Json.Str(rhs).ToLowerInvariant();
            switch (o)
            {
                case "eq": return Values.Same(raw, rhs);
                case "ne": return !Values.Same(raw, rhs);
                case "gt": return Values.Order(raw, rhs) > 0;
                case "ge": return Values.Order(raw, rhs) >= 0;
                case "lt": return Values.Order(raw, rhs) < 0;
                case "le": return Values.Order(raw, rhs) <= 0;
                case "contains": return sRaw.Contains(sRhs);
                case "notContains": return !sRaw.Contains(sRhs);
                case "startsWith": return sRaw.StartsWith(sRhs, StringComparison.Ordinal);
                case "in": return List(rhs).Any(v => Values.Same(raw, v));
                case "notIn": return !List(rhs).Any(v => Values.Same(raw, v));
                default: return false;
            }
        }

        public static bool Eval(object node, IScope scope)
        {
            var n = Json.Obj(node);
            if (n == null) return false;
            if (n.ContainsKey("rules") && n["rules"] is List<object>)
            {
                var active = Json.Objs(n["rules"]).Where(r => !(Json.Truthy(Json.Get(r, "ref")) && scope.Skip(Json.S(r, "ref")))).ToList();
                if (active.Count == 0) return true;
                var results = active.Select(r => Eval(r, scope));
                return Json.S(n, "logic") == "or" ? results.Any(x => x) : results.All(x => x);
            }
            return Rule(n, scope);
        }
    }
}

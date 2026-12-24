using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using Ksga.EmailTemplate.Engine;
using Microsoft.Crm.Sdk.Messages;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Organization;
using Microsoft.Xrm.Sdk.Messages;
using Microsoft.Xrm.Sdk.Metadata;
using Microsoft.Xrm.Sdk.Query;

namespace Ksga.EmailTemplate.Dataverse
{
    public sealed class DataLoader
    {
        private static readonly Regex Safe = new Regex("^[a-z_][a-z0-9_]*\\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex MissingAttribute = new Regex("Name = '([^']+)'", RegexOptions.CultureInvariant);

        private sealed class Meta
        {
            public string PrimaryId;
            public string PrimaryName;
        }

        private readonly IOrganizationService service;
        private readonly Dictionary<string, Meta> metas = new Dictionary<string, Meta>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, string> names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private RenderData data;

        public DataLoader(IOrganizationService service) { this.service = service; }

        private Meta MetaOf(string entity)
        {
            Meta m;
            if (metas.TryGetValue(entity, out m)) return m;
            var r = (RetrieveEntityResponse)service.Execute(new RetrieveEntityRequest { LogicalName = entity, EntityFilters = EntityFilters.Entity, RetrieveAsIfPublished = false });
            m = new Meta { PrimaryId = r.EntityMetadata.PrimaryIdAttribute, PrimaryName = r.EntityMetadata.PrimaryNameAttribute };
            metas[entity] = m;
            return m;
        }

        private static List<string> Valid(IEnumerable<string> names) => names.Where(n => n != null && Safe.IsMatch(n)).Select(n => n.ToLowerInvariant()).Distinct().ToList();

        private T WithColumns<T>(List<string> fields, string label, string prefix, Func<List<string>, T> run)
        {
            var list = new List<string>(fields);
            for (var i = 0; i < 12; i++)
            {
                try { return run(list); }
                catch (Exception e)
                {
                    var m = MissingAttribute.Match(e.Message ?? string.Empty);
                    var bad = m.Success ? list.FirstOrDefault(f => string.Equals(f, m.Groups[1].Value, StringComparison.OrdinalIgnoreCase)) : null;
                    if (bad == null) throw;
                    list.Remove(bad);
                    data.Missing.Add((prefix + "." + bad).ToLowerInvariant());
                    data.Warnings.Add(label + ": field '" + bad + "' does not exist in this table, it is ignored (empty value; filter rules that target it are ignored).");
                }
            }
            throw new InvalidPluginExecutionException("Too many invalid fields for " + label + ".");
        }

        private string NameOf(EntityReference er)
        {
            if (!string.IsNullOrEmpty(er.Name)) return er.Name;
            var key = er.LogicalName + ":" + er.Id;
            string n;
            if (names.TryGetValue(key, out n)) return n;
            try
            {
                var m = MetaOf(er.LogicalName);
                var rec = service.Retrieve(er.LogicalName, er.Id, new ColumnSet(m.PrimaryName));
                n = rec.GetAttributeValue<string>(m.PrimaryName);
            }
            catch (Exception) { n = null; }
            names[key] = n;
            return n;
        }

        private static string Iso(DateTime d)
        {
            var utc = d.Kind == DateTimeKind.Local ? d.ToUniversalTime() : DateTime.SpecifyKind(d, DateTimeKind.Utc);
            return utc.ToString("yyyy-MM-ddTHH:mm:ss'Z'", CultureInfo.InvariantCulture);
        }

        private Cell CellOf(Entity rec, string field)
        {
            object v;
            if (!rec.Attributes.TryGetValue(field, out v) || v == null) return new Cell(null);
            string formatted;
            rec.FormattedValues.TryGetValue(field, out formatted);
            var er = v as EntityReference;
            if (er != null) return new Cell(er.Id.ToString("D"), formatted ?? NameOf(er));
            var os = v as OptionSetValue;
            if (os != null) return new Cell((double)os.Value, formatted);
            var multi = v as OptionSetValueCollection;
            if (multi != null) return new Cell(string.Join(",", multi.Select(o => o.Value.ToString(CultureInfo.InvariantCulture))), formatted);
            var money = v as Money;
            if (money != null) return new Cell((double)money.Value, formatted);
            if (v is DateTime) return new Cell(Iso((DateTime)v), formatted);
            if (v is bool) return new Cell((bool)v, formatted);
            if (v is Guid) return new Cell(((Guid)v).ToString("D"), formatted);
            if (v is int) return new Cell((double)(int)v, formatted);
            if (v is long) return new Cell((double)(long)v, formatted);
            if (v is double) return new Cell((double)v, formatted);
            if (v is decimal) return new Cell((double)(decimal)v, formatted);
            return new Cell(Convert.ToString(v, CultureInfo.InvariantCulture), formatted);
        }

        private Entity ReadNode(string prefix, string entity, Guid id, IEnumerable<string> fields, IEnumerable<Dictionary<string, object>> links, params string[] extra)
        {
            var meta = MetaOf(entity);
            var fieldList = fields.ToList();
            var linkList = links.ToList();
            var select = Valid(new[] { meta.PrimaryId }.Concat(extra).Concat(fieldList).Concat(linkList.Select(l => Json.S(l, "via"))));
            var rec = WithColumns(select, entity, prefix, cols => service.Retrieve(entity, id, new ColumnSet(cols.ToArray())));
            foreach (var f in fieldList) data.Cells[(prefix + "." + f).ToLowerInvariant()] = CellOf(rec, f.ToLowerInvariant());
            foreach (var l in linkList)
            {
                var er = rec.GetAttributeValue<EntityReference>(Json.S(l, "via").ToLowerInvariant());
                if (er != null && er.LogicalName == Json.S(l, "target"))
                    ReadNode(Json.S(l, "alias"), er.LogicalName, er.Id, Json.Arr(Json.Get(l, "fields")).Select(Json.Str), Json.Objs(Json.Get(l, "links")));
            }
            return rec;
        }

        private sealed class Pair
        {
            public Entity Rec;
            public Row Row;
        }

        private void AttachLinks(List<Pair> pairs, List<Dictionary<string, object>> links, string label)
        {
            foreach (var l in links)
            {
                var via = Json.S(l, "via").ToLowerInvariant();
                var target = Json.S(l, "target");
                if (!Safe.IsMatch(target) || !Safe.IsMatch(via)) continue;
                var ids = pairs.Select(p => p.Rec.GetAttributeValue<EntityReference>(via)).Where(e => e != null && e.LogicalName == target).Select(e => e.Id).Distinct().ToList();
                if (ids.Count == 0) continue;
                var meta = MetaOf(target);
                var nested = Json.Objs(Json.Get(l, "links")).ToList();
                var alias = Json.S(l, "alias");
                var fields = Json.Arr(Json.Get(l, "fields")).Select(Json.Str).ToList();
                var select = Valid(new[] { meta.PrimaryId }.Concat(fields).Concat(nested.Select(n => Json.S(n, "via"))));
                var byId = new Dictionary<Guid, Entity>();
                for (var i = 0; i < ids.Count; i += 20)
                {
                    var chunk = ids.Skip(i).Take(20).Cast<object>().ToArray();
                    var found = WithColumns(select, label + " > " + (Json.Truthy(Json.Get(l, "label")) ? Json.S(l, "label") : alias), "row." + alias, cols =>
                    {
                        var q = new QueryExpression(target) { ColumnSet = new ColumnSet(cols.ToArray()) };
                        q.Criteria.AddCondition(meta.PrimaryId, ConditionOperator.In, chunk);
                        return service.RetrieveMultiple(q);
                    });
                    foreach (var rec in found.Entities) byId[rec.Id] = rec;
                }
                var next = new List<Pair>();
                foreach (var p in pairs)
                {
                    var er = p.Rec.GetAttributeValue<EntityReference>(via);
                    Entity rec;
                    if (er == null || er.LogicalName != target || !byId.TryGetValue(er.Id, out rec)) continue;
                    foreach (var f in fields) p.Row[("row." + alias + "." + f).ToLowerInvariant()] = CellOf(rec, f.ToLowerInvariant());
                    next.Add(new Pair { Rec = rec, Row = p.Row });
                }
                if (nested.Count > 0 && next.Count > 0) AttachLinks(next, nested, label);
            }
        }

        public RenderData Load(Dictionary<string, object> def, string entity, Guid id, Guid userId, IDictionary<string, string> paramIds)
        {
            data = new RenderData();
            var model = Json.Obj(Json.Get(def, "model"));
            var root = Json.Obj(Json.Get(model, "root"));
            var rootMeta = MetaOf(entity);
            var tableDefs = Json.Objs(Json.Get(model, "tables")).ToList();
            var parentVias = tableDefs.Select(t => Json.S(Json.Obj(Json.Get(t, "parent")), "via")).Where(v => v.Length > 0 && Safe.IsMatch(v)).Distinct().ToList();
            var rootRec = ReadNode("record", entity, id, Json.Arr(Json.Get(root, "fields")).Select(Json.Str), Json.Objs(Json.Get(root, "links")), new[] { rootMeta.PrimaryName }.Concat(parentVias).ToArray());

            foreach (var t in tableDefs)
            {
                var rel = Json.Obj(Json.Get(t, "relation")) ?? new Dictionary<string, object>();
                var relEntity = Json.S(rel, "entity");
                var relLookup = Json.S(rel, "lookup");
                var tableId = Json.S(t, "id").ToLowerInvariant();
                if (!Safe.IsMatch(relEntity) || !Safe.IsMatch(relLookup)) continue;
                var tableLabel = Json.Truthy(Json.Get(t, "label")) ? Json.S(t, "label") : Json.S(t, "id");
                var ownerId = id;
                var parent = Json.Obj(Json.Get(t, "parent"));
                if (parent != null)
                {
                    var via = Json.S(parent, "via");
                    var er = Safe.IsMatch(via) ? rootRec.GetAttributeValue<EntityReference>(via.ToLowerInvariant()) : null;
                    var target = Json.S(parent, "target");
                    if (er == null || (target.Length > 0 && er.LogicalName != target))
                    {
                        data.Warnings.Add("Table '" + tableLabel + "': the parent '" + via + "' is " + (er == null ? "empty" : "not a '" + target + "' record") + " for this record, the table stays empty.");
                        data.Tables[tableId] = new List<Row>();
                        continue;
                    }
                    ownerId = er.Id;
                }
                var meta = MetaOf(relEntity);
                var fields = Json.Arr(Json.Get(t, "fields")).Select(Json.Str).ToList();
                var rowLinks = Json.Objs(Json.Get(t, "links")).ToList();
                var select = Valid(new[] { meta.PrimaryId }.Concat(fields).Concat(rowLinks.Select(l => Json.S(l, "via"))));
                var result = WithColumns(select, "Table '" + tableLabel + "' (" + relEntity + ")", "row", cols =>
                {
                    var q = new QueryExpression(relEntity) { ColumnSet = new ColumnSet(cols.ToArray()), TopCount = 500 };
                    q.Criteria.AddCondition(relLookup.ToLowerInvariant(), ConditionOperator.Equal, ownerId);
                    return service.RetrieveMultiple(q);
                });
                var pairs = result.Entities.Select(rec =>
                {
                    var row = new Row();
                    foreach (var f in fields) row[("row." + f).ToLowerInvariant()] = CellOf(rec, f.ToLowerInvariant());
                    return new Pair { Rec = rec, Row = row };
                }).ToList();
                AttachLinks(pairs, rowLinks, "Table '" + tableLabel + "'");
                data.Tables[tableId] = pairs.Select(p => p.Row).ToList();
            }

            var userModel = Json.Obj(Json.Get(model, "user"));
            var user = ReadNode("user", "systemuser", userId, Json.Arr(Json.Get(userModel, "fields")).Select(Json.Str), Json.Objs(Json.Get(userModel, "links")), "fullname", "internalemailaddress");
            var fullName = user.GetAttributeValue<string>("fullname") ?? string.Empty;
            var email = user.GetAttributeValue<string>("internalemailaddress");
            data.Sender = string.IsNullOrEmpty(email) ? fullName : (fullName + " <" + email + ">").Trim();
            data.RecordName = rootRec.GetAttributeValue<string>(rootMeta.PrimaryName) ?? string.Empty;

            var usesUrl = UsesReference(def, "ctx.recordurl") || UsesReference(def, "ctx.orgurl");
            if (usesUrl)
            {
                var org = OrganizationUrl();
                if (org != null)
                {
                    data.Cells["ctx.recordurl"] = new Cell(org + "/main.aspx?etn=" + entity + "&id=" + id.ToString("D") + "&pagetype=entityrecord");
                    data.Cells["ctx.orgurl"] = new Cell(org);
                }
            }

            foreach (var prm in Json.Objs(Json.Get(model, "params")))
            {
                string pid;
                Guid pg;
                var key = Json.S(prm, "key");
                if (Json.S(prm, "type") != "lookup" || paramIds == null || !paramIds.TryGetValue(key, out pid) || !Guid.TryParse((pid ?? string.Empty).Trim('{', '}'), out pg) || !Safe.IsMatch(Json.S(prm, "lookupTable"))) continue;
                try
                {
                    var pMeta = MetaOf(Json.S(prm, "lookupTable"));
                    var rec = ReadNode("param." + key, Json.S(prm, "lookupTable"), pg, Json.Arr(Json.Get(prm, "fields")).Select(Json.Str), Json.Objs(Json.Get(prm, "links")), pMeta.PrimaryName);
                    data.Cells[("param." + key).ToLowerInvariant()] = new Cell(pg.ToString("D"), rec.GetAttributeValue<string>(pMeta.PrimaryName) ?? string.Empty);
                }
                catch (Exception e)
                {
                    data.Warnings.Add("Parameter '" + (Json.Truthy(Json.Get(prm, "label")) ? Json.S(prm, "label") : key) + "': " + e.Message);
                }
            }

            var wanted = Json.Objs(Json.Get(model, "env")).Select(e => Json.S(e, "name")).Where(n => n.Length > 0).ToList();
            if (wanted.Count > 0) LoadEnvironmentVariables(wanted);
            return data;
        }

        private static bool UsesReference(Dictionary<string, object> def, string reference)
        {
            var needle = reference.ToLowerInvariant();
            Func<object, bool> segs = s => Json.Objs(s).Any(x => Json.S(x, "ref").ToLowerInvariant() == needle);
            if (Json.Str(Json.Get(def, "body")).ToLowerInvariant().Contains("data-ref=\"" + needle + "\"")) return true;
            if (segs(Json.Get(def, "subject"))) return true;
            foreach (var k in new[] { "to", "cc", "bcc" }) if (segs(Json.Path(def, "recipients", k))) return true;
            var options = Json.Obj(Json.Get(def, "linkOptions"));
            if (options != null) foreach (var o in options.Values) if (segs(Json.Get(o, "text")) || segs(Json.Get(o, "href"))) return true;
            var conditions = Json.Obj(Json.Get(def, "conditions"));
            return conditions != null && Json.Str(Serialize(conditions)).ToLowerInvariant().Contains(needle);
        }

        private static string Serialize(object o)
        {
            var d = o as Dictionary<string, object>;
            if (d != null) return string.Concat(d.Select(kv => kv.Key + ":" + Serialize(kv.Value) + ";"));
            var l = o as List<object>;
            if (l != null) return string.Concat(l.Select(Serialize));
            return Json.Str(o);
        }

        private string OrganizationUrl()
        {
            try
            {
                var r = (RetrieveCurrentOrganizationResponse)service.Execute(new RetrieveCurrentOrganizationRequest { AccessType = EndpointAccessType.Default });
                string url;
                return r.Detail.Endpoints.TryGetValue(EndpointType.WebApplication, out url) ? url.TrimEnd('/') : null;
            }
            catch (Exception) { return null; }
        }

        private void LoadEnvironmentVariables(List<string> wanted)
        {
            var q = new QueryExpression("environmentvariabledefinition") { ColumnSet = new ColumnSet("schemaname", "defaultvalue") };
            q.Criteria.AddCondition("schemaname", ConditionOperator.In, wanted.Cast<object>().ToArray());
            var link = q.AddLink("environmentvariablevalue", "environmentvariabledefinitionid", "environmentvariabledefinitionid", JoinOperator.LeftOuter);
            link.Columns = new ColumnSet("value");
            link.EntityAlias = "v";
            var found = service.RetrieveMultiple(q).Entities;
            foreach (var name in wanted)
            {
                var rec = found.FirstOrDefault(e => string.Equals(e.GetAttributeValue<string>("schemaname"), name, StringComparison.OrdinalIgnoreCase));
                if (rec == null) { data.Warnings.Add("Environment variable not found: " + name); continue; }
                var aliased = rec.GetAttributeValue<AliasedValue>("v.value");
                var value = aliased != null ? Convert.ToString(aliased.Value, CultureInfo.InvariantCulture) : null;
                if (string.IsNullOrEmpty(value)) value = rec.GetAttributeValue<string>("defaultvalue") ?? string.Empty;
                data.Cells[("env." + name).ToLowerInvariant()] = new Cell(value, value);
            }
        }
    }
}

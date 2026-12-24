using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using Ksga.EmailTemplate.Engine;
using Microsoft.Crm.Sdk.Messages;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace Ksga.EmailTemplate.Dataverse
{
    public sealed class TemplateEmailService
    {
        private static readonly Regex Safe = new Regex("^[a-z_][a-z0-9_]*\\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private const int SubjectMax = 200;

        private readonly IOrganizationService service;
        private readonly ITracingService trace;

        public TemplateEmailService(IOrganizationService service, ITracingService trace)
        {
            this.service = service;
            this.trace = trace;
        }

        public Guid Run(Guid senderUserId, string entityName, Guid entityId, Guid templateId, bool send, string parametersJson, string extraTo = null, string extraCc = null, string extraBcc = null)
        {
            if (string.IsNullOrWhiteSpace(entityName) || !Safe.IsMatch(entityName.Trim())) throw new InvalidPluginExecutionException("EntityName must be the logical name of a table (for example 'contact').");
            entityName = entityName.Trim().ToLowerInvariant();
            if (entityId == Guid.Empty) throw new InvalidPluginExecutionException("EntityId is required.");
            if (templateId == Guid.Empty) throw new InvalidPluginExecutionException("TemplateId is required.");

            List<string> to, cc, bcc;
            try
            {
                to = Recipients.Parse(extraTo, "To");
                cc = Recipients.Parse(extraCc, "Cc");
                bcc = Recipients.Parse(extraBcc, "Bcc");
            }
            catch (FormatException e) { throw new InvalidPluginExecutionException(e.Message, e); }

            var def = LoadTemplate(templateId, entityName);
            var defs = LoadParameters(templateId, def);
            var values = ReadParameterValues(parametersJson, defs);
            var fmt = Fmt.From(def);

            var blockers = new List<string>();
            foreach (var p in defs) blockers.AddRange(ParamRules.Issues(p, values.ContainsKey(p.Key) ? values[p.Key] : null, fmt.TimeZone));
            if (blockers.Count > 0) throw new InvalidPluginExecutionException("Invalid parameters: " + string.Join(" ", blockers));

            var lookupIds = defs.Where(p => p.Type == "lookup" && values.ContainsKey(p.Key)).ToDictionary(p => p.Key, p => values[p.Key]);
            var data = new DataLoader(service).Load(def, entityName, entityId, senderUserId, lookupIds);
            ApplyParameters(data, defs, values, fmt.Culture);

            var message = Renderer.Render(def, data);
            foreach (var n in message.Notes) trace.Trace(n);
            var added = Recipients.Merge(message, to, cc, bcc);
            trace.Trace("Recipients added by the caller: " + added);
            if (send && message.To.Count + message.Cc.Count + message.Bcc.Count == 0) throw new InvalidPluginExecutionException("The email cannot be sent: it has no recipient (none from the template for this record, none given in To, Cc or Bcc).");

            var id = CreateEmail(senderUserId, entityName, entityId, message);
            if (send)
            {
                try
                {
                    service.Execute(new SendEmailRequest { EmailId = id, IssueSend = true, TrackingToken = string.Empty });
                }
                catch (Exception e)
                {
                    throw new InvalidPluginExecutionException("The email " + id.ToString("D") + " was created as a draft but could not be sent: " + e.Message, e);
                }
            }
            return id;
        }

        private Dictionary<string, object> LoadTemplate(Guid templateId, string entityName)
        {
            Entity t;
            try { t = service.Retrieve("ksga_emailtemplate", templateId, new ColumnSet("ksga_name", "ksga_entityname", "ksga_jsontemplate", "statecode")); }
            catch (Exception e) { throw new InvalidPluginExecutionException("Email template " + templateId.ToString("D") + " not found or not readable: " + e.Message, e); }
            var name = t.GetAttributeValue<string>("ksga_name") ?? templateId.ToString("D");
            if (t.GetAttributeValue<OptionSetValue>("statecode")?.Value != 0) throw new InvalidPluginExecutionException("Email template '" + name + "' is inactive.");
            var target = (t.GetAttributeValue<string>("ksga_entityname") ?? string.Empty).Trim();
            if (!string.Equals(target, entityName, StringComparison.OrdinalIgnoreCase)) throw new InvalidPluginExecutionException("Email template '" + name + "' is made for the table '" + target + "', not '" + entityName + "'.");
            var json = t.GetAttributeValue<string>("ksga_jsontemplate");
            if (string.IsNullOrWhiteSpace(json)) throw new InvalidPluginExecutionException("Email template '" + name + "' has no content.");
            try
            {
                var def = Json.Obj(Json.Parse(json));
                if (def == null) throw new FormatException("The document is not an object.");
                return def;
            }
            catch (FormatException e) { throw new InvalidPluginExecutionException("Email template '" + name + "' has an invalid document: " + e.Message, e); }
        }

        private List<ParamDef> LoadParameters(Guid templateId, Dictionary<string, object> def)
        {
            var q = new QueryExpression("ksga_emailtemplateparameter")
            {
                ColumnSet = new ColumnSet("ksga_name", "ksga_key", "ksga_type", "ksga_required", "ksga_choices", "ksga_lookuptable", "ksga_min", "ksga_max", "ksga_withtime", "ksga_datepolicy", "ksga_sortorder"),
            };
            q.Criteria.AddCondition("ksga_templateid", ConditionOperator.Equal, templateId);
            q.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            q.AddOrder("ksga_sortorder", OrderType.Ascending);
            q.AddOrder("ksga_name", OrderType.Ascending);
            var snapshots = Json.Objs(Json.Path(def, "model", "params")).ToList();
            var list = new List<ParamDef>();
            foreach (var x in service.RetrieveMultiple(q).Entities)
            {
                var key = x.GetAttributeValue<string>("ksga_key");
                if (string.IsNullOrEmpty(key)) continue;
                var p = new ParamDef
                {
                    Key = key,
                    Label = !string.IsNullOrEmpty(x.GetAttributeValue<string>("ksga_name")) ? x.GetAttributeValue<string>("ksga_name") : key,
                    Type = ParamDef.TypeOf(x.GetAttributeValue<OptionSetValue>("ksga_type")?.Value),
                    Required = x.GetAttributeValue<bool>("ksga_required"),
                };
                if (p.Type == "choice" || p.Type == "choices") p.Choices = ParamDef.ParseChoices(x.GetAttributeValue<string>("ksga_choices"));
                if (p.IsNumber)
                {
                    if (x.Contains("ksga_min") && x["ksga_min"] != null) p.Min = Convert.ToDouble(x["ksga_min"], CultureInfo.InvariantCulture);
                    if (x.Contains("ksga_max") && x["ksga_max"] != null) p.Max = Convert.ToDouble(x["ksga_max"], CultureInfo.InvariantCulture);
                }
                if (p.Type == "date")
                {
                    p.WithTime = x.GetAttributeValue<bool>("ksga_withtime");
                    p.DatePolicy = ParamDef.PolicyOf(x.GetAttributeValue<OptionSetValue>("ksga_datepolicy")?.Value);
                }
                if (p.Type == "lookup")
                {
                    p.LookupTable = x.GetAttributeValue<string>("ksga_lookuptable");
                    var snap = snapshots.FirstOrDefault(s => Json.S(s, "key") == key);
                    if (snap != null)
                    {
                        p.Fields = Json.Arr(Json.Get(snap, "fields")).Select(Json.Str).ToList();
                        p.Links = Json.Objs(Json.Get(snap, "links")).ToList();
                    }
                }
                list.Add(p);
            }
            if (def.ContainsKey("model"))
            {
                var model = Json.Obj(def["model"]);
                var rebuilt = new List<object>();
                foreach (var p in list.Where(x => x.Type == "lookup" && Safe.IsMatch(x.LookupTable ?? string.Empty)))
                {
                    var o = new Dictionary<string, object>
                    {
                        { "key", p.Key }, { "label", p.Label }, { "type", "lookup" }, { "lookupTable", p.LookupTable },
                        { "fields", p.Fields.Cast<object>().ToList() }, { "links", p.Links.Cast<object>().ToList() },
                    };
                    rebuilt.Add(o);
                }
                model["params"] = rebuilt;
            }
            return list;
        }

        private static Dictionary<string, string> ReadParameterValues(string parametersJson, List<ParamDef> defs)
        {
            var values = new Dictionary<string, string>(StringComparer.Ordinal);
            if (string.IsNullOrWhiteSpace(parametersJson)) return values;
            Dictionary<string, object> obj;
            try { obj = Json.Obj(Json.Parse(parametersJson)); }
            catch (FormatException e) { throw new InvalidPluginExecutionException("Parameters is not valid JSON: " + e.Message, e); }
            if (obj == null) throw new InvalidPluginExecutionException("Parameters must be a JSON object, for example {\"discount\":\"10\"}.");
            foreach (var kv in obj)
            {
                var p = defs.FirstOrDefault(d => string.Equals(d.Key, kv.Key, StringComparison.OrdinalIgnoreCase));
                if (p == null) throw new InvalidPluginExecutionException("Unknown parameter '" + kv.Key + "'. Defined: " + (defs.Count == 0 ? "(none)" : string.Join(", ", defs.Select(d => d.Key))) + ".");
                var list = kv.Value as List<object>;
                values[p.Key] = list != null ? string.Join(";", list.Select(Json.Str)) : Json.Str(kv.Value);
            }
            return values;
        }

        private static void ApplyParameters(RenderData data, List<ParamDef> defs, Dictionary<string, string> values, string culture)
        {
            foreach (var p in defs)
            {
                string v;
                values.TryGetValue(p.Key, out v);
                var key = ("param." + p.Key).ToLowerInvariant();
                if (p.Type == "lookup")
                {
                    if (string.IsNullOrWhiteSpace(v)) foreach (var k in data.Cells.Keys.Where(k => k == key || k.StartsWith(key + ".", StringComparison.Ordinal)).ToList()) data.Cells.Remove(k);
                    continue;
                }
                var cell = ParamRules.ToCell(p, v, culture);
                if (cell != null) data.Cells[key] = cell; else data.Cells.Remove(key);
            }
        }

        private Guid CreateEmail(Guid senderUserId, string entityName, Guid entityId, Rendered message)
        {
            var from = Party(new EntityReference("systemuser", senderUserId), 1, null);
            var email = new Entity("email")
            {
                ["subject"] = message.Subject.Length > SubjectMax ? message.Subject.Substring(0, SubjectMax) : message.Subject,
                ["description"] = message.Html,
                ["directioncode"] = true,
                ["regardingobjectid"] = new EntityReference(entityName, entityId),
                ["from"] = new EntityCollection(new List<Entity> { from }),
            };
            var found = new Dictionary<string, EntityReference>(StringComparer.OrdinalIgnoreCase);
            foreach (var a in message.To.Concat(message.Cc).Concat(message.Bcc).Distinct(StringComparer.OrdinalIgnoreCase)) found[a] = ResolveParty(a);
            Action<string, int, List<string>> add = (attr, mask, list) =>
            {
                if (list.Count > 0) email[attr] = new EntityCollection(list.Select(a => Party(found[a], mask, a)).ToList());
            };
            add("to", 2, message.To);
            add("cc", 3, message.Cc);
            add("bcc", 4, message.Bcc);
            return service.Create(email);
        }

        private static Entity Party(EntityReference party, int mask, string address)
        {
            var p = new Entity("activityparty") { ["participationtypemask"] = new OptionSetValue(mask) };
            if (party != null) p["partyid"] = party;
            if (address != null) p["addressused"] = address;
            return p;
        }

        private EntityReference ResolveParty(string address)
        {
            var tries = new[]
            {
                new[] { "contact", "emailaddress1" },
                new[] { "systemuser", "internalemailaddress" },
                new[] { "lead", "emailaddress1" },
                new[] { "account", "emailaddress1" },
            };
            foreach (var t in tries)
            {
                try
                {
                    var q = new QueryExpression(t[0]) { ColumnSet = new ColumnSet(false), TopCount = 1 };
                    q.Criteria.AddCondition(t[1], ConditionOperator.Equal, address);
                    var hit = service.RetrieveMultiple(q).Entities.FirstOrDefault();
                    if (hit != null) return new EntityReference(t[0], hit.Id);
                }
                catch (Exception) { }
            }
            return null;
        }
    }
}

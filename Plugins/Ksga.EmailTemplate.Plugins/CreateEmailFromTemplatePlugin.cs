using System;
using Ksga.EmailTemplate.Dataverse;
using Microsoft.Xrm.Sdk;

namespace Ksga.EmailTemplate
{
    public sealed class CreateEmailFromTemplatePlugin : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var trace = (ITracingService)serviceProvider.GetService(typeof(ITracingService));
            try
            {
                var input = context.InputParameters;
                var service = factory.CreateOrganizationService(context.UserId);
                var sender = context.InitiatingUserId != Guid.Empty ? context.InitiatingUserId : context.UserId;
                var emailId = new TemplateEmailService(service, trace).Run(
                    sender,
                    Text(input, "EntityName"),
                    Id(input, "EntityId"),
                    Id(input, "TemplateId"),
                    input.Contains("Send") && input["Send"] is bool && (bool)input["Send"],
                    Text(input, "Parameters"),
                    Text(input, "To"),
                    Text(input, "Cc"),
                    Text(input, "Bcc"));
                context.OutputParameters["EmailId"] = emailId;
            }
            catch (InvalidPluginExecutionException)
            {
                throw;
            }
            catch (Exception e)
            {
                trace.Trace(e.ToString());
                throw new InvalidPluginExecutionException("ksga_CreateEmailFromTemplate failed: " + e.Message, e);
            }
        }

        private static string Text(ParameterCollection p, string name) => p.Contains(name) ? p[name] as string : null;

        private static Guid Id(ParameterCollection p, string name)
        {
            if (!p.Contains(name) || p[name] == null) return Guid.Empty;
            if (p[name] is Guid) return (Guid)p[name];
            Guid g;
            return Guid.TryParse(Convert.ToString(p[name]), out g) ? g : Guid.Empty;
        }
    }
}

using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace Ksga.EmailTemplate.Engine
{
    public static class Recipients
    {
        private static readonly Regex Address = new Regex("^[^@\\s<>;,]+@[^@\\s<>;,]+\\z", RegexOptions.CultureInvariant);

        public static List<string> Parse(string text, string field)
        {
            var list = new List<string>();
            foreach (var part in (text ?? string.Empty).Split(new[] { ';', ',', '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var a = part.Trim();
                if (a.Length == 0) continue;
                if (!Address.IsMatch(a)) throw new FormatException(field + ": '" + a + "' is not a valid email address.");
                if (!list.Contains(a, StringComparer.OrdinalIgnoreCase)) list.Add(a);
            }
            return list;
        }

        public static int Merge(Rendered message, IEnumerable<string> to, IEnumerable<string> cc, IEnumerable<string> bcc)
        {
            var known = new HashSet<string>(message.To.Concat(message.Cc).Concat(message.Bcc), StringComparer.OrdinalIgnoreCase);
            var added = 0;
            Action<List<string>, IEnumerable<string>> add = (target, extra) =>
            {
                foreach (var a in extra)
                {
                    if (!known.Add(a)) continue;
                    target.Add(a);
                    added++;
                }
            };
            add(message.To, to);
            add(message.Cc, cc);
            add(message.Bcc, bcc);
            return added;
        }
    }
}

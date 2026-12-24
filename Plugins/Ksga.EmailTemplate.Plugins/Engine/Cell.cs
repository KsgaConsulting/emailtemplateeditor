using System.Collections.Generic;

namespace Ksga.EmailTemplate.Engine
{
    public sealed class Cell
    {
        public Cell(object raw, string text = null) { Raw = raw; Text = text; }

        public object Raw { get; }

        public string Text { get; }
    }

    public sealed class Row : Dictionary<string, Cell>
    {
        public Row() : base(System.StringComparer.Ordinal) { }
    }

    public sealed class RenderData
    {
        public Dictionary<string, Cell> Cells { get; } = new Dictionary<string, Cell>(System.StringComparer.Ordinal);

        public Dictionary<string, List<Row>> Tables { get; } = new Dictionary<string, List<Row>>(System.StringComparer.Ordinal);

        public string Sender { get; set; } = string.Empty;

        public string RecordName { get; set; } = string.Empty;

        public List<string> Warnings { get; } = new List<string>();

        public HashSet<string> Missing { get; } = new HashSet<string>(System.StringComparer.Ordinal);
    }

    public sealed class Rendered
    {
        public string From { get; set; } = string.Empty;

        public List<string> To { get; set; } = new List<string>();

        public List<string> Cc { get; set; } = new List<string>();

        public List<string> Bcc { get; set; } = new List<string>();

        public string Subject { get; set; } = string.Empty;

        public string Html { get; set; } = string.Empty;

        public List<string> Notes { get; set; } = new List<string>();
    }
}

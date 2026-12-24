const OUTLOOK_COMPOSE = 'https://outlook.office.com/mail/deeplink/compose';

const BLOCKS = new Set(['P', 'DIV', 'TR', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'TABLE', 'UL', 'OL', 'HR']);

export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, head').forEach((n) => n.remove());
  let out = '';
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent ?? '').replace(/\s+/g, ' ');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName;
    if (tag === 'BR') {
      out += '\n';
      return;
    }
    if (tag === 'LI') out += '\n- ';
    else if (BLOCKS.has(tag)) out += '\n';
    for (const child of Array.from(el.childNodes)) walk(child);
    if (tag === 'TD' || tag === 'TH') out += '\t';
    else if (tag === 'A') {
      const href = el.getAttribute('href') ?? '';
      const text = (el.textContent ?? '').trim();
      if (/^https?:/i.test(href) && href !== text) out += ` (${href})`;
    } else if (BLOCKS.has(tag) && tag !== 'LI' && tag !== 'TR') out += '\n';
  };
  walk(doc.body);
  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface LinkMessage {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  html: string;
}

export function outlookComposeUrl(m: LinkMessage): string {
  const parts: string[] = [];
  const list = (key: string, v: string[]): void => {
    if (v.length) parts.push(`${key}=${v.map((a) => encodeURIComponent(a)).join(';')}`);
  };
  list('to', m.to);
  list('cc', m.cc);
  list('bcc', m.bcc);
  if (m.subject) parts.push(`subject=${encodeURIComponent(m.subject)}`);
  const body = htmlToText(m.html);
  if (body) parts.push(`body=${encodeURIComponent(body)}`);
  return `${OUTLOOK_COMPOSE}?${parts.join('&')}`;
}

import { writeFileSync } from 'node:fs';

const STATUS = process.env.KSGA_STATUS || 'draft';


const FIELD_LABELS = {
  contact: { firstname: 'Prénom', lastname: 'Nom', fullname: 'Nom complet', emailaddress1: 'E-mail', telephone1: 'Téléphone', mobilephone: 'Mobile', jobtitle: 'Fonction', address1_city: 'Ville' },
  account: { name: 'Nom du compte', emailaddress1: 'E-mail', telephone1: 'Téléphone', websiteurl: 'Site web', address1_city: 'Ville', address1_line1: 'Adresse', address1_postalcode: 'Code postal', numberofemployees: 'Effectif', revenue: 'Chiffre d’affaires' },
  opportunity: { name: 'Sujet', estimatedvalue: 'Montant estimé', estimatedclosedate: 'Date de clôture estimée', closeprobability: 'Probabilité', description: 'Description', customerneed: 'Besoin du client', proposedsolution: 'Solution proposée' },
  systemuser: { fullname: 'Nom complet', internalemailaddress: 'E-mail', title: 'Fonction', mobilephone: 'Mobile' },
};

const LINKS = {
  compteDuContact: { alias: 'compte', label: 'Compte', via: 'parentcustomerid', target: 'account' },
  contactPrincipal: { alias: 'principal', label: 'Contact principal', via: 'primarycontactid', target: 'contact' },
  compteOpp: { alias: 'compte', label: 'Compte', via: 'parentaccountid', target: 'account' },
  contactOpp: { alias: 'contact', label: 'Contact', via: 'parentcontactid', target: 'contact' },
  proprietaire: { alias: 'proprietaire', label: 'Propriétaire', via: 'ownerid', target: 'systemuser' },
};

const REL = {
  oppDuCompte: { entity: 'opportunity', lookup: 'parentaccountid', relationshipName: 'opportunity_parent_account' },
  oppDuContact: { entity: 'opportunity', lookup: 'parentcontactid', relationshipName: 'opportunity_parent_contact' },
  contactsDuCompte: { entity: 'contact', lookup: 'parentcustomerid', relationshipName: 'contact_customer_accounts' },
  tachesCompte: { entity: 'task', lookup: 'regardingobjectid', relationshipName: 'Account_Tasks' },
  tachesContact: { entity: 'task', lookup: 'regardingobjectid', relationshipName: 'Contact_Tasks' },
  tachesOpp: { entity: 'task', lookup: 'regardingobjectid', relationshipName: 'Opportunity_Tasks' },
  casCompte: { entity: 'incident', lookup: 'customerid', relationshipName: 'incident_customer_accounts' },
  casContact: { entity: 'incident', lookup: 'customerid', relationshipName: 'incident_customer_contacts' },
  lignesOpp: { entity: 'opportunityproduct', lookup: 'opportunityid', relationshipName: 'opportunity_products' },
  devisOpp: { entity: 'quote', lookup: 'opportunityid', relationshipName: 'opportunity_quotes' },
};

const BLUE = '#2748c9', NAVY = '#1b2030', GREEN = '#1f7a4d', RED = '#c0392b', ORANGE = '#e08a00', PURPLE = '#6b3fa0', GRAY = '#7b8499';
const TBL = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
const NOBORDER = 'data-borders="none|solid|1|#cfd5e3"';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');


function make({ name, entity, categories, links = [], subject, to, cc = [], description, build, params = [], mode = 'check' }) {
  const used = new Set();
  const tagOptions = {};
  const linkOptions = {};
  const conditions = {};
  const tables = [];
  let tagN = 0, linkN = 0, condN = 0;
  const use = (ref) => { if (ref) used.add(ref); return ref; };
  const prefixEntity = (prefix) => (prefix === 'record' ? entity : prefix === 'user' ? 'systemuser' : links.find((l) => l.alias === prefix)?.target);
  const labelOf = (ref) => {
    const [prefix, field, sub] = ref.split('.');
    if (prefix === 'param') {
      const p = params.find((x) => x.key === field);
      return sub ? `${p?.label ?? field} › ${FIELD_LABELS[p?.lookupTable]?.[sub] ?? sub}` : (p?.label ?? field);
    }
    if (prefix === 'ctx') return { recordUrl: 'Lien vers l’enregistrement', orgUrl: 'Adresse de l’organisation', today: 'Date du jour' }[field] ?? ref;
    const base = FIELD_LABELS[prefixEntity(prefix)]?.[field] ?? field;
    if (prefix === 'record') return base;
    if (prefix === 'user') return `Utilisateur › ${base}`;
    return `${links.find((l) => l.alias === prefix)?.label} › ${base}`;
  };

  const h = {
    t(ref, opts = {}) {
      use(ref);
      const id = `t${++tagN}`;
      const o = {};
      if (opts.fmt === 'money') o.format = { kind: 'money', currency: 'EUR', decimals: 0 };
      else if (opts.fmt === 'date') o.format = { kind: 'date', pattern: 'dd/MM/yyyy' };
      else if (opts.fmt === 'number') o.format = { kind: 'number', decimals: 0 };
      else if (opts.fmt === 'decimal') o.format = { kind: 'number', decimals: 1 };
      else if (opts.fmt === 'datetime') o.format = { kind: 'datetime', pattern: 'dd/MM/yyyy HH:mm' };
      if (opts.ifEmpty !== undefined) o.ifEmpty = opts.ifEmpty;
      if (Object.keys(o).length) tagOptions[id] = o;
      const tag = `<span data-ksga="tag" data-id="${id}" data-ref="${esc(ref)}">${esc(labelOf(ref))}</span>`;
      return opts.bold ? `<span style="font-weight: 700;">${tag}</span>` : tag;
    },

    btn(text, href, { bg = BLUE, align = 'left', inline = false, size = 'md' } = {}) {
      const segs = (arr) => arr.map((x) => (x.startsWith('@') ? { kind: 'tag', ref: use(x.slice(1)) } : { kind: 'text', value: x }));
      const id = `l${++linkN}`;
      const color = '#ffffff';
      linkOptions[id] = { text: segs(text), href: segs(href), newTab: true, asButton: true, buttonStyle: { bg, color, radius: 6, size, full: false, align } };
      const label = text.map((x) => (x.startsWith('@') ? labelOf(x.slice(1)) : x)).join('');
      const pad = size === 'sm' ? '6px 12px' : '10px 20px';
      const fs = size === 'sm' ? '13px' : '15px';
      const alignAttr = align === 'left' ? '' : ` align="${align}"`;
      return (
        `<table data-btn="1" ${TBL}${alignAttr} style="border-collapse:separate"><tbody><tr>` +
        `<td align="center" bgcolor="${bg}" style="background-color:${bg};border-radius:6px;padding:${pad};text-align:center">` +
        `<a data-ksga="link" data-id="${id}" style="color:${color};font-size:${fs};font-weight:600;text-decoration:none;display:inline-block">${esc(label)}</a>` +
        `</td></tr></tbody></table>${inline ? '' : '<p><br></p>'}`
      );
    },

    cond(rules, thenHtml, { elseif = [], otherwise = '', logic = 'and' } = {}) {
      const reg = (rs, lg = 'and') => {
        const id = `c${++condN}`;
        rs.forEach((r) => use(r.ref));
        conditions[id] = { scope: 'record', logic: lg, rules: rs };
        return id;
      };
      const id = reg(rules, logic);
      let html = `<div data-ksga="if" data-cond="${id}"><div data-ksga-part="then">${thenHtml}</div>`;
      for (const e of elseif) html += `<div data-ksga-part="elseif" data-cond="${reg(e.rules, e.logic)}">${e.html}</div>`;
      html += `<div data-ksga-part="else">${otherwise || '<p><br></p>'}</div></div><p><br></p>`;
      return html;
    },

    table({ id, label, relation, columns, filter, sort, group, grandTotal, limit = 25, empty = 'Aucun élément.', accent = BLUE, band = '#eef3ff', rows = 'alternate' }) {
      const fields = [...new Set(columns.map((c) => c.ref.replace(/^row\./, '')))];
      if (filter) filter.rules.forEach((r) => { const f = r.ref.replace(/^row\./, ''); if (!fields.includes(f)) fields.push(f); });
      if (group && !fields.includes(group.ref.replace(/^row\./, ''))) fields.push(group.ref.replace(/^row\./, ''));
      tables.push({
        id, label, relation, fields, columns,
        ...(filter ? { filter } : {}),
        ...(sort ? { sort } : {}),
        ...(group ? { groupBy: group } : {}),
        ...(grandTotal ? { grandTotal } : {}),
        limit,
        emptyBehavior: { mode: 'text', text: empty },
        style: { template: 'grid-blue', accent, rows, rowColors: ['#FFFFFF', band], coloredHeader: true, borders: true, boldFirstColumn: false },
      });
      return `<div data-ksga="table" data-table="${id}"></div><p><br></p>`;
    },

    stable({ head, rows, widths = [], accent = BLUE, align = [] }) {
      const td = (html, r, c, isHead) => {
        const w = widths[c] ? `width:${widths[c]};` : '';
        const al = align[c] ? `text-align:${align[c]};` : '';
        if (isHead) return `<td bgcolor="${accent}" data-lk="h" style="padding:8px 12px;vertical-align:top;border:1px solid #dfe3eb;background-color:${accent};color:#ffffff;font-weight:600;${w}${al}">${html}</td>`;
        const z = r % 2 === 1;
        return `<td${z ? ' bgcolor="#f4f6fb" data-lk="z"' : ''} style="padding:8px 12px;vertical-align:top;border:1px solid #dfe3eb;${z ? 'background-color:#f4f6fb;' : ''}${w}${al}">${html}</td>`;
      };
      const body = rows.map((row, r) => `<tr>${row.map((c, i) => td(c, r, i, false)).join('')}</tr>`).join('');
      return `<table ${TBL} data-borders="all|solid|1|#dfe3eb" data-look="1|1|${accent}|8|1" style="border-collapse:collapse;width:100%"><tbody><tr>${head.map((c, i) => td(c, 0, i, true)).join('')}</tr>${body}</tbody></table><p><br></p>`;
    },

    hero(sub, title, color = BLUE) {
      return `<table ${TBL} ${NOBORDER} style="border-collapse:collapse;width:100%"><tbody><tr><td bgcolor="${color}" style="background-color:${color};padding:22px 26px;color:#ffffff"><p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#ffffff">${sub}</p><p style="margin:6px 0 0;font-size:26px;font-weight:700;line-height:1.2;color:#ffffff">${title}</p></td></tr></tbody></table><p><br></p>`;
    },

    kpis(items) {
      const w = Math.floor(100 / items.length);
      const cells = items.map((i) => `<td bgcolor="#f4f6fb" style="width:${w}%;background-color:#f4f6fb;border-top:3px solid ${i.color || BLUE};padding:12px 14px;vertical-align:top"><p style="margin:0;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#7b8499">${i.label}</p><p style="margin:4px 0 0;font-size:22px;font-weight:700;color:${i.color || NAVY}">${i.html}</p></td>`).join('');
      return `<table role="presentation" cellpadding="0" cellspacing="8" border="0" ${NOBORDER} style="border-collapse:separate;width:100%"><tbody><tr>${cells}</tr></tbody></table><p><br></p>`;
    },

    cols(cells, widths) {
      const tds = cells.map((c, i) => `<td style="width:${widths ? widths[i] : Math.floor(100 / cells.length)}%;padding:0 10px;vertical-align:top">${c}</td>`).join('');
      return `<table ${TBL} ${NOBORDER} style="border-collapse:collapse;width:100%"><tbody><tr>${tds}</tr></tbody></table><p><br></p>`;
    },

    steps(list, color = BLUE) {
      return h.cols(list.map((s, i) => `<p style="margin:0;font-size:30px;font-weight:700;color:${color}">${i + 1}</p><p style="margin:0;font-weight:600">${s[0]}</p><p style="margin:4px 0 0;font-size:13px;color:#5b6478">${s[1]}</p>`));
    },

    banner: (text, c1 = BLUE, c2 = PURPLE) => `<p style="text-align: center;"><img src="@@BANNER:${text}|${c1}|${c2}@@" width="600" height="140" alt="${esc(text)}" style="max-width:100%;height:auto"></p>`,

    bg(html, color = '#eef3ff', w = 640, pad = 20) {
      const cfg = esc(JSON.stringify({ color, opacity: 100, w, h: 0, size: 'cover', repeat: false, pos: 'center', pad }));
      return `<table data-bg="${cfg}" ${TBL} width="${w}" align="center" bgcolor="${color}" style="border-collapse:collapse;width:${w}px;max-width:100%;background-color:${color}"><tbody><tr><td valign="top" bgcolor="${color}" style="background-color:${color};padding:${pad}px;vertical-align:top">${html}</td></tr></tbody></table>`;
    },

    sign() { return `<p>Cordialement,<br>${h.t('user.fullname', { bold: true })}<br>${h.t('user.title', { ifEmpty: '' })}</p>`; },
    foot(text) { return `<hr style="border:0;border-top:1px solid #cfd5e3;margin:12px 0"><p style="font-size: 11px; color: #7b8499; line-height: 1.4;">${text}</p>`; },
    title: (t) => `<p style="font-size: 22px; font-weight: 700; color: ${NAVY}; line-height: 1.25; margin-bottom: 12px;">${t}</p>`,
    sub: (t, color = BLUE) => `<p style="font-size: 18px; font-weight: 600; color: ${color}; line-height: 1.35; margin-bottom: 8px;">${t}</p>`,
    note(t, tone = 'info') {
      const c = { info: ['#eef3ff', BLUE], ok: ['#e1f4e8', GREEN], warn: ['#fff8e8', '#e3b54f'], danger: ['#fdeceb', RED] }[tone];
      return `<p style="background-color: ${c[0]}; border-left: 4px solid ${c[1]}; padding: 8px 12px; border-radius: 4px;">${t}</p>`;
    },
  };

  const seg = (parts) => parts.map((x) => (x.startsWith('@') ? { kind: 'tag', ref: use(x.slice(1)) } : { kind: 'text', value: x }));
  const subjectSegs = seg(subject);
  const toSegs = to.map((r) => ({ kind: 'tag', ref: use(r) }));
  const ccSegs = cc.map((r) => ({ kind: 'tag', ref: use(r) }));
  const body = build(h);

  const root = { fields: [], links: [] };
  const user = { fields: [] };
  const modelParams = params.map((p) => {
    const { hint, ...snap } = p;
    return JSON.parse(JSON.stringify(snap));
  });
  for (const ref of used) {
    const [prefix, field, sub] = ref.split('.');
    if (prefix === 'ctx') continue;
    if (prefix === 'param') {
      const mp = modelParams.find((x) => x.key === field);
      if (mp && sub) { mp.fields = mp.fields ?? []; if (!mp.fields.includes(sub)) mp.fields.push(sub); }
      continue;
    }
    if (prefix === 'record') { if (!root.fields.includes(field)) root.fields.push(field); }
    else if (prefix === 'user') { if (!user.fields.includes(field)) user.fields.push(field); }
    else {
      const l = links.find((x) => x.alias === prefix);
      let node = root.links.find((x) => x.alias === prefix);
      if (!node) { node = { alias: l.alias, label: l.label, via: l.via, target: l.target, fields: [] }; root.links.push(node); }
      if (!node.fields.includes(field)) node.fields.push(field);
    }
  }
  if (!root.links.length) delete root.links;
  const labels = {};
  for (const ref of used) if (!ref.startsWith('ctx.')) labels[ref] = labelOf(ref);

  const def = {
    schemaVersion: 1, description, language: 1036, status: STATUS, labels,
    settings: { onNoRecipient: 'createDraft', createMode: 'draft', setRegarding: true, format: { culture: 'fr-FR', timeZone: 'Europe/Paris', date: 'dd/MM/yyyy', dateTime: 'dd/MM/yyyy HH:mm' } },
    recipients: { from: { type: 'currentUser' }, to: toSegs, cc: ccSegs, bcc: [] },
    model: { root, user, ...(modelParams.length ? { params: modelParams } : {}), ...(tables.length ? { tables } : {}) },
    subject: subjectSegs, body,
    ...(Object.keys(conditions).length ? { conditions } : {}),
    ...(Object.keys(tagOptions).length ? { tagOptions } : {}),
    ...(Object.keys(linkOptions).length ? { linkOptions } : {}),
  };
  return { name, entity, categories, mode, description, params, json: JSON.stringify(def) };
}


const col = (ref, header, extra = {}) => ({ ref, header, ...extra });
const money = { align: 'right', format: { kind: 'money', currency: 'EUR', decimals: 0 } };
const date = { format: { kind: 'date', pattern: 'dd/MM/yyyy' } };
const num = { align: 'right', format: { kind: 'number', decimals: 0 } };
const open = { logic: 'and', rules: [{ ref: 'row.statecode', op: 'eq', value: 0 }] };
const has = (table) => ({ table, op: 'hasRows' });
const none = (table) => ({ table, op: 'noRows' });
const mailto = (subjectText) => ['mailto:', '@user.internalemailaddress', `?subject=${encodeURIComponent(subjectText)}`];
const mailtoWith = (before, ref) => ['mailto:', '@user.internalemailaddress', `?subject=${encodeURIComponent(before)}`, '@' + ref];

const tOppsCompte = (h, id = 'oppscompte') => h.table({
  id, label: 'Opportunités du compte', relation: REL.oppDuCompte,
  columns: [col('row.name', 'Projet'), col('row.estimatedvalue', 'Montant estimé', money), col('row.estimatedclosedate', 'Échéance', date), col('row.closeprobability', 'Probabilité (%)', num)],
  group: { ref: 'row.statuscode', subtotal: ['row.estimatedvalue'] }, sort: [{ ref: 'row.estimatedclosedate', dir: 'asc' }], grandTotal: ['row.estimatedvalue'], rows: 'byGroup', empty: 'Aucune opportunité pour ce compte.',
});
const tContacts = (h, id = 'contactscompte') => h.table({
  id, label: 'Contacts du compte', relation: REL.contactsDuCompte,
  columns: [col('row.fullname', 'Nom'), col('row.jobtitle', 'Fonction'), col('row.emailaddress1', 'E-mail'), col('row.telephone1', 'Téléphone')],
  sort: [{ ref: 'row.fullname', dir: 'asc' }], accent: GREEN, band: '#eaf6ef', empty: 'Aucun contact rattaché.',
});
const tCas = (h, relation, id) => h.table({
  id, label: 'Demandes de support ouvertes', relation,
  columns: [col('row.ticketnumber', 'N°'), col('row.title', 'Objet'), col('row.createdon', 'Ouverte le', date), col('row.statuscode', 'Statut')],
  group: { ref: 'row.prioritycode' }, filter: open, sort: [{ ref: 'row.createdon', dir: 'desc' }], accent: RED, band: '#fdeceb', rows: 'byGroup', empty: 'Aucune demande ouverte.',
});
const tTaches = (h, relation, id) => h.table({
  id, label: 'Tâches ouvertes', relation,
  columns: [col('row.subject', 'Tâche'), col('row.scheduledend', 'Échéance', date), col('row.prioritycode', 'Priorité'), col('row.statuscode', 'Statut')],
  filter: open, sort: [{ ref: 'row.scheduledend', dir: 'asc' }], accent: ORANGE, band: '#fff1e0', empty: 'Aucune tâche ouverte.',
});
const tLignes = (h) => h.table({
  id: 'lignesopp', label: 'Produits de l’opportunité', relation: REL.lignesOpp,
  columns: [col('row.productname', 'Produit'), col('row.quantity', 'Qté', num), col('row.priceperunit', 'Prix unitaire', money), col('row.extendedamount', 'Montant', money)],
  grandTotal: ['row.extendedamount'], empty: 'Les produits seront précisés dans le devis détaillé.',
});
const tDevis = (h) => h.table({
  id: 'devisopp', label: 'Devis de l’opportunité', relation: REL.devisOpp,
  columns: [col('row.name', 'Devis'), col('row.createdon', 'Émis le', date), col('row.totalamount', 'Total', money), col('row.statuscode', 'Statut')],
  sort: [{ ref: 'row.createdon', dir: 'desc' }], grandTotal: ['row.totalamount'], accent: PURPLE, band: '#f3eefc', empty: 'Aucun devis émis pour le moment.',
});

const T = [];


T.push(make({
  name: 'Contact – Bienvenue et présentation',
  entity: 'contact', categories: 'Client|Prospection', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Premier message à un nouveau contact : bannière, message selon la fonction, comparatif des offres et bouton de rendez-vous.',
  subject: ['Bienvenue ', '@record.firstname', ' – faisons connaissance'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) => h.bg(
    h.banner('Bienvenue', BLUE, PURPLE) +
    h.title(`Bonjour ${h.t('record.firstname')},`) +
    `<p>Je suis ravi(e) de faire votre connaissance${'' }. ${h.t('compte.name', { ifEmpty: 'Votre entreprise' })} compte parmi les organisations que nous aimons accompagner.</p>` +
    h.cond(
      [{ ref: 'record.jobtitle', op: 'contains', value: 'Directeur' }, { ref: 'record.jobtitle', op: 'contains', value: 'Président' }],
      '<p>En tant que décideur, vous cherchez avant tout de la <strong>visibilité</strong> et des <strong>résultats mesurables</strong> : c’est exactement ce que notre tableau de bord de pilotage vous apporte.</p>',
      {
        logic: 'or',
        elseif: [
          { rules: [{ ref: 'record.jobtitle', op: 'contains', value: 'Responsable' }], html: '<p>En tant que responsable d’équipe, vous gagnerez du temps au quotidien grâce à des processus simples et des relances automatiques.</p>' },
          { rules: [{ ref: 'record.jobtitle', op: 'notNull' }], html: `<p>Dans votre fonction de ${h.t('record.jobtitle')}, vous serez l’un des premiers utilisateurs à bénéficier de nos outils.</p>` },
        ],
        otherwise: '<p>Nous adaptons toujours notre accompagnement à votre rôle et à vos priorités.</p>',
      },
    ) +
    h.sub('Nos formules en un coup d’œil') +
    h.stable({
      head: ['Formule', 'Pour qui ?', 'Accompagnement'],
      rows: [['<strong>Essentiel</strong>', 'Petites équipes', 'Prise en main en visio'], ['<strong>Pro</strong>', 'Équipes commerciales', 'Paramétrage + formation sur site'], ['<strong>Premium</strong>', 'Grands comptes', 'Chef de projet dédié et support prioritaire']],
      widths: ['24%', '34%', '42%'],
    }) +
    h.btn(['Planifier un échange avec ', '@user.fullname'], mailto('Prise de rendez-vous'), { bg: GREEN }) +
    h.sign() +
    h.foot('Vous recevez ce message car nous avons échangé récemment. Répondez « stop » pour ne plus recevoir nos messages.'),
  ),
}));

T.push(make({
  name: 'Contact – Suite à notre échange téléphonique',
  entity: 'contact', categories: 'Client|Suivi', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Compte rendu d’appel : actions convenues, tâches ouvertes du contact (tableau dynamique) et choix du moyen de rappel selon les coordonnées connues.',
  subject: ['Suite à notre échange – ', '@record.fullname'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Compte rendu d’appel', `Merci ${h.t('record.firstname')} !`, BLUE) +
    `<p>Bonjour ${h.t('record.firstname')},</p><p>Merci d’avoir pris le temps d’échanger avec moi. Voici ce que nous avons convenu ensemble :</p>` +
    h.stable({
      head: ['Action', 'Qui ?', 'Pour quand ?'],
      rows: [
        ['Envoi de la proposition détaillée', h.t('user.fullname'), 'Sous 48 heures'],
        [`Validation interne côté ${h.t('compte.name', { ifEmpty: 'client' })}`, h.t('record.fullname'), 'Fin de semaine'],
        ['Second point téléphonique', 'Les deux parties', 'Semaine prochaine'],
      ],
      widths: ['50%', '27%', '23%'],
    }) +
    h.cond(
      [has('tachescontact')],
      '<p>Pour mémoire, voici les tâches encore ouvertes entre nous :</p>' + tTaches(h, REL.tachesContact, 'tachescontact'),
      { elseif: [], otherwise: h.note('Aucune autre action n’est en attente : nous repartons sur de bonnes bases.', 'ok') },
    ) +
    h.cond(
      [{ ref: 'record.mobilephone', op: 'notNull' }],
      `<p>Je vous rappelle sur votre mobile (${h.t('record.mobilephone')}) à l’heure qui vous convient.</p>`,
      { elseif: [{ rules: [{ ref: 'record.telephone1', op: 'notNull' }], html: `<p>Je vous rappelle sur votre ligne (${h.t('record.telephone1')}) à l’heure qui vous convient.</p>` }], otherwise: h.note('Nous n’avons pas de numéro de téléphone pour vous : pouvez-vous nous le communiquer en répondant à ce message ?', 'warn') },
    ) +
    h.sign(),
}));

T.push(make({
  name: 'Contact – Proposition de rendez-vous',
  entity: 'contact', categories: 'Client|Rendez-vous', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Trois créneaux avec un bouton par créneau, format sur site ou en visio selon la ville du compte.',
  subject: ['Un rendez-vous avec ', '@user.fullname', ' ?'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.title(`Bonjour ${h.t('record.firstname')}, si nous prenions rendez-vous ?`) +
    `<p>Nous aimerions vous présenter notre approche et comprendre les priorités de ${h.t('compte.name', { ifEmpty: 'votre équipe' })}.</p>` +
    h.cond(
      [{ ref: 'compte.address1_city', op: 'in', value: ['Paris', 'Lyon', 'Lille', 'Nantes'] }],
      h.note(`Nous sommes régulièrement à ${h.t('compte.address1_city')} : nous pouvons venir <strong>directement chez vous</strong>.`, 'ok'),
      { elseif: [{ rules: [{ ref: 'compte.address1_city', op: 'notNull' }], html: h.note(`Pour limiter vos déplacements, nous vous proposons un échange <strong>en visioconférence</strong> (vous êtes à ${h.t('compte.address1_city')}).`, 'info') }], otherwise: h.note('Nous pouvons nous rencontrer sur site ou en visioconférence, comme vous préférez.', 'info') },
    ) +
    '<p>Choisissez le créneau qui vous convient :</p>' +
    h.stable({
      head: ['Jour', 'Heure', 'Durée', ''],
      rows: [
        ['Mardi', '10 h 00', '45 min', h.btn(['Choisir'], mailto('Rendez-vous - mardi 10h'), { bg: GREEN, inline: true, size: 'sm' })],
        ['Mercredi', '14 h 00', '45 min', h.btn(['Choisir'], mailto('Rendez-vous - mercredi 14h'), { bg: GREEN, inline: true, size: 'sm' })],
        ['Jeudi', '16 h 30', '45 min', h.btn(['Choisir'], mailto('Rendez-vous - jeudi 16h30'), { bg: GREEN, inline: true, size: 'sm' })],
      ],
      widths: ['30%', '25%', '20%', '25%'],
    }) +
    '<p>Aucun créneau ne convient ? Répondez-moi avec vos disponibilités, je m’adapte.</p>' +
    h.sign(),
}));

T.push(make({
  name: 'Contact – Remerciements après rendez-vous',
  entity: 'contact', categories: 'Client|Suivi', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Remerciement avec le point sur les opportunités du contact (tableau regroupé par statut avec sous-totaux).',
  subject: ['Merci ', '@record.firstname', ' pour votre temps'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Rendez-vous', `Merci pour votre accueil, ${h.t('record.firstname')}`, GREEN) +
    `<p>Bonjour ${h.t('record.firstname')},</p><p>Un grand merci pour la qualité de nos échanges. Votre vision pour ${h.t('compte.name', { ifEmpty: 'votre société' })} est très claire.</p>` +
    h.cond(
      [has('oppscontact')],
      '<p>Voici l’état des dossiers en cours avec vous :</p>' +
        h.table({
          id: 'oppscontact', label: 'Opportunités du contact', relation: REL.oppDuContact,
          columns: [col('row.name', 'Projet'), col('row.estimatedvalue', 'Montant estimé', money), col('row.estimatedclosedate', 'Échéance', date)],
          group: { ref: 'row.statuscode', subtotal: ['row.estimatedvalue'] }, sort: [{ ref: 'row.estimatedclosedate', dir: 'asc' }], grandTotal: ['row.estimatedvalue'], rows: 'byGroup', accent: GREEN, band: '#eaf6ef',
        }),
      { otherwise: '<p>Nous n’avons pas encore de projet ouvert ensemble : c’est précisément ce que nous allons construire.</p>' },
    ) +
    h.note('<strong>Prochaine étape :</strong> compte rendu et proposition chiffrée d’ici la fin de la semaine.', 'ok') +
    h.sign(),
}));

T.push(make({
  name: 'Contact – Invitation à notre prochain webinaire',
  entity: 'contact', categories: 'Client|Marketing', links: [LINKS.proprietaire],
  description: 'Invitation marketing : arrière-plan, bannière, programme en cartes, intervenants, contenu adapté à la fonction.',
  subject: ['', '@record.firstname', ', vous êtes invité(e) à notre webinaire'], to: ['record.emailaddress1'],
  build: (h) => h.bg(
    h.banner('Webinaire gratuit', ORANGE, RED) +
    h.title(`Bonjour ${h.t('record.firstname')},`) +
    '<p>Rejoignez-nous pour <strong>« Mieux suivre vos relations clients en 2026 »</strong> : 45 minutes, des cas concrets, et un temps de questions en direct.</p>' +
    h.kpis([{ label: 'Date', html: 'Jeudi 12 mars', color: ORANGE }, { label: 'Heure', html: '11 h 00', color: BLUE }, { label: 'Durée', html: '45 min', color: GREEN }]) +
    h.sub('Au programme', ORANGE) +
    h.steps([['Panorama', 'Les tendances du suivi client'], ['Cas client', 'Retour d’expérience chiffré'], ['Démo', 'Les bonnes pratiques en action'], ['Questions', 'Échange en direct']], ORANGE) +
    h.cond(
      [{ ref: 'record.jobtitle', op: 'contains', value: 'Commercial' }],
      h.note('<strong>Pour vous, commercial(e) :</strong> une session dédiée aux relances et au suivi du pipeline.', 'warn'),
      { elseif: [{ rules: [{ ref: 'record.jobtitle', op: 'contains', value: 'Directeur' }], html: h.note('<strong>Pour vous, directeur(trice) :</strong> les indicateurs à suivre chaque semaine.', 'warn') }], otherwise: '<p>Un contenu accessible à toutes les fonctions.</p>' },
    ) +
    h.btn(['Je m’inscris'], mailto('Inscription au webinaire'), { bg: ORANGE, align: 'center' }) +
    '<p style="text-align: center;">Places limitées – l’enregistrement est envoyé à tous les inscrits.</p>' +
    h.sign() +
    h.foot('Vous recevez cette invitation car vous êtes dans notre base de contacts. Répondez « stop » pour ne plus la recevoir.'),
    '#fff4e6',
  ),
}));

T.push(make({
  name: 'Contact – Rappel interne : relancer ce contact',
  entity: 'contact', categories: 'Interne|Commercial', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Fiche de synthèse pour le propriétaire : coordonnées, opportunités regroupées, tâches ouvertes, demandes de support, alertes.',
  subject: ['À relancer : ', '@record.fullname', ' (', '@compte.name', ')'], to: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Rappel commercial', `${h.t('record.fullname')}`, NAVY) +
    `<p>Bonjour ${h.t('proprietaire.fullname')}, ce contact mérite votre attention aujourd’hui.</p>` +
    h.cols([
      `<p style="margin:0;font-weight:700">Coordonnées</p><p style="margin:4px 0 0">${h.t('record.jobtitle', { ifEmpty: 'Fonction non renseignée' })} – ${h.t('compte.name', { ifEmpty: 'sans compte' })}<br>E-mail : ${h.t('record.emailaddress1', { ifEmpty: 'non renseigné' })}<br>Téléphone : ${h.t('record.telephone1', { ifEmpty: 'non renseigné' })}<br>Mobile : ${h.t('record.mobilephone', { ifEmpty: 'non renseigné' })}</p>`,
      `<p style="margin:0;font-weight:700">Le compte</p><p style="margin:4px 0 0">Ville : ${h.t('compte.address1_city', { ifEmpty: 'non renseignée' })}<br>Effectif : ${h.t('compte.numberofemployees', { fmt: 'number', ifEmpty: 'inconnu' })}<br>Site : ${h.t('compte.websiteurl', { ifEmpty: 'non renseigné' })}</p>`,
    ], [55, 45]) +
    h.cond(
      [has('cascontact')],
      h.note('<strong>Attention :</strong> ce contact a des demandes de support ouvertes. Pensez à prendre des nouvelles avant toute relance commerciale.', 'danger') + tCas(h, REL.casContact, 'cascontact'),
      {},
    ) +
    h.sub('Opportunités') +
    h.table({
      id: 'oppsrelance', label: 'Opportunités du contact', relation: REL.oppDuContact,
      columns: [col('row.name', 'Sujet'), col('row.estimatedvalue', 'Montant estimé', money), col('row.estimatedclosedate', 'Clôture estimée', date)],
      group: { ref: 'row.statuscode', subtotal: ['row.estimatedvalue'] }, sort: [{ ref: 'row.estimatedclosedate', dir: 'asc' }], grandTotal: ['row.estimatedvalue'], rows: 'byGroup', empty: 'Aucune opportunité pour ce contact.',
    }) +
    h.cond([has('tachesrelance')], h.sub('Tâches ouvertes', ORANGE) + tTaches(h, REL.tachesContact, 'tachesrelance'), { otherwise: '<p>Aucune tâche ouverte : planifiez une action de suivi.</p>' }) +
    h.btn(['Ouvrir la fiche du contact'], ['@ctx.recordUrl'], { bg: BLUE }),
}));

T.push(make({
  name: 'Contact – Suivi de vos demandes de support',
  entity: 'contact', categories: 'Client|Support', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Point sur les demandes de support du contact : tableau par priorité, message selon qu’il y en a ou non, bouton de contact.',
  subject: ['Suivi de vos demandes – ', '@record.fullname'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Support client', `Où en sont vos demandes, ${h.t('record.firstname')} ?`, RED) +
    h.cond(
      [has('casclient')],
      '<p>Voici l’ensemble de vos demandes actuellement ouvertes, classées par priorité. Notre équipe les traite dans cet ordre :</p>' + tCas(h, REL.casContact, 'casclient') + '<p>Si l’une d’elles est devenue urgente, répondez à ce message en précisant le numéro.</p>',
      { otherwise: h.note('Bonne nouvelle : vous n’avez <strong>aucune demande ouverte</strong> en ce moment. N’hésitez pas à nous écrire si quelque chose change.', 'ok') },
    ) +
    h.btn(['Contacter mon conseiller'], mailto('Suivi de mes demandes'), { bg: RED }) +
    h.sign(),
}));


T.push(make({
  name: 'Compte – Bienvenue chez nos clients',
  entity: 'account', categories: 'Client|Onboarding', links: [LINKS.contactPrincipal, LINKS.proprietaire],
  description: 'Accueil d’un nouveau compte : étapes, plan de démarrage, message selon la taille du compte, équipe projet (contacts du compte).',
  subject: ['Bienvenue, ', '@record.name', ' !'], to: ['principal.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) => h.bg(
    h.banner('Bienvenue chez nous', GREEN, BLUE) +
    h.title(`Bienvenue, ${h.t('record.name')} !`) +
    `<p>Bonjour ${h.t('principal.firstname', { ifEmpty: '' })}, toute l’équipe est heureuse de vous compter parmi ses clients.</p>` +
    h.steps([['Lancement', 'Réunion avec vos équipes'], ['Paramétrage', 'Votre espace selon vos besoins'], ['Formation', 'Les utilisateurs clés'], ['Suivi', 'Point après un mois']], GREEN) +
    h.cond(
      [{ ref: 'record.numberofemployees', op: 'ge', value: 250 }],
      h.note('<strong>Grand compte :</strong> un directeur de compte dédié et un comité de pilotage mensuel sont prévus.', 'ok'),
      { elseif: [{ rules: [{ ref: 'record.numberofemployees', op: 'ge', value: 50 }], html: h.note('<strong>Entreprise en croissance :</strong> un chef de projet vous accompagne pendant les trois premiers mois.', 'ok') }], otherwise: h.note('<strong>Formule souple :</strong> un interlocuteur unique répond à toutes vos questions.', 'ok') },
    ) +
    h.sub('Plan de démarrage', GREEN) +
    h.stable({
      head: ['Semaine', 'Étape', 'Responsable'],
      rows: [['Semaine 1', 'Réunion de lancement et recueil des besoins', h.t('user.fullname')], ['Semaine 2', 'Paramétrage et import de vos données', 'Équipe technique'], ['Semaine 3', 'Formation des utilisateurs clés', h.t('user.fullname')], ['Semaine 6', 'Point de suivi et ajustements', 'Les deux parties']],
      widths: ['22%', '52%', '26%'], accent: GREEN,
    }) +
    h.sub('Votre équipe côté ' + h.t('record.name'), GREEN) + tContacts(h) +
    h.btn(['Planifier la réunion de lancement'], mailtoWith('Lancement - ', 'record.name'), { bg: GREEN, align: 'center' }) +
    h.sign(),
    '#eaf6ef',
  ),
}));

T.push(make({
  name: 'Compte – Revue trimestrielle des opportunités',
  entity: 'account', categories: 'Client|Suivi', links: [LINKS.contactPrincipal, LINKS.proprietaire],
  description: 'Revue de compte : chiffres clés, opportunités regroupées par statut (sous-totaux et total), demandes de support, message selon le chiffre d’affaires.',
  subject: ['Revue trimestrielle – ', '@record.name'], to: ['principal.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Revue trimestrielle', h.t('record.name'), BLUE) +
    `<p>Bonjour ${h.t('principal.firstname', { ifEmpty: '' })}, à l’approche de la fin du trimestre, voici l’état de notre collaboration.</p>` +
    h.kpis([
      { label: 'Chiffre d’affaires', html: h.t('record.revenue', { fmt: 'money', ifEmpty: 'n.c.' }), color: BLUE },
      { label: 'Effectif', html: h.t('record.numberofemployees', { fmt: 'number', ifEmpty: 'n.c.' }), color: GREEN },
      { label: 'Ville', html: h.t('record.address1_city', { ifEmpty: 'n.c.' }), color: PURPLE },
    ]) +
    h.sub('Nos projets ensemble') + tOppsCompte(h) +
    h.cond(
      [has('casrevue')],
      h.sub('Support : demandes en cours', RED) + h.note('Nous avons identifié des demandes encore ouvertes. Nous nous engageons à les clôturer avant la fin du trimestre.', 'warn') + tCas(h, REL.casCompte, 'casrevue'),
      { otherwise: h.note('Aucune demande de support ouverte : tout est à jour de notre côté.', 'ok') },
    ) +
    h.cond(
      [{ ref: 'record.revenue', op: 'ge', value: 1000000 }],
      '<p>Compte tenu de l’ampleur de votre activité, nous proposons un <strong>comité de pilotage</strong> semestriel avec votre direction.</p>',
      { otherwise: '<p>Je vous propose un point de 30 minutes pour valider les priorités du trimestre à venir.</p>' },
    ) +
    h.btn(['Réserver le point trimestriel'], mailto('Revue trimestrielle'), { bg: BLUE }) +
    h.sign(),
}));

T.push(make({
  name: 'Compte – Récapitulatif interne des contacts',
  entity: 'account', categories: 'Interne|Commercial', links: [LINKS.proprietaire],
  description: 'Fiche complète du compte pour le propriétaire : coordonnées, contacts, opportunités, tâches et demandes de support, avec alertes.',
  subject: ['Fiche du compte ', '@record.name'], to: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Fiche compte', h.t('record.name'), NAVY) +
    `<p>Bonjour ${h.t('proprietaire.fullname')}, voici la synthèse à jour du compte.</p>` +
    h.cols([
      `<p style="margin:0;font-weight:700">Coordonnées</p><p style="margin:4px 0 0">${h.t('record.address1_line1', { ifEmpty: 'Adresse non renseignée' })}<br>${h.t('record.address1_postalcode', { ifEmpty: '' })} ${h.t('record.address1_city', { ifEmpty: '' })}<br>${h.t('record.telephone1', { ifEmpty: 'Téléphone non renseigné' })}<br>${h.t('record.websiteurl', { ifEmpty: 'Site non renseigné' })}</p>`,
      `<p style="margin:0;font-weight:700">Poids du compte</p><p style="margin:4px 0 0">Effectif : ${h.t('record.numberofemployees', { fmt: 'number', ifEmpty: 'inconnu' })}<br>Chiffre d’affaires : ${h.t('record.revenue', { fmt: 'money', ifEmpty: 'inconnu' })}</p>`,
    ], [55, 45]) +
    h.cond(
      [{ ref: 'record.revenue', op: 'ge', value: 5000000 }, { ref: 'record.numberofemployees', op: 'ge', value: 500 }],
      h.note('<strong>Compte stratégique</strong> : suivi mensuel obligatoire et revue annuelle avec la direction.', 'danger'),
      { logic: 'or', elseif: [{ rules: [{ ref: 'record.numberofemployees', op: 'ge', value: 100 }], html: h.note('<strong>Compte à potentiel</strong> : un point trimestriel est recommandé.', 'warn') }], otherwise: '' },
    ) +
    h.sub('Contacts rattachés') + tContacts(h) +
    h.sub('Opportunités') + tOppsCompte(h) +
    h.cond([has('tachesfiche')], h.sub('Tâches ouvertes', ORANGE) + tTaches(h, REL.tachesCompte, 'tachesfiche'), { otherwise: '<p>Aucune tâche ouverte sur ce compte.</p>' }) +
    h.cond([has('casfiche')], h.sub('Support', RED) + tCas(h, REL.casCompte, 'casfiche'), {}) +
    h.btn(['Ouvrir le compte'], ['@ctx.recordUrl'], { bg: BLUE }),
}));

T.push(make({
  name: 'Compte – Renouvellement de contrat',
  entity: 'account', categories: 'Client|Relance', links: [LINKS.contactPrincipal, LINKS.proprietaire],
  description: 'Relance de renouvellement : comparatif de trois options avec boutons, projets en cours inclus si le compte en a.',
  subject: ['Votre renouvellement – ', '@record.name'], to: ['principal.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Renouvellement', `Prolongeons ensemble, ${h.t('record.name')}`, ORANGE) +
    `<p>Bonjour ${h.t('principal.firstname', { ifEmpty: '' })}, votre contrat arrive prochainement à échéance. Voici trois façons de poursuivre :</p>` +
    h.stable({
      head: ['Option', 'Ce que vous obtenez', 'Votre choix'],
      rows: [
        ['<strong>Reconduction</strong>', 'Le contrat à l’identique, sans frais de dossier', h.btn(['Je reconduis'], mailtoWith('Reconduction - ', 'record.name'), { bg: GREEN, inline: true, size: 'sm' })],
        ['<strong>Ajustement</strong>', 'Une revue de vos besoins pour adapter l’offre', h.btn(['Je veux ajuster'], mailtoWith('Ajustement - ', 'record.name'), { bg: BLUE, inline: true, size: 'sm' })],
        ['<strong>Montée en gamme</strong>', 'Plus d’utilisateurs, support prioritaire, formation continue', h.btn(['Je m’informe'], mailtoWith('Montée en gamme - ', 'record.name'), { bg: PURPLE, inline: true, size: 'sm' })],
      ],
      widths: ['24%', '48%', '28%'], accent: ORANGE,
    }) +
    h.cond(
      [has('oppsrenouv')],
      '<p>Vos projets actuellement en cours seront <strong>inclus dans le renouvellement</strong> :</p>' + h.table({
        id: 'oppsrenouv', label: 'Projets en cours', relation: REL.oppDuCompte,
        columns: [col('row.name', 'Projet'), col('row.estimatedvalue', 'Montant estimé', money), col('row.estimatedclosedate', 'Échéance', date)],
        filter: open, sort: [{ ref: 'row.estimatedclosedate', dir: 'asc' }], grandTotal: ['row.estimatedvalue'], accent: ORANGE, band: '#fff1e0',
      }),
      { otherwise: '<p>Aucun projet n’est en cours : c’est le bon moment pour en lancer de nouveaux.</p>' },
    ) +
    h.note('Pour éviter toute interruption de service, merci de nous indiquer votre choix avant la fin du mois.', 'warn') +
    h.sign(),
}));

T.push(make({
  name: 'Compte – Enquête de satisfaction',
  entity: 'account', categories: 'Client|Qualité', links: [LINKS.contactPrincipal, LINKS.proprietaire],
  description: 'Enquête en un clic : note de 1 à 5 par boutons, message différent si le compte a des demandes de support ouvertes.',
  subject: ['Votre avis compte pour nous, ', '@record.name'], to: ['principal.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) => h.bg(
    h.banner('Votre avis compte', ORANGE, PURPLE) +
    h.title(`${h.t('record.name')}, quelle note nous donnez-vous ?`) +
    `<p>Bonjour ${h.t('principal.firstname', { ifEmpty: '' })}, <strong>un seul clic</strong> suffit : choisissez la note qui reflète votre satisfaction (1 = pas du tout satisfait, 5 = très satisfait).</p>` +
    h.stable({
      head: ['1', '2', '3', '4', '5'],
      rows: [[1, 2, 3, 4, 5].map((n) => h.btn([String(n)], mailtoWith(`Satisfaction ${n}/5 - `, 'record.name'), { bg: n < 3 ? RED : n === 3 ? ORANGE : GREEN, inline: true, size: 'sm', align: 'center' }))],
      widths: ['20%', '20%', '20%', '20%', '20%'], accent: PURPLE, align: ['center', 'center', 'center', 'center', 'center'],
    }) +
    h.cond(
      [has('casenquete')],
      h.note('Nous savons que vous avez encore des demandes en cours : votre note nous aidera à les traiter en priorité.', 'warn') + tCas(h, REL.casCompte, 'casenquete'),
      { otherwise: '<p>Votre compte n’a aucune demande en cours : merci de votre confiance au quotidien.</p>' },
    ) +
    '<p>Vous pouvez aussi répondre à ce message pour nous détailler votre expérience.</p>' +
    h.sign(),
    '#f3eefc',
  ),
}));

T.push(make({
  name: 'Compte – Nouveau compte attribué (interne)',
  entity: 'account', categories: 'Interne|Commercial', links: [LINKS.proprietaire, LINKS.contactPrincipal],
  description: 'Notification au commercial : fiche du compte, checklist des premières actions, alerte s’il manque des informations.',
  subject: ['Nouveau compte à suivre : ', '@record.name'], to: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Nouveau compte attribué', h.t('record.name'), BLUE) +
    `<p>Bonjour ${h.t('proprietaire.fullname')}, ce compte vient de vous être confié.</p>` +
    h.kpis([
      { label: 'Effectif', html: h.t('record.numberofemployees', { fmt: 'number', ifEmpty: 'n.c.' }), color: BLUE },
      { label: 'Chiffre d’affaires', html: h.t('record.revenue', { fmt: 'money', ifEmpty: 'n.c.' }), color: GREEN },
      { label: 'Ville', html: h.t('record.address1_city', { ifEmpty: 'n.c.' }), color: PURPLE },
    ]) +
    h.cond(
      [{ ref: 'principal.fullname', op: 'notNull' }],
      `<p>Contact principal : <strong>${h.t('principal.fullname')}</strong> – ${h.t('principal.emailaddress1', { ifEmpty: 'e-mail non renseigné' })}.</p>`,
      { otherwise: h.note('<strong>Aucun contact principal</strong> n’est défini sur ce compte : identifiez-le dès le premier échange.', 'danger') },
    ) +
    h.cond([{ ref: 'record.telephone1', op: 'null' }, { ref: 'record.websiteurl', op: 'null' }], h.note('Des informations manquent sur la fiche (téléphone ou site web) : complétez-les.', 'warn'), { logic: 'or' }) +
    h.sub('Vos 48 premières heures') +
    h.stable({
      head: ['À faire', 'Délai', 'Fait ?'],
      rows: [['Appeler le contact principal', 'J+1', '☐'], ['Qualifier le besoin et créer l’opportunité', 'J+2', '☐'], ['Planifier un rendez-vous', 'J+2', '☐']],
      widths: ['64%', '18%', '18%'], align: ['', 'center', 'center'],
    }) +
    h.sub('Contacts déjà rattachés') + tContacts(h) +
    h.btn(['Ouvrir le compte'], ['@ctx.recordUrl'], { bg: BLUE }),
}));

T.push(make({
  name: 'Compte – Alerte support (interne)',
  entity: 'account', categories: 'Interne|Support', links: [LINKS.proprietaire],
  description: 'Alerte au propriétaire du compte quand des demandes de support sont ouvertes : tableau par priorité et opportunités à protéger.',
  subject: ['⚠ Support : ', '@record.name', ' a des demandes ouvertes'], to: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Alerte support', h.t('record.name'), RED) +
    `<p>Bonjour ${h.t('proprietaire.fullname')},</p>` +
    h.cond(
      [has('casalerte')],
      h.note('Ce compte a des <strong>demandes de support ouvertes</strong>. Une insatisfaction peut menacer les opportunités en cours.', 'danger') + tCas(h, REL.casCompte, 'casalerte') +
        h.cond([has('oppsalerte')], h.sub('Opportunités à protéger') + tOppsCompte(h, 'oppsalerte'), { otherwise: '<p>Aucune opportunité en cours n’est menacée.</p>' }),
      { otherwise: h.note('Plus aucune demande ouverte sur ce compte : le calme est revenu.', 'ok') },
    ) +
    h.btn(['Ouvrir le compte'], ['@ctx.recordUrl'], { bg: RED }),
}));


T.push(make({
  name: 'Opportunité – Confirmation de notre offre',
  entity: 'opportunity', categories: 'Client|Offre', links: [LINKS.contactOpp, LINKS.compteOpp, LINKS.proprietaire],
  description: 'Offre commerciale : chiffres clés, produits avec total, conditions de paiement selon le montant, bouton d’acceptation.',
  subject: ['Votre offre « ', '@record.name', ' »'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Offre commerciale', h.t('record.name'), BLUE) +
    `<p>Bonjour ${h.t('contact.firstname', { ifEmpty: '' })}, nous avons le plaisir de vous confirmer notre offre pour ${h.t('compte.name', { ifEmpty: 'votre société' })}.</p>` +
    h.kpis([
      { label: 'Montant de l’offre', html: h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'Sur devis' }), color: BLUE },
      { label: 'Valable jusqu’au', html: h.t('record.estimatedclosedate', { fmt: 'date', ifEmpty: 'À convenir' }), color: ORANGE },
      { label: 'Interlocuteur', html: h.t('user.fullname'), color: GREEN },
    ]) +
    h.sub('Détail de l’offre') + tLignes(h) +
    h.cond(
      [{ ref: 'record.estimatedvalue', op: 'ge', value: 50000 }],
      h.note('<strong>Conditions :</strong> paiement en trois échéances (30 % à la commande, 40 % à la livraison, 30 % à la recette). Cette offre est soumise à la validation de notre direction.', 'info'),
      { elseif: [{ rules: [{ ref: 'record.estimatedvalue', op: 'ge', value: 10000 }], html: h.note('<strong>Conditions :</strong> paiement en deux échéances (50 % à la commande, 50 % à la livraison).', 'info') }], otherwise: h.note('<strong>Conditions :</strong> paiement à 30 jours à réception de facture.', 'info') },
    ) +
    h.btn(['J’accepte l’offre'], mailtoWith('Acceptation - ', 'record.name'), { bg: GREEN }) +
    h.sign() +
    h.foot('Offre établie sous réserve de validation de votre part avant la date indiquée.'),
}));

T.push(make({
  name: 'Opportunité – Relance de devis',
  entity: 'opportunity', categories: 'Client|Relance', links: [LINKS.contactOpp, LINKS.proprietaire],
  description: 'Relance adaptée à la probabilité de gain, avec conditions imbriquées (date de décision connue ou non) et rappel des devis émis.',
  subject: ['Relance : ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    `<p>Bonjour ${h.t('contact.firstname', { ifEmpty: '' })},</p>` +
    `<p>Je reviens vers vous au sujet de notre proposition « ${h.t('record.name')} » d’un montant de ${h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'à préciser' })}.</p>` +
    h.cond(
      [{ ref: 'record.closeprobability', op: 'ge', value: 70 }],
      h.note('Nous sommes à votre disposition pour finaliser les dernières modalités : un simple accord de votre part suffit pour lancer le projet.', 'ok') +
        h.cond(
          [{ ref: 'record.estimatedclosedate', op: 'notNull' }],
          `<p>Pour tenir le calendrier, nous aurions besoin de votre décision avant le <strong>${h.t('record.estimatedclosedate', { fmt: 'date' })}</strong>.</p>`,
          { otherwise: '<p>Dites-moi à quelle date vous souhaitez démarrer, nous organiserons le planning en conséquence.</p>' },
        ),
      {
        elseif: [
          { rules: [{ ref: 'record.closeprobability', op: 'ge', value: 40 }], html: h.note('Avez-vous pu en discuter en interne ? Je peux participer à une réunion pour répondre aux questions de vos équipes.', 'warn') },
          { rules: [{ ref: 'record.closeprobability', op: 'ge', value: 20 }], html: h.note('Certains points vous freinent-ils encore (budget, calendrier, périmètre) ? Dites-le-moi, nous pouvons ajuster la proposition.', 'warn') },
        ],
        otherwise: h.note('Si le moment n’est pas adapté, dites-le-moi simplement : je reviendrai vers vous à une date qui vous convient mieux.', 'info'),
      },
    ) +
    h.sub('Rappel de nos devis') + tDevis(h) +
    h.btn(['Échanger avec ', '@user.fullname'], mailto('Au sujet de la proposition'), { bg: BLUE }) +
    h.sign(),
}));

T.push(make({
  name: 'Opportunité – Merci : affaire gagnée',
  entity: 'opportunity', categories: 'Client|Suivi', links: [LINKS.contactOpp, LINKS.compteOpp, LINKS.proprietaire],
  description: 'Remerciement après signature : prochaines étapes, produits retenus, dispositif de suivi selon le montant.',
  subject: ['Merci pour votre confiance – ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) => h.bg(
    h.hero('Affaire gagnée', `Merci ${h.t('contact.firstname', { ifEmpty: '' })} !`, GREEN) +
    `<p>Toute l’équipe vous remercie pour la confiance que ${h.t('compte.name', { ifEmpty: 'votre société' })} nous accorde avec le projet <strong>« ${h.t('record.name')} »</strong>.</p>` +
    h.kpis([{ label: 'Budget retenu', html: h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'Selon devis signé' }), color: GREEN }, { label: 'Votre interlocuteur', html: h.t('user.fullname'), color: BLUE }]) +
    h.sub('Et maintenant ?', GREEN) +
    h.steps([['Chef de projet', 'Il vous contacte sous 48 heures'], ['Lancement', 'Réunion de cadrage ensemble'], ['Calendrier', 'Vous recevez votre planning']], GREEN) +
    h.cond(
      [{ ref: 'record.estimatedvalue', op: 'ge', value: 50000 }],
      h.note('<strong>Dispositif renforcé :</strong> un comité de pilotage mensuel et un chef de projet senior sont mis en place.', 'ok'),
      { elseif: [{ rules: [{ ref: 'record.estimatedvalue', op: 'ge', value: 10000 }], html: h.note('<strong>Suivi dédié :</strong> un point d’avancement toutes les deux semaines.', 'ok') }], otherwise: h.note('<strong>Suivi simple :</strong> un point de clôture à la fin du projet.', 'ok') },
    ) +
    h.sub('Récapitulatif de votre commande', GREEN) + tLignes(h) +
    h.sign(),
    '#eaf6ef',
  ),
}));

T.push(make({
  name: 'Opportunité – Clôture : affaire perdue',
  entity: 'opportunity', categories: 'Client|Suivi', links: [LINKS.contactOpp, LINKS.proprietaire],
  description: 'Message courtois après une affaire perdue : sondage en un clic sur la raison, ton adapté à l’enjeu.',
  subject: ['Merci pour votre retour – ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    `<p>Bonjour ${h.t('contact.firstname', { ifEmpty: '' })},</p>` +
    `<p>Merci de nous avoir tenus informés de votre décision concernant « ${h.t('record.name')} ». Nous respectons pleinement votre choix.</p>` +
    h.cond(
      [{ ref: 'record.estimatedvalue', op: 'ge', value: 20000 }],
      '<p>Compte tenu de l’importance du projet, votre retour nous serait <strong>particulièrement précieux</strong>.</p>',
      { otherwise: '<p>Si vous avez une minute, votre retour nous aide à progresser.</p>' },
    ) +
    '<p><strong>Qu’est-ce qui a fait la différence ?</strong> Un clic suffit :</p>' +
    h.stable({
      head: ['Raison', ''],
      rows: [
        ['Le prix', h.btn(['C’est cela'], mailto('Raison - prix'), { bg: BLUE, inline: true, size: 'sm' })],
        ['Les délais', h.btn(['C’est cela'], mailto('Raison - délais'), { bg: BLUE, inline: true, size: 'sm' })],
        ['Un autre fournisseur', h.btn(['C’est cela'], mailto('Raison - concurrent'), { bg: BLUE, inline: true, size: 'sm' })],
        ['Le besoin a changé', h.btn(['C’est cela'], mailto('Raison - besoin'), { bg: BLUE, inline: true, size: 'sm' })],
      ],
      widths: ['70%', '30%'],
    }) +
    '<p>Nous restons bien sûr à votre disposition si vos besoins évoluent.</p>' +
    h.sign(),
}));

T.push(make({
  name: 'Opportunité – Alerte interne : affaire à risque',
  entity: 'opportunity', categories: 'Interne|Commercial', links: [LINKS.proprietaire, LINKS.compteOpp, LINKS.contactOpp],
  description: 'Alerte au commercial : chiffres clés, niveau de risque en trois paliers, tâches ouvertes, devis, support du compte.',
  subject: ['⚠ Opportunité à risque : ', '@record.name'], to: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Opportunité à surveiller', h.t('record.name'), RED) +
    `<p>Bonjour ${h.t('proprietaire.fullname')}, ce dossier (${h.t('compte.name', { ifEmpty: 'sans compte' })}, contact : ${h.t('contact.fullname', { ifEmpty: 'non renseigné' })}) nécessite votre attention.</p>` +
    h.kpis([
      { label: 'Probabilité', html: h.t('record.closeprobability', { fmt: 'number', ifEmpty: 'n.c.' }) + ' %', color: RED },
      { label: 'Montant estimé', html: h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'n.c.' }), color: BLUE },
      { label: 'Clôture estimée', html: h.t('record.estimatedclosedate', { fmt: 'date', ifEmpty: 'n.c.' }), color: ORANGE },
    ]) +
    h.cond(
      [{ ref: 'record.closeprobability', op: 'lt', value: 20 }],
      h.note('<strong>Risque élevé :</strong> organisez un point rapide avec votre responsable cette semaine.', 'danger'),
      {
        elseif: [{ rules: [{ ref: 'record.closeprobability', op: 'lt', value: 50 }], html: h.note('<strong>Risque moyen :</strong> une relance personnalisée est conseillée avant la fin de la semaine.', 'warn') }],
        otherwise: h.note('<strong>Risque faible :</strong> continuez à suivre le dossier de près.', 'ok'),
      },
    ) +
    h.cond([{ ref: 'record.estimatedvalue', op: 'ge', value: 50000 }], h.note('Enjeu financier important : prévenez la direction commerciale.', 'warn'), {}) +
    h.cond([has('tachesalerte')], h.sub('Tâches ouvertes', ORANGE) + tTaches(h, REL.tachesOpp, 'tachesalerte'), { otherwise: h.note('Aucune tâche n’est planifiée sur ce dossier : créez-en une.', 'danger') }) +
    h.cond([has('devisalerte')], h.sub('Devis émis', PURPLE) + h.table({ id: 'devisalerte', label: 'Devis', relation: REL.devisOpp, columns: [col('row.name', 'Devis'), col('row.totalamount', 'Total', money), col('row.statuscode', 'Statut')], grandTotal: ['row.totalamount'], accent: PURPLE, band: '#f3eefc' }), {}) +
    h.btn(['Ouvrir l’opportunité'], ['@ctx.recordUrl'], { bg: RED }),
}));

T.push(make({
  name: 'Opportunité – Nouvelle opportunité assignée (interne)',
  entity: 'opportunity', categories: 'Interne|Commercial', links: [LINKS.proprietaire, LINKS.compteOpp, LINKS.contactOpp],
  description: 'Notification au commercial : fiche de l’opportunité, besoin du client, produits, tâches existantes, checklist de démarrage.',
  subject: ['Nouvelle opportunité : ', '@record.name'], to: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Nouvelle opportunité', h.t('record.name'), BLUE) +
    `<p>Bonjour ${h.t('proprietaire.fullname')}, une nouvelle opportunité vous est confiée.</p>` +
    h.kpis([
      { label: 'Montant estimé', html: h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'n.c.' }), color: BLUE },
      { label: 'Clôture estimée', html: h.t('record.estimatedclosedate', { fmt: 'date', ifEmpty: 'n.c.' }), color: ORANGE },
      { label: 'Probabilité', html: h.t('record.closeprobability', { fmt: 'number', ifEmpty: 'n.c.' }) + ' %', color: GREEN },
    ]) +
    h.cols([
      `<p style="margin:0;font-weight:700">Compte</p><p style="margin:4px 0 0">${h.t('compte.name', { ifEmpty: 'Non renseigné' })}<br>${h.t('compte.address1_city', { ifEmpty: '' })}</p>`,
      `<p style="margin:0;font-weight:700">Contact</p><p style="margin:4px 0 0">${h.t('contact.fullname', { ifEmpty: 'Non renseigné' })}<br>${h.t('contact.emailaddress1', { ifEmpty: '' })}<br>${h.t('contact.mobilephone', { ifEmpty: '' })}</p>`,
    ], [50, 50]) +
    h.sub('Besoin exprimé par le client') +
    `<p style="border-left: 3px solid #9aa3b5; padding: 2px 14px; font-style: italic;">${h.t('record.customerneed', { ifEmpty: 'Aucun besoin renseigné pour le moment : qualifiez-le lors du premier échange.' })}</p>` +
    h.cond([{ ref: 'record.estimatedvalue', op: 'ge', value: 50000 }], h.note('<strong>Gros dossier :</strong> informez votre responsable et préparez une réunion de cadrage.', 'warn'), { elseif: [{ rules: [{ ref: 'record.estimatedvalue', op: 'ge', value: 10000 }], html: h.note('Dossier moyen : planifiez un premier rendez-vous sous une semaine.', 'info') }], otherwise: h.note('Petit dossier : traitez-le en visio pour rester efficace.', 'info') }) +
    h.cond([has('lignesnouvelle')], h.sub('Produits déjà associés') + h.table({ id: 'lignesnouvelle', label: 'Produits', relation: REL.lignesOpp, columns: [col('row.productname', 'Produit'), col('row.quantity', 'Qté', num), col('row.extendedamount', 'Montant', money)], grandTotal: ['row.extendedamount'] }), {}) +
    h.sub('Vos premières actions') +
    h.stable({ head: ['À faire', 'Délai', 'Fait ?'], rows: [['Contacter le client', 'J+1', '☐'], ['Qualifier le besoin', 'J+2', '☐'], ['Envoyer une première proposition', 'J+7', '☐']], widths: ['64%', '18%', '18%'], align: ['', 'center', 'center'] }) +
    h.btn(['Ouvrir l’opportunité'], ['@ctx.recordUrl'], { bg: BLUE }),
}));

T.push(make({
  name: 'Opportunité – Confirmation de démonstration',
  entity: 'opportunity', categories: 'Client|Rendez-vous', links: [LINKS.contactOpp, LINKS.compteOpp, LINKS.proprietaire],
  description: 'Confirmation de démo : bannière, programme chronométré, format sur site ou en visio selon la ville, boutons de confirmation.',
  subject: ['Votre démonstration – ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) => h.bg(
    h.banner('Votre démonstration', BLUE, GREEN) +
    h.title(`Bonjour ${h.t('contact.firstname', { ifEmpty: '' })},`) +
    `<p>Nous avons le plaisir de vous confirmer la démonstration préparée pour ${h.t('compte.name', { ifEmpty: 'votre équipe' })} dans le cadre du projet « ${h.t('record.name')} ».</p>` +
    h.cond(
      [{ ref: 'compte.address1_city', op: 'in', value: ['Paris', 'Lyon', 'Lille', 'Nantes'] }],
      h.note(`<strong>Format :</strong> nous venons chez vous, à ${h.t('compte.address1_city')}. Prévoyez une salle avec écran.`, 'ok'),
      { otherwise: h.note('<strong>Format :</strong> visioconférence. Le lien de connexion vous sera envoyé la veille.', 'info') },
    ) +
    h.sub('Programme (1 heure)') +
    h.stable({
      head: ['Horaire', 'Séquence', 'Animée par'],
      rows: [['0 – 10 min', 'Rappel de vos objectifs', h.t('user.fullname')], ['10 – 45 min', 'Démonstration sur vos cas d’usage', h.t('user.fullname')], ['45 – 60 min', 'Questions et prochaines étapes', 'Toute l’équipe']],
      widths: ['22%', '52%', '26%'], accent: GREEN,
    }) +
    h.btn(['Je confirme ma présence'], mailto('Confirmation - démonstration'), { bg: GREEN, align: 'center' }) +
    h.btn(['Je dois reporter'], mailto('Report - démonstration'), { bg: GRAY, align: 'center', size: 'sm' }) +
    h.sign(),
    '#eef3ff',
  ),
}));

T.push(make({
  name: 'Opportunité – Proposition commerciale détaillée',
  entity: 'opportunity', categories: 'Client|Offre', links: [LINKS.contactOpp, LINKS.compteOpp, LINKS.proprietaire],
  description: 'Proposition complète : synthèse, produits avec total, devis, calendrier, conditions et mentions selon le montant.',
  subject: ['Proposition commerciale – ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Proposition commerciale', h.t('record.name'), NAVY) +
    `<p>Bonjour ${h.t('contact.firstname', { ifEmpty: '' })}, suite à nos échanges, voici notre proposition pour ${h.t('compte.name', { ifEmpty: 'votre entreprise' })}.</p>` +
    h.kpis([
      { label: 'Investissement', html: h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'Sur devis' }), color: BLUE },
      { label: 'Décision souhaitée', html: h.t('record.estimatedclosedate', { fmt: 'date', ifEmpty: 'À convenir' }), color: ORANGE },
    ]) +
    h.sub('Votre besoin') +
    `<p style="border-left: 3px solid #9aa3b5; padding: 2px 14px; font-style: italic;">${h.t('record.customerneed', { ifEmpty: 'Un accompagnement sur-mesure pour structurer et accélérer votre développement commercial.' })}</p>` +
    h.sub('Notre solution') +
    `<p>${h.t('record.proposedsolution', { ifEmpty: 'Une solution complète, déployée par étapes, avec formation de vos équipes et un suivi régulier de la valeur obtenue.' })}</p>` +
    h.sub('Ce que comprend la proposition') + tLignes(h) +
    h.cond([has('devisprop')], h.sub('Devis associés', PURPLE) + h.table({ id: 'devisprop', label: 'Devis', relation: REL.devisOpp, columns: [col('row.name', 'Devis'), col('row.createdon', 'Émis le', date), col('row.totalamount', 'Total', money)], grandTotal: ['row.totalamount'], accent: PURPLE, band: '#f3eefc' }), {}) +
    h.sub('Calendrier prévisionnel') +
    h.stable({ head: ['Phase', 'Contenu', 'Durée'], rows: [['Cadrage', 'Ateliers et validation du périmètre', '2 semaines'], ['Réalisation', 'Mise en œuvre et recette', '6 semaines'], ['Déploiement', 'Formation et accompagnement', '2 semaines']], widths: ['22%', '58%', '20%'], accent: NAVY }) +
    h.cond(
      [{ ref: 'record.estimatedvalue', op: 'ge', value: 50000 }],
      h.note('<strong>Modalités :</strong> paiement en trois échéances ; garantie de résultat sur 12 mois ; comité de pilotage mensuel.', 'info'),
      { elseif: [{ rules: [{ ref: 'record.estimatedvalue', op: 'ge', value: 10000 }], html: h.note('<strong>Modalités :</strong> paiement en deux échéances ; garantie de 6 mois.', 'info') }], otherwise: h.note('<strong>Modalités :</strong> paiement à 30 jours ; garantie de 3 mois.', 'info') },
    ) +
    h.btn(['Valider la proposition'], mailtoWith('Validation - ', 'record.name'), { bg: GREEN }) +
    h.btn(['Poser une question'], mailto('Question sur la proposition'), { bg: BLUE, size: 'sm' }) +
    h.sign() +
    h.foot('Proposition valable jusqu’à la date de décision souhaitée. Prix hors taxes.'),
}));


const quote = (html) => `<p style="border-left: 3px solid #9aa3b5; padding: 2px 14px; font-style: italic;">${html}</p>`;

T.push(make({
  name: 'Opportunité – Proposition personnalisée (paramètres)',
  entity: 'opportunity', categories: 'Client|Offre', mode: 'check', links: [LINKS.contactOpp, LINKS.compteOpp, LINKS.proprietaire],
  description: 'Proposition à compléter au clic : formule, remise (0 à 30 %), date de validité et message personnel.',
  params: [
    { key: 'offer', label: 'Formule', type: 'choice', required: true, choices: [{ value: 'essentiel', label: 'Essentiel' }, { value: 'pro', label: 'Pro' }, { value: 'premium', label: 'Premium' }], hint: 'Formule proposée au client' },
    { key: 'discount', label: 'Remise (%)', type: 'decimal', required: false, min: 0, max: 30, hint: 'Entre 0 et 30' },
    { key: 'valid_until', label: 'Valable jusqu’au', type: 'date', required: true, datePolicy: 'afterToday' },
    { key: 'message', label: 'Message personnel', type: 'text', required: false, lines: 4, hint: 'Facultatif : affiché sous la formule' },
  ],
  subject: ['Votre proposition ', '@param.offer', ' – ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Votre proposition', h.t('record.name'), BLUE) +
    `<p>Bonjour ${h.t('contact.firstname', { ifEmpty: '' })},</p><p>Voici notre proposition pour ${h.t('compte.name', { ifEmpty: 'votre entreprise' })}, dans la formule <strong>${h.t('param.offer')}</strong>.</p>` +
    h.cond([{ ref: 'param.message', op: 'notNull' }], quote(h.t('param.message')), {}) +
    h.kpis([
      { label: 'Investissement', html: h.t('record.estimatedvalue', { fmt: 'money', ifEmpty: 'Sur devis' }), color: BLUE },
      { label: 'Valable jusqu’au', html: h.t('param.valid_until', { fmt: 'date' }), color: ORANGE },
    ]) +
    h.cond([{ ref: 'param.discount', op: 'notNull' }], h.note(`<strong>Remise accordée :</strong> ${h.t('param.discount', { fmt: 'decimal' })} % sur le montant ci-dessus.`, 'ok'), {}) +
    h.cond(
      [{ ref: 'param.offer', op: 'eq', value: 'premium' }],
      h.note('<strong>Premium :</strong> chef de projet dédié, support prioritaire et revue trimestrielle.', 'info'),
      { elseif: [{ rules: [{ ref: 'param.offer', op: 'eq', value: 'pro' }], html: h.note('<strong>Pro :</strong> paramétrage, formation sur site et support par e-mail.', 'info') }], otherwise: h.note('<strong>Essentiel :</strong> prise en main en visio et documentation complète.', 'info') },
    ) +
    h.btn(['Valider la proposition'], mailtoWith('Validation - ', 'record.name'), { bg: GREEN }) +
    h.sign(),
}));

T.push(make({
  name: 'Contact – Invitation à un événement (paramètres)',
  entity: 'contact', categories: 'Client|Rendez-vous', mode: 'check', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Invitation : nom et date de l’événement, lieu, nombre de places et collègue invité (recherche d’un contact).',
  params: [
    { key: 'event_name', label: 'Nom de l’événement', type: 'text', required: true },
    { key: 'event_date', label: 'Date et heure', type: 'date', required: true, withTime: true, datePolicy: 'fromToday' },
    { key: 'place', label: 'Lieu', type: 'choice', required: true, choices: [{ value: 'site', label: 'Dans nos locaux' }, { value: 'client', label: 'Chez vous' }, { value: 'visio', label: 'En visioconférence' }] },
    { key: 'guests', label: 'Nombre de places', type: 'int', required: false, min: 1, max: 10, hint: 'De 1 à 10 places' },
    { key: 'colleague', label: 'Collègue invité', type: 'lookup', required: false, lookupTable: 'contact', maxRecords: 50, hint: 'Un autre contact du CRM à inviter' },
  ],
  subject: ['Invitation : ', '@param.event_name'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.bg(
      h.hero('Vous êtes invité(e)', h.t('param.event_name'), PURPLE) +
      h.title(`Bonjour ${h.t('record.firstname')},`) +
      `<p>Nous avons le plaisir de vous inviter à <strong>${h.t('param.event_name')}</strong>.</p>` +
      h.stable({
        head: ['Informations', 'Détail'],
        rows: [
          ['Date', h.t('param.event_date', { fmt: 'datetime' })],
          ['Lieu', h.t('param.place')],
          ['Places réservées', h.t('param.guests', { ifEmpty: '1' })],
        ],
        widths: ['32%', '68%'], accent: PURPLE,
      }) +
      h.cond([{ ref: 'param.place', op: 'eq', value: 'visio' }], h.note('Le lien de connexion vous sera envoyé la veille de l’événement.', 'info'), { otherwise: h.note('Merci de vous présenter 10 minutes avant le début.', 'info') }) +
      h.cond([{ ref: 'param.colleague', op: 'notNull' }], `<p>Nous avons également invité <strong>${h.t('param.colleague')}</strong> (${h.t('param.colleague.jobtitle', { ifEmpty: 'fonction non renseignée' })}, ${h.t('param.colleague.emailaddress1', { ifEmpty: 'sans e-mail' })}).</p>`, {}) +
      h.btn(['Je participe'], mailto('Participation - événement'), { bg: GREEN, align: 'center' }) +
      h.sign(),
      '#f3eefc',
    ),
}));

T.push(make({
  name: 'Compte – Compte rendu de réunion (paramètres)',
  entity: 'account', categories: 'Client|Suivi', mode: 'check', links: [LINKS.proprietaire],
  description: 'Compte rendu : date de la réunion, résumé, budget évoqué, contact sponsor et prochaine étape.',
  params: [
    { key: 'meeting_date', label: 'Date de la réunion', type: 'date', required: true, datePolicy: 'untilToday' },
    { key: 'summary', label: 'Résumé', type: 'text', required: true, lines: 6, hint: 'Points abordés pendant la réunion' },
    { key: 'budget', label: 'Budget évoqué', type: 'money', required: false, min: 0, max: 1000000, hint: 'De 0 à 1 000 000' },
    { key: 'sponsor', label: 'Contact sponsor', type: 'lookup', required: false, lookupTable: 'contact', maxRecords: 50 },
    { key: 'next_step', label: 'Prochaine étape', type: 'text', required: false },
  ],
  subject: ['Compte rendu de notre réunion – ', '@record.name'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Compte rendu de réunion', `Réunion du ${h.t('param.meeting_date', { fmt: 'date' })}`, NAVY) +
    `<p>Bonjour,</p><p>Merci pour le temps accordé à ${h.t('user.fullname')}. Voici l’essentiel de ce que nous avons abordé avec l’équipe de ${h.t('record.name')} :</p>` +
    quote(h.t('param.summary')) +
    h.cond([{ ref: 'param.budget', op: 'notNull' }], h.kpis([{ label: 'Budget évoqué', html: h.t('param.budget', { fmt: 'money' }), color: GREEN }]), {}) +
    h.cond([{ ref: 'param.sponsor', op: 'notNull' }], `<p>Votre sponsor sur ce projet : <strong>${h.t('param.sponsor')}</strong>, ${h.t('param.sponsor.jobtitle', { ifEmpty: 'fonction non renseignée' })}.</p>`, {}) +
    h.cond([{ ref: 'param.next_step', op: 'notNull' }], h.note(`<strong>Prochaine étape :</strong> ${h.t('param.next_step')}`, 'ok'), { otherwise: h.note('Nous reviendrons vers vous très prochainement avec les prochaines étapes.', 'info') }) +
    h.sign(),
}));

T.push(make({
  name: 'Opportunité – Relance personnalisée (paramètres)',
  entity: 'opportunity', categories: 'Client|Relance', mode: 'check', links: [LINKS.contactOpp, LINKS.compteOpp, LINKS.proprietaire],
  description: 'Relance au ton choisi (cordial ou ferme), avec échéance, téléphone et lien vers un document facultatifs.',
  params: [
    { key: 'tone', label: 'Ton du message', type: 'choice', required: true, choices: [{ value: 'cordial', label: 'Cordial' }, { value: 'ferme', label: 'Ferme' }] },
    { key: 'deadline', label: 'Réponse souhaitée avant le', type: 'date', required: true, datePolicy: 'afterToday' },
    { key: 'phone', label: 'Téléphone de rappel', type: 'phone', required: false },
    { key: 'doc', label: 'Lien vers la proposition', type: 'url', required: false, hint: 'Adresse https du document à consulter' },
  ],
  subject: ['Relance – ', '@record.name'], to: ['contact.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.hero('Relance', h.t('record.name'), ORANGE) +
    `<p>Bonjour ${h.t('contact.firstname', { ifEmpty: '' })},</p>` +
    h.cond(
      [{ ref: 'param.tone', op: 'eq', value: 'ferme' }],
      h.note(`<strong>Sans retour de votre part avant le ${h.t('param.deadline', { fmt: 'date' })}</strong>, nous devrons libérer les ressources prévues pour ${h.t('compte.name', { ifEmpty: 'votre projet' })}.`, 'danger'),
      { otherwise: `<p>Un petit rappel amical : pourriez-vous nous faire un retour avant le ${h.t('param.deadline', { fmt: 'date' })} ? Nous sommes à votre disposition pour toute question.</p>` },
    ) +
    h.cond([{ ref: 'param.phone', op: 'notNull' }], `<p>Vous pouvez aussi m’appeler directement au <strong>${h.t('param.phone')}</strong>.</p>`, {}) +
    h.cond([{ ref: 'param.doc', op: 'notNull' }], h.btn(['Consulter la proposition'], ['@param.doc'], { bg: BLUE }), {}) +
    h.sign(),
}));

T.push(make({
  name: 'Contact – Compte rendu de rendez-vous (paramètres)',
  entity: 'contact', categories: 'Client|Suivi', mode: 'check', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Compte rendu : date du rendez-vous, résumé, société concernée (recherche d’un compte), budget évoqué et prochaine relance.',
  params: [
    { key: 'meeting_date', label: 'Date du rendez-vous', type: 'date', required: true, datePolicy: 'untilToday', hint: 'Aujourd’hui ou avant' },
    { key: 'summary', label: 'Résumé des échanges', type: 'text', required: true, lines: 6, hint: 'Points abordés pendant le rendez-vous' },
    { key: 'company', label: 'Société concernée', type: 'lookup', required: false, lookupTable: 'account', maxRecords: 50, hint: 'Compte du CRM dont on parle' },
    { key: 'budget', label: 'Budget évoqué', type: 'money', required: false, min: 0, max: 1000000, hint: 'De 0 à 1 000 000' },
    { key: 'next_date', label: 'Prochaine relance', type: 'date', required: false, datePolicy: 'afterToday' },
    { key: 'next_step', label: 'Prochaine étape', type: 'text', required: false },
  ],
  subject: ['Compte rendu de notre rendez-vous du ', '@param.meeting_date'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.bg(
      h.hero('Compte rendu', `Rendez-vous du ${h.t('param.meeting_date', { fmt: 'date' })}`, NAVY) +
      h.title(`Bonjour ${h.t('record.firstname', { ifEmpty: '' })},`) +
      `<p>Merci pour le temps que vous m’avez accordé. Voici l’essentiel de ce que nous avons abordé :</p>` +
      quote(h.t('param.summary')) +
      h.cond([{ ref: 'param.company', op: 'notNull' }], h.note(`<strong>Société concernée :</strong> ${h.t('param.company')} (${h.t('param.company.address1_city', { ifEmpty: 'ville non renseignée' })}, ${h.t('param.company.telephone1', { ifEmpty: 'téléphone non renseigné' })}).`, 'info'), {}) +
      h.cond([{ ref: 'param.budget', op: 'notNull' }], h.kpis([{ label: 'Budget évoqué', html: h.t('param.budget', { fmt: 'money' }), color: GREEN }]), {}) +
      h.sub('Suite à donner') +
      h.stable({
        head: ['Action', 'Responsable', 'Échéance'],
        rows: [
          [h.t('param.next_step', { ifEmpty: 'Point d’étape' }), h.t('user.fullname'), h.t('param.next_date', { fmt: 'date', ifEmpty: 'À convenir' })],
          ['Envoi de ce compte rendu', h.t('user.fullname'), h.t('param.meeting_date', { fmt: 'date' })],
        ],
        widths: ['50%', '28%', '22%'], accent: NAVY,
      }) +
      h.cond([{ ref: 'param.next_date', op: 'notNull' }], h.btn(['Je confirme la prochaine échéance'], mailto('Confirmation - prochaine relance'), { bg: GREEN, align: 'center' }), { otherwise: h.btn(['Proposer une date'], mailto('Proposition de date'), { bg: BLUE, align: 'center' }) }) +
      h.sign(),
      '#f4f6fb',
    ),
}));

T.push(make({
  name: 'Contact – Présentation d’un collègue (paramètres)',
  entity: 'contact', categories: 'Client|Prospection', mode: 'check', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Présente un collègue du CRM au contact : motif de la mise en relation, date proposée pour un premier échange et mode de contact.',
  params: [
    { key: 'colleague', label: 'Collègue à présenter', type: 'lookup', required: true, lookupTable: 'contact', maxRecords: 50, hint: 'Contact du CRM mis en relation' },
    { key: 'reason', label: 'Motif de la mise en relation', type: 'text', required: true, lines: 3 },
    { key: 'first_call', label: 'Premier échange proposé', type: 'date', required: false, withTime: true, datePolicy: 'afterToday' },
    { key: 'channel', label: 'Mode de contact', type: 'choice', required: true, choices: [{ value: 'phone', label: 'Téléphone' }, { value: 'visio', label: 'Visioconférence' }, { value: 'mail', label: 'E-mail' }] },
  ],
  subject: ['Je vous présente ', '@param.colleague'], to: ['record.emailaddress1'], cc: ['param.colleague.emailaddress1', 'proprietaire.internalemailaddress'],
  build: (h) =>
    h.bg(
      h.hero('Mise en relation', h.t('param.colleague'), PURPLE) +
      h.title(`Bonjour ${h.t('record.firstname', { ifEmpty: '' })},`) +
      `<p>Je souhaite vous mettre en relation avec <strong>${h.t('param.colleague')}</strong>.</p>` +
      quote(h.t('param.reason')) +
      h.sub('Ses coordonnées') +
      h.stable({
        head: ['Information', 'Détail'],
        rows: [
          ['Fonction', h.t('param.colleague.jobtitle', { ifEmpty: 'Non renseignée' })],
          ['E-mail', h.t('param.colleague.emailaddress1', { ifEmpty: 'Non renseigné' })],
          ['Téléphone', h.t('param.colleague.telephone1', { ifEmpty: 'Non renseigné' })],
        ],
        widths: ['32%', '68%'], accent: PURPLE,
      }) +
      h.cond([{ ref: 'param.channel', op: 'eq', value: 'visio' }], h.note('L’échange se fera en visioconférence : le lien vous sera envoyé avant la date convenue.', 'info'), { otherwise: h.cond([{ ref: 'param.channel', op: 'eq', value: 'phone' }], h.note('Il vous appellera directement sur votre numéro.', 'info'), { otherwise: h.note('Vous pouvez lui répondre directement par e-mail.', 'info') }) }) +
      h.cond([{ ref: 'param.first_call', op: 'notNull' }], `<p>Proposition de premier échange : <strong>${h.t('param.first_call', { fmt: 'datetime' })}</strong>.</p>`, {}) +
      h.sign(),
      '#f3eefc',
    ),
}));

T.push(make({
  name: 'Contact – Relance pour un document (paramètres)',
  entity: 'contact', categories: 'Client|Relance', mode: 'check', links: [LINKS.compteDuContact, LINKS.proprietaire],
  description: 'Relance d’un document à signer ou à renvoyer : ton choisi, date limite, lien du document et téléphone de rappel.',
  params: [
    { key: 'doc_name', label: 'Nom du document', type: 'text', required: true },
    { key: 'deadline', label: 'À retourner avant le', type: 'date', required: true, datePolicy: 'afterToday' },
    { key: 'tone', label: 'Ton du message', type: 'choice', required: true, choices: [{ value: 'cordial', label: 'Cordial' }, { value: 'ferme', label: 'Ferme' }] },
    { key: 'link', label: 'Lien du document', type: 'url', required: false, hint: 'Adresse https du document' },
    { key: 'phone', label: 'Téléphone de rappel', type: 'phone', required: false },
  ],
  subject: ['Document à retourner : ', '@param.doc_name'], to: ['record.emailaddress1'], cc: ['proprietaire.internalemailaddress'],
  build: (h) =>
    h.bg(
      h.hero('Relance', h.t('param.doc_name'), ORANGE) +
      h.title(`Bonjour ${h.t('record.firstname', { ifEmpty: '' })},`) +
      h.cond(
        [{ ref: 'param.tone', op: 'eq', value: 'ferme' }],
        h.note(`<strong>Sans retour avant le ${h.t('param.deadline', { fmt: 'date' })}</strong>, nous ne pourrons pas poursuivre le traitement de votre dossier.`, 'danger'),
        { otherwise: `<p>Petit rappel amical : pourriez-vous nous retourner « ${h.t('param.doc_name')} » avant le ${h.t('param.deadline', { fmt: 'date' })} ?</p>` },
      ) +
      h.cond([{ ref: 'param.link', op: 'notNull' }], h.btn(['Consulter le document'], ['@param.link'], { bg: BLUE, align: 'center' }), {}) +
      h.cond([{ ref: 'param.phone', op: 'notNull' }], `<p>Pour toute question, appelez-moi au <strong>${h.t('param.phone')}</strong>.</p>`, {}) +
      h.sign(),
      '#fff7ec',
    ),
}));


const META = {
  'Contact – Bienvenue et présentation': { category: 'Premier contact', order: 10 },
  'Contact – Proposition de rendez-vous': { category: 'Premier contact', order: 20 },
  'Contact – Suite à notre échange téléphonique': { category: 'Suivi client', order: 10 },
  'Contact – Remerciements après rendez-vous': { category: 'Suivi client', order: 20 },
  'Contact – Suivi de vos demandes de support': { category: 'Suivi client', order: 30 },
  'Contact – Invitation à notre prochain webinaire': { category: 'Marketing', order: 10 },
  'Contact – Invitation à un événement (paramètres)': { category: 'Marketing', order: 20 },
  'Contact – Rappel interne : relancer ce contact': { category: '', order: 10 },
  'Contact – Compte rendu de rendez-vous (paramètres)': { category: 'Suivi client', order: 40 },
  'Contact – Relance pour un document (paramètres)': { category: 'Suivi client', order: 50 },
  'Contact – Présentation d’un collègue (paramètres)': { category: 'Premier contact', order: 30 },
  'Compte – Bienvenue chez nos clients': { category: 'Premier contact', order: 10 },
  'Compte – Revue trimestrielle des opportunités': { category: 'Suivi client', order: 10 },
  'Compte – Compte rendu de réunion (paramètres)': { category: 'Suivi client', order: 20 },
  'Compte – Enquête de satisfaction': { category: 'Suivi client', order: 30 },
  'Compte – Renouvellement de contrat': { category: 'Suivi client', order: 40 },
  'Compte – Récapitulatif interne des contacts': { category: '', order: 10 },
  'Compte – Nouveau compte attribué (interne)': { category: '', order: 20 },
  'Compte – Alerte support (interne)': { category: '', order: 30 },
  'Opportunité – Confirmation de démonstration': { category: 'Avant-vente', order: 10 },
  'Opportunité – Proposition commerciale détaillée': { category: 'Offres', order: 10 },
  'Opportunité – Proposition personnalisée (paramètres)': { category: 'Offres', order: 20 },
  'Opportunité – Confirmation de notre offre': { category: 'Offres', order: 30 },
  'Opportunité – Relance de devis': { category: 'Relances', order: 10 },
  'Opportunité – Relance personnalisée (paramètres)': { category: 'Relances', order: 20 },
  'Opportunité – Merci : affaire gagnée': { category: 'Clôture', order: 10 },
  'Opportunité – Clôture : affaire perdue': { category: 'Clôture', order: 20 },
  'Opportunité – Alerte interne : affaire à risque': { category: '', order: 10 },
  'Opportunité – Nouvelle opportunité assignée (interne)': { category: '', order: 20 },
};
for (const t of T) {
  const m = META[t.name];
  t.tags = String(t.categories).split('|').filter(Boolean);
  t.category = m?.category ?? '';
  t.order = m?.order ?? null;
}
writeFileSync(new URL('./contact-templates.json', import.meta.url), JSON.stringify(T.filter((t) => t.entity === 'contact'), null, 1));

writeFileSync(new URL('./param-templates.json', import.meta.url), JSON.stringify(T.filter((t) => t.params.length), null, 1));
writeFileSync(new URL('./templates.json', import.meta.url), JSON.stringify(T, null, 1));
console.log(`${T.length} modèles écrits dans seed/templates.json`);
for (const t of T) console.log(`- ${t.entity.padEnd(11)} ${t.name} (${t.json.length} octets)`);

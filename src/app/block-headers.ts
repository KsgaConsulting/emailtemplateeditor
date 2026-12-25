import { Def, conditionParts, esc } from './model';
import { tr } from './i18n';

export function condHeader(def: Def, id: string): string {
  const p = conditionParts(def, id);
  const actions =
    '<span class="grow"></span>' +
    `<button type="button" class="mod" data-action="add-elseif" title="${esc(tr('Ajouter une branche « Sinon si » entre « Alors » et « Sinon »'))}">${esc(tr('+ Sinon si'))}</button>` +
    `<button type="button" class="mod" data-action="edit-cond">${esc(tr('Modifier'))}</button>` +
    `<button type="button" class="mod" data-action="del-cond" aria-label="${esc(tr('Supprimer la condition'))}">${esc(tr('Supprimer'))}</button>`;
  if (!p) return `<span>${esc(tr('Condition introuvable : {0}', id))}</span>${actions}`;
  return `<span>${esc(tr('SI'))}</span>` + p.items.map((t, i) => (i ? `<span>${p.logic}</span>` : '') + `<span class="tag am">${esc(t)}</span>`).join('') + actions;
}

export function elseifHeader(def: Def, id: string): string {
  const p = conditionParts(def, id);
  const actions =
    '<span class="grow"></span>' +
    `<button type="button" class="mod" data-action="edit-elseif">${esc(tr('Modifier'))}</button>` +
    `<button type="button" class="mod" data-action="del-elseif" aria-label="${esc(tr('Supprimer la branche Sinon si'))}">${esc(tr('Supprimer'))}</button>`;
  if (!p) return `<span>${esc(tr('SINON SI : condition introuvable {0}', id))}</span>${actions}`;
  return `<span>${esc(tr('SINON SI'))}</span>` + p.items.map((t, i) => (i ? `<span>${p.logic}</span>` : '') + `<span class="tag am">${esc(t)}</span>`).join('') + actions;
}

export function tableHeader(def: Def, id: string): string {
  const t = (def.model?.tables ?? []).find((x: Def) => x.id === id);
  const actions =
    '<span class="grow"></span>' +
    `<button type="button" class="mod" data-action="edit-table">${esc(tr('Modifier'))}</button>` +
    `<button type="button" class="mod" data-action="del-table" aria-label="${esc(tr('Supprimer le tableau'))}">${esc(tr('Supprimer'))}</button>`;
  if (!t) return `<div class="bh" data-ui><span>${esc(tr('TABLEAU introuvable : {0}', id))}</span>${actions}</div>`;
  const heads = (t.columns ?? []).map((c: Def) => `<th>${esc(c.header ?? c.ref)}</th>`).join('');
  return (
    `<div class="bh" data-ui><span>${esc(tr('TABLEAU'))}</span><span style="font-weight:450">${esc(tr('une ligne par {0}', t.label ?? t.id))}</span>${actions}</div>` +
    `<div class="tw" data-ui><table class="ttab"><tr>${heads}</tr></table></div>`
  );
}

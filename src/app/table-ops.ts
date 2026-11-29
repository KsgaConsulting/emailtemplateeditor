
export interface GridCell {
  el: HTMLTableCellElement;
  r: number;
  c: number;
  rs: number;
  cs: number;
}

export interface Grid {
  cells: GridCell[];
  map: (GridCell | undefined)[][];
  rows: number;
  cols: number;
}

export type BorderMode = 'none' | 'all' | 'outer' | 'inner' | 'horizontal' | 'vertical';

export function buildGrid(table: HTMLTableElement): Grid {
  const trs = Array.from(table.rows);
  const map: (GridCell | undefined)[][] = trs.map(() => []);
  const cells: GridCell[] = [];
  trs.forEach((tr, r) => {
    let c = 0;
    for (const el of Array.from(tr.cells)) {
      while (map[r][c]) c++;
      const rs = Math.max(1, el.rowSpan || 1);
      const cs = Math.max(1, el.colSpan || 1);
      const gc: GridCell = { el, r, c, rs, cs };
      cells.push(gc);
      for (let i = 0; i < rs; i++) {
        if (!map[r + i]) break;
        for (let j = 0; j < cs; j++) map[r + i][c + j] = gc;
      }
      c += cs;
    }
  });
  const cols = Math.max(0, ...map.map((row) => row.length));
  return { cells, map, rows: trs.length, cols };
}

export function gridCellOf(grid: Grid, el: HTMLTableCellElement): GridCell | undefined {
  return grid.cells.find((g) => g.el === el);
}

function newCell(like?: HTMLTableCellElement): HTMLTableCellElement {
  const td = document.createElement('td');
  const style = like?.getAttribute('style');
  if (style) td.setAttribute('style', style);
  td.innerHTML = '<br>';
  return td;
}

function setSpan(el: HTMLTableCellElement, rs: number, cs: number): void {
  if (rs > 1) el.setAttribute('rowspan', String(rs)); else el.removeAttribute('rowspan');
  if (cs > 1) el.setAttribute('colspan', String(cs)); else el.removeAttribute('colspan');
}

function placeInRow(table: HTMLTableElement, grid: Grid, r: number, col: number, cell: HTMLTableCellElement): void {
  const tr = table.rows[r];
  const next = grid.cells.filter((g) => g.r === r && g.c >= col).sort((a, b) => a.c - b.c)[0];
  if (next) tr.insertBefore(cell, next.el);
  else tr.appendChild(cell);
}

export function insertRow(table: HTMLTableElement, ref: GridCell, after: boolean): HTMLTableCellElement {
  const g = buildGrid(table);
  const idx = after ? ref.r + ref.rs : ref.r;
  const tr = document.createElement('tr');
  let first: HTMLTableCellElement | null = null;
  for (let c = 0; c < g.cols; c++) {
    const above = idx > 0 ? g.map[idx - 1]?.[c] : undefined;
    const below = idx < g.rows ? g.map[idx]?.[c] : undefined;
    if (above && below && above === below) {
      if (above.c === c) setSpan(above.el, above.rs + 1, above.cs);
      c += above.cs - 1;
      continue;
    }
    const like = g.map[ref.r]?.[c]?.el;
    const td = newCell(like);
    first ??= td;
    tr.appendChild(td);
  }
  const rowsEl = Array.from(table.rows);
  if (idx < rowsEl.length) rowsEl[idx].before(tr);
  else rowsEl[rowsEl.length - 1].after(tr);
  return first ?? ref.el;
}

export function deleteRow(table: HTMLTableElement, ref: GridCell): HTMLTableCellElement | null {
  const g = buildGrid(table);
  if (g.rows <= 1) {
    table.remove();
    return null;
  }
  const r = ref.r;
  const seen = new Set<GridCell>();
  for (let c = 0; c < g.cols; c++) {
    const gc = g.map[r]?.[c];
    if (!gc || seen.has(gc)) continue;
    seen.add(gc);
    if (gc.r < r) {
      setSpan(gc.el, gc.rs - 1, gc.cs);
    } else if (gc.rs > 1) {
      setSpan(gc.el, gc.rs - 1, gc.cs);
      placeInRow(table, g, r + 1, gc.c, gc.el);
    }
  }
  table.rows[r].remove();
  const near = table.rows[Math.min(r, table.rows.length - 1)];
  return (near?.cells[0] as HTMLTableCellElement | undefined) ?? null;
}

export function insertColumn(table: HTMLTableElement, ref: GridCell, after: boolean): HTMLTableCellElement {
  const g = buildGrid(table);
  const idx = after ? ref.c + ref.cs : ref.c;
  let first: HTMLTableCellElement | null = null;
  for (let r = 0; r < g.rows; r++) {
    const left = idx > 0 ? g.map[r]?.[idx - 1] : undefined;
    const right = idx < g.cols ? g.map[r]?.[idx] : undefined;
    if (left && right && left === right) {
      if (left.r === r) setSpan(left.el, left.rs, left.cs + 1);
      continue;
    }
    const td = newCell(g.map[r]?.[ref.c]?.el);
    first ??= td;
    placeInRow(table, g, r, idx, td);
  }
  return first ?? ref.el;
}

export function deleteColumn(table: HTMLTableElement, ref: GridCell): HTMLTableCellElement | null {
  const g = buildGrid(table);
  if (g.cols <= 1) {
    table.remove();
    return null;
  }
  const seen = new Set<GridCell>();
  for (let r = 0; r < g.rows; r++) {
    const gc = g.map[r]?.[ref.c];
    if (!gc || seen.has(gc)) continue;
    seen.add(gc);
    if (gc.cs > 1) setSpan(gc.el, gc.rs, gc.cs - 1);
    else gc.el.remove();
  }
  Array.from(table.rows).forEach((tr) => { if (!tr.cells.length && !table.querySelector('[rowspan]')) tr.remove(); });
  const rowEl = table.rows[Math.min(ref.r, table.rows.length - 1)];
  return (rowEl?.cells[Math.min(ref.c, Math.max(0, (rowEl?.cells.length ?? 1) - 1))] as HTMLTableCellElement | undefined) ?? null;
}

export function mergeCells(table: HTMLTableElement, els: HTMLTableCellElement[]): HTMLTableCellElement | null {
  const g = buildGrid(table);
  const picked = els.map((e) => gridCellOf(g, e)).filter((x): x is GridCell => !!x);
  if (picked.length < 2) return picked[0]?.el ?? null;
  let r1 = Math.min(...picked.map((p) => p.r));
  let c1 = Math.min(...picked.map((p) => p.c));
  let r2 = Math.max(...picked.map((p) => p.r + p.rs - 1));
  let c2 = Math.max(...picked.map((p) => p.c + p.cs - 1));
  for (let changed = true; changed; ) {
    changed = false;
    for (const gc of g.cells) {
      const overlaps = gc.r <= r2 && gc.r + gc.rs - 1 >= r1 && gc.c <= c2 && gc.c + gc.cs - 1 >= c1;
      if (!overlaps) continue;
      if (gc.r < r1) { r1 = gc.r; changed = true; }
      if (gc.c < c1) { c1 = gc.c; changed = true; }
      if (gc.r + gc.rs - 1 > r2) { r2 = gc.r + gc.rs - 1; changed = true; }
      if (gc.c + gc.cs - 1 > c2) { c2 = gc.c + gc.cs - 1; changed = true; }
    }
  }
  const target = g.map[r1][c1];
  if (!target) return null;
  const inside = new Set<GridCell>();
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const gc = g.map[r]?.[c]; if (gc) inside.add(gc); }
  for (const gc of inside) {
    if (gc === target) continue;
    const text = (gc.el.textContent ?? '').trim();
    const hasData = gc.el.querySelector('[data-ksga],img');
    if (text || hasData) {
      if ((target.el.textContent ?? '').trim() || target.el.querySelector('[data-ksga],img')) target.el.appendChild(document.createElement('br'));
      Array.from(gc.el.childNodes).forEach((n) => { if (!(n.nodeName === 'BR' && !text)) target.el.appendChild(n); });
    }
    gc.el.remove();
  }
  if (target.el.childNodes.length > 1 && target.el.firstChild?.nodeName === 'BR') target.el.firstChild.remove();
  setSpan(target.el, r2 - r1 + 1, c2 - c1 + 1);
  return target.el;
}

export function mergeNeighbor(table: HTMLTableElement, ref: GridCell, dir: 'right' | 'down'): HTMLTableCellElement | null {
  const g = buildGrid(table);
  const neighbor = dir === 'right' ? g.map[ref.r]?.[ref.c + ref.cs] : g.map[ref.r + ref.rs]?.[ref.c];
  return neighbor ? mergeCells(table, [ref.el, neighbor.el]) : ref.el;
}

export function splitCell(table: HTMLTableElement, ref: GridCell): HTMLTableCellElement {
  if (ref.rs === 1 && ref.cs === 1) return ref.el;
  const g = buildGrid(table);
  const added: { r: number; c: number; el: HTMLTableCellElement }[] = [];
  for (let r = ref.r; r < ref.r + ref.rs; r++) {
    for (let c = ref.c; c < ref.c + ref.cs; c++) {
      if (r === ref.r && c === ref.c) continue;
      added.push({ r, c, el: newCell(ref.el) });
    }
  }
  setSpan(ref.el, 1, 1);
  const byRow = new Map<number, typeof added>();
  added.forEach((a) => byRow.set(a.r, [...(byRow.get(a.r) ?? []), a]));
  for (const [r, list] of byRow) {
    for (const a of list.sort((x, y) => x.c - y.c)) {
      const tr = table.rows[r];
      const originals = g.cells.filter((x) => x.r === r && x.el !== ref.el && x.c > a.c).sort((x, y) => x.c - y.c)[0];
      const placedBefore = list.filter((x) => x.c > a.c && x.el.parentElement === tr).sort((x, y) => x.c - y.c)[0];
      const anchor = placedBefore?.el ?? originals?.el;
      if (anchor && anchor.parentElement === tr) tr.insertBefore(a.el, anchor);
      else if (r === ref.r) ref.el.after(a.el);
      else tr.appendChild(a.el);
    }
  }
  return ref.el;
}

export function columnCells(table: HTMLTableElement, col: number): HTMLTableCellElement[] {
  const g = buildGrid(table);
  const seen = new Set<GridCell>();
  const out: HTMLTableCellElement[] = [];
  for (let r = 0; r < g.rows; r++) {
    const gc = g.map[r]?.[col];
    if (gc && !seen.has(gc)) {
      seen.add(gc);
      out.push(gc.el);
    }
  }
  return out;
}

export function setCellStyle(el: HTMLElement, prop: string, value: string | null): void {
  if (value === null || value === '') el.style.removeProperty(prop);
  else el.style.setProperty(prop, value);
  if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
}

export function alignCells(els: HTMLElement[], align: 'left' | 'center' | 'right'): void {
  els.forEach((el) => {
    el.removeAttribute('align');
    setCellStyle(el, 'text-align', align);
  });
}

export function verticalAlign(els: HTMLElement[], v: 'top' | 'middle' | 'bottom'): void {
  els.forEach((el) => setCellStyle(el, 'vertical-align', v));
}

export function setBackground(els: HTMLElement[], color: string | null): void {
  els.forEach((el) => {
    el.removeAttribute('data-lk');
    setCellStyle(el, 'background-color', color);
    if (color) el.setAttribute('bgcolor', color); else el.removeAttribute('bgcolor');
  });
}

export interface BorderCfg {
  mode: BorderMode;
  style: 'solid' | 'dashed' | 'dotted' | 'double';
  width: number;
  color: string;
}

export const DEFAULT_BORDERS: BorderCfg = { mode: 'all', style: 'solid', width: 1, color: '#cfd5e3' };

const BORDER_PROPS = ['border', 'border-top', 'border-right', 'border-bottom', 'border-left'];

export function readBorders(table: HTMLTableElement): BorderCfg {
  const raw = table.getAttribute('data-borders');
  if (raw) {
    const [mode, style, width, color] = raw.split('|');
    if (mode) return { mode: mode as BorderMode, style: (style as BorderCfg['style']) || 'solid', width: Number(width) || 1, color: color || DEFAULT_BORDERS.color };
  }
  const td = table.querySelector('td,th') as HTMLElement | null;
  const has = BORDER_PROPS.some((p) => !!td?.style.getPropertyValue(p));
  return { ...DEFAULT_BORDERS, mode: has ? 'all' : 'none' };
}

export function applyBorders(table: HTMLTableElement, cfg: BorderCfg): void {
  const g = buildGrid(table);
  const line = `${cfg.width}px ${cfg.style} ${cfg.color}`;
  setCellStyle(table, 'border-collapse', 'collapse');
  table.removeAttribute('border');
  table.setAttribute('data-borders', `${cfg.mode}|${cfg.style}|${cfg.width}|${cfg.color}`);
  for (const gc of g.cells) {
    const el = gc.el;
    BORDER_PROPS.forEach((p) => el.style.removeProperty(p));
    const top = gc.r === 0;
    const bottom = gc.r + gc.rs >= g.rows;
    const left = gc.c === 0;
    const right = gc.c + gc.cs >= g.cols;
    switch (cfg.mode) {
      case 'all':
        el.style.setProperty('border', line);
        break;
      case 'outer':
        if (top) el.style.setProperty('border-top', line);
        if (bottom) el.style.setProperty('border-bottom', line);
        if (left) el.style.setProperty('border-left', line);
        if (right) el.style.setProperty('border-right', line);
        break;
      case 'inner':
        if (!top) el.style.setProperty('border-top', line);
        if (!left) el.style.setProperty('border-left', line);
        break;
      case 'horizontal':
        el.style.setProperty('border-bottom', line);
        if (top) el.style.setProperty('border-top', line);
        break;
      case 'vertical':
        el.style.setProperty('border-left', line);
        if (right) el.style.setProperty('border-right', line);
        break;
      default:
        break;
    }
    if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
  }
}

export function reapplyBorders(table: HTMLTableElement): void {
  if (table.getAttribute('data-borders')) applyBorders(table, readBorders(table));
}

export function newTableHtml(rows: number, cols: number, opts: { trailing?: boolean } = {}): string {
  const cell = '<td style="padding:6px 10px;vertical-align:top"><br></td>';
  const tr = `<tr>${cell.repeat(cols)}</tr>`;
  return `<table style="border-collapse:collapse;width:100%"><tbody>${tr.repeat(rows)}</tbody></table>${opts.trailing === false ? '' : '<p><br></p>'}`;
}

export interface TableLook {
  header: boolean;
  zebra: boolean;
  accent: string;
  pad: number;
  full: boolean;
}

export const DEFAULT_LOOK: TableLook = { header: false, zebra: false, accent: '#2748c9', pad: 6, full: true };
const ZEBRA = '#f4f6fb';

export function readLook(table: HTMLTableElement): TableLook {
  const raw = table.getAttribute('data-look');
  if (!raw) return { ...DEFAULT_LOOK };
  const [h, z, accent, pad, full] = raw.split('|');
  return { header: h === '1', zebra: z === '1', accent: /^#[0-9a-fA-F]{6}$/.test(accent ?? '') ? accent : DEFAULT_LOOK.accent, pad: Number(pad) || DEFAULT_LOOK.pad, full: full !== '0' };
}

export function applyLook(table: HTMLTableElement, look: TableLook): void {
  const g = buildGrid(table);
  table.setAttribute('data-look', `${look.header ? 1 : 0}|${look.zebra ? 1 : 0}|${look.accent}|${look.pad}|${look.full ? 1 : 0}`);
  setCellStyle(table, 'width', look.full ? '100%' : 'auto');
  const light = look.accent;
  const ink = (() => {
    const [r, gg, b] = [1, 3, 5].map((i) => parseInt(light.slice(i, i + 2), 16));
    return (r * 299 + gg * 587 + b * 114) / 1000 > 150 ? '#1b2030' : '#ffffff';
  })();
  for (const gc of g.cells) {
    const el = gc.el;
    if (el.getAttribute('data-lk')) {
      ['background-color', 'color', 'font-weight'].forEach((p) => el.style.removeProperty(p));
      el.removeAttribute('data-lk');
      el.removeAttribute('bgcolor');
    }
    el.style.setProperty('padding', `${look.pad}px ${look.pad + 4}px`);
    const isHeader = look.header && gc.r === 0;
    const band = look.zebra && gc.r - (look.header ? 1 : 0) >= 0 && (gc.r - (look.header ? 1 : 0)) % 2 === 1;
    if (isHeader) {
      if (!el.style.getPropertyValue('background-color')) {
        el.style.setProperty('background-color', look.accent);
        el.setAttribute('bgcolor', look.accent);
        el.style.setProperty('color', ink);
        el.style.setProperty('font-weight', '600');
        el.setAttribute('data-lk', 'h');
      }
    } else if (band && !el.style.getPropertyValue('background-color')) {
      el.style.setProperty('background-color', ZEBRA);
      el.setAttribute('bgcolor', ZEBRA);
      el.setAttribute('data-lk', 'z');
    }
    if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
  }
}

export function reapplyLook(table: HTMLTableElement): void {
  if (table.getAttribute('data-look')) applyLook(table, readLook(table));
}


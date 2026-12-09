// Explorer of what a cell-type context switches off: blocked reactions (with pathway, the GPR rule, the genes not
// detected and why the rule fails) and genes not detected (with the reactions they block and their pathways).
// Filterable, sortable, CSV export; a gene can be switched back on in place.
// Used in the app (Cell type section) and in the catalogue page (contexts.html).

import { t } from "../i18n.js";
import { offGenesOf } from "../core/contexts.js";
import { gprBlockReason } from "../core/gpr.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const MAX_ROWS = 400;

/** A column label is either an i18n key or { text } for a string that is already in the right language. */
const label = (l) => (l && typeof l === "object" ? String(l.text) : t(l));

/**
 * Generic tabbed table: tabs = { key: { label, cols: [[field, label, numeric?, kind?]], rows: [{...}] } }, with a
 * filter, sortable columns, CSV export and clickable cells (opts.link(field, row) -> { attr, value } or null).
 * A column of kind "toggle" draws a checkbox per row, keyed by that column's own field, driven by
 * opts.toggle = { get(key), set(key, on), title }.
 */
export function renderTabs(box, tabs, opts = {}) {
  let tab = opts.tab && tabs[opts.tab] ? opts.tab : Object.keys(tabs)[0], key = null, dir = 1;
  // Every button says type="button": inside a <form method="dialog"> (the explorer dialog) a button without one
  // defaults to submit, so switching tab would close the dialog.
  const keys = Object.keys(tabs);
  box.innerHTML = `<div class="ctt"><div class="ctt-bar">${keys.length > 1 ? keys.map((k) => `<button type="button" data-tab="${k}">${esc(tabs[k].label)}</button>`).join("") : ""}
    <input type="search" placeholder="${esc(opts.filterPh || t("ctt.filter"))}" autocomplete="off" spellcheck="false"><button type="button" data-csv>${t("ctt.csv")}</button></div>
    <div class="ctt-count"></div><div class="ctt-scroll"><table><thead><tr></tr></thead><tbody></tbody></table></div>${opts.note ? `<p class="ctt-note">${opts.note}</p>` : ""}</div>`;
  const q = box.querySelector("input"), head = box.querySelector("thead tr"), body = box.querySelector("tbody"), count = box.querySelector(".ctt-count");
  const visible = () => {
    const T = tabs[tab], words = norm(q.value).split(/\s+/).filter(Boolean);
    let rows = T.rows.filter((r) => { const hay = norm(T.cols.map(([k]) => r[k]).join(" | ")); return words.every((w) => hay.includes(w)); });
    if (key) rows = rows.slice().sort((a, b) => dir * (typeof a[key] === "number" ? a[key] - b[key] : String(a[key]).localeCompare(String(b[key]))));
    return rows;
  };
  const render = () => {
    const T = tabs[tab];
    box.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    head.innerHTML = T.cols.map(([k, l]) => `<th data-k="${k}">${esc(label(l))}${key === k ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("");
    const rows = visible();
    count.textContent = t("ctt.showing", { n: Math.min(rows.length, MAX_ROWS), total: rows.length });
    body.innerHTML = rows.slice(0, MAX_ROWS).map((r) => "<tr>" + T.cols.map(([k, , num, kind]) => {
      if (kind === "toggle" && opts.toggle) {
        return `<td class="num"><input type="checkbox" data-tg="${esc(r[k])}"${opts.toggle.get(r[k]) ? " checked" : ""}${opts.toggle.title ? ` title="${esc(opts.toggle.title)}"` : ""}></td>`;
      }
      if (kind === "act" && opts.act) {
        return `<td class="num"><button type="button" class="ctt-act" data-ac="${esc(r[k])}" title="${esc(opts.act.title || "")}">${esc(opts.act.label || "…")}</button></td>`;
      }
      const v = esc(r[k]), ln = opts.link?.(k, r);
      return ln ? `<td><span class="linkish" ${ln.attr}="${esc(ln.value)}">${v}</span></td>` : `<td${num ? ' class="num"' : ""}>${v}</td>`;
    }).join("") + "</tr>").join("");
  };
  box.querySelector(".ctt-bar").onclick = (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; key = null; render(); }
    if (b.hasAttribute("data-csv")) {
      const T = tabs[tab], rows = visible(), cell = (x) => `"${String(x).replace(/"/g, '""')}"`;
      const csv = [T.cols.map(([, l]) => cell(label(l))).join(","), ...rows.map((r) => T.cols.map(([k]) => cell(r[k])).join(","))].join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `${(opts.name || "table").replace(/[^\w.-]+/g, "_")}_${tab}.csv`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  };
  head.onclick = (ev) => { const k = ev.target.closest("th")?.dataset.k; if (!k) return; dir = key === k ? -dir : 1; key = k; render(); };
  body.onclick = (ev) => {
    const ac = ev.target.closest("[data-ac]");
    if (ac) { opts.act?.run(ac.dataset.ac); return; }
    if (ev.target.closest("[data-tg]")) return;                      // handled on change, not on click
    const el = ev.target.closest("[data-j],[data-g]");
    if (!el) return;
    if (el.dataset.j !== undefined) opts.onRxn?.(+el.dataset.j); else opts.onGene?.(el.dataset.g);
  };
  body.onchange = (ev) => {
    const cb = ev.target.closest("[data-tg]");
    if (cb && opts.toggle) opts.toggle.set(cb.dataset.tg, cb.checked);
  };
  q.oninput = render;
  render();
  return { refresh: render, tab: () => tab, query: () => q.value, setQuery: (v) => { q.value = v; render(); } };
}

/** One line saying which alternatives of a GPR rule fail, and because of which genes. */
function whyText(rule, off, complexes) {
  const why = gprBlockReason(rule, off, { complexes });
  if (!why.length) return "";
  if (why.length > 1) return t("ctt.whyAlts", { n: why.length, list: why.map((w) => w.missing.join(" + ")).join(" | ") });
  const w = why[0];
  if (w.nParts > 1) return t("ctt.whyComplex", { k: w.nFail, n: w.nParts, list: w.missing.join(", ") });
  return t("ctt.why1", { g: w.missing.join(", ") });
}

/**
 * What a context switches off: blocked reactions and genes not detected.
 * @param opts { name: for the CSV file, onRxn(j), onGene(sym), complexes: "complexes by majority" mode,
 *               ruleOff: the off set exactly as blockedReactions() saw it, when it differs from the gene list
 *                        (in "complexes" mode mitochondrial genes are never switched off), so that the reason
 *                        given for each reaction is the one the simulation actually acted on,
 *               toggle: { get(sym), set(sym, on), title } to switch a gene back on in place,
 *               act: { label, title, run(rxnId) } for a per-reaction button (editing its GPR rule) }
 */
export function renderCtxTable(box, model, off, blocked, opts = {}) {
  const geneInfo = new Map(model.genes.map((g) => [g[1], g]));
  const ruleOff = opts.ruleOff || off;
  const rxRows = Array.from(blocked, (j) => {
    const r = model.rxns[j];
    return { j, name: r.n, id: r.id, path: model.subsystems[r.ss] || "", genes: offGenesOf(r.g, ruleOff).join(" "),
      gpr: r.g || "", why: whyText(r.g, ruleOff, !!opts.complexes) };
  });
  const byGene = new Map([...off].map((g) => [g, { rx: 0, paths: new Set() }]));
  for (const row of rxRows) for (const g of row.genes.split(" ")) { const o = byGene.get(g); if (o) { o.rx++; o.paths.add(row.path); } }
  const geneRows = [...byGene].map(([g, o]) => ({ sym: g, gname: geneInfo.get(g)?.[2] || "", nrx: o.rx, paths: [...o.paths].sort().join("; ") }));
  const rxCols = [["name", "ctt.th.rxn"], ["id", "ctt.th.id"], ["path", "ctt.th.path"], ["gpr", "ctt.th.gpr"], ["why", "ctt.th.why"]];
  if (opts.act) rxCols.push(["id", "ctt.th.edit", 0, "act"]);
  const gCols = [["sym", "ctt.th.gene"], ["gname", "ctt.th.gname"], ["nrx", "ctt.th.nrx", 1], ["paths", "ctt.th.paths"]];
  if (opts.toggle) gCols.splice(1, 0, ["sym", "ctt.th.keepOn", 0, "toggle"]);
  return renderTabs(box, {
    rxns: { label: t("ctt.rxns", { n: rxRows.length }), rows: rxRows, cols: rxCols },
    genes: { label: t("ctt.genes", { n: geneRows.length }), rows: geneRows, cols: gCols },
  }, { ...opts, name: "celltype_" + (opts.name || "context"), note: opts.toggle ? t("ctt.noteKeep") : t("ctt.note"),
    link: (k, r) => (k === "name" && opts.onRxn ? { attr: "data-j", value: r.j } : k === "sym" && opts.onGene ? { attr: "data-g", value: r.sym } : null) });
}

/**
 * Preview of a delimited table the user loaded, as the file itself: every row, searchable and sortable, with CSV
 * export. The header row is detected the way parseExpressionTable does it; columns that are mostly numeric are
 * stored as numbers so that sorting them is numeric rather than alphabetical.
 * @param opts { name: for the CSV file, note, label: tab label, max: rows to keep (default all) }
 */
export function renderTablePreview(box, text, opts = {}) {
  const lines = String(text || "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  if (lines.length < 1) { box.innerHTML = `<p class="ctt-note">${esc(t("ctt.prevEmpty"))}</p>`; return null; }
  const delim = ["\t", ",", ";"].map((d) => [d, lines[0].split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const split = (l) => l.split(delim).map((x) => x.trim().replace(/^"(.*)"$/, "$1"));
  const raw = lines.map(split);
  const num = (x) => x !== undefined && x !== "" && Number.isFinite(+x);
  const nCol = Math.max(...raw.slice(0, 200).map((r) => r.length));
  const hasHeader = raw[0].some((x, k) => !num(x) && raw.slice(1, 20).some((r) => num(r[k])));
  const names = Array.from({ length: nCol }, (_, k) => (hasHeader && raw[0][k]) || t("rna.column", { n: k + 1 }));
  const bodyRows = hasHeader ? raw.slice(1) : raw;
  const kept = opts.max ? bodyRows.slice(0, opts.max) : bodyRows;
  const numeric = names.map((_, k) => kept.slice(0, 500).filter((r) => num(r[k])).length >= 0.8 * Math.min(500, kept.length));
  const field = (k) => "c" + k;
  const rows = kept.map((r) => {
    const o = {};
    for (let k = 0; k < nCol; k++) o[field(k)] = numeric[k] && num(r[k]) ? +r[k] : (r[k] ?? "");
    return o;
  });
  const cols = names.map((n, k) => [field(k), { text: n }, numeric[k] ? 1 : 0]);
  const api = renderTabs(box, { rows: { label: opts.label || t("ctt.prevRows", { n: rows.length }), rows, cols } },
    { name: opts.name || "table", note: opts.note || t("ctt.prevNote", { n: rows.length, c: nCol }), filterPh: t("ctt.prevFilter") });
  return { ...api, nRows: bodyRows.length, nCols: nCol, names };
}

/** Compare two contexts: pathways, reactions and genes switched off in only one of them. */
export function renderCtxCompare(box, model, a, b) {
  const geneInfo = new Map(model.genes.map((g) => [g[1], g]));
  const ba = new Set(a.blocked), bb = new Set(b.blocked);
  const paths = new Map();
  const bump = (j, k) => { const ss = model.rxns[j].ss; const o = paths.get(ss) || { a: 0, b: 0, onlyA: 0, onlyB: 0 }; o[k]++; paths.set(ss, o); };
  for (const j of ba) { bump(j, "a"); if (!bb.has(j)) bump(j, "onlyA"); }
  for (const j of bb) { bump(j, "b"); if (!ba.has(j)) bump(j, "onlyB"); }
  const pathRows = [...paths].filter(([, o]) => o.onlyA || o.onlyB).map(([ss, o]) => ({ path: model.subsystems[ss], a: o.a, b: o.b, onlyA: o.onlyA, onlyB: o.onlyB, diff: o.onlyA - o.onlyB }));
  pathRows.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || (y.onlyA + y.onlyB) - (x.onlyA + x.onlyB));
  const rxRow = (j, where) => ({ where, name: model.rxns[j].n, id: model.rxns[j].id, path: model.subsystems[model.rxns[j].ss] || "", genes: offGenesOf(model.rxns[j].g, where === a.name ? a.off : b.off).join(" ") });
  const rxRows = [...[...ba].filter((j) => !bb.has(j)).map((j) => rxRow(j, a.name)), ...[...bb].filter((j) => !ba.has(j)).map((j) => rxRow(j, b.name))];
  const gRow = (g, where) => ({ where, sym: g, gname: geneInfo.get(g)?.[2] || "" });
  const gRows = [...[...a.off].filter((g) => !b.off.has(g)).map((g) => gRow(g, a.name)), ...[...b.off].filter((g) => !a.off.has(g)).map((g) => gRow(g, b.name))];
  const nA = rxRows.filter((r) => r.where === a.name).length;
  box.insertAdjacentHTML("beforeend", "");
  const sum = `<p class="ctt-sum">${t("cmpc.summary", { a: esc(a.name), b: esc(b.name), ra: nA, rb: rxRows.length - nA, ga: gRows.filter((r) => r.where === a.name).length, gb: gRows.filter((r) => r.where !== a.name).length, both: [...ba].filter((j) => bb.has(j)).length })}</p>`;
  const holder = document.createElement("div");
  box.innerHTML = sum; box.appendChild(holder);
  renderTabs(holder, {
    paths: { label: t("cmpc.paths", { n: pathRows.length }), rows: pathRows, cols: [["path", "ctt.th.path"], ["onlyA", "cmpc.onlyA"], ["onlyB", "cmpc.onlyB"], ["a", "cmpc.blockedA"], ["b", "cmpc.blockedB"]].map(([k, l]) => [k, l, k !== "path"]) },
    rxns: { label: t("ctt.rxns", { n: rxRows.length }), rows: rxRows, cols: [["where", "cmpc.where"], ["name", "ctt.th.rxn"], ["id", "ctt.th.id"], ["path", "ctt.th.path"], ["genes", "ctt.th.offGenes"]] },
    genes: { label: t("ctt.genes", { n: gRows.length }), rows: gRows, cols: [["where", "cmpc.whereGene"], ["sym", "ctt.th.gene"], ["gname", "ctt.th.gname"]] },
  }, { name: `compare_${a.name}_vs_${b.name}`, note: t("cmpc.note", { a: esc(a.name), b: esc(b.name) }) });
}

export const CTT_CSS = `
.ctt-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 6px 0; }
.ctt-bar button { background: var(--panel2); border: 1px solid var(--line); border-radius: 6px; color: var(--text); padding: 2px 8px; cursor: pointer; font: inherit; font-size: 12px; }
.ctt-bar button.on { border-color: var(--accent); color: var(--accent); }
.ctt-bar input { flex: 1; min-width: 120px; background: var(--panel2); border: 1px solid var(--line); border-radius: 6px; color: var(--text); padding: 3px 6px; font: inherit; font-size: 12px; }
.ctt-count, .ctt-note { color: var(--muted); font-size: 11px; margin: 2px 0; }
.ctt-sum { font-size: 13px; margin: 6px 0; }
.ctt-scroll { max-height: 360px; overflow: auto; border: 1px solid var(--line); border-radius: 6px; }
.ctt table { border-collapse: collapse; width: 100%; font-size: 12px; }
.ctt th, .ctt td { text-align: left; padding: 3px 6px; border-bottom: 1px solid var(--line); vertical-align: top; }
.ctt th { position: sticky; top: 0; background: var(--panel); cursor: pointer; white-space: nowrap; }
.ctt td.num, .ctt th { text-align: center; } /* numbers under centred headers read better in wide tables */
.ctt td input[type=checkbox] { margin: 1px 0 0; cursor: pointer; }
.ctt .ctt-act { background: var(--panel2); border: 1px solid var(--line); border-radius: 5px; color: var(--text); padding: 0 6px; font: inherit; font-size: 11px; cursor: pointer; white-space: nowrap; }
.ctt .ctt-act:hover { border-color: var(--accent); color: var(--accent); }
`;

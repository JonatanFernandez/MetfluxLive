// Time-course plotter for dynamic (dFBA) results: the user picks reactions (directly or through a gene of
// their GPR rule), metabolites and culture growth, and sees each of them over the run.
//
// What can honestly be plotted for a metabolite is limited by what dFBA computes. The medium is integrated
// over time, so an extracellular component has a real concentration (mM). Inside the cell dFBA assumes a
// steady state at every time point and says nothing about concentrations; what it does give is the
// turnover of the pool (the flux producing it) and, with a tracer, its 13C label. Those are the three
// quantities offered, and the picker says why there is no fourth.
//
// One y-axis per quantity: series of different units never share a scale. They are stacked as small
// multiples over one shared time axis, with one cursor (the frame shown on the map) and one crosshair.

import { t } from "../i18n.js";
import { attachSearch } from "./search.js";

export const TP_MAX = 8;
// Display order of the stacked panels and the unit each one is drawn in.
const PANELS = ["biomass", "mu", "conc", "flux", "turn", "label"];
const SVGNS = "http://www.w3.org/2000/svg";

/**
 * @param app {
 *   S, esc, fmtFlux, fmtTime, isGrowthRxn, compName(c) -> compartment name,
 *   rxnIdx(id) -> j | undefined, metIdx(id) -> m | undefined,
 *   turnover(frame) -> Float32Array, compareRun() -> { name, frames } | { name, differs: true } | null,
 *   shownName() -> string, onSeek(k), gotoRxn(j), gotoMet(m), onChange()
 * }
 */
export function createTimePlot(app) {
  const { S, esc } = app;
  const P = { open: false, log: false, h: 0, series: [], seeded: false }; // h = 0: half the map, until the user drags it
  const $ = (id) => document.getElementById(id);
  let bound = false, geo = null, lastW = 0, pickFor = null;
  const cache = new WeakMap(); // frames array -> Map(series key -> Float64Array)

  // ------------------------------------------------------------------ series ----
  const keyOf = (s) => `${s.k}:${s.id ?? ""}:${s.q ?? ""}`;
  const compName = (c) => app.compName(c);

  /**
   * Turn a stored series spec into something that can be drawn, or null if this model lacks it.
   * @param X the run's own model and lookups when it is not the one on screen (a compared scenario with other edits)
   */
  function resolve(s, X = null) {
    const M = X ? X.model : S.model;
    const rxnIdx = X ? X.rxnIdx : app.rxnIdx, metIdx = X ? X.metIdx : app.metIdx, turnover = X ? X.turnover : app.turnover;
    if (!M) return null;
    if (s.k === "biomass") return { panel: "biomass", name: t("tp.biomass"), sub: "", get: (f) => (f.biomass ?? null) };
    if (s.k === "mu") {
      const growth = app.isGrowthRxn(M.rxns[S.cfg.objective]);
      return { panel: growth ? "mu" : "flux", name: growth ? t("tp.mu") : t("tp.objective"), sub: growth ? "" : M.rxns[S.cfg.objective]?.id || "",
        get: (f) => (f.status === "optimal" ? f.objective : null) };
    }
    if (s.k === "rxn") {
      const j = rxnIdx(s.id);
      if (j === undefined || M.rxns[j].removed) return null;
      const r = M.rxns[j];
      return { panel: "flux", name: r.n || r.id, sub: r.n && r.n !== r.id ? r.id : "", get: (f) => (f.v ? f.v[j] : null), go: () => app.gotoRxn(j) };
    }
    if (s.k === "met") {
      const m = metIdx(s.id);
      if (m === undefined || M.mets[m].removed) return null;
      const met = M.mets[m], name = M.bases[met.b].n, go = () => app.gotoMet(m);
      if (s.q === "conc") return { panel: "conc", name, sub: t("tp.q.conc"), get: (f) => (f.conc ? (f.conc.get(m) ?? 0) : null), go };
      if (s.q === "label") return { panel: "label", name, sub: `${compName(met.c)} · ${t("tp.q.label")}`, get: (f) => (f.metE ? 100 * f.metE[m] : 0), go };
      return { panel: "turn", name, sub: `${compName(met.c)} · ${t("tp.q.turn")}`, get: (f) => (f.v ? turnover(f)[m] : null), go };
    }
    return null;
  }

  function values(frames, s, ent) {
    let per = cache.get(frames);
    if (!per) cache.set(frames, (per = new Map()));
    const k = keyOf(s);
    let a = per.get(k);
    // during a run the frames array grows: recompute when it is longer than what was cached
    if (!a || a.length !== frames.length) {
      a = new Float64Array(frames.length);
      frames.forEach((f, i) => { const v = f.status === "optimal" || s.k === "biomass" || (s.k === "met" && s.q === "conc") ? ent.get(f) : null; a[i] = v == null || !Number.isFinite(v) ? NaN : v; });
      per.set(k, a);
    }
    return a;
  }

  const freeSlot = () => { for (let c = 1; c <= TP_MAX; c++) if (!P.series.some((s) => s.c === c)) return c; return 0; };
  const has = (s) => P.series.some((x) => keyOf(x) === keyOf(s));

  /** Add one series. Returns false (and says why) when the plot is full. */
  function add(spec, quiet = false) {
    if (has(spec)) { if (!quiet) flash(t("tp.already")); return true; }
    const c = freeSlot();
    if (!c) { flash(t("tp.max", { n: TP_MAX })); return false; }
    P.series.push({ k: spec.k, id: spec.id, q: spec.q, c });
    return true;
  }
  function remove(key) { P.series = P.series.filter((s) => keyOf(s) !== key); }

  // ------------------------------------------------------------------ picker ----
  const frames = () => (S.result && S.result.frames.length > 1 ? S.result.frames : null);
  const peak = (s) => {
    const F = frames(), ent = resolve(s);
    if (!F || !ent) return 0;
    let mx = 0;
    for (const v of values(F, s, ent)) if (Math.abs(v) > mx) mx = Math.abs(v);
    return mx;
  };
  const fmtPeak = (panel, x) => (panel === "label" ? `${x.toFixed(1)} %` : panel === "conc" ? `${sig(x)} mM` : app.fmtFlux(x));

  /** What a search hit can be plotted as. Reactions go straight in; genes and metabolites need a choice. */
  function optionsFor(it) {
    const M = S.model, out = [];
    if (it.type === "gene") {
      for (const j of S.search?.geneRxns?.get(it.ref) || []) {
        const r = M.rxns[j];
        if (r.removed) continue;
        const s = { k: "rxn", id: r.id };
        out.push({ s, label: r.n || r.id, sub: r.id, pk: peak(s), panel: "flux" });
      }
    } else if (it.type === "met") {
      const F = frames();
      const labelled = !!F?.some((f) => f.metE);
      for (const m of S.index.metsOfBase[it.ref]) {
        const met = M.mets[m];
        if (met.removed) continue;
        if (met.c === "e" && F?.some((f) => f.conc?.has(m))) {
          const s = { k: "met", id: met.id, q: "conc" };
          out.push({ s, label: t("tp.q.conc"), sub: met.id, pk: peak(s), panel: "conc" });
        }
        const s = { k: "met", id: met.id, q: "turn" };
        out.push({ s, label: `${compName(met.c)} · ${t("tp.q.turn")}`, sub: met.id, pk: peak(s), panel: "turn" });
        if (labelled) {
          const sl = { k: "met", id: met.id, q: "label" };
          out.push({ s: sl, label: `${compName(met.c)} · ${t("tp.q.label")}`, sub: met.id, pk: peak(sl), panel: "label" });
        }
      }
    }
    return out.sort((a, b) => b.pk - a.pk);
  }

  function showPick(it) {
    const box = $("tpPick");
    const opts = optionsFor(it);
    pickFor = it;
    const title = it.type === "gene" ? t("tp.pickGene", { g: it.title }) : t("tp.pickMet", { m: it.title });
    const active = opts.filter((o) => o.pk > 1e-9 && !has(o.s));
    box.textContent = "";
    const head = el("div", "tp-pick-head");
    head.append(el("strong", "", title));
    if (it.type === "gene" && active.length > 1) {
      const b = el("button", "link", t("tp.addActive", { n: Math.min(active.length, TP_MAX - P.series.length) }));
      b.type = "button";
      b.onclick = () => { for (const o of active) if (!add(o.s, true)) break; closePick(); changed(); };
      head.append(b);
    }
    const x = el("button", "icon tp-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("tp.close"));
    x.onclick = closePick;
    head.append(x);
    box.append(head);
    if (it.type === "met") box.append(el("p", "hint", t("tp.metNote")));
    const list = el("div", "tp-pick-list");
    for (const o of opts) {
      const row = el("button", "tp-opt" + (o.pk > 1e-9 ? "" : " idle") + (has(o.s) ? " on" : ""));
      row.type = "button";
      row.append(el("span", "nm", o.label), el("span", "sub", o.sub), el("span", "pk", o.pk > 1e-9 ? t("tp.peak", { x: fmtPeak(o.panel, o.pk) }) : t("tp.idle")));
      row.onclick = () => { if (add(o.s)) { closePick(); changed(); } };
      list.append(row);
    }
    if (!opts.length) list.append(el("p", "meta", t("tp.nothing")));
    box.append(list);
    box.hidden = false;
  }
  function closePick() { pickFor = null; const b = $("tpPick"); if (b) { b.hidden = true; b.textContent = ""; } }

  function onPick(it) {
    if (it.type === "rxn") { if (add({ k: "rxn", id: S.model.rxns[it.ref].id })) changed(); return; }
    showPick(it);
  }

  // ----------------------------------------------------------- binding (once) ----
  function bind() {
    if (bound || !$("plotDock")) return;
    bound = true;
    attachSearch($("tpSearch"), $("tpRes"), () => S.search, onPick, { filter: (it) => it.type === "rxn" || it.type === "met" || it.type === "gene", limit: 60 });
    // The map clips what leaves it (and the top bar sits over it): open the results on whichever side of the
    // field has more room inside the map, and no taller than that room.
    const place = () => {
      const inp = $("tpSearch").getBoundingClientRect(), stage = $("plotDock").parentElement.getBoundingClientRect(), res = $("tpRes");
      const above = inp.top - stage.top - 8, below = stage.bottom - inp.bottom - 8, up = above > below;
      res.classList.toggle("up", up);
      res.style.maxHeight = `${Math.max(120, Math.min(380, up ? above : below))}px`;
    };
    $("tpSearch").addEventListener("focus", place);
    $("tpSearch").addEventListener("input", place);
    $("plotBtn").onclick = () => toggle();
    $("tpClose").onclick = () => toggle(false);
    $("tpBiomass").onclick = () => { const s = { k: "biomass" }; if (has(s)) remove(keyOf(s)); else add(s); changed(); };
    $("tpMu").onclick = () => { const s = { k: "mu" }; if (has(s)) remove(keyOf(s)); else add(s); changed(); };
    $("tpLog").onchange = (ev) => { P.log = ev.target.checked; changed(); };
    $("tpCsv").onclick = csv;
    $("tpClear").onclick = () => { P.series = []; closePick(); changed(); };
    const body = $("tpBody");
    body.addEventListener("pointermove", hover);
    body.addEventListener("pointerleave", unhover);
    body.addEventListener("click", (ev) => { const k = nearest(ev); if (k >= 0) app.onSeek(k); });
    body.addEventListener("keydown", (ev) => {
      const F = frames();
      if (!F || (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight")) return;
      app.onSeek(Math.max(0, Math.min(F.length - 1, S.frameIdx + (ev.key === "ArrowRight" ? 1 : -1))));
      ev.preventDefault();
    });
    // drag the top edge to make the dock taller or shorter
    const grip = $("tpGrip");
    grip.addEventListener("pointerdown", (ev) => {
      const y0 = ev.clientY, h0 = $("plotDock").getBoundingClientRect().height;
      grip.setPointerCapture(ev.pointerId);
      const mv = (e) => { P.h = Math.max(150, Math.min(window.innerHeight * 0.85, h0 + (y0 - e.clientY))); $("plotDock").style.height = `${P.h}px`; };
      const up = () => { grip.removeEventListener("pointermove", mv); grip.removeEventListener("pointerup", up); render(); app.onChange(); };
      grip.addEventListener("pointermove", mv); grip.addEventListener("pointerup", up);
    });
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (P.open && Math.abs(body.clientWidth - lastW) > 4) render(); }).observe(body);
  }

  function toggle(on = !P.open) {
    P.open = !!on;
    if (P.open && !P.series.length && !P.seeded) seed();
    render();
    app.onChange();
    if (P.open) setTimeout(() => $("tpSearch")?.focus({ preventScroll: true }), 30);
  }

  /** First opening: something useful is on screen at once — growth plus the medium components that moved most. */
  function seed() {
    P.seeded = true;
    const F = frames();
    if (!F) return;
    if (F.some((f) => f.biomass)) add({ k: "biomass" }, true);
    for (const s of suggestions(2)) add(s, true);
  }
  function suggestions(n) {
    const F = frames(), M = S.model;
    if (!F) return [];
    const last = F[F.length - 1], first = F[0], seen = new Set();
    const out = [];
    for (const f of [first, last]) for (const m of f.conc?.keys() || []) seen.add(m);
    for (const m of seen) {
      let mx = 0;
      for (const f of F) mx = Math.max(mx, f.conc?.get(m) || 0);
      if (!mx) continue;
      // absolute change in mM, all in one unit: a relative change would rank a trace by-product that went
      // from 0 to 1e-6 mM (100 %) above acetate going from 0 to 5 mM
      const a = first.conc?.get(m) || 0;
      let swing = 0;
      for (const f of F) swing = Math.max(swing, Math.abs((f.conc?.get(m) || 0) - a));
      out.push([swing, { k: "met", id: M.mets[m].id, q: "conc" }]);
    }
    return out.sort((x, y) => y[0] - x[0]).filter((x) => x[0] > 1e-3).map((x) => x[1]).filter((s) => !has(s)).slice(0, n);
  }

  function changed() { render(); app.onChange(); }

  let flashTimer = null;
  function flash(msg) {
    const n = $("tpMsg");
    if (!n) return;
    n.textContent = msg; n.hidden = false;
    clearTimeout(flashTimer); flashTimer = setTimeout(() => { n.hidden = true; }, 3200);
  }

  // ------------------------------------------------------------------ render ----
  function render() {
    bind();
    const dock = $("plotDock"), btn = $("plotBtn");
    if (!dock) return;
    const F = frames();
    if (btn) { btn.hidden = !F; btn.classList.toggle("on", P.open && !!F); btn.setAttribute("aria-pressed", String(P.open && !!F)); }
    dock.hidden = !(P.open && F);
    if (dock.hidden) { geo = null; return; }
    const stageH = dock.parentElement?.clientHeight || 700;
    dock.style.height = `${Math.round(P.h || Math.max(260, Math.min(560, stageH * 0.55)))}px`;
    $("tpLog").checked = P.log;
    $("tpBiomass").classList.toggle("on", has({ k: "biomass" }));
    $("tpMu").classList.toggle("on", has({ k: "mu" }));
    $("tpBiomass").hidden = !F.some((f) => f.biomass);
    if (pickFor) showPick(pickFor);

    const ents = P.series.map((s) => ({ s, key: keyOf(s), ent: resolve(s) }));
    const live = ents.filter((x) => x.ent);
    renderChips(ents);

    const body = $("tpBody");
    body.textContent = "";
    lastW = body.clientWidth;
    $("tpCsv").disabled = !live.length;
    $("tpClear").disabled = !P.series.length;
    if (!live.length) { geo = null; renderEmpty(body); return; }

    const cmp = app.compareRun();
    const cmpF = cmp?.frames && cmp.frames.length > 1 ? cmp.frames : null;
    // the compared run's own reading of each series: by ID in its model when its edits differ
    for (const x of live) x.entB = cmpF ? (cmp.differs ? resolve(x.s, cmp) : x.ent) : null;
    // runs that stopped before their horizon (no feasible solution from some time on): marked where they stop
    const ends = [];
    const endA = app.shownEnd?.();
    if (endA) ends.push({ t: endA.stopT, name: app.shownName(), cmp: false });
    if (cmpF && cmp.end?.stopT != null) ends.push({ t: cmp.end.stopT, name: cmp.name, cmp: true });
    const note = $("tpNote");
    note.textContent = (cmpF ? t("tp.cmpLegend", { a: app.shownName(), b: cmp.name }) + (cmp.differs ? " " + t("tp.cmpDiffers", { b: cmp.name }) : "") : t("tp.seekHint"))
      + ends.map((e) => " " + t("tp.stops", { name: e.name, t: app.fmtTime(e.t) })).join("");

    const W = Math.max(240, body.clientWidth - 2);
    const T = Math.max(F[F.length - 1].t, cmpF ? cmpF[cmpF.length - 1].t : 0) || 1;
    const L = 52, byPanel = PANELS.map((p) => [p, live.filter((x) => x.ent.panel === p)]).filter(([, l]) => l.length);
    const R = byPanel.some(([, l]) => l.length <= 4) ? 96 : 14;
    const eps = 1 / 60;
    const xOf = P.log
      ? (tt) => L + (Math.log(tt + eps) - Math.log(eps)) / (Math.log(T + eps) - Math.log(eps)) * (W - L - R)
      : (tt) => L + (tt / T) * (W - L - R);
    geo = { L, R, W, T, xOf, log: P.log, xs: F.map((f) => xOf(f.t)), live, cmpF, byPanel, ends };

    // panels share the height there is, between a floor that still reads and a ceiling that wastes nothing
    const ph = Math.max(56, Math.min(110, Math.floor((body.clientHeight - byPanel.length * 24 - 16) / byPanel.length)));
    byPanel.forEach(([panel, list], pi) => body.append(panelSvg(panel, list, F, cmpF, W, pi === byPanel.length - 1, ph)));
    cursor();
  }

  function renderChips(ents) {
    const box = $("tpChips");
    box.textContent = "";
    for (const { s, key, ent } of ents) {
      const chip = el("span", "tp-chip" + (ent ? "" : " gone"));
      chip.append(keySvg(s.c));
      const nm = el(ent?.go ? "button" : "span", "tp-chip-nm", ent ? ent.name : s.id || s.k);
      if (ent?.go) { nm.type = "button"; nm.title = t("tp.goto"); nm.onclick = ent.go; }
      chip.append(nm);
      if (ent?.sub) chip.append(el("span", "tp-chip-sub", ent.sub));
      if (!ent) chip.append(el("span", "tp-chip-sub", t("tp.gone")));
      const x = el("button", "tp-chip-x", "×"); x.type = "button"; x.setAttribute("aria-label", t("tp.remove"));
      x.onclick = () => { remove(key); changed(); };
      chip.append(x);
      box.append(chip);
    }
    const n = $("tpCount");
    if (n) n.textContent = P.series.length ? `${P.series.length}/${TP_MAX}` : "";
  }

  function renderEmpty(body) {
    const d = el("div", "tp-empty");
    d.append(el("p", "", t("tp.empty")));
    const sug = suggestions(4);
    if (sug.length) {
      const row = el("div", "tp-sug");
      row.append(el("span", "meta", t("tp.suggest")));
      for (const s of sug) {
        const ent = resolve(s);
        if (!ent) continue;
        const b = el("button", "tp-sug-b", `＋ ${ent.name} (${ent.sub})`); b.type = "button";
        b.onclick = () => { add(s); changed(); };
        row.append(b);
      }
      d.append(row);
    }
    body.append(d);
  }

  const UNIT = { biomass: "gDW/L", mu: "h⁻¹", conc: "mM", flux: "mmol/gDW/h", turn: "mmol/gDW/h", label: "%" };

  function panelSvg(panel, list, F, cmpF, W, xAxis, ph) {
    const { L, R, xOf } = geo;
    const top = 18, bot = xAxis ? 20 : 6, H = top + ph + bot;
    // y domain from every value drawn, compared scenario included, so both sets fit
    let lo = Infinity, hi = -Infinity;
    const data = list.map((x) => {
      const a = values(F, x.s, x.ent), b = cmpF && x.entB ? values(cmpF, x.s, x.entB) : null;
      for (const arr of b ? [a, b] : [a]) for (const v of arr) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
      return { ...x, a, b };
    });
    if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
    const nonNeg = panel === "biomass" || panel === "conc" || panel === "turn" || panel === "label";
    if (nonNeg || (lo < 0 && hi > 0)) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
    const sc = niceTicks(lo, hi, 3);
    const yOf = (v) => top + ph - ((v - sc.lo) / (sc.hi - sc.lo || 1)) * ph;

    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", W); svg.setAttribute("height", H);
    svg.setAttribute("class", "tp-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${t("tp.panel." + panel)}: ${list.map((x) => x.ent.name).join(", ")}`);
    let h = `<text class="tp-ptitle" x="${L}" y="12">${esc(t("tp.panel." + panel))} <tspan class="tp-unit">(${UNIT[panel]})</tspan></text>`;
    for (const v of sc.ticks) {
      const y = yOf(v).toFixed(1);
      h += `<line class="tp-grid${Math.abs(v) < sc.step * 1e-6 ? " zero" : ""}" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/>`
        + `<text class="tp-ytick" x="${L - 6}" y="${(+y + 3.5).toFixed(1)}">${esc(fmtTick(v, sc.step))}</text>`;
    }
    for (const ev of S.result.evList || []) {
      const x = xOf(ev.t).toFixed(1);
      h += `<line class="tp-ev" x1="${x}" x2="${x}" y1="${top}" y2="${top + ph}"/>`;
    }
    for (const e of geo.ends) {
      const x = xOf(e.t).toFixed(1);
      h += `<line class="tp-end${e.cmp ? " cmp" : ""}" x1="${x}" x2="${x}" y1="${top}" y2="${top + ph}"><title>${esc(t("tp.stops", { name: e.name, t: app.fmtTime(e.t) }))}</title></line>`;
    }
    if (xAxis) {
      for (const v of timeTicks(geo, F)) h += `<line class="tp-xtick" x1="${xOf(v).toFixed(1)}" x2="${xOf(v).toFixed(1)}" y1="${top + ph}" y2="${top + ph + 4}"/><text class="tp-xlab" x="${xOf(v).toFixed(1)}" y="${top + ph + 15}">${esc(app.fmtTime(v))}</text>`;
    }
    const path = (arr, FF) => {
      let d = "", pen = false;
      arr.forEach((v, i) => {
        if (!Number.isFinite(v)) { pen = false; return; }
        d += `${pen ? "L" : "M"}${xOf(FF[i].t).toFixed(1)},${yOf(v).toFixed(1)}`;
        pen = true;
      });
      return d;
    };
    for (const x of data) {
      if (x.b) h += `<path class="tp-line cmp" style="stroke:var(--ts-${x.s.c})" d="${path(x.b, cmpF)}"/>`;
      h += `<path class="tp-line" style="stroke:var(--ts-${x.s.c})" d="${path(x.a, F)}"/>`;
    }
    // direct labels at the line ends while there are few enough to place them apart
    if (data.length <= 4) {
      const ends = data.map((x) => {
        let i = x.a.length - 1;
        while (i >= 0 && !Number.isFinite(x.a[i])) i--;
        return { x, y: i >= 0 ? yOf(x.a[i]) : top + ph / 2 };
      }).sort((p, q) => p.y - q.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 11) ends[i].y = ends[i - 1].y + 11;
      for (const e of ends) h += `<text class="tp-dlab" x="${W - R + 6}" y="${(Math.min(H - 4, e.y) + 3.5).toFixed(1)}">${esc(trunc(e.x.ent.name, 14))}</text>`;
    }
    h += `<line class="tp-cur" x1="0" x2="0" y1="${top - 2}" y2="${top + ph}"/><line class="tp-hair" x1="0" x2="0" y1="${top - 2}" y2="${top + ph}" visibility="hidden"/>`;
    svg.innerHTML = h;
    return svg;
  }

  /** Move the cursor to the frame the map shows. Cheap: runs on every frame change. */
  function cursor() {
    if (!geo || !P.open) return;
    const F = frames();
    if (!F) return;
    const x = geo.xOf(F[Math.min(S.frameIdx, F.length - 1)].t).toFixed(1);
    for (const l of document.querySelectorAll("#tpBody .tp-cur")) { l.setAttribute("x1", x); l.setAttribute("x2", x); }
  }

  // ------------------------------------------------------------------- hover ----
  function nearest(ev) {
    if (!geo) return -1;
    const svg = $("tpBody").querySelector("svg");
    if (!svg) return -1;
    const x = ev.clientX - svg.getBoundingClientRect().left;
    if (x < geo.L - 8 || x > geo.W - geo.R + 8) return -1;
    let best = -1, bd = Infinity;
    geo.xs.forEach((xx, i) => { const d = Math.abs(xx - x); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  /** The compared run has its own time grid: read it at this exact time, linearly, and never past its end. */
  function interpAt(FF, arr, tt) {
    if (tt > FF[FF.length - 1].t + 1e-9) return NaN;
    if (tt <= FF[0].t) return arr[0];
    let lo = 0, hi = FF.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (FF[mid].t <= tt) lo = mid; else hi = mid; }
    const a = arr[lo], b = arr[hi], w = (tt - FF[lo].t) / (FF[hi].t - FF[lo].t || 1);
    return Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * w : NaN;
  }
  function hover(ev) {
    const k = nearest(ev);
    if (k < 0) { unhover(); return; }
    const F = frames(), x = geo.xs[k].toFixed(1);
    for (const l of document.querySelectorAll("#tpBody .tp-hair")) { l.setAttribute("x1", x); l.setAttribute("x2", x); l.setAttribute("visibility", "visible"); }
    const tip = $("tpTip");
    tip.textContent = "";
    tip.append(el("div", "tp-tip-t", app.fmtTime(F[k].t)));
    const tt = F[k].t;
    for (const [panel, list] of geo.byPanel) for (const x2 of list) {
      const row = el("div", "tp-tip-row");
      row.append(keySvg(x2.s.c));
      const v = values(F, x2.s, x2.ent)[k];
      row.append(el("b", "", fmtVal(panel, v)));
      if (geo.cmpF) row.append(el("span", "tp-tip-cmp", `(${x2.entB ? fmtVal(panel, interpAt(geo.cmpF, values(geo.cmpF, x2.s, x2.entB), tt)) : "–"})`));
      row.append(el("span", "tp-tip-nm", x2.ent.name + (x2.ent.sub ? ` · ${x2.ent.sub}` : "")));
      tip.append(row);
    }
    if (geo.cmpF) tip.append(el("div", "tp-tip-foot", t("tp.tipCmp", { b: app.compareRun()?.name || "" })));
    tip.hidden = false;
    const dock = $("plotDock").getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = ev.clientX - dock.left + 14;
    if (left + tw > dock.width - 6) left = ev.clientX - dock.left - tw - 14;
    let topY = ev.clientY - dock.top - th / 2;
    topY = Math.max(4, Math.min(dock.height - th - 4, topY));
    tip.style.left = `${Math.max(4, left)}px`; tip.style.top = `${topY}px`;
  }
  function unhover() {
    for (const l of document.querySelectorAll("#tpBody .tp-hair")) l.setAttribute("visibility", "hidden");
    const tip = $("tpTip"); if (tip) tip.hidden = true;
  }

  // -------------------------------------------------------------------- csv ----
  /** Long format (scenario, time, series, unit, value): the compared run has its own time grid. */
  function csv() {
    if (!geo) return;
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const lines = [["scenario", "time_h", "series", "detail", "unit", "value"].join(",")];
    const runs = [[app.shownName(), frames()]];
    if (geo.cmpF) runs.push([app.compareRun().name, geo.cmpF]);
    for (const [name, FF] of runs) for (const x of geo.live) {
      const ent = FF === geo.cmpF ? x.entB : x.ent;
      if (!ent) continue;
      const a = values(FF, x.s, ent);
      FF.forEach((f, i) => { if (Number.isFinite(a[i])) lines.push([q(name), +f.t.toFixed(5), q(x.ent.name), q(x.ent.sub || ""), UNIT[x.ent.panel], +a[i].toPrecision(6)].join(",")); });
    }
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `metflux_timecourse_${S.slug || "model"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  // ---------------------------------------------------------------- helpers ----
  function fmtVal(panel, v) {
    if (!Number.isFinite(v)) return "—";
    if (panel === "label") return `${v.toFixed(1)} %`;
    if (panel === "flux" || panel === "turn") return app.fmtFlux(v);
    return `${sig(v)} ${UNIT[panel]}`;
  }

  // ------------------------------------------------------------- public api ----
  return {
    render,
    cursor,
    toggle,
    /** From a reaction or metabolite card: the default quantity for that entity, and open the dock. */
    addFrom(kind, ref) {
      const M = S.model;
      let s;
      if (kind === "rxn") s = { k: "rxn", id: M.rxns[ref].id };
      else {
        const met = M.mets[ref], F = frames();
        s = { k: "met", id: met.id, q: met.c === "e" && F?.some((f) => f.conc?.has(ref)) ? "conc" : "turn" };
      }
      P.seeded = true;
      const ok = add(s);
      P.open = true;
      render(); app.onChange();
      return ok;
    },
    /** Is this entity already plotted? (for the card button label) */
    plotted(kind, ref) {
      const M = S.model;
      return P.series.some((s) => (kind === "rxn" ? s.k === "rxn" && s.id === M.rxns[ref].id : s.k === "met" && s.id === M.mets[ref].id));
    },
    getState: () => ({ open: P.open, log: P.log, h: Math.round(P.h), series: P.series.map(({ k, id, q }) => ({ k, id, q })) }),
    setState(o) {
      if (!o) return;
      P.open = !!o.open; P.log = !!o.log;
      P.h = o.h ? Math.max(150, Math.min(900, +o.h)) : 0;
      P.series = [];
      for (const s of o.series || []) if (s && s.k) add({ k: s.k, id: s.id, q: s.q }, true);
      P.seeded = true;
      render();
    },
  };
}

// ------------------------------------------------------------------ helpers ----
function el(tag, cls = "", text = null) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function keySvg(c) {
  const s = document.createElementNS(SVGNS, "svg");
  s.setAttribute("width", "16"); s.setAttribute("height", "8"); s.setAttribute("aria-hidden", "true");
  s.innerHTML = `<line x1="1" x2="15" y1="4" y2="4" stroke-width="2.4" stroke-linecap="round" style="stroke:var(--ts-${c})"/>`;
  return s;
}
const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const sig = (x) => (x === 0 ? "0" : Math.abs(x) >= 1000 || Math.abs(x) < 1e-3 ? x.toExponential(2) : (+x.toPrecision(3)).toString());

function niceTicks(lo, hi, n) {
  if (!(hi > lo)) { const d = Math.abs(lo) || 1; lo -= d * 0.5; hi += d * 0.5; }
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  const step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let v = a; v <= b + step * 1e-6; v += step) ticks.push(+v.toPrecision(12));
  return { lo: a, hi: b, ticks, step };
}
function fmtTick(v, step) {
  if (Math.abs(v) < step * 1e-6) return "0";
  if (step >= 1000 || step < 1e-3) return v.toExponential(0);
  const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return v.toFixed(dec);
}
/** Time ticks: round hours on a linear axis; 1 min, 10 min, 1 h, 10 h... on a log one. */
function timeTicks(geo, F) {
  const T = geo.T || F[F.length - 1].t;
  let cand;
  if (geo.log) cand = [0, 1 / 60, 10 / 60, 0.5, 1, 2, 5, 10, 20, 50, 100, 200];
  else {
    const raw = T / 6, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    const step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
    cand = [];
    for (let v = 0; v <= T + 1e-9; v += step) cand.push(+v.toPrecision(10));
  }
  const out = [];
  let lastX = -Infinity;
  for (const v of cand) {
    if (v > T + 1e-9) break;
    const x = geo.xOf(v);
    if (x - lastX >= 44) { out.push(v); lastX = x; }
  }
  return out;
}

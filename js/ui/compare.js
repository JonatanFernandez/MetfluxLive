// Comparison mode: saved scenarios and the differences between one of them (the reference) and the situation
// on screen, which is either the current, unsaved one or a saved scenario shown again (S.shown).
//
// A scenario keeps its settings (medium, tracers, perturbations, events, model edits…), its result, and the
// model objects it was computed with, so that it can be compared after the model has been edited further:
// reactions and metabolites are matched by id.
import { t } from "../i18n.js";
import { escapeHtml as esc, fmtFlux, fmtTime } from "../modelindex.js";
import { IsotopologueSampler } from "../core/isotopologues.js";
import { fluxChange } from "../core/change.js";
import { SCALES } from "./mapview.js";
import { loadLook } from "./look.js";

const $ = (id) => document.getElementById(id);
const clamp1 = (x) => Math.max(-1, Math.min(1, x));
/** Unchanged by the same rule as the reactions (core/change.js). */
const same = (a, b) => { const k = fluxChange(a, b).kind; return k === "same" || k === "zero"; };
const small = (s) => ` <small style="color:var(--muted);font-weight:400">${s}</small>`;

/**
 * @param app { S, capture(): settings, opsKey(): string, load(scenario), run(), redraw(), gotoMet, openSubsystem, mediumName }
 */
export function createCompare(app) {
  const { S } = app;
  let seq = 0;

  // --------------------------------------------------------------- scenarios ----
  /**
   * Index of the last frame with a solution. A dynamic run can stop before its horizon: when a nutrient runs out the
   * model may have no feasible solution from then on. Its frames up to that point are still valid, so the run is kept
   * and compared only up to there (-1: not even the first frame has a solution).
   */
  function lastOk(frames) {
    for (let i = frames.length - 1; i >= 0; i--) if (frames[i].status === "optimal") return i;
    return -1;
  }
  /** Where a stored run stops: { t (last solved frame), stopT (first unsolved frame, or null), status } */
  function runEnd(sc) {
    const F = sc.result.frames, k = lastOk(F), last = F[F.length - 1];
    return { t: F[Math.max(0, k)].t, stopT: k < F.length - 1 ? last.t : null, status: k < F.length - 1 ? last.status : "optimal" };
  }

  /** @param opts { quiet: no alert when there is nothing to save (session import reports it itself) } */
  function save(name, opts = {}) {
    const F = S.result?.frames, k = F ? lastOk(F) : -1;
    // a steady state needs its solution; a dynamic run, at least one solved step after the start
    if (!F || (F.length === 1 ? k !== 0 : k < 1)) { if (!opts.quiet) alert(t("cmp.noResult")); return null; }
    const def = String.fromCharCode(65 + (S.scenarios.length % 26));
    const asked = name ?? prompt(t("cmp.namePrompt"), def);
    const nm = (asked || "").trim().slice(0, 40);
    if (!nm) return null;
    const old = S.scenarios.find((x) => x.name === nm);
    if (old && !confirm(t("cmp.overwrite", { name: nm }))) return null;
    const sc = {
      id: ++seq, name: nm, created: new Date(), settings: app.capture(), ops: S.edits.map((op) => ({ ...op })), opsKey: app.opsKey(),
      result: S.result, frameIdx: S.frameIdx, ctx: { model: S.model, index: S.index, tracer: S.sim.tracer, exchanges: S.sim.exchanges, structures: S.structures, slug: S.slug },
    };
    sc.summary = summarize(sc);
    if (old) S.scenarios.splice(S.scenarios.indexOf(old), 1, sc); else S.scenarios.push(sc);
    if (old && S.compare === old.id) S.compare = sc.id;
    render();
    return sc;
  }

  /** One line about what makes a scenario what it is. */
  function summarize(sc) {
    const s = sc.settings, F = sc.result.frames, f = F[Math.max(0, lastOk(F))];
    const parts = [app.mediumName(s.medium.id)];
    const tracers = s.medium.components.filter((c) => c.label?.length);
    if (tracers.length) parts.push("⚛ " + tracers.length);
    if (s.perturbations.length) parts.push(t("cmp.nPert", { n: s.perturbations.length }));
    if (sc.ops.length) parts.push(t("cmp.nEdits", { n: sc.ops.length }));
    if (s.mode === "dynamic") parts.push(t("cmp.dyn", { h: s.dynamic.hours, n: s.events.length }));
    if (F.length > 1 && f !== F[F.length - 1]) parts.push(t("cmp.stopsAt", { t: fmtTime(F[F.length - 1].t) }));
    return `${parts.join(" · ")} — ${t("cmp.obj")} ${fmtFlux(f.objective)}`;
  }

  const current = () => S.scenarios.find((x) => x.id === S.compare) || null;
  const shown = () => S.scenarios.find((x) => x.id === S.shown) || null;
  /** Name of the situation on screen: a saved scenario, or "current situation". */
  const shownName = () => shown()?.name ?? t("cmp.now");

  function setCompare(id) {
    S.compare = id;
    S.cmpView = id ? "ab" : "b"; // choosing a reference opens the A → B view; the map selector switches from there
    attach();
    render();
    app.redraw();
  }

  function remove(sc) {
    S.scenarios = S.scenarios.filter((x) => x !== sc);
    if (S.shown === sc.id) S.shown = null;
    if (S.compare === sc.id) setCompare(null); else render();
    app.onScenarioRemoved?.(sc);
  }

  function render() {
    const list = $("scenarioList");
    list.textContent = "";
    $("stopCompare").hidden = !S.compare;
    for (const sc of S.scenarios) {
      const other = sc.ctx.slug !== S.slug;
      const row = document.createElement("div");
      row.className = "scen" + (S.compare === sc.id ? " on" : "") + (other ? " off" : "");
      const pick = document.createElement("input"); pick.type = "radio"; pick.name = "scenPick"; pick.checked = S.compare === sc.id; pick.disabled = other;
      pick.title = other ? t("cmp.otherModel") : t("cmp.pickTitle", { name: sc.name });
      pick.onchange = () => setCompare(sc.id);
      const txt = document.createElement("div"); txt.className = "name";
      txt.innerHTML = `<b>${esc(sc.name)}</b><small>${esc(sc.summary)}</small>`;
      txt.title = other ? t("cmp.otherModel") : t("cmp.pickTitle", { name: sc.name });
      txt.onclick = () => { if (!other) setCompare(S.compare === sc.id ? null : sc.id); };
      const load = document.createElement("button"); load.textContent = "↺"; load.title = t("cmp.loadTitle", { name: sc.name });
      load.onclick = () => app.load(sc);
      const rm = document.createElement("button"); rm.textContent = "✕"; rm.title = t("cmp.removeTitle");
      rm.onclick = () => { if (confirm(t("cmp.removeConfirm", { name: sc.name }))) remove(sc); };
      row.append(pick, txt, load, rm);
      list.appendChild(row);
    }
    if (!S.scenarios.length) list.innerHTML = `<p class="hint">${t("cmp.empty")}</p>`;
    renderPicker();
    const sc = current();
    $("compareBadge").hidden = !sc;
    if (sc) $("compareBadge").innerHTML = t("cmp.badge", { a: esc(shownName()), b: esc(sc.name) });
    const tb = $("cmpTabBadge");
    if (tb) {
      const n = S.scenarios.filter((x) => x.ctx.slug === S.slug).length;
      tb.hidden = !n && !sc;
      tb.textContent = sc ? "A↔B" : String(n);
      tb.classList.toggle("active", !!sc);
    }
  }

  /** "Show [X] compared with [Y]": both sides explicit, any pair of scenarios. */
  function renderPicker() {
    const box = $("cmpPick");
    const usable = S.scenarios.filter((x) => x.ctx.slug === S.slug);
    box.hidden = !usable.length;
    if (!usable.length) return;
    const show = $("cmpShow"), ref = $("cmpRef");
    show.textContent = ""; ref.textContent = "";
    if (!S.shown) show.add(new Option(t("cmp.nowOpt"), ""));
    for (const x of usable) show.add(new Option(x.name, String(x.id)));
    show.value = S.shown ? String(S.shown) : "";
    ref.add(new Option(t("cmp.noneOpt"), ""));
    for (const x of usable) { const o = new Option(x.name, String(x.id)); o.disabled = x.id === S.shown; ref.add(o); }
    ref.value = S.compare ? String(S.compare) : "";
    $("cmpSwap").disabled = !(S.shown && S.compare);
  }

  async function pickShown(id) {
    const sc = S.scenarios.find((x) => x.id === id);
    if (!sc || sc.id === S.shown) { render(); return; }
    if (S.compare === sc.id) S.compare = null; // a scenario is not compared with itself
    if (!(await app.show(sc))) render();
  }

  async function swap() {
    if (!S.shown || !S.compare) return;
    const a = S.shown, b = S.compare;
    S.compare = null;
    if (await app.show(S.scenarios.find((x) => x.id === b))) setCompare(a);
  }

  function bindPicker() {
    $("cmpShow").onchange = (ev) => pickShown(+ev.target.value || null);
    $("cmpRef").onchange = (ev) => setCompare(+ev.target.value || null);
    $("cmpSwap").onclick = swap;
  }

  // --------------------------------------------------------------- alignment ----
  /** Current model index -> index in the scenario's model (by id); null when they are the same model. */
  function alignment(sc) {
    const cur = S.model, ref = sc.ctx.model;
    if (cur === ref) return null;
    sc.align ||= new WeakMap();
    let a = sc.align.get(cur);
    if (a) return a;
    const rIdx = new Map(ref.rxns.map((r, j) => [r.id, j])), mIdx = new Map(ref.mets.map((m, i) => [m.id, i]));
    a = {
      rxn: Int32Array.from(cur.rxns, (r) => { const j = rIdx.get(r.id); return j === undefined || ref.rxns[j].removed ? -1 : j; }),
      met: Int32Array.from(cur.mets, (m) => { const i = mIdx.get(m.id); return i === undefined || ref.mets[i].removed ? -1 : i; }),
    };
    sc.align.set(cur, a);
    return a;
  }

  /**
   * The scenario frame that corresponds to frame k of the current result: the one nearest in time among its solved
   * frames, or -1 when the scenario has already ended at that time (it stopped without a solution, or was run for
   * fewer hours). A run's last solved frame holds until the next step, where it either goes on or stops.
   */
  function refFrameIdx(sc, k) {
    const F = sc.result.frames, cur = S.result.frames;
    if (F.length === 1) return 0;
    const ok = lastOk(F);
    if (cur.length === 1) return Math.min(sc.frameIdx ?? ok, ok);
    const tt = cur[Math.min(k, cur.length - 1)].t, end = runEnd(sc), tol = 1e-6 * Math.max(1, end.t);
    if (end.stopT !== null ? tt >= end.stopT - tol : tt > end.t + tol) return -1;
    let best = 0;
    for (let i = 0; i <= ok; i++) if (Math.abs(F[i].t - tt) < Math.abs(F[best].t - tt)) best = i;
    return best;
  }

  function buildRef(sc, k) {
    const ri = refFrameIdx(sc, k);
    if (ri < 0) return null;
    const rf = sc.result.frames[ri], a = alignment(sc);
    const nR = S.model.rxns.length, nM = S.model.mets.length;
    let v = rf.v, metE = rf.metE || null;
    if (a) {
      v = new Float64Array(nR);
      for (let j = 0; j < nR; j++) if (a.rxn[j] >= 0) v[j] = rf.v[a.rxn[j]];
      if (metE) { metE = new Float32Array(nM); for (let m = 0; m < nM; m++) if (a.met[m] >= 0) metE[m] = rf.metE[a.met[m]]; }
    }
    return { v, objective: rf.objective, biomass: rf.biomass, status: rf.status, metE, scen: sc, frame: rf, frameIdx: ri, t: rf.t };
  }

  /** Point every frame of the current result at the compared scenario (or back at the perturbation reference). */
  function attach() {
    if (!S.result) return;
    const sc = current();
    S.result.frames.forEach((f, k) => {
      if (!("pertRef" in f)) f.pertRef = f.ref ?? null;
      const on = sc && sc.ctx.slug === S.slug;
      f.ref = on ? buildRef(sc, k) : f.pertRef;
      // the compared run has ended by this time: nothing to compare with (not the perturbation reference either)
      f.refEnded = on && !f.ref ? { scen: sc, ...runEnd(sc) } : null;
      delete f.flowsBy; delete f.masks; delete f.refFlows; delete f.aFrame; delete f.refTurn;
    });
  }

  // ---------------------------------------------------------------- analyses ----
  function exchangeRows(f) {
    const ref = f.ref, sc = ref.scen, a = alignment(sc), rows = [];
    const seen = new Set();
    for (const [met, ex] of S.sim.exchanges) {
      const x = f.v[ex.rxn] * ex.dir, y = ref.v[ex.rxn] * ex.dir;
      if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) continue;
      if (same(x, y)) continue;
      if (S.index.currency[S.model.mets[met].b]) continue;
      seen.add(met);
      rows.push({ met, name: S.model.bases[S.model.mets[met].b].n, a: y, b: x, d: x - y });
    }
    void a;
    return rows.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
  }

  function pathwayRows(f) {
    const n = S.model.subsystems.length, cur = new Float64Array(n), ref = new Float64Array(n);
    S.model.rxns.forEach((r, j) => { if (r.removed) return; cur[r.ss] += Math.abs(f.v[j]); ref[r.ss] += Math.abs(f.ref.v[j]); });
    const rows = [];
    for (let s = 0; s < n; s++) {
      const mx = Math.max(cur[s], ref[s]);
      if (mx < 1e-9 || S.index.isExchangeSub[s] || same(cur[s], ref[s])) continue;
      rows.push({ ss: s, a: ref[s], b: cur[s], d: (cur[s] - ref[s]) / mx, abs: Math.abs(cur[s] - ref[s]) });
    }
    return rows.sort((p, q) => q.abs * Math.abs(q.d) - p.abs * Math.abs(p.d));
  }

  function labelRows(f) {
    const A = f.ref.metE, B = f.metE, rows = [];
    if (!A && !B) return rows;
    const turn = S.index.turnover(f.v), turnR = S.index.turnover(f.ref.v);
    for (let m = 0; m < S.model.mets.length; m++) {
      if (S.index.currency[S.model.mets[m].b] || (turn[m] < 1e-7 && turnR[m] < 1e-7)) continue;
      const a = A ? A[m] : 0, b = B ? B[m] : 0;
      if (Math.abs(b - a) < 0.005) continue;
      rows.push({ met: m, a, b, d: b - a });
    }
    return rows.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
  }

  const arrowRow = (label, a, b, key, share, cls = "") => {
    const pal = SCALES.delta[loadLook().delta] || SCALES.delta.default;
    const bg = `rgb(${(share >= 0 ? pal.up : pal.down).join(",")})`;
    return `<div class="bar-row wide cmp ${cls}" data-go="${key}"><span class="nm" title="${esc(label)}">${esc(label)}</span><span class="val"><b>${b}</b> vs ${a}</span><div class="bar"><i style="width:${Math.max(1.5, 100 * Math.abs(share))}%;background:${bg}"></i></div></div>`;
  };

  /** Extra blocks of the summary panel while comparing. */
  function summaryHtml(f) {
    if (f.refEnded) return `<div class="note cmpnote">${endedNote(f.refEnded)}</div>`;
    if (!f.ref?.scen) return "";
    const sc = f.ref.scen;
    let h = `<div class="note cmpnote">${t("cmp.summaryNote", { name: esc(sc.name), what: esc(sc.summary), cur: esc(shownName()) })}${sc.result.frames.length > 1 || S.result.frames.length > 1 ? "<br>" + t("cmp.timeNote", { a: fmtTime(f.ref.t), b: fmtTime(f.t) }) : ""}${sc.opsKey !== app.opsKey() ? "<br>" + t("cmp.modelsDiffer") : ""}</div>`;
    const ex = exchangeRows(f).slice(0, 10);
    if (ex.length) {
      const mx = Math.max(...ex.map((r) => Math.abs(r.d)), 1e-12);
      h += `<div id="cmpExchanges"><h4>${t("cmp.exchanges")}${small(t("cmp.exchUnit"))}</h4>` + ex.map((r) => arrowRow(r.name, fmtFlux(r.a), fmtFlux(r.b), `met:${r.met}`, r.d / mx)).join("") + `</div>`;
    }
    const pw = pathwayRows(f).slice(0, 8);
    if (pw.length) h += `<h4>${t("cmp.pathways")}${small(t("cmp.pathUnit"))}</h4>` + pw.map((r) => arrowRow(S.model.subsystems[r.ss], fmtFlux(r.a), fmtFlux(r.b), `sub:${r.ss}`, r.d)).join("");
    const lb = labelRows(f).slice(0, 10);
    if (lb.length) h += `<h4>${t("cmp.label")}${small(t("cmp.labelUnit"))}</h4>` + lb.map((r) => arrowRow(S.index.metName(r.met), (100 * r.a).toFixed(1), (100 * r.b).toFixed(1), `met:${r.met}`, clamp1(3 * r.d))).join("");
    else if (f.metE || f.ref.metE) h += `<h4>${t("cmp.label")}</h4><p class="meta">${t("cmp.labelSame")}</p>`;
    return h;
  }

  /** "Scenario X stops at t (no feasible solution)" or "was run until t". */
  function endedNote(e) {
    return e.stopT !== null
      ? t("cmp.endedStop", { name: esc(e.scen.name), t: fmtTime(e.stopT), last: fmtTime(e.t), why: esc(app.statusWhy ? app.statusWhy(e.status) : e.status) })
      : t("cmp.endedHorizon", { name: esc(e.scen.name), t: fmtTime(e.t) });
  }

  // ------------------------------------------------------- isotopologues of A ----
  function refSampler(ref) {
    const sc = ref.scen, rf = ref.frame, c = sc.ctx;
    if (!rf.e) return null;
    if (sc.result.frames.length === 1) return { mid: (m, n, ms) => (rf.sampler ||= new IsotopologueSampler(c.tracer, c.index, rf.v, rf.inputs, rf.e, rf.elements)).mid(m, n, ms) };
    const R = sc.result;
    if (!R.instant) return null;
    const els = R.frames.find((x) => x.e)?.elements;
    R.dynS ||= IsotopologueSampler.dynamic(c.tracer, c.index, R.frames, els, R.dyn.pool, R.instant);
    return { mid: (m, n, ms) => R.dynS.mid(m, n, ms, ref.frameIdx) };
  }

  /** Isotopologue distribution of metabolite m (current model index) in the compared scenario. */
  function refMid(f, m) {
    const ref = f.ref, a = alignment(ref.scen), rm = a ? a.met[m] : m;
    if (rm < 0) return { missing: true };
    const key = "mid:" + rm + ":" + ref.frameIdx;
    const cache = ref.scen.midCache || (ref.scen.midCache = new Map());
    if (cache.has(key)) return cache.get(key);
    const s = refSampler(ref);
    const r = s ? s.mid(rm, 2000, 220) : null;
    cache.set(key, r);
    return r;
  }

  /** Paired bars: scenario (A) and current (B). */
  function pairedMid(da, db) {
    const len = Math.max(da?.length || 0, db?.length || 0);
    let last = len - 1;
    while (last > 1 && (da?.[last] || 0) < 0.002 && (db?.[last] || 0) < 0.002) last--;
    const n = last + 1, every = n > 14 ? Math.ceil(n / 10) : 1;
    const col = (k) => {
      const a = da ? da[k] || 0 : 0, b = db ? db[k] || 0 : 0;
      return `<div class="col pair" title="M+${k}: ${(100 * b).toFixed(1)} % vs ${(100 * a).toFixed(1)} %"><i class="a" style="height:${(100 * a).toFixed(1)}%"></i><i class="b" style="height:${(100 * b).toFixed(1)}%"></i></div>`;
    };
    return `<div class="mid paired">${Array.from({ length: n }, (_, k) => col(k)).join("")}</div>
      <div class="mid-axis">${Array.from({ length: n }, (_, k) => `<span>${k % every ? "" : n > 9 ? k : "M+" + k}</span>`).join("")}</div>`;
  }

  /** Fill the comparison block of the metabolite panel. @param cur () => current distribution (or null) */
  function fillMetCompare(box, f, m, cur) {
    const ref = f.ref;
    if (!ref?.scen) { box.hidden = true; return; }
    box.hidden = false;
    const sc = ref.scen, a = alignment(sc), rm = a ? a.met[m] : m;
    const eA = ref.metE ? ref.metE[m] : 0, eB = f.metE ? f.metE[m] : 0;
    let h = `<h4>${t("cmp.metTitle", { name: esc(sc.name), cur: esc(shownName()) })}</h4>`;
    if (rm < 0) { box.innerHTML = h + `<p class="meta">${t("cmp.metMissing")}</p>`; return; }
    const turnR = (ref.v && S.index.turnover(ref.v)[m]) || 0, turn = S.index.turnover(f.v)[m];
    h += `<div class="cards"><div class="card" title="${esc(t("cmp.turnoverHint"))}"><div class="lbl">${t("cmp.turnover")}</div><div style="margin-top:6px"><b>${fmtFlux(turn)}</b> <span style="color:var(--muted)">vs ${fmtFlux(turnR)}</span></div><div class="meta" style="margin-top:3px;font-size:10.5px">${t("cmp.turnoverHint")}</div></div>`;
    if (ref.metE || f.metE) h += `<div class="card"><div class="lbl">${t("cmp.enrich")}</div><div style="margin-top:6px"><b>${(100 * eB).toFixed(1)} %</b> <span style="color:var(--muted)">vs ${(100 * eA).toFixed(1)} %</span></div></div>`;
    h += `</div>`;
    box.innerHTML = h + `<div id="cmpMid"><p class="meta">${t("mid.computing")}</p></div>`;
    if (!ref.frame.e && !f.e) { box.querySelector("#cmpMid").innerHTML = `<p class="meta">${t("cmp.noLabelEither")}</p>`; return; }
    setTimeout(() => {
      if (!box.isConnected) return;
      const ra = ref.frame.e ? refMid(f, m) : null, da = ra && !ra.missing ? ra.dist : null;
      const cr = typeof cur === "function" ? cur() : cur, db = cr ? cr.dist : null;
      const host = box.querySelector("#cmpMid");
      if (!host) return;
      if (!da && !db) { host.innerHTML = `<p class="meta">${t("mid.none")}</p>`; return; }
      const unl = (d, o) => d || (o ? o.map((_, k) => (k ? 0 : 1)) : null); // no tracer: everything M+0
      host.innerHTML = pairedMid(unl(da, db), unl(db, da)) + `<div class="meta" style="margin-top:6px"><span class="sw a"></span> ${esc(sc.name)} &nbsp; <span class="sw b"></span> ${esc(shownName())}<br>${t("cmp.midCaption")}</div>`;
    }, 40);
  }

  // ------------------------------------------------------------------- export ----
  function exportData() {
    const f = app.frame();
    if (!f?.ref?.scen) return null;
    return { name: f.ref.scen.name, summary: f.ref.scen.summary, exchanges: exchangeRows(f), pathways: pathwayRows(f), label: labelRows(f), refMid: (m) => refMid(f, m), t: f.ref.t };
  }

  return { save, render, attach, setCompare, current, shownName, bindPicker, summaryHtml, fillMetCompare, exportData, labelRows, alignment, runEnd, lastOk, endedNote };
}

// Simulation orchestration: medium -> bounds -> FBA (worker) -> isotope propagation.
import { packNetwork } from "./core/fba.js";
import { RESULTS, hashNetwork } from "./core/rescache.js";
import { packPoolMeta } from "./core/poolpredict.js";
import { applyMedium, findExchanges, uptakeCapacity, UNLIMITED } from "./core/medium.js";
import { TRACE_SECRETION, FREE_SECRETION, atpMaintenanceRxn } from "./core/measured.js";
import { CONTEXT_PENALTY } from "./core/contexts.js";
import { OPEN_AS_OBJECTIVE, MAINT_AS_OBJECTIVE, isGrowthRxn } from "./core/objectives.js";
import { Tracer } from "./core/tracer.js";
import { t } from "./i18n.js";

export class Simulator {
  /** @param backend optional replacement for the solver worker: async ({ type, ... }) => result (used by the tests) */
  constructor(model, structures, atommaps, backend) {
    this.model = model;
    this.tracer = new Tracer(model, structures, atommaps);
    this.exchanges = findExchanges(model);
    this.baseLb = Float64Array.from(model.rxns, (r) => r.lb);
    this.baseUb = Float64Array.from(model.rxns, (r) => r.ub);
    this.ngamRxn = atpMaintenanceRxn(model);
    this.pending = new Map();
    const net = packNetwork(model);
    this.netKey = hashNetwork(net); // results of this network can be served from js/core/rescache.js
    if (backend) { this._post = backend; this.ready = backend({ type: "init", net }); return; }
    this.worker = new Worker(new URL("./core/solver.worker.js", import.meta.url), { type: "module" });
    this.seq = 0;
    this.worker.onmessage = (ev) => {
      const p = this.pending.get(ev.data.id);
      if (!p) return;
      this.pending.delete(ev.data.id);
      if (ev.data.ok) p.resolve(ev.data.result); else p.reject(new Error(ev.data.error));
    };
    this.worker.onerror = (ev) => {
      for (const [, p] of this.pending) p.reject(new Error(ev.message || t("err.worker")));
      this.pending.clear();
    };
    this.ready = this._post({ type: "init", net });
  }

  dispose() { this.worker?.terminate(); }

  /** Every computation goes through here: served from the result cache when it holds this exact problem. */
  _call(msg) {
    const key = RESULTS.entries.size || RESULTS.recording ? RESULTS.key(this.netKey, msg) : null;
    if (key) {
      const hit = RESULTS.get(key, msg);
      if (hit !== undefined) return Promise.resolve(hit);
    }
    const p = this._post(msg);
    return RESULTS.recording ? p.then((res) => { RESULTS.put(key, res); return res; }) : p;
  }

  _post(msg) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...msg, id });
    });
  }

  /** Split the user's supply list into exchange-driven medium and internal injections. */
  _supplies(supplies, concOverride) {
    const medium = [], sources = [], srcItems = [];
    for (const it of supplies) {
      const conc = concOverride?.get(it.met) ?? it.conc;
      if (this.exchanges.has(it.met)) medium.push({ ...it, conc });
      else if (conc > 0) {
        sources.push({ met: it.met, max: it.unlimited ? UNLIMITED : uptakeCapacity(conc, it.vmax, it.km), min: it.min || 0 });
        srcItems.push(it);
      }
    }
    return { medium, sources, srcItems };
  }

  /** Flux caps for perturbed reactions: knockout -> 0, knockdown -> fraction of the reference flux. */
  _caps(perturb, refV) {
    const caps = new Map();
    for (const [j, a] of perturb) {
      const v0 = Math.abs(refV[j]);
      if (a <= 0) caps.set(j, 0);
      else if (v0 > 1e-9) caps.set(j, a * v0); // unused in the reference: a partial knockdown has nothing to scale
    }
    return caps;
  }

  /**
   * Every flux cap of a run: the perturbations of cfg scaled by the reference fluxes refV (as _caps), plus the absolute
   * ceilings of cfg.fluxCaps ([[reaction, mmol/gDW/h]], e.g. proteomics fold changes applied to another condition's
   * fluxes). Either may be missing; null when there is none. The unperturbed reference run never gets them.
   */
  _capsOf(cfg, refV) {
    const caps = cfg.perturb?.length && refV ? this._caps(cfg.perturb, refV) : null;
    if (!cfg.fluxCaps?.length) return caps;
    const out = caps || new Map();
    for (const [j, c] of cfg.fluxCaps) out.set(j, Math.min(out.get(j) ?? Infinity, Math.max(0, c)));
    return out;
  }

  /**
   * Key of the reference solution of a run (this._reference): everything the unperturbed problem depends on. The
   * blocked reactions of a cell type enter by content (two cell types can block as many reactions), and an internal
   * source's minimum (it.min) as well; a key that misses an input hands back the reference of another problem.
   */
  _key(cfg, supplies) {
    return JSON.stringify([cfg.objective, cfg.maximize, cfg.parsimonious, cfg.secondary || null, cfg.measured || null,
      cfg.context ? [cfg.context.id, cfg.context.mode, cfg.context.block] : null,
      supplies.map((it) => [it.met, it.conc, it.vmax, it.km, it.min || 0, it.unlimited ? 1 : 0, it.hold ? 1 : 0, it.forced ? 1 : 0])]);
  }

  /**
   * Flux range of reaction j (FVA): [min, max] with the objective at its optimum, under the same medium, measured
   * fluxes, cell type and (given the reference fluxes) perturbations as a steady-state run.
   */
  async fluxRange(cfg, supplies, j, refV, cycles = null) {
    const caps = this._capsOf(cfg, refV);
    const res = await this._solve({ ...cfg, fva: j, fvaCycles: cycles }, supplies, null, null, caps);
    return res.status === "optimal" ? { range: res.range, relaxed: !!res.relaxed } : { status: res.status };
  }

  /**
   * Knockout screen: the objective with each group of reactions closed (FBA only, no pFBA), under the same medium,
   * measured fluxes and cell type. Measured fluxes that become impossible are relaxed, as in a normal knockout.
   * @param groups [Int32Array of reactions]  @param onProgress (done, total) -> false to stop
   * @returns [{ objective, status, relaxed }] in the order of groups (shorter if stopped)
   */
  async screenKnockouts(cfg, supplies, groups, onProgress, refV = null) {
    const base = { ...cfg, parsimonious: false, perturb: [] }, out = [];
    // background: the perturbations of cfg (given the unperturbed fluxes refV), kept in every knockout of the screen,
    // so that the screen finds what becomes essential on top of them (synthetic lethality)
    const bg = this._capsOf(cfg, refV);
    const capsOf = (g) => { const c = new Map(bg || []); for (const j of g) c.set(j, 0); return c; };
    // Solution reuse (exact): a flux vector that reaches the unperturbed optimum with every reaction of a group at
    // zero is still feasible with that group closed, so that knockout keeps the optimum and needs no LP. Optimal
    // vectors found along the way (the reference and each knockout that keeps the optimum) are pooled.
    const r0 = await this._solve(base, supplies, null, null, bg);
    const ref = r0.status === "optimal" ? r0.objective : null, tol = Math.abs(ref ?? 0) * 1e-7 + 1e-12;
    const pool = ref !== null ? [r0.v] : [];
    const free = (g) => pool.some((v) => g.every((j) => Math.abs(v[j]) <= 1e-9));
    for (let i = 0; i < groups.length; i++) {
      if (ref !== null && free(groups[i])) out.push({ objective: ref, status: "optimal", relaxed: !!r0.relaxed });
      else {
        const r = await this._solve(base, supplies, null, null, capsOf(groups[i]));
        out.push({ objective: r.status === "optimal" ? r.objective : 0, status: r.status, relaxed: !!r.relaxed });
        if (ref !== null && r.status === "optimal" && !!r.relaxed === !!r0.relaxed && r.objective >= ref - tol && pool.length < 64) pool.push(r.v);
      }
      if (onProgress && onProgress(i + 1, groups.length) === false) break;
    }
    return out;
  }

  /**
   * Counterfactual FBA screen for regulator perturbations: each entry in `pertList` is a Map<rxn, activity 0..1>
   * (already evaluated through GPR rules so redundant isoenzymes stay at 1). Runs pFBA under the current medium,
   * measured fluxes, objective and cell-type context so the resulting flux vectors yield consistent process-level
   * deltas (ATP, NADPH, redox, protein precursors, objective, or any metabolite turnover).
   * @param pertList Array<Map<number, number>>
   * @returns { base: { status, objective, v }, results: Array<{ status, objective, v, relaxed }> }
   */
  async screenRegulators(cfg, supplies, pertList, refV = null, onProgress = null) {
    const base = { ...cfg, parsimonious: true, perturb: [] };
    const bg = this._capsOf(cfg, refV);
    const r0 = await this._solve(base, supplies, null, null, bg);
    const baseV = r0.status === "optimal" ? r0.v : refV;
    const out = [];
    for (let i = 0; i < pertList.length; i++) {
      const pert = pertList[i];
      if (!pert || !pert.size) {
        out.push({ status: r0.status, objective: r0.status === "optimal" ? r0.objective : 0, v: baseV, relaxed: !!r0.relaxed, unchanged: true });
      } else {
        const caps = new Map(bg || []);
        let anyBound = false;
        for (const [j, a] of pert) {
          const v0 = Math.abs(baseV ? baseV[j] : 0);
          if (a <= 0) {
            caps.set(j, 0);
            if (v0 > 1e-9) anyBound = true;
          } else if (v0 > 1e-9 && a < 0.999) {
            const c = a * v0;
            caps.set(j, caps.has(j) ? Math.min(caps.get(j), c) : c);
            anyBound = true;
          }
        }
        if (!anyBound) {
          out.push({ status: r0.status, objective: r0.status === "optimal" ? r0.objective : 0, v: baseV, relaxed: !!r0.relaxed, unchanged: true });
        } else {
          const r = await this._solve(base, supplies, null, null, caps);
          out.push({ status: r.status, objective: r.status === "optimal" ? r.objective : 0, v: r.status === "optimal" ? r.v : null, relaxed: !!r.relaxed });
        }
      }
      if (onProgress && onProgress(i + 1, pertList.length) === false) break;
    }
    return { base: { status: r0.status, objective: r0.status === "optimal" ? r0.objective : 0, v: baseV }, results: out };
  }

  /**
   * Least-absolute-deviation fit of measured exchange rates to the network (js/core/fitexchange.js):
   * which rates are consistent with each other and, when they are not, which ones have to give way.
   * @param params { lb, ub, measurements: [{ rxn, dir, rate, sigma, met }], minSigma? }
   * @returns { status, deviation, v, residuals }
   */
  async fitExchanges(params) {
    await this.ready;
    return this._call({ type: "fit", params });
  }

  /**
   * Predict intracellular metabolite accumulations & depletions via MOMA-slack (S·v = δ),
   * two-pass thermodynamic MDF, or both (including A -> B differential MDF when vRef is supplied).
   */
  async predictPools(cfg, supplies, { mode = "none", v, vRef = null, thermo = null, currency = null, concOverride = null, opts = {} } = {}) {
    if (!mode || mode === "none" || !v) return null;
    await this.ready;
    let lbB = null, ubB = null;
    if ((mode === "moma" || mode === "both") && vRef) {
      const { medium } = this._supplies(supplies, concOverride);
      const bnd = applyMedium(this.model, this.exchanges, medium, this.baseLb, this.baseUb);
      lbB = bnd.lb; ubB = bnd.ub;
      const measured = cfg.measured?.items?.length || cfg.measured?.ngam > 0 ? cfg.measured : null;
      if (measured && !cfg.relaxed) this._applyMeasured(measured, medium, lbB, ubB, null, false, cfg.objective, cfg.secondary?.rxn);
      const ctx = cfg.context;
      if (ctx && ctx.mode !== "penalty") for (const j of ctx.block) { lbB[j] = 0; ubB[j] = 0; }
      const pertCaps = this._capsOf(cfg, vRef);
      if (pertCaps) {
        for (const [j, cap] of pertCaps) {
          ubB[j] = Math.min(ubB[j], cap); lbB[j] = Math.max(lbB[j], -cap);
          if (lbB[j] > ubB[j]) lbB[j] = ubB[j] = cap === 0 ? 0 : Math.sign(lbB[j]) * cap;
        }
      }
    }
    if (!this._poolMeta) this._poolMeta = packPoolMeta(this.model, currency);
    return this._call({
      type: "pools",
      params: { mode, meta: this._poolMeta, v, vRef, lbB, ubB, thermo, opts },
    });
  }

  /**
   * Medium screen: the objective with each medium component left out (its uptake closed; a measured rate for it is
   * dropped, as in a phase plane), under the same measured fluxes, cell type and, given refV, the perturbations of cfg.
   * @param mets [metabolite index]  @returns [{ objective, status, relaxed }] in the order of mets (shorter if stopped)
   */
  async screenMedium(cfg, supplies, mets, onProgress, refV = null) {
    const bg = this._capsOf(cfg, refV), out = [];
    for (let i = 0; i < mets.length; i++) {
      const m = mets[i];
      const base = { ...cfg, parsimonious: false, perturb: [], measured: cfg.measured ? { ...cfg.measured, items: cfg.measured.items.filter((x) => x.met !== m) } : undefined };
      const r = await this._solve(base, supplies.filter((it) => it.met !== m), null, null, bg);
      out.push({ objective: r.status === "optimal" ? r.objective : 0, status: r.status, relaxed: !!r.relaxed });
      if (onProgress && onProgress(i + 1, mets.length) === false) break;
    }
    return out;
  }

  /**
   * Phase plane: the objective as the maximum uptake of one medium metabolite goes through xs (FBA only, no pFBA),
   * with the same medium, measured fluxes (except that metabolite's) and cell type; perturbations are left out.
   * @returns [{ x, objective, status, relaxed, limit }] (limit: the bound that limits the objective most there)
   */
  async phasePlane(cfg, supplies, met, xs, onProgress) {
    const base = { ...cfg, secondary: null, parsimonious: false, perturb: [], noRelax: true, measured: cfg.measured ? { ...cfg.measured, items: cfg.measured.items.filter((x) => x.met !== met) } : undefined };
    const out = [];
    for (let i = 0; i < xs.length; i++) {
      const r = await this._solve(base, supplies, null, new Map([[met, xs[i]]]), null);
      out.push({ x: xs[i], objective: r.status === "optimal" ? r.objective : 0, status: r.status, relaxed: !!r.relaxed, limit: r.status === "optimal" ? r.limits?.[0] : null, srcItems: r.srcItems });
      if (onProgress && onProgress(i + 1, xs.length) === false) break;
    }
    return out;
  }

  /**
   * Trade-off curve between the objective and cfg.secondary: for each fraction of the objective's optimum, the best
   * secondary (FBA only), with the same medium, measured fluxes and cell type; perturbations are left out.
   * @returns [{ frac, primary, secondary, status }]
   */
  async tradeoff(cfg, supplies, fracs, onProgress) {
    const out = [];
    for (let i = 0; i < fracs.length; i++) {
      const r = await this._solve({ ...cfg, parsimonious: false, perturb: [], noRelax: true, secondary: { ...cfg.secondary, frac: fracs[i] } }, supplies);
      out.push({ frac: fracs[i], primary: r.status === "optimal" ? r.objective : 0, secondary: r.secondary?.value ?? 0, status: r.status });
      if (onProgress && onProgress(i + 1, fracs.length) === false) break;
    }
    return out;
  }

  /**
   * FVA of several reactions in one go (one FBA, then two LPs per reaction), optionally at a fraction of the optimum
   * and with the flux vectors at both ends (to see what replaces a flexible reaction).
   */
  async fluxRanges(cfg, supplies, rxns, refV, { frac = 1, solutions = false, cycles = null } = {}) {
    const caps = this._capsOf(cfg, refV);
    const res = await this._solve({ ...cfg, fva: Array.from(rxns), fvaFrac: frac, fvaSolutions: solutions, fvaCycles: cycles }, supplies, null, null, caps);
    return res.status === "optimal" ? { ranges: res.ranges, solutions: res.solutions, relaxed: !!res.relaxed } : { status: res.status };
  }

  /**
   * Label propagation on a given flux vector (isotopic steady state), for the tracer-experiment designer.
   * @param src    { sourceFlux, srcItems } of the run the fluxes come from (injections), or null
   * @param labels Map met -> per-atom labelled fraction of what enters (label x fraction)
   * @returns { e, inputs } as in a steady-state frame
   */
  traceFlux(v, src, labels) {
    const inputs = [];
    for (const [met, e] of this.exchanges) { const up = v[e.rxn] * e.dir; if (up > 1e-9) inputs.push({ met, flux: up, label: labels.get(met) || null }); }
    src?.srcItems?.forEach((it, i) => { if (src.sourceFlux[i] > 1e-9) inputs.push({ met: it.met, flux: src.sourceFlux[i], label: labels.get(it.met) || null }); });
    const prog = this.tracer.compile(v, inputs), sol = this.tracer.advance(prog, null, Infinity);
    return { e: Float32Array.from(sol.e.subarray(0, this.tracer.nAtoms)), inputs };
  }

  /** The unperturbed reference is reused while medium and objective stay the same. */
  async _reference(key, compute) {
    if (this.refCache && this.refCache.key === key) return this.refCache.value;
    const value = await compute();
    this.refCache = { key, value };
    return value;
  }

  async _solve(cfg, supplies, concOverride, capLimit, pertCaps) {
    const { medium, sources, srcItems } = this._supplies(supplies, concOverride);
    const { lb, ub } = applyMedium(this.model, this.exchanges, medium, this.baseLb, this.baseUb);
    if (capLimit) {
      for (const it of medium) {
        const lim = capLimit.get(it.met);
        if (lim === undefined) continue;
        const e = this.exchanges.get(it.met);
        if (e.dir < 0) {
          lb[e.rxn] = Math.max(lb[e.rxn], -lim);
          if (it.forced && !it.unlimited) ub[e.rxn] = lb[e.rxn];
        } else {
          ub[e.rxn] = Math.min(ub[e.rxn], lim);
          if (it.forced && !it.unlimited) lb[e.rxn] = ub[e.rxn];
        }
      }
    }
    // a reaction closed in the published model but usable as objective (Mouse-GEM's MAR13082): open while it is the objective
    const sec = cfg.secondary && cfg.secondary.rxn !== cfg.objective && this.model.rxns[cfg.secondary.rxn] && !this.model.rxns[cfg.secondary.rxn].removed ? cfg.secondary : null;
    for (const j of sec ? [cfg.objective, sec.rxn] : [cfg.objective]) {
      const or = this.model.rxns[j];
      if (or && !or.removed && OPEN_AS_OBJECTIVE.has(or.id) && lb[j] === 0 && ub[j] === 0) ub[j] = 1000;
      if (or && !or.removed && MAINT_AS_OBJECTIVE.has(or.id)) ub[j] = 1000;
    }
    const measured = cfg.measured?.items?.length || cfg.measured?.ngam > 0 ? cfg.measured : null;
    // a perturbed cell keeps the measured phenotype of the reference; only if that becomes impossible are the
    // measured fluxes relaxed (below), as in any other case
    if (measured) this._applyMeasured(measured, medium, lb, ub, capLimit, !!cfg.relaxed, cfg.objective, sec?.rxn);
    // Maximising the release of a metabolite asks the cell to make it: its uptake is closed, otherwise a medium
    // that contains it (glucose, urea, lactate, GSH in Plasmax...) would just be passed through.
    const goals = [[cfg.objective, cfg.maximize]];
    if (sec) goals.push([sec.rxn, sec.maximize !== false]);
    for (const [, e] of this.exchanges) {
      const g = goals.find(([j]) => j === e.rxn);
      if (!g || (g[1] ? 1 : -1) !== -e.dir) continue;
      if (e.dir < 0) lb[e.rxn] = Math.max(lb[e.rxn], 0); else ub[e.rxn] = Math.min(ub[e.rxn], 0); // uptake = dir * v <= 0
      if (lb[e.rxn] > ub[e.rxn]) lb[e.rxn] = ub[e.rxn] = 0;
    }
    // cell-type context: reactions without a detected enzyme are closed ("block") or only made costlier in the
    // parsimonious stage ("penalty"); the cell keeps them in both the reference and any perturbed run
    const ctx = cfg.context;
    if (ctx && ctx.mode !== "penalty") for (const j of ctx.block) { lb[j] = 0; ub[j] = 0; }
    if (pertCaps) {
      for (const [j, cap] of pertCaps) {
        ub[j] = Math.min(ub[j], cap); lb[j] = Math.max(lb[j], -cap);
        if (lb[j] > ub[j]) lb[j] = ub[j] = cap === 0 ? 0 : Math.sign(lb[j]) * cap;
      }
    }
    await this.ready;
    let res = await this._call({
      type: "solve",
      params: { lb, ub, objective: cfg.objective, maximize: cfg.maximize, parsimonious: cfg.parsimonious, sources, secondary: cfg.fva === undefined ? sec : null,
        penalty: ctx && ctx.mode === "penalty" ? { rxns: ctx.block, w: CONTEXT_PENALTY } : undefined, fva: cfg.fva, fvaFrac: cfg.fvaFrac, fvaSolutions: cfg.fvaSolutions, fvaCycles: cfg.fvaCycles },
    });
    // the measured fluxes belong to cells in a rich medium: when they cannot be met (a nutrient removed or
    // exhausted, a perturbation…) they are relaxed instead of leaving the user without a solution
    if (measured && res.status !== "optimal" && !cfg.relaxed && !cfg.noRelax) {
      res = await this._solve({ ...cfg, relaxed: true }, supplies, concOverride, capLimit, pertCaps);
      res.relaxed = true;
      return res;
    }
    res.srcItems = srcItems;
    return res;
  }

  /**
   * Pin exchange fluxes to measured values (± tol). They replace the uptake ceilings that the medium gives.
   * An uptake is only applied when the metabolite is in the medium, and never above what is physically left
   * (dynamic mode). Relaxed (when the pinned problem has no solution): uptakes keep only their measured
   * maximum and secretions are left free. The objective's own exchange is never capped as a trace nor pinned to a measurement.
   */
  _applyMeasured(meas, medium, lb, ub, capLimit, perturbed, objective, objective2 = -1) {
    const tol = Math.max(0, meas.tol ?? 0.2), present = new Map(medium.map((it) => [it.met, it]));
    // unmeasured organic products: traces only
    if (meas.ngam > 0 && this.ngamRxn >= 0) lb[this.ngamRxn] = Math.max(lb[this.ngamRxn], Math.min(meas.ngam, ub[this.ngamRxn]));
    const measuredMets = new Set(meas.items.map((x) => x.met));
    for (const [met, e] of this.exchanges) {
      // exchanges added by a model edit are left free: the user put them there to be used
      if (measuredMets.has(met) || e.rxn === objective || e.rxn === objective2 || this.model.rxns[e.rxn].user || FREE_SECRETION.has(this.model.bases[this.model.mets[met].b].n)) continue;
      const trace = meas.trace ?? TRACE_SECRETION;
      if (e.dir < 0) ub[e.rxn] = Math.min(ub[e.rxn], trace); else lb[e.rxn] = Math.max(lb[e.rxn], -trace);
    }
    for (const { met, rate } of meas.items) {
      const e = this.exchanges.get(met);
      if (!e || !rate || e.rxn === objective || e.rxn === objective2) continue; // the objectives' own exchanges are left to them
      let lo, hi; // range of uptake (positive) or secretion (negative), in "uptake" terms
      if (rate > 0) {
        const it = present.get(met);
        if (!it || (!it.unlimited && !(it.conc > 0))) continue; // nothing to take up
        hi = rate * (1 + tol); lo = perturbed ? 0 : rate * (1 - tol);
        const avail = capLimit?.get(met);
        if (avail !== undefined) { hi = Math.min(hi, avail); lo = Math.min(lo, hi); }
      } else {
        if (perturbed) continue;
        lo = rate * (1 + tol); hi = rate * (1 - tol);
      }
      // uptake = dir · v
      const a = lo * e.dir, b = hi * e.dir;
      lb[e.rxn] = Math.min(a, b); ub[e.rxn] = Math.max(a, b);
    }
  }

  /** Tracer inputs: every uptake and injection, labelled where the user marked atoms. */
  _inputs(res, supplies) {
    const labelOf = new Map();
    for (const it of supplies) {
      if (it.label && it.label.some((x) => x > 0)) labelOf.set(it.met, Float64Array.from(it.label, (x) => x * (it.fraction ?? 1)));
    }
    const inputs = [];
    for (const [met, e] of this.exchanges) {
      const up = res.v[e.rxn] * e.dir;
      if (up > 1e-9) inputs.push({ met, flux: up, label: labelOf.get(met) || null });
    }
    res.srcItems.forEach((it, i) => {
      if (res.sourceFlux[i] > 1e-9) inputs.push({ met: it.met, flux: res.sourceFlux[i], label: labelOf.get(it.met) || null });
    });
    return inputs;
  }

  _elements(supplies, structures) {
    const els = new Set();
    for (const it of supplies) {
      if (!it.label) continue;
      const st = structures[this.model.bases[this.model.mets[it.met].b].id];
      it.label.forEach((x, a) => { if (x > 0) els.add(st ? st.e[a] : "C"); });
    }
    return els;
  }

  _frame(t, res, inputs, prog, sol, elements, extra = {}) {
    const frame = { t, v: res.v, status: res.status, objective: res.objective, inputs, sourceFlux: res.sourceFlux, srcItems: res.srcItems, elements, relaxed: !!res.relaxed, limits: res.limits, metValue: res.metValue, ...extra };
    if (sol) {
      const sum = this.tracer.summarize(prog, sol, elements);
      frame.e = Float32Array.from(sol.e.subarray(0, this.tracer.nAtoms));
      frame.metE = sum.metE;
      frame.uncertain = sum.uncertain;
      frame.converged = sol.converged;
    }
    return frame;
  }

  /** Flux balance + isotopic steady state. */
  async runSteady(cfg, supplies, structures, onPhase) {
    let ref = null;
    if (cfg.perturb?.length) {
      onPhase?.("ref");
      const r = await this._reference("s|" + this._key(cfg, supplies), () => this._solve(cfg, supplies));
      if (r.status === "optimal") ref = { v: r.v, objective: r.objective };
      onPhase?.("run");
    }
    const caps = this._capsOf(cfg, ref?.v || null);
    const res = await this._solve(cfg, supplies, null, null, caps);
    if (res.status !== "optimal") return { frames: [{ t: 0, v: res.v, status: res.status, objective: 0, inputs: [], ref }], solveMs: res.ms };
    const inputs = this._inputs(res, supplies);
    const elements = this._elements(supplies, structures);
    let prog = null, sol = null;
    if (inputs.some((i) => i.label)) {
      prog = this.tracer.compile(res.v, inputs);
      sol = this.tracer.advance(prog, null, Infinity);
    }
    return { frames: [this._frame(0, res, inputs, prog, sol, elements, { ref })], solveMs: res.ms };
  }

  /**
   * Approximate dynamics: medium pools are depleted, uptake follows Michaelis-Menten
   * kinetics, FBA is re-solved when uptake capacities move, and label fills finite pools.
   * @param dyn { hours, biomass (gDW/L), pool (mmol/gDW), frames, res (a TIME_RES key) }
   */
  async runDynamic(cfg, supplies, structures, dyn, onProgress) {
    if (!cfg.perturb?.length) return this._dynamic(cfg, supplies, structures, dyn, (p, f, fs) => onProgress?.(p, f, fs, "run"), this._capsOf(cfg, null));
    // perturbed run: an unperturbed run on the same time grid is the reference for every frame
    const key = "d|" + JSON.stringify([dyn.hours, dyn.biomass, dyn.pool, dyn.frames, dyn.res || "std", (dyn.events || []).map((ev) => [ev.t, ev.type, ev.met, ev.conc, ev.vmax, ev.km, ev.label ?? null, ev.fraction ?? null, ev.items])]) + this._key(cfg, supplies);
    const ref = await this._reference(key, () => this._dynamic(cfg, supplies, structures, dyn, (p, f, fs) => onProgress?.(p, f, fs, "ref"), null, true));
    const f0 = ref.frames[0];
    const caps = this._capsOf(cfg, f0 && f0.status === "optimal" ? f0.v : null);
    const attach = (f, k) => {
      const r = ref.frames[Math.min(k, ref.frames.length - 1)];
      f.ref = r && r.status === "optimal" ? { v: r.v, objective: r.objective, biomass: r.biomass } : null;
    };
    const res = await this._dynamic(cfg, supplies, structures, dyn, (p, f, fs) => { attach(f, fs.length - 1); onProgress?.(p, f, fs, "run"); }, caps);
    res.frames.forEach(attach);
    return res;
  }

  /**
   * @param dyn.events scheduled changes of the medium, applied at their time t (hours):
   *   { t, type: "add", met, conc, vmax, km, label?, fraction? }   add `conc` mM of an extracellular metabolite
   *   { t, type: "medium", items: [{ met, conc, vmax, km, unlimited, hold }] }   replace the whole medium (unlabelled)
   */
  async _dynamic(cfg, supplies, structures, dyn, onProgress, pertCaps, noTracer) {
    const { model, exchanges, tracer } = this;
    const T = dyn.hours;
    const events = (dyn.events || []).filter((ev) => ev.t < T).map((ev) => ({ ...ev, t: Math.max(0, ev.t) })).sort((a, b) => a.t - b.t);
    const hasLabel = (it) => !!(it.label && it.label.some((x) => x > 0));
    const elements = this._elements([...supplies, ...events.filter((ev) => ev.type === "add")], structures);

    // ---- state of the medium: concentration and isotopic make-up of every component
    // A component is a mix of batches (what was there, what was added later); uptake does not tell them apart.
    const injections = supplies.filter((it) => !exchanges.has(it.met));
    const st = new Map(), outConc = new Map(), instant = new Set();
    const tracked = (s) => !s.unlimited && !s.hold; // finite and not replenished: it gets depleted
    const put = (it, labelled) => {
      const conc = it.unlimited ? 1 : it.conc;
      st.set(it.met, {
        conc, vmax: it.vmax, km: it.km, unlimited: !!it.unlimited, hold: !!it.hold, forced: !!it.forced,
        batches: conc > 0 ? [{ amt: conc, label: labelled && hasLabel(it) ? Float64Array.from(it.label, (x) => (x > 0 ? 1 : 0)) : null, frac: it.fraction ?? 1 }] : [],
      });
    };
    for (const it of supplies) if (exchanges.has(it.met)) put(it, true);
    const apply = (ev) => {
      if (ev.type === "medium") {
        const keep = new Set(ev.items.map((it) => it.met));
        for (const [met, s] of st) if (!keep.has(met)) { s.conc = 0; s.unlimited = false; s.hold = false; s.forced = false; s.batches = []; }
        for (const it of ev.items) if (exchanges.has(it.met)) put(it, false);
        outConc.clear(); // secreted products are washed away with the old medium
      } else if (exchanges.has(ev.met) && ev.conc > 0) {
        let s = st.get(ev.met);
        if (!s) st.set(ev.met, (s = { conc: 0, vmax: ev.vmax, km: ev.km, unlimited: false, hold: false, forced: false, batches: [] }));
        if (s.unlimited) return;
        s.conc += ev.conc;
        s.batches.push({ amt: ev.conc, label: hasLabel(ev) ? Float64Array.from(ev.label, (x) => (x > 0 ? 1 : 0)) : null, frac: ev.fraction ?? 1 });
      }
    };
    const supplyList = () => [...injections, ...[...st].map(([met, s]) => ({ met, conc: s.conc, vmax: s.vmax, km: s.km, unlimited: s.unlimited, hold: s.hold, forced: s.forced }))];
    const mkInputs = (res) => {
      const inputs = [];
      for (const [met, ex] of exchanges) {
        const up = res.v[ex.rxn] * ex.dir;
        if (!(up > 1e-9)) continue;
        const s = st.get(met);
        let label = null, batches = null;
        if (s && s.batches.some((b) => b.label)) {
          const tot = s.batches.reduce((a, b) => a + b.amt, 0), n = tracer.atomsOf(met);
          label = new Float64Array(n);
          for (const b of s.batches) if (b.label) for (let a = 0; a < n; a++) label[a] += (b.amt * b.frac * b.label[a]) / tot;
          batches = s.batches.map((b) => ({ w: b.amt / tot, label: b.label, frac: b.frac }));
        }
        inputs.push({ met, flux: up, label, batches });
      }
      res.srcItems.forEach((it, i) => {
        if (res.sourceFlux[i] > 1e-9) inputs.push({ met: it.met, flux: res.sourceFlux[i], label: hasLabel(it) ? Float64Array.from(it.label, (x) => x * (it.fraction ?? 1)) : null });
      });
      return inputs;
    };

    // ---- time grid (see timeGrid below)
    const times = timeGrid(T, events.map((ev) => ev.t), dyn.frames, dyn.res);

    const isBiomassObj = isGrowthRxn(model.rxns[cfg.objective]);
    // a measured uptake replaces the kinetic ceiling of the medium (see _applyMeasured)
    const measUp = new Map();
    if (cfg.measured?.items) for (const x of cfg.measured.items) if (x.rate > 0) measUp.set(x.met, x.rate * (1 + (cfg.measured.tol ?? 0.2)));
    let X = dyn.biomass, res = null, prog = null, lastCaps = null, e = null, solveMs = 0, solves = 0, labelOn = false;
    const frames = [];
    const poolOf = (m) => {
      if (model.mets[m].c !== "e") return dyn.pool;
      const s = st.get(m);
      if (s) return tracked(s) ? 0 : s.conc / X; // a depleting component is defined directly by its (labelled) input
      return (outConc.get(m) || 0) / X;
    };
    const snapshot = () => {
      const c = new Map(outConc);
      for (const [met, s] of st) if (!s.unlimited) c.set(met, s.conc);
      return c;
    };
    for (let k = 1; k < times.length; k++) {
      const dt = times[k] - times[k - 1];
      let need = !res;
      for (const ev of events) if (ev.t === times[k - 1]) { apply(ev); need = true; }
      // uptake capacity cannot exceed what is physically left in the medium
      const caps = new Map(), limit = new Map();
      for (const [met, s] of st) {
        if (!tracked(s)) continue;
        instant.add(met);
        const avail = s.conc / (X * dt);
        caps.set(met, Math.min(measUp.get(met) ?? uptakeCapacity(s.conc, s.vmax, s.km), avail));
        limit.set(met, avail);
      }
      if (!need) for (const [m, cap] of caps) {
        const prev = lastCaps.get(m) ?? 0, ex = exchanges.get(m), s = st.get(m);
        const used = res.v[ex.rxn] * ex.dir;
        // re-solve only when a binding capacity moved noticeably (each solve costs seconds), or when forced PK influx decays
        // ... but never past what is physically left: an uptake above it would be clipped at zero and create matter
        if (used > cap * 1.08 || used > limit.get(m) * (1 + 1e-9) || (used > prev * 0.98 && cap > prev * 1.08) || (s?.forced && Math.abs(cap - prev) > 0.05 * Math.max(cap, prev, 1e-6))) { need = true; break; }
      }
      if (need) {
        res = await this._solve(cfg, supplyList(), null, limit, pertCaps);
        solveMs += res.ms; solves++;
        lastCaps = caps;
        if (res.status !== "optimal") {
          frames.push({ t: times[k], v: res.v, status: res.status, objective: 0, inputs: [], conc: snapshot(), biomass: X });
          break;
        }
        res.inputs = mkInputs(res);
        // once label has entered the cell it keeps being tracked, also after it is gone from the medium
        labelOn ||= res.inputs.some((i) => i.label);
        prog = !noTracer && labelOn ? tracer.compile(res.v, res.inputs) : null;
      }
      let sol = null;
      if (prog) { sol = tracer.advance(prog, e, dt, poolOf); e = sol.e; }
      // medium update
      for (const [met, ex] of exchanges) {
        const up = res.v[ex.rxn] * ex.dir;
        if (Math.abs(up) < 1e-12) continue;
        const s = st.get(met);
        if (!s) { if (up < 0) outConc.set(met, (outConc.get(met) || 0) - up * X * dt); continue; }
        if (!tracked(s)) continue; // replenished / unlimited components
        const next = Math.max(0, s.conc - up * X * dt);
        if (up > 0) { const f = s.conc > 0 ? next / s.conc : 0; for (const b of s.batches) b.amt *= f; }
        else { // secreted into a medium component: counted as unlabelled
          let b = s.batches.find((x) => !x.label);
          if (!b) s.batches.push((b = { amt: 0, label: null, frac: 1 }));
          b.amt += next - s.conc;
        }
        s.conc = next;
      }
      if (isBiomassObj) X *= Math.exp(res.objective * dt);
      const frame = this._frame(times[k], res, res.inputs, prog, sol, elements, { conc: snapshot(), biomass: X });
      frames.push(frame);
      onProgress?.(k / (times.length - 1), frame, frames);
    }
    return { frames, solveMs, solves, instant, events: events.map((ev) => ({ t: ev.t, type: ev.type, met: ev.met })) };
  }
}

/**
 * Time resolutions of the dynamic simulation: how many evenly spaced points are added to the logarithmic grid of
 * each segment, as a multiple of its logarithmic points.
 *  - log: logarithmic only (the grid of 1.4.x). Fine where label moves fastest -- just after the start and after
 *    each event -- but its last steps are about 1/5 of the segment, too coarse for explicit Euler when a nutrient
 *    runs out there: what is left of it is spread over the whole step, so one frame mixes two physiologies.
 *  - std (default): plus one even point per logarithmic one, so no step is longer than segment / points.
 *  - fine, vfine: twice and four times as many even points (shorter steps, proportionally more FBA solves).
 */
export const TIME_RES = { log: 0, std: 1, fine: 2, vfine: 4 };

/**
 * Frame times (hours) of a dynamic run of T hours with events at eventTimes: logarithmic from 10 s after the start and
 * after every event, plus the even points of `res`. One segment gets `frames` logarithmic points; with events each
 * gets 10-20 (90 in all at most).
 */
export function timeGrid(T, eventTimes = [], frames = 30, res = "std") {
  const t0 = 10 / 3600, k = TIME_RES[res] ?? TIME_RES.std;
  const cuts = [0, ...new Set(eventTimes.filter((t) => t > 0 && t < T)), T].sort((a, b) => a - b);
  const nSeg = cuts.length - 1, per = nSeg === 1 ? frames || 30 : Math.max(10, Math.min(20, Math.floor(90 / nSeg)));
  const times = [0];
  for (let g = 0; g < nSeg; g++) {
    const a = cuts[g], len = cuts[g + 1] - a;
    if (len <= t0 * 1.5) { times.push(cuts[g + 1]); continue; }
    const seg = [];
    for (let i = 0; i < per; i++) seg.push(i === per - 1 ? cuts[g + 1] : a + t0 * Math.pow(len / t0, i / (per - 1)));
    if (!k) { times.push(...seg); continue; } // exactly the 1.4.x grid
    const nEven = per * k;
    for (let i = 1; i < nEven; i++) seg.push(a + (len * i) / nEven);
    seg.sort((x, y) => x - y);
    for (const t of seg) if (t - times[times.length - 1] > t0 / 2) times.push(t);
    if (times[times.length - 1] !== cuts[g + 1]) times[times.length - 1] = cuts[g + 1];
  }
  return times;
}

import { sizeChange, fluxChange } from "./core/change.js";
// Derived lookups over a loaded model plus per-frame flux analyses used by the views.

export function carbonCount(formula) {
  const m = /C(?![a-z])(\d*)/.exec(formula || "");
  return m ? parseInt(m[1] || "1", 10) : 0;
}

export class ModelIndex {
  constructor(model, layout) {
    this.model = model;
    const { mets, rxns, bases, subsystems } = model;
    this.currency = new Uint8Array(bases.length);
    for (const b of layout.currency) this.currency[b] = 1;
    this.baseCarbons = Int16Array.from(bases, (b) => carbonCount(b.f));
    this.metsOfBase = bases.map(() => []);
    mets.forEach((m, i) => this.metsOfBase[m.b].push(i));
    // reactions per metabolite (CSR)
    const count = new Int32Array(mets.length + 1);
    for (const r of rxns) for (const m of r.m) count[m + 1]++;
    for (let i = 0; i < mets.length; i++) count[i + 1] += count[i];
    this.rxnStart = count;
    this.rxnList = new Int32Array(count[mets.length]);
    this.rxnCoef = new Float32Array(count[mets.length]);
    const fill = count.slice(0, mets.length);
    rxns.forEach((r, j) => r.m.forEach((m, q) => { const p = fill[m]++; this.rxnList[p] = j; this.rxnCoef[p] = r.c[q]; }));
    this.rxnsOfSub = subsystems.map(() => []);
    rxns.forEach((r, j) => { if (!r.removed) this.rxnsOfSub[r.ss].push(j); }); // removed by a model edit: kept in place, left out
    const low = subsystems.map((s) => s.toLowerCase());
    this.isTransportSub = Uint8Array.from(low, (s) => (s.includes("transport") ? 1 : 0));
    this.isExchangeSub = Uint8Array.from(low, (s) => (s.includes("exchange") ? 1 : 0));
    this.biomassRxn = rxns.findIndex((r) => r.obj);
    if (this.biomassRxn < 0) this.biomassRxn = rxns.findIndex((r) => /biomass/i.test(r.n));
    // Mouse-GEM and Rat-GEM: their own objective (MAR00021) is not a growth rate; growth is the generic cell biomass
    // reaction they inherit from Human-GEM (closed in the published model, opened while it is the objective)
    const generic = rxns.findIndex((r) => r.id === "MAR13082" && !r.removed);
    if (generic >= 0) this.biomassRxn = generic;
    this.rxnIndex = new Map(rxns.map((r, j) => [r.id, j]));
    // compartment roles, recognised by name so that other GEMs work too
    this.compRole = {}; this.roleComp = {};
    // a compartment named "<organelle> membrane" (yeast-GEM: ER, Golgi, mitochondrial and vacuolar membranes) is
    // drawn on the membrane of that organelle (membraneOf)
    this.membraneOf = {};
    const membranes = [];
    for (const [c, name] of Object.entries(model.compartments)) {
      if (/membrane/i.test(name) && !/outer|inner|plasma/i.test(name)) { membranes.push([c, name]); continue; }
      const hit = ROLE_RX.find(([, rx]) => rx.test(name));
      if (hit && !this.roleComp[hit[0]]) { this.compRole[c] = hit[0]; this.roleComp[hit[0]] = c; }
    }
    for (const [c, name] of membranes) {
      const hit = ROLE_RX.find(([, rx]) => rx.test(name.replace(/membrane/i, "")));
      if (hit && this.roleComp[hit[0]]) this.membraneOf[c] = this.roleComp[hit[0]];
    }
    this.pathwayGroups = { key: "pathway", n: subsystems.length, groupOf: Int32Array.from(rxns, (r) => (r.removed ? -1 : r.ss)), skip: this.isTransportSub, perMet: false };
  }

  /** Reactions carrying label: active, with a labelled non-currency metabolite. */
  labelMask(v, metE, thr = 0.005) {
    const { mets, rxns } = this.model;
    const met = new Uint8Array(mets.length), rxn = new Uint8Array(rxns.length);
    for (let m = 0; m < mets.length; m++) if (metE[m] > thr) met[m] = 1;
    rxns.forEach((r, j) => {
      if (!v[j]) return;
      for (const m of r.m) if (met[m] && !this.currency[mets[m].b]) { rxn[j] = 1; break; }
    });
    return { rxn, met };
  }

  /** Reactions whose flux differs from the reference (core/change.js: more than 2 %, a flux below 0.001 counts as zero), and the metabolites they touch. */
  deltaMask(v, v0) {
    const { mets, rxns } = this.model;
    const met = new Uint8Array(mets.length), rxn = new Uint8Array(rxns.length);
    rxns.forEach((r, j) => {
      const k = fluxChange(v0[j], v[j]).kind;
      if (k === "same" || k === "zero") return;
      rxn[j] = 1;
      for (const m of r.m) met[m] = 1;
    });
    return { rxn, met };
  }

  metName(i, withComp = true) {
    const m = this.model.mets[i];
    return this.model.bases[m.b].n + (withComp ? ` [${m.c}]` : "");
  }

  compName(c) { return this.model.compartments[c] || c; }

  equation(j, v = 1) {
    const r = this.model.rxns[j];
    const side = (sign) => r.m.map((m, q) => (r.c[q] * sign > 0 ? `${fmtCoef(r.c[q])}${this.metName(m)}` : null)).filter(Boolean).join(" + ");
    const arrow = r.lb < 0 && r.ub > 0 ? "⇌" : "→";
    return v < 0 ? `${side(1)} ${arrow} ${side(-1)}` : `${side(-1)} ${arrow} ${side(1)}`;
  }

  /** Total turnover of every metabolite: sum of producing fluxes. */
  turnover(v) {
    const { mets } = this.model, out = new Float32Array(mets.length);
    for (let m = 0; m < mets.length; m++) {
      let s = 0;
      for (let p = this.rxnStart[m]; p < this.rxnStart[m + 1]; p++) { const f = v[this.rxnList[p]] * this.rxnCoef[p]; if (f > 0) s += f; }
      out[m] = s;
    }
    return out;
  }

  /**
   * Highways between reaction groups: what group A produces and group B consumes, weighted by what each
   * molecule carries (carbon atoms by default).
   * G = { n, groupOf, skip, perMet }: with perMet each compartment's pool is separate (cell view);
   * otherwise compartments are merged per metabolite and groups flagged in `skip` (transport) are ignored.
   * vRef (optional) gives the reference fluxes for the per-group change gD in [-1, 1] (core/change.js sizeChange).
   * Q (optional) = { w: weight per metabolite, skipBase: bases left out, lineLabel: colour lines by metE }.
   */
  groupFlows(v, metE, G, vRef, Q) {
    const { model } = this;
    const nG = G.n, groupOf = G.groupOf, skip = G.skip;
    const gFlux = new Float32Array(nG), gLab = new Float32Array(nG), gE = new Float32Array(nG), gRef = new Float32Array(nG), gD = new Float32Array(nG);
    model.rxns.forEach((r, j) => {
      const g = groupOf[j];
      if (g < 0) return;
      if (vRef) gRef[g] += Math.abs(vRef[j]);
      const f = Math.abs(v[j]);
      if (!f) return;
      gFlux[g] += f;
      if (metE) {
        let s = 0, n = 0;
        for (const m of r.m) if (!this.currency[model.mets[m].b]) { s += metE[m]; n++; }
        if (n) gLab[g] += (f * s) / n;
      }
    });
    for (let g = 0; g < nG; g++) {
      gE[g] = gFlux[g] ? gLab[g] / gFlux[g] : 0;
      gD[g] = vRef ? sizeChange(gRef[g], gFlux[g]) : 0; // same asinh scale as the reactions in the A → B view
    }
    const W = Q?.w || (this._wC || (this._wC = Float32Array.from(model.mets, (m) => this.baseCarbons[m.b])));
    const skipBase = Q?.skipBase || this.currency;
    const lineE = Q ? (Q.lineLabel ? metE : null) : metE;
    const flows = new Map();
    const P = new Map(), C = new Map();
    const pool = (b, mets) => {
      P.clear(); C.clear();
      let tp = 0, tc = 0, lab = 0, tot = 0;
      for (const m of mets) {
        const wm = W[m];
        if (!wm) continue;
        for (let p = this.rxnStart[m]; p < this.rxnStart[m + 1]; p++) {
          const j = this.rxnList[p], f = v[j] * this.rxnCoef[p] * wm;
          if (!f) continue;
          const g = groupOf[j];
          if (g < 0 || (skip && skip[g])) continue;
          if (f > 0) { P.set(g, (P.get(g) || 0) + f); tp += f; if (lineE) { lab += f * lineE[m]; tot += f; } }
          else { C.set(g, (C.get(g) || 0) - f); tc -= f; }
        }
      }
      if (!tp || !tc) return;
      const norm = Math.max(tp, tc), e = tot ? lab / tot : 0;
      for (const [a, pa] of P) for (const [c, cb] of C) {
        if (a === c) continue;
        const key = a * nG + c, flow = (pa * cb) / norm;
        let o = flows.get(key);
        if (!o) flows.set(key, (o = { a, b: c, flow: 0, lab: 0, top: null, topFlow: 0 }));
        o.flow += flow; o.lab += flow * e;
        if (flow > o.topFlow) { o.topFlow = flow; o.top = b; }
      }
    };
    const one = [0];
    for (let b = 0; b < model.bases.length; b++) {
      if (skipBase[b]) continue;
      if (G.perMet) for (const m of this.metsOfBase[b]) { one[0] = m; pool(b, one); }
      else pool(b, this.metsOfBase[b]);
    }
    const list = [...flows.values()].sort((x, y) => y.flow - x.flow).slice(0, G.perMet ? 320 : 220);
    for (const o of list) o.e = o.flow ? o.lab / o.flow : 0;
    return { gFlux, gE, gD, flows: list };
  }

  /**
   * Direct flow exchange between `targets` (one group index or a Set/array of group indices treated as one
   * combined scope) and every other group in `G`, using the exact same proportional pool balance and weights
   * as `groupFlows` — without the global top-N truncation, so small pathways also see all their neighbours.
   */
  groupNeighbors(v, G, targets, Q) {
    const { model } = this;
    const groupOf = G.groupOf, skip = G.skip;
    const tSet = targets instanceof Set ? targets : Array.isArray(targets) ? new Set(targets) : new Set([targets]);
    const W = Q?.w || (this._wC || (this._wC = Float32Array.from(model.mets, (m) => this.baseCarbons[m.b])));
    const skipBase = Q?.skipBase || this.currency;
    // Only inspect metabolite pools actually touched by active reactions in `tSet`
    const touched = new Set();
    model.rxns.forEach((r, j) => {
      if (r.removed || !v[j] || !tSet.has(groupOf[j])) return;
      for (const m of r.m) {
        const b = model.mets[m].b;
        if (skipBase[b]) continue;
        touched.add(G.perMet ? m : b);
      }
    });
    const acc = new Map();
    const bump = (other, dir, fl, b) => {
      let o = acc.get(other);
      if (!o) acc.set(other, (o = { g: other, out: 0, in: 0, total: 0, top: b, topFlow: 0 }));
      if (dir > 0) o.out += fl; else o.in += fl;
      o.total += fl;
      if (fl > o.topFlow) { o.topFlow = fl; o.top = b; }
    };
    const P = new Map(), C = new Map(), one = [0];
    const pool = (b, mets) => {
      P.clear(); C.clear();
      let tp = 0, tc = 0, tProd = 0, tCons = 0;
      for (const m of mets) {
        const wm = W[m];
        if (!wm) continue;
        for (let p = this.rxnStart[m]; p < this.rxnStart[m + 1]; p++) {
          const j = this.rxnList[p], f = v[j] * this.rxnCoef[p] * wm;
          if (!f) continue;
          const g = groupOf[j];
          if (g < 0) continue;
          const isT = tSet.has(g);
          if (!isT && skip && skip[g]) continue;
          if (f > 0) {
            tp += f;
            if (isT) tProd += f; else P.set(g, (P.get(g) || 0) + f);
          } else {
            const af = -f;
            tc += af;
            if (isT) tCons += af; else C.set(g, (C.get(g) || 0) + af);
          }
        }
      }
      if (!tp || !tc) return;
      const norm = Math.max(tp, tc);
      if (tProd > 0) for (const [other, cb] of C) bump(other, 1, (tProd * cb) / norm, b);
      if (tCons > 0) for (const [other, pa] of P) bump(other, -1, (pa * tCons) / norm, b);
    };
    for (const id of touched) {
      if (G.perMet) { one[0] = id; pool(model.mets[id].b, one); }
      else pool(id, this.metsOfBase[id]);
    }
    return [...acc.values()].filter((o) => o.total > 1e-9).sort((a, b) => b.total - a.total);
  }
}

const ROLE_RX = [["ext", /extracell/i], ["inner", /inner mito|intermembrane/i], ["mito", /mitochondri/i], ["cyt", /cytosol|cytoplasm/i],
  ["nuc", /nucle/i], ["er", /reticul/i], ["golgi", /golgi/i], ["lyso", /lysos/i], ["perox", /peroxi/i],
  ["peri", /periplasm|cell envelope|cell wall/i], ["vac", /vacuol/i], ["lipid", /lipid particle|lipid droplet/i]];

export function fmtCoef(c) {
  const a = Math.abs(c);
  if (Math.abs(a - 1) < 1e-9) return "";
  return (a >= 100 ? a.toFixed(0) : +a.toPrecision(3)) + " ";
}

export function fmtFlux(x) {
  const a = Math.abs(x);
  if (a === 0) return "0";
  if (a >= 100) return x.toFixed(0);
  if (a >= 1) return x.toFixed(2);
  if (a >= 0.001) return x.toPrecision(3);
  return x.toExponential(1);
}

export function fmtTime(h) {
  if (h < 1 / 60) return `${Math.round(h * 3600)} s`;
  if (h < 1) return `${(h * 60).toFixed(h * 60 < 10 ? 1 : 0)} min`;
  return `${h.toFixed(h < 10 ? 1 : 0)} h`;
}

export const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

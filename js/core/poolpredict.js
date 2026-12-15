// Intracellular metabolite accumulation / depletion predictors on top of HiGHS (WebAssembly).
// Works inside the solver Web Worker and directly in Node.js (validation & unit tests).
//
// Two complementary, parameter-free linear programming formulations:
//   1. MOMA-slack (S·v = δ): models transient enzyme-inertia accumulation (δ > 0) and depletion (δ < 0)
//      immediately after a knockout, enzyme inhibition, or medium change relative to reference flux vRef.
//   2. Two-pass Thermodynamic MDF (Noor et al. 2014) + L1-centered log-concentrations: uses eQuilibrator
//      dG'm to identify metabolites thermodynamically forced high or low in a single state (and their
//      differential shift Δlog2 c between A and B when comparing two conditions).
//   3. Combined (MOMA-slack + MDF): reports both signals side by side and highlights consensus hits.

const INF = 1e30;
const R_KJ = 8.314462618e-3; // kJ/(mol·K)
const DEFAULT_T = 310.15;    // fallback when thermo.cond.T is not supplied
const FIXED_AQUEOUS = /^(h2o|water|h\+|proton|oh-)$/i;
const GAS_INORGANIC = /^(h2o|water|h\+|proton|oh-|o2|co2|hco3-|pi|ppi|nh4\+|nh3|h2o2|so4|cl-|na\+|k\+|ca2\+|mg2\+|fe2\+|fe3\+)$/i;
const PSEUDO_OR_MACRO = /(?:biomass|_pool|\bpool\b|^\[protein|protein|tRNA|mRNA|^RNA$|^DNA$|glycogen|ubiquino|menaquino|cytochrome|ferredoxin|thioredoxin|glutaredoxin|flavodoxin|scaffold|ACP\b|lipoyl|porphyrin|heme\b|hemes\b|temp00)/i;

// Physiological cofactor concentration windows in mM (Bennett et al. 2009; Park et al. 2016; Noor et al. 2014).
const COFACTOR_BOUNDS_MM = [
  [/^ATP$/i, [1.0, 10.0]],
  [/^ADP$/i, [0.1, 2.0]],
  [/^AMP$/i, [0.02, 0.5]],
  [/^GTP$/i, [0.2, 2.0]],
  [/^GDP$/i, [0.05, 0.5]],
  [/^NAD\+$/i, [0.3, 3.0]],
  [/^NADH$/i, [0.005, 0.2]],
  [/^NADP\+$/i, [0.002, 0.1]],
  [/^NADPH$/i, [0.05, 0.5]],
  [/^FAD$/i, [0.01, 0.2]],
  [/^FADH2$/i, [0.005, 0.2]],
  [/^CoA$/i, [0.05, 1.0]],
  [/^Pi$|orthophosphate/i, [1.0, 10.0]],
  [/^PPi$|diphosphate/i, [0.01, 0.5]],
  [/^CO2$/i, [0.01, 2.0]],
  [/^HCO3-$/i, [1.0, 25.0]],
  [/^O2$/i, [0.01, 0.3]],
  [/^NH4\+$|^NH3$/i, [0.1, 5.0]],
];

/** Pack lightweight serialisable metadata needed by the worker for pool predictions. */
export function packPoolMeta(model, currency) {
  return {
    metBase: Int32Array.from(model.mets, (m) => m.b),
    metComp: model.mets.map((m) => m.c || ""),
    metRemoved: Uint8Array.from(model.mets, (m) => (m.removed ? 1 : 0)),
    baseNames: model.bases.map((b) => b.n || ""),
    baseFormulas: model.bases.map((b) => b.f || ""),
    currency: Uint8Array.from(currency || []),
    rxnIds: model.rxns.map((r) => r.id || ""),
    rxnSs: model.rxns.map((r) => model.subsystems?.[r.ss] || ""),
    rxnRemoved: Uint8Array.from(model.rxns, (r) => (r.removed ? 1 : 0)),
  };
}

/**
 * Solve L1 MOMA with intracellular accumulation/depletion slacks δ_i = (S·v)_i:
 *   min  Σ_j w_j |v_j - vRef_j| + λ Σ_i (δ_i^+ + δ_i^-)
 *   s.t. S·(v - vRef) - δ^+ + δ^- = 0,   lbB <= v <= ubB
 *
 * Positive δ_i predicts transient accumulation (↑); negative δ_i predicts depletion (↓).
 */
export function solveMomaSlack(highs, net, meta, vRef, lbB, ubB, opts = {}) {
  const t0 = performance.now();
  const { lambda = 2.0, idleWeight = 4.0, limit = 30 } = opts;
  const { nMets, nRxns, rxnMets, rxnCoefs } = net;
  if (!vRef || !lbB || !ubB) return { ok: false, reason: "no_ref", ms: 0, rows: [] };

  // Measure how strongly the perturbed bounds actually collide with the reference flux
  let maxShock = 0;
  for (let j = 0; j < nRxns; j++) {
    const v0 = vRef[j] || 0;
    if (v0 > ubB[j]) maxShock = Math.max(maxShock, v0 - ubB[j]);
    else if (v0 < lbB[j]) maxShock = Math.max(maxShock, lbB[j] - v0);
  }
  if (maxShock < 1e-8) {
    return { ok: true, ms: performance.now() - t0, maxShock: 0, noActiveShock: true, rows: [] };
  }

  const slackMets = [];
  for (let i = 0; i < nMets; i++) {
    if (meta.metRemoved[i] || meta.metComp[i] === "e") continue;
    const b = meta.metBase[i];
    const bn = meta.baseNames[b] || "", bf = meta.baseFormulas[b] || "";
    if (!bn || meta.currency[b] || GAS_INORGANIC.test(bn) || GAS_INORGANIC.test(bf) || PSEUDO_OR_MACRO.test(bn)) continue;
    slackMets.push(i);
  }
  const nSl = slackMets.length;
  const numCols = 2 * nRxns + 2 * nSl;
  const numRows = nMets;

  let nnz = 2 * nSl;
  for (let j = 0; j < nRxns; j++) nnz += 2 * rxnMets[j].length;
  const starts = new Int32Array(numCols + 1);
  const indices = new Int32Array(nnz);
  const values = new Float64Array(nnz);
  const colCost = new Float64Array(numCols);
  const colLower = new Float64Array(numCols);
  const colUpper = new Float64Array(numCols);

  let k = 0;
  for (let half = 0; half < 2; half++) {
    const sign = half === 0 ? 1 : -1;
    for (let j = 0; j < nRxns; j++) {
      const col = half * nRxns + j;
      starts[col] = k;
      const ms = rxnMets[j], cs = rxnCoefs[j];
      for (let q = 0; q < ms.length; q++) { indices[k] = ms[q]; values[k] = sign * cs[q]; k++; }
      const v0 = vRef[j] || 0, lb = lbB[j], ub = ubB[j];
      colCost[col] = Math.abs(v0) > 1e-7 ? 1.0 : idleWeight;
      if (half === 0) {
        if (v0 < lb) { colLower[col] = lb - v0; colUpper[col] = Math.max(lb - v0, ub - v0); }
        else if (v0 > ub) { colLower[col] = 0; colUpper[col] = 0; }
        else { colLower[col] = 0; colUpper[col] = Math.max(0, ub - v0); }
      } else {
        if (v0 > ub) { colLower[col] = v0 - ub; colUpper[col] = Math.max(v0 - ub, v0 - lb); }
        else if (v0 < lb) { colLower[col] = 0; colUpper[col] = 0; }
        else { colLower[col] = 0; colUpper[col] = Math.max(0, v0 - lb); }
      }
    }
  }
  for (let s = 0; s < nSl; s++) {
    const col = 2 * nRxns + s;
    starts[col] = k; indices[k] = slackMets[s]; values[k] = -1; k++;
    colCost[col] = lambda; colLower[col] = 0; colUpper[col] = 1000;
  }
  for (let s = 0; s < nSl; s++) {
    const col = 2 * nRxns + nSl + s;
    starts[col] = k; indices[k] = slackMets[s]; values[k] = 1; k++;
    colCost[col] = lambda; colLower[col] = 0; colUpper[col] = 1000;
  }
  starts[numCols] = k;

  const M = highs.createModel({
    numCols, numRows, sense: highs.constants.objectiveSense.minimize,
    colCost, colLower, colUpper,
    rowLower: new Float64Array(numRows), rowUpper: new Float64Array(numRows),
    matrix: { format: "csc", numRows, numCols, starts, indices: indices.subarray(0, k), values: values.subarray(0, k) },
  });
  M.options.set({ output_flag: false, presolve: "on" });
  M.run();
  const st = M.getModelStatus();
  const sol = M.getSolution();
  const ms = performance.now() - t0;
  M.dispose();

  if (st !== highs.constants.modelStatus.optimal || !sol?.colValue) {
    return { ok: false, reason: "infeasible", ms, maxShock, rows: [] };
  }
  const x = sol.colValue;
  const byBase = new Map();
  const byMet = [];
  const bestMet = new Map();
  for (let s = 0; s < nSl; s++) {
    const d = x[2 * nRxns + s] - x[2 * nRxns + nSl + s];
    if (Math.abs(d) < 1e-6) continue;
    const mi = slackMets[s], b = meta.metBase[mi];
    byMet.push([mi, d]);
    byBase.set(b, (byBase.get(b) || 0) + d);
    const prev = bestMet.get(b);
    if (!prev || Math.abs(d) > prev.abs) bestMet.set(b, { met: mi, comp: meta.metComp[mi], abs: Math.abs(d) });
  }
  const rows = [...byBase.entries()]
    .map(([b, delta]) => {
      const bm = bestMet.get(b);
      return { base: b, met: bm.met, comp: bm.comp, name: meta.baseNames[b], delta };
    })
    .filter((r) => Math.abs(r.delta) >= Math.max(1e-5, maxShock * 1e-4))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, limit);

  return { ok: true, ms, maxShock, noActiveShock: false, rows, byMet, byBase: [...byBase.entries()] };
}

/**
 * Two-pass clean Thermodynamic MDF (Noor et al. 2014) + L1-centered log-concentrations.
 * Stage 0 drops the minimal conflicting thermodynamic outlier set; Stage 1 maximises the minimum
 * driving force B* over the feasible active core; Stage 2 finds the minimum-L1-deviation concentration
 * vector from 0.1 mM neutral baseline preserving B >= max(0.1, B* - relaxTol).
 */
export function solveMdf(highs, net, meta, v, thermo, opts = {}) {
  const t0 = performance.now();
  const { minFlux = 1e-6, cMin = 1e-3, cMax = 10.0, cBase = 0.1, relaxTol = 0.5, useSd = true, limit = 30, pinnedMm = null } = opts;
  const rxnMap = thermo?.rxns || thermo;
  if (!rxnMap || !v) return { ok: false, reason: "no_thermo", ms: 0, rows: [], allByBase: [] };
  const T = Number.isFinite(opts.T) ? opts.T : (Number.isFinite(thermo?.cond?.T) ? thermo.cond.T : DEFAULT_T);
  const RT = R_KJ * T;

  const pinMap = pinnedMm?.length ? new Map(pinnedMm) : null;
  const xMinDef = Math.log(cMin), xMaxDef = Math.log(cMax), xBaseDef = Math.log(cBase);
  const boundsFor = (b) => {
    const pin = pinMap?.get(b);
    if (pin > 0) {
      // Measured absolute molar concentration: tighten to [0.5x, 2x] around measurement (prevents noise infeasibility)
      const lo = Math.log(Math.max(1e-5, pin * 0.5));
      const hi = Math.log(Math.min(200, pin * 2.0));
      return { lo, hi, ref: Math.log(pin), cof: false, pinned: true };
    }
    const nm = (meta.baseNames[b] || "").trim();
    const hit = COFACTOR_BOUNDS_MM.find(([rx]) => rx.test(nm));
    if (hit) {
      const lo = Math.log(hit[1][0]), hi = Math.log(hit[1][1]);
      return { lo, hi, ref: 0.5 * (lo + hi), cof: true };
    }
    return { lo: xMinDef, hi: xMaxDef, ref: xBaseDef, cof: false };
  };

  const actRxns = [];
  const metSet = new Set();
  const firstMetOfBase = new Map();
  let nSkippedSingle = 0;
  const skippedRxns = []; // infeasible on their own within the bounds, whatever the other concentrations

  for (let j = 0; j < net.nRxns; j++) {
    const vj = v[j];
    if (!Number.isFinite(vj) || Math.abs(vj) <= minFlux || meta.rxnRemoved[j]) continue;
    const dg = rxnMap[meta.rxnIds[j]];
    if (!Array.isArray(dg) || !Number.isFinite(dg[0])) continue;
    if (/transport|exchange|biomass|artificial/i.test(meta.rxnSs[j] || "")) continue;
    const ms = net.rxnMets[j], cs = net.rxnCoefs[j];
    if (ms.length < 2) continue;
    const netStoich = new Map();
    for (let q = 0; q < ms.length; q++) {
      const mi = ms[q], b = meta.metBase[mi];
      const bn = (meta.baseNames[b] || "").trim(), bf = (meta.baseFormulas[b] || "").trim();
      if (FIXED_AQUEOUS.test(bn) || FIXED_AQUEOUS.test(bf)) continue;
      netStoich.set(b, (netStoich.get(b) || 0) + cs[q]);
      if (!firstMetOfBase.has(b) || meta.metComp[mi] === "c") firstMetOfBase.set(b, mi);
    }
    const entries = [...netStoich.entries()].filter(([, c]) => Math.abs(c) > 1e-12);
    if (entries.length < 2) continue;
    const dir = vj > 0 ? 1 : -1;
    const sd = useSd && Number.isFinite(dg[1]) ? Math.min(10, Math.abs(dg[1])) : 0;
    const dgEff = dir * dg[0] - sd;
    let minPossible = dgEff;
    for (const [b, c] of entries) {
      const bnd = boundsFor(b);
      minPossible += RT * (dir * c > 0 ? dir * c * bnd.lo : dir * c * bnd.hi);
    }
    if (minPossible > 0.5) { nSkippedSingle++; skippedRxns.push(j); continue; }
    actRxns.push({ j, dir, dgEff, entries });
    for (const [b] of entries) metSet.add(b);
  }
  if (!actRxns.length) return { ok: false, reason: "no_active_thermo", ms: performance.now() - t0, rows: [], allByBase: [] };

  const bases = [...metSet];
  const baseToIdx = new Map(bases.map((b, i) => [b, i]));
  const nB = bases.length, nR = actRxns.length;
  const xLo = new Float64Array(nB), xHi = new Float64Array(nB), xRef = new Float64Array(nB), isCofactor = new Uint8Array(nB);
  for (let i = 0; i < nB; i++) {
    const bnd = boundsFor(bases[i]);
    xLo[i] = bnd.lo; xHi[i] = bnd.hi; xRef[i] = bnd.ref; isCofactor[i] = bnd.cof ? 1 : 0;
  }

  const solveStage = (stage, bTarget, dropRxns = new Set()) => {
    const kept = actRxns.filter((_, r) => !dropRxns.has(r));
    const nK = kept.length;
    const numCols = stage === 0 ? (nB + nK) : stage === 1 ? (nB + 1) : (3 * nB + nK);
    const numRows = stage === 2 ? (nK + nB) : nK;
    const colTrips = Array.from({ length: numCols }, () => []);
    const colCost = new Float64Array(numCols);
    const colLower = new Float64Array(numCols);
    const colUpper = new Float64Array(numCols);
    const rowLower = new Float64Array(numRows).fill(-INF);
    const rowUpper = new Float64Array(numRows);

    for (let i = 0; i < nB; i++) { colLower[i] = xLo[i]; colUpper[i] = xHi[i]; }
    for (let r = 0; r < nK; r++) {
      const ar = kept[r];
      rowUpper[r] = stage === 2 ? (-ar.dgEff - bTarget) : -ar.dgEff;
      for (const [b, c] of ar.entries) colTrips[baseToIdx.get(b)].push([r, ar.dir * RT * c]);
      if (stage === 0) {
        colTrips[nB + r].push([r, -1]);
        colCost[nB + r] = 1; colLower[nB + r] = 0; colUpper[nB + r] = 200;
      } else if (stage === 1) {
        colTrips[nB].push([r, 1]);
      } else {
        colTrips[3 * nB + r].push([r, -1]);
        colCost[3 * nB + r] = 500; colLower[3 * nB + r] = 0; colUpper[3 * nB + r] = 200;
      }
    }
    if (stage === 1) { colCost[nB] = -1; colLower[nB] = -10; colUpper[nB] = 40; }
    if (stage === 2) {
      for (let i = 0; i < nB; i++) {
        const row = nK + i;
        rowLower[row] = xRef[i]; rowUpper[row] = xRef[i];
        colTrips[i].push([row, 1]);
        colTrips[nB + i].push([row, -1]);
        colTrips[2 * nB + i].push([row, 1]);
        colCost[nB + i] = 1; colLower[nB + i] = 0; colUpper[nB + i] = 20;
        colCost[2 * nB + i] = 1; colLower[2 * nB + i] = 0; colUpper[2 * nB + i] = 20;
      }
    }
    let nnz = 0;
    for (const t of colTrips) nnz += t.length;
    const starts = new Int32Array(numCols + 1), indices = new Int32Array(nnz), values = new Float64Array(nnz);
    let k = 0;
    for (let c = 0; c < numCols; c++) {
      starts[c] = k;
      for (const [row, val] of colTrips[c]) { indices[k] = row; values[k] = val; k++; }
    }
    starts[numCols] = k;
    const M = highs.createModel({
      numCols, numRows, sense: highs.constants.objectiveSense.minimize,
      colCost, colLower, colUpper, rowLower, rowUpper,
      matrix: { format: "csc", numRows, numCols, starts, indices, values },
    });
    M.options.set({ output_flag: false, presolve: "on" });
    M.run();
    const st = M.getModelStatus();
    const sol = M.getSolution();
    M.dispose();
    return { ok: st === highs.constants.modelStatus.optimal && !!sol?.colValue, x: sol?.colValue || null, rowDual: sol?.rowDual || null, colDual: sol?.colDual || null };
  };

  const s0 = solveStage(0, 0);
  if (!s0.ok) return { ok: false, reason: "s0_fail", ms: performance.now() - t0, rows: [], allByBase: [] };
  const drop = new Set();
  for (let r = 0; r < nR; r++) if (s0.x[nB + r] > 0.1) drop.add(r);
  // every reaction needed slack: stage 1 would have no row and return the column bound (40) as B*, a value with no meaning
  if (drop.size >= nR) return { ok: false, reason: "all_outliers", ms: performance.now() - t0, rows: [], allByBase: [] };

  const s1 = solveStage(1, 0, drop);
  if (!s1.ok) return { ok: false, reason: "s1_fail", ms: performance.now() - t0, rows: [], allByBase: [] };
  const Bstar = s1.x[nB];
  const bTarget = Math.max(0.1, Bstar - relaxTol);

  const s2 = solveStage(2, bTarget, drop);
  const ms = performance.now() - t0;
  if (!s2.ok) return { ok: false, reason: "s2_fail", ms, rows: [], allByBase: [] };

  const allByBase = [];
  for (let i = 0; i < nB; i++) {
    if (isCofactor[i]) continue;
    const b = bases[i], bn = meta.baseNames[b] || "";
    if (PSEUDO_OR_MACRO.test(bn)) continue;
    const log2Dev = (s2.x[i] - xRef[i]) / Math.LN2;
    allByBase.push({ base: b, met: firstMetOfBase.get(b) ?? -1, name: bn, cMm: Math.exp(s2.x[i]), log2Dev });
  }
  const rows = allByBase
    .filter((o) => Math.abs(o.log2Dev) >= 0.25)
    .sort((a, b) => Math.abs(b.log2Dev) - Math.abs(a.log2Dev))
    .slice(0, limit);

  const out = { ok: true, ms, Bstar, bTarget, nRxns: nR - drop.size, nOutliers: nSkippedSingle + drop.size, rows, allByBase };
  if (opts.detail) {
    // Shadow prices of the MDF problem (Noor et al. 2014): a reaction's price is how much B* moves per kJ/mol of its
    // ΔG′°, nonzero only for the reactions that actually limit B* (the prices sum to 1); a metabolite's price is
    // how much B* moves per unit of ln(concentration) at its bound, nonzero only where a bound limits B*.
    // Stage 1 minimises -B, so its column duals are d(-B*)/dx: the metabolite price is their negative.
    // Many reactions can sit at B* in one optimal solution without limiting it: the prices tell which do.
    const kept = actRxns.map((_, r) => r).filter((r) => !drop.has(r));
    const forceAt = (x, ar) => { let g = ar.dgEff; for (const [b, c] of ar.entries) g += ar.dir * RT * c * x[baseToIdx.get(b)]; return -g; };
    out.limiting = s1.rowDual ? kept.map((r, k) => ({ rxn: actRxns[r].j, dir: actRxns[r].dir, price: Math.abs(s1.rowDual[k]) })).filter((o) => o.price > 1e-6).sort((a, b) => b.price - a.price) : [];
    out.boundMets = s1.colDual ? bases.map((b, i) => ({ base: b, name: meta.baseNames[b] || "", price: -s1.colDual[i], cMm: Math.exp(s1.x[i]), atLow: s1.x[i] <= xLo[i] + 1e-6, cofactor: !!isCofactor[i] })).filter((o) => Math.abs(o.price) > 1e-6) : [];
    out.forces = kept.map((r) => ({ rxn: actRxns[r].j, dir: actRxns[r].dir, dgEff: actRxns[r].dgEff, force: forceAt(s1.x, actRxns[r]), forceCentred: forceAt(s2.x, actRxns[r]) }));
    out.concMdf = bases.map((b, i) => ({ base: b, name: meta.baseNames[b] || "", cMm: Math.exp(s1.x[i]), cMmCentred: Math.exp(s2.x[i]), lo: Math.exp(xLo[i]), hi: Math.exp(xHi[i]), cofactor: !!isCofactor[i] }));
    out.dropped = [...drop].map((r) => actRxns[r].j);
    out.skipped = skippedRxns;
  }
  return out;
}

/** Differential thermodynamic concentration pressure between two states A (ref) and B (current). */
export function diffMdf(mdfA, mdfB, limit = 30) {
  if (!mdfA?.ok || !mdfB?.ok) return [];
  const mapA = new Map((mdfA.allByBase || []).map((x) => [x.base, x]));
  const mapB = new Map((mdfB.allByBase || []).map((x) => [x.base, x]));
  const all = new Set([...mapA.keys(), ...mapB.keys()]);
  const out = [];
  for (const b of all) {
    const a = mapA.get(b), bb = mapB.get(b);
    const devA = a ? a.log2Dev : 0, devB = bb ? bb.log2Dev : 0;
    const dLog2 = devB - devA;
    if (Math.abs(dLog2) < 0.35) continue;
    out.push({
      base: b,
      met: (bb || a).met,
      name: (bb || a).name,
      cMmA: a ? a.cMm : 0.1,
      cMmB: bb ? bb.cMm : 0.1,
      dLog2,
      inBoth: !!(a && bb),
    });
  }
  out.sort((a, b) => Math.abs(b.dLog2) - Math.abs(a.dLog2));
  return out.slice(0, limit);
}

/** Combine MOMA-slack (A->B) and differential MDF (A->B) into one side-by-side table. */
export function combinePoolPredictions(moma, mdfDiff, limit = 30) {
  const mMap = new Map((moma?.rows || []).map((x) => [x.base, x]));
  const tMap = new Map((mdfDiff || []).map((x) => [x.base, x]));
  const all = new Set([...mMap.keys(), ...tMap.keys()]);
  const rows = [];
  for (const b of all) {
    const m = mMap.get(b), th = tMap.get(b);
    const delta = m ? m.delta : 0;
    const dMdf = th ? th.dLog2 : 0;
    const sM = Math.abs(delta) >= 1e-5 ? Math.sign(delta) : 0;
    const sT = Math.abs(dMdf) >= 0.35 ? Math.sign(dMdf) : 0;
    const source = sM && sT ? (sM === sT ? "consensus" : "mixed") : sM ? "moma" : "mdf";
    rows.push({
      base: b,
      met: (m || th).met,
      name: (m || th).name,
      delta,
      dMdf,
      direction: sM || sT,
      source,
    });
  }
  rows.sort((a, b) =>
    (Number(b.source === "consensus") - Number(a.source === "consensus"))
    || (Number(Math.abs(b.delta) > 0) - Number(Math.abs(a.delta) > 0))
    || (Math.abs(b.delta) - Math.abs(a.delta))
    || (Math.abs(b.dMdf) - Math.abs(a.dMdf)));
  return rows.slice(0, limit);
}

/** Worker entry point: runs requested mode ("moma" | "mdf" | "both") for single-state & A->B differential. */
export function runPoolPrediction(highs, net, params) {
  const { mode = "none", meta, v, vRef = null, lbB = null, ubB = null, thermo = null, opts = {} } = params;
  const t0 = performance.now();
  const wantMoma = mode === "moma" || mode === "both";
  const wantMdf = mode === "mdf" || mode === "both";
  const hasRef = !!vRef;

  const moma = wantMoma && hasRef && lbB && ubB ? solveMomaSlack(highs, net, meta, vRef, lbB, ubB, opts) : null;
  const mdf = wantMdf && thermo ? solveMdf(highs, net, meta, v, thermo, { ...opts, detail: true }) : null;
  const mdfRef = wantMdf && hasRef && thermo ? solveMdf(highs, net, meta, vRef, thermo, opts) : null;
  const mdfDiff = mdf && mdfRef ? diffMdf(mdfRef, mdf, opts.limit || 30) : [];
  const combined = mode === "both" && hasRef ? combinePoolPredictions(moma, mdfDiff, opts.limit || 30) : [];

  // Keep compact [base, cMm, log2Dev] triples for per-metabolite card lookups (~4 KB)
  const slimMdf = (m) => (m ? {
    ok: m.ok, reason: m.reason, ms: m.ms, Bstar: m.Bstar, bTarget: m.bTarget,
    nRxns: m.nRxns, nOutliers: m.nOutliers, rows: m.rows,
    byBase: (m.allByBase || []).map((x) => [x.base, x.cMm, x.log2Dev]),
    limiting: (m.limiting || []).slice(0, 12).map((o) => [o.rxn, o.price]), // [reaction, shadow price]: what sets B*
  } : null);
  return {
    mode,
    hasRef,
    ms: performance.now() - t0,
    moma,
    mdf: slimMdf(mdf),
    mdfRef: slimMdf(mdfRef),
    mdfDiff,
    combined,
  };
}

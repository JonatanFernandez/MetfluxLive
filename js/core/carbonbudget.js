// Where the carbon taken up actually ends up: biomass, secreted products, or nowhere.
//
// exchangeBalance() in fitexchange.js reports the boundary closure out/in, which is 40 % for
// E. coli growing on glucose. That number reads like an error and is not one: the other 60 % is in
// the biomass reaction, which drains precursor carbon without emitting any product that carries it.
// This module closes that gap reaction by reaction, so the closure becomes an accounting of the
// uptake rather than an unexplained deficit.
//
// Method: the carbon imbalance of a reaction, sum_q nC[m_q] * coeff_q, times its flux, is the carbon
// that reaction creates (+) or swallows (-) per hour. At steady state the internal metabolites all
// balance, so only three kinds of reaction can be non-zero: the boundary reactions (uptake and
// secretion), the reactions that fill biomass, and reactions whose stoichiometry does not balance.
// Adding the three accounts for the uptake exactly.
//
// Two traps this module exists to avoid:
//
//   1. The carbon count has to be the REAL one, never metabaxis's effC. effC subtracts the CoA handle
//      (C21) from acyl-CoA thioesters so that acetyl-CoA counts as C2 for the size component, while
//      free CoA still counts its own 21 — so every thioester reaction looks as though it loses 21
//      carbons. Computed with effC, pyruvate dehydrogenase in iML1515 shows a -203 mmol C/h
//      imbalance that does not exist.
//
//   2. The biomass sink is not always the objective reaction. iML1515 drains its precursors in the
//      biomass reaction itself, but yeast-GEM's objective consumes pool pseudo-metabolites (protein,
//      carbohydrate, RNA, lipid) that carry no formula, and the carbon actually disappears in the
//      pseudo-reactions that fill those pools: attributing only the objective reaction leaves 20.9 % of
//      the uptake unexplained. The sink is therefore traced backwards from the growth reaction through
//      metabolites whose carbon cannot be counted, which follows the model's own structure and needs
//      no hardcoded reaction names.
//
// Pure ES module (no DOM): runs in browser and Node tests.

/**
 * Atoms of `element` in a formula, or null when the formula cannot be counted.
 *
 * R, X and Y are placeholders, not elements: R is an unspecified acyl chain (3128 bases across the
 * bundled GEMs), X an unspecified residue — the whole of "cofactors and vitamins" in Human-GEM is
 * written X — and Y appears in the GPI-anchor precursors. A formula holding any of them has an
 * unknown atom count and must not be read as zero: MAR00022 draws every cofactor (a lipoyl-protein
 * at C1375, cytochrome-C at C1612) into one unit of the X pool, so counting X as carbon-free made
 * that single reaction appear to destroy 78 % of the carbon taken up by Mouse-GEM.
 * Only standalone uppercase R, X, Y match (negative lookahead (?![a-z])), so Br, Cr, Fe as well as
 * two-letter elements starting with R/X/Y (Rb, Ru, Rh, Re, Xe, Yb) are unaffected.
 */
function atomsOf(f, element) {
  if (!f || typeof f !== "string" || /[RXY](?![a-z])/.test(f)) return null;
  let n = null;
  for (const m of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
    if (m[1] !== element) continue;
    n = (n || 0) + (m[2] ? +m[2] : 1);
  }
  return n === null ? 0 : n;
}

/**
 * Account for every atom of `element` that enters the cell under the flux distribution `v`.
 *
 * @param {object} model  packed model (bases / mets / rxns)
 * @param {Float64Array|number[]} v  flux of each reaction, mmol/gDW/h
 * @param {object} [opts]
 * @param {number} [opts.biomassRxn] index of the biomass / growth reaction to trace as the sink
 * @param {number} [opts.objRxn]     alias for biomassRxn (ignored when it is a 1-metabolite boundary
 *                                   reaction, e.g. a secreted-product objective, or carries zero flux)
 * @param {string} [opts.element]    "C" (default) or "N"
 * @param {number} [opts.tol]        fluxes below this are ignored
 * @returns {object} see the fields assembled at the end
 */
export function carbonBudget(model, v, { biomassRxn, objRxn, element = "C", tol = 1e-9 } = {}) {
  const { bases, mets, rxns } = model;
  const nR = rxns.length;

  // atoms per metabolite, and which metabolites cannot be counted at all
  const nAtom = new Float64Array(mets.length);
  const opaque = new Uint8Array(mets.length);
  for (let m = 0; m < mets.length; m++) {
    const a = atomsOf(bases[mets[m].b].f, element);
    if (a === null) opaque[m] = 1; else nAtom[m] = a;
  }

  const live = (j) => rxns[j] && !rxns[j].removed && Math.abs(v[j] || 0) > tol;
  const boundary = (j) => rxns[j].m.length === 1;

  // imbalance of each live reaction, in atoms per hour; and whether it touches an opaque metabolite
  const flux = new Float64Array(nR);
  const touchesOpaque = new Uint8Array(nR);
  for (let j = 0; j < nR; j++) {
    if (!live(j)) continue;
    const r = rxns[j];
    let imb = 0;
    for (let q = 0; q < r.m.length; q++) {
      if (opaque[r.m[q]]) touchesOpaque[j] = 1;
      else imb += nAtom[r.m[q]] * r.c[q];
    }
    flux[j] = imb * v[j];
  }

  // ---- trace the biomass sink from the growth reaction -------------------------------------
  // Pools are the opaque metabolites the biomass reaction consumes; whatever fills a pool is part of
  // the sink, and so, recursively, is whatever fills the pools that reaction consumes in turn.
  // A 1-metabolite boundary reaction on a countable metabolite (e.g. a secreted-product objective
  // such as ketone bodies or glucose release) is never a biomass sink; a boundary drain on an opaque
  // pseudo-metabolite (yeast-GEM's r_2111: biomass -> ∅) IS one. An inactive reaction traces nothing.
  const sink = new Uint8Array(nR);
  let sinkRxns = 0, sinkRoot = -1;
  const sinkSeed = biomassRxn !== undefined ? biomassRxn : objRxn;
  const isCountableBoundary = (j) => boundary(j) && !opaque[rxns[j].m[0]];
  if (sinkSeed !== undefined && sinkSeed >= 0 && live(sinkSeed) && !isCountableBoundary(sinkSeed)) {
    sinkRoot = sinkSeed;
    const producers = new Map();
    for (let j = 0; j < nR; j++) {
      if (!live(j)) continue;
      const r = rxns[j];
      for (let q = 0; q < r.m.length; q++) {
        if (!(r.c[q] * v[j] > tol)) continue;         // only where this reaction really makes it
        const list = producers.get(r.m[q]);
        if (list) list.push(j); else producers.set(r.m[q], [j]);
      }
    }
    const mark = (j) => { if (!sink[j]) { sink[j] = 1; sinkRxns++; } };
    mark(sinkSeed);
    const objR = rxns[sinkSeed], pend = [], seen = new Set();
    for (let q = 0; q < objR.m.length; q++) {
      if (objR.c[q] * v[sinkSeed] < -tol && opaque[objR.m[q]]) pend.push(objR.m[q]);
    }
    // a model that emits a biomass pseudo-metabolite drains it through a boundary reaction of its
    // own: that reaction is biomass leaving, not a product secreted into the medium
    for (let q = 0; q < objR.m.length; q++) {
      if (!(objR.c[q] * v[sinkSeed] > tol)) continue;
      for (let j = 0; j < nR; j++) if (live(j) && boundary(j) && rxns[j].m[0] === objR.m[q]) mark(j);
    }
    while (pend.length) {
      const m = pend.pop();
      if (seen.has(m)) continue;
      seen.add(m);
      for (const j of producers.get(m) || []) {
        if (sink[j]) continue;
        mark(j);
        const r = rxns[j];
        for (let q = 0; q < r.m.length; q++) {
          if (r.c[q] * v[j] < -tol && opaque[r.m[q]]) pend.push(r.m[q]);
        }
      }
    }
  }

  // ---- add it all up ------------------------------------------------------------------------
  let uptake = 0, secreted = 0, drained = 0, biomass = 0, residual = 0, unknown = 0;
  const sources = [], products = [], offenders = [];
  for (let j = 0; j < nR; j++) {
    const x = flux[j];
    if (sink[j]) { biomass -= x; continue; }
    if (!(Math.abs(x) > tol)) continue;
    if (boundary(j)) {
      const met = rxns[j].m[0];
      if (x > 0) { uptake += x; sources.push({ met, rxn: j, flux: x }); }
      else {
        const external = mets[met].c === "e";
        if (external) secreted -= x; else drained -= x;
        products.push({ met, rxn: j, flux: -x, external });
      }
    } else if (touchesOpaque[j]) {
      unknown -= x;
    } else {
      residual -= x;
      offenders.push({ rxn: j, flux: -x });
    }
  }
  sources.sort((a, b) => b.flux - a.flux);
  products.sort((a, b) => b.flux - a.flux);
  offenders.sort((a, b) => Math.abs(b.flux) - Math.abs(a.flux));

  const share = (x) => (uptake > tol ? x / uptake : null);
  return {
    element,
    uptake,                       // atoms/gDW/h entering through the boundary
    biomass,                      // absorbed by the traced biomass sink
    secreted,                     // leaving through an extracellular boundary reaction
    drained,                      // leaving through a demand / sink reaction on an internal pool
    residual,                     // internal reactions whose stoichiometry does not balance
    unknown,                      // internal reactions holding a metabolite that cannot be counted
    shares: { biomass: share(biomass), secreted: share(secreted), drained: share(drained),
              residual: share(residual), unknown: share(unknown) },
    closure: uptake > tol ? (biomass + secreted + drained) / uptake : null,
    sources, products, offenders,
    sinkRxns,                     // how many reactions the biomass sink turned out to span
    sinkRoot,                     // index of the biomass reaction that seeded the sink (-1 if none)
    traced: sinkRxns > 0,
  };
}

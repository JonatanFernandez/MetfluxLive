// Quantitative Catabolic <-> Anabolic pathway index (I in [-1, +1]) and dynamic layouts:
//   - "bowtie" (Metabolic Bow-Tie): X = Catabolic (-1) <-> Amphibolic (0) <-> Anabolic (+1),
//     Y = pinched waist by molecular size / flux centrality (classic Lehninger bow-tie).
//   - "double" (Double-axis): X = Catabolic <-> Anabolic index, Y = Cascade depth from medium.
//
// Computed 100 % from stoichiometry, chemical formulas and active simulation fluxes (with
// structural fallback for inactive pathways) — zero hardcoded pathway names, works on all GEMs.
//
// Pure ES module (no DOM): runs in browser and Node tests.

import { parseFormula } from "./chem.js";

const ENERGY_HIGH = new Set(["atp", "gtp", "utp", "ctp", "datp", "dgtp", "dttp", "dctp"]);
const ENERGY_LOW = new Set(["amp", "gmp", "ump", "cmp", "damp", "dgmp", "dtmp", "dcmp"]);
const NADPH_SET = new Set(["nadph"]);
const CAT_REDOX_SET = new Set(["nadh", "fadh2", "ubiquinol", "ubiquinol-8", "ubiquinol-9", "ubiquinol-10", "menaquinol-8", "demethylmenaquinol-8", "2-demethylmenaquinol 8", "qh2"]);
const REDOX_CARRIER_RX = /^(ubiquin|menaquin|2-demethylmenaquin|demethylmenaquin|plastoquin|ferri?cytochrome|ferro?cytochrome|thioredoxin|glutaredoxin|ferredoxin|flavodoxin|fmn|fad\b|nad[ph]?\b|lipoamide|dihydrolipoamide)/i;
const O2_SET = new Set(["o2", "oxygen"]);
const CO2_SET = new Set(["co2", "hco3-", "carbon dioxide", "bicarbonate"]);
const INORGANIC_SKIP = new Set([
  "h+", "h2o", "o2", "h2o2", "pi", "ppi", "phosphate", "diphosphate",
  "nh3", "nh4+", "na+", "k+", "ca2+", "cl-", "chloride", "so4(2-)", "sulfate",
  "fe2+", "fe3+", "mg2+", "zn2+", "cu2+", "mn2+", "co2+",
]);
const COA_NAME_RX = /(?:^|[\s-])coa\b|coenzyme a/i;

/**
 * Precompute per-base chemical metrics (effective C count, heavy atoms, degree of reduction gamma_C)
 * from `model.bases[b].f`, subtracting the constant CoA handle (C21) on acyl-CoAs so acetyl-CoA
 * counts as C2 and palmitoyl-CoA as C16 rather than C23 and C37.
 */
export function buildBaseChem(model) {
  const nB = model.bases.length;
  const effC = new Float32Array(nB);
  const effHeavy = new Float32Array(nB);
  const gammaC = new Float32Array(nB); // degree of reduction per carbon: (4C + H - 2O - 3N) / C
  const hasGamma = new Uint8Array(nB);
  const role = new Uint8Array(nB);     // 0=normal, 1=energyHigh, 2=energyLow, 3=nadph, 4=catRedox, 5=o2, 6=co2, 7=inorg

  for (let b = 0; b < nB; b++) {
    const base = model.bases[b];
    const nm = (base.n || "").trim();
    const low = nm.toLowerCase();
    if (ENERGY_HIGH.has(low)) role[b] = 1;
    else if (ENERGY_LOW.has(low)) role[b] = 2;
    else if (NADPH_SET.has(low)) role[b] = 3;
    else if (CAT_REDOX_SET.has(low) || (/quinol/i.test(low) && !/acid/i.test(low))) role[b] = 4;
    else if (O2_SET.has(low)) role[b] = 5;
    else if (CO2_SET.has(low)) role[b] = 6;
    else if (INORGANIC_SKIP.has(low) || REDOX_CARRIER_RX.test(nm)) role[b] = 7;

    const f = parseFormula(base.f);
    if (!f) continue;
    let C = f.C || 0, H = f.H || 0, O = f.O || 0, N = f.N || 0, P = f.P || 0, S = f.S || 0;
    let heavy = 0;
    for (const [el, cnt] of Object.entries(f)) if (el !== "H" && el !== "R" && el !== "X") heavy += cnt;

    // Subtract CoA carrier (C21 H32..36 N7 O16 P3 S) for acyl-CoA thioesters
    const isCoaEster = COA_NAME_RX.test(nm) && C > 21 && N >= 7 && P >= 3 && S >= 1;
    if (isCoaEster) {
      C -= 21;
      H = Math.max(0, H - 34);
      N = Math.max(0, N - 7);
      O = Math.max(0, O - 16);
      P = Math.max(0, P - 3);
      S = Math.max(0, S - 1);
      heavy = Math.max(C, heavy - 48);
    }
    effC[b] = C;
    effHeavy[b] = heavy;
    if (C > 0) {
      gammaC[b] = (4 * C + H - 2 * O - 3 * N) / C;
      hasGamma[b] = 1;
    }
  }
  return { effC, effHeavy, gammaC, hasGamma, role };
}

/** Smoothly squash a signed quantity into [-1, 1] with half-saturation `scale`. */
const squash = (x, scale) => (scale > 1e-12 ? Math.tanh(x / scale) : 0);

/**
 * Quantify the Catabolic <-> Anabolic Index for one set of reactions (a pathway or cell group).
 *
 * Sign convention:
 *   -1 = strongly Catabolic  (breaks down large molecules, generates ATP/NADH, oxidizes carbon, feeds excretion)
 *    0 = Amphibolic / Central (balanced, interconversion, or bidirectional hub)
 *   +1 = strongly Anabolic   (builds larger molecules, consumes ATP/NADPH, reduces carbon, feeds biomass)
 *
 * Returns a detailed breakdown object suitable for both layout positioning and pathway cards.
 */
export function computePathwayMetabAxis(model, index, chem, rxns, v = null, extra = {}) {
  const { biomassPrecursors, exchangedMets, objRxn } = extra;
  const cur = index.currency;

  // Determine whether pathway is active under flux `v`; otherwise fall back to structural weights.
  let activeFlux = 0;
  if (v) {
    for (const j of rxns) {
      if (model.rxns[j]?.removed) continue;
      activeFlux += Math.abs(v[j] || 0);
    }
  }
  const dynamic = activeFlux > 1e-8;

  // Accumulate net boundary stoichiometry: dn[m] = sum_{j in rxns} S[m,j] * w_j
  // Internal pathway intermediates cancel out automatically!
  const dn = new Map();
  let totalW = 0;
  let nUsed = 0;
  for (const j of rxns) {
    const r = model.rxns[j];
    if (!r || r.removed) continue;
    let w = 0;
    if (dynamic) {
      w = v[j] || 0;
      if (Math.abs(w) < 1e-10) continue;
    } else {
      // Structural fallback: only irreversible reactions carry a clear intrinsic direction
      if (r.lb >= 0 && r.ub > 0) w = 1;
      else if (r.ub <= 0 && r.lb < 0) w = -1;
      else continue;
    }
    totalW += Math.abs(w);
    nUsed++;
    for (let q = 0; q < r.m.length; q++) {
      const m = r.m[q];
      dn.set(m, (dn.get(m) || 0) + r.c[q] * w);
    }
  }

  if (totalW <= 1e-12) {
    return {
      index: 0,
      kind: "amphibolic",
      dynamic,
      activeFlux,
      meanC: 0,
      components: {
        size: { score: 0, weight: 0, meanIn: 0, meanOut: 0, molIn: 0, molOut: 0 },
        energy: { score: 0, weight: 0, netAtp: 0 },
        redox: { score: 0, weight: 0, netNadph: 0, netCatRedox: 0, dGamma: 0 },
        fate: { score: 0, weight: 0, toBiomass: 0, toWaste: 0 },
      },
    };
  }

  // 1. Size / fragmentation & carbon oxidation across pathway boundary
  let cInSum = 0, molIn = 0, cOutSum = 0, molOut = 0;
  let gInNum = 0, gInDen = 0, gOutNum = 0, gOutDen = 0;
  // 2. Energy balance (ATP/GTP/UTP/CTP net; AMP/GMP/UMP/CMP counts extra PPi bond)
  let netAtp = 0;
  // 3. Redox balance (NADPH consumed = anabolic; NADH/FADH2/QH2 produced or respiratory O2 consumed = catabolic)
  let netNadph = 0, netCatRedox = 0, netO2 = 0, netCo2 = 0;
  // 4. Fate coupling (net output into biomass precursors vs waste/medium)
  let toBiomass = 0, toWaste = 0;

  const eps = 1e-9 * totalW;
  for (const [m, net] of dn) {
    if (Math.abs(net) < eps) continue;
    const met = model.mets[m];
    const b = met.b;
    const r = chem.role[b];

    if (r === 1) { netAtp += net; continue; }         // ATP/GTP/UTP/CTP
    if (r === 2) { netAtp -= net; continue; }         // AMP/GMP/UMP/CMP (+1 net AMP = extra bond spent)
    if (r === 3) { netNadph += net; continue; }       // NADPH
    if (r === 4) { netCatRedox += net; continue; }    // NADH / FADH2 / QH2
    if (r === 5) { netO2 += net; continue; }          // O2
    if (r === 6) {
      netCo2 += net;
      // CO2 is C1 and fully oxidized (gamma=0): include in carbon size & oxidation!
      if (net < 0) { const a = -net; cInSum += 1 * a; molIn += a; gInDen += a; }
      else { const a = net; cOutSum += 1 * a; molOut += a; gOutDen += a; toWaste += a; }
      continue;
    }
    if (r === 7) continue; // inorganic ions / H+ / H2O / Pi

    // Skip generic currency cofactors (NAD+, NADP+, ADP, CoA, etc.) from carbon size calculation
    if (cur[b]) continue;

    const c = chem.effC[b];
    if (c > 0) {
      const a = Math.abs(net);
      if (net < 0) {
        cInSum += c * a;
        molIn += a;
        if (chem.hasGamma[b]) { gInNum += chem.gammaC[b] * c * a; gInDen += c * a; }
      } else {
        cOutSum += c * a;
        molOut += a;
        if (chem.hasGamma[b]) { gOutNum += chem.gammaC[b] * c * a; gOutDen += c * a; }
        if (biomassPrecursors?.has(m)) toBiomass += c * a;
        if (exchangedMets?.has(m) && met.c === "e") toWaste += c * a;
      }
    }
  }

  // Component 1: Molecular size change (mean C out vs mean C in)
  const meanIn = molIn > 1e-12 ? cInSum / molIn : 0;
  const meanOut = molOut > 1e-12 ? cOutSum / molOut : 0;
  const hasSize = meanIn > 0 && meanOut > 0;
  // Combine relative size delta + log-ratio of fragmentation (slightly damped so C6->C3 gives ~-0.38, C16->C2 gives ~-0.82)
  const sizeScore = hasSize ? Math.max(-1, Math.min(1, ((meanOut - meanIn) / (meanOut + meanIn)) * 1.15)) : 0;
  const meanC = hasSize ? Math.max(meanIn, meanOut) : Math.max(meanIn, meanOut, 0);

  // Component 2: Energy balance (producing ATP = negative/catabolic, consuming ATP = positive/anabolic)
  const energyScale = Math.max(0.18 * totalW, 1e-9);
  const energyScore = Math.abs(netAtp) > eps ? squash(-netAtp, energyScale) : 0;

  // Component 3: Redox asymmetry + carbon oxidation state
  // Anabolic: consuming NADPH (-netNadph > 0), fixing CO2 (-netCo2 > 0), or reducing carbon (gOut > gIn)
  // Catabolic: producing NADH/FADH2/QH2 (netCatRedox > 0), respiratory O2 consumption (netO2 < 0 with netAtp > 0), or oxidizing carbon
  const gIn = gInDen > 1e-12 ? gInNum / gInDen : null;
  const gOut = gOutDen > 1e-12 ? gOutNum / gOutDen : null;
  const dGamma = (gIn !== null && gOut !== null) ? (gOut - gIn) : 0;
  const respO2 = (netO2 < -eps && netAtp > eps) ? -2 * netO2 : 0;
  const redoxSignal = (-netNadph * 1.35) - (Math.max(0, netCatRedox) * 1.0) - (respO2 * 0.9);
  const redoxFluxScore = Math.abs(redoxSignal) > eps ? squash(redoxSignal, energyScale) : 0;
  const gammaScore = (gIn !== null && gOut !== null) ? squash(dGamma, 1.4) : 0;
  const hasRedox = Math.abs(redoxSignal) > eps || (gIn !== null && gOut !== null && Math.abs(dGamma) > 0.05);
  const redoxScore = (Math.abs(redoxSignal) > eps && gIn !== null && gOut !== null)
    ? 0.65 * redoxFluxScore + 0.35 * gammaScore
    : (Math.abs(redoxSignal) > eps ? redoxFluxScore : gammaScore);

  // Component 4: Fate coupling (biomass precursors vs waste/CO2 secretion)
  const isObjPathway = objRxn !== undefined && rxns.includes(objRxn);
  let fateScore = 0;
  if (isObjPathway) {
    fateScore = 1.0;
  } else if (toBiomass + toWaste > eps) {
    fateScore = (toBiomass - toWaste) / (toBiomass + toWaste);
  }

  // Adaptive weighted average with gentle prior shrinkage (+0.08) so pathways with only one weak signal
  // do not artificially saturate to ±1.00.
  const wSize = hasSize ? 0.38 : 0;
  const wEnergy = Math.abs(netAtp) > eps ? 0.30 : 0;
  const wRedox = hasRedox ? 0.22 : 0;
  const wFate = (isObjPathway || toBiomass + toWaste > eps) ? 0.14 : 0;
  const wTot = wSize + wEnergy + wRedox + wFate;
  const rawIdx = wTot > 0 ? (wSize * sizeScore + wEnergy * energyScore + wRedox * redoxScore + wFate * fateScore) / (wTot + 0.08) : 0;
  const idx = Math.max(-1, Math.min(1, rawIdx));
  const kind = idx <= -0.18 ? "catabolic" : idx >= 0.18 ? "anabolic" : "amphibolic";

  return {
    index: idx,
    kind,
    dynamic,
    activeFlux,
    meanC,
    components: {
      size: { score: sizeScore, weight: wTot > 0 ? wSize / wTot : 0, meanIn, meanOut, molIn, molOut },
      energy: { score: energyScore, weight: wTot > 0 ? wEnergy / wTot : 0, netAtp },
      redox: { score: redoxScore, weight: wTot > 0 ? wRedox / wTot : 0, netNadph, netCatRedox, netO2, dGamma },
      fate: { score: fateScore, weight: wTot > 0 ? wFate / wTot : 0, toBiomass, toWaste, isObjPathway },
    },
  };
}

/**
 * Compute Catabolic <-> Anabolic metrics for every pathway (subsystem) in the model.
 * @returns Map<ss, MetabAxisInfo>
 */
export function computeAllPathwayAxes(model, index, v = null, opts = {}) {
  const chem = opts.chem || buildBaseChem(model);
  const objRxn = opts.objRxn ?? model.rxns.findIndex((r) => r.obj);
  const biomassPrecursors = new Set();
  if (objRxn >= 0 && model.rxns[objRxn]) {
    const r = model.rxns[objRxn];
    for (let q = 0; q < r.m.length; q++) if (r.c[q] < 0) biomassPrecursors.add(r.m[q]);
  }
  const exchangedMets = new Set();
  for (let j = 0; j < model.rxns.length; j++) {
    const r = model.rxns[j];
    if (!r.removed && r.m.length === 1) exchangedMets.add(r.m[0]);
  }
  const extra = { biomassPrecursors, exchangedMets, objRxn };
  const bySs = new Map();
  for (let ss = 0; ss < model.subsystems.length; ss++) {
    const rxns = index.rxnsOfSub[ss] || [];
    if (index.isExchangeSub[ss] || index.isTransportSub[ss]) {
      // Exchange/demand pseudo-reactions (A[e] <-> ∅) and pure transport have no chemical
      // breakdown/synthesis: pin them cleanly to neutral/amphibolic (0).
      let activeFlux = 0;
      if (v) for (const j of rxns) if (!model.rxns[j]?.removed) activeFlux += Math.abs(v[j] || 0);
      bySs.set(ss, {
        index: 0,
        kind: "amphibolic",
        isBoundary: true,
        dynamic: activeFlux > 1e-8,
        activeFlux,
        meanC: 0,
        components: {
          size: { score: 0, weight: 0, meanIn: 0, meanOut: 0, molIn: 0, molOut: 0 },
          energy: { score: 0, weight: 0, netAtp: 0 },
          redox: { score: 0, weight: 0, netNadph: 0, netCatRedox: 0, netO2: 0, dGamma: 0 },
          fate: { score: 0, weight: 0, toBiomass: 0, toWaste: 0, isObjPathway: false },
        },
      });
    } else {
      bySs.set(ss, computePathwayMetabAxis(model, index, chem, rxns, v, extra));
    }
  }
  return { bySs, chem };
}

/**
 * Resolve circle overlaps while gently pulling every bubble back toward its target (tx, ty)
 * and respecting a vertical envelope function `maxY(x)` (used by Bowtie's pinched waist!).
 */
function packBubbles(items, { pad = 0.55, iters = 90, pullX = 0.22, pullY = 0.14, maxYAtX = null, minY = -Infinity, maxY = Infinity } = {}) {
  const n = items.length;
  for (let it = 0; it < iters; it++) {
    // Repulsion between overlapping pairs
    for (let i = 0; i < n; i++) {
      const a = items[i];
      for (let k = i + 1; k < n; k++) {
        const b = items[k];
        let dx = b.x - a.x, dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        const need = a.r + b.r + pad;
        if (dist < need) {
          if (dist < 1e-4) { dx = ((i + k) % 2 ? 1 : -1) * 0.01; dy = 0.01; dist = Math.hypot(dx, dy); }
          const push = (need - dist) * 0.52;
          const ux = dx / dist, uy = dy / dist;
          // Prefer spreading vertically slightly more than horizontally so X-axis accuracy stays sharp!
          a.x -= ux * push * 0.72; a.y -= uy * push * 1.15;
          b.x += ux * push * 0.72; b.y += uy * push * 1.15;
        }
      }
    }
    // Gentle spring toward target coordinates + optional bowtie waist clamp
    const decay = 1 - it / (iters * 1.35);
    for (let i = 0; i < n; i++) {
      const a = items[i];
      a.x += (a.tx - a.x) * pullX * decay;
      a.y += (a.ty - a.y) * pullY * decay;
      if (maxYAtX) {
        const lim = maxYAtX(a.x);
        if (a.y > lim) a.y -= (a.y - lim) * 0.35;
        if (a.y < -lim) a.y += (-lim - a.y) * 0.35;
      }
      if (a.y < minY) a.y = minY;
      if (a.y > maxY) a.y = maxY;
    }
  }
}

/**
 * Bowtie ("Pajarita") global layout:
 *   X = Catabolic (-1, left) <-> Amphibolic / Central (0, center waist) <-> Anabolic (+1, right)
 *   Y = Bow-tie vertical spread: small central core pinched at the waist; larger pathways / molecules
 *       fanned cleanly into the left (catabolic) and right (anabolic) wings.
 */
export function bowtieGlobal(model, index, gNodes, axisMap) {
  const exNodes = gNodes.filter((n) => index.isExchangeSub[n.ss]);
  const innerNodes = gNodes.filter((n) => !index.isExchangeSub[n.ss]);

  const halfW = Math.max(18, Math.sqrt(Math.max(1, innerNodes.length)) * 2.5);
  const wingH = halfW * 0.56;
  const waistH = Math.max(4.5, wingH * 0.28);

  // Sort deterministically by molecular size & reaction count so wings stay balanced top/bottom
  const items = innerNodes.map((n, idx) => {
    const ax = axisMap.get(n.ss) || { index: 0, meanC: 0, activeFlux: 0 };
    const tx = ax.index * halfW;
    // Fan outward from waist: alternating top/bottom sorted by molecular size / reaction count
    const side = (idx % 2 === 0 ? 1 : -1);
    const wingFrac = Math.min(1, Math.abs(ax.index));
    const maxY = waistH + (wingH - waistH) * Math.pow(wingFrac, 0.85);
    // Larger molecules & inactive peripheral pathways sit closer to the wing edges; active core near center
    const sizeRank = Math.min(1, (ax.meanC || 4) / 28);
    const ty = side * (0.18 + 0.72 * sizeRank) * maxY;
    return { ss: n.ss, r: n.r, tx, ty, x: tx, y: ty, idx: ax.index };
  });

  // Sort items inside wings by |index| then meanC to improve alternating symmetry before packing
  items.sort((a, b) => Math.abs(a.idx) - Math.abs(b.idx) || b.r - a.r);
  items.forEach((it, i) => {
    const sign = i % 2 === 0 ? -1 : 1;
    it.ty = Math.abs(it.ty) * sign;
    it.y = it.ty;
  });

  packBubbles(items, {
    pad: 0.65,
    iters: 95,
    pullX: 0.28,
    pullY: 0.08,
    maxYAtX: (x) => {
      const u = Math.min(1.15, Math.abs(x) / halfW);
      return waistH + (wingH - waistH) * Math.pow(u, 0.85);
    },
  });

  const pos = new Map();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const it of items) {
    pos.set(it.ss, [it.x, it.y]);
    minX = Math.min(minX, it.x - it.r); maxX = Math.max(maxX, it.x + it.r);
    minY = Math.min(minY, it.y - it.r); maxY = Math.max(maxY, it.y + it.r);
  }

  // Place Exchange/demand pseudo-pathways centered at x = 0, vertically ABOVE the bow-tie silhouette
  if (exNodes.length) {
    const exRmax = exNodes.reduce((m, n) => Math.max(m, n.r), 0.8);
    const exY = -wingH * 1.08 - exRmax - 1.5;
    const gap = 1.4;
    const totalW = exNodes.reduce((s, n) => s + 2 * n.r, 0) + gap * Math.max(0, exNodes.length - 1);
    let x = -totalW / 2;
    for (const n of exNodes) {
      const cx = x + n.r;
      pos.set(n.ss, [cx, exY]);
      minX = Math.min(minX, cx - n.r); maxX = Math.max(maxX, cx + n.r);
      minY = Math.min(minY, exY - n.r); maxY = Math.max(maxY, exY + n.r);
      x += 2 * n.r + gap;
    }
  }

  const vGuides = [
    { x: -halfW * 0.55, kind: "catabolic", align: "center" },
    { x: 0, kind: "amphibolic", align: "center", center: true },
    { x: halfW * 0.55, kind: "anabolic", align: "center" },
  ];
  const bounds = { minX, maxX, minY, maxY, halfW, wingH, waistH };
  return { pos, vGuides, guides: [], bounds };
}

/**
 * Double-axis ("Doble eje") global layout:
 *   X = Catabolic (-1, left) <-> Amphibolic (0, center) <-> Anabolic (+1, right)
 *   Y = Cascade rows (same compact depth-band grouping as cascadeGlobal: medium, transport,
 *       then consecutive depth bands wrapped to a balanced landscape width, with zero empty gaps).
 */
export function doubleAxisGlobal(model, index, gNodes, D, axisMap) {
  const median = (a) => { a.sort((x, y) => x - y); return a.length ? a[(a.length - 1) >> 1] : -1; };
  const level = new Map();
  for (const n of gNodes) {
    const ds = [], seen = new Set();
    for (const j of index.rxnsOfSub[n.ss]) for (const m of model.rxns[j].m) {
      if (seen.has(m)) continue;
      seen.add(m);
      if (D.depth[m] >= 0) ds.push(D.depth[m]);
    }
    const md = median(ds);
    level.set(n.ss, md < 0 ? D.max + 1 : md);
  }

  // Exact same vertical row grouping as cascadeGlobal(): medium row, transport row, then
  // depth-sorted pathways wrapped into compact rows of width W (no empty depth gaps!).
  const mediumRow = gNodes.filter((n) => index.isExchangeSub[n.ss]);
  const transportRow = gNodes.filter((n) => index.isTransportSub[n.ss] && !index.isExchangeSub[n.ss]);
  const sorted = gNodes
    .filter((n) => !index.isExchangeSub[n.ss] && !index.isTransportSub[n.ss])
    .sort((a, b) => level.get(a.ss) - level.get(b.ss) || b.n - a.n);

  const GAP = 1.25;
  let total = 0;
  for (const n of sorted) total += 2 * n.r + GAP;
  // Slightly wider landscape target than Cascade so horizontal Catabolic <-> Anabolic spread has breathing room
  const W = Math.max(26, Math.sqrt(2.4 * total * 2.1));
  const halfW = W * 0.62;

  const rows = [];
  let cur = [], w = 0;
  for (const n of sorted) {
    if (cur.length && w + 2 * n.r + GAP > W) { rows.push(cur); cur = []; w = 0; }
    cur.push(n); w += 2 * n.r + GAP;
  }
  if (cur.length) rows.push(cur);
  const kinds = rows.map(() => null);
  if (transportRow.length) { rows.unshift(transportRow); kinds.unshift("transport"); }
  if (mediumRow.length) { rows.unshift(mediumRow); kinds.unshift("medium"); }

  // Pack each Cascade band independently along X = ax.index * halfW with slight vertical stagger
  // so labels never collide while keeping the overall vertical height compact like Cascade!
  const pos = new Map();
  const guides = [];
  let y = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  rows.forEach((row, k) => {
    const rmax = row.reduce((m, n) => Math.max(m, n.r), 0.7);
    const bandHalfH = rmax * (row.length > 10 ? 1.3 : 1.05);
    const yMid = y + bandHalfH;
    guides.push({
      y: y - 0.45,
      from: Math.min(...row.map((n) => level.get(n.ss))),
      to: Math.max(...row.map((n) => level.get(n.ss))),
      kind: kinds[k],
    });

    const items = row.map((n) => {
      const ax = axisMap.get(n.ss) || { index: 0 };
      const tx = ax.index * halfW;
      return { ss: n.ss, r: n.r, tx, ty: yMid, x: tx, y: yMid, idx: ax.index };
    });
    // Sort by X and apply gentle alternating vertical stagger before local collision relaxation
    items.sort((a, b) => a.tx - b.tx || b.r - a.r);
    items.forEach((it, i) => {
      it.ty = yMid + (items.length > 2 ? (i % 2 ? 0.45 : -0.25) * rmax : 0);
      it.y = it.ty;
    });

    packBubbles(items, {
      pad: 0.55,
      iters: 70,
      pullX: 0.34,
      pullY: 0.28,
      minY: y + rmax * 0.25,
      maxY: y + 2 * bandHalfH - rmax * 0.25,
    });

    let rowMaxY = y + 2 * bandHalfH;
    for (const it of items) {
      pos.set(it.ss, [it.x, it.y]);
      minX = Math.min(minX, it.x - it.r); maxX = Math.max(maxX, it.x + it.r);
      minY = Math.min(minY, it.y - it.r); maxY = Math.max(maxY, it.y + it.r);
      rowMaxY = Math.max(rowMaxY, it.y + it.r);
    }
    y = rowMaxY + 1.25;
  });

  const vGuides = [
    { x: -halfW * 0.58, kind: "catabolic", align: "center" },
    { x: 0, kind: "amphibolic", align: "center", center: true },
    { x: halfW * 0.58, kind: "anabolic", align: "center" },
  ];

  return { pos, level, guides, vGuides, bounds: { minX, maxX, minY, maxY, halfW } };
}

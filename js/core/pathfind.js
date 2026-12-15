// Ad-hoc metabolic pathfinding ("From metabolite X to metabolite Z").
//
// Builds a directed, chemically meaningful metabolic graph using MetfluxLive's atom maps
// (falling back to stoichiometry when a reaction has no atom map), then extracts up to K
// diverse loopless paths via Yen's K-shortest-paths algorithm.
//
// Pure ES module (no DOM): runs in browser and Node tests.

import { parseFormula } from "./chem.js";

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].d <= a[i].d) break;
      const t = a[p]; a[p] = a[i]; a[i] = t;
      i = p;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0, n = a.length;
      while (true) {
        let l = (i << 1) + 1, r = l + 1, m = i;
        if (l < n && a[l].d < a[m].d) m = l;
        if (r < n && a[r].d < a[m].d) m = r;
        if (m === i) break;
        const t = a[i]; a[i] = a[m]; a[m] = t;
        i = m;
      }
    }
    return top;
  }
}

// High-degree inorganic hubs that create chemically trivial shortcuts if allowed as intermediates
// (still allowed when they are explicitly chosen as the origin or destination).
const HUB_INORGANIC = new Set(["H+", "H2O", "O2", "H2O2", "Pi", "PPi", "Na+", "K+", "Ca2+", "chloride", "Fe2+", "Fe3+", "CO2", "HCO3-"]);
const CARRIER_RX = /^(thiamin-PP|lipoamide|dihydrolipoamide|\[ACP\]|apo-\[ACP\]|\[protein\]-N6-\((dihydro)?lipoyl\)lysine|L-carnitine|THF|GSH|tRNA\(.*\))$/;
const DEOXY_RX = /^d[AGTCU][MTDP]P$/i;
const MACRO_RX = /^\[protein|^apo[A-Z0-9]|\(protein\)|tRNA\(|\bprotein\s*pool\b|\bbiomass\b/i;

/** Default element to trace given an origin metabolite base (Any heavy atom by default). */
export function suggestElementForBase(model, baseIdx) {
  if (!model?.bases?.[baseIdx]) return "any";
  return "any";
}

function baseHasElement(model, structures, baseIdx, el) {
  const b = model.bases[baseIdx];
  if (!b) return false;
  const st = structures?.[b.id];
  if (st?.e) {
    if (el === "any") return st.e.some((x) => x !== "H" && x !== "O");
    return st.e.includes(el);
  }
  const f = parseFormula(b.f);
  if (!f) return el === "any";
  if (el === "any") return Object.keys(f).some((k) => k !== "H" && k !== "O");
  return (f[el] || 0) > 0;
}

function extractElementPairs(smBase, pairs, fwd, element, model, structures) {
  if (element === "stoich") return null;
  if (pairs === -1) return baseHasElement(model, structures, smBase, element) ? -1 : false;
  if (!Array.isArray(pairs) || pairs.length < 2) return false;
  const b = model.bases[smBase];
  const st = structures?.[b?.id];
  if (!st?.e) return baseHasElement(model, structures, smBase, element) ? null : false;
  const els = st.e;
  const out = [];
  for (let k = 0; k < pairs.length; k += 2) {
    const sa = fwd ? pairs[k] : pairs[k + 1];
    const pa = fwd ? pairs[k + 1] : pairs[k];
    const sym = els[sa];
    if (!sym) continue;
    if (element === "any" ? (sym !== "H" && sym !== "O") : sym === element) {
      out.push(sa, pa);
    }
  }
  return out.length ? out : false;
}

/**
 * Find up to K diverse metabolic routes from `fromBase` to `toBase`.
 *
 * @param ctx   { model, index, structures, atommaps, frame, ctxBlock }
 * @param query {
 *   fromBase, fromComp = null, toBase, toComp = null,
 *   mode = "all",              // "all" | "active"
 *   element = "any",           // "any" | "C" | "N" | "P" | "S" | "stoich"
 *   noTransport = false,       // collapse compartments -> chemistry-only steps
 *   maxPaths = 6,              // 1..12
 *   maxSteps = 14,             // max reactions per path
 *   avoidBases = [],           // excluded intermediate metabolite base indices
 *   avoidRxns = [],            // excluded reaction indices
 *   allowCurrency = false,     // advanced: allow currency/cofactor intermediates
 *   allowDeoxy = false,        // advanced: allow dNMP/dNDP/dNTP intermediates
 *   allowMacro = false,        // advanced: allow protein/apo/tRNA macromolecular intermediates
 * }
 */
export function findMetabolicPaths(ctx, query) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { model, index, structures, atommaps, frame, ctxBlock } = ctx;
  const fromBase = query.fromBase;
  const toBase = query.toBase;
  const fromComp = query.fromComp || null;
  const toComp = query.toComp || null;
  const mode = query.mode === "active" ? "active" : "all";
  const element = query.element || "any";
  const noTransport = !!query.noTransport;
  const allowCurrency = !!query.allowCurrency;
  const allowDeoxy = !!query.allowDeoxy;
  const allowMacro = !!query.allowMacro;
  const maxPaths = Math.max(1, Math.min(12, query.maxPaths || 6));
  const maxSteps = Math.max(2, Math.min(24, query.maxSteps || 14));
  const avoidBases = new Set(query.avoidBases || []);
  const avoidRxns = new Set(query.avoidRxns || []);
  // Never block the user's explicit endpoints.
  avoidBases.delete(fromBase);
  avoidBases.delete(toBase);

  const empty = (reason = null) => ({
    paths: [],
    subNodes: new Set(),
    subRxns: new Set(),
    altByRxn: new Map(),
    collapsedMets: new Map(),
    query: { fromBase, fromComp, toBase, toComp, mode, element, noTransport, allowCurrency, allowDeoxy, allowMacro, maxPaths, maxSteps, avoidBases: [...avoidBases], avoidRxns: [...avoidRxns] },
    stats: { mode, element, noTransport, reason, searchedMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0, nEdges: 0 },
  });

  if (!(fromBase >= 0) || !(toBase >= 0) || !model?.bases?.[fromBase] || !model?.bases?.[toBase]) return empty("invalid");
  if (fromBase === toBase && (noTransport || !fromComp || !toComp || fromComp === toComp)) return empty("same");
  if (mode === "active" && !frame?.v) return empty("noFlux");

  const srcMets = (index.metsOfBase[fromBase] || []).filter((m) => !model.mets[m].removed && (!fromComp || model.mets[m].c === fromComp));
  const dstMets = (index.metsOfBase[toBase] || []).filter((m) => !model.mets[m].removed && (!toComp || model.mets[m].c === toComp));
  if (!srcMets.length || !dstMets.length) return empty("noEndpoint");

  const srcNodes = noTransport ? [fromBase] : srcMets;
  const dstSet = new Set(noTransport ? [toBase] : dstMets);
  const nNodes = noTransport ? model.bases.length : model.mets.length;
  const nodeOf = (m) => (noTransport ? model.mets[m].b : m);
  const baseOfNode = (u) => (noTransport ? u : model.mets[u].b);

  // Exclude currency/cofactor, deoxynucleotide and macromolecular intermediates unless explicitly allowed
  // by the user in Advanced options (explicit origin/destination endpoints are never excluded).
  const cur = index.currency;
  const skipBase = new Uint8Array(model.bases.length);
  for (let b = 0; b < model.bases.length; b++) {
    if (b === fromBase || b === toBase) continue;
    const nm = model.bases[b].n;
    if (avoidBases.has(b)) { skipBase[b] = 1; continue; }
    if (!allowMacro && MACRO_RX.test(nm)) { skipBase[b] = 1; continue; }
    if (!allowDeoxy && DEOXY_RX.test(nm)) { skipBase[b] = 1; continue; }
    if (!allowCurrency) {
      if (CARRIER_RX.test(nm)) { skipBase[b] = 1; continue; }
      if (element === "N" && nm === "NH4+") continue;
      if (element === "P" && (nm === "Pi" || nm === "PPi")) continue;
      if (cur[b] || HUB_INORGANIC.has(nm)) skipBase[b] = 1;
    }
  }

  const blocked = ctxBlock?.length ? new Set(ctxBlock) : null;
  const fluxArr = frame?.v || null;

  // Cached BigInt bitmask of atoms matching `element` for each metabolite base.
  const fullMaskCache = new Map();
  const fullElementMask = (baseIdx) => {
    if (element === "stoich") return 1n;
    let mask = fullMaskCache.get(baseIdx);
    if (mask !== undefined) return mask;
    const b = model.bases[baseIdx];
    const st = structures?.[b?.id];
    mask = 0n;
    if (st?.e) {
      const els = st.e;
      for (let a = 0; a < els.length; a++) {
        const sym = els[a];
        if (element === "any" ? (sym !== "H" && sym !== "O") : sym === element) {
          mask |= 1n << BigInt(a);
        }
      }
    } else if (baseHasElement(model, structures, baseIdx, element)) {
      mask = 1n;
    }
    fullMaskCache.set(baseIdx, mask);
    return mask;
  };

  const propagateMask = (inMask, pairs, pb) => {
    if (element === "stoich" || pairs === null) return fullElementMask(pb);
    if (pairs === -1) return inMask & fullElementMask(pb);
    let out = 0n;
    for (let k = 0; k < pairs.length; k += 2) {
      if ((inMask >> BigInt(pairs[k])) & 1n) out |= 1n << BigInt(pairs[k + 1]);
    }
    return out;
  };

  // Step 1: Collect candidate directed edges (u -> v) with best representative reaction + equivalents.
  // Key: u * nNodes + v (safe in JS IEEE-754 integers up to ~9e15; nNodes <= 20k => max 4e8).
  const edgeMap = new Map(); // key -> { u, v, rxn, flux, transport, nMets, alts: [{ j, flux, nMets, sm, pm, transport, pairs }], sm, pm }
  const deg = new Int32Array(nNodes);

  const addCandidate = (sm, pm, j, flux, isTransport, pairs) => {
    const sb = model.mets[sm].b, pb = model.mets[pm].b;
    if (skipBase[sb] || skipBase[pb]) return;
    const u = nodeOf(sm), v = nodeOf(pm);
    if (u === v) return; // collapses pure transport when noTransport === true
    const key = u * nNodes + v;
    const nMets = model.rxns[j].m.length;
    let rec = edgeMap.get(key);
    if (!rec) {
      rec = { u, v, rxn: j, flux, transport: isTransport, nMets, alts: [{ j, flux, nMets, sm, pm, transport: isTransport, pairs }], sm, pm };
      edgeMap.set(key, rec);
      deg[u]++; deg[v]++;
    } else {
      const existing = rec.alts.find((x) => x.j === j);
      if (!existing) {
        rec.alts.push({ j, flux, nMets, sm, pm, transport: isTransport, pairs });
      } else if (Array.isArray(existing.pairs) && Array.isArray(pairs)) {
        // Merge multiple atom-map segments for the same reaction between (u, v) (e.g. symmetric copies).
        for (let k = 0; k < pairs.length; k += 2) existing.pairs.push(pairs[k], pairs[k + 1]);
      } else if (pairs === null || pairs === -1) {
        existing.pairs = pairs;
      }
      const better = mode === "active"
        ? (flux > rec.flux + 1e-12 || (Math.abs(flux - rec.flux) <= 1e-12 && nMets < rec.nMets))
        : (flux > rec.flux + 1e-9 || (Math.abs(flux - rec.flux) <= 1e-9 && nMets < rec.nMets));
      if (better) {
        rec.rxn = j; rec.flux = flux; rec.transport = isTransport; rec.nMets = nMets; rec.sm = sm; rec.pm = pm;
      }
    }
  };

  for (let j = 0; j < model.rxns.length; j++) {
    const r = model.rxns[j];
    if (r.removed || r.m.length < 2 || avoidRxns.has(j)) continue;
    const vRaw = fluxArr ? fluxArr[j] : 0;
    const absV = Math.abs(vRaw);
    if (mode === "active") {
      if (absV <= 1e-9) continue;
    } else if (blocked && blocked.has(j) && absV <= 1e-9) {
      continue;
    }

    const dirs = [];
    if (mode === "active") {
      dirs.push(vRaw > 0);
    } else {
      if (r.ub > 1e-9) dirs.push(true);
      if (r.lb < -1e-9) dirs.push(false);
    }
    if (!dirs.length) continue;

    const am = element !== "stoich" ? atommaps?.[r.id] : null;
    for (const fwd of dirs) {
      const flux = (mode === "active" || (absV > 1e-9 && (vRaw > 0) === fwd)) ? absV : 0;
      if (am && Array.isArray(am.s) && am.s.length) {
        for (const seg of am.s) {
          const sl = fwd ? seg[0] : seg[1];
          const pl = fwd ? seg[1] : seg[0];
          if (sl == null || pl == null || sl >= r.m.length || pl >= r.m.length) continue;
          const isSub = (r.c[sl] < 0) === fwd;
          const isProd = (r.c[pl] > 0) === fwd;
          if (!isSub || !isProd) continue;
          const sm = r.m[sl], pm = r.m[pl];
          const sb = model.mets[sm].b, pb = model.mets[pm].b;
          if (skipBase[sb] || skipBase[pb]) continue;
          if (noTransport && sb === pb) continue;
          const pairs = extractElementPairs(sb, seg[2], fwd, element, model, structures);
          if (pairs === false) continue;
          addCandidate(sm, pm, j, flux, sb === pb, pairs);
        }
      } else {
        // Fallback: stoichiometric pairing (checked for element presence when tracing C/N/any).
        const subs = [], prods = [];
        for (let q = 0; q < r.m.length; q++) {
          const m = r.m[q], b = model.mets[m].b;
          if (skipBase[b]) continue;
          if (element !== "stoich" && !baseHasElement(model, structures, b, element)) continue;
          if ((r.c[q] < 0) === fwd) subs.push(m);
          else if ((r.c[q] > 0) === fwd) prods.push(m);
        }
        if (!subs.length || !prods.length) continue;
        // Guard against massive biomass / macromolecular reactions creating hundreds of spurious pairs.
        if (subs.length * prods.length > 36) continue;
        for (const sm of subs) {
          const sb = model.mets[sm].b;
          for (const pm of prods) {
            const pb = model.mets[pm].b;
            if (noTransport && sb === pb) continue;
            addCandidate(sm, pm, j, flux, sb === pb, null);
          }
        }
      }
    }
  }

  // Build adjacency list with computed edge costs.
  const adj = new Map();
  for (const e of edgeMap.values()) {
    const hubPen = 0.08 * Math.log2(1 + deg[e.v] / 8);
    const fluxBonus = e.flux > 1e-9 ? 0.14 * Math.min(1, Math.log10(1 + e.flux) / 3) : 0;
    const baseCost = e.transport ? 0.35 : 1.0;
    e.cost = Math.max(0.25, baseCost + hubPen - fluxBonus);
    e.alts.sort((a, b) => b.flux - a.flux || a.nMets - b.nMets);
    let list = adj.get(e.u);
    if (!list) adj.set(e.u, (list = []));
    list.push(e);
  }

  // Step 2: Shortest loopless, atom-conserving, reaction-simple path (Dijkstra) with dominance pruning.
  const isRxnUsed = (state, rootRxns, rxn) => {
    if (rootRxns && rootRxns.has(rxn)) return true;
    for (let s = state; s && s.prev; s = s.prev) if (s.rxn === rxn) return true;
    return false;
  };
  const isNodeUsed = (state, node) => {
    for (let s = state; s; s = s.prev) if (s.u === node) return true;
    return false;
  };

  function shortestPath(starts, bannedNodes, bannedEdgeKeys, stepLimit, rootRxns = null, startMask = null) {
    const bestByNode = new Map(); // u -> Array<{ mask, d }>
    const heap = new MinHeap();
    for (const s of starts) {
      if (bannedNodes && bannedNodes.has(s)) continue;
      const m0 = startMask !== null ? startMask : fullElementMask(baseOfNode(s));
      if (m0 === 0n) continue;
      bestByNode.set(s, [{ mask: m0, d: 0 }]);
      heap.push({ u: s, mask: m0, d: 0, st: 0, prev: null, edge: null, alt: null, rxn: -1 });
    }
    let goalState = null;
    while (heap.size) {
      const cur = heap.pop();
      const { u, mask, d, st } = cur;
      // Dominance check: skip if a strictly better superset mask already settled u.
      const entries = bestByNode.get(u);
      if (entries && entries.some((x) => x.d + 1e-12 < d && (mask & x.mask) === mask)) continue;
      if (dstSet.has(u)) { goalState = cur; break; }
      if (st >= stepLimit) continue;
      const list = adj.get(u);
      if (!list) continue;
      for (const e of list) {
        const v = e.v;
        if (bannedNodes && bannedNodes.has(v)) continue;
        if (bannedEdgeKeys && bannedEdgeKeys.has(u * nNodes + v)) continue;
        if (isNodeUsed(cur, v)) continue;
        const pb = baseOfNode(v);
        const nd = d + e.cost;
        const triedMasks = [];
        for (const alt of e.alts) {
          if (isRxnUsed(cur, rootRxns, alt.j)) continue;
          const nextMask = propagateMask(mask, alt.pairs, pb);
          if (nextMask === 0n) continue;
          if (triedMasks.some((tm) => (nextMask & tm) === nextMask)) continue;
          triedMasks.push(nextMask);
          let vList = bestByNode.get(v);
          if (vList) {
            if (vList.some((x) => x.d <= nd + 1e-12 && (nextMask & x.mask) === nextMask)) continue;
            if (vList.length >= 16) continue;
            vList.push({ mask: nextMask, d: nd });
          } else {
            bestByNode.set(v, [{ mask: nextMask, d: nd }]);
          }
          heap.push({ u: v, mask: nextMask, d: nd, st: st + 1, prev: cur, edge: e, alt, rxn: alt.j });
        }
      }
    }
    if (!goalState) return null;
    const nodes = [], edges = [];
    for (let s = goalState; s; s = s.prev) {
      nodes.push(s.u);
      if (s.edge) {
        edges.push({
          ...s.edge,
          rxn: s.rxn,
          flux: s.alt.flux,
          transport: s.alt.transport,
          sm: s.alt.sm,
          pm: s.alt.pm,
          outMask: s.mask,
        });
      }
    }
    nodes.reverse();
    edges.reverse();
    return { nodes, edges, cost: goalState.d };
  }

  // Step 3: Yen's K-shortest loopless paths with diversity filtering.
  const first = shortestPath(srcNodes, null, null, maxSteps);
  if (!first) return empty("noPath");

  const accepted = [first];
  const allFound = [first];
  const pathSig = (p) => `${p.nodes.join(",")}|${p.edges.map((e) => e.rxn).join(",")}`;
  const seenSig = new Set([pathSig(first)]);
  const candidates = []; // { nodes, edges, cost }

  const jaccardBases = (a, b) => {
    if (a.nodes.length <= 2 || b.nodes.length <= 2) return 0;
    const sa = new Set(a.nodes.slice(1, -1).map(baseOfNode));
    const sb = new Set(b.nodes.slice(1, -1).map(baseOfNode));
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    for (const x of sa) if (sb.has(x)) inter++;
    return inter / (sa.size + sb.size - inter);
  };

  const maxIter = maxPaths * 3;
  for (let iter = 1; iter < maxIter && accepted.length < maxPaths; iter++) {
    const prev = allFound[allFound.length - 1];
    for (let i = 0; i < prev.nodes.length - 1; i++) {
      const spurNode = prev.nodes[i];
      const rootNodes = prev.nodes.slice(0, i + 1);
      const rootEdges = prev.edges.slice(0, i);
      const rootCost = rootEdges.reduce((s, e) => s + e.cost, 0);
      const rootRxns = new Set(rootEdges.map((e) => e.rxn));
      const spurMask = i === 0 ? fullElementMask(baseOfNode(spurNode)) : rootEdges[i - 1].outMask;

      const bannedEdges = new Set();
      for (const p of allFound) {
        if (p.nodes.length > i + 1) {
          let same = true;
          for (let q = 0; q <= i; q++) if (p.nodes[q] !== rootNodes[q]) { same = false; break; }
          if (same) bannedEdges.add(p.nodes[i] * nNodes + p.nodes[i + 1]);
        }
      }
      const bannedNodes = new Set(rootNodes.slice(0, -1));
      const remSteps = maxSteps - rootEdges.length;
      if (remSteps < 1) continue;

      const spur = shortestPath([spurNode], bannedNodes, bannedEdges, remSteps, rootRxns, spurMask);
      if (!spur) continue;

      const totalNodes = rootNodes.slice(0, -1).concat(spur.nodes);
      const totalEdges = rootEdges.concat(spur.edges);
      const cand = { nodes: totalNodes, edges: totalEdges, cost: rootCost + spur.cost };
      const sig = pathSig(cand);
      if (seenSig.has(sig)) continue;
      seenSig.add(sig);
      candidates.push(cand);
    }
    if (!candidates.length) break;
    candidates.sort((a, b) => a.cost - b.cost || a.edges.length - b.edges.length);
    const next = candidates.shift();
    allFound.push(next);
    // Keep genuinely distinct routes; allow near-identical compartment variants only when few paths exist.
    const tooSimilar = accepted.some((p) => jaccardBases(p, next) >= 0.92 && p.edges.length === next.edges.length);
    if (!tooSimilar) accepted.push(next);
  }

  // Step 4: Assemble subgraph metadata.
  const subNodes = new Set();
  const subRxns = new Set();
  const altByRxn = new Map();
  const collapsedMets = new Map(); // base -> Map<met, count>

  const paths = accepted.map((p) => {
    const rxns = p.edges.map((e) => e.rxn);
    const altRxns = p.edges.map((e) => e.alts.slice(0, 8).map((x) => x.j));
    let minFlux = Infinity, totalFlux = 0;
    const ssSet = new Set();
    for (let k = 0; k < p.edges.length; k++) {
      const e = p.edges[k];
      subNodes.add(e.u); subNodes.add(e.v);
      subRxns.add(e.rxn);
      if (e.alts.length > 1) altByRxn.set(e.rxn, e.alts.slice(0, 8).map((x) => x.j));
      if (noTransport) {
        const recMet = (m) => {
          const b = model.mets[m].b;
          let mp = collapsedMets.get(b);
          if (!mp) collapsedMets.set(b, (mp = new Map()));
          mp.set(m, (mp.get(m) || 0) + 1);
        };
        recMet(e.sm); recMet(e.pm);
      }
      if (e.flux < minFlux) minFlux = e.flux;
      totalFlux += e.flux;
      const ss = model.rxns[e.rxn].ss;
      if (ss >= 0) ssSet.add(ss);
    }
    return {
      nodes: p.nodes,
      rxns,
      altRxns,
      edges: p.edges.map((e) => ({ u: e.u, v: e.v, rxn: e.rxn, flux: e.flux, transport: e.transport, sm: e.sm, pm: e.pm })),
      steps: rxns.length,
      chemSteps: p.edges.filter((e) => !e.transport).length,
      minFlux: Number.isFinite(minFlux) ? minFlux : 0,
      totalFlux,
      pathways: [...ssSet],
      cost: p.cost,
    };
  });

  // Sort active-mode results by bottleneck flux then step count; structural results by step count then cost.
  paths.sort((a, b) => (mode === "active" ? (a.steps - b.steps || b.minFlux - a.minFlux) : (a.steps - b.steps || a.cost - b.cost)));

  return {
    paths,
    subNodes,
    subRxns,
    altByRxn,
    collapsedMets,
    query: { fromBase, fromComp, toBase, toComp, mode, element, noTransport, allowCurrency, allowDeoxy, allowMacro, maxPaths, maxSteps, avoidBases: [...avoidBases], avoidRxns: [...avoidRxns] },
    stats: { mode, element, noTransport, reason: null, searchedMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0, nEdges: edgeMap.size },
  };
}

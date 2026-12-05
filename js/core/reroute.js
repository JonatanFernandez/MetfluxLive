// Perturbation compensation & flux-change explanation engine.
//
// Exploits exact steady-state mass balance of the flux difference vector:
//   S * (v_cur - v_ref) = S * dv = 0
// Every significant flux drop or surge around a perturbation forms a balanced hand-off
// graph across shared metabolites where S[m,j1]*dv[j1] and S[m,j2]*dv[j2] have opposite signs.
// By excluding global ubiquitous hubs (H+, H2O, ATP, NAD(P)H, O2, CO2...) while retaining
// private low-degree cofactors (e.g. ferro/ferricytochrome B5, thioredoxin, ACP), this engine:
//   1. Forward mode ("How did the cell compensate for this block?"): traces the local dv-subgraph
//      outward from blocked/knocked-down reaction(s) and classifies each compensating reaction.
//   2. Reverse mode ("Why did reaction X change?"): searches for the shortest dv-bridge connecting
//      X back to the active perturbation(s) (or flags unrelated LP alternative optima cleanly).
//
// Pure ES module (no DOM): runs in browser and Node tests.

import { fluxChange } from "./change.js";
import { gprActivity } from "./gpr.js";

const GLOBAL_HUBS = new Set([
  "h+", "h2o", "o2", "co2", "hco3-", "pi", "ppi", "phosphate", "diphosphate",
  "atp", "adp", "amp", "gtp", "gdp", "gmp", "utp", "udp", "ump", "ctp", "cdp", "cmp",
  "nad+", "nadh", "nadp+", "nadph", "fad", "fadh2", "coa", "coenzyme a",
  "nh3", "nh4+", "na+", "k+", "ca2+", "cl-", "chloride", "h2o2",
  "so4(2-)", "sulfate", "fe2+", "fe3+", "mg2+", "zn2+",
]);

const PRIVATE_COFACTOR_RX = /cytochrome|thioredoxin|glutaredoxin|ferredoxin|flavodoxin|ubiquin|plastoquin|lipoamide|\[acp\]|\bacp\b|etf|electron-transfer/i;

/** Parse distinct gene symbols appearing in a GPR expression string. */
export function gprGenes(expr) {
  if (!expr) return [];
  const out = new Set();
  for (const tok of expr.split(/[^A-Za-z0-9_.:-]+/)) {
    if (!tok || tok === "and" || tok === "or" || tok === "AND" || tok === "OR") continue;
    out.add(tok);
  }
  return [...out];
}

/** Build a lightweight metabolite -> reactions adjacency list (ignoring removed reactions). */
function buildMetAdj(model) {
  const nM = model.mets.length;
  const adj = Array.from({ length: nM }, () => []);
  for (let j = 0; j < model.rxns.length; j++) {
    const r = model.rxns[j];
    if (r.removed) continue;
    for (let q = 0; q < r.m.length; q++) adj[r.m[q]].push({ j, c: r.c[q] });
  }
  return adj;
}

/** Classify a metabolite for dv hand-off tracing: "hub" | "cofactor" | "main". */
function classifyMet(model, index, adj, m) {
  const met = model.mets[m];
  if (!met || met.removed) return "hub";
  const b = model.bases[met.b];
  const nm = (b?.n || "").trim();
  const low = nm.toLowerCase();
  if (GLOBAL_HUBS.has(low)) return "hub";
  const deg = adj[m].length;
  if (deg <= 1) return "hub";
  const isCur = !!index?.currency?.[met.b];
  if (isCur && deg > 12) return "hub";
  if (deg > 45 && !PRIVATE_COFACTOR_RX.test(nm)) return "hub";
  const f = (b?.f || "").trim();
  const isGenericProtein = f === "X" || f === "R" || (!f && PRIVATE_COFACTOR_RX.test(nm));
  if (deg <= 12 && (isCur || isGenericProtein || PRIVATE_COFACTOR_RX.test(nm))) return "cofactor";
  if (isCur) return "cofactor";
  return "main";
}

/**
 * Resolve which reactions were directly targeted by active perturbations (or a single perturbation item).
 * Returns { rxns: number[], genes: Set<string> }.
 */
export function perturbationSeedRxns(model, perturbs = [], target = null) {
  const list = target ? [target] : (perturbs || []);
  const genes = new Set();
  const rxnSet = new Set();
  const geneLevels = new Map();
  for (const p of list) {
    if (!p) continue;
    if (p.type === "rxn" && Number.isInteger(p.ref) && model.rxns[p.ref] && !model.rxns[p.ref].removed) {
      rxnSet.add(p.ref);
    } else if (p.type === "gene" && p.ref) {
      genes.add(p.ref);
      geneLevels.set(p.ref, p.a ?? 0);
    }
  }
  if (genes.size) {
    for (let j = 0; j < model.rxns.length; j++) {
      const r = model.rxns[j];
      if (r.removed || !r.g) continue;
      const act = gprActivity(r.g, geneLevels);
      if (act < 1 - 1e-9) rxnSet.add(j);
    }
  }
  return { rxns: [...rxnSet], genes };
}

/**
 * Find main (non-hub, non-cofactor) substrate/product base pairs of reaction `j`
 * oriented according to `fluxSign` (+1 forward, -1 reverse).
 */
function mainSignature(model, metClass, j, fluxSign) {
  const r = model.rxns[j];
  const subs = new Set(), prods = new Set();
  const sgn = fluxSign < 0 ? -1 : 1;
  for (let q = 0; q < r.m.length; q++) {
    const m = r.m[q];
    if (metClass[m] !== "main") continue;
    const eff = r.c[q] * sgn;
    if (eff < 0) subs.add(model.mets[m].b);
    else if (eff > 0) prods.add(model.mets[m].b);
  }
  return { subs, prods };
}

/** True when reaction `jAlt` converts the same main substrate(s) -> main product(s) as `jBlocked`. */
function isSameMainConversion(sigA, sigB) {
  if (!sigA.subs.size || !sigA.prods.size) return false;
  if (sigA.subs.size !== sigB.subs.size || sigA.prods.size !== sigB.prods.size) return false;
  for (const b of sigA.subs) if (!sigB.subs.has(b)) return false;
  for (const b of sigA.prods) if (!sigB.prods.has(b)) return false;
  return true;
}

/** Extract genes in `rAlt.g` that allow bypassing `perturbedGenes` via an OR branch. */
function findBypassIsoenzymes(expr, perturbedGenes) {
  if (!expr || !perturbedGenes.size) return [];
  const all = gprGenes(expr);
  if (!all.some((g) => perturbedGenes.has(g))) return [];
  // Check if setting all perturbedGenes to 0 still keeps activity == 1
  const lv = new Map();
  for (const g of perturbedGenes) lv.set(g, 0);
  if (gprActivity(expr, lv) < 1 - 1e-9) return [];
  return all.filter((g) => !perturbedGenes.has(g));
}

/**
 * Trace how the network compensates for a perturbation ("forward") or why a changed
 * reaction shifted ("reverse"), using exact S * dv = 0 mass-balance hand-offs.
 *
 * @param ctx  { model, index, vRef, vCur }
 * @param opts {
 *   mode: "forward" | "reverse",
 *   seedRxns: number[],        // forward: blocked/perturbed rxns; reverse: [targetRxn]
 *   sourceRxns?: number[],     // reverse: perturbed rxns (or dropped rxns if none explicit)
 *   perturbedGenes?: Set<string> | string[],
 *   maxHops?: number,          // default 3 (forward) / 5 (reverse)
 *   maxRxns?: number,          // default 14
 *   includeCofactors?: boolean // default true (low-degree private cofactors)
 * }
 */
export function analyzeFluxRerouting(ctx, opts = {}) {
  const { model, index, vRef, vCur } = ctx;
  const mode = opts.mode === "reverse" ? "reverse" : "forward";
  const includeCofactors = opts.includeCofactors !== false;
  const maxHops = Math.max(1, Math.min(6, opts.maxHops ?? (mode === "reverse" ? 5 : 3)));
  const maxRxns = Math.max(4, Math.min(28, opts.maxRxns ?? 14));
  const perturbedGenes = new Set(opts.perturbedGenes || []);

  if (!model || !vRef || !vCur) return { ok: false, reason: "noRef", mode, rxns: [], edges: [], findings: [] };

  const nR = model.rxns.length;
  const dv = new Float64Array(nR);
  const dMag = new Float64Array(nR);
  for (let j = 0; j < nR; j++) {
    dv[j] = vCur[j] - vRef[j];
    dMag[j] = Math.abs(vCur[j]) - Math.abs(vRef[j]);
  }

  const rawSeeds = [...new Set((opts.seedRxns || []).filter((j) => Number.isInteger(j) && j >= 0 && j < nR && !model.rxns[j].removed))];
  let seedScale = 0;
  for (const j of rawSeeds) seedScale = Math.max(seedScale, Math.abs(dv[j]));

  // If a gene perturbation was passed whose GPR reactions all have OR isoenzymes (zero affected rxns),
  // check if any reaction containing the gene exists so we can report isoenzyme buffering cleanly.
  if (mode === "forward" && seedScale < 1e-9) {
    const geneRxns = [];
    if (perturbedGenes.size) {
      for (let j = 0; j < nR; j++) {
        const r = model.rxns[j];
        if (r.removed || !r.g) continue;
        if (gprGenes(r.g).some((g) => perturbedGenes.has(g))) geneRxns.push(j);
      }
    }
    const isoBuffered = geneRxns.some((j) => Math.abs(vRef[j]) > 1e-8 && findBypassIsoenzymes(model.rxns[j].g, perturbedGenes).length > 0);
    return {
      ok: true,
      mode,
      connected: false,
      reason: isoBuffered ? "isoenzymeBuffered" : "noFluxChange",
      seedRxns: rawSeeds,
      rxns: [],
      mets: [],
      edges: [],
      findings: [],
      isoenzymes: [...new Set(geneRxns.flatMap((j) => findBypassIsoenzymes(model.rxns[j].g, perturbedGenes)))],
    };
  }

  // Adaptive significance threshold so small lipid/cofactor fluxes (1e-4) work as well as glycolysis (10).
  const eps = Math.max(1e-8, 0.01 * seedScale);
  const activeSeeds = rawSeeds.filter((j) => Math.abs(dv[j]) >= eps);
  if (!activeSeeds.length) {
    return { ok: true, mode, connected: false, reason: "noFluxChange", seedRxns: rawSeeds, rxns: [], mets: [], edges: [], findings: [] };
  }

  const adj = buildMetAdj(model);
  const metClass = new Array(model.mets.length);
  for (let m = 0; m < model.mets.length; m++) metClass[m] = classifyMet(model, index, adj, m);

  // Helper: enumerate dv-balanced neighbor hand-offs from reaction `j`.
  // Two reactions j -> j2 share metabolite m when S[m,j]*dv[j] and S[m,j2]*dv[j2] have opposite signs.
  const neighborsOf = (j, minMag) => {
    const r = model.rxns[j];
    const out = [];
    for (let q = 0; q < r.m.length; q++) {
      const m = r.m[q];
      const kind = metClass[m];
      if (kind === "hub") continue;
      if (kind === "cofactor" && !includeCofactors) continue;
      const dm1 = r.c[q] * dv[j];
      if (Math.abs(dm1) < minMag) continue;
      for (const nb of adj[m]) {
        if (nb.j === j) continue;
        const dm2 = nb.c * dv[nb.j];
        if (Math.abs(dm2) < minMag) continue;
        // Opposite sign means one compensates / absorbs the dv of the other at metabolite m
        if (dm1 * dm2 >= 0) continue;
        out.push({
          from: j,
          to: nb.j,
          met: m,
          kind,
          dm1,
          dm2,
          handoff: Math.min(Math.abs(dm1), Math.abs(dm2)),
        });
      }
    }
    // Prefer main metabolites over cofactors, then strongest handoff magnitude.
    out.sort((a, b) => (a.kind === b.kind ? b.handoff - a.handoff : a.kind === "main" ? -1 : 1));
    return out;
  };

  let selectedRxns = new Set();
  let hopOf = new Map();
  let selectedEdges = [];
  let connected = true;
  let reason = "ok";
  let sourceSet = new Set();

  if (mode === "forward") {
    // Forward BFS from activeSeeds along compensating dv hand-offs.
    const queue = [];
    for (const j of activeSeeds) {
      selectedRxns.add(j);
      hopOf.set(j, 0);
      sourceSet.add(j);
      queue.push(j);
    }
    const edgeKey = new Set();
    while (queue.length && selectedRxns.size < maxRxns) {
      const j = queue.shift();
      const h = hopOf.get(j);
      if (h >= maxHops) continue;
      const nbs = neighborsOf(j, eps);
      // Group parallel edges between the same (j, to) pair so we don't starve distinct neighbors.
      const byTo = new Map();
      for (const e of nbs) {
        if (!byTo.has(e.to)) byTo.set(e.to, []);
        byTo.get(e.to).push(e);
      }
      const rankedTargets = [...byTo.entries()].sort((a, b) => {
        const aMain = a[1].some((x) => x.kind === "main") ? 1 : 0;
        const bMain = b[1].some((x) => x.kind === "main") ? 1 : 0;
        if (aMain !== bMain) return bMain - aMain;
        return b[1][0].handoff - a[1][0].handoff;
      });
      for (const [to, list] of rankedTargets) {
        if (!selectedRxns.has(to)) {
          if (selectedRxns.size >= maxRxns) break;
          selectedRxns.add(to);
          hopOf.set(to, h + 1);
          queue.push(to);
        }
        for (const e of list.slice(0, 2)) {
          const k = `${Math.min(e.from, e.to)}:${Math.max(e.from, e.to)}:${e.met}`;
          if (!edgeKey.has(k)) {
            edgeKey.add(k);
            selectedEdges.push(e);
          }
        }
      }
    }
    if (selectedRxns.size === activeSeeds.length) {
      connected = false;
      reason = "isolatedDrop";
    }
  } else {
    // Reverse mode ("Why did reaction X change?"):
    // Find shortest dv-bridges from targetRxn back to sourceRxns (perturbed rxns, or top dropped rxns if comparing scenarios).
    const targetRxn = activeSeeds[0];
    const explicitSources = (opts.sourceRxns || []).filter((j) => Number.isInteger(j) && j >= 0 && j < nR && !model.rxns[j].removed && Math.abs(dv[j]) >= 1e-8);
    if (explicitSources.length) {
      for (const j of explicitSources) sourceSet.add(j);
    } else {
      // Fallback when comparing two scenarios without explicit perturbations:
      // consider reactions whose flux dropped significantly (dMag < -eps) or exchange reactions that changed.
      for (let j = 0; j < nR; j++) {
        if (j === targetRxn || model.rxns[j].removed) continue;
        if (dMag[j] <= -eps) sourceSet.add(j);
      }
    }

    // Use the smaller of target and source dv scales so bridges through smaller steps still connect.
    let srcScale = 0;
    for (const j of sourceSet) srcScale = Math.max(srcScale, Math.abs(dv[j]));
    const revEps = Math.max(1e-8, 0.01 * Math.min(seedScale, srcScale || seedScale));

    // BFS from targetRxn up to maxHops, tracking all shortest-distance predecessors so parallel branches
    // (like MAR00144->MAR02126 AND MAR00146->MAR02128 feeding MAR03992!) are ALL preserved!
    const dist = new Map([[targetRxn, 0]]);
    const parents = new Map(); // node -> array of edges from closer-to-target node
    const queue = [targetRxn];
    let bestHitDist = Infinity;
    const hitSources = [];

    while (queue.length) {
      const u = queue.shift();
      const du = dist.get(u);
      if (du > bestHitDist || du >= maxHops) continue;
      if (sourceSet.has(u) && u !== targetRxn) {
        bestHitDist = du;
        hitSources.push(u);
        continue;
      }
      const nbs = neighborsOf(u, revEps);
      for (const e of nbs) {
        const v = e.to;
        const dvDist = du + 1;
        if (dvDist > bestHitDist) continue;
        if (!dist.has(v)) {
          dist.set(v, dvDist);
          parents.set(v, [e]);
          if (sourceSet.has(v)) {
            bestHitDist = Math.min(bestHitDist, dvDist);
            hitSources.push(v);
          } else {
            queue.push(v);
          }
        } else if (dist.get(v) === dvDist) {
          parents.get(v).push(e);
        }
      }
    }

    if (hitSources.length) {
      // Backtrack from all hitSources to targetRxn to build the exact causal bridge subgraph.
      const edgeKey = new Set();
      const backQ = [...new Set(hitSources)];
      const visitedBack = new Set(backQ);
      for (const s of backQ) selectedRxns.add(s);
      selectedRxns.add(targetRxn);
      while (backQ.length && selectedRxns.size <= maxRxns) {
        const v = backQ.shift();
        for (const e of parents.get(v) || []) {
          // Reverse edge direction so graph flows from source -> ... -> target
          const revE = { from: e.to, to: e.from, met: e.met, kind: e.kind, dm1: e.dm2, dm2: e.dm1, handoff: e.handoff };
          const k = `${Math.min(revE.from, revE.to)}:${Math.max(revE.from, revE.to)}:${revE.met}`;
          if (!edgeKey.has(k)) {
            edgeKey.add(k);
            selectedEdges.push(revE);
          }
          if (!visitedBack.has(e.from)) {
            visitedBack.add(e.from);
            selectedRxns.add(e.from);
            backQ.push(e.from);
          }
        }
      }
      // Re-index hopOf starting from hitSources = 0 outward to targetRxn = bestHitDist
      for (const j of selectedRxns) {
        const dFromTarget = dist.get(j) ?? 0;
        hopOf.set(j, Math.max(0, bestHitDist - dFromTarget));
      }
      sourceSet = new Set(hitSources);
    } else {
      // No causal bridge found to perturbed reactions!
      // Still collect immediate 1-hop local dv neighbors (e.g. ADH5 pair) for context, but mark connected = false.
      connected = false;
      reason = "noDirectBridge";
      selectedRxns.add(targetRxn);
      hopOf.set(targetRxn, 0);
      const localNbs = neighborsOf(targetRxn, revEps).slice(0, 6);
      const edgeKey = new Set();
      for (const e of localNbs) {
        if (selectedRxns.size >= 6) break;
        selectedRxns.add(e.to);
        hopOf.set(e.to, 1);
        const k = `${Math.min(e.from, e.to)}:${Math.max(e.from, e.to)}:${e.met}`;
        if (!edgeKey.has(k)) {
          edgeKey.add(k);
          selectedEdges.push(e);
        }
      }
    }
  }

  // Classify roles & build deterministic human-readable findings.
  const blockedSeeds = [...selectedRxns].filter((j) => sourceSet.has(j) && dMag[j] < -eps * 0.5);
  const blockedSigs = blockedSeeds.map((j) => ({
    j,
    sig: mainSignature(model, metClass, j, Math.abs(vRef[j]) > 1e-9 ? vRef[j] : dv[j]),
    drop: Math.abs(dv[j]),
  }));

  // Map reaction -> incident selected edges
  const edgesByRxn = new Map();
  for (const e of selectedEdges) {
    if (!edgesByRxn.has(e.from)) edgesByRxn.set(e.from, []);
    if (!edgesByRxn.has(e.to)) edgesByRxn.set(e.to, []);
    edgesByRxn.get(e.from).push(e);
    edgesByRxn.get(e.to).push(e);
  }

  const rxnList = [];
  const findings = [];
  const bypassGeneSet = new Set();

  for (const j of selectedRxns) {
    const r = model.rxns[j];
    const ch = fluxChange(vRef[j], vCur[j]);
    const inc = edgesByRxn.get(j) || [];
    const isSeed = mode === "forward" ? sourceSet.has(j) : j === activeSeeds[0];
    const isSource = sourceSet.has(j);
    let role = "linked";
    let detail = null;

    if (isSource && dMag[j] < -eps * 0.5) {
      role = "blocked";
    } else if (ch.kind === "rev") {
      role = "reversed";
    } else if (dMag[j] > eps * 0.5) {
      // Check 1: Isoenzyme / exact stoichiometric bypass of a blocked seed
      const sig = mainSignature(model, metClass, j, Math.abs(vCur[j]) > 1e-9 ? vCur[j] : dv[j]);
      const matchedBlock = blockedSigs.find((b) => isSameMainConversion(b.sig, sig));
      if (matchedBlock) {
        const isos = findBypassIsoenzymes(r.g, perturbedGenes);
        for (const g of isos) bypassGeneSet.add(g);
        const pct = matchedBlock.drop > 1e-12 ? Math.min(100, Math.round(100 * Math.abs(dv[j]) / matchedBlock.drop)) : null;
        role = isos.length ? "isoenzymeBypass" : "parallelBypass";
        detail = { ofRxn: matchedBlock.j, isoenzymes: isos, pct };
        findings.push({
          kind: role,
          rxn: j,
          ofRxn: matchedBlock.j,
          isoenzymes: isos,
          pct,
          dv: dv[j],
        });
      } else {
        // Check 2: Coupled private-cofactor recycler (only linked via cofactor metabolites!)
        const allCof = inc.length > 0 && inc.every((e) => e.kind === "cofactor");
        if (allCof) {
          role = "cofactorRecycler";
          const cofMets = [...new Set(inc.map((e) => model.bases[model.mets[e.met].b].n))];
          const partners = [...new Set(inc.map((e) => (e.from === j ? e.to : e.from)))];
          detail = { cofactors: cofMets, partners };
          findings.push({
            kind: "cofactorRecycler",
            rxn: j,
            cofactors: cofMets,
            partners,
            dv: dv[j],
          });
        } else {
          role = "altRoute";
          findings.push({ kind: "altRoute", rxn: j, dv: dv[j] });
        }
      }
    } else if (dMag[j] < -eps * 0.5) {
      role = "throttled";
    }

    rxnList.push({
      j,
      id: r.id,
      name: r.n || r.id,
      gpr: r.g || "",
      sub: model.subsystems?.[r.ss] || "",
      vRef: vRef[j],
      vCur: vCur[j],
      dv: dv[j],
      dMag: dMag[j],
      changeKind: ch.kind,
      hop: hopOf.get(j) ?? 0,
      isSeed,
      isSource,
      role,
      detail,
    });
  }

  // Sort table cleanly: blocked sources first, then isoenzyme/parallel bypasses, cofactor recyclers, alt routes, throttled
  const ROLE_ORDER = { blocked: 0, isoenzymeBypass: 1, parallelBypass: 2, cofactorRecycler: 3, altRoute: 4, reversed: 5, throttled: 6, linked: 7 };
  rxnList.sort((a, b) => (ROLE_ORDER[a.role] - ROLE_ORDER[b.role]) || (a.hop - b.hop) || (Math.abs(b.dv) - Math.abs(a.dv)));

  // Sort findings by clarity: isoenzymeBypass -> parallelBypass -> cofactorRecycler -> altRoute
  const FIND_ORDER = { isoenzymeBypass: 0, parallelBypass: 1, cofactorRecycler: 2, altRoute: 3 };
  findings.sort((a, b) => (FIND_ORDER[a.kind] - FIND_ORDER[b.kind]) || (Math.abs(b.dv) - Math.abs(a.dv)));

  // Collect all bridging metabolites involved in selectedEdges
  const metIds = [...new Set(selectedEdges.map((e) => e.met))];
  const mets = metIds.map((m) => ({
    m,
    base: model.mets[m].b,
    name: model.bases[model.mets[m].b].n,
    comp: model.mets[m].c,
    kind: metClass[m],
  }));

  return {
    ok: true,
    mode,
    connected,
    reason,
    seedRxns: activeSeeds,
    sourceRxns: [...sourceSet],
    rxns: rxnList,
    mets,
    edges: selectedEdges,
    findings,
    bypassGenes: [...bypassGeneSet],
  };
}

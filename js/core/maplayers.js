// Pure per-layer data builders for MapView (both pathway/sub scenes and global/cell scenes).
// Zero DOM dependencies so every layer calculation can be unit-tested directly in Node.js.

export const MAP_LAYERS = [
  { id: "flux",       group: "sim" },
  { id: "pools",      group: "sim" },
  { id: "dg",         group: "sim" },
  { id: "flex",       group: "sim" },
  { id: "mtb",        group: "omics" },
  { id: "rna",        group: "omics" },
  { id: "rnaPools",   group: "omics" },
  { id: "multiomics", group: "omics" },
  { id: "thermoCoh",  group: "omics" },
  { id: "coexpr",     group: "omics" },
];

const clamp1 = (x) => Math.max(-1, Math.min(1, x));

/**
 * Build pathway-level and global-level map overlays for predicted intracellular pool shifts
 * (MOMA-slack, Thermodynamic MDF, or Combined).
 */
export function buildPoolLayerData(model, groups, pools, extComp = "e", flux = null, vRef = null) {
  if (!model || !pools || pools.mode === "none") return null;
  const byBase = new Map(); // baseIdx -> { delta, dMdf, cMm, log2Dev, source, score, dir, name }

  // 1. Populate from full per-base MDF arrays first (background thermodynamic pressure)
  const mdfMap = new Map();
  if (pools.mdf?.byBase) {
    for (const [b, cMm, log2Dev] of pools.mdf.byBase) mdfMap.set(b, { cMm, log2Dev });
  }
  const mdfRefMap = new Map();
  if (pools.mdfRef?.byBase) {
    for (const [b, cMm, log2Dev] of pools.mdfRef.byBase) mdfRefMap.set(b, { cMm, log2Dev });
  }

  // Compute max |delta| for smooth normalization
  let maxDelta = 0;
  if (pools.moma?.rows?.length) {
    for (const r of pools.moma.rows) maxDelta = Math.max(maxDelta, Math.abs(r.delta || 0));
  }
  if (pools.moma?.byMet?.length) {
    for (const [, d] of pools.moma.byMet) maxDelta = Math.max(maxDelta, Math.abs(d || 0));
  }
  const normDelta = (d) => {
    if (!d || Math.abs(d) < 1e-6 || maxDelta <= 0) return 0;
    // Log-compressed magnitude so moderate shifts stay visible alongside huge bottlenecks
    const mag = Math.min(1, 0.32 + 0.68 * (Math.log10(1 + 9 * Math.abs(d) / maxDelta)));
    return Math.sign(d) * mag;
  };
  const normLog2 = (x) => (Math.abs(x) >= 0.35 ? clamp1(x / 3.0) : 0);

  if (pools.hasRef) {
    // Differential mode (B vs A): combined, moma, or mdfDiff
    const rows = pools.combined?.length
      ? pools.combined
      : pools.moma?.rows?.length
      ? pools.moma.rows.map((r) => ({ ...r, dMdf: 0, source: "moma", direction: Math.sign(r.delta) }))
      : (pools.mdfDiff || []).map((r) => ({ ...r, delta: 0, dMdf: r.dLog2, source: "mdf", direction: Math.sign(r.dLog2) }));

    for (const r of rows) {
      const sM = normDelta(r.delta || 0);
      const sT = normLog2(r.dMdf || 0);
      const score = r.source === "consensus"
        ? clamp1(Math.sign(sM || sT) * Math.max(Math.abs(sM), Math.abs(sT), 0.55))
        : (Math.abs(sM) > 0 ? sM : sT);
      if (!score) continue;
      const curMdf = mdfMap.get(r.base);
      byBase.set(r.base, {
        base: r.base,
        name: r.name || model.bases[r.base]?.n || "",
        delta: r.delta || 0,
        dMdf: r.dMdf || 0,
        cMm: curMdf ? curMdf.cMm : null,
        log2Dev: curMdf ? curMdf.log2Dev : null,
        source: r.source || "moma",
        score,
        dir: Math.sign(score),
      });
    }
    // Also include remaining MOMA per-metabolite shifts above threshold (even outside top-30 table)
    if (pools.moma?.byMet?.length) {
      for (const [mIdx, d] of pools.moma.byMet) {
        if (Math.abs(d) < 1e-5) continue;
        const met = model.mets[mIdx];
        if (!met || met.c === extComp) continue;
        const b = met.b;
        const ex = byBase.get(b);
        if (!ex) {
          const sM = normDelta(d);
          const curMdf = mdfMap.get(b), refMdf = mdfRefMap.get(b);
          const dMdf = (curMdf && refMdf) ? (curMdf.log2Dev - refMdf.log2Dev) : 0;
          const sT = normLog2(dMdf);
          const source = sT ? (Math.sign(sM) === Math.sign(sT) ? "consensus" : "mixed") : "moma";
          byBase.set(b, {
            base: b,
            name: model.bases[b]?.n || "",
            delta: d,
            dMdf,
            cMm: curMdf ? curMdf.cMm : null,
            log2Dev: curMdf ? curMdf.log2Dev : null,
            source,
            score: sM,
            dir: Math.sign(sM),
          });
        }
      }
    }
  } else if (pools.mdf?.ok) {
    // Single-condition Thermodynamic MDF mode
    for (const [b, { cMm, log2Dev }] of mdfMap) {
      const sc = normLog2(log2Dev);
      if (!sc) continue;
      byBase.set(b, {
        base: b,
        name: model.bases[b]?.n || "",
        delta: 0,
        dMdf: 0,
        cMm,
        log2Dev,
        source: "mdf",
        score: sc,
        dir: Math.sign(sc),
      });
    }
  }

  if (!byBase.size) return null;

  // Map to compartment-specific metabolites (prefer exact compartment MOMA delta when present)
  const exactDelta = new Map(pools.moma?.byMet || []);
  const scoreByMet = new Map();
  const srcByMet = new Map();
  const detailByMet = new Map();
  const rankedBases = [...byBase.values()].sort((a, b) =>
    (Number(b.source === "consensus") - Number(a.source === "consensus"))
    || (Math.abs(b.score) - Math.abs(a.score))
  );
  const topBaseSet = new Set(rankedBases.slice(0, 15).map((x) => x.base));
  const topMets = new Set();

  model.mets.forEach((m, i) => {
    if (m.c === extComp) return;
    const info = byBase.get(m.b);
    if (!info) return;
    const exD = exactDelta.get(i);
    const score = exD !== undefined && Math.abs(exD) >= 1e-5 ? normDelta(exD) : info.score;
    scoreByMet.set(i, score);
    srcByMet.set(i, info.source);
    detailByMet.set(i, exD !== undefined ? { ...info, delta: exD, score, dir: Math.sign(score) } : info);
    if (topBaseSet.has(m.b)) topMets.add(i);
  });

  // Helper: exclude exchange/demand (<=1 met) and pure cross-compartment transport (same base set on both sides)
  const isBoundaryRxn = (r) => {
    if (r.m.length <= 1) return true;
    const subB = new Set(), prodB = new Set();
    for (let k = 0; k < r.m.length; k++) {
      const b = model.mets[r.m[k]]?.b;
      if (b === undefined) continue;
      if (r.c[k] < 0) subB.add(b);
      else if (r.c[k] > 0) prodB.add(b);
    }
    if (!subB.size || subB.size !== prodB.size) return false;
    for (const b of subB) if (!prodB.has(b)) return false;
    return true;
  };

  const isTransportOrExchangeSub = (ss) => /\b(transport|exchange|sink|demand)\b/i.test(model.subsystems?.[ss] || "");
  const hasFlux = !!(flux || vRef);

  // Global pathway-group aggregation (skip transport/exchange and inactive reactions so dead/membrane bubbles stay neutral)
  const nG = groups?.n || 0;
  const scoreByG = new Float32Array(nG).fill(NaN);
  const srcByG = new Array(nG).fill(null);
  const topByG = Array.from({ length: nG }, () => []);
  if (nG && groups?.groupOf) {
    const seenByG = Array.from({ length: nG }, () => new Map()); // g -> Map<base, info>
    model.rxns.forEach((r, j) => {
      if (r.removed || isBoundaryRxn(r) || isTransportOrExchangeSub(r.ss)) return;
      if (hasFlux && Math.abs(flux?.[j] || 0) <= 1e-7 && Math.abs(vRef?.[j] || 0) <= 1e-7) return;
      const g = groups.groupOf[j];
      if (g < 0 || g >= nG) return;
      for (const mIdx of r.m) {
        const met = model.mets[mIdx];
        if (!met || met.c === extComp) continue;
        const info = byBase.get(met.b);
        if (info && !seenByG[g].has(met.b)) seenByG[g].set(met.b, info);
      }
    });
    for (let g = 0; g < nG; g++) {
      const list = [...seenByG[g].values()];
      if (!list.length) continue;
      list.sort((a, b) =>
        (Number(b.source === "consensus") - Number(a.source === "consensus"))
        || (Math.abs(b.score) - Math.abs(a.score))
      );
      // Dominant pool shift drives the bubble colour so key bottlenecks aren't washed out by averaging
      const lead = list[0];
      scoreByG[g] = lead.score;
      srcByG[g] = list.some((x) => x.source === "consensus") ? "consensus" : lead.source;
      topByG[g] = list.slice(0, 3).map((x) => ({
        base: x.base, name: x.name, dir: x.dir, source: x.source, score: x.score,
        delta: x.delta, dMdf: x.dMdf, cMm: x.cMm, log2Dev: x.log2Dev,
      }));
    }
  }

  return {
    hasRef: !!pools.hasRef,
    mode: pools.mode,
    sub: { scoreByMet, srcByMet, detailByMet, topMets },
    global: { scoreByG, srcByG, topByG },
  };
}

/**
 * Build pathway-level and global-level map overlays for RNA-seq predicted metabolite shifts
 * (from `predictTestableMetabolites`).
 */
export function buildRnaPoolsLayerData(model, groups, pred, extComp = "e") {
  if (!model || !pred?.metabolites?.length) return null;
  const byBase = new Map();
  let maxPush = 0;
  for (const it of pred.metabolites) maxPush = Math.max(maxPush, Math.abs(it.push || 0));
  if (maxPush <= 0) maxPush = 1;

  for (const it of pred.metabolites) {
    const score = clamp1((it.push || 0) / Math.max(2.0, maxPush * 0.8));
    if (Math.abs(score) < 0.05) continue;
    byBase.set(it.base, { ...it, score, dir: Math.sign(score) });
  }
  if (!byBase.size) return null;

  const scoreByMet = new Map();
  const pinchMets = new Set();
  const mediumMets = new Set();
  const detailByMet = new Map();
  const topBases = new Set(pred.metabolites.slice(0, 14).map((x) => x.base));
  const topMets = new Set();

  model.mets.forEach((m, i) => {
    if (m.c === extComp) return;
    const it = byBase.get(m.b);
    if (!it) return;
    scoreByMet.set(i, it.score);
    detailByMet.set(i, it);
    if (it.pinch) pinchMets.add(i);
    if (it.inMedium) mediumMets.add(i);
    if (topBases.has(m.b)) topMets.add(i);
  });

  const nG = groups?.n || 0;
  const scoreByG = new Float32Array(nG).fill(NaN);
  const pinchByG = new Uint8Array(nG);
  const topByG = Array.from({ length: nG }, () => []);
  if (nG && groups?.groupOf) {
    const seenByG = Array.from({ length: nG }, () => new Map());
    model.rxns.forEach((r, j) => {
      if (r.removed) return;
      const g = groups.groupOf[j];
      if (g < 0 || g >= nG) return;
      for (const mIdx of r.m) {
        const met = model.mets[mIdx];
        if (!met || met.c === extComp) continue;
        const it = byBase.get(met.b);
        if (it && !seenByG[g].has(met.b)) seenByG[g].set(met.b, it);
      }
    });
    for (let g = 0; g < nG; g++) {
      const list = [...seenByG[g].values()];
      if (!list.length) continue;
      list.sort((a, b) => (Number(b.pinch) - Number(a.pinch)) || (Math.abs(b.push) - Math.abs(a.push)));
      scoreByG[g] = list[0].score;
      if (list.some((x) => x.pinch)) pinchByG[g] = 1;
      topByG[g] = list.slice(0, 3).map((x) => ({ name: x.name, dir: x.dir, pinch: !!x.pinch, push: x.push }));
    }
  }

  return {
    sub: { scoreByMet, pinchMets, mediumMets, detailByMet, topMets },
    global: { scoreByG, pinchByG, topByG },
  };
}

/**
 * Build pathway-level and global-level map overlays for Multi-omics Concordance
 * (combining measured metabolomics + differential RNA-seq + RNA-vs-Mtb scorecard status).
 */
export function buildMultiomicsLayerData(model, groups, mtbSub, mtbGlobal, rnaSub, rnaGlobal, scorecard, extComp = "e") {
  if (!model || !mtbSub || !rnaSub) return null;
  const scByBase = new Map((scorecard?.rows || []).map((r) => [r.base, r]));
  const statusByMet = new Map();
  const detailByMet = new Map();
  const topMets = new Set();

  model.mets.forEach((m, i) => {
    if (m.c === extComp) return;
    const row = scByBase.get(m.b);
    if (!row) return;
    statusByMet.set(i, row.status);
    detailByMet.set(i, row);
    if (row.status === "contradicted" || row.status === "confirmed") topMets.add(i);
  });

  const nG = groups?.n || 0;
  const hasContra = new Uint8Array(nG);
  const hasConfirm = new Uint8Array(nG);
  const topByG = Array.from({ length: nG }, () => []);
  if (nG && groups?.groupOf) {
    const seenByG = Array.from({ length: nG }, () => new Map());
    model.rxns.forEach((r, j) => {
      if (r.removed) return;
      const g = groups.groupOf[j];
      if (g < 0 || g >= nG) return;
      for (const mIdx of r.m) {
        const met = model.mets[mIdx];
        if (!met || met.c === extComp) continue;
        const row = scByBase.get(met.b);
        if (row && row.status !== "unmeasured" && !seenByG[g].has(met.b)) seenByG[g].set(met.b, row);
      }
    });
    for (let g = 0; g < nG; g++) {
      const list = [...seenByG[g].values()];
      if (!list.length) continue;
      if (list.some((x) => x.status === "contradicted")) hasContra[g] = 1;
      if (list.some((x) => x.status === "confirmed")) hasConfirm[g] = 1;
      list.sort((a, b) => (Number(b.status === "contradicted") - Number(a.status === "contradicted")) || (Math.abs(b.obsFc || 0) - Math.abs(a.obsFc || 0)));
      topByG[g] = list.slice(0, 3).map((x) => ({ name: x.name, status: x.status, obsFc: x.obsFc, push: x.push }));
    }
  }

  return {
    sub: { mtb: mtbSub, rna: rnaSub, statusByMet, detailByMet, topMets },
    global: { mtb: mtbGlobal, rna: rnaGlobal, hasContra, hasConfirm, topByG },
    summary: scorecard || null,
  };
}

/**
 * Build pathway-level and global-level map overlays for Thermodynamic vs. FBA coherence
 * (from `thermoFluxCoherence`).
 */
export function buildThermoCohLayerData(model, groups, thermoCoh) {
  if (!model || !thermoCoh?.rows?.length) return null;
  const statusByRxn = new Map();
  const detailByRxn = new Map();
  for (const r of thermoCoh.rows) {
    statusByRxn.set(r.rxn, r.status);
    detailByRxn.set(r.rxn, r);
  }
  const rank = { reversalRisk: 3, opposes: 2, supports: 1 };
  const nG = groups?.n || 0;
  const statusByG = new Array(nG).fill(null);
  const countsByG = Array.from({ length: nG }, () => ({ rev: 0, opp: 0, sup: 0 }));
  if (nG && groups?.groupOf) {
    for (const r of thermoCoh.rows) {
      const g = groups.groupOf[r.rxn];
      if (g < 0 || g >= nG) continue;
      if (r.status === "reversalRisk") countsByG[g].rev++;
      else if (r.status === "opposes") countsByG[g].opp++;
      else if (r.status === "supports") countsByG[g].sup++;
      const cur = statusByG[g];
      if (!cur || rank[r.status] > rank[cur]) statusByG[g] = r.status;
    }
  }
  return {
    sub: { statusByRxn, detailByRxn },
    global: { statusByG, countsByG },
    counts: { nReversal: thermoCoh.nReversal || 0, nOpposes: thermoCoh.nOpposes || 0, nSupports: thermoCoh.nSupports || 0, total: thermoCoh.rows.length },
  };
}

/**
 * Co-expression neighbourhood layer (js/core/coexprop.js reactionPressure rows): each reaction coloured by the
 * GPR-weighted zEmp of its genes, i.e. whether its co-expression neighbourhood moved up or down in the user's table
 * beyond what is usual in that experiment.  Halo: reaction-level q < 0.05.  Dashed ring: `discordant` (its own genes
 * moved against their neighbourhood).  Pathway nodes take the median z of their reactions.
 */
export function buildCoexprLayerData(model, groups, rows) {
  if (!model || !rows?.length) return null;
  const zByRxn = new Map(), detailByRxn = new Map(), sigRxns = new Set(), discRxns = new Set();
  for (const r of rows) {
    if (!Number.isFinite(r.z)) continue;
    zByRxn.set(r.rxn, r.z); detailByRxn.set(r.rxn, r);
    if (r.q < 0.05) sigRxns.add(r.rxn);
    if (r.discordant) discRxns.add(r.rxn);
  }
  const nG = groups?.n || 0;
  const medZ = new Float64Array(nG).fill(NaN), count = new Int32Array(nG), nSig = new Int32Array(nG), nDisc = new Int32Array(nG);
  if (nG && groups?.groupOf) {
    const buckets = Array.from({ length: nG }, () => []);
    for (const [j, z] of zByRxn) {
      const g = groups.groupOf[j];
      if (g < 0 || g >= nG) continue;
      buckets[g].push(z);
      if (sigRxns.has(j)) nSig[g]++;
      if (discRxns.has(j)) nDisc[g]++;
    }
    for (let g = 0; g < nG; g++) {
      const a = buckets[g].sort((x, y) => x - y);
      if (!a.length) continue;
      const m = a.length >> 1;
      medZ[g] = a.length % 2 ? a[m] : 0.5 * (a[m - 1] + a[m]);
      count[g] = a.length;
    }
  }
  return {
    sub: { zByRxn, detailByRxn, sigRxns, discRxns },
    global: { medZ, count, nSig, nDisc },
    counts: { n: zByRxn.size, nSig: sigRxns.size, nDisc: discRxns.size },
  };
}

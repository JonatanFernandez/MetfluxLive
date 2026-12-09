// Ad-hoc left-to-right bipartite DAG scene builder for perturbation compensation &
// flux-change explanation ("How did the cell compensate?" / "Why did reaction X change?").
// Pure ES module (no DOM): returns `{ scene, rxnNodeIdx }`.

/**
 * Build a MapView-compatible scene laying out the discovered dv-subgraph left-to-right:
 * blocked/source reactions on the left -> bridging metabolites -> compensating reactions ->
 * private cofactor shuttles -> cofactor recyclers on the right.
 */
export function buildRerouteScene({ model, index }, result, opts = {}) {
  if (!result?.rxns?.length) return { scene: null, rxnNodeIdx: new Map() };

  const rxnSet = new Set(result.rxns.map((r) => r.j));
  const hopByRxn = new Map(result.rxns.map((r) => [r.j, r.hop]));
  const roleByRxn = new Map(result.rxns.map((r) => [r.j, r.role]));
  const metMeta = new Map(result.mets.map((m) => [m.m, m]));

  // Include all bridging metabolites; if a blocked reaction has no bridging metabolites
  // (isolatedDrop / noDirectBridge single node), attach up to 4 non-currency substrates/products for context.
  const metIds = new Set(result.mets.map((m) => m.m));
  if (!metIds.size) {
    const cur = index?.currency;
    for (const rInfo of result.rxns) {
      const r = model.rxns[rInfo.j];
      let added = 0;
      for (let q = 0; q < r.m.length && added < 4; q++) {
        const m = r.m[q];
        if (cur?.[model.mets[m].b]) continue;
        metIds.add(m);
        metMeta.set(m, { m, base: model.mets[m].b, name: model.bases[model.mets[m].b].n, comp: model.mets[m].c, kind: "main" });
        added++;
      }
    }
  }

  // Compute column index for every node.
  // In standard mode: even columns = reactions at 2*hop, odd columns = bridging mets.
  // In adaptive mode (`opts.adaptiveCenter`): pin the chosen reaction/metabolite at column 0 (0, 0)
  // and fan upstream nodes left (negative columns) and downstream/compensating nodes right (positive columns),
  // preserving 100 % of `result.rxns` and `result.mets`.
  const colOf = new Map(); // key "r:<j>" | "m:<m>" -> float column
  const adjKey = new Map(); // bipartite adjacency for barycenter ordering
  const addAdj = (a, b) => {
    if (!adjKey.has(a)) adjKey.set(a, new Set());
    if (!adjKey.has(b)) adjKey.set(b, new Set());
    adjKey.get(a).add(b);
    adjKey.get(b).add(a);
  };

  // Track which reactions touch each included metabolite (using actual model stoichiometry).
  const rxnsTouchingMet = new Map();
  for (const m of metIds) rxnsTouchingMet.set(m, []);
  for (const rInfo of result.rxns) {
    const r = model.rxns[rInfo.j];
    for (let q = 0; q < r.m.length; q++) {
      const m = r.m[q];
      if (!metIds.has(m)) continue;
      rxnsTouchingMet.get(m).push({ j: rInfo.j, c: r.c[q] });
      addAdj(`r:${rInfo.j}`, `m:${m}`);
    }
  }

  const ac = opts?.adaptiveCenter || null;
  const centerKey = ac && (ac.type === "rxn" ? (rxnSet.has(ac.ref) ? `r:${ac.ref}` : null) : (metIds.has(ac.ref) ? `m:${ac.ref}` : null));
  const rxnInfoByJ = new Map(result.rxns.map((x) => [x.j, x]));

  if (centerKey) {
    // Adaptive centered layout: BFS from centerKey, assigning upstream neighbors left (-1) and downstream right (+1).
    const dist = new Map([[centerKey, 0]]);
    const side = new Map([[centerKey, 0]]);
    const queue = [centerKey];
    const dirSign = (j) => {
      const info = rxnInfoByJ.get(j);
      if (!info) return 1;
      const v = Math.abs(info.vCur) > 1e-9 ? info.vCur : info.vRef;
      return v < -1e-9 ? -1 : 1;
    };
    while (queue.length) {
      const u = queue.shift();
      const du = dist.get(u);
      for (const nb of (adjKey.get(u) || [])) {
        if (dist.has(nb)) continue;
        dist.set(nb, du + 1);
        let s = side.get(u);
        if (du === 0) {
          if (ac.type === "rxn") {
            const j = ac.ref, m = +nb.slice(2), r = model.rxns[j];
            const qi = r.m.indexOf(m);
            const eff = (qi >= 0 ? r.c[qi] : 1) * dirSign(j);
            s = eff < 0 ? -1 : 1;
          } else {
            const m = ac.ref, j = +nb.slice(2), r = model.rxns[j];
            const qi = r.m.indexOf(m);
            const eff = (qi >= 0 ? r.c[qi] : 1) * dirSign(j);
            s = eff > 0 ? -1 : 1; // producers on the left, consumers on the right
          }
        }
        side.set(nb, s || 1);
        queue.push(nb);
      }
    }
    const maxDist = Math.max(1, ...dist.values());
    for (const rInfo of result.rxns) {
      const k = `r:${rInfo.j}`;
      colOf.set(k, dist.has(k) ? side.get(k) * dist.get(k) : maxDist + 1);
    }
    for (const m of metIds) {
      const k = `m:${m}`;
      colOf.set(k, dist.has(k) ? side.get(k) * dist.get(k) : maxDist + 1);
    }
  } else {
    for (const rInfo of result.rxns) colOf.set(`r:${rInfo.j}`, 2 * rInfo.hop);
    for (const [m, list] of rxnsTouchingMet) {
      if (!list.length) { colOf.set(`m:${m}`, 1); continue; }
      const hops = list.map((x) => hopByRxn.get(x.j) ?? 0);
      const minH = Math.min(...hops), maxH = Math.max(...hops);
      if (minH !== maxH) {
        colOf.set(`m:${m}`, minH + maxH); // exact midpoint column between 2*minH and 2*maxH
      } else {
        // Same hop: place substrates slightly left, products slightly right of that hop column
        const avgSign = list.reduce((s, x) => s + Math.sign(x.c), 0);
        colOf.set(`m:${m}`, 2 * minH + (avgSign < 0 ? -0.9 : 0.9));
      }
    }
  }

  // Group nodes into ordered columns for vertical barycenter untangling.
  const colBuckets = new Map();
  for (const [k, c] of colOf) {
    const ck = Math.round(c * 10);
    if (!colBuckets.has(ck)) colBuckets.set(ck, { c, keys: [] });
    colBuckets.get(ck).keys.push(k);
  }
  const cols = [...colBuckets.values()].sort((a, b) => a.c - b.c);

  const DY = 2.75;
  const DX = 3.6;
  const yPos = new Map();

  // Initial vertical seed: order reactions by |dv| descending so dominant branch sits near top/center.
  const magOfKey = (k) => {
    if (k.startsWith("r:")) {
      const j = +k.slice(2);
      const info = result.rxns.find((x) => x.j === j);
      return info ? Math.abs(info.dv) : 0;
    }
    return 0;
  };
  const placeCol = (keys, scoreFn) => {
    keys.sort((a, b) => scoreFn(a) - scoreFn(b));
    const mid = (keys.length - 1) / 2;
    keys.forEach((k, idx) => yPos.set(k, (idx - mid) * DY));
  };
  for (const col of cols) placeCol(col.keys, (k) => -magOfKey(k));

  // 4 left->right / right->left barycenter sweeps to eliminate edge crossings.
  for (let pass = 0; pass < 4; pass++) {
    for (let ci = 1; ci < cols.length; ci++) {
      const col = cols[ci];
      if (col.keys.length <= 1) continue;
      placeCol(col.keys, (k) => {
        const nbs = [...(adjKey.get(k) || [])].filter((nb) => colOf.get(nb) < col.c && yPos.has(nb));
        return nbs.length ? nbs.reduce((s, nb) => s + yPos.get(nb), 0) / nbs.length : yPos.get(k);
      });
    }
    for (let ci = cols.length - 2; ci >= 0; ci--) {
      const col = cols[ci];
      if (col.keys.length <= 1) continue;
      placeCol(col.keys, (k) => {
        const nbs = [...(adjKey.get(k) || [])].filter((nb) => colOf.get(nb) > col.c && yPos.has(nb));
        return nbs.length ? nbs.reduce((s, nb) => s + yPos.get(nb), 0) / nbs.length : yPos.get(k);
      });
    }
  }

  const minC = cols.length ? cols[0].c : 0;
  const maxC = cols.length ? cols[cols.length - 1].c : 0;
  const midC = centerKey ? 0 : (minC + maxC) / 2;
  const xOf = (c) => (c - midC) * DX;
  if (centerKey) yPos.set(centerKey, 0);

  // Check if multiple compartments appear for any metabolite base so we only show [c] when helpful.
  const compCountByBase = new Map();
  for (const m of metIds) {
    const b = model.mets[m].b;
    compCountByBase.set(b, (compCountByBase.get(b) || 0) + 1);
  }

  const nodes = [];
  const edges = [];
  const metNodeIdx = new Map();
  const rxnNodeIdx = new Map();

  // Add metabolite nodes
  for (const m of metIds) {
    const k = `m:${m}`;
    const met = model.mets[m];
    const info = metMeta.get(m);
    const showComp = (compCountByBase.get(met.b) || 0) > 1;
    const baseName = model.bases[met.b].n;
    const label = baseName + (showComp ? ` [${met.c}]` : "");
    const ni = nodes.length;
    nodes.push({
      type: 0,
      ref: m,
      x: xOf(colOf.get(k) ?? 0),
      y: yPos.get(k) ?? 0,
      label,
      comp: met.c,
      cofactor: info?.kind === "cofactor",
    });
    metNodeIdx.set(m, ni);
  }

  // Add reaction nodes
  for (const rInfo of result.rxns) {
    const j = rInfo.j;
    const k = `r:${j}`;
    const r = model.rxns[j];
    const shortName = r.n && r.n.length <= 28 ? r.n : r.id;
    const role = roleByRxn.get(j);
    const endpoint = role === "blocked" ? "from" : (result.mode === "reverse" && rInfo.isSeed ? "to" : undefined);
    const ri = nodes.length;
    nodes.push({
      type: 1,
      ref: j,
      x: xOf(colOf.get(k) ?? 0),
      y: yPos.get(k) ?? 0,
      label: shortName,
      endpoint,
      rerouteRole: role,
    });
    rxnNodeIdx.set(j, ri);
  }

  // Add stoichiometric edges between included reaction & metabolite nodes
  for (const rInfo of result.rxns) {
    const j = rInfo.j;
    const r = model.rxns[j];
    const ri = rxnNodeIdx.get(j);
    for (let q = 0; q < r.m.length; q++) {
      const m = r.m[q];
      const mi = metNodeIdx.get(m);
      if (mi === undefined) continue;
      edges.push({
        r: ri,
        m: mi,
        coef: r.c[q],
        cofactor: metMeta.get(m)?.kind === "cofactor",
      });
    }
  }

  return {
    scene: {
      kind: "sub",
      reroute: true,
      adaptive: !!centerKey,
      nodes,
      edges,
    },
    rxnNodeIdx,
  };
}

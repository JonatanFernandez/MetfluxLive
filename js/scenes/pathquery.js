// Ad-hoc left-to-right DAG scene builder for "From X to Z" metabolic path queries.
// Pure ES module (no DOM): returns `{ scene, pathNodeSets }`.

/**
 * Build a MapView-compatible scene laying out the union of discovered metabolic paths
 * left-to-right (origin X on the left, destination Z on the right, primary path straight
 * across the middle, alternative branches fanned cleanly above and below).
 */
export function buildPathQueryScene({ model, index, frame: f, showCo = false }, result) {
  if (!result?.paths?.length) return { scene: null, pathNodeSets: [] };
  const { paths, altByRxn, collapsedMets, query } = result;
  const noTransport = !!query.noTransport;
  const cur = index.currency;
  const fluxOf = (j) => (f?.v ? Math.abs(f.v[j]) : 0);

  // 1. Collect directed subgraph edges (u -> v via rxn) and logical metabolite nodes.
  const outAdj = new Map();
  const inAdj = new Map();
  const metNodes = new Set();
  const rxnEdges = new Map(); // rxn -> { u, v, transport, sm, pm }
  const srcSet = new Set();
  const dstSet = new Set();

  for (const p of paths) {
    srcSet.add(p.nodes[0]);
    dstSet.add(p.nodes[p.nodes.length - 1]);
    for (const u of p.nodes) metNodes.add(u);
    for (const e of p.edges) {
      if (!outAdj.has(e.u)) outAdj.set(e.u, new Set());
      outAdj.get(e.u).add(e.v);
      if (!inAdj.has(e.v)) inAdj.set(e.v, new Set());
      inAdj.get(e.v).add(e.u);
      if (!rxnEdges.has(e.rxn)) rxnEdges.set(e.rxn, e);
    }
  }

  // 2. Topological layer assignment for metabolites: origin at layer 0, destination on the far right.
  const layer = new Map();
  const q = [];
  for (const s of srcSet) { layer.set(s, 0); q.push(s); }
  while (q.length) {
    const u = q.shift();
    const lu = layer.get(u);
    for (const v of outAdj.get(u) || []) {
      if (!layer.has(v)) {
        layer.set(v, lu + 1);
        q.push(v);
      }
    }
  }
  let maxInter = 0;
  for (const [u, l] of layer) if (!dstSet.has(u) && l > maxInter) maxInter = l;
  for (const d of dstSet) layer.set(d, Math.max(layer.get(d) || 1, maxInter + 1));

  // 3. Assign initial Y priorities: route 0 stays on the centerline (y = 0); later routes alternate above/below.
  const firstRouteOfNode = new Map();
  paths.forEach((p, pi) => {
    for (const u of p.nodes) if (!firstRouteOfNode.has(u)) firstRouteOfNode.set(u, pi);
  });

  const byLayer = new Map();
  for (const u of metNodes) {
    const l = layer.get(u) ?? 0;
    if (!byLayer.has(l)) byLayer.set(l, []);
    byLayer.get(l).push(u);
  }
  const layerKeys = [...byLayer.keys()].sort((a, b) => a - b);

  // Seed order within each layer: route 0 first (centered), then alternating sides for parallel branches.
  const yPos = new Map();
  const DX = 5.4; // horizontal distance between consecutive metabolite layers
  const DY = 2.9; // vertical spacing between parallel branches

  const layoutCol = (items, keyScore) => {
    items.sort((a, b) => keyScore(a) - keyScore(b));
    // Place route-0 item near the middle when present.
    const n = items.length;
    const mid = (n - 1) / 2;
    items.forEach((u, idx) => yPos.set(u, (idx - mid) * DY));
  };

  for (const l of layerKeys) {
    const col = byLayer.get(l);
    // Alternate route indices so route 0 sits in the center: 0 -> 0, 1 -> +1, 2 -> -1, 3 -> +2, 4 -> -2 ...
    const sideRank = (u) => {
      const ri = firstRouteOfNode.get(u) ?? 99;
      if (ri === 0) return 0;
      return (ri % 2 === 1 ? 1 : -1) * Math.ceil(ri / 2);
    };
    layoutCol(col, sideRank);
  }

  // 3 barycenter passes left->right and right->left to untangle crossings.
  for (let pass = 0; pass < 3; pass++) {
    for (let li = 1; li < layerKeys.length; li++) {
      const col = byLayer.get(layerKeys[li]);
      if (col.length <= 1) continue;
      layoutCol(col, (u) => {
        const preds = [...(inAdj.get(u) || [])].filter((p) => yPos.has(p));
        return preds.length ? preds.reduce((s, p) => s + yPos.get(p), 0) / preds.length : yPos.get(u);
      });
    }
    for (let li = layerKeys.length - 2; li >= 0; li--) {
      const col = byLayer.get(layerKeys[li]);
      if (col.length <= 1) continue;
      layoutCol(col, (u) => {
        const succs = [...(outAdj.get(u) || [])].filter((v) => yPos.has(v));
        return succs.length ? succs.reduce((s, v) => s + yPos.get(v), 0) / succs.length : yPos.get(u);
      });
    }
  }

  // Re-center so the primary path's average Y is 0.
  const p0Y = paths[0].nodes.reduce((s, u) => s + (yPos.get(u) || 0), 0) / paths[0].nodes.length;
  for (const [u, y] of yPos) yPos.set(u, y - p0Y);

  // 4. Build scene nodes for backbone metabolites.
  const nodes = [];
  const edges = [];
  const metIdxOfLogical = new Map(); // logical node u -> scene node index
  const metIdxOfReal = new Map();    // real met index m -> scene node index

  const baseCompCount = new Map();
  if (!noTransport) {
    for (const m of metNodes) {
      const b = model.mets[m].b;
      baseCompCount.set(b, (baseCompCount.get(b) || 0) + 1);
    }
  }

  const maxLayer = layerKeys[layerKeys.length - 1] || 1;
  const xOfLayer = (l) => (l - maxLayer / 2) * DX;

  for (const u of metNodes) {
    let m, label, comp;
    if (noTransport) {
      const b = u;
      const mp = collapsedMets?.get(b);
      const list = mp ? [...mp.entries()].sort((a, b2) => b2[1] - a[1]) : [];
      m = list.length ? list[0][0] : (index.metsOfBase[b]?.find((x) => !model.mets[x].removed) ?? 0);
      const comps = [...new Set(list.map(([mi]) => model.mets[mi].c))];
      comp = model.mets[m]?.c || "c";
      label = model.bases[b].n + (comps.length > 1 ? ` [${comps.join(",")}]` : "");
    } else {
      m = u;
      const met = model.mets[m];
      comp = met.c;
      const showComp = (baseCompCount.get(met.b) || 0) > 1 || !!query.fromComp || !!query.toComp;
      label = model.bases[met.b].n + (showComp ? ` [${met.c}]` : "");
    }
    const ni = nodes.length;
    nodes.push({
      type: 0,
      ref: m,
      x: xOfLayer(layer.get(u) ?? 0),
      y: yPos.get(u) || 0,
      label,
      comp,
      endpoint: srcSet.has(u) ? "from" : dstSet.has(u) ? "to" : undefined,
    });
    metIdxOfLogical.set(u, ni);
    metIdxOfReal.set(m, ni);
    if (noTransport) {
      for (const mi of collapsedMets?.get(u)?.keys() || []) metIdxOfReal.set(mi, ni);
    }
  }

  // 5. Place backbone reactions at midpoints between their (u -> v) metabolites, resolving overlaps.
  const rxnIdxOf = new Map();
  const rxnList = [...rxnEdges.entries()];
  // Group reactions sharing the same horizontal slot to spread vertically if needed.
  for (const [j, e] of rxnList) {
    const r = model.rxns[j];
    const ui = metIdxOfLogical.get(e.u), vi = metIdxOfLogical.get(e.v);
    const nu = nodes[ui], nv = nodes[vi];
    const span = Math.abs((layer.get(e.v) ?? 0) - (layer.get(e.u) ?? 0));
    let rx = (nu.x + nv.x) / 2;
    let ry = (nu.y + nv.y) / 2;
    // Slight arc offset for long skip-edges so they don't sit directly on intermediate nodes.
    if (span >= 2) {
      const sign = ry >= 0 ? 1 : -1;
      ry += sign * 1.15;
    }
    // Nudge if colliding with any existing node.
    for (let tries = 0; tries < 10; tries++) {
      const hit = nodes.some((o) => Math.hypot(o.x - rx, o.y - ry) < 1.35);
      if (!hit) break;
      ry += (tries % 2 === 0 ? 1 : -1) * (0.95 + 0.35 * Math.floor(tries / 2));
    }
    const ri = nodes.length;
    const alts = altByRxn?.get(j);
    const shortLabel = r.n && r.n.length <= 26 ? r.n : r.id;
    nodes.push({
      type: 1,
      ref: j,
      x: rx,
      y: ry,
      label: alts?.length > 1 ? `${shortLabel} (+${alts.length - 1})` : shortLabel,
      transport: !!e.transport,
      altTrans: alts?.length > 1 ? alts : undefined,
    });
    rxnIdxOf.set(j, ri);

    // Connect all real reactants of `j` that are mapped into backbone nodes, guaranteeing u -> j -> v.
    const addedPairs = new Set();
    const linkMet = (miScene, coef) => {
      if (miScene === undefined || addedPairs.has(miScene)) return;
      addedPairs.add(miScene);
      edges.push({ r: ri, m: miScene, coef });
    };
    const vRaw = f?.v ? f.v[j] : 0;
    const fwd = Math.abs(vRaw) > 1e-9 ? vRaw > 0 : (r.ub > 1e-9);
    // Find exact stoichiometric coefficients for sm and pm; fall back to -1 / +1 aligned with direction.
    const qSm = r.m.indexOf(e.sm), qPm = r.m.indexOf(e.pm);
    linkMet(ui, qSm >= 0 ? r.c[qSm] : (fwd ? -1 : 1));
    linkMet(vi, qPm >= 0 ? r.c[qPm] : (fwd ? 1 : -1));
    // Also link any other backbone metabolite participated in by this reaction.
    r.m.forEach((m, q) => {
      const target = noTransport ? metIdxOfLogical.get(model.mets[m].b) : metIdxOfReal.get(m);
      if (target !== undefined) linkMet(target, r.c[q]);
    });
  }

  // 6. Optional co-reactants (non-currency substrates/products attached to subgraph reactions).
  if (showCo) {
    const coAt = new Map(); // met m -> scene index
    for (const [j, e] of rxnList) {
      const r = model.rxns[j], ri = rxnIdxOf.get(j), nr = nodes[ri];
      const vRaw = f?.v ? f.v[j] : 0;
      const fwd = Math.abs(vRaw) > 1e-9 ? vRaw > 0 : (r.ub > 1e-9);
      let kSub = 0, kProd = 0;
      for (let q = 0; q < r.m.length; q++) {
        const m = r.m[q], b = model.mets[m].b;
        if (cur[b]) continue;
        if (noTransport ? metIdxOfLogical.has(b) : metIdxOfReal.has(m)) continue;
        const isSub = (r.c[q] < 0) === fwd;
        if ((isSub ? kSub : kProd) >= 2) continue; // cap to keep map clean
        let ci = coAt.get(m);
        if (ci === undefined) {
          const slot = isSub ? kSub++ : kProd++;
          const dirY = (nr.y >= 0 ? 1 : -1) * (slot % 2 === 0 ? 1 : -1);
          let cx = nr.x + (isSub ? -0.9 : 0.9);
          let cy = nr.y + dirY * (1.7 + 0.7 * slot);
          for (let tries = 0; tries < 8; tries++) {
            if (!nodes.some((o) => Math.hypot(o.x - cx, o.y - cy) < 1.25)) break;
            cy += dirY * 0.9;
          }
          ci = nodes.length;
          nodes.push({
            type: 0,
            ref: m,
            x: cx,
            y: cy,
            label: model.bases[b].n,
            comp: model.mets[m].c,
            co: true,
          });
          coAt.set(m, ci);
        }
        edges.push({ r: ri, m: ci, coef: r.c[q] });
      }
    }
  }

  // 7. Build per-route scene node index sets for instant hover highlighting from the sidebar.
  const pathNodeSets = paths.map((p) => {
    const s = new Set();
    for (const u of p.nodes) { const ni = metIdxOfLogical.get(u); if (ni !== undefined) s.add(ni); }
    for (const j of p.rxns) { const ri = rxnIdxOf.get(j); if (ri !== undefined) s.add(ri); }
    return s;
  });

  // Ensure scene is marked as a pathway-level scene ("sub") so MapView renders flows, particles,
  // tracer colours, RNA-seq, regulon marks, and SVG export identically to regular pathways.
  const scene = {
    kind: "sub",
    ss: -1,
    pathQuery: true,
    nodes,
    edges,
  };

  return { scene, pathNodeSets };
}

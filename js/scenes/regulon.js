// Focused scene builders: ad-hoc contiguous regulon routes (BFS left-to-right layout)
// and single-metabolite / single-reaction radial focus neighbourhoods.

/**
 * Build a directional ad-hoc pathway scene for a TF regulon (or one of its contiguous routes).
 * Pure function: returns `{ scene, routes, scattered, routeIdx }`.
 */
export function buildRegulonScene({ model, index, frame: f, rnaFc, regulonRoutes }, rxns, limit = 16, routeIdx = 0) {
  const cur = index.currency;
  const fluxOf = (j) => (f?.v ? Math.abs(f.v[j]) : 0);
  const mrnaOf = (j) => (rnaFc && rnaFc.has(j) ? Math.abs(rnaFc.get(j)) : 0);

  const active = [...rxns].filter((j) => fluxOf(j) > 1e-9 || mrnaOf(j) >= 0.5);
  const pool = active.length >= 2 ? active : [...rxns];
  const { routes, scattered } = regulonRoutes(pool, model, cur, 2);

  const rankedRoutes = routes
    .map((rt) => ({
      rt,
      score: rt.reduce((s, j) => s + (fluxOf(j) > 1e-9 ? 2 + Math.log10(1 + fluxOf(j)) : 0) + mrnaOf(j), 0),
    }))
    .sort((a, b) => (b.score - a.score) || (b.rt.length - a.rt.length))
    .map((x) => x.rt);

  const sortedScattered = scattered.slice().sort((a, b) => (fluxOf(b) - fluxOf(a)) || (mrnaOf(b) - mrnaOf(a)));

  let picked = [], isContiguous = false, chosenIdx = routeIdx;
  if (routeIdx === "given") {
    // the caller already ranked the reactions (co-expression view): keep its order, flux or not, laid out by BFS
    picked = [...rxns].slice(0, limit);
    isContiguous = true;
  } else if (routeIdx === "scattered") {
    picked = sortedScattered.slice(0, limit);
  } else if (typeof routeIdx === "number" && rankedRoutes[routeIdx]) {
    picked = rankedRoutes[routeIdx];
    isContiguous = true;
  } else if (rankedRoutes.length) {
    picked = rankedRoutes[0];
    isContiguous = true;
    chosenIdx = 0;
  } else {
    picked = (sortedScattered.length ? sortedScattered : pool.slice().sort((a, b) => (fluxOf(b) - fluxOf(a)) || (mrnaOf(b) - mrnaOf(a)))).slice(0, limit);
  }
  if (!picked.length) return { scene: null, routes: rankedRoutes, scattered: sortedScattered, routeIdx: chosenIdx };

  const pset = new Set(picked);
  const adj = new Map(picked.map((j) => [j, new Set()]));
  const byMet = new Map();
  for (const j of picked) {
    for (const m of model.rxns[j].m) {
      if (cur[model.mets[m].b]) continue;
      if (!byMet.has(m)) byMet.set(m, []);
      byMet.get(m).push(j);
    }
  }
  for (const js of byMet.values()) {
    for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) {
      adj.get(js[a]).add(js[b]); adj.get(js[b]).add(js[a]);
    }
  }

  const layerOf = new Map();
  const ordered = [];
  const start = [...picked].sort((a, b) => (adj.get(a).size - adj.get(b).size) || (fluxOf(b) - fluxOf(a)) || (mrnaOf(b) - mrnaOf(a)))[0];
  const q = [start];
  layerOf.set(start, 0);
  while (q.length && ordered.length < limit) {
    const u = q.shift();
    ordered.push(u);
    const l = layerOf.get(u);
    const nexts = [...adj.get(u)].filter((w) => pset.has(w) && !layerOf.has(w)).sort((a, b) => (fluxOf(b) - fluxOf(a)) || (mrnaOf(b) - mrnaOf(a)));
    for (const w of nexts) { layerOf.set(w, l + 1); q.push(w); }
  }
  for (const j of picked) {
    if (ordered.length >= limit) break;
    if (!layerOf.has(j)) { layerOf.set(j, 0); ordered.push(j); }
  }
  picked = ordered;

  const nodes = [], edges = [], metAt = new Map(), rxnAt = new Map();
  const seen = new Map();
  for (const j of picked) for (const m of model.rxns[j].m) if (!cur[model.mets[m].b]) seen.set(model.mets[m].b, (seen.get(model.mets[m].b) || 0) + 1);

  if (isContiguous && picked.length >= 2) {
    // Seed reactions from BFS layers, fanning wide hub layers (> 4 nodes) in 2D arcs instead of
    // tall vertical towers (e.g. NFYA / E2F1 / HIF1A), then refine with a fast bipartite force pass.
    const byLayer = new Map();
    for (const j of picked) {
      const l = layerOf.get(j) || 0;
      if (!byLayer.has(l)) byLayer.set(l, []);
      byLayer.get(l).push(j);
    }
    const layers = [...byLayer.keys()].sort((a, b) => a - b);
    const DX = 4.2, DY = 2.8;
    const midL = (layers.length - 1) / 2;
    layers.forEach((l, li) => {
      const col = byLayer.get(l);
      const baseX = (li - midL) * DX;
      if (col.length <= 4) {
        const midR = (col.length - 1) / 2;
        col.forEach((j, ri) => {
          const r = model.rxns[j];
          rxnAt.set(j, nodes.length);
          nodes.push({ type: 1, ref: j, x: baseX, y: (ri - midR) * DY, _layer: li, label: r.n && r.n.length <= 26 ? r.n : r.id });
        });
      } else {
        const radius = Math.max(3.6, col.length * 0.48);
        const span = Math.min(Math.PI * 1.55, Math.PI * 0.75 + col.length * 0.08);
        const cx = baseX - radius * 0.35;
        col.forEach((j, ri) => {
          const u = col.length === 1 ? 0.5 : ri / (col.length - 1);
          const a = -span / 2 + u * span;
          const r = model.rxns[j];
          rxnAt.set(j, nodes.length);
          nodes.push({ type: 1, ref: j, x: cx + radius * Math.cos(a), y: radius * Math.sin(a), _layer: li, label: r.n && r.n.length <= 26 ? r.n : r.id });
        });
      }
    });

    const users = new Map();
    for (const j of picked) for (const m of model.rxns[j].m) {
      if (cur[model.mets[m].b]) continue;
      if (!users.has(m)) users.set(m, []);
      users.get(m).push(j);
    }
    const privSlot = new Map();
    const pairSlot = new Map();
    for (const [m, js] of users) {
      let x = 0, y = 0;
      if (js.length === 1) {
        const j = js[0], rn = nodes[rxnAt.get(j)];
        const r = model.rxns[j], coef = r.c[r.m.indexOf(m)] || 0, v = f?.v ? f.v[j] : 0;
        const isProd = v < -1e-9 ? coef < 0 : coef > 0;
        const k = (privSlot.get(j) || 0);
        privSlot.set(j, k + 1);
        const ang = (isProd ? 0 : Math.PI) + ((k % 2 ? 1 : -1) * (0.45 + Math.floor(k / 2) * 0.42));
        x = rn.x + 2.0 * Math.cos(ang);
        y = rn.y + 2.0 * Math.sin(ang);
      } else {
        for (const j of js) { const rn = nodes[rxnAt.get(j)]; x += rn.x; y += rn.y; }
        x /= js.length; y /= js.length;
        const pk = js.slice().sort((a, b) => a - b).join(",");
        const k = pairSlot.get(pk) || 0;
        pairSlot.set(pk, k + 1);
        if (k > 0) y += (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.3;
      }
      const met = model.mets[m];
      metAt.set(m, nodes.length);
      nodes.push({ type: 0, ref: m, x, y, label: model.bases[met.b].n + (seen.get(met.b) > 1 ? ` [${met.c}]` : ""), comp: met.c });
    }

    for (const j of picked) {
      const r = model.rxns[j], ri = rxnAt.get(j);
      r.m.forEach((m, q) => { if (metAt.has(m)) edges.push({ r: ri, m: metAt.get(m), coef: r.c[q] }); });
    }

    // Bipartite force-directed refinement (70 iterations, < 1 ms): pulls connected pairs to ~2.25 units,
    // eliminates all node stacking (0 overlaps), and keeps a balanced horizontal aspect ratio.
    const nCnt = nodes.length;
    const deg = new Int32Array(nCnt);
    for (const e of edges) { deg[e.r]++; deg[e.m]++; }
    const fx = new Float64Array(nCnt), fy = new Float64Array(nCnt);
    const L_EDGE = 2.25;
    for (let it = 0; it < 70; it++) {
      fx.fill(0); fy.fill(0);
      const cool = it < 50 ? 1 : 0.45;
      for (let i = 0; i < nCnt; i++) {
        const a = nodes[i];
        for (let k = i + 1; k < nCnt; k++) {
          const b = nodes[k];
          let dx = b.x - a.x, dy = b.y - a.y;
          let d2 = dx * dx + dy * dy;
          const minD = (a.type === 1 && b.type === 1) ? 2.6 : (a.type === 0 && b.type === 0) ? 1.85 : 1.7;
          if (d2 < 1e-6) {
            const ang = ((i * 53 + k * 29) % 360) * 0.01745;
            dx = Math.cos(ang) * 0.1; dy = Math.sin(ang) * 0.1; d2 = 0.01;
          }
          const d = Math.sqrt(d2);
          if (d < 5.5) {
            const rep = (d < minD ? (minD - d) * 0.55 + 0.35 : 0.45 / (d2 + 0.4)) * cool;
            const ux = (dx / d) * rep, uy = (dy / d) * rep;
            fx[i] -= ux; fy[i] -= uy;
            fx[k] += ux; fy[k] += uy;
          }
        }
      }
      if (it < 60) {
        for (const e of edges) {
          const a = nodes[e.r], b = nodes[e.m];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
          const want = deg[e.m] > 4 ? L_EDGE * 1.25 : L_EDGE;
          const pull = (d - want) * 0.14 * cool;
          const ux = (dx / d) * pull, uy = (dy / d) * pull;
          const wm = deg[e.m] === 1 ? 0.72 : 0.45;
          fx[e.r] += ux * (1 - wm); fy[e.r] += uy * (1 - wm);
          fx[e.m] -= ux * wm; fy[e.m] -= uy * wm;
        }
      }
      if (it < 35 && layers.length >= 2) {
        const maxCol = Math.max(...layers.map((l) => byLayer.get(l).length));
        const bias = maxCol <= 5 ? 0.05 : 0.012;
        for (let i = 0; i < nCnt; i++) {
          const n = nodes[i];
          if (n.type === 1 && n._layer !== undefined) {
            const targetX = (n._layer - midL) * DX;
            fx[i] += (targetX - n.x) * bias;
          }
        }
      }
      for (let i = 0; i < nCnt; i++) {
        fy[i] -= nodes[i].y * 0.015 * cool;
        fx[i] -= nodes[i].x * 0.006 * cool;
        nodes[i].x += Math.max(-0.75, Math.min(0.75, fx[i]));
        nodes[i].y += Math.max(-0.75, Math.min(0.75, fy[i]));
      }
    }
    let mx = 0, my = 0;
    for (const n of nodes) { mx += n.x; my += n.y; delete n._layer; }
    mx /= nCnt; my /= nCnt;
    for (const n of nodes) { n.x -= mx; n.y -= my; }
  } else {
    const R = 6.5;
    picked.forEach((j, k) => {
      const a = (k / picked.length) * 6.283 - Math.PI / 2;
      const r = model.rxns[j];
      rxnAt.set(j, nodes.length);
      nodes.push({ type: 1, ref: j, x: R * Math.cos(a), y: R * Math.sin(a), label: r.n && r.n.length <= 26 ? r.n : r.id });
    });
    const users = new Map();
    for (const j of picked) for (const m of model.rxns[j].m) {
      if (cur[model.mets[m].b]) continue;
      if (!users.has(m)) users.set(m, []);
      users.get(m).push(j);
    }
    for (const [m, js] of users) {
      let x = 0, y = 0;
      for (const j of js) { const n = nodes[rxnAt.get(j)]; x += n.x; y += n.y; }
      x /= js.length; y /= js.length;
      if (js.length === 1) { x *= 1.42; y *= 1.42; }
      else { const pull = Math.min(1, 2 / js.length); x *= pull; y *= pull; }
      const met = model.mets[m];
      metAt.set(m, nodes.length);
      nodes.push({ type: 0, ref: m, x, y, label: model.bases[met.b].n + (seen.get(met.b) > 1 ? ` [${met.c}]` : ""), comp: met.c });
    }
  }

  if (!edges.length) {
    for (const j of picked) {
      const r = model.rxns[j], ri = rxnAt.get(j);
      r.m.forEach((m, q) => { if (metAt.has(m)) edges.push({ r: ri, m: metAt.get(m), coef: r.c[q] }); });
    }
  }
  return {
    scene: { kind: "sub", ss: -1, focus: true, regulon: true, nodes, edges },
    routes: rankedRoutes,
    scattered: sortedScattered,
    routeIdx: chosenIdx,
  };
}

/** Build a radial 2-hop focus scene centred on one metabolite (`center.type === "met"`) or reaction. */
export function buildFocusScene({ model, index, frame: f }, center) {
  const cur = index.currency;
  const nodes = [], edges = [], metAt = new Map(), rxnAt = new Map();
  const metLabel = (m) => model.bases[model.mets[m].b].n + ` [${model.mets[m].c}]`;
  const addMet = (m, x, y) => { if (metAt.has(m)) return metAt.get(m); metAt.set(m, nodes.length); nodes.push({ type: 0, ref: m, x, y, label: metLabel(m), comp: model.mets[m].c }); return nodes.length - 1; };
  const addRxn = (j, x, y) => { if (rxnAt.has(j)) return rxnAt.get(j); rxnAt.set(j, nodes.length); const r = model.rxns[j]; nodes.push({ type: 1, ref: j, x, y, label: r.n.length <= 26 ? r.n : r.id }); return nodes.length - 1; };
  const rxnsOf = (m) => { const out = []; for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) { const j = index.rxnList[p]; if (!model.rxns[j].removed) out.push({ j, coef: index.rxnCoef[p], x: f ? f.v[j] * index.rxnCoef[p] : 0, xRef: f?.ref ? f.ref.v[j] * index.rxnCoef[p] : 0 }); } return out; };
  const fan = (items, center0, R, step) => items.map((it, k) => { const a = center0 + (k - (items.length - 1) / 2) * step; return { ...it, x: R * Math.cos(a), y: R * Math.sin(a), a }; });
  if (center.type === "met") {
    const m = center.ref, ci = addMet(m, 0, 0);
    const all = rxnsOf(m).sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
    const prod = all.filter((r) => r.x > 1e-9).slice(0, 12), cons = all.filter((r) => r.x < -1e-9).slice(0, 12), idle = all.filter((r) => Math.abs(r.x) <= 1e-9).slice(0, 8);
    const R1 = 3.2, step = 0.32;
    for (const g of [fan(prod, Math.PI, R1, step), fan(cons, 0, R1, step), fan(idle, Math.PI / 2, R1 + 0.8, step)]) for (const it of g) {
      const ri = addRxn(it.j, it.x, it.y);
      edges.push({ r: ri, m: ci, coef: it.coef });
      const r = model.rxns[it.j], others = r.m.map((mm, q) => [mm, r.c[q]]).filter(([mm]) => mm !== m && !cur[model.mets[mm].b]);
      others.forEach(([mm, cc], k) => {
        const a = it.a + (k - (others.length - 1) / 2) * 0.11, R2 = R1 + 3;
        const mi = addMet(mm, R2 * Math.cos(a), R2 * Math.sin(a));
        edges.push({ r: ri, m: mi, coef: cc });
      });
    }
  } else {
    const j = center.ref, r = model.rxns[j], ri = addRxn(j, 0, 0), v = f ? f.v[j] : 0, dir = v < 0 ? -1 : 1;
    const mets = r.m.map((mm, q) => ({ m: mm, coef: r.c[q] })).filter((x) => !cur[model.mets[x.m].b]);
    const subs = mets.filter((x) => x.coef * dir < 0), prods = mets.filter((x) => x.coef * dir > 0), R1 = 3, step = 0.45;
    for (const g of [fan(subs, Math.PI, R1, step), fan(prods, 0, R1, step)]) for (const it of g) {
      const mi = addMet(it.m, it.x, it.y);
      edges.push({ r: ri, m: mi, coef: it.coef });
      const near = rxnsOf(it.m).filter((x) => x.j !== j && Math.max(Math.abs(x.x), Math.abs(x.xRef)) > 1e-9).sort((a, b) => Math.max(Math.abs(b.x), Math.abs(b.xRef)) - Math.max(Math.abs(a.x), Math.abs(a.xRef))).slice(0, 5);
      near.forEach((nx, k) => {
        const a = it.a + (k - (near.length - 1) / 2) * 0.16, R2 = R1 + 3;
        const rj = addRxn(nx.j, R2 * Math.cos(a), R2 * Math.sin(a));
        edges.push({ r: rj, m: mi, coef: nx.coef });
      });
    }
  }
  return { kind: "sub", ss: -1, focus: true, nodes, edges };
}

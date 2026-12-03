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
  if (routeIdx === "scattered") {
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
    const byLayer = new Map();
    for (const j of picked) {
      const l = layerOf.get(j) || 0;
      if (!byLayer.has(l)) byLayer.set(l, []);
      byLayer.get(l).push(j);
    }
    const layers = [...byLayer.keys()].sort((a, b) => a - b);
    const DX = 4.6, DY = 3.2;
    const midL = (layers.length - 1) / 2;
    layers.forEach((l, li) => {
      const col = byLayer.get(l);
      const midR = (col.length - 1) / 2;
      col.forEach((j, ri) => {
        const r = model.rxns[j];
        rxnAt.set(j, nodes.length);
        nodes.push({ type: 1, ref: j, x: (li - midL) * DX, y: (ri - midR) * DY, label: r.n && r.n.length <= 26 ? r.n : r.id });
      });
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
        const side = k % 2 === 0 ? -1 : 1;
        const tier = Math.floor(k / 2);
        x = rn.x + (isProd ? 1.15 : -1.15);
        y = rn.y + side * (1.25 + tier * 0.85);
      } else {
        for (const j of js) { const rn = nodes[rxnAt.get(j)]; x += rn.x; y += rn.y; }
        x /= js.length; y /= js.length;
        const pk = js.slice().sort((a, b) => a - b).join(",");
        const k = pairSlot.get(pk) || 0;
        pairSlot.set(pk, k + 1);
        if (k > 0) y += (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.95;
      }
      const met = model.mets[m];
      metAt.set(m, nodes.length);
      nodes.push({ type: 0, ref: m, x, y, label: model.bases[met.b].n + (seen.get(met.b) > 1 ? ` [${met.c}]` : ""), comp: met.c });
    }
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

  for (const j of picked) {
    const r = model.rxns[j], ri = rxnAt.get(j);
    r.m.forEach((m, q) => { if (metAt.has(m)) edges.push({ r: ri, m: metAt.get(m), coef: r.c[q] }); });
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
  const rxnsOf = (m) => { const out = []; for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) { const j = index.rxnList[p]; if (!model.rxns[j].removed) out.push({ j, coef: index.rxnCoef[p], x: f ? f.v[j] * index.rxnCoef[p] : 0 }); } return out; };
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
      const near = rxnsOf(it.m).filter((x) => x.j !== j && Math.abs(x.x) > 1e-9).sort((a, b) => Math.abs(b.x) - Math.abs(a.x)).slice(0, 5);
      near.forEach((nx, k) => {
        const a = it.a + (k - (near.length - 1) / 2) * 0.16, R2 = R1 + 3;
        const rj = addRxn(nx.j, R2 * Math.cos(a), R2 * Math.sin(a));
        edges.push({ r: rj, m: mi, coef: nx.coef });
      });
    }
  }
  return { kind: "sub", ss: -1, focus: true, nodes, edges };
}

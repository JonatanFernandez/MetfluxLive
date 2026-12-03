// Membrane-aware pathway scene builders: merges compartment-split pathway families
// (e.g. Carnitine shuttle, Fatty acid oxidation, Bile acid biosynthesis) and draws
// the respiratory chain (Oxidative phosphorylation) across the inner mitochondrial membrane.

// "endoplasmic reticular" is how the Metabolic Atlas models actually spell it, and missing it dropped the
// largest part of the carnitine shuttle (131 reactions) out of the family.
export const COMP_TAG = /\s*\((cytosolic|mitochondrial|peroxisomal|lysosomal|nuclear|ER|endoplasmic reticul(?:um|ar)|golgi)\)/ig;
export const TAG_TO_COMP = {
  cytosolic: "c", mitochondrial: "m", peroxisomal: "x", lysosomal: "l", nuclear: "n",
  er: "r", "endoplasmic reticulum": "r", "endoplasmic reticular": "r", golgi: "g",
};

/** Subsystem families that differ only by a compartment tag, keyed by their shared base name. */
export function buildMembraneFamilies(model) {
  const out = new Map();
  (model.subsystems || []).forEach((name, ss) => {
    if (!name) return;
    const tags = [...name.matchAll(COMP_TAG)].map((m) => m[1].toLowerCase());
    if (!tags.length) return;
    const base = name.replace(COMP_TAG, "").trim();
    if (!out.has(base)) out.set(base, []);
    out.get(base).push({ ss, name, comp: TAG_TO_COMP[tags[tags.length - 1]] || "c" });
  });
  for (const [k, v] of out) if (v.length < 2) out.delete(k);     // one compartment is not a split
  return out;
}

/** The compartments a subsystem's own reactions use: all of them, and the organelles among them. */
export function compsUsedBySubsystem(model, index, ss, cache = null) {
  if (cache?.has(ss)) return cache.get(ss);
  const cur = index.currency, set = new Set();
  for (const r of model.rxns) {
    if (r.removed || r.ss !== ss) continue;
    let any = false;
    for (const m of r.m) if (!cur[model.mets[m].b]) { set.add(model.mets[m].c); any = true; }
    if (!any) for (const m of r.m) set.add(model.mets[m].c);
  }
  const all = [...set];
  const out = { all, orgs: all.filter((c) => c !== "c" && c !== "e") };
  if (cache) cache.set(ss, out);
  return out;
}

/** The membrane family a subsystem belongs to, or null when plain/transport/non-drawable. */
export function subsystemFamily(model, index, isDrawable, ss, famMap, compsCache = null) {
  const name = model.subsystems[ss];
  if (!name || !isDrawable(ss) || index.isTransportSub[ss]) return null;
  const base = name.replace(COMP_TAG, "").trim();
  const parts = famMap.get(base);
  if (parts && parts.some((p) => p.ss === ss)) return { base, parts };
  // Not split by name, but any drawable pathway whose reactions occupy an organelle benefits from
  // being drawn inside its real compartment(s).
  const { orgs } = compsUsedBySubsystem(model, index, ss, compsCache);
  if (!orgs.length) return null;
  return { base: model.subsystems[ss], parts: [{ ss, comp: orgs[0] }], solo: true };
}

// The respiratory chain, left to right along the inner membrane, in the order the electrons travel.
// Complex II neither spans the membrane nor pumps, which the shapes are meant to show.
export const ETC_COMPLEXES = [
  { shape: "cI",   x: -9.6, key: "etc.cI",   re: /NADH:ubiquinone oxidoreductase/i },
  { shape: "cII",  x: -5.1, key: "etc.cII",  re: /electron-transferring-flavoprotein dehydrogenase|succinate dehydrogenase/i },
  { shape: "cIII", x: -0.6, key: "etc.cIII", re: /ubiquinol:ferricytochrome-c oxidoreductase/i },
  { shape: "cIV",  x: 4,    key: "etc.cIV",  re: /ferrocytochrome-c:oxygen oxidoreductase|cytochrome c oxidase|CYOO/i },
  { shape: "cV",   x: 9.2,  key: "etc.cV",   re: /ATP phosphohydrolase|ATP synthase/i },
];

/**
 * Oxidative phosphorylation drawn the way it is taught: one membrane crossing the view, the intermembrane
 * space above it and the matrix below, and each complex as its own shape embedded in the membrane.
 * Returns null for anything that is not the respiratory chain.
 */
export function buildEtcScene({ model, index, frame: f, compColor, t }, ss) {
  const cur = index.currency;
  if (!/oxidative phosphoryl/i.test(model.subsystems[ss] || "")) return null;
  const own = [];
  model.rxns.forEach((r, j) => { if (!r.removed && r.ss === ss) own.push(j); });
  const of = new Map();
  for (const j of own) {
    const c = ETC_COMPLEXES.find((q) => q.re.test(`${model.rxns[j].n || ""} ${model.rxns[j].id}`));
    if (c) of.set(j, c);
  }
  if (!of.size) return null;

  const nodes = [], edges = [], at = new Map();
  const addRxn = (j, x, y) => {
    at.set("r" + j, nodes.length);
    const r = model.rxns[j];
    nodes.push({ type: 1, ref: j, x, y, label: r.n && r.n.length <= 30 ? r.n : r.id });
  };
  const byComplex = new Map();
  for (const [j, c] of of) { if (!byComplex.has(c.shape)) byComplex.set(c.shape, []); byComplex.get(c.shape).push(j); }
  for (const [shape, js] of byComplex) {
    const c = ETC_COMPLEXES.find((q) => q.shape === shape);
    js.sort((a, b) => Math.abs(f?.v?.[b] ?? 0) - Math.abs(f?.v?.[a] ?? 0));
    js.forEach((j, k) => addRxn(j, c.x + (k - (js.length - 1) / 2) * 1.15, 0));
  }
  const rest = own.filter((j) => !of.has(j));
  rest.forEach((j, k) => addRxn(j, -10.5 + (k * 21) / Math.max(1, rest.length - 1 || 1), 6.8));

  const keep = (m) => !cur[model.mets[m].b] || model.bases[model.mets[m].b].n === "H+";
  const users = new Map();
  for (const j of own) {
    if (!at.has("r" + j)) continue;
    for (const m of model.rxns[j].m) {
      if (!keep(m)) continue;
      if (!users.has(m)) users.set(m, []);
      users.get(m).push(j);
    }
  }
  const rowY = (c) => (c === "i" ? -2.9 : c === "m" ? 4 : 7.6);
  const placed = new Map();
  const put = (m, x, y0, tag) => {
    const met = model.mets[m], row = placed.get(y0) || [];
    let y = y0, tries = 0;
    while (row.some((q) => Math.abs(q.x - x) < 2.4 && Math.abs(q.y - y) < 1.05) && tries++ < 12) {
      y += y0 < 0 ? -1.2 : 1.2;
      if (tries % 3 === 0) { x += 1.4; y = y0; }
    }
    row.push({ x, y }); placed.set(y0, row);
    at.set(tag, nodes.length);
    nodes.push({ type: 0, ref: m, x, y, comp: met.c, label: model.bases[met.b].n + ` [${met.c}]` });
  };
  for (const [m, js] of [...users].sort((a, b) => b[1].length - a[1].length)) {
    const met = model.mets[m], y0 = rowY(met.c);
    if (model.bases[met.b].n === "H+" && js.length > 1) {
      js.forEach((j) => put(m, nodes[at.get("r" + j)].x + 0.55, y0, `m${m}@${j}`));
      continue;
    }
    put(m, js.reduce((t2, j) => t2 + nodes[at.get("r" + j)].x, 0) / js.length, y0, "m" + m);
  }
  for (const j of own) {
    const ri = at.get("r" + j);
    if (ri === undefined) continue;
    model.rxns[j].m.forEach((m, q) => {
      const mi = at.get(`m${m}@${j}`) ?? at.get("m" + m);
      if (mi !== undefined) edges.push({ r: ri, m: mi, coef: model.rxns[j].c[q] });
    });
  }

  const memCol = compColor("m"), imsCol = compColor("i") || compColor("m");
  const regions = [
    { loc: "etc:ims", label: t("etc.ims"), color: imsCol, x: 0, y: -2.2, rx: 13, ry: 2.2,
      labelOnly: true, lx: -11.9, ly: -4.4 },
    { loc: "etc:mat", label: t("etc.matrix"), color: memCol, x: 0, y: 3.4, rx: 13, ry: 3,
      labelOnly: true, lx: -11.9, ly: 5.1 },
    { loc: "etc:mem", label: t("etc.membrane"), color: memCol, shape: "band", faint: true,
      x: 0, y: 0, rx: 13.4, ry: 1.05, lx: 12.2, ly: 3.6 },
  ];
  for (const c of ETC_COMPLEXES) {
    if (!byComplex.has(c.shape)) continue;
    regions.push({ loc: "etc:" + c.shape, label: t(c.key), color: memCol, shape: c.shape,
      x: c.x, y: 0, rx: 1.3, ry: 3, lx: c.x, ly: -1.75 });
  }
  return { kind: "sub", ss: -1, focus: true, membrane: true, etc: true, nodes, edges, regions };
}

/**
 * One scene for a whole pathway family, with compartments drawn as membranes.
 * When cytosol is present, uses two disjoint half-planes (cytosol left, organelles stacked right)
 * so cytosolic metabolites and reactions never overlap any organelle.
 */
export function buildMembraneScene({ model, index, frame: f, compColor, locName }, base, parts) {
  const cur = index.currency;
  const partSs = new Set(parts.map((p) => p.ss));
  const inFamily = new Set();
  model.rxns.forEach((r, j) => { if (!r.removed && partSs.has(r.ss)) inFamily.add(j); });
  if (!inFamily.size) return null;

  const compsCache = new Map();
  const compsOf = (j) => {
    let set = compsCache.get(j);
    if (set) return set;
    set = new Set();
    for (const m of model.rxns[j].m) if (!cur[model.mets[m].b]) set.add(model.mets[m].c);
    if (!set.size) for (const m of model.rxns[j].m) set.add(model.mets[m].c);
    compsCache.set(j, set);
    return set;
  };
  const COMP_DRAW_ORDER = ["n", "r", "g", "m", "x", "l", "v", "s"];
  const weight = new Map();
  for (const j of inFamily) for (const c of compsOf(j)) weight.set(c, (weight.get(c) || 0) + 1);
  const organelles = [...weight.keys()]
    .filter((c) => c !== "c" && c !== "e" && !(c === "i" && weight.has("m")))
    .sort((a, b) => weight.get(b) - weight.get(a))
    .slice(0, 5)
    .sort((a, b) => {
      const ia = COMP_DRAW_ORDER.indexOf(a), ib = COMP_DRAW_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  if (!organelles.length) return null;

  const orgSet = new Set(organelles);
  const mapComp = (c) => (c === "i" && orgSet.has("m") ? "m" : c);
  const byFlux = (a, b) => Math.abs(f?.v?.[b] ?? 0) - Math.abs(f?.v?.[a] ?? 0);

  const groups = { cytosol: [], membrane: new Map(), inside: new Map() };
  const transMeta = new Map();
  let anyCytMet = false;
  for (const j of inFamily) {
    const raw = compsOf(j);
    const mapped = new Set([...raw].map(mapComp));
    const orgsInJ = [...mapped].filter((c) => orgSet.has(c));
    const touchesCyt = [...mapped].some((c) => !orgSet.has(c));
    if (touchesCyt) anyCytMet = true;
    if (!orgsInJ.length) {
      groups.cytosol.push(j);
    } else if (mapped.size === 1) {
      const o = orgsInJ[0];
      if (!groups.inside.has(o)) groups.inside.set(o, []);
      groups.inside.get(o).push(j);
    } else {
      const o = orgsInJ[0];
      if (!groups.membrane.has(o)) groups.membrane.set(o, []);
      groups.membrane.get(o).push(j);
      transMeta.set(j, { org: o, side: touchesCyt ? "cyt" : "org", peer: orgsInJ[1] || null });
    }
  }

  // Borrow bridging transport reactions from "Transport reactions" for metabolites the family uses on
  // both sides of an organelle membrane (e.g. pyruvate in Glycolysis, citrate/malate/AKG in TCA).
  // Kept purely visual (`transport: true`) with all equivalent variants stored in `altTrans` so global
  // pathway accounting stays single-category with zero double counting.
  let trByBase = index._trByBase;
  if (!trByBase) {
    trByBase = new Map();
    model.rxns.forEach((r, j) => {
      if (r.removed || !index.isTransportSub[r.ss]) return;
      const byB = new Map();
      for (const m of r.m) {
        const b = model.mets[m].b;
        if (cur[b]) continue;
        if (!byB.has(b)) byB.set(b, new Set());
        byB.get(b).add(model.mets[m].c);
      }
      for (const [b, cs] of byB) {
        if (cs.size < 2) continue;
        if (!trByBase.has(b)) trByBase.set(b, []);
        trByBase.get(b).push({ j, comps: cs });
      }
    });
    index._trByBase = trByBase;
  }
  const baseComps = new Map();
  for (const j of inFamily) {
    for (const m of model.rxns[j].m) {
      const b = model.mets[m].b;
      if (cur[b]) continue;
      let info = baseComps.get(b);
      if (!info) baseComps.set(b, (info = { comps: new Set(), count: 0 }));
      info.comps.add(mapComp(model.mets[m].c));
      info.count++;
    }
  }
  const bridgeCands = [];
  for (const [b, info] of baseComps) {
    if (info.comps.size < 2) continue;
    const pool = trByBase.get(b);
    if (!pool?.length) continue;
    const cs = [...info.comps];
    for (let a = 0; a < cs.length; a++) {
      for (let k = a + 1; k < cs.length; k++) {
        const c1 = cs[a], c2 = cs[k];
        const o1 = orgSet.has(c1), o2 = orgSet.has(c2);
        if (!o1 && !o2) continue;
        if ((!o1 && c1 !== "c") || (!o2 && c2 !== "c")) continue;
        const org = o1 ? c1 : c2;
        const other = o1 ? c2 : c1;
        const hits = [];
        for (const t of pool) {
          if (inFamily.has(t.j)) continue;
          let hasOrg = false, hasOther = false;
          for (const rc of t.comps) {
            const mc = mapComp(rc);
            if (mc === org) hasOrg = true;
            if (mc === other) hasOther = true;
          }
          if (hasOrg && hasOther) hits.push(t.j);
        }
        if (!hits.length) continue;
        hits.sort((x, y) => {
          const fx = Math.abs(f?.v?.[x] ?? 0), fy = Math.abs(f?.v?.[y] ?? 0);
          if (Math.abs(fy - fx) > 1e-9) return fy - fx;
          return model.rxns[x].m.length - model.rxns[y].m.length;
        });
        bridgeCands.push({ b, org, other, side: other === "c" ? "cyt" : "org", peer: other === "c" ? null : other, alts: hits, flux: Math.abs(f?.v?.[hits[0]] ?? 0), freq: info.count });
      }
    }
  }
  bridgeCands.sort((a, b) => ((b.flux > 1e-9 ? 1 : 0) - (a.flux > 1e-9 ? 1 : 0)) || (b.flux - a.flux) || (b.freq - a.freq));
  const borrowed = new Map();
  for (const br of bridgeCands) {
    if (borrowed.size >= 18) break;
    const pick = br.alts.find((j) => !borrowed.has(j));
    if (pick === undefined) continue;
    borrowed.set(pick, br);
    if (!groups.membrane.has(br.org)) groups.membrane.set(br.org, []);
    groups.membrane.get(br.org).push(pick);
    transMeta.set(pick, { org: br.org, side: br.side, peer: br.peer });
    if (br.side === "cyt") anyCytMet = true;
  }
  const hasCytosol = groups.cytosol.length > 0 || anyCytMet;
  const erAtNucleus = orgSet.has("n") && orgSet.has("r");

  const loadOf = (c) => (groups.inside.get(c)?.length || 0) + 0.65 * (groups.membrane.get(c)?.length || 0);
  const sizeOrg = (c) => {
    const ld = Math.max(4, loadOf(c));
    const rx = hasCytosol
      ? Math.max(2.7, Math.min(7.2, 2.1 + 0.56 * Math.sqrt(ld)))
      : Math.max(3.2, Math.min(9.2, 2.4 + 0.68 * Math.sqrt(ld)));
    return { comp: c, rx, ry: rx * (hasCytosol ? 0.78 : 0.8) };
  };
  const sizedMap = new Map(organelles.map((c) => [c, sizeOrg(c)]));

  const slots = [];
  const xOrgLeft = 1.6;
  const xSplit = xOrgLeft - 1.4;
  const rightInRow = new Set();
  if (hasCytosol) {
    const rows = [];
    const rest = organelles.filter((c) => !(erAtNucleus && (c === "n" || c === "r")));
    if (erAtNucleus) rows.push(["n", "r"]);
    if (organelles.length <= 3) {
      for (const c of rest) rows.push([c]);
    } else {
      for (let i = 0; i < rest.length; i += 2) rows.push(rest.slice(i, i + 2));
    }
    const GAP_Y = 1.9, GAP_X = 1.8;
    const rowH = rows.map((row) => 2 * Math.max(...row.map((c) => sizedMap.get(c).ry)));
    const totalH = rowH.reduce((s, h) => s + h, 0) + GAP_Y * Math.max(0, rows.length - 1);
    let cy = -totalH / 2;
    rows.forEach((row, ri) => {
      const y = cy + rowH[ri] / 2;
      let cx = xOrgLeft;
      row.forEach((c, ci) => {
        const s = sizedMap.get(c);
        const gap = ci === 0 ? 0 : (erAtNucleus && row[0] === "n" && c === "r" ? 0.85 : GAP_X);
        cx += gap;
        slots.push({ comp: c, x: cx + s.rx, y, rx: s.rx, ry: s.ry });
        if (ci > 0) rightInRow.add(c);
        cx += 2 * s.rx;
      });
      cy += rowH[ri] + GAP_Y;
    });
  } else {
    const GAP_X = 2.2;
    const sized = organelles.map((c) => sizedMap.get(c));
    const used = sized.reduce((s, o) => s + 2 * o.rx, 0) + GAP_X * Math.max(0, sized.length - 1);
    let cursor = -used / 2;
    for (const o of sized) {
      slots.push({ comp: o.comp, x: cursor + o.rx, y: 0, rx: o.rx, ry: o.ry });
      cursor += 2 * o.rx + GAP_X;
    }
  }
  const slotOf = new Map(slots.map((o) => [o.comp, o]));
  if (slotOf.has("m") && !slotOf.has("i")) slotOf.set("i", slotOf.get("m"));

  const orderChains = (rxnArr, compFilter) => {
    if (rxnArr.length <= 2) return rxnArr.slice().sort(byFlux);
    const set = new Set(rxnArr);
    const adj = new Map(rxnArr.map((j) => [j, new Set()]));
    const byMet = new Map();
    for (const j of rxnArr) {
      for (const m of model.rxns[j].m) {
        if (cur[model.mets[m].b]) continue;
        if (compFilter && mapComp(model.mets[m].c) !== compFilter) continue;
        if (!byMet.has(m)) byMet.set(m, []);
        byMet.get(m).push(j);
      }
    }
    for (const js of byMet.values()) {
      if (js.length > 18) continue;
      for (let a = 0; a < js.length; a++) for (let b = a + 1; b < js.length; b++) {
        adj.get(js[a]).add(js[b]); adj.get(js[b]).add(js[a]);
      }
    }
    const visited = new Set(), comps = [];
    for (const j of rxnArr) {
      if (visited.has(j)) continue;
      const comp = [], q = [j];
      visited.add(j);
      while (q.length) {
        const u = q.shift();
        comp.push(u);
        for (const w of adj.get(u)) if (set.has(w) && !visited.has(w)) { visited.add(w); q.push(w); }
      }
      comps.push(comp);
    }
    comps.sort((a, b) => {
      const fa = Math.max(...a.map((j) => Math.abs(f?.v?.[j] ?? 0)));
      const fb = Math.max(...b.map((j) => Math.abs(f?.v?.[j] ?? 0)));
      return (fb - fa) || (b.length - a.length);
    });
    const out = [];
    for (const comp of comps) {
      const start = comp.slice().sort((a, b) => (adj.get(a).size - adj.get(b).size) || byFlux(a, b))[0];
      const seenC = new Set([start]), q = [start];
      while (q.length) {
        const u = q.shift();
        out.push(u);
        const nexts = [...adj.get(u)].filter((w) => !seenC.has(w)).sort(byFlux);
        for (const w of nexts) { seenC.add(w); q.push(w); }
      }
    }
    return out;
  };

  const nodes = [], edges = [], at = new Map();
  const addRxn = (j, x, y) => {
    const r = model.rxns[j], br = borrowed.get(j);
    at.set("r" + j, nodes.length);
    if (br) {
      const bn = model.bases[br.b].n;
      const shortNm = bn.length <= 20 ? bn : bn.slice(0, 19) + "…";
      const label = br.alts.length > 1 ? `${shortNm} (+${br.alts.length - 1})` : shortNm;
      nodes.push({ type: 1, ref: j, x, y, label, transport: true, altTrans: br.alts, bridgeBase: br.b });
    } else {
      nodes.push({ type: 1, ref: j, x, y, label: r.n && r.n.length <= 26 ? r.n : r.id });
    }
  };

  for (const o of slots) {
    const trans = (groups.membrane.get(o.comp) || []).slice().sort(byFlux);
    const cytTrans = trans.filter((j) => transMeta.get(j)?.side === "cyt");
    const orgTrans = trans.filter((j) => transMeta.get(j)?.side === "org");

    if (cytTrans.length) {
      let centerA = Math.PI, spanA;
      if (!hasCytosol) {
        centerA = -Math.PI / 2;
        spanA = Math.PI * 2;
      } else if (erAtNucleus && o.comp === "n") {
        centerA = Math.PI;
        spanA = Math.PI * 0.84;
      } else if (rightInRow.has(o.comp)) {
        centerA = o.y <= 0 ? -Math.PI * 0.35 : Math.PI * 0.35;
        spanA = Math.min(Math.PI * 0.9, Math.max(Math.PI * 0.4, cytTrans.length * 0.14));
      } else {
        centerA = Math.PI;
        spanA = Math.min(Math.PI * 0.88, Math.max(Math.PI * 0.32, cytTrans.length * 0.13));
      }
      const stagger = cytTrans.length > 20;
      cytTrans.forEach((j, k) => {
        const u = cytTrans.length === 1 ? 0.5 : (k + 0.5) / cytTrans.length;
        const a = !hasCytosol ? (centerA + u * spanA) : (centerA - spanA / 2 + u * spanA);
        const rf = stagger ? (k % 2 ? 0.94 : 1.04) : 1;
        addRxn(j, o.x + o.rx * rf * Math.cos(a), o.y + o.ry * rf * Math.sin(a));
      });
    }
    if (orgTrans.length) {
      const byPeer = new Map();
      for (const j of orgTrans) {
        const p = transMeta.get(j)?.peer || o.comp;
        if (!byPeer.has(p)) byPeer.set(p, []);
        byPeer.get(p).push(j);
      }
      for (const [peerComp, list] of byPeer) {
        const peer = slotOf.get(peerComp);
        const baseA = peer ? Math.atan2(peer.y - o.y, peer.x - o.x) : 0;
        const spanA = Math.min(Math.PI * 0.55, Math.max(0.25, list.length * 0.14));
        list.forEach((j, k) => {
          const u = list.length === 1 ? 0.5 : (k + 0.5) / list.length;
          const a = baseA - spanA / 2 + u * spanA;
          addRxn(j, o.x + o.rx * Math.cos(a), o.y + o.ry * Math.sin(a));
        });
      }
    }

    const inside = orderChains(groups.inside.get(o.comp) || [], o.comp);
    if (inside.length) {
      const rxIn = o.rx * (o.comp === "m" ? 0.64 : 0.72);
      const ryIn = o.ry * (o.comp === "m" ? 0.60 : 0.68);
      const nRows = Math.max(1, Math.round(Math.sqrt((inside.length * ryIn) / Math.max(0.5, rxIn))));
      const rowCaps = [];
      for (let r = 0; r < nRows; r++) {
        const yf = nRows === 1 ? 0 : ((r + 0.5) / nRows - 0.5) * 1.72;
        rowCaps.push(Math.max(0.35, Math.sqrt(Math.max(0.12, 1 - yf * yf))));
      }
      const capSum = rowCaps.reduce((s, w) => s + w, 0);
      let idx = 0;
      for (let r = 0; r < nRows && idx < inside.length; r++) {
        const rem = inside.length - idx;
        const cnt = r === nRows - 1 ? rem : Math.max(1, Math.min(rem, Math.round((inside.length * rowCaps[r]) / capSum)));
        const yf = nRows === 1 ? 0 : ((r + 0.5) / nRows - 0.5) * 1.72;
        const y = o.y + yf * ryIn;
        const halfW = rxIn * Math.sqrt(Math.max(0.15, 1 - yf * yf));
        for (let c = 0; c < cnt; c++, idx++) {
          const xf = cnt === 1 ? 0 : ((c + 0.5) / cnt - 0.5) * 2;
          addRxn(inside[idx], o.x + xf * halfW, y);
        }
      }
    }
  }

  let cytMinX = xSplit - 6, cytMinY = -6, cytMaxY = 6;
  if (groups.cytosol.length) {
    const metOrgY = new Map();
    for (const o of slots) {
      for (const j of groups.membrane.get(o.comp) || []) {
        for (const m of model.rxns[j].m) {
          if (cur[model.mets[m].b] || slotOf.has(model.mets[m].c)) continue;
          if (!metOrgY.has(m)) metOrgY.set(m, []);
          metOrgY.get(m).push(o.y);
        }
      }
    }
    const targetY = new Map();
    for (const j of groups.cytosol) {
      const ys = [];
      for (const m of model.rxns[j].m) if (metOrgY.has(m)) ys.push(...metOrgY.get(m));
      targetY.set(j, ys.length ? ys.reduce((s, y) => s + y, 0) / ys.length : 0);
    }
    const orderedCyt = orderChains(groups.cytosol, "c");
    const chainRank = new Map(orderedCyt.map((j, i) => [j, i]));
    const arr = groups.cytosol.slice().sort((a, b) => {
      const ya = Math.round(targetY.get(a) * 2) / 2, yb = Math.round(targetY.get(b) * 2) / 2;
      return (ya - yb) || (chainRank.get(a) - chainRank.get(b));
    });
    const orgTop = Math.min(...slots.map((o) => o.y - o.ry));
    const orgBot = Math.max(...slots.map((o) => o.y + o.ry));
    const nCols = Math.max(1, Math.min(5, Math.ceil(Math.sqrt(arr.length / 3.2))));
    const nRows = Math.ceil(arr.length / nCols);
    const colStep = 3.0;
    const spanY = Math.max(orgBot - orgTop, (nRows - 1) * 1.45);
    const y0 = -spanY / 2;
    const rowStep = nRows > 1 ? spanY / (nRows - 1) : 0;
    const xRightCol = xSplit - 2.2;
    cytMinX = xRightCol - (nCols - 1) * colStep - 1.8;
    arr.forEach((j, k) => {
      const row = Math.floor(k / nCols), col = k % nCols;
      const x = xRightCol - (nCols - 1 - col) * colStep;
      const y = y0 + row * rowStep + (col % 2 ? 0.25 : -0.25);
      addRxn(j, x, y);
    });
    cytMinY = Math.min(orgTop, y0 - 1.2);
    cytMaxY = Math.max(orgBot, y0 + spanY + 1.2);
  } else if (hasCytosol) {
    cytMinY = Math.min(...slots.map((o) => o.y - o.ry));
    cytMaxY = Math.max(...slots.map((o) => o.y + o.ry));
  }

  const users = new Map();
  for (const j of inFamily) {
    if (!at.has("r" + j)) continue;
    for (const m of model.rxns[j].m) {
      if (cur[model.mets[m].b]) continue;
      if (!users.has(m)) users.set(m, []);
      users.get(m).push(j);
    }
  }
  const seen = new Map();
  for (const m of users.keys()) seen.set(model.mets[m].b, (seen.get(model.mets[m].b) || 0) + 1);

  const clampNode = (x, y, home) => {
    if (!home) {
      if (hasCytosol && x > xSplit - 0.35) x = xSplit - 0.35;
      const minX = cytMinX - 2.5, maxY = Math.max(cytMaxY, 8) + 2.2, minY = Math.min(cytMinY, -8) - 2.2;
      if (x < minX) x = minX;
      if (y < minY) y = minY;
      if (y > maxY) y = maxY;
      return [x, y];
    }
    const rxIn = home.rx * (home.comp === "m" ? 0.72 : 0.80);
    const ryIn = home.ry * (home.comp === "m" ? 0.68 : 0.76);
    const dx = (x - home.x) / rxIn, dy = (y - home.y) / ryIn, d = Math.hypot(dx, dy);
    return d > 1 ? [home.x + (dx / d) * rxIn, home.y + (dy / d) * ryIn] : [x, y];
  };

  const rxnSlot = new Map();
  const metEntries = [];
  for (const [m, js] of users) {
    const met = model.mets[m];
    const home = slotOf.get(met.c) || null;
    const pts = js.map((j) => nodes[at.get("r" + j)]);
    let x = pts.reduce((s, n) => s + n.x, 0) / pts.length;
    let y = pts.reduce((s, n) => s + n.y, 0) / pts.length;

    let sSum = 0;
    for (const j of js) {
      const r = model.rxns[j], q = r.m.indexOf(m), v = f?.v?.[j] ?? 0;
      const c = q >= 0 ? r.c[q] : 0;
      sSum += Math.sign(v < -1e-9 ? -c : c);
    }
    const dir = sSum === 0 ? 0 : Math.sign(sSum);

    if (!home) {
      const touchesTrans = js.some((j) => transMeta.has(j));
      const touchesCytRxn = js.some((j) => !transMeta.has(j));
      if (touchesTrans && !touchesCytRxn) {
        const key = `c:${js[0]}:${dir}`;
        const slot = rxnSlot.get(key) || 0;
        rxnSlot.set(key, slot + 1);
        x = Math.min(xSplit - 0.65, x - 1.35) - (dir < 0 ? 0.65 : 0) - Math.floor(slot / 2) * 0.55;
        y += (slot % 2 ? 1 : -1) * (0.28 + Math.floor(slot / 2) * 0.42) + (dir * 0.25);
      } else if (js.length === 1) {
        const key = `cp:${js[0]}:${dir}`;
        const slot = rxnSlot.get(key) || 0;
        rxnSlot.set(key, slot + 1);
        const side = dir !== 0 ? dir : (slot % 2 ? 1 : -1);
        x += side * (0.85 + Math.floor(slot / 2) * 0.45);
        y += (slot % 2 ? 0.42 : -0.42) * (1 + Math.floor(slot / 2) * 0.6);
      } else {
        x += dir * 0.45;
        y -= 0.35;
      }
    } else {
      const onlyTrans = js.every((j) => transMeta.has(j));
      if (onlyTrans) {
        x = home.x + (x - home.x) * 0.62;
        y = home.y + (y - home.y) * 0.62;
      }
      if (js.length === 1) {
        const key = `o:${home.comp}:${js[0]}:${dir}`;
        const slot = rxnSlot.get(key) || 0;
        rxnSlot.set(key, slot + 1);
        const side = dir !== 0 ? dir : (slot % 2 ? 1 : -1);
        x += side * (0.55 + Math.floor(slot / 2) * 0.32);
        y += (slot % 2 ? 0.35 : -0.35) * (1 + Math.floor(slot / 2) * 0.5);
      } else {
        x += dir * 0.28;
      }
    }
    [x, y] = clampNode(x, y, home);
    const ni = nodes.length;
    at.set("m" + m, ni);
    nodes.push({ type: 0, ref: m, x, y,
      label: model.bases[met.b].n + (seen.get(met.b) > 1 ? ` [${met.c}]` : ""), comp: met.c });
    metEntries.push({ ni, home, compKey: home ? home.comp : "c" });
  }

  const cytSet = new Set(groups.cytosol);
  const byCompMets = new Map();
  const byCompRxns = new Map();
  for (const e of metEntries) {
    if (!byCompMets.has(e.compKey)) byCompMets.set(e.compKey, []);
    byCompMets.get(e.compKey).push(e);
  }
  for (const j of inFamily) {
    const ri = at.get("r" + j);
    if (ri === undefined) continue;
    const tMeta = transMeta.get(j);
    const ck = tMeta ? tMeta.org : (cytSet.has(j) ? "c" : mapComp([...compsOf(j)][0]));
    if (!byCompRxns.has(ck)) byCompRxns.set(ck, []);
    byCompRxns.get(ck).push(nodes[ri]);
  }
  for (const [ck, list] of byCompMets) {
    if (list.length < 2) continue;
    const home = list[0].home;
    const area = home ? Math.PI * home.rx * home.ry * 0.55 : Math.max(40, (xSplit - cytMinX) * (cytMaxY - cytMinY));
    const dMin = Math.max(0.42, Math.min(0.88, Math.sqrt(area / list.length) * 0.58));
    const dMinSq = dMin * dMin;
    const dRxn = Math.min(0.55, dMin * 0.78);
    const dRxnSq = dRxn * dRxn;
    const rxnPts = byCompRxns.get(ck) || [];
    for (let it = 0; it < 24; it++) {
      let moved = false;
      for (let a = 0; a < list.length; a++) {
        const na = nodes[list[a].ni];
        for (let b = a + 1; b < list.length; b++) {
          const nb = nodes[list[b].ni];
          let dx = nb.x - na.x, dy = nb.y - na.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= dMinSq) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-4) {
            const ang = ((a * 73 + b * 37) % 360) * 0.01745;
            dx = Math.cos(ang); dy = Math.sin(ang); d = 1;
          }
          const push = (dMin - d) * 0.52;
          const ux = (dx / d) * push, uy = (dy / d) * push;
          na.x -= ux; na.y -= uy;
          nb.x += ux; nb.y += uy;
          moved = true;
        }
        for (let r = 0; r < rxnPts.length; r++) {
          const nr = rxnPts[r];
          let dx = na.x - nr.x, dy = na.y - nr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= dRxnSq) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-4) { dx = -1; dy = 0.2; d = 1.02; }
          const push = (dRxn - d) * 0.45;
          na.x += (dx / d) * push; na.y += (dy / d) * push;
          moved = true;
        }
      }
      for (let a = 0; a < list.length; a++) {
        const na = nodes[list[a].ni];
        [na.x, na.y] = clampNode(na.x, na.y, home);
      }
      if (!moved) break;
    }
  }

  for (const j of inFamily) {
    const ri = at.get("r" + j);
    if (ri === undefined) continue;
    const r = model.rxns[j];
    r.m.forEach((m, q) => { const mi = at.get("m" + m); if (mi !== undefined) edges.push({ r: ri, m: mi, coef: r.c[q] }); });
  }
  for (const j of borrowed.keys()) {
    const ri = at.get("r" + j);
    if (ri === undefined) continue;
    const r = model.rxns[j];
    r.m.forEach((m, q) => { const mi = at.get("m" + m); if (mi !== undefined) edges.push({ r: ri, m: mi, coef: r.c[q] }); });
  }

  const cytNodes = nodes.filter((n) => (n.type === 0 ? !slotOf.has(n.comp) : cytSet.has(n.ref)));
  const cytLabelX = cytNodes.length ? Math.min(...cytNodes.map((n) => n.x)) + 0.4 : xSplit - 4;
  const cytLabelY = cytNodes.length ? Math.min(...cytNodes.map((n) => n.y)) - 1.15 : cytMinY - 0.8;
  const regions = [{ loc: "c", comp: "c", x: 0, y: 0, rx: 13, ry: 8.5,
    lx: cytLabelX, ly: cytLabelY, cell: true, labelOnly: true, noLabel: !hasCytosol }];
  const nuc = slotOf.get("n"), er = slotOf.get("r");
  for (const o of slots) {
    const reg = { loc: o.comp, comp: o.comp, x: o.x, y: o.y, rx: o.rx, ry: o.ry, lx: o.x, ly: o.y - o.ry - 0.45 };
    if (o.comp === "n") reg.double = true;
    if (o.comp === "g") reg.stack = 4;
    if (o.comp === "r") {
      reg.ribo = true;
      if (nuc) {
        const shift = Math.min(nuc.rx * 0.26, er.rx * 0.26);
        reg.x = er.x - shift;
        reg.rx = er.rx + shift;
        reg.perinuclear = true;
        reg.hole = { x: nuc.x, y: nuc.y, rx: nuc.rx, ry: nuc.ry };
        reg.lx = er.x;
      }
    }
    regions.push(reg);
    if (o.comp === "m" && index.compName("i")) {
      regions.push({ loc: "mem:i", comp: "i", x: o.x, y: o.y, rx: o.rx * 0.82, ry: o.ry * 0.78, wavy: 18, noLabel: true });
    }
  }
  const iN = regions.findIndex((r) => r.comp === "n"), iR = regions.findIndex((r) => r.comp === "r");
  if (iN >= 0 && iR >= 0 && iN < iR) regions.splice(iR, 0, ...regions.splice(iN, 1));
  return { kind: "sub", ss: -1, focus: true, membrane: true, nodes, edges,
    regions: regions.map((r) => ({ ...r, label: locName(r.loc), color: compColor(r.comp) })) };
}

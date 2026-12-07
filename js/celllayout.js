// Cell view: reactions grouped by (location, pathway) and laid out as a schematic cell.
// A location is a compartment, or a membrane for reactions that span two compartments.

const GAP = 0.42;
const rad = (n) => 0.13 + 0.04 * Math.sqrt(Math.min(n, 450));
const ASPECT = { mito: 1.6, er: 1.9, golgi: 1.7, nuc: 1.1, lyso: 1, perox: 1, vac: 1.1, lipid: 1 };
// preferred organelle centres, as fractions of the cell semi-axes (y grows downwards)
// Organelles hug the inner periphery of the cell so the central cytosol remains one open, connected
// arena instead of being bisected by the ER. Nucleus + ER stay joined as one perinuclear unit at the
// top-left, Golgi + lysosome sit along the bottom-left, and peroxisome + mitochondrion along the right.
const PREF = { nuc: [-0.52, -0.46], mito: [0.54, 0.24], er: [-0.14, -0.52], golgi: [-0.62, 0.28], perox: [0.56, -0.44], lyso: [-0.24, 0.68], vac: [-0.60, 0.34], lipid: [0.16, 0.64] };
const SPARE = [[0.1, -0.68], [0.76, -0.06], [-0.74, -0.05], [0.18, 0.68], [-0.54, 0.56]];

const inEllipse = (x, y, E, grow = 0) => {
  const rx = E.rx + grow, ry = E.ry + grow;
  if (rx <= 0 || ry <= 0) return false;
  const u = (x - E.x) / rx, v = (y - E.y) / ry;
  return u * u + v * v < 1;
};

function perimeter(E, grow, n, fn) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI;
    if (!fn(E.x + (E.rx + grow) * Math.cos(a), E.y + (E.ry + grow) * Math.sin(a))) return false;
  }
  return true;
}
const ellipseInside = (A, B, margin) => perimeter(A, 0, 24, (x, y) => inEllipse(x, y, B, -margin));
const ellipsesApart = (A, B, margin) => !inEllipse(A.x, A.y, B, margin) && !inEllipse(B.x, B.y, A, margin) &&
  perimeter(A, margin, 32, (x, y) => !inEllipse(x, y, B)) && perimeter(B, margin, 32, (x, y) => !inEllipse(x, y, A));

/** Spread nodes along an ellipse, evenly by arc length. When `centerFirst` is true, `nodes[0]` sits right at `phase`. */
function placeRing(nodes, E, phase = -Math.PI / 2, centerFirst = false) {
  if (!nodes.length) return true;
  const N = 720, pts = [], cum = [0];
  for (let k = 0; k <= N; k++) {
    const a = phase + (k / N) * 2 * Math.PI;
    pts.push([E.x + E.rx * Math.cos(a), E.y + E.ry * Math.sin(a)]);
    if (k) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  }
  let need = 0;
  for (const n of nodes) need += 2 * n.r + GAP;
  if (need > cum[N]) return false;
  const slack = (cum[N] - need) / nodes.length;
  const shift = centerFirst ? nodes[0].r + (GAP + slack) / 2 : 0;
  let s = 0, k = 0;
  for (const n of nodes) {
    const at = s + n.r + (GAP + slack) / 2 - shift;
    while (k < N - 1 && cum[k + 1] < at) k++;
    n.x = pts[k][0]; n.y = pts[k][1];
    s += 2 * n.r + GAP + slack;
  }
  return true;
}

/** Check whether the open segment (x1,y1)-(x2,y2) passes through the interior of ellipse `h`. */
function segCrossesEllipse(x1, y1, x2, y2, h, shrink = 0.88) {
  const rx = h.rx * shrink, ry = h.ry * shrink;
  if (rx <= 0 || ry <= 0) return false;
  for (let k = 1; k <= 7; k++) {
    const t = k / 8;
    const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
    const u = (x - h.x) / rx, v = (y - h.y) / ry;
    if (u * u + v * v < 1) return true;
  }
  return false;
}

/** Precompute the candidate packing grid for ellipse `E` avoiding `holes`, tagging cells behind an organelle. */
function buildCandGrid(E, inset, holes) {
  const step = Math.max(0.36, Math.min(0.95, (E.rx + E.ry) / 44));
  const out = [];
  for (let row = 0, y = E.y - E.ry; y <= E.y + E.ry; y += step * 0.866, row++) {
    for (let x = E.x - E.rx + (row % 2) * step / 2; x <= E.x + E.rx; x += step) {
      const u = (x - E.x) / E.rx, v = (y - E.y) / E.ry, d = u * u + v * v;
      if (d >= 1 || !inEllipse(x, y, E, -inset)) continue;
      if (holes.some((h) => inEllipse(x, y, h, 0.25))) continue;
      const shadow = holes.length ? holes.some((h) => segCrossesEllipse(x, y, E.x, E.y, h, 0.82)) : false;
      out.push([d, x, y, shadow]);
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

/** Greedy packing of circles inside an ellipse (avoiding holes), optionally guided by per-node target points. */
function packInside(nodes, E, inset, holes = [], gap = GAP, targets = null, baseCand = null) {
  if (!nodes.length) return true;
  let cand = baseCand ? baseCand.slice() : buildCandGrid(E, inset, holes);
  const sorted = targets
    ? [...nodes].sort((a, b) => ((targets.get(b)?.prio || 0) - (targets.get(a)?.prio || 0)) || (b.r - a.r))
    : [...nodes].sort((a, b) => b.r - a.r);
  const rmin = sorted[sorted.length - 1].r;
  const done = [];
  for (const n of sorted) {
    const tg = targets?.get(n) || null;
    let bestOpen = null, bestOpenSc = Infinity;
    let bestShad = null, bestShadSc = Infinity;
    for (let i = 0; i < cand.length; i++) {
      const c = cand[i], x = c[1], y = c[2];
      if (!inEllipse(x, y, E, -(n.r + inset))) continue;
      if (holes.some((h) => inEllipse(x, y, h, n.r + 0.3))) continue;
      let clash = false;
      for (let j = 0; j < done.length; j++) {
        const p = done[j], lim = p.r + n.r + gap;
        if ((x - p.x) ** 2 + (y - p.y) ** 2 < lim * lim) { clash = true; break; }
      }
      if (clash) continue;
      if (!tg) {
        if (!c[3]) { bestOpen = c; break; }
        if (!bestShad) bestShad = c;
        continue;
      }
      const sc = (x - tg.x) ** 2 + (y - tg.y) ** 2;
      if (!c[3]) {
        if (sc < bestOpenSc) { bestOpenSc = sc; bestOpen = c; }
      } else if (sc < bestShadSc) {
        bestShadSc = sc; bestShad = c;
      }
    }
    const best = bestOpen || bestShad;
    if (!best) return false;
    n.x = best[1]; n.y = best[2];
    done.push(n);
    const reach = n.r + gap + rmin, reach2 = reach * reach;
    cand = cand.filter((c) => (c[1] - n.x) ** 2 + (c[2] - n.y) ** 2 >= reach2);
  }
  return true;
}

/**
 * Once a set of nodes fits inside `E` at minimum `GAP`, expand their spacing to fill the open space cleanly
 * while respecting metabolic affinity (`targets` / `adj`) so connected pathways stay neighbours and avoid
 * flying edges over unrelated organelles.
 */
function spreadInside(nodes, E, inset, holes = [], opts = null) {
  if (nodes.length < 2) return;
  const targets = opts?.targets || null;
  const cytEdges = opts?.cytEdges || null;
  const anchorPull = opts?.anchorPull || null;
  const baseCand = buildCandGrid(E, inset, holes);
  const openOnly = holes.length ? baseCand.filter((c) => !c[3]) : baseCand;
  const rxIn = Math.max(0.5, E.rx - inset), ryIn = Math.max(0.5, E.ry - inset);
  const holeArea = holes.reduce((s, h) => s + Math.PI * h.rx * h.ry, 0);
  // Effective open area (excluding organelle shadows) so cytosolic pathways spread across the visible arena
  const openFrac = baseCand.length ? openOnly.length / baseCand.length : 1;
  const freeArea = Math.max(1, (Math.PI * rxIn * ryIn - holeArea) * Math.max(0.45, openFrac));
  const avgR = nodes.reduce((s, n) => s + n.r, 0) / nodes.length;
  const rawMax = Math.max(GAP, Math.sqrt((freeArea * 0.78) / nodes.length) - 2 * avgR);
  const capGap = holes.length ? Math.min(rawMax, 2.35) : rawMax;
  let lo = GAP, hi = Math.min(capGap, Math.max(GAP, Math.min(rxIn, ryIn) * 0.85));
  let best = nodes.map((n) => [n.x, n.y]);
  // Prefer keeping every cytosolic pathway in the unshadowed open arena whenever it fits cleanly
  const useOpenOnly = openOnly.length >= nodes.length && packInside(nodes, E, inset, holes, GAP, targets, openOnly);
  const grid = useOpenOnly ? openOnly : baseCand;
  if (useOpenOnly || (targets && packInside(nodes, E, inset, holes, GAP, targets, baseCand))) {
    best = nodes.map((n) => [n.x, n.y]);
  }
  if (hi > GAP + 0.12) {
    for (let it = 0; it < 6; it++) {
      const mid = 0.5 * (lo + hi);
      if (packInside(nodes, E, inset, holes, mid, targets, grid)) {
        lo = mid;
        best = nodes.map((n) => [n.x, n.y]);
      } else {
        hi = mid;
      }
    }
    nodes.forEach((n, i) => { n.x = best[i][0]; n.y = best[i][1]; });
  }
  // Gentle force relaxation: keep minimum gap, pull connected neighbours together, and steer edges around holes
  const idxOf = new Map(nodes.map((n, i) => [n, i]));
  const targetGap = lo * 1.1;
  const minSafeGap = Math.max(GAP, lo * 0.86);
  const holePad = Math.min(0.95, 0.35 + lo * 0.22);
  const clamp = (n) => {
    for (let pass = 0; pass < 2; pass++) {
      const ex = Math.max(0.1, E.rx - n.r - inset), ey = Math.max(0.1, E.ry - n.r - inset);
      const dxE = (n.x - E.x) / ex, dyE = (n.y - E.y) / ey, dE = Math.hypot(dxE, dyE);
      if (dE > 1) { n.x = E.x + (dxE / dE) * ex; n.y = E.y + (dyE / dE) * ey; }
      for (const h of holes) {
        const hx = h.rx + n.r + 0.35, hy = h.ry + n.r + 0.35;
        const dx = (n.x - h.x) / hx, dy = (n.y - h.y) / hy, d = Math.hypot(dx, dy);
        if (d < 1 && d > 1e-6) { n.x = h.x + (dx / d) * hx; n.y = h.y + (dy / d) * hy; }
      }
    }
  };
  for (let it = 0; it < 28; it++) {
    const fx = new Float64Array(nodes.length), fy = new Float64Array(nodes.length);
    const pullActive = it < (holes.length ? 16 : 8);
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const want = a.r + b.r + (pullActive ? targetGap : minSafeGap);
        const d2 = dx * dx + dy * dy;
        if (d2 >= want * want || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), f = ((want - d) / d) * (pullActive ? 0.48 : 0.62);
        fx[i] -= dx * f; fy[i] -= dy * f;
        fx[j] += dx * f; fy[j] += dy * f;
      }
      for (const h of holes) {
        const hx = h.rx + a.r + holePad, hy = h.ry + a.r + holePad;
        const dx = (a.x - h.x) / hx, dy = (a.y - h.y) / hy, d = Math.hypot(dx, dy);
        if (d < 1 && d > 1e-6) {
          const push = (1 - d) * 0.35;
          fx[i] += (dx / d) * hx * push; fy[i] += (dy / d) * hy * push;
        }
      }
      if (pullActive) {
        const anc = anchorPull?.get(a);
        if (anc && holes.length) {
          const dx = anc.x - a.x, dy = anc.y - a.y, d = Math.hypot(dx, dy);
          if (d > targetGap) { fx[i] += (dx / d) * 0.05 * anc.w; fy[i] += (dy / d) * 0.05 * anc.w; }
        }
        // Keep unshadowed nodes out of organelle shadows
        if (useOpenOnly && holes.some((h) => segCrossesEllipse(a.x, a.y, E.x, E.y, h, 0.85))) {
          const dx = E.x - a.x, dy = E.y - a.y, d = Math.hypot(dx, dy) || 1;
          fx[i] += (dx / d) * 0.35; fy[i] += (dy / d) * 0.35;
        }
      }
    }
    if (pullActive && cytEdges) {
      const ax = new Float64Array(nodes.length), ay = new Float64Array(nodes.length), aw = new Float64Array(nodes.length);
      for (const [na, nb, w] of cytEdges) {
        const i = idxOf.get(na), j = idxOf.get(nb);
        if (i === undefined || j === undefined) continue;
        const dx = nb.x - na.x, dy = nb.y - na.y, d = Math.hypot(dx, dy);
        const lw = Math.log1p(w);
        if (d > na.r + nb.r + targetGap * 1.4) {
          ax[i] += (dx / d) * lw; ay[i] += (dy / d) * lw; aw[i] += lw;
          ax[j] -= (dx / d) * lw; ay[j] -= (dy / d) * lw; aw[j] += lw;
        }
        if (holes.length && d > 2) {
          const mx = 0.5 * (na.x + nb.x), my = 0.5 * (na.y + nb.y);
          for (const h of holes) {
            if (!segCrossesEllipse(na.x, na.y, nb.x, nb.y, h, 0.9)) continue;
            let px = mx - h.x, py = my - h.y;
            if (Math.hypot(px, py) < 0.2) { px = E.x - h.x; py = E.y - h.y; }
            const nrm = Math.hypot(px, py) || 1;
            ax[i] += (px / nrm) * lw * 1.8; ay[i] += (py / nrm) * lw * 1.8; aw[i] += lw;
            ax[j] += (px / nrm) * lw * 1.8; ay[j] += (py / nrm) * lw * 1.8; aw[j] += lw;
          }
        }
      }
      for (let i = 0; i < nodes.length; i++) if (aw[i] > 0) {
        fx[i] += Math.max(-0.22, Math.min(0.22, (ax[i] / aw[i]) * 0.22));
        fy[i] += Math.max(-0.22, Math.min(0.22, (ay[i] / aw[i]) * 0.22));
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].x += Math.max(-0.65, Math.min(0.65, fx[i]));
      nodes[i].y += Math.max(-0.65, Math.min(0.65, fy[i]));
      clamp(nodes[i]);
    }
  }
}

const maxR = (nodes) => nodes.reduce((m, n) => Math.max(m, n.r), 0);
const startRy = (nodes, aspect) => {
  let area = 0;
  for (const n of nodes) area += Math.PI * (n.r + GAP / 2 + 0.1) ** 2;
  return Math.max(0.9, Math.sqrt(area / 0.5 / (Math.PI * aspect)));
};

/** Size an organelle around its contents. Returns ellipses centred on the origin. */
function buildOrganelle(inside, ring, aspect, innerRing) {
  const padIn = innerRing ? maxR(innerRing) : maxR(ring);
  let ry = startRy(inside, aspect) + padIn;
  for (let it = 0; it < 120; it++, ry *= 1.06) {
    const E = { x: 0, y: 0, rx: ry * aspect, ry };
    if (!packInside(inside, E, padIn + 0.3)) continue;
    if (!innerRing) {
      if (!placeRing(ring, E)) continue;
      spreadInside(inside, E, padIn + 0.3);
      return { outer: E, pad: padIn };
    }
    if (!placeRing(innerRing, E)) continue;
    const d = padIn + maxR(ring) + GAP + 0.15;
    const O = { x: 0, y: 0, rx: E.rx + d, ry: E.ry + d };
    if (!placeRing(ring, O, -Math.PI / 2 + 0.2)) continue;
    spreadInside(inside, E, padIn + 0.3);
    return { outer: O, inner: E, pad: maxR(ring) };
  }
  return null;
}

/**
 * @returns null when the model has no recognisable cytosol, otherwise
 *   { groups: [{ ss, loc, rxns }], groupOf: Int32Array, nodes, regions }
 *   regions: [{ loc, x, y, rx, ry, lx, ly, comp, wavy?, dash? }]
 */
export function buildCellLayout(model, index) {
  const role = index.compRole, C = index.roleComp, memOf = index.membraneOf || {};
  if (!C.cyt) return null;
  const hasInner = !!(C.inner && C.mito);
  // a layer between the plasma membrane and the outside (bacterial periplasm, yeast cell envelope): the cell is drawn
  // with two membranes, the layer between them
  const peri = C.peri && C.ext ? C.peri : null;

  // ---- location of every reaction
  const groups = [], byKey = new Map();
  const groupOf = new Int32Array(model.rxns.length).fill(-1);
  model.rxns.forEach((r, j) => {
    if (r.removed) return; // removed by a model edit
    const comps = [...new Set(r.m.map((m) => model.mets[m].c))].sort();
    if (!comps.length) return;
    let loc;
    const memb = comps.find((c) => memOf[c]);
    if (memb) loc = "mem:" + memOf[memb];
    else if (hasInner && comps.includes(C.inner)) loc = "mem:" + C.inner;
    else if (peri && comps.length === 1 && comps[0] === C.ext) loc = C.ext;
    else if (peri && comps.includes(C.ext) && !comps.includes(C.cyt)) loc = "mem:" + C.ext; // outer membrane / cell wall
    else if (peri && comps.length > 1 && (comps.includes(peri) || comps.includes(C.ext))) loc = "mem:" + peri; // plasma (inner) membrane
    else if (comps.length === 1) loc = comps[0];
    else {
      const org = comps.filter((c) => c !== C.cyt && c !== C.ext);
      loc = "mem:" + (org.length ? org[0] : C.ext || comps[0]);
    }
    const key = loc + "#" + r.ss;
    let g = byKey.get(key);
    if (g === undefined) { byKey.set(key, (g = groups.length)); groups.push({ ss: r.ss, loc, rxns: [] }); }
    groups[g].rxns.push(j);
    groupOf[j] = g;
  });
  const nodes = groups.map((g, i) => ({ type: 2, ref: i, ss: g.ss, loc: g.loc, size: g.rxns.length, r: rad(g.rxns.length), x: 0, y: 0 }));
  const at = (loc) => nodes.filter((n) => n.loc === loc);

  // ---- organelles
  const orgs = [];
  for (const c of Object.keys(model.compartments)) {
    if (c === C.cyt || c === C.ext || (hasInner && c === C.inner) || c === peri || memOf[c]) continue;
    const inside = at(c), ring = at("mem:" + c);
    const isMito = hasInner && c === C.mito;
    const innerRing = isMito ? at("mem:" + C.inner) : null;
    if (!inside.length && !ring.length && !(innerRing && innerRing.length)) continue;
    const shape = buildOrganelle(inside, ring, ASPECT[role[c]] || 1.2, innerRing);
    if (!shape) return null;
    const members = [...inside, ...ring, ...(innerRing || [])];
    orgs.push({ c, role: role[c], ...shape, ring, innerRing, members, bound: { x: 0, y: 0, rx: shape.outer.rx + shape.pad + 0.2, ry: shape.outer.ry + shape.pad + 0.2 } });
  }
  orgs.sort((a, b) => b.bound.rx * b.bound.ry - a.bound.rx * a.bound.ry);
  // The nucleus is placed first and the ER immediately after it, so the ER can be put alongside and then
  // drawn wrapping it: their membranes are continuous, and two islands at opposite ends of the cell lie.
  const rank = (o) => (o.role === "nuc" ? 0 : o.role === "er" ? 1 : 2);
  orgs.sort((a, b) => rank(a) - rank(b));

  // ---- the cell
  const cyt = at(C.cyt), ext = C.ext ? at(C.ext) : [];
  // with a periplasm: inner membrane (cytosol <-> periplasm), periplasm, outer membrane (periplasm <-> outside)
  const plasma = peri ? at("mem:" + peri) : C.ext ? at("mem:" + C.ext) : [];
  const periIn = peri ? at(peri) : [], outer = peri ? at("mem:" + C.ext) : [];
  const padE = maxR(plasma);
  const dPeri = peri ? padE + maxR(periIn) + GAP + 0.25 : 0, dOuter = peri ? dPeri + maxR(periIn) + maxR(outer) + GAP + 0.25 : 0;
  const dOut = (peri ? dOuter + maxR(outer) : padE) + maxR(ext) + GAP + 0.3;
  let area = 0;
  for (const o of orgs) area += Math.PI * o.bound.rx * o.bound.ry;
  for (const n of cyt) area += Math.PI * (n.r + GAP) ** 2;
  let RY = Math.sqrt(area / 0.42 / (Math.PI * 1.5));
  let cell = null, placed = null, finalHoles = null;
  for (let it = 0; it < 80 && !cell; it++, RY *= 1.06) {
    const E = { x: 0, y: 0, rx: RY * 1.5, ry: RY };
    placed = [];
    let ok = true, spare = 0;
    for (const o of orgs) {
      const pref = PREF[o.role] || SPARE[spare++ % SPARE.length];
      let px = pref[0] * E.rx, py = pref[1] * E.ry;
      const nb = o.role === "er" && placed.find((q) => q.o.role === "nuc");
      if (nb) {   // beside the nucleus, hugging the upper/outer arc so the central cytosol stays open
        const side = nb.B.x <= 0 ? 1 : -1;
        px = nb.B.x + side * (nb.B.rx + o.bound.rx);
        py = nb.B.y;
      }
      const cand = [];
      for (let y = -E.ry; y <= E.ry; y += 0.6) for (let x = -E.rx; x <= E.rx; x += 0.6) cand.push([(x - px) ** 2 + (y - py) ** 2, x, y]);
      cand.sort((a, b) => a[0] - b[0]);
      const hit = cand.find(([, x, y]) => {
        const B = { ...o.bound, x, y };
        return ellipseInside(B, E, padE + 0.4) && placed.every((p) => ellipsesApart(B, p.B, 0.5));
      });
      if (!hit) { ok = false; break; }
      placed.push({ o, B: { ...o.bound, x: hit[1], y: hit[2] } });
    }
    if (!ok) continue;
    // Account for the perinuclear ER extension towards the nucleus so cytosolic nodes stay outside its drawn rim
    const nucPl = placed.find((q) => q.o.role === "nuc");
    const cytHoles = placed.map((p) => {
      if (p.o.role === "er" && nucPl) {
        const left = nucPl.B.x < p.B.x;
        const shift = Math.min(nucPl.o.outer.rx * 0.26, p.o.outer.rx * 0.26);
        return { x: p.B.x + (left ? -shift : shift), y: p.B.y, rx: p.B.rx + shift, ry: p.B.ry };
      }
      return p.B;
    });
    if (!packInside(cyt, E, padE + 0.3, cytHoles)) continue;
    if (!placeRing(plasma, E)) continue;
    if (peri) {
      if (!placeRing(periIn, { x: 0, y: 0, rx: E.rx + dPeri, ry: E.ry + dPeri }, 0.3)) continue;
      if (!placeRing(outer, { x: 0, y: 0, rx: E.rx + dOuter, ry: E.ry + dOuter }, -0.2)) continue;
    }
    const O = { x: 0, y: 0, rx: E.rx + dOut, ry: E.ry + dOut };
    if (!placeRing(ext, O, -Math.PI / 2 + 0.15)) continue;
    cell = { E, O };
    finalHoles = cytHoles;
  }
  if (!cell) return null;

  // ---- shared non-currency metabolite coupling between every pair of (location, pathway) groups
  const metGroups = new Map();
  groups.forEach((g, gi) => {
    for (const j of g.rxns) {
      for (const m of model.rxns[j].m) {
        if (index.currency[model.mets[m].b]) continue;
        if (!metGroups.has(m)) metGroups.set(m, new Set());
        metGroups.get(m).add(gi);
      }
    }
  });
  const pairW = new Map();
  for (const gs of metGroups.values()) {
    const arr = [...gs];
    if (arr.length < 2 || arr.length > 16) continue;
    for (let i = 0; i < arr.length; i++) for (let k = i + 1; k < arr.length; k++) {
      const a = Math.min(arr[i], arr[k]), b = Math.max(arr[i], arr[k]);
      const key = a * 10000 + b;
      pairW.set(key, (pairW.get(key) || 0) + 1);
    }
  }
  const weightOf = (a, b) => pairW.get(Math.min(a, b) * 10000 + Math.max(a, b)) || 0;

  // Orient each organelle's membrane ring(s) so its transport hub (or largest membrane pathway) faces the
  // central cytosol (e.g. mitochondrial "Transport reactions" on the left side of the mitochondrion), then
  // translate into cell coordinates BEFORE computing plasma/extracellular alignment and cytosolic targets.
  const orientRing = (arr, E, B) => {
    if (!arr || !arr.length) return;
    let best = 0;
    for (let i = 1; i < arr.length; i++) {
      const ti = index.isTransportSub[arr[i].ss], tb = index.isTransportSub[arr[best].ss];
      if ((ti && !tb) || (ti === tb && arr[i].size > arr[best].size)) best = i;
    }
    const ordered = best ? [...arr.slice(best), ...arr.slice(0, best)] : arr;
    const faceA = Math.atan2(-B.y / E.ry, -B.x / E.rx);
    placeRing(ordered, E, faceA, true);
  };
  for (const { o, B } of placed) {
    orientRing(o.ring, o.outer, B);
    if (o.inner && o.innerRing) orientRing(o.innerRing, o.inner, B);
    for (const n of o.members) { n.x += B.x; n.y += B.y; }
  }

  // ---- align concentric cell-envelope rings (plasma -> periplasm -> outer membrane -> extracellular)
  // Without this, each ring starts at an arbitrary subsystem index, putting Exchange/demand reactions
  // opposite plasma-membrane Transport reactions (140°-180° apart in 7 of 8 bundled GEMs) and drawing
  // a massive flux highway straight across the cell.
  const HUB_A = -Math.PI * 0.30; // upper-right (~-54°), clear of 12-o'clock compartment labels
  const wrapPos = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const alignEnvelopeRing = (ring, E, refNodes, fallbackPhase = HUB_A) => {
    if (!ring.length) return;
    const refArr = refNodes.filter((v) => v);
    const info = ring.map((u, idx) => {
      let sx = 0, sy = 0, sw = 0;
      for (const v of refArr) {
        const w = weightOf(u.ref, v.ref);
        if (!w) continue;
        const a = Math.atan2(v.y / E.ry, v.x / E.rx);
        sx += w * Math.cos(a); sy += w * Math.sin(a); sw += w;
      }
      return { u, idx, sw, ang: sw > 0 ? Math.atan2(sy, sx) : null };
    });
    // Pick the anchor hub: highest coupling to the reference ring(s), breaking ties by transport flag then size
    let anchor = info[0];
    for (let i = 1; i < info.length; i++) {
      const it = info[i];
      if (it.sw > anchor.sw
        || (it.sw === anchor.sw && index.isTransportSub[it.u.ss] && !index.isTransportSub[anchor.u.ss])
        || (it.sw === anchor.sw && index.isTransportSub[it.u.ss] === index.isTransportSub[anchor.u.ss] && it.u.size > anchor.u.size)) {
        anchor = it;
      }
    }
    const phase = anchor.ang !== null ? anchor.ang : fallbackPhase;
    const rest = info.filter((it) => it !== anchor);
    rest.sort((a, b) => {
      const da = a.ang !== null ? wrapPos(a.ang - phase) : Math.PI + (a.idx / ring.length) * 0.5;
      const db = b.ang !== null ? wrapPos(b.ang - phase) : Math.PI + (b.idx / ring.length) * 0.5;
      return (da - db) || (b.u.size - a.u.size);
    });
    const ordered = [anchor.u, ...rest.map((it) => it.u)];
    placeRing(ordered, E, phase, true);
  };

  // 1) Plasma membrane: anchor the main outer-facing transport hub (strongest coupling to outer/ext rings) at HUB_A
  if (plasma.length) {
    const outerPool = [...periIn, ...outer, ...ext];
    const orgMembers = placed.flatMap(({ o }) => o.members);
    const pInfo = plasma.map((u, idx) => {
      let outW = 0, sx = 0, sy = 0, sw = 0;
      for (const v of outerPool) outW += weightOf(u.ref, v.ref);
      for (const v of orgMembers) {
        const w = weightOf(u.ref, v.ref);
        if (!w) continue;
        const a = Math.atan2(v.y / cell.E.ry, v.x / cell.E.rx);
        sx += w * Math.cos(a); sy += w * Math.sin(a); sw += w;
      }
      return { u, idx, outW, sw, ang: sw > 0 ? Math.atan2(sy, sx) : null };
    });
    let pAnchor = pInfo[0];
    for (let i = 1; i < pInfo.length; i++) {
      const it = pInfo[i];
      if (it.outW > pAnchor.outW
        || (it.outW === pAnchor.outW && index.isTransportSub[it.u.ss] && !index.isTransportSub[pAnchor.u.ss])
        || (it.outW === pAnchor.outW && index.isTransportSub[it.u.ss] === index.isTransportSub[pAnchor.u.ss] && it.u.size > pAnchor.u.size)) {
        pAnchor = it;
      }
    }
    const pRest = pInfo.filter((it) => it !== pAnchor);
    pRest.sort((a, b) => {
      const da = a.ang !== null ? wrapPos(a.ang - HUB_A) : Math.PI + (a.idx / plasma.length) * 0.5;
      const db = b.ang !== null ? wrapPos(b.ang - HUB_A) : Math.PI + (b.idx / plasma.length) * 0.5;
      return (da - db) || (b.u.size - a.u.size);
    });
    placeRing([pAnchor.u, ...pRest.map((it) => it.u)], cell.E, HUB_A, true);
  }
  // 2) Align each outer ring radially to the already-placed inner envelope ring(s)
  const placedEnv = [...plasma];
  if (peri) {
    const ePeri = { x: 0, y: 0, rx: cell.E.rx + dPeri, ry: cell.E.ry + dPeri };
    const eOuter = { x: 0, y: 0, rx: cell.E.rx + dOuter, ry: cell.E.ry + dOuter };
    alignEnvelopeRing(periIn, ePeri, placedEnv, HUB_A);
    placedEnv.push(...periIn);
    alignEnvelopeRing(outer, eOuter, placedEnv, HUB_A);
    placedEnv.push(...outer);
  }
  alignEnvelopeRing(ext, cell.O, placedEnv, HUB_A);

  // ---- topology-guided cytosolic layout: place pathways next to the organelles and neighbours they exchange with
  if (cyt.length > 1) {
    const cytSet = new Set(cyt);
    const cytEdges = [];
    const cytAdj = new Map(cyt.map((n) => [n, []]));
    const ancSum = new Map(cyt.map((n) => [n, { x: 0, y: 0, w: 0 }]));
    for (const [key, w] of pairW) {
      const na = nodes[Math.floor(key / 10000)], nb = nodes[key % 10000];
      const aCyt = cytSet.has(na), bCyt = cytSet.has(nb);
      if (aCyt && bCyt) {
        cytEdges.push([na, nb, w]);
        cytAdj.get(na).push([nb, w]);
        cytAdj.get(nb).push([na, w]);
      } else if (aCyt !== bCyt) {
        const cn = aCyt ? na : nb, extN = aCyt ? nb : na;
        const a = ancSum.get(cn);
        // Pull slightly inward from the organelle/plasma node towards the open central arena
        a.x += extN.x * 0.78 * w;
        a.y += extN.y * 0.78 * w;
        a.w += w;
      }
    }
    const anchorPull = new Map();
    const pos = new Map();
    for (const n of cyt) {
      const a = ancSum.get(n);
      if (a.w > 0) {
        const ax = a.x / a.w, ay = a.y / a.w;
        anchorPull.set(n, { x: ax, y: ay, w: Math.min(4, Math.log1p(a.w)) });
        pos.set(n, { x: ax, y: ay });
      } else {
        pos.set(n, { x: 0, y: 0 });
      }
    }
    // 8 barycentre passes propagate organelle affinity to multi-hop cytosolic pathway communities
    for (let it = 0; it < 8; it++) {
      const next = new Map();
      for (const n of cyt) {
        const anc = anchorPull.get(n);
        let sx = anc ? anc.x * anc.w * 1.4 : 0, sy = anc ? anc.y * anc.w * 1.4 : 0, sw = anc ? anc.w * 1.4 : 0.25;
        for (const [nb, w] of cytAdj.get(n)) {
          const p = pos.get(nb), lw = Math.log1p(w);
          sx += p.x * lw; sy += p.y * lw; sw += lw;
        }
        next.set(n, { x: sx / sw, y: sy / sw });
      }
      for (const [n, p] of next) pos.set(n, p);
    }
    const targets = new Map();
    for (const n of cyt) {
      const p = pos.get(n), a = ancSum.get(n);
      targets.set(n, { x: p.x, y: p.y, prio: a.w * 2 + cytAdj.get(n).length * 0.4, allowShadow: false });
    }
    spreadInside(cyt, cell.E, padE + 0.3, finalHoles, { targets, cytEdges, anchorPull });
  }

  // ---- regions (draw order: back to front)
  const regions = [];
  if (peri) { // the outer membrane encloses the periplasm; the cytoplasm is drawn on top of it
    const R = dOuter + 0.1;
    regions.push({ loc: peri, comp: peri, x: 0, y: 0, rx: cell.E.rx + R, ry: cell.E.ry + R, lx: 0, ly: -cell.E.ry - R + 0.55, cell: true });
  }
  regions.push({ loc: C.cyt, comp: C.cyt, ...cell.E, lx: 0, ly: -cell.E.ry + padE + 0.75, cell: true });
  if (C.ext) regions.push({ loc: C.ext, comp: C.ext, x: 0, y: 0, rx: 0, ry: 0, lx: 0, ly: -cell.O.ry - maxR(ext) - 0.7, labelOnly: true });
  for (const { o, B } of placed) {
    // The organelles that are not simple vesicles get the shape that says what they are: the nuclear
    // envelope is two bilayers, the Golgi is a stack of cisternae, and the ER carries ribosomes.
    const reg = { loc: o.c, comp: o.c, x: B.x, y: B.y, rx: o.outer.rx, ry: o.outer.ry,
      lx: B.x, ly: B.y - o.outer.ry - o.pad - 0.45,
      double: o.role === "nuc" || undefined,
      stack: o.role === "golgi" ? 4 : undefined,
      ribo: o.role === "er" || undefined };
    const nucP = o.role === "er" && placed.find((q) => q.o.role === "nuc");
    if (nucP) {
      // Two outlines that just overlap, which is how the continuity is drawn in any textbook: the ER meets
      // the nuclear envelope and spreads away from it. Growing rather than moving the ellipse keeps the
      // ER's own reactions inside it.
      const left = nucP.B.x < B.x;
      const shift = Math.min(nucP.o.outer.rx * 0.26, o.outer.rx * 0.26);
      reg.x = B.x + (left ? -shift : shift);
      reg.rx = o.outer.rx + shift;
      reg.perinuclear = true;
      reg.riboFlip = !left;            // ribosomes crowd the end that faces the nucleus
    }
    regions.push(reg);
    if (o.inner) regions.push({ loc: "mem:" + C.inner, comp: C.inner, x: B.x, y: B.y, rx: o.inner.rx, ry: o.inner.ry, wavy: 18, noLabel: true });
  }
  const iN = regions.findIndex((r) => r.double), iR = regions.findIndex((r) => r.ribo);
  if (iN >= 0 && iR >= 0 && iN < iR) regions.splice(iR, 0, ...regions.splice(iN, 1));
  return { groups, groupOf, nodes, regions };
}

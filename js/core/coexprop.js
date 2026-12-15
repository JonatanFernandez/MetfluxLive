// Co-expression network propagation: "is this reaction moving as part of a coordinated programme, and who could be
// driving it?"  Works on data/<slug>/coexpression.bin (decodeCoexpression; tools/build_coexpression.py: COXPRESdb for yeast, PRECISE-1K
// for E. coli) and on a differential RNA-seq table (parseRnaDiffTable in reginfer.js).
//
// Method (random walk with restart / network propagation, Cowen et al. Nat Rev Genet 18:551, 2017):
//   S = D^-1/2 W D^-1/2 (degree-normalised), K = (1-a)(I - aS)^-1, f = K s   with s = the per-gene statistic.
//   · Neighbourhood support of gene i = f_i - K_ii s_i: what its co-expression neighbourhood says, without its own
//     change (K_ii ships in the file; a is fixed to meta.alpha because of that).
//   · Calibration, in two steps.  (1) The statistic is permuted among the measured network genes (the network is kept)
//     and each gene's support becomes z = (support - mean_perm) / sd_perm: this absorbs hub effects and any global
//     shift.  (2) Permutation treats genes as independent, which co-expressed genes never are, so z is inflated on real
//     data; an empirical null (median / MAD of all genes, Efron 2004) rescales it to zEmp, which carries the q values.
//     Validation (MetfluxTools validation/coexpression_demo.json): shuffled tables put 4-7 % of genes past |1.96|
//     on either scale; example 6's real table 48 % on z and 9 % on zEmp.
//   · Reaction pressure: GPR-weighted mean of its genes' zEmp.  The "own-free" version also removes what the other
//     genes of the same reaction contribute (subunits, operon mates): it asks whether the programme reaches beyond the
//     enzyme.  A reaction whose own change opposes its neighbourhood is flagged `discordant`.
//   · Candidate drivers of a reaction: the reaction's genes are propagated as a seed (soft neighbourhood p), each
//     curated regulon gets an enrichment z of its share of p against random gene sets of the same size, relative to
//     what a uniform seed gives (so hub-rich regulons are not favoured), and it is read together with the TF's activity
//     in the user's data (signed ULM, reginfer.ulm).  `joint` = the weaker of the two (min of zAssoc and |activity|):
//     a compact regulon that merely overlaps the module (RyhB around the TCA operons in ΔarcA) does not outrank the
//     regulator that actually changed (ArcA).  Signs matter here: the activity is only as good as the regulon signs.
// Pure ES module, zero DOM.
import { gprGeneWeights, ulm } from "./reginfer.js";
import { geneKey } from "./genekey.js";
import { fdr } from "./metcontrast.js";

// Gene keys (lower case, Greek letters spelled out) live in genekey.js, shared with reginfer.js.
export { geneKey };

/**
 * Decode data/<slug>/coexpression.bin (MetfluxTools build_coexpression.py `pack`, format 1) into the object of the
 * readable JSON kept in MetfluxTools (tools/coexpression/<slug>.json): { meta, genes, loci, kdiag, edges: {i, j, w} }.
 * Layout: "MFCX", format byte, 3 zero bytes, u32 LE header length, JSON header, then the u16 sequence
 * rowCount[n] jStep[m] w[m] kdiag[n] as two byte planes (low bytes, then high bytes).  Lossless against the JSON.
 * @param buf ArrayBuffer or a typed-array view (Node Buffer)
 */
export function decodeCoexpression(buf) {
  const u8 = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== "MFCX") throw new Error("coexpression.bin: bad magic");
  if (u8[4] !== 1) throw new Error(`coexpression.bin: format ${u8[4]} not supported`);
  const hl = u8[8] | (u8[9] << 8) | (u8[10] << 16) | (u8[11] * 2 ** 24);
  const h = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + hl)));
  const { n, m } = h, L = 2 * n + 2 * m, lo = 12 + hl, hi = lo + L;
  if (u8.length < hi + L) throw new Error("coexpression.bin: truncated");
  const v = (k) => u8[lo + k] | (u8[hi + k] << 8);
  const ei = new Int32Array(m), ej = new Int32Array(m), w = new Float64Array(m), kdiag = new Float64Array(n);
  let e = 0;
  for (let i = 0; i < n; i++) {
    const c = v(i);
    for (let r = 0; r < c; r++, e++) { ei[e] = i; ej[e] = v(n + e) + (r ? ej[e - 1] : i); }
  }
  if (e !== m) throw new Error("coexpression.bin: row counts do not add up");
  const ws = h.w.scale, ko = h.kdiag.offset, kd = Math.round(1 / h.kdiag.scale);
  const wd = Math.round(1 / ws);   // divide, not multiply: v / 100 is the double JSON.parse gives for the decimal
  for (let k = 0; k < m; k++) w[k] = v(n + m + k) / wd;
  for (let i = 0; i < n; i++) kdiag[i] = ko + v(n + 2 * m + i) / kd;
  return { meta: h.meta, genes: h.genes, loci: h.loci, kdiag, edges: { i: ei, j: ej, w } };
}

/** Build the in-memory network (CSR of S) from the decoded file (or the readable JSON of MetfluxTools). */
export function loadCoexpression(json) {
  const n = json.genes.length;
  const { i: ei, j: ej, w: ew } = json.edges;
  const deg = new Float64Array(n);
  for (let e = 0; e < ew.length; e++) { deg[ei[e]] += ew[e]; deg[ej[e]] += ew[e]; }
  const cnt = new Int32Array(n + 1);
  for (let e = 0; e < ew.length; e++) { cnt[ei[e] + 1]++; cnt[ej[e] + 1]++; }
  for (let i = 0; i < n; i++) cnt[i + 1] += cnt[i];
  const col = new Int32Array(cnt[n]), val = new Float64Array(cnt[n]), fill = cnt.slice(0, n);
  for (let e = 0; e < ew.length; e++) {
    const a = ei[e], b = ej[e], s = ew[e] / Math.sqrt(deg[a] * deg[b]);
    col[fill[a]] = b; val[fill[a]++] = s;
    col[fill[b]] = a; val[fill[b]++] = s;
  }
  const index = new Map();
  json.genes.forEach((g, i) => { const k = geneKey(g); if (!index.has(k)) index.set(k, i); });
  (json.loci || []).forEach((g, i) => { const k = geneKey(g); if (!index.has(k)) index.set(k, i); });
  return { n, genes: json.genes, loci: json.loci || [], kdiag: Float64Array.from(json.kdiag), rowPtr: cnt, col, val, deg,
    index, meta: json.meta, alpha: json.meta.alpha };
}

/** f = K s by fixed-point iteration f <- (1-a) s + a S f.  s: Float64Array(n).  tol is relative to max |s|. */
export function propagate(net, s, { alpha = net.alpha, tol = 1e-7, maxIter = 200 } = {}) {
  const { n, rowPtr, col, val } = net;
  let sMax = 0;
  for (let i = 0; i < n; i++) sMax = Math.max(sMax, Math.abs(s[i]));
  if (!sMax) return new Float64Array(n);
  const tolAbs = tol * sMax;
  let f = Float64Array.from(s, (x) => (1 - alpha) * x), g = new Float64Array(n);
  for (let it = 0; it < maxIter; it++) {
    let diff = 0;
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let p = rowPtr[i]; p < rowPtr[i + 1]; p++) acc += val[p] * f[col[p]];
      const v = (1 - alpha) * s[i] + alpha * acc;
      diff = Math.max(diff, Math.abs(v - f[i]));
      g[i] = v;
    }
    [f, g] = [g, f];
    if (diff < tolAbs) break;
  }
  return f;
}

/** Same as propagate for B vectors at once (row-major n x B), used by the permutation null. */
function propagateBatch(net, S, B, alpha, iters) {
  const { n, rowPtr, col, val } = net;
  let f = Float64Array.from(S, (x) => (1 - alpha) * x), g = new Float64Array(n * B);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      const oi = i * B;
      for (let b = 0; b < B; b++) g[oi + b] = (1 - alpha) * S[oi + b];
      for (let p = rowPtr[i]; p < rowPtr[i + 1]; p++) {
        const w = alpha * val[p], oj = col[p] * B;
        for (let b = 0; b < B; b++) g[oi + b] += w * f[oj + b];
      }
    }
    [f, g] = [g, f];
  }
  return f;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const normP = (z) => { // two-sided normal p
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const erfc = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return Math.min(1, erfc);
};

/**
 * Neighbourhood support of every network gene for a differential table.
 * @param rnaMap Map<lowerGene, {gene, log2fc, stat}> (parseRnaDiffTable) or Map<gene, number>
 * @returns { z: Float64Array, support, own (NaN = not measured), measured: Int32Array, nPerm, permF (n x nPerm), s }
 */
export function neighbourhoodSupport(net, rnaMap, { nPerm = 200, seed = 1, batch = 25, keepPerm = true, onProgress = null } = {}) {
  const { n, kdiag, alpha } = net;
  const s = new Float64Array(n), own = new Float64Array(n).fill(NaN);
  const meas = [];
  for (const [k, v] of rnaMap) {
    const i = net.index.get(geneKey(k));
    if (i === undefined || !Number.isNaN(own[i])) continue;
    const x = typeof v === "number" ? v : (Number.isFinite(v.stat) ? v.stat : v.log2fc);
    if (!Number.isFinite(x)) continue;
    own[i] = x; s[i] = x; meas.push(i);
  }
  // Centre the measured values.  The statistic is linear in s, so observed and permuted values shift by the same
  // vector and z is unchanged in exact arithmetic; centred, the permutation mean is exactly 0 (no Monte Carlo error),
  // the variance has no sum2/n - mean^2 cancellation, and a constant table gives z = 0 instead of noise / 1e-12.
  const vMean = meas.reduce((a, i) => a + s[i], 0) / Math.max(1, meas.length);
  for (const i of meas) s[i] -= vMean;
  const iters = Math.ceil(Math.log(1e-6) / Math.log(alpha));
  const f = propagate(net, s, { alpha });
  const support = Float64Array.from(f, (x, i) => x - kdiag[i] * s[i]);
  const vals = meas.map((i) => s[i]);
  const rnd = mulberry32(seed);
  const sum2 = new Float64Array(n);
  // permF / permS (n x nPerm each) are only needed for the own-free reaction test; the app's worker skips them
  const permF = keepPerm ? new Float64Array(n * nPerm) : null, permS = keepPerm ? new Float64Array(n * nPerm) : null;
  for (let b0 = 0; b0 < nPerm; b0 += batch) {
    const B = Math.min(batch, nPerm - b0), S = new Float64Array(n * B);
    for (let b = 0; b < B; b++) {
      const v = vals.slice();
      for (let k = v.length - 1; k > 0; k--) { const r = Math.floor(rnd() * (k + 1)); [v[k], v[r]] = [v[r], v[k]]; }
      meas.forEach((i, k) => { S[i * B + b] = v[k]; });
    }
    const F = propagateBatch(net, S, B, alpha, iters);
    for (let i = 0; i < n; i++) for (let b = 0; b < B; b++) {
      const x = F[i * B + b] - kdiag[i] * S[i * B + b];
      sum2[i] += x * x;
      if (keepPerm) { permF[i * nPerm + b0 + b] = F[i * B + b]; permS[i * nPerm + b0 + b] = S[i * B + b]; }
    }
    if (onProgress) onProgress(b0 + B, nPerm);
  }
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const sd = Math.sqrt(sum2[i] / nPerm);
    z[i] = sd > 1e-12 ? support[i] / sd : 0;
  }
  // Empirical null (Efron, JASA 99:96, 2004).  The permutation treats genes as independent; in real data co-expressed
  // genes always move together, so the permutation z is inflated everywhere (about half the genes pass |z| > 1.96 on
  // example 6's table, 4-6 % on the same table shuffled).  Centre and scale it with the median and the MAD of all
  // genes: zEmp asks "more coordinated than is usual in this experiment?", and that is what gets a q value.
  const sorted = [...z].sort((a, b) => a - b), med = sorted[n >> 1];
  const mad = [...z].map((x) => Math.abs(x - med)).sort((a, b) => a - b)[n >> 1] * 1.4826 || 1;
  const nullScale = Math.max(1, mad);
  const zEmp = Float64Array.from(z, (x) => (x - med) / nullScale);
  const rows = [...zEmp].map((x, i) => ({ i, p: normP(x) }));
  fdr(rows);
  const q = new Float64Array(n);
  for (const r of rows) q[r.i] = r.q;
  return { z, zEmp, q, nullCentre: med, nullScale, support, own, s, f, measured: Int32Array.from(meas), nPerm, permF, permS, alpha };
}

/**
 * Rename the keys of a differential table that are loci (yeast ORFs such as YOL058W, worm sequence names, fly CG
 * numbers) to the network's gene symbol, which is how regulon files and most GPR rules name genes.  Keys already
 * written as symbols, and keys the network does not know, are kept as they are; a locus whose symbol is also in the
 * table is left alone (no gene counted twice).  Values keep the original name in `locus`.
 * @param map Map<geneKey, { gene, log2fc, stat, q }> (reginfer.parseRnaDiffTable)
 * @returns { map, nRenamed }
 */
export function renameLociToSymbols(net, map) {
  const out = new Map();
  let nRenamed = 0;
  const symbolsInTable = new Set();
  for (const k of map.keys()) { const i = net.index.get(geneKey(k)); if (i !== undefined && geneKey(net.genes[i]) === geneKey(k)) symbolsInTable.add(i); }
  for (const [k, v] of map) {
    const i = net.index.get(geneKey(k));
    const sym = i === undefined ? null : net.genes[i];
    if (!sym || geneKey(sym) === geneKey(k) || symbolsInTable.has(i) || out.has(geneKey(sym))) { if (!out.has(k)) out.set(k, v); continue; }
    out.set(geneKey(sym), v && typeof v === "object" ? { ...v, gene: sym, locus: v.gene ?? k } : v);
    nRenamed++;
  }
  return { map: out, nRenamed };
}

/** Network genes of a reaction (GPR tokens resolved through symbols and loci) with their GPR weights. */
export function reactionGenes(net, model, rxnIdx, offGenes = null) {
  const r = model.rxns[rxnIdx];
  if (!r?.g) return [];
  const out = new Map();
  for (const [tok, w] of gprGeneWeights(r.g, offGenes)) {
    const i = net.index.get(geneKey(tok));
    if (i !== undefined) out.set(i, (out.get(i) || 0) + w);
  }
  return [...out].map(([i, w]) => ({ i, gene: net.genes[i], w }));
}

/** Column K e_h for each h (exact, by propagation), used to strip a reaction's own genes from its support. */
function kernelColumns(net, idxs) {
  return idxs.map((h) => { const e = new Float64Array(net.n); e[h] = 1; return propagate(net, e); });
}

/**
 * Regulatory pressure on reactions.  z = GPR-weighted mean of the genes' leave-self-out z (fast, every reaction);
 * with { ownFree: true } also the leave-reaction-out z (exact, one propagation per gene of the reaction).
 * @returns [{ rxn, id, z, zOwnFree?, own, nGenes, nMeasured, genes }]
 */
export function reactionPressure(net, model, sup, { rxns = null, ownFree = false, offGenes = null } = {}) {
  const list = rxns || model.rxns.map((_, j) => j);
  const out = [];
  const { nPerm, permF, permS, f, s } = sup;
  if (ownFree && !permF) throw new Error("reactionPressure: ownFree needs neighbourhoodSupport(..., { keepPerm: true })");
  for (const j of list) {
    const rg = reactionGenes(net, model, j, offGenes);
    if (!rg.length) continue;
    let wz = 0, ws = 0, wo = 0, wom = 0, nMeas = 0;
    for (const { i, w } of rg) {
      wz += w * sup.zEmp[i]; ws += w;
      if (!Number.isNaN(sup.own[i])) { wo += w * sup.own[i]; wom += w; nMeas++; }
    }
    // z: GPR-weighted mean of the genes' zEmp (a mean, not a Stouffer sum: genes of one enzyme are co-expressed)
    const row = { rxn: j, id: model.rxns[j].id, z: wz / ws, own: wom > 0 ? wo / wom : NaN, nGenes: rg.length, nMeasured: nMeas,
      genes: rg.map(({ i, w }) => ({ gene: net.genes[i], w, z: sup.zEmp[i], q: sup.q[i], own: sup.own[i] })) };
    // the reaction moves against its neighbourhood: measured, both clearly non-zero, opposite signs
    row.discordant = nMeas > 0 && Math.abs(row.z) >= 1.96 && Math.abs(row.own) >= 1.96 && Math.sign(row.z) !== Math.sign(row.own);
    if (ownFree) {
      const idx = rg.map((g) => g.i), cols = kernelColumns(net, idx);
      // support_R = sum_g w_g (f_g - sum_h K_gh s_h); same on every permutation
      const supR = (F, Sv) => rg.reduce((acc, { i, w }) => acc + w * (F(i) - idx.reduce((a, h, q) => a + cols[q][i] * Sv(h), 0)), 0) / ws;
      const obs = supR((i) => f[i], (h) => s[h]);
      let m2 = 0;   // centred values: the permutation mean is exactly 0
      for (let b = 0; b < nPerm; b++) {
        const x = supR((i) => permF[i * nPerm + b], (h) => permS[h * nPerm + b]);
        m2 += x * x;
      }
      const sdR = Math.sqrt(m2 / nPerm), zPerm = sdR > 1e-12 ? obs / sdR : 0;
      row.zOwnFree = (zPerm - sup.nullCentre) / sup.nullScale;   // same empirical null as the genes
    }
    out.push(row);
  }
  // reaction-level q (BH over the reactions listed), for the map's halo; the genes keep their own q
  for (const r of out) r.p = normP(r.z);
  fdr(out);
  for (const r of out) delete r.p;
  return out;
}

/** f = K u for a uniform seed (sum 1), cached on the network: what any seed "expects" to reach by degree alone. */
export function uniformBaseline(net) {
  return net._base || (net._base = propagate(net, new Float64Array(net.n).fill(1 / net.n)));
}

/**
 * Reactions co-regulated with a seed (a reaction's genes, or a regulator's targets), by network proximity alone:
 * no RNA-seq needed.  The seed (weights summing to 1) is propagated; each gene's enrichment is f_g / base_g, the
 * mass it receives relative to a uniform seed of the same total (1 = what a random seed gives; corrects for hubs).
 * A reaction's score is the GPR-weighted mean of log2 enrichment over its genes outside the seed; reactions whose
 * genes are all in the seed (same enzyme, isoforms sharing the GPR) are returned apart as `shared`.  For a regulon
 * seed (`includeSeed`), the targets are the module and count too: their reactions rank by the same score, and
 * `nSeed` > 0 marks them, so known targets and their non-target co-expression partners can be told apart.
 * @param seed Map<networkIndex, weight>
 * @returns { rows: [{ rxn, log2e, genes:[{gene, log2e}] }] (best first, log2e >= minLog2, at most perGeneSet reactions
 *   per distinct gene set), shared: [rxn], seedGenes }
 */
export function coregulatedReactions(net, model, seed, { exclude = null, limit = 40, minLog2 = 1, perGeneSet = Infinity, includeSeed = false, offGenes = null } = {}) {
  const s = new Float64Array(net.n);
  let tot = 0;
  for (const w of seed.values()) tot += w;
  if (!(tot > 0)) return { rows: [], shared: [], seedGenes: [] };
  for (const [i, w] of seed) s[i] = w / tot;
  const f = propagate(net, s), base = uniformBaseline(net);
  const rows = [], shared = [];
  for (let j = 0; j < model.rxns.length; j++) {
    if (exclude && exclude.has(j)) continue;
    const rg = reactionGenes(net, model, j, offGenes);
    if (!rg.length) continue;
    let acc = 0, ws = 0, nSeed = 0;
    const genes = [];
    for (const { i, w, gene } of rg) {
      const inSeed = seed.has(i);
      if (inSeed) nSeed++;
      if (inSeed && !includeSeed) continue;
      const l = Math.log2(Math.max(1e-12, f[i] / base[i]));
      acc += w * l; ws += w; genes.push({ gene, log2e: l, seed: inSeed });
    }
    if (!ws) { shared.push(j); continue; }
    const log2e = acc / ws;
    if (log2e >= minLog2) rows.push({ rxn: j, log2e, nSeed, genes: genes.sort((a, b) => b.log2e - a.log2e) });
  }
  rows.sort((a, b) => b.log2e - a.log2e);
  // one enzyme often catalyses many reactions (human CYP51A1: 7); perGeneSet keeps the list from being one gene
  const seen = new Map(), kept = [];
  for (const r of rows) {
    const key = r.genes.map((g) => g.gene).sort().join("|"), k = seen.get(key) || 0;
    if (k >= perGeneSet) continue;
    seen.set(key, k + 1); kept.push(r);
    if (kept.length >= limit) break;
  }
  return { rows: kept, shared, seedGenes: [...seed.keys()].map((i) => net.genes[i]) };
}

/**
 * The gene network around a seed, for drawing: the seed genes most central to their own module (largest propagated
 * mass, at most maxSeed), then the genes outside the seed most enriched by the propagation (log2 f/base >= minLog2, as
 * in coregulatedReactions; from the kept core when the seed was cut).  When `metabolic` (Set of network indices with a model reaction) is given, up to half of the
 * non-seed places go to metabolic genes first, so the picture links back to reactions; the rest are the best of any
 * kind (regulators, transporters, unannotated partners).  Edges: the network edges among the chosen genes (weight =
 * the co-expression z of the file), thinned to each node's `maxEdges` strongest so the drawing stays legible; the
 * thinning keeps an edge if either end wants it, so no node loses all its edges to the subgraph.
 * @returns { nodes: [{ i, gene, seed, log2e, metabolic }], edges: [{ a, b, w }] (a, b: positions in nodes) }
 */
export function geneNeighbourhood(net, seed, { maxNodes = 50, maxSeed = 20, minLog2 = 1, metabolic = null, maxEdges = 3 } = {}) {
  const s = new Float64Array(net.n);
  let tot = 0;
  for (const w of seed.values()) tot += w;
  if (!(tot > 0)) return { nodes: [], edges: [] };
  for (const [i, w] of seed) s[i] = w / tot;
  let f = propagate(net, s);
  const base = uniformBaseline(net);
  const seeds = [...seed.keys()].sort((a, b) => f[b] - f[a]).slice(0, maxSeed);
  // a large regulon (yeast Gcn4: 1108 targets) spreads its mass so thin that no outside gene reaches twice a random
  // seed; its drawing is then its co-expressed core (the seeds kept) and what that core pulls in, outside the regulon
  if (seeds.length < seed.size) {
    s.fill(0);
    for (const i of seeds) s[i] = 1 / seeds.length;
    f = propagate(net, s);
  }
  const l2 = (i) => Math.log2(Math.max(1e-12, f[i] / base[i]));
  const cand = [];
  for (let i = 0; i < net.n; i++) if (!seed.has(i) && f[i] > 0) { const l = l2(i); if (l >= minLog2) cand.push([i, l]); }
  cand.sort((a, b) => b[1] - a[1]);
  const free = Math.max(0, maxNodes - seeds.length), pick = new Set();
  if (metabolic) for (const [i] of cand) { if (pick.size >= Math.ceil(free / 2)) break; if (metabolic.has(i)) pick.add(i); }
  for (const [i] of cand) { if (pick.size >= free) break; pick.add(i); }
  const order = [...seeds, ...cand.filter(([i]) => pick.has(i)).map(([i]) => i)];
  const pos = new Map(order.map((i, k) => [i, k]));
  const nodes = order.map((i) => ({ i, gene: net.genes[i], seed: seed.has(i), log2e: l2(i), metabolic: !!metabolic?.has(i) }));
  // induced subgraph; raw weight back from the normalised CSR value (val = w / sqrt(deg_a deg_b))
  const all = [], byNode = nodes.map(() => []);
  for (const [i, a] of pos) {
    for (let p = net.rowPtr[i]; p < net.rowPtr[i + 1]; p++) {
      const b = pos.get(net.col[p]);
      if (b === undefined || b <= a) continue;
      const e = { a, b, w: net.val[p] * Math.sqrt(net.deg[i] * net.deg[net.col[p]]) };
      all.push(e); byNode[a].push(e); byNode[b].push(e);
    }
  }
  const keep = new Set();
  for (const list of byNode) list.sort((x, y) => y.w - x.w).slice(0, maxEdges).forEach((e) => keep.add(e));
  return { nodes, edges: all.filter((e) => keep.has(e)) };
}

/**
 * Force-directed layout (Fruchterman & Reingold, Softw Pract Exper 21:1129, 1991) in the unit square, deterministic
 * (seeded start), edge attraction scaled by weight, plus a weak pull to the centre so genes joined to the drawing only
 * through genes left out of it do not drift to the border.  `anchor` (Set of node positions) pulls those six times
 * harder: a reaction's own one or two genes sit in the middle of their neighbourhood.
 * @returns { x: Float64Array, y: Float64Array } in [0, 1]
 */
export function forceLayout(n, edges, { iter = 400, seed = 7, gravity = 0.06, anchor = null } = {}) {
  const rnd = mulberry32(seed), x = new Float64Array(n), y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = 2 * Math.PI * rnd(), r = 0.3 * Math.sqrt(rnd()); x[i] = 0.5 + r * Math.cos(a); y[i] = 0.5 + r * Math.sin(a); }
  if (n < 2) return { x: x.fill(0.5), y: y.fill(0.5) };
  const k = Math.sqrt(1 / n), wMax = Math.max(1e-9, ...edges.map((e) => e.w));
  const dx = new Float64Array(n), dy = new Float64Array(n);
  for (let it = 0; it < iter; it++) {
    const temp = 0.1 * (1 - it / iter) + 0.002;
    dx.fill(0); dy.fill(0);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let ux = x[i] - x[j], uy = y[i] - y[j], d2 = ux * ux + uy * uy;
      if (d2 < 1e-10) { ux = (rnd() - 0.5) * 1e-3; uy = (rnd() - 0.5) * 1e-3; d2 = ux * ux + uy * uy; }
      const rep = (k * k) / d2;
      dx[i] += ux * rep; dy[i] += uy * rep; dx[j] -= ux * rep; dy[j] -= uy * rep;
    }
    for (const { a, b, w } of edges) {
      const ux = x[a] - x[b], uy = y[a] - y[b], d = Math.sqrt(ux * ux + uy * uy) || 1e-6;
      const att = (d / k) * (0.4 + 0.6 * w / wMax);
      dx[a] -= ux * att; dy[a] -= uy * att; dx[b] += ux * att; dy[b] += uy * att;
    }
    for (let i = 0; i < n; i++) {
      const gr = anchor?.has(i) ? 6 * gravity : gravity;
      dx[i] -= gr * (x[i] - 0.5) * n; dy[i] -= gr * (y[i] - 0.5) * n;
      const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1e-9, step = Math.min(d, temp);
      x[i] += (dx[i] / d) * step; y[i] += (dy[i] / d) * step;
    }
  }
  // rescale to fill the square
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); y0 = Math.min(y0, y[i]); y1 = Math.max(y1, y[i]); }
  const sx = x1 - x0 || 1, sy = y1 - y0 || 1;
  for (let i = 0; i < n; i++) { x[i] = (x[i] - x0) / sx; y[i] = (y[i] - y0) / sy; }
  return { x, y };
}

/** Seed for coregulatedReactions from a reaction (its GPR genes, GPR weights) or a list of gene names (equal weights). */
export function seedFromReaction(net, model, j, offGenes = null) {
  return new Map(reactionGenes(net, model, j, offGenes).map(({ i, w }) => [i, w]));
}
export function seedFromGenes(net, genes) {
  const m = new Map();
  for (const g of genes) { const i = net.index.get(geneKey(g)); if (i !== undefined) m.set(i, 1); }
  return m;
}

/**
 * Candidate drivers of the pressure on one reaction.
 * @param tfActivity output of reginfer.ulm on the same table (optional): adds the TF's activity in the user's data.
 * @returns [{ tf, zAssoc, qAssoc, nIn, direct, activity, qActivity, topTargets }]
 */
export function pressureCandidates(net, model, regulons, rxnIdx, { tfActivity = null, minTargets = 5, offGenes = null } = {}) {
  const rg = reactionGenes(net, model, rxnIdx, offGenes);
  if (!rg.length) return [];
  const seed = new Float64Array(net.n);
  const tot = rg.reduce((a, g) => a + g.w, 0);
  for (const { i, w } of rg) seed[i] = w / tot;
  const p = propagate(net, seed);
  const base = uniformBaseline(net);
  const own = new Set(rg.map((g) => g.i));
  const rel = new Float64Array(net.n);
  const pool = [];
  for (let i = 0; i < net.n; i++) if (!own.has(i)) { rel[i] = p[i] / base[i]; pool.push(rel[i]); }
  const N = pool.length, mu = pool.reduce((a, x) => a + x, 0) / N;
  const v = pool.reduce((a, x) => a + (x - mu) ** 2, 0) / N;
  const act = new Map((tfActivity || []).map((t) => [t.tf.toLowerCase(), t]));
  const ownGenes = new Set(rg.map((g) => geneKey(g.gene)));
  const out = [];
  for (const [tf, flat] of regulons.tfs) {
    const tg = new Set();
    let direct = false;
    for (let k = 0; k < flat.length; k += 2) {
      const g = geneKey(regulons.genes[flat[k]]);
      if (ownGenes.has(g)) direct = true;
      const i = net.index.get(geneKey(g));
      if (i !== undefined && !own.has(i)) tg.add(i);
    }
    const m = tg.size;
    if (m < minTargets) continue;
    let sum = 0;
    const tops = [];
    for (const i of tg) { sum += rel[i]; tops.push([i, rel[i]]); }
    const sd = Math.sqrt(m * v * (N - m) / (N - 1));
    const zAssoc = (sum - m * mu) / sd;
    tops.sort((a, b) => b[1] - a[1]);
    const a = act.get(tf.toLowerCase());
    out.push({ tf, zAssoc, nIn: m, direct,
      activity: a ? a.score : NaN, qActivity: a ? a.q : NaN,
      topTargets: tops.slice(0, 6).map(([i]) => net.genes[i]) });
  }
  // one-sided enrichment: only regulons concentrated in the neighbourhood are candidates
  for (const o of out) o.p = o.zAssoc > 0 ? normP(o.zAssoc) / 2 : 1;
  fdr(out);
  for (const o of out) {
    o.qAssoc = o.q; delete o.p; delete o.q;
    // joint evidence = the weaker of the two: regulon concentrated around the reaction AND TF active in these data
    o.joint = Number.isFinite(o.activity) ? Math.min(o.zAssoc, Math.abs(o.activity)) : NaN;
    o.supported = o.qAssoc < 0.05 && o.qActivity < 0.05;
  }
  out.sort((a, b) => b.zAssoc - a.zAssoc);
  return out;
}

/** Convenience: signed TF activity on the same table (reginfer.ulm with the table's stat). */
export function tfActivityFromTable(regulons, rnaMap) {
  const vals = new Map();
  for (const [k, v] of rnaMap) vals.set(k, typeof v === "number" ? v : (Number.isFinite(v.stat) ? v.stat : v.log2fc));
  return ulm(regulons, vals, { minTargets: 5 });
}

/**
 * A differential table summarised by co-expression module (data/<slug>/coexmodules.json, MetfluxTools
 * build_coexpression_modules.mjs): does a whole programme move?  Per module, the mean statistic of its measured genes
 * (the table's stat, else log2FC) against the mean of all measured network genes, as a z with the standard error of a
 * random set of that size (competitive test).  Genes of a module are correlated by construction, which that standard
 * error ignores, so the z values are inflated like the per-gene ones of neighbourhoodSupport; the same empirical null
 * (median / MAD over all modules, Efron 2004) rescales them to zEmp, which carries p and the BH q.
 * Weighted sets (iModulons: `w` = the gene's signed weight in the component, PRECISE-1K M): z = Σ w r / √Σ w² over
 * the measured genes, so genes weighted against the rest count against it, and meanFc becomes the component's
 * activity change by least squares on its own genes, Σ w log2FC / Σ w² (Sastry et al., Nat Commun 10:5536, 2019:
 * activities are fitted on all components at once; this is that fit for one component alone).  Unweighted, w = 1:
 * z = mean score × √k and meanFc = mean log2FC.
 * @param modules [{ genes: [symbol], w?: [weight] }] in the file's order
 * @returns [{ mod, nMeas, mean, meanFc, z, zEmp, p, q }] in module order (modules with < minMeas measured genes: z NaN)
 */
/** Normal quantile of (r) / n (Acklam's rational approximation, |error| < 1.2e-9). */
function probit(r, n) {
  const p = r / n, a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r2 = q * q;
  return (((((a[0] * r2 + a[1]) * r2 + a[2]) * r2 + a[3]) * r2 + a[4]) * r2 + a[5]) * q / (((((b[0] * r2 + b[1]) * r2 + b[2]) * r2 + b[3]) * r2 + b[4]) * r2 + 1);
}

export function moduleScores(net, modules, rnaMap, { minMeas = 5 } = {}) {
  const x = new Float64Array(net.n).fill(NaN), fc = new Float64Array(net.n).fill(NaN);
  for (const [k, v] of rnaMap) {
    const i = net.index.get(geneKey(k));
    if (i === undefined || !Number.isNaN(x[i])) continue;
    const val = typeof v === "number" ? v : (Number.isFinite(v.stat) ? v.stat : v.log2fc);
    if (!Number.isFinite(val)) continue;
    x[i] = val; fc[i] = typeof v === "number" ? v : v.log2fc;
  }
  // normal scores of the ranks (van der Waerden): a handful of genes with an extreme t (ΔarcA: |t| > 40) must not
  // decide a 20-gene module's mean; on shuffled tables raw values gave 2-3 % of modules at q < 0.05, ranks ~0
  const meas = [];
  for (let i = 0; i < net.n; i++) if (Number.isFinite(x[i])) meas.push(i);
  meas.sort((a, b) => x[a] - x[b]);
  for (let r = 0; r < meas.length; r++) {
    let e = r;
    while (e + 1 < meas.length && x[meas[e + 1]] === x[meas[r]]) e++;
    const sc = probit((r + e) / 2 + 0.5, meas.length);
    for (let k = r; k <= e; k++) x[meas[k]] = sc;
    r = e;
  }
  const mu = 0, sd = 1;
  const rows = modules.map((m, mod) => {
    let k = 0, a = 0, ww = 0, f = 0, wf = 0;
    const seen = new Set();
    m.genes.forEach((g, r) => {
      const i = net.index.get(geneKey(g)), w = m.w ? m.w[r] : 1;
      if (i === undefined || seen.has(i) || !Number.isFinite(x[i]) || !w) return;
      seen.add(i);
      k++; a += w * (x[i] - mu); ww += w * w;
      if (Number.isFinite(fc[i])) { f += w * fc[i]; wf += w * w; }
    });
    return { mod, nMeas: k, mean: ww ? a / Math.sqrt(ww) / Math.sqrt(k) : NaN, meanFc: wf ? f / wf : NaN,
      z: k >= minMeas && ww ? a / sd / Math.sqrt(ww) : NaN };
  });
  const zs = rows.map((r) => r.z).filter(Number.isFinite).sort((a, b) => a - b);
  const med = zs.length ? zs[zs.length >> 1] : 0;
  // as for the genes (neighbourhoodSupport): the empirical null may widen the scale, never narrow it below the
  // theoretical 1 (many ties or few modules give a small MAD, which would inflate every zEmp)
  const mad = Math.max(1, zs.map((z) => Math.abs(z - med)).sort((a, b) => a - b)[zs.length >> 1] * 1.4826 || 1);
  const tested = [];
  for (const r of rows) {
    r.zEmp = Number.isFinite(r.z) ? (r.z - med) / mad : NaN;
    r.p = Number.isFinite(r.zEmp) ? normP(r.zEmp) : NaN;
    if (Number.isFinite(r.p)) tested.push(r);
  }
  fdr(tested);
  for (const r of rows) if (!Number.isFinite(r.q)) r.q = NaN;
  return rows;
}

export const _test = { normP, mulberry32 };

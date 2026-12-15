// Co-expression propagation (js/core/coexprop.js; data/<slug>/coexpression.bin for the 8 organisms, from
// MetfluxTools build_coexpression.py: COXPRESdb for the eukaryotes, PRECISE-1K for E. coli).  The biological checks reuse example 6's table (ΔarcA vs WT, GSE153906); the yeast
// Gcn4 case lives in MetfluxTools validation/coexpression_demo.mjs (it needs the GEO counts in tools/cache).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseRnaDiffTable, ulm, summarizeRnaOnModel } from "../js/core/reginfer.js";
import { decodeCoexpression, loadCoexpression, renameLociToSymbols, propagate, neighbourhoodSupport, reactionPressure, pressureCandidates, tfActivityFromTable, geneKey,
  coregulatedReactions, seedFromReaction, seedFromGenes, geneNeighbourhood, forceLayout, moduleScores } from "../js/core/coexprop.js";
import { buildCoexprLayerData } from "../js/core/maplayers.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
// the shipped network: data/<slug>/coexpression.bin (binary packing of MetfluxTools tools/coexpression/<slug>.json)
const CXF = (slug) => decodeCoexpression(fs.readFileSync(path.join(ROOT, `data/${slug}/coexpression.bin`)));

// 1. files: licence, method, sizes, every gene connected, diag(K) in its theoretical range [1-a, 1), and most of the
//    model's GPR genes resolve to a node (COXPRESdb leaves some genes out: rat Pkm, human NPC1L1...).  Where the
//    MetfluxTools checkout sits in tools/, the binary must decode to its readable JSON exactly.
const SLUGS = ["ecoli-gem", "yeast-gem", "human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "fruitfly-gem", "worm-gem"];
for (const slug of SLUGS) {
  const raw = CXF(slug);
  assert.ok(raw.meta.license && raw.meta.citation && raw.meta.source, `${slug}: licence, citation and source in meta`);
  assert.equal(raw.meta.k, 25); assert.equal(raw.meta.alpha, 0.5);
  assert.equal(raw.genes.length, raw.kdiag.length); assert.equal(raw.genes.length, raw.loci.length);
  assert.ok(raw.edges.i.every((a, e) => a < raw.edges.j[e]), "edges stored once, i < j");
  assert.ok(raw.kdiag.every((x) => x >= 0.5 - 1e-9 && x < 1), "K_ii between 1-a and 1");
  const net = loadCoexpression(raw);
  assert.ok([...net.deg].every((d) => d > 0), "no isolated gene");
  assert.ok(fs.statSync(path.join(ROOT, `data/${slug}/coexpression.bin`)).size < 2.5e6, "small enough to ship");
  const src = path.join(ROOT, `tools/coexpression/${slug}.json`);
  if (fs.existsSync(src)) {
    const js = JSON.parse(fs.readFileSync(src, "utf8"));
    assert.deepEqual(raw.meta, js.meta); assert.deepEqual(raw.genes, js.genes); assert.deepEqual(raw.loci, js.loci);
    for (const k of ["i", "j", "w"]) assert.ok(raw.edges[k].length === js.edges[k].length && raw.edges[k].every((x, e) => x === js.edges[k][e]), `${slug}: edges.${k} identical to the JSON`);
    assert.ok(raw.kdiag.every((x, i) => Math.abs(x - js.kdiag[i]) < 1e-12), `${slug}: kdiag identical to the JSON`);
  }
  const model = J(`data/${slug}/model.json`), gpr = new Set();
  for (const r of model.rxns) if (r.g) for (const tok of r.g.match(/[^\s()]+/g)) if (!/^(and|or)$/i.test(tok)) gpr.add(tok);
  const hit = [...gpr].filter((g) => net.index.has(geneKey(g))).length / gpr.size;
  assert.ok(hit > 0.84, `${slug}: ${(100 * hit).toFixed(1)} % of GPR genes in the network`);
}
assert.ok(loadCoexpression(CXF("fruitfly-gem")).index.has(geneKey("Gycα99B")), "Greek letters match their spelled-out form");
assert.throws(() => decodeCoexpression(new Uint8Array(16)), /magic/);
console.log("ok   1. coexpression.bin for the 8 organisms: decodes to the MetfluxTools JSON exactly; meta, structure, size, GPR genes resolved (Greek letters spelled out)");

// 2. the stored diag(K) is what propagation gives (leave-self-out depends on it)
{
  const net = loadCoexpression(CXF("ecoli-gem"));
  for (const g of ["sdhC", "arcA", "thrA", "b0002"]) {
    const i = net.index.get(g.toLowerCase());
    assert.ok(i !== undefined, `${g} resolves (symbol or locus)`);
    const e = new Float64Array(net.n); e[i] = 1;
    const col = propagate(net, e, { tol: 1e-10 });
    assert.ok(Math.abs(col[i] - net.kdiag[i]) < 2e-5, `${g}: K_ii by propagation ${col[i]} vs stored ${net.kdiag[i]}`);
  }
}
console.log("ok   2. stored diag(K) matches the propagation kernel");

// 3. calibration and the ΔarcA contrast (example 6)
{
  const model = J("data/ecoli-gem/model.json"), reg = J("data/ecoli-gem/regulons.json");
  const net = loadCoexpression(CXF("ecoli-gem"));
  const rna = parseRnaDiffTable(fs.readFileSync(path.join(ROOT, "data/demos/reg_arca_gse153906.tsv"), "utf8")).map;
  const pct = (z) => (100 * [...z].filter((x) => Math.abs(x) > 1.96).length) / z.length;
  // shuffled labels: no structure, ~5 % past 1.96, almost nothing at q < 0.05
  const keys = [...rna.keys()], vals = [...rna.values()];
  let a = 7; const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let k = vals.length - 1; k > 0; k--) { const r = Math.floor(rnd() * (k + 1)); [vals[k], vals[r]] = [vals[r], vals[k]]; }
  const sh = neighbourhoodSupport(net, new Map(keys.map((k, i) => [k, vals[i]])), { nPerm: 100 });
  assert.ok(pct(sh.zEmp) > 2 && pct(sh.zEmp) < 8, `shuffled table: ${pct(sh.zEmp).toFixed(1)} % of genes past |1.96|`);
  assert.ok([...sh.q].filter((x) => x < 0.05).length <= 10, "shuffled table: almost no gene at q < 0.05");
  // real table: the permutation z is inflated (genes are not independent), the empirical null brings it back
  const sup = neighbourhoodSupport(net, rna, { nPerm: 100 });
  // what the app's worker runs (no permutation matrices kept, progress reported) gives the same answer
  const prog = [];
  const lite = neighbourhoodSupport(net, rna, { nPerm: 100, keepPerm: false, onProgress: (i, n) => prog.push(i / n) });
  assert.equal(lite.permF, null);
  assert.ok(lite.zEmp.every((x, i) => x === sup.zEmp[i]), "keepPerm: false changes nothing but memory");
  assert.equal(prog.at(-1), 1);
  assert.throws(() => reactionPressure(net, model, lite, { rxns: [0], ownFree: true }), /keepPerm/);
  assert.ok(pct(sup.z) > 30, "permutation z inflated on real data");
  assert.ok(pct(sup.zEmp) > 6 && pct(sup.zEmp) < 15, `empirical null: ${pct(sup.zEmp).toFixed(1)} % past |1.96|`);
  // TCA operons derepressed in ΔarcA: up, and so is their neighbourhood
  const pr = reactionPressure(net, model, sup, { rxns: ["SUCDi", "AKGDH", "SUCOAS"].map((id) => model.rxns.findIndex((r) => r.id === id)), ownFree: true });
  for (const r of pr) {
    assert.ok(r.own > 5 && r.z > 3 && r.zOwnFree > 3, `${r.id}: own ${r.own.toFixed(1)}, pressure ${r.z.toFixed(1)}, own-free ${r.zOwnFree.toFixed(1)}`);
    // candidates: ArcA first on joint evidence (regulon around the reaction AND active in these data)
    const cand = pressureCandidates(net, model, reg, r.rxn, { tfActivity: tfActivityFromTable(reg, rna) });
    const both = cand.filter((c) => c.supported).sort((x, y) => y.joint - x.joint);
    assert.equal(both[0].tf, "ArcA", `${r.id}: ${both.slice(0, 3).map((c) => c.tf)}`);
    assert.ok(cand.find((c) => c.tf === "ArcA").direct, `${r.id}: ArcA is a curated (dual) regulator of the enzyme`);
  }
  // map layer: every reaction with a network gene gets a z; q and discordant flags carried through
  const all = reactionPressure(net, model, sup);
  assert.ok(all.every((r) => r.q >= 0 && r.q <= 1), "reaction-level q");
  const groups = { n: 1, groupOf: new Int32Array(model.rxns.length).fill(0) };
  const LD = buildCoexprLayerData(model, groups, all);
  const sdh = model.rxns.findIndex((r) => r.id === "SUCDi");
  assert.ok(LD.sub.zByRxn.get(sdh) > 3 && LD.sub.sigRxns.has(sdh), "SUCDi coloured up, past q < 0.05");
  assert.equal(LD.counts.n, all.length);
  assert.ok(LD.counts.nSig > 20 && LD.counts.nSig < all.length / 2, `${LD.counts.nSig} reactions at q < 0.05 of ${all.length}`);
  assert.equal(LD.global.count[0], all.length);
  assert.equal(buildCoexprLayerData(model, groups, []), null);
}
console.log("ok   3. calibration (shuffled ~5 %, empirical null on real data); ΔarcA: TCA under pressure, ArcA first candidate");

// 4. "moves with": network neighbours of a reaction or of a regulon, no data needed.  Each case is a programme a
//    textbook names: ArcA (E. coli TCA + respiration), Gcn4 (yeast arginine), SREBP2 (human sterols), bile acids (rat)
{
  const top = (slug, gene, k = 10) => {
    const net = loadCoexpression(CXF(slug)), model = J(`data/${slug}/model.json`);
    const j = model.rxns.findIndex((r) => r.g && new RegExp(`(^|[\\s(])${gene}($|[\\s)])`, "i").test(r.g));
    assert.ok(j >= 0, `${slug}: a reaction of ${gene}`);
    const res = coregulatedReactions(net, model, seedFromReaction(net, model, j), { exclude: new Set([j]), limit: k, perGeneSet: 2 });
    return { net, model, res, ss: res.rows.map((x) => model.subsystems[model.rxns[x.rxn].ss]) };
  };
  const ec = top("ecoli-gem", "sdhC");
  assert.ok(ec.ss.filter((s) => /Citric Acid|Oxidative Phos/.test(s)).length >= 6, `E. coli SDH: ${ec.ss}`);
  assert.ok(ec.res.rows.every((x) => x.log2e >= 1), "only reactions clearly above a random seed");
  const ye = top("yeast-gem", "ARG1", 8);
  assert.ok(ye.ss.filter((s) => /Arginine/.test(s)).length >= 5, `yeast ARG1: ${ye.ss}`);
  const hs = top("human-gem", "HMGCR");
  assert.ok(hs.ss.filter((s) => /Cholesterol/.test(s)).length >= 8, `human HMGCR: ${hs.ss}`);
  const genesOf = hs.res.rows.map((x) => x.genes.map((g) => g.gene).sort().join("|"));
  assert.ok([...new Set(genesOf)].every((g) => genesOf.filter((h) => h === g).length <= 2), "at most 2 reactions per enzyme");
  const rn = top("rat-gem", "Cyp7a1");
  // perGeneSet keeps 2 of Cyp8b1's 7 reactions; Slc27a5 (bile acid-CoA synthetase) sits under "Transport reactions"
  const rnGenes = new Set(rn.res.rows.flatMap((x) => x.genes.map((g) => g.gene)));
  assert.ok(rnGenes.has("Cyp8b1") && rnGenes.has("Slc27a5"), `rat Cyp7a1: ${[...rnGenes]}`);
  // from a regulon: Gcn4's targets lead to amino-acid biosynthesis
  const net = loadCoexpression(CXF("yeast-gem")), model = J("data/yeast-gem/model.json"), reg = J("data/yeast-gem/regulons.json");
  const e = reg.tfs.find(([n]) => n === "GCN4");
  const targets = []; for (let k = 0; k < e[1].length; k += 2) targets.push(reg.genes[e[1][k]]);
  const g4 = coregulatedReactions(net, model, seedFromGenes(net, targets), { limit: 15, perGeneSet: 2, includeSeed: true });
  // SREBF2: the regulon file lacks LSS, ACAT2 and DHCR7; the network puts them first among the non-targets
  {
    const hn = loadCoexpression(CXF("human-gem")), hm = J("data/human-gem/model.json"), hr = J("data/human-gem/regulons.json");
    const s2 = hr.tfs.find(([n]) => n === "SREBF2"), tg = []; for (let k = 0; k < s2[1].length; k += 2) tg.push(hr.genes[s2[1][k]]);
    assert.ok(!tg.some((g) => ["LSS", "ACAT2", "DHCR7"].includes(g)), "not in the regulon file");
    const res = coregulatedReactions(hn, hm, seedFromGenes(hn, tg), { limit: 400, perGeneSet: 2, includeSeed: true });
    const beyond = new Set(res.rows.filter((x) => !x.nSeed).slice(0, 6).flatMap((x) => x.genes.map((g) => g.gene)));
    assert.ok(["LSS", "ACAT2", "DHCR7"].every((g) => beyond.has(g)), `SREBF2 beyond the regulon: ${[...beyond]}`);
  }
  assert.ok(g4.rows.some((x) => x.nSeed > 0) && g4.shared.length === 0, "regulon seed: targets counted and marked");
  const aa = g4.rows.filter((x) => /Arginine|Histidine|Lysine|Leucine|Valine|Isoleucine|Methionine|Tryptophan|Phenylalanine|Tyrosine|Glycine|Serine|Threonine|Cysteine/i.test(model.subsystems[model.rxns[x.rxn].ss])).length;
  assert.ok(aa >= 5, `GCN4 neighbourhood: ${aa} of ${g4.rows.length} in amino-acid metabolism`);
}
console.log("ok   4. 'moves with' (network only): E. coli SDH → TCA/respiration, yeast ARG1 → arginine, human HMGCR → sterols, rat Cyp7a1 → bile acids, Gcn4 regulon → amino acids, SREBF2 → LSS/ACAT2/DHCR7 missing from its regulon");

// 5. gene network of a neighbourhood (the drawing in the "moves with" card): HMGCR's neighbours include the sterol
//    enzymes and the genes with no reaction that explain them (SREBF2, INSIG1, PCSK9); a regulon too large to enrich
//    anything (yeast Gcn4, 1108 targets) still gets partners outside it, through its co-expressed core; the layout is
//    deterministic, inside the unit square and does not stack nodes.
{
  const metabolicOf = (net, model) => {
    const m = new Set();
    for (let j = 0; j < model.rxns.length; j++) for (const g of seedFromReaction(net, model, j).keys()) m.add(g);
    return m;
  };
  const hn = loadCoexpression(CXF("human-gem")), hm = J("data/human-gem/model.json");
  const j = hm.rxns.findIndex((r) => r.g && /(^|[\s(])HMGCR($|[\s)])/.test(r.g));
  const met = metabolicOf(hn, hm);
  const g = geneNeighbourhood(hn, seedFromReaction(hn, hm, j), { maxNodes: 50, maxSeed: 20, metabolic: met });
  const names = new Set(g.nodes.map((x) => x.gene));
  assert.equal(g.nodes.length, 50);
  assert.ok(["SREBF2", "INSIG1", "PCSK9"].every((x) => names.has(x)), `HMGCR network, regulators: ${[...names]}`);
  assert.ok(["HMGCS1", "SQLE", "CYP51A1", "FDFT1", "MVD", "LSS", "DHCR7", "IDI1"].filter((x) => names.has(x)).length >= 7, "sterol enzymes");
  assert.ok(g.nodes.filter((x) => x.metabolic).length >= 25 && g.nodes.some((x) => !x.metabolic), "both kinds of gene");
  assert.ok(g.nodes.every((x) => x.seed || x.log2e >= 1), "every partner at least twice a random seed");
  const deg = new Array(g.nodes.length).fill(0);
  for (const e of g.edges) { assert.ok(e.a < e.b && e.w >= 2, "edge from the file (z >= 2)"); deg[e.a]++; deg[e.b]++; }
  assert.ok(deg.every((d) => d > 0) || deg.filter((d) => d === 0).length <= 2, "thinning keeps nodes attached");
  const L1 = forceLayout(g.nodes.length, g.edges), L2 = forceLayout(g.nodes.length, g.edges);
  assert.deepEqual([...L1.x], [...L2.x], "deterministic");
  assert.ok([...L1.x, ...L1.y].every((v) => v >= 0 && v <= 1), "unit square");
  let minD = 1;
  for (let a = 0; a < g.nodes.length; a++) for (let b = a + 1; b < g.nodes.length; b++) minD = Math.min(minD, Math.hypot(L1.x[a] - L1.x[b], L1.y[a] - L1.y[b]));
  assert.ok(minD > 0.02, `nodes apart (min distance ${minD.toFixed(3)})`);

  const yn = loadCoexpression(CXF("yeast-gem")), yr = J("data/yeast-gem/regulons.json");
  const e = yr.tfs.find(([n]) => n === "GCN4"), tg = []; for (let k = 0; k < e[1].length; k += 2) tg.push(yr.genes[e[1][k]]);
  const gy = geneNeighbourhood(yn, seedFromGenes(yn, tg), { maxNodes: 50, maxSeed: 20 });
  assert.equal(gy.nodes.filter((x) => x.seed).length, 20);
  assert.ok(gy.nodes.filter((x) => !x.seed).length >= 20, `Gcn4 partners outside the regulon: ${gy.nodes.length - 20}`);
  assert.ok(gy.nodes.filter((x) => x.seed && /^(ARG|HIS|TRP|ARO|LYS|LEU|ILV|MET|CPA|HOM|SER|GLY)/.test(x.gene)).length >= 12, "Gcn4 core = amino-acid biosynthesis");
}
console.log("ok   5. gene network: HMGCR → sterol enzymes + SREBF2/INSIG1/PCSK9, Gcn4 core → partners outside the regulon, deterministic layout");

// 6. co-expression modules (data/<slug>/coexmodules.json, MetfluxTools build_coexpression_modules.mjs): a partition
//    covering >= 95 % of each network in modules of >= 10 genes; the model's GPR tokens point to the module of their
//    gene; textbook programmes come out with the right names; a differential table summarised by module finds the
//    ArcA programmes in ΔarcA and nothing much in shuffled tables.
{
  for (const slug of SLUGS) {
    const d = J(`data/${slug}/coexmodules.json`), net = loadCoexpression(CXF(slug));
    assert.ok(d.meta.license && d.meta.method && d.meta.resolution > 0, `${slug}: meta`);
    // a few symbols name two Entrez genes (human USP9Y; the build reports them): only those may sit in two modules
    const dupSym = new Set(net.genes.filter((g, i) => net.genes.indexOf(g) !== i));
    const seen = new Map();
    let members = 0;
    d.modules.forEach((m, k) => {
      assert.equal(m.genes.length, m.n); assert.ok(m.n >= 10, "modules of >= 10 genes");
      members += m.n;
      for (const g of m.genes) { assert.ok(!seen.has(g) || dupSym.has(g), `${slug}: ${g} in two modules`); if (!seen.has(g)) seen.set(g, new Set()); seen.get(g).add(k); }
    });
    assert.ok(members / net.n >= 0.95 && members <= net.n, `${slug}: coverage ${(members / net.n).toFixed(3)}`);
    for (const [tok, k] of Object.entries(d.gpr)) {
      const i = net.index.get(geneKey(tok));
      assert.ok(i !== undefined && seen.get(net.genes[i])?.has(k), `${slug}: GPR token ${tok} -> its gene's module`);
    }
  }
  const mod = (slug, gene) => { const d = J(`data/${slug}/coexmodules.json`); const m = d.modules.find((x) => x.genes.includes(gene)); return { ss: m.ss.map((x) => x[0]).join(" | "), tfs: m.tfs.map((x) => x[0]), genes: m.genes }; };
  const ec = mod("ecoli-gem", "sdhA");
  assert.ok(/Citric Acid Cycle/.test(ec.ss) && ec.tfs.includes("ArcA") && ["sucA", "gltA", "cyoA"].every((g) => ec.genes.includes(g)), `E. coli sdhA module: ${ec.ss} ${ec.tfs}`);
  assert.ok(mod("ecoli-gem", "entC").tfs.includes("Fur"), "enterobactin module: Fur");
  assert.ok(mod("ecoli-gem", "argA").tfs.includes("ArgR"), "arginine module: ArgR");
  assert.ok(/Steroid/.test(mod("yeast-gem", "ERG11").ss), "yeast ERG11 module: sterols");
  const hs = mod("human-gem", "HMGCR");
  assert.ok(/Cholesterol/.test(hs.ss) && hs.tfs.includes("SREBF2"), `human HMGCR module: ${hs.ss} ${hs.tfs}`);
  assert.ok(mod("human-gem", "CPT1A").tfs.includes("PPARA"), "human CPT1A module: PPARA");
  const hif = mod("human-gem", "LDHA");
  assert.ok(hif.tfs.includes("HIF1A") && ["BNIP3", "PDK1", "PGK1"].every((g) => hif.genes.includes(g)), "human LDHA module: the hypoxia programme");

  const net = loadCoexpression(CXF("ecoli-gem")), d = J("data/ecoli-gem/coexmodules.json");
  const rna = parseRnaDiffTable(fs.readFileSync(path.join(ROOT, "data/demos/reg_arca_gse153906.tsv"), "utf8")).map;
  const rows = moduleScores(net, d.modules, rna);
  const sig = rows.filter((r) => r.q < 0.05).sort((a, b) => b.zEmp - a.zEmp);
  const of = (g) => d.modules.findIndex((m) => m.genes.includes(g));
  assert.ok(sig.length >= 3 && sig.length <= 15, `ΔarcA: ${sig.length} modules at q < 0.05`);
  assert.ok([of("acs"), of("sdhA")].every((k) => sig.slice(0, 3).some((r) => r.mod === k && r.zEmp > 0)), "ΔarcA: acetate and TCA/respiration modules up, among the first three");
  assert.ok(sig.some((r) => r.mod === of("entC") && r.zEmp < 0), "ΔarcA: iron-uptake module down");
  const keys = [...rna.keys()], vals0 = [...rna.values()];
  let fp = 0;
  for (let sd = 1; sd <= 10; sd++) {
    let x = sd * 7919; const rnd = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
    const v = [...vals0];
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
    fp += moduleScores(net, d.modules, new Map(keys.map((k, i) => [k, v[i]]))).filter((r) => r.q < 0.05).length;
  }
  assert.ok(fp <= 3, `shuffled tables: ${fp} modules at q < 0.05 over 10 runs`);
}
console.log("ok   6. modules: >= 95 % coverage, GPR tokens mapped, textbook programmes named (ArcA/Fur/ArgR, sterols, SREBF2, PPARA, HIF1A); ΔarcA by module: acetate and TCA up, iron down; shuffled tables ~0");

// 7. E. coli iModulons (data/ecoli-gem/imodulons.json, PRECISE-1K): licence and annotation kept, signed weights, GPR
//    tokens may point to several; scored on ΔarcA, the ArcA iModulon is the one that changes; shuffled tables ~0.
{
  const d = J("data/ecoli-gem/imodulons.json"), net = loadCoexpression(CXF("ecoli-gem"));
  assert.ok(/MIT/.test(d.meta.license) && /Lamoureux/.test(d.meta.citation), "licence and citation");
  assert.ok(d.modules.length >= 150, `${d.modules.length} iModulons`);
  for (const m of d.modules) {
    assert.ok(m.name && m.genes.length === m.n && m.w.length === m.n && m.n >= 5, `${m.name}: genes and weights`);
    assert.ok(m.w.every((x, r) => r === 0 || Math.abs(x) <= Math.abs(m.w[r - 1]) + 1e-9), `${m.name}: genes in |weight| order`);
  }
  const arca = d.modules.findIndex((m) => m.name === "ArcA"), fur = d.modules.find((m) => m.name === "Fur-1");
  assert.ok(arca >= 0 && /Anaerobiosis/.test(d.modules[arca].function), "ArcA iModulon annotated");
  assert.ok(fur && ["entA", "entB", "fepA"].every((g) => fur.genes.includes(g)), "Fur-1: enterobactin genes");
  assert.ok(Object.values(d.gpr).some(Array.isArray), "overlapping: some GPR tokens in several iModulons");
  const rna = parseRnaDiffTable(fs.readFileSync(path.join(ROOT, "data/demos/reg_arca_gse153906.tsv"), "utf8")).map;
  const top = moduleScores(net, d.modules, rna).filter((r) => r.q < 0.05).sort((a, b) => Math.abs(b.zEmp) - Math.abs(a.zEmp));
  assert.ok(top.length >= 1 && top[0].mod === arca && top[0].zEmp > 0, `ΔarcA: first iModulon ${top[0] && d.modules[top[0].mod].name}`);
  const keys = [...rna.keys()], vals0 = [...rna.values()];
  let fp = 0;
  for (let sd = 1; sd <= 10; sd++) {
    let x = sd * 7919; const rnd = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
    const v = [...vals0];
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
    fp += moduleScores(net, d.modules, new Map(keys.map((k, i) => [k, v[i]]))).filter((r) => r.q < 0.05).length;
  }
  assert.ok(fp <= 3, `shuffled tables: ${fp} iModulons at q < 0.05 over 10 runs`);
}
console.log("ok   7. E. coli iModulons (PRECISE-1K): annotation, signed weights, overlaps; ΔarcA → the ArcA iModulon; shuffled tables ~0");

// 8. Audit fixes (2026-12-14): numerics of the propagation and the nulls, and gene names across sources.
{
  const ec = loadCoexpression(CXF("ecoli-gem"));
  // a constant table carries no signal: every z is exactly 0 (it was noise / 1e-12 before the values were centred)
  const flat = new Map(ec.genes.slice(0, 1500).map((g) => [g, { gene: g, log2fc: 1.5, stat: 1.5 }]));
  const supFlat = neighbourhoodSupport(ec, flat, { nPerm: 20 });
  assert.ok([...supFlat.z].every((z) => z === 0), "constant table: z = 0 everywhere");
  // propagate's tolerance is relative: a seed scaled by 1e-9 propagates to the same profile scaled by 1e-9
  const sd = new Float64Array(ec.n); for (let i = 0; i < ec.n; i += 37) sd[i] = ((i * 7919) % 13) - 6;
  const f1 = propagate(ec, sd), f2 = propagate(ec, sd.map((x) => x * 1e-9));
  let err = 0, mx = 0; for (let i = 0; i < ec.n; i++) { err = Math.max(err, Math.abs(f2[i] * 1e9 - f1[i])); mx = Math.max(mx, Math.abs(f1[i])); }
  assert.ok(err / mx < 1e-5, `propagate on a tiny seed: relative error ${(err / mx).toExponential(1)}`);
  // module scores: the empirical null may widen the scale, never narrow it (|zEmp| <= |z - median|)
  const d = J("data/ecoli-gem/coexmodules.json");
  const rna = parseRnaDiffTable(fs.readFileSync(path.join(ROOT, "data/demos/reg_arca_gse153906.tsv"), "utf8")).map;
  const ms = moduleScores(ec, d.modules, rna), zs = ms.map((r) => r.z).filter(Number.isFinite).sort((a, b) => a - b), med = zs[zs.length >> 1];
  assert.ok(ms.every((r) => !Number.isFinite(r.z) || Math.abs(r.zEmp) <= Math.abs(r.z - med) + 1e-12), "module zEmp never inflated by a MAD below 1");
}
{
  // yeast tables keyed by ORF (YOL058W): renamed to the symbols the regulons and GPR rules use
  const ye = loadCoexpression(CXF("yeast-gem")), regs = J("data/yeast-gem/regulons.json");
  const regSet = new Set(regs.genes.map(geneKey));
  const pairs = ye.loci.map((l, i) => [l, ye.genes[i]]).filter(([l, g]) => l && g && geneKey(l) !== geneKey(g) && regSet.has(geneKey(g))).slice(0, 2000);
  const byOrf = new Map(pairs.map(([l], k) => [geneKey(l), { gene: l, log2fc: Math.sin(k), stat: Math.sin(k), q: 0.5 }]));
  const hit = (m) => [...m.keys()].filter((k) => regSet.has(k)).length / m.size;
  const rn = renameLociToSymbols(ye, byOrf);
  assert.ok(hit(byOrf) < 0.05 && hit(rn.map) > 0.95 && rn.nRenamed >= 0.95 * pairs.length, `ORF table: ${(100 * hit(byOrf)).toFixed(1)} % of keys in the regulons before, ${(100 * hit(rn.map)).toFixed(1)} % after (${rn.nRenamed} renamed)`);
  assert.ok(ulm(regs, new Map([...rn.map].map(([k, v]) => [k, v.stat]))).length > ulm(regs, new Map([...byOrf].map(([k, v]) => [k, v.stat]))).length, "ULM scores more regulators once the ORFs are renamed");
  // a key that is already a symbol, and its own locus, are not both kept
  const [l0, g0] = pairs[0];
  const both = renameLociToSymbols(ye, new Map([[geneKey(l0), { gene: l0, log2fc: 1 }], [geneKey(g0), { gene: g0, log2fc: 2 }]]));
  assert.ok(both.map.size === 2 && both.nRenamed === 0, "a locus whose symbol is also in the table is left alone");
  // fly GPR rules write Greek letters (GCS2α); tables and NCBI write them out (GCS2alpha)
  const fly = J("data/fruitfly-gem/model.json"), j = fly.rxns.findIndex((r) => r.id === "MAR08591");
  const sum = summarizeRnaOnModel(fly, new Map([["gcs2alpha", { gene: "GCS2alpha", log2fc: 2, stat: 2, q: 0.01 }]]));
  assert.ok(sum.fcByRxn.has(j), "fly: GCS2alpha in the table reaches the reaction of GCS2α");
}
console.log("ok   8. audit fixes: constant table z = 0, relative tolerance, module null never narrowed; yeast ORF tables renamed to symbols (regulons and ULM), fly Greek letters matched");

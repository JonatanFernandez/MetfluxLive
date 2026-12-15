// Unit tests for Drosophila unsigned regulons (meta.signed === false), broad-regulon quarantine,
// static neutral binding symbols, and exact sumX2 variance in ulm().
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ulm,
  inferRegulatorsMultiOmic,
  buildRegulonIndex,
  regulatorsOfReaction,
  regulatorsOfGene,
  regulonReactions,
  buildTfCounterfactualPerturbation,
} from "../js/core/reginfer.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const flyModel = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fruitfly-gem/model.json"), "utf8"));
const flyReg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fruitfly-gem/regulons.json"), "utf8"));

// 1. Structural & metadata invariants for data/fruitfly-gem/regulons.json
assert.equal(flyReg.meta.signed, false, "fruitfly regulons must declare meta.signed = false");
assert.equal(flyReg.tfs.length, 89, "expected 89 TFs");
assert.equal(flyReg.nMet, 1155, "expected 1155 metabolic genes");
assert.equal(flyReg.meta.filters.maxTFsPerTarget, 18);
console.log("ok   1. fruitfly-gem/regulons.json metadata & counts");

// 2. Static regulon index emits sign === 0 everywhere when meta.signed === false
const idx = buildRegulonIndex(flyModel, flyReg);
assert.equal(idx.signed, false);
let checkedRxn = 0;
for (let j = 0; j < flyModel.rxns.length; j++) {
  const regs = regulatorsOfReaction(idx, flyModel, j);
  if (!regs.length) continue;
  checkedRxn++;
  for (const r of regs) {
    assert.equal(r.sign, 0, `expected neutral sign=0 for ${r.tf} on rxn ${j}`);
    for (const g of r.genes) assert.equal(g.sign, 0);
  }
  if (checkedRxn >= 50) break;
}
assert.ok(checkedRxn > 10, "expected reactions with Drosophila regulators");
const hnf4 = regulonReactions(idx, "Hnf4");
assert.ok(hnf4.rxns.size > 0, "expected Hnf4 to map to metabolic reactions");
for (const [, s] of hnf4.sign) assert.equal(s, 0);
const sampleGene = flyReg.genes[0];
const gRegs = regulatorsOfGene(idx, sampleGene);
assert.ok(gRegs.length > 0);
for (const r of gRegs) assert.equal(r.sign, 0);
console.log("ok   2. static regulon index & helpers emit sign=0 for unsigned network");

// 3. inferRegulatorsMultiOmic gating on unsigned network + broad quarantine + disabled counterfactual
const rnaMap = new Map();
for (let i = 0; i < flyReg.nMet; i++) {
  rnaMap.set(flyReg.genes[i], { log2fc: (i % 7 === 0 ? -1.5 : 0.2), stat: (i % 7 === 0 ? -3.0 : 0.5), q: 0.01 });
}
const res = inferRegulatorsMultiOmic(flyModel, null, flyReg, null, null, rnaMap);
assert.equal(res.signed, false);
assert.ok(res.tfs.length > 50, "expected TFs scored");
for (const tf of res.tfs) {
  assert.equal(tf.signed, false);
  assert.equal(tf.concordant.length, 0, "3-step concordant chains must be empty when unsigned");
  assert.equal(tf.discordant.length, 0, "3-step discordant chains must be empty when unsigned");
  assert.equal(tf.fluxAgree, 0);
  for (const [, d] of tf.metRxnDir) assert.equal(d, 0, "metRxnDir must be 0 when unsigned");
  const cf = buildTfCounterfactualPerturbation(flyModel, tf);
  assert.equal(cf.mode, "none", "FBA counterfactual perturbation must be disabled when unsigned");
  assert.equal(tf.broad, tf.universePct >= 0.10, "broad flag must match universePct >= 0.10");
}
const ubx = res.tfs.find((x) => x.tf === "Ubx");
const hnf4Res = res.tfs.find((x) => x.tf === "Hnf4");
assert.equal(ubx?.broad, true, "Ubx (>40% universe) must be flagged as broad");
assert.equal(hnf4Res?.broad, false, "Hnf4 (~8% universe) must not be flagged as broad");
console.log("ok   3. inferRegulatorsMultiOmic gates unsigned network & flags broad regulons");

// 4. Exact sumX2 variance in ulm() with hybrid {+1, -1, 0} weights
{
  const genes = Array.from({ length: 40 }, (_, i) => `G${i}`);
  const vals = new Map(genes.map((g, i) => [g, i < 10 ? 2.0 : -0.5]));
  // TF_pure has 5 targets with +1; TF_hybrid has the exact same 5 targets with +1 PLUS 5 targets with weight 0
  const pureFlat = [0, 1, 1, 1, 2, 1, 3, 1, 4, 1];
  const hybridFlat = [...pureFlat, 10, 0, 11, 0, 12, 0, 13, 0, 14, 0];
  const reg = { nMet: 40, genes, tfs: [["TF_pure", pureFlat], ["TF_hybrid", hybridFlat]] };
  const out = ulm(reg, vals, { minTargets: 3, metabolicOnly: true });
  const a = out.find((x) => x.tf === "TF_pure");
  const b = out.find((x) => x.tf === "TF_hybrid");
  assert.ok(a && b);
  assert.ok(Math.abs(a.r - b.r) < 1e-12, `hybrid zero-weight edges must not distort r (${a.r} vs ${b.r})`);
  assert.ok(Math.abs(a.score - b.score) < 1e-12, `hybrid zero-weight edges must not distort t (${a.score} vs ${b.score})`);
  console.log("ok   4. ulm() sumX2 variance is exact for hybrid {+1, -1, 0} weights");
}

// 5. Saccharomyces cerevisiae (yeast-gem) signed regulons from YEASTRACT+
{
  const yeastModel = JSON.parse(fs.readFileSync(path.join(ROOT, "data/yeast-gem/model.json"), "utf8"));
  const yeastReg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/yeast-gem/regulons.json"), "utf8"));

  assert.equal(yeastReg.meta.signed, true, "yeast regulons must declare meta.signed = true");
  // majority sign (>= 80 % of signed experiments agree), split edges kept as dual (0): since 2026-12-12
  assert.equal(yeastReg.tfs.length, 146, "expected 146 yeast TFs");
  assert.equal(yeastReg.nMet, 984, "expected 984 yeast metabolic genes");
  assert.ok(yeastReg.meta.dual && yeastReg.meta.nDualEdges > 4000, "dual (split-evidence) edges kept and counted");
  assert.ok(yeastReg.tfs.some(([, f]) => f.some((x, k) => k % 2 === 1 && x === 0)), "some edges carry sign 0");

  // Verify canonical signed edges: GAL4 -> GAL7 (+1), MIG1 -> GAL1 (-1), GCN4 -> TRP2 (+1), HAP4 -> COX4 (+1)
  const geneToIdx = new Map(yeastReg.genes.map((g, i) => [g, i]));
  const tfMap = new Map(yeastReg.tfs);
  const edgeSign = (tfName, geneName) => {
    const flat = tfMap.get(tfName);
    assert.ok(flat, `missing TF ${tfName}`);
    const gi = geneToIdx.get(geneName);
    assert.ok(gi !== undefined, `missing gene ${geneName}`);
    for (let k = 0; k < flat.length; k += 2) {
      if (flat[k] === gi) return flat[k + 1];
    }
    return undefined;
  };
  assert.equal(edgeSign("GAL4", "GAL7"), 1, "GAL4 must activate GAL7");
  assert.equal(edgeSign("MIG1", "GAL1"), -1, "MIG1 must repress GAL1");
  assert.equal(edgeSign("GCN4", "TRP2"), 1, "GCN4 must activate TRP2");
  assert.equal(edgeSign("HAP4", "COX4"), 1, "HAP4 must activate COX4");
  // the best-studied Gcn4 targets, lost under the old "every experiment agrees" rule (ARG1: 37 Positive, 1 Negative)
  for (const g of ["ARG1", "ARG3", "HIS4", "LYS1"]) assert.equal(edgeSign("GCN4", g), 1, `GCN4 must activate ${g}`);

  // Static index must preserve signs for signed network
  const yIdx = buildRegulonIndex(yeastModel, yeastReg);
  assert.equal(yIdx.signed, true);
  const gal4Rxns = regulonReactions(yIdx, "GAL4");
  assert.ok(gal4Rxns.rxns.size > 0, "GAL4 must map to metabolic reactions");
  assert.ok([...gal4Rxns.sign.values()].some((s) => s === 1), "GAL4 must have positive reaction signs");

  // Simulated GAL4 activation: ULM + inferRegulatorsMultiOmic must recover GAL4 at rank #1
  const gal4Flat = tfMap.get("GAL4");
  const gal4Targets = new Map();
  for (let k = 0; k < gal4Flat.length; k += 2) gal4Targets.set(yeastReg.genes[gal4Flat[k]], gal4Flat[k + 1]);
  const simRna = new Map();
  for (let i = 0; i < yeastReg.genes.length; i++) {
    const g = yeastReg.genes[i];
    const w = gal4Targets.get(g);
    const val = w ? w * 3.0 : 0.0;
    simRna.set(g, { log2fc: val, stat: val, q: w ? 1e-4 : 0.9 });
  }
  const yRes = inferRegulatorsMultiOmic(yeastModel, null, yeastReg, null, null, simRna);
  assert.equal(yRes.signed, true);
  assert.equal(yRes.tfs[0]?.tf, "GAL4", `expected GAL4 at rank #1, got ${yRes.tfs[0]?.tf}`);
  assert.ok(yRes.tfs[0].zRna > 5, `expected strong positive ULM zRna for GAL4, got ${yRes.tfs[0].zRna}`);
  const cf = buildTfCounterfactualPerturbation(yeastModel, yRes.tfs[0]);
  assert.notEqual(cf.mode, "none", "FBA counterfactual must be enabled for signed yeast regulons");
  console.log("ok   5. yeast-gem signed regulons (YEASTRACT+, majority sign): metadata, canonical signs incl. GCN4 -> ARG1/ARG3/HIS4/LYS1, GAL4 ULM recovery");
}


// 6. Rattus norvegicus (rat-gem) signed regulons from CollecTRI + RGD curated orthology
{
  const ratModel = JSON.parse(fs.readFileSync(path.join(ROOT, "data/rat-gem/model.json"), "utf8"));
  const ratReg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/rat-gem/regulons.json"), "utf8"));
  assert.equal(ratReg.meta.signed, true, "rat regulons must be signed");
  assert.equal(ratReg.tfs.length, 407, "expected 407 rat TFs");
  assert.equal(ratReg.nMet, 1291, "expected 1291 rat metabolic genes");
  assert.ok(ratReg.tfs.every(([t]) => t.length <= 45), "rat TF display names must stay compact (<=45 chars)");
  const tfMap = new Map(ratReg.tfs);
  assert.ok(tfMap.has("AP1 (Fos/Jun)") && tfMap.has("NFKB (Rel/Nfkb)"), "expected compacted AP1 and NFKB names in rat");
  for (const c of ["Hnf4a", "Srebf1", "Pparg", "Hif1a"]) assert.ok(tfMap.has(c), `missing rat TF ${c}`);
  const rIdx = buildRegulonIndex(ratModel, ratReg);
  assert.equal(rIdx.signed, true);
  // Planted Hnf4a signal must rank #1
  const flat = tfMap.get("Hnf4a");
  const tgts = new Map();
  for (let k = 0; k < flat.length; k += 2) tgts.set(ratReg.genes[flat[k]], flat[k + 1]);
  const simRna = new Map();
  for (const g of ratReg.genes) {
    const w = tgts.get(g);
    simRna.set(g, { log2fc: w ? w * 2.5 : 0, stat: w ? w * 3.0 : 0, q: w ? 1e-4 : 0.9 });
  }
  const rRes = inferRegulatorsMultiOmic(ratModel, null, ratReg, null, null, simRna);
  assert.equal(rRes.signed, true);
  assert.equal(rRes.tfs[0]?.tf, "Hnf4a", `expected Hnf4a at rank #1, got ${rRes.tfs[0]?.tf}`);
  assert.notEqual(buildTfCounterfactualPerturbation(ratModel, rRes.tfs[0]).mode, "none");
  console.log("ok   6. rat-gem signed regulons (CollecTRI + RGD): counts, compact complexes & Hnf4a ULM recovery");
}

// 7. Danio rerio (zebrafish-gem) signed regulons from CollecTRI + ZFIN curated orthology
{
  const zfModel = JSON.parse(fs.readFileSync(path.join(ROOT, "data/zebrafish-gem/model.json"), "utf8"));
  const zfReg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/zebrafish-gem/regulons.json"), "utf8"));
  assert.equal(zfReg.meta.signed, true, "zebrafish regulons must be signed");
  assert.equal(zfReg.tfs.length, 393, "expected 393 zebrafish TFs");
  assert.equal(zfReg.nMet, 1153, "expected 1153 zebrafish metabolic genes");
  assert.ok(zfReg.tfs.every(([t]) => t.length <= 45), "zebrafish TF display names must stay compact (<=45 chars)");
  const tfMap = new Map(zfReg.tfs);
  assert.ok(tfMap.has("ap1 (fos/jun)") && tfMap.has("nfkb (rel/nfkb)"), "expected compacted ap1 and nfkb names in zebrafish");
  for (const c of ["hnf4a", "pparg", "pparaa/pparab", "srebf1"]) assert.ok(tfMap.has(c), `missing zebrafish TF ${c}`);
  const zIdx = buildRegulonIndex(zfModel, zfReg);
  assert.equal(zIdx.signed, true);
  const flat = tfMap.get("hnf4a");
  const tgts = new Map();
  for (let k = 0; k < flat.length; k += 2) tgts.set(zfReg.genes[flat[k]], flat[k + 1]);
  const simRna = new Map();
  for (const g of zfReg.genes) {
    const w = tgts.get(g);
    simRna.set(g, { log2fc: w ? w * 2.5 : 0, stat: w ? w * 3.0 : 0, q: w ? 1e-4 : 0.9 });
  }
  const zRes = inferRegulatorsMultiOmic(zfModel, null, zfReg, null, null, simRna);
  assert.equal(zRes.signed, true);
  assert.equal(zRes.tfs[0]?.tf, "hnf4a", `expected hnf4a at rank #1, got ${zRes.tfs[0]?.tf}`);
  assert.notEqual(buildTfCounterfactualPerturbation(zfModel, zRes.tfs[0]).mode, "none");
  console.log("ok   7. zebrafish-gem signed regulons (CollecTRI + ZFIN): counts, compact ohnologs & hnf4a ULM recovery");
}

// 8. Caenorhabditis elegans (worm-gem) unsigned weighted regulons from CelEsT v1.1
{
  const wormModel = JSON.parse(fs.readFileSync(path.join(ROOT, "data/worm-gem/model.json"), "utf8"));
  const wormReg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/worm-gem/regulons.json"), "utf8"));
  assert.equal(wormReg.meta.signed, false, "worm CelEsT regulons must declare meta.signed = false");
  assert.equal(wormReg.tfs.length, 463, "expected 463 worm TFs");
  assert.equal(wormReg.nMet, 1254, "expected 1254 worm metabolic genes");
  const tfMap = new Map(wormReg.tfs);
  for (const c of ["daf-16", "nhr-49", "hlh-30", "skn-1", "pha-4"]) assert.ok(tfMap.has(c), `missing worm TF ${c}`);
  const wIdx = buildRegulonIndex(wormModel, wormReg);
  assert.equal(wIdx.signed, false);
  const dafRxns = regulonReactions(wIdx, "daf-16");
  assert.ok(dafRxns.rxns.size > 0, "daf-16 must map to metabolic reactions");
  for (const [, s] of dafRxns.sign) assert.equal(s, 0, "unsigned worm regulon must emit neutral sign=0");
  // Planted daf-16 signal must rank #1 while keeping counterfactual disabled
  const flat = tfMap.get("daf-16");
  const tgts = new Set();
  for (let k = 0; k < flat.length; k += 2) tgts.add(wormReg.genes[flat[k]]);
  const simRna = new Map();
  for (const g of wormReg.genes) {
    const hit = tgts.has(g);
    simRna.set(g, { log2fc: hit ? 2.5 : 0, stat: hit ? 3.0 : 0, q: hit ? 1e-4 : 0.9 });
  }
  const wRes = inferRegulatorsMultiOmic(wormModel, null, wormReg, null, null, simRna);
  assert.equal(wRes.signed, false);
  assert.equal(wRes.tfs[0]?.tf, "daf-16", `expected daf-16 at rank #1, got ${wRes.tfs[0]?.tf}`);
  assert.equal(buildTfCounterfactualPerturbation(wormModel, wRes.tfs[0]).mode, "none");
  console.log("ok   8. worm-gem unsigned weighted regulons (CelEsT v1.1): metadata, neutral sign=0 & daf-16 ULM recovery");
}

// 9. E. coli dual edges (RegulonDB "-+"): kept with sign 0, listed apart, never scored
{
  const ecoModel = JSON.parse(fs.readFileSync(path.join(ROOT, "data/ecoli-gem/model.json"), "utf8"));
  const ecoReg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/ecoli-gem/regulons.json"), "utf8"));
  assert.equal(ecoReg.meta.signed, true);
  assert.ok(ecoReg.meta.nDualEdges >= 300 && ecoReg.meta.nDualMetEdges >= 180, `dual edges kept (${ecoReg.meta.nDualEdges}/${ecoReg.meta.nDualMetEdges})`);
  const arca = new Map(ecoReg.tfs).get("ArcA"), dual = [];
  for (let k = 0; k < arca.length; k += 2) if (arca[k + 1] === 0) dual.push(ecoReg.genes[arca[k]]);
  for (const g of ["sdhC", "sdhA", "sucA", "sucD", "focA"]) assert.ok(dual.includes(g), `ArcA -> ${g} is dual in RegulonDB`);
  // the same network without its dual edges and without the genes only they reach
  const signedOnly = (() => {
    const keep = new Set();
    for (const [, f] of ecoReg.tfs) for (let k = 0; k < f.length; k += 2) if (f[k + 1] !== 0) keep.add(f[k]);
    const idx = [...keep].sort((a, b) => a - b), map = new Map(idx.map((g, i) => [g, i]));
    return { meta: ecoReg.meta, nMet: idx.filter((g) => g < ecoReg.nMet).length, genes: idx.map((g) => ecoReg.genes[g]),
      tfs: ecoReg.tfs.map(([tf, f]) => { const o = []; for (let k = 0; k < f.length; k += 2) if (f[k + 1] !== 0) o.push(map.get(f[k]), f[k + 1]); return [tf, o]; }) };
  })();
  // a planted signal: ArcA's repressed targets up, activated ones down, every dual target strongly up
  const rna = new Map();
  for (const g of ecoReg.genes) rna.set(g, { log2fc: 0, stat: (g.charCodeAt(0) % 7) / 10 - 0.3, q: 0.9 });
  for (let k = 0; k < arca.length; k += 2) { const g = ecoReg.genes[arca[k]], s = arca[k + 1]; rna.set(g, { log2fc: s === 0 ? 3 : -s, stat: s === 0 ? 6 : -2 * s, q: 1e-3 }); }
  const a = inferRegulatorsMultiOmic(ecoModel, null, ecoReg, null, null, rna), b = inferRegulatorsMultiOmic(ecoModel, null, signedOnly, null, null, rna);
  const ea = a.tfs.find((x) => x.tf === "ArcA"), eb = b.tfs.find((x) => x.tf === "ArcA");
  assert.ok(ea && eb && Math.abs(ea.zRna - eb.zRna) < 1e-9 && ea.nObsRna === eb.nObsRna, `dual edges do not move ArcA's score (${ea?.zRna} vs ${eb?.zRna})`);
  assert.deepEqual(a.tfs.slice(0, 10).map((x) => x.tf), b.tfs.slice(0, 10).map((x) => x.tf), "the ranking is the signed network's");
  assert.ok(ea.dualGenes.includes("sdhC") && ea.dualRxns.size > 0 && ![...ea.dualGenes].some((g) => ea.metGenes.some((m) => m.gene === g)), "dual targets listed apart, never among the scored genes");
  assert.equal(ea.nMetTargets, eb.nMetTargets, "the signed target count is unchanged");
  // the static index (plain knowledge) reads them as 'both ways'
  const idx = buildRegulonIndex(ecoModel, ecoReg);
  assert.ok(idx.signed && regulatorsOfGene(idx, "sdhC").some((x) => x.tf === "ArcA" && x.sign === 0), "sdhC: ArcA listed with sign 0 (dual)");
  console.log("ok   9. ecoli-gem dual edges (RegulonDB \"-+\"): kept with sign 0, listed apart, the signed score and ranking unchanged");
}

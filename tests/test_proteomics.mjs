// Unit tests for js/core/proteomics.js:
//   1. UniProt + FASTA + isoform + symbol resolution across all 8 GEMs
//   2. Protein-group GPR disambiguation (intra-reaction OR vs AND complex vs cross-reaction) + sum/min aggregation
//   3. Asymmetric basal context rescue (switches on, never off)
//   4. 4-layer bottleneck classifier (transcriptional / translational / covalent / allosteric / unresolvedProtein)
//   5. Differential relative flux ceilings (E_B / E_A) on ecoli-gem
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildProteinResolver,
  parseProteomicsTable,
  projectProteomicsToReactions,
  findProteomicsRescues,
  buildProteomicsFluxCaps,
  annotatePhosphosites,
  parsePhosphoSitePlus,
  classifyBottlenecksMultiLayer,
  compareRnaAndProteomics,
} from "../js/core/proteomics.js";
import { buildResults } from "../js/export/results.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const loadModel = (slug) => JSON.parse(fs.readFileSync(path.join(ROOT, `data/${slug}/model.json`), "utf8"));
const loadInfo = (slug) => JSON.parse(fs.readFileSync(path.join(ROOT, `data/${slug}/gene_info.json`), "utf8")).genes;

// 1. UniProt + FASTA + isoform resolution across all 8 GEMs
{
  for (const slug of ["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "fruitfly-gem", "worm-gem", "yeast-gem", "ecoli-gem"]) {
    const m = loadModel(slug), info = loadInfo(slug);
    const res = buildProteinResolver(m, info);
    const firstWithUp = m.genes.find((g) => info[g[0]]?.up);
    assert.ok(firstWithUp, `${slug} should have UniProt annotations`);
    const up = info[firstWithUp[0]].up;
    assert.equal(res.resolveToken(up)?.id, firstWithUp[0], `${slug} direct UniProt`);
    assert.equal(res.resolveToken(`sp|${up}-2|TEST_ORG`)?.id, firstWithUp[0], `${slug} FASTA + isoform`);
  }
  console.log("ok   1. UniProt + FASTA + isoform resolution across all 8 GEMs");
}

// 2. Protein-group GPR regression (intra-reaction OR resolved, AND & cross-reaction ambiguous, sum vs min)
{
  const miniModel = {
    genes: [
      ["G1", "LDHA"], ["G2", "LDHB"],
      ["G3", "PDHA1"], ["G4", "PDHB"],
      ["G5", "HK1"], ["G6", "HK2"],
    ],
    rxns: [
      { id: "LDH", n: "Lactate dehydrogenase", g: "LDHA or LDHB" },
      { id: "PDH", n: "Pyruvate dehydrogenase", g: "PDHA1 and PDHB" },
      { id: "HEX1", n: "Hexokinase 1", g: "HK1" },
      { id: "HEX2", n: "Hexokinase 2", g: "HK2" },
    ],
  };
  // Basal: LDHA;LDHB protein group resolves LDH; PDHA1;PDHB group is ambiguous (AND); HK1;HK2 spans 2 reactions (ambiguous)
  const tbl = [
    "protein\tibaq",
    "LDHA;LDHB\t500",
    "PDHA1;PDHB\t300",
    "HK1;HK2\t200",
  ].join("\n");
  const parsed = parseProteomicsTable(tbl, miniModel, null, { mode: "basal" });
  const proj = projectProteomicsToReactions(miniModel, parsed);
  assert.equal(proj.byRxn.get(0)?.status, "ok", "intra-reaction OR group LDHA;LDHB must resolve LDH");
  assert.equal(proj.byRxn.get(0)?.abundance, 500, "intra-reaction OR group must not be double-counted");
  assert.equal(proj.byRxn.get(1)?.status, "ambiguousGroup", "AND complex group PDHA1;PDHB must be ambiguous");
  assert.equal(proj.byRxn.get(2)?.status, "ambiguousGroup", "cross-reaction group HK1;HK2 must be ambiguous");
  assert.equal(proj.byRxn.get(3)?.status, "ambiguousGroup", "cross-reaction group HK1;HK2 must be ambiguous");

  // Separate OR isoenzymes SUM; separate AND subunits MIN
  const sepTbl = [
    "protein\tibaq",
    "LDHA\t100",
    "LDHB\t50",
    "PDHA1\t80",
    "PDHB\t20",
  ].join("\n");
  const projSep = projectProteomicsToReactions(miniModel, parseProteomicsTable(sepTbl, miniModel, null, { mode: "basal" }));
  assert.equal(projSep.byRxn.get(0)?.abundance, 150, "OR isoenzymes must SUM (100 + 50 = 150)");
  assert.equal(projSep.byRxn.get(1)?.abundance, 20, "AND complex subunits must take MIN (min(80, 20) = 20)");
  console.log("ok   2. protein-group GPR disambiguation + OR sum / AND min");
}

// 3. Asymmetric basal context rescue
{
  const human = loadModel("human-gem"), info = loadInfo("human-gem");
  const tbl = "protein\tibaq\nP00338\t1000\nFAKE_PROT\t500\n";
  const parsed = parseProteomicsTable(tbl, human, info, { mode: "basal" });
  assert.equal(parsed.unmapped.length, 1);
  const off = new Set(["LDHA", "SLC2A1"]); // SLC2A1 absent from proteomics must NOT be touched/rescued
  const rescues = findProteomicsRescues(human, parsed, off);
  assert.equal(rescues.length, 1);
  assert.equal(rescues[0].gene, "LDHA");
  console.log("ok   3. asymmetric basal context rescue (switches on, never off)");
}

// 4. 4-layer bottleneck classifier (transcriptional / translational / covalent / allosteric / unresolvedProtein)
{
  const miniModel = {
    genes: [["G1", "R1G"], ["G2", "R2G"], ["G3", "PDHA1"], ["G4", "R4G"], ["G5", "R5G"]],
    rxns: [
      { id: "R1", n: "Step 1", g: "R1G" },
      { id: "R2", n: "Step 2", g: "R2G" },
      { id: "R3", n: "PDH", g: "PDHA1" },
      { id: "R4", n: "Step 4", g: "R4G" },
      { id: "R5", n: "Step 5", g: "R5G" },
    ],
  };
  const steps = miniModel.rxns.map((r, i) => ({ rxn: i, id: r.id, name: r.n }));
  const rna = new Map([
    ["r1g", { log2fc: -1.2, q: 0.01 }], // mRNA down -> transcriptional
    ["r2g", { log2fc: 0.05, q: 0.8 }],  // mRNA flat, prot down -> translational
    ["pdha1", { log2fc: 0.0, q: 0.9 }], // mRNA flat, prot flat, S293 up -> covalent (inhibiting!)
    ["r4g", { log2fc: 0.1, q: 0.7 }],   // mRNA flat, prot flat -> allosteric
    ["r5g", { log2fc: 0.0, q: 0.9 }],   // mRNA flat, prot NOT detected -> unresolvedProtein
  ]);
  const prot = parseProteomicsTable("protein\tlog2fc\nR1G\t-1.0\nR2G\t-1.5\nPDHA1\t0.05\nR4G\t0.0\n", miniModel, null, { mode: "diff" });
  const phospho = parseProteomicsTable("protein\tsite\tlog2fc\nPDHA1\tSer293\t2.1\n", miniModel, null, { mode: "phospho" });
  const phAnn = annotatePhosphosites(phospho, miniModel);
  assert.equal(phAnn.nKnownSign, 1);
  assert.equal(phAnn.byRxn.get(2)?.effect, -1, "PDHA1 Ser293 up-phosphorylation must inhibit PDH (effect = -1)");

  const out = classifyBottlenecksMultiLayer(miniModel, steps, {
    rnaByGene: rna, protByGene: prot.byGene, phosphoByRxn: phAnn.byRxn,
  });
  assert.deepEqual(out.map((x) => x.mechanism), [
    "transcriptional", "translational", "covalent", "allosteric", "unresolvedProtein",
  ]);
  // Legacy compatibility when no proteomics/phospho loaded
  const legacy = classifyBottlenecksMultiLayer(miniModel, steps, { rnaByGene: rna });
  assert.deepEqual(legacy.map((x) => x.mechanism), [
    "transcriptional", "postTranscriptional", "postTranscriptional", "postTranscriptional", "postTranscriptional",
  ]);
  console.log("ok   4. 4-layer bottleneck classifier + PDHA1 Ser293 covalent inhibition");
}

// 5. Differential relative flux ceilings (E_B / E_A) on ecoli-gem
{
  const ecoli = loadModel("ecoli-gem"), info = loadInfo("ecoli-gem");
  const icdIdx = ecoli.rxns.findIndex((r) => r.id === "ICDHyr");
  assert.ok(icdIdx >= 0);
  const refV = new Float64Array(ecoli.rxns.length);
  refV[icdIdx] = 5.0;
  const parsed = parseProteomicsTable("protein\tlog2fc\nicd\t-1.0\n", ecoli, info, { mode: "diff" });
  const proj = projectProteomicsToReactions(ecoli, parsed);
  const { caps, nCapped } = buildProteomicsFluxCaps(ecoli, proj, refV);
  assert.equal(nCapped, 1);
  assert.ok(Math.abs(caps.get(icdIdx) - 0.5) < 1e-9, "log2FC = -1.0 must produce 0.5 relative cap");
  console.log("ok   5. differential relative flux ceilings (E_B / E_A) on ecoli-gem");
}

// 6. Export CSVs (proteomics_reactions.csv, phosphosites.csv, and unsigned-safe tf_targets.csv / tf_marked_regulon.csv)
{
  const miniModel = {
    meta: { slug: "fruitfly-gem" },
    subsystems: ["Central"],
    genes: [["G1", "PDHA1"]],
    rxns: [{ id: "PDH", n: "Pyruvate dehydrogenase", ss: 0, g: "PDHA1" }],
  };
  const diff = parseProteomicsTable("protein\tlog2fc\nPDHA1\t-1.0\nUNKNOWN_X\t0.5\n", miniModel, null, { mode: "diff" });
  const diffProj = projectProteomicsToReactions(miniModel, diff);
  const phospho = parseProteomicsTable("protein\tsite\tlog2fc\nPDHA1\tS293\t2.0\n", miniModel, null, { mode: "phospho" });
  const phosphoAnn = annotatePhosphosites(phospho, miniModel, { slug: "human-gem" });
  const caps = new Map([[0, 0.5]]);
  const ctx = {
    model: miniModel,
    caption: "test",
    frame: { v: Float64Array.from([1.0]) },
    prot: { diff, diffProj, basal: null, basalProj: null, phospho: phosphoAnn, capsApplied: true, caps },
    reg: {
      signed: false,
      markedTf: "Hnf4",
      regulons: { source: "TFLink", organism: "Drosophila", built: "2026-12-07", license: "non-commercial" },
      tfs: [{
        tf: "Hnf4", dir: 1, zRna: 3.1, pRna: 0.002, qRna: 0.01, nObsRna: 50, nTotalRna: 55,
        universePct: 0.08, broad: false, nMetTargets: 55,
        metGenes: [{ gene: "PDHA1", regSign: 0, expected: 0, log2fc: 1.2, q: 0.01, rxns: [0], fluxDir: null, fluxAgree: null }],
        metRxns: new Set([0]), metRxnDir: new Map([[0, 0]]),
        rxnDrivers: new Map([[0, [{ gene: "PDHA1", regSign: 0, expected: 0 }]]]),
        concordant: [], rnaOnly: [], discordant: [], zMet: NaN, qMet: NaN, combinedScore: 3.1,
      }],
    },
  };
  const files = await buildResults(ctx, ["protReactions", "phosphoSites", "tfTable", "tfTargets", "tfRegulon"]);
  const byName = new Map(files.map((f) => [f.name, f.data]));
  assert.ok(byName.has("proteomics_reactions.csv"));
  assert.ok(byName.get("proteomics_reactions.csv").includes("PDH"));
  assert.ok(byName.get("proteomics_reactions.csv").includes("UNKNOWN_X"));
  assert.ok(byName.has("phosphosites.csv"));
  assert.ok(byName.get("phosphosites.csv").includes("inhibiting"));
  assert.ok(byName.get("tf_activities.csv").includes("regulon_shift"));
  assert.ok(byName.get("tf_targets.csv").includes("binds_unsigned"));
  assert.ok(!byName.get("tf_targets.csv").includes("represses"), "unsigned regulon must never export 'represses'");
  assert.ok(!byName.get("tf_marked_regulon.csv").includes("PDHA1-"), "unsigned regulon must never export 'PDHA1-'");
  console.log("ok   6. buildResults() exports proteomics_reactions.csv, phosphosites.csv, and unsigned-safe TF CSVs");
}

// 7. Strict organism-scoping of curated phosphosite coordinates
{
  const ecoli = loadModel("ecoli-gem"), eInfo = loadInfo("ecoli-gem");
  const eParsed = parseProteomicsTable("protein\tsite\tlog2fc\nldhA\tY10\t2.0\nicd\tS113\t1.8\n", ecoli, eInfo, { mode: "phospho" });
  const eAnn = annotatePhosphosites(eParsed, ecoli, { slug: "ecoli-gem" });
  assert.equal(eAnn.nKnownSign, 1, "E. coli must match icd S113 only (never human LDHA Y10)");
  const icdRec = eAnn.annotated.find((x) => x.gene.toLowerCase() === "icd");
  const ldhRec = eAnn.annotated.find((x) => x.gene.toLowerCase() === "ldha");
  assert.equal(icdRec?.effect, -1);
  assert.equal(ldhRec?.regSign, 0, "E. coli ldhA Y10 must have regSign=0 (no cross-species transfer)");

  const mouse = loadModel("mouse-gem"), mInfo = loadInfo("mouse-gem");
  const mParsed = parseProteomicsTable("protein\tsite\tlog2fc\nAcaca\tS79\t1.5\nAcaca\tS80\t1.5\n", mouse, mInfo, { mode: "phospho" });
  const mAnn = annotatePhosphosites(mParsed, mouse, { slug: "mouse-gem" });
  assert.equal(mAnn.nKnownSign, 1, "Mouse Acaca must match rodent S79, not human S80");
  assert.equal(mAnn.annotated.find((x) => x.site === "S79")?.effect, -1);
  assert.equal(mAnn.annotated.find((x) => x.site === "S80")?.regSign, 0);
  console.log("ok   7. strict organism-scoping prevents cross-species phosphosite coordinate errors");
}

// 8. BYOD PhosphoSitePlus Regulatory_sites parser + 3-level sign priority (user > local PSP > curated)
{
  const human = loadModel("human-gem"), hInfo = loadInfo("human-gem");
  const mockPsp = [
    "PhosphoSitePlus(R) Regulatory_sites",
    "Copyright Cell Signaling Technology",
    "",
    "GENE\tPROTEIN\tACC_ID\tORGANISM\tMOD_RSD\tON_FUNCTION\tNOTES",
    "CS\tCitrate synthase\tO75390\thuman\tS123-p\tenzymatic activity, induced\tTest activation",
    "CS\tCitrate synthase\tO75390\thuman\tK45-ac\tenzymatic activity, inhibited\tAcetylation must be ignored",
    "CS\tCitrate synthase\tO75390\tmouse\tS999-p\tenzymatic activity, induced\tMouse row must be ignored for human",
    "LDHA\tLDHA\tP00338\thuman\tS161-p\tenzymatic activity, induced; enzymatic activity, inhibited\tConflicting must be skipped",
    "PDHA1\tPDHA1\tP08559\thuman\tS293-p\tenzymatic activity, inhibited\tPSP inhibited",
  ].join("\n");
  const psp = parsePhosphoSitePlus(mockPsp, human, hInfo, { slug: "human-gem" });
  assert.equal(psp.nMetabolicSigned, 2, "expected CS S123 (+1) and PDHA1 S293 (-1) only");
  assert.equal(psp.map.get("cs|S123")?.sign, 1);
  assert.equal(psp.map.has("cs|K45"), false, "acetylation -ac must be excluded");
  assert.equal(psp.map.has("ldha|S161"), false, "conflicting induced+inhibited must be excluded");

  // Priority test: PDHA1 S293 overridden by user sign (+1); CS S123 from local PSP (+1); ACACA S80 from built-in curated (-1)
  const tbl = [
    "protein\tsite\tlog2fc\tsign",
    "PDHA1\tS293\t1.5\tactivates",
    "CS\tS123\t1.5\t",
    "ACACA\tS80\t1.5\t",
  ].join("\n");
  const parsed = parseProteomicsTable(tbl, human, hInfo, { mode: "phospho" });
  const ann = annotatePhosphosites(parsed, human, { slug: "human-gem", extraSites: psp.map });
  const byGene = new Map(ann.annotated.map((x) => [x.gene, x]));
  assert.equal(byGene.get("PDHA1")?.source, "user");
  assert.equal(byGene.get("PDHA1")?.regSign, 1);
  assert.equal(byGene.get("CS")?.source, "PhosphoSitePlus (local)");
  assert.equal(byGene.get("CS")?.regSign, 1);
  assert.equal(byGene.get("ACACA")?.source, "curated");
  assert.equal(byGene.get("ACACA")?.regSign, -1);
  console.log("ok   8. BYOD PhosphoSitePlus parser + 3-level priority (user > local PSP > curated)");
}

// 9. RNA-seq vs. Proteomics concordance + dynamic allCaps independent of refV
{
  const rna = new Map([
    ["ldha", { log2fc: 1.5 }],
    ["pdha1", { log2fc: 0.05 }], // flat mRNA, protein down -> protDownOnly
    ["cs", { log2fc: -0.1 }],    // flat mRNA, protein up -> protUpOnly
    ["hk1", { log2fc: -1.2 }],
  ]);
  const prot = new Map([
    ["ldha", { gene: "LDHA", log2fc: 1.4 }],
    ["pdha1", { gene: "PDHA1", log2fc: -1.6 }],
    ["cs", { gene: "CS", log2fc: 1.3 }],
    ["hk1", { gene: "HK1", log2fc: -1.1 }],
  ]);
  const cmp = compareRnaAndProteomics(rna, prot);
  assert.equal(cmp.nOverlap, 4);
  assert.ok(Number.isFinite(cmp.r));
  assert.equal(cmp.counts.concordant, 2);
  assert.equal(cmp.counts.protDownOnly, 1);
  assert.equal(cmp.counts.protUpOnly, 1);
  assert.equal(cmp.discordant.length, 2);
  console.log("ok   9. compareRnaAndProteomics() computes Pearson r and post-transcriptional discordances");
}

// 10. Absolute ceilings from a reference condition (cfg.fluxCaps, js/sim.js _capsOf): what the app applies when the
//     fold changes multiply a saved scenario's fluxes. They must bind in every solver path, combine with knockdowns
//     (the tighter wins) and never reach the unperturbed reference run.
{
  const { default: loadHighs } = await import("../vendor/highs/highs.mjs");
  const { FbaProblem } = await import("../js/core/fba.js");
  const { presetMedium } = await import("../js/core/medium.js");
  const { Simulator } = await import("../js/sim.js");
  const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, `data/ecoli-gem/${f}`), "utf8"));
  const model = rd("model.json"), st = rd("structures.json"), am = rd("atommaps.json");
  const highs = await loadHighs({ print: () => {}, printErr: () => {} });
  let problem = null;
  const backend = async (msg) => {
    if (msg.type === "init") { problem = new FbaProblem(highs, msg.net); return true; }
    const res = problem.solve(msg.params); res.ms = 0; return res;
  };
  const sim = new Simulator(model, st, am, backend);
  const supplies = presetMedium(model, "m9glc").map((it) => ({ ...it, label: null, fraction: 1 }));
  const cfg = { objective: model.rxns.findIndex((r) => r.obj), maximize: true, parsimonious: true };
  const J = (id) => model.rxns.findIndex((r) => r.id === id);
  const A = (await sim.runSteady(cfg, supplies, st)).frames[0];
  assert.equal(A.status, "optimal");
  const j = J("GAPD"), vA = Math.abs(A.v[j]);
  assert.ok(vA > 1, "glycolysis carries flux in the reference");
  // E_B/E_A = 0.5 on GAPD, applied to the reference flux
  const B = (await sim.runSteady({ ...cfg, fluxCaps: [[j, 0.5 * vA]] }, supplies, st)).frames[0];
  assert.equal(B.status, "optimal");
  assert.ok(Math.abs(B.v[j]) <= 0.5 * vA + 1e-6, `GAPD ${B.v[j]} within 0.5 x ${vA}`);
  assert.ok(B.objective < A.objective - 1e-6, "halving GAPD capacity lowers growth");
  assert.equal(B.ref ?? null, null, "absolute ceilings alone need no unperturbed reference run");
  // with a knockdown as well: both apply, the tighter one wins
  const C = (await sim.runSteady({ ...cfg, perturb: [[j, 0.8]], fluxCaps: [[j, 0.5 * vA]] }, supplies, st)).frames[0];
  assert.ok(Math.abs(C.v[j]) <= 0.5 * vA + 1e-6 && C.ref && Math.abs(Math.abs(C.ref.v[j]) - vA) < 1e-6, "knockdown + ceiling: tighter bound, reference unconstrained");
  // FVA under the same ceilings
  const fr = await sim.fluxRange({ ...cfg, fluxCaps: [[j, 0.5 * vA]] }, supplies, j, null);
  assert.ok(fr.range && Math.max(Math.abs(fr.range[0]), Math.abs(fr.range[1])) <= 0.5 * vA + 1e-6, "FVA respects the ceilings");
  // a dynamic run without perturbations also gets them
  const D = await sim.runDynamic({ ...cfg, fluxCaps: [[j, 0.5 * vA]] }, supplies, st, { hours: 1, biomass: 0.1, pool: 0.0005, frames: 8, res: "log" });
  assert.ok(D.frames.filter((f) => f.status === "optimal").every((f) => Math.abs(f.v[j]) <= 0.5 * vA + 1e-6), "dynamic frames respect the ceilings");
  console.log(`ok  10. absolute ceilings from a reference condition (GAPD ${vA.toFixed(2)} → ≤ ${(0.5 * vA).toFixed(2)}; growth ${A.objective.toFixed(3)} → ${B.objective.toFixed(3)})`);
}

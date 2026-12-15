// Unit tests for js/core/session.js (session diffing, defaults detection, and multi-omics summaries).
// Self-contained: works in CI without tools/, and also validates tools/cordero_fly if present locally.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { diffMediumComponents, summarizeSessionState, diffScenarios, PROT_SELF_REF } from "../js/core/session.js";
import { presetMedium } from "../js/core/medium.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const loadModel = (slug) => JSON.parse(fs.readFileSync(path.join(ROOT, `data/${slug}/model.json`), "utf8"));

// Helper to convert presetMedium() output into captured component shape
function toCapturedComponents(model, items) {
  return items.map((it) => ({
    met: model.mets[it.met].id,
    conc: it.conc, conc0: it.conc0 ?? it.conc, vmax: it.vmax, km: it.km,
    unlimited: !!it.unlimited, hold: !!it.hold, label: null, fraction: 1,
  }));
}

// ---------------------------------------------------------------------------
// 1. Untouched default model (fruitfly-gem) -> 0 modified
// ---------------------------------------------------------------------------
{
  const fly = loadModel("fruitfly-gem");
  const defBio = fly.rxns.find((r) => r.obj)?.id || "MAR00021";
  const defMed = toCapturedComponents(fly, presetMedium(fly, "default"));
  const defaults = {
    mediumId: "default", mediumName: "Default", mediumComponents: defMed,
    measuredSet: "none", measuredTol: 0.25, measuredNgam: 0,
    objectiveRxnId: defBio, grouping: "cell", filter: "all", quantity: "carbon", layer: "flux",
  };
  const captured = {
    mode: "steady",
    medium: { id: "default", name: "Default", components: defMed },
    measured: { set: "none", tol: 0.25, ngam: 0, edited: false, items: [] },
    context: { id: null, mode: "complex", rescued: [] },
    perturbations: [],
    objective: { reaction: defBio, maximize: true, parsimonious: true, secondary: null },
    pools: { mode: "both" },
    dynamic: { hours: 24, biomass: 0.5, pool: 0.5 },
    events: [],
    omics: { exo: null, mtb: null, rna: null, mapping: {} },
    view: { grouping: "cell", filter: "all", quantity: "carbon", layer: "flux", cbEl: "C", cofTab: "ATP" },
  };
  const sum = summarizeSessionState({ model: fly, baseModel: fly, slug: "fruitfly-gem", modelLabel: "Fruitfly-GEM", captured, defaults });
  assert.equal(sum.counts.modified, 0, "untouched default model should report 0 modified categories");
  assert.equal(sum.counts.simModified, 0);
  assert.equal(sum.counts.cmpModified, 0);
  assert.equal(sum.counts.dataLoaded, 0);
  assert.equal(sum.counts.defaults, sum.items.length);
  console.log("ok   1. untouched default fruitfly-gem reports 0 modified");
}

// ---------------------------------------------------------------------------
// 2. Fruitfly custom hemolymph medium + MAR13082 objective (mirrors cordero_fly)
// ---------------------------------------------------------------------------
{
  const fly = loadModel("fruitfly-gem");
  const defBio = fly.rxns.find((r) => r.obj)?.id || "MAR00021";
  const defMed = toCapturedComponents(fly, presetMedium(fly, "default"));
  const defaults = {
    mediumId: "default", mediumName: "Default", mediumComponents: defMed,
    measuredSet: "none", measuredTol: 0.25, measuredNgam: 0,
    objectiveRxnId: defBio, grouping: "cell", filter: "all", quantity: "carbon", layer: "flux",
  };
  // Use real cordero_fly session if available locally, else embedded equivalent fixture
  const corderoPath = path.resolve(ROOT, "..", "MetfluxTools", "cordero_fly", "metfluxlive_session_cordero_isc.json");
  const corderoPathAlt = path.join(ROOT, "tools", "cordero_fly", "metfluxlive_session_cordero_isc.json");
  const realPath = fs.existsSync(corderoPathAlt) ? corderoPathAlt : (fs.existsSync(corderoPath) ? corderoPath : null);
  const sess = realPath
    ? JSON.parse(fs.readFileSync(realPath, "utf8"))
    : {
        settings: {
          mode: "steady",
          medium: {
            id: "user:Mosca adulta, hemolinfa tras 16 h con 5 % sacarosa",
            name: "Mosca adulta, hemolinfa tras 16 h con 5 % sacarosa",
            components: defMed.slice(0, 10).map((c, i) => (i === 0 ? { ...c, conc: 42 } : c)),
          },
          measured: { set: "none", tol: 0.25, ngam: 0, edited: false, items: [] },
          context: { id: null, mode: "complex" },
          perturbations: [],
          objective: { reaction: "MAR13082", maximize: true, parsimonious: true, secondary: null },
          dynamic: { hours: 24, biomass: 0.5, pool: 0.5 },
          events: [],
          omics: { exo: null, mtb: null, rna: null, mapping: {} },
        },
      };

  const sum = summarizeSessionState({
    model: fly, baseModel: fly, slug: "fruitfly-gem", modelLabel: "Fruitfly-GEM 1.2.0",
    captured: sess.settings, defaults,
  });
  const changedIds = sum.items.filter((x) => x.changed).map((x) => x.id);
  assert.deepEqual(changedIds, ["medium", "objective"], `expected only medium & objective changed, got ${changedIds}`);
  assert.equal(sum.counts.modified, 2);
  assert.equal(sum.counts.simModified, 2);
  const med = sum.items.find((x) => x.id === "medium");
  assert.equal(med.diff.isUser, true);
  assert.ok(med.diff.total > 0);
  const obj = sum.items.find((x) => x.id === "objective");
  assert.equal(obj.diff.rxnId, "MAR13082");
  assert.equal(obj.diff.defaultRxnId, defBio);
  assert.ok(obj.diff.rxnName && obj.diff.rxnName !== "MAR13082" || obj.diff.rxnId === "MAR13082");
  console.log(`ok   2. fruitfly custom medium + MAR13082 (${realPath ? "real cordero_fly JSON" : "embedded fixture"})`);
}

// ---------------------------------------------------------------------------
// 3. Rich multi-omics + perturbations + edits + scenarios + pools + view (human-gem)
// ---------------------------------------------------------------------------
{
  const human = loadModel("human-gem");
  const defBio = human.rxns.find((r) => r.obj)?.id || "MAR13082";
  const defMed = toCapturedComponents(human, presetMedium(human, "default"));
  const customMed = [
    ...defMed.slice(1).map((c, i) => (i === 0 ? { ...c, conc: c.conc + 5, label: [0, 1], fraction: 0.5 } : c)),
    { met: human.mets[0].id, conc: 1.5, conc0: 1.5, vmax: 2, km: 0.1, unlimited: false, hold: false, label: null, fraction: 1 },
  ];
  const d = diffMediumComponents(customMed, defMed);
  assert.equal(d.removed.length, 1);
  assert.equal(d.modified.length, 1);
  assert.equal(d.tracers.length, 1);
  assert.equal(d.added.length, 1);

  const defaults = {
    mediumId: "default", mediumName: "Default", mediumComponents: defMed,
    measuredSet: "nci60", measuredTol: 0.25, measuredNgam: 0,
    objectiveRxnId: defBio, grouping: "cell", filter: "all", quantity: "carbon", layer: "flux",
  };
  const captured = {
    mode: "dynamic",
    medium: { id: "default", name: "Default", components: customMed },
    measured: { set: "user", userName: "Hypoxia", tol: 0.1, ngam: 1, edited: true, items: [{ met: defMed[0].met, rate: -1.2 }] },
    context: { id: "user:ctx1", mode: "block", user: { id: "user:ctx1", name: "My RNA-seq", nOff0: 120, nBlocked: 45, rescued: [], info: { matched: 1800 } }, rescued: ["ldha"] },
    perturbations: [{ type: "rxn", target: defBio, activity: 0.5 }],
    objective: { reaction: defBio, maximize: true, parsimonious: false, secondary: null },
    pools: { mode: "mdf" },
    dynamic: { hours: 48, biomass: 0.5, pool: 0.5 },
    events: [{ t: 12, type: "add", met: defMed[0].met, conc: 10 }],
    omics: {
      exo: { table: "met\trate", condition: "Hypoxia", applied: true },
      mtb: { table: "met\tfc", mode: "diff", overlay: true },
      rna: { table: "gene\tlog2fc", fluxMethod: "pfba", overlay: true, markedTf: "MYC" },
      prot: { mode: "diff", diffTable: "protein\tlog2fc\nLDHA\t-1.2", basalTable: "", phosphoTable: "protein\tsite\tlog2fc\nPDHA1\tS293\t2.0", capsApplied: true },
      mapping: {},
    },
    view: { grouping: "bowtie", filter: "active", quantity: "atp", layer: "mtb", cbEl: "N", cofTab: "NADH" },
  };
  const sum = summarizeSessionState({
    model: human, baseModel: human, slug: "human-gem", modelLabel: "Human-GEM",
    captured, defaults,
    edits: [{ op: "remove_rxn", id: defBio }],
    scenarios: [{ name: "Normoxia", summary: "Default", ops: [] }],
    compareWith: "Normoxia",
    omicsLive: {
      exo: { condition: "Hypoxia", nRates: 12, nMapped: 10, nUnmapped: 2, applied: true },
      mtb: { mode: "diff", nMatched: 45, nUnmapped: 3, overlay: true },
      rna: { nGenes: 1200, nTfs: 18, overlay: true, markedTf: "MYC" },
      prot: { nDiff: 120, nBasal: 0, nPhospho: 15, nKnownSites: 4, capsApplied: true, nCapped: 9 },
    },
  });
  assert.equal(sum.counts.modified, 14, "all 14 categories should be detected as modified");
  assert.equal(sum.counts.simModified, 8);
  assert.equal(sum.counts.cmpModified, 1);
  assert.equal(sum.counts.dataLoaded, 4);
  console.log("ok   3. rich multi-omics + proteomics + edits + scenarios + view session detects all 14 categories");
}

// ---------------------------------------------------------------------------
// 4. Scenario-vs-scenario diffing (diffScenarios)
// ---------------------------------------------------------------------------
{
  const ec = loadModel("ecoli-gem");
  const defBio = ec.rxns.find((r) => r.obj)?.id || "BIOMASS_Ec_iML1515_core_75p37M";
  const glcMed = toCapturedComponents(ec, presetMedium(ec, "m9glc"));
  const aceMed = toCapturedComponents(ec, presetMedium(ec, "m9ace"));
  const scenA = {
    mode: "steady",
    medium: { id: "m9glc", name: "M9 Glucose", components: glcMed },
    measured: { set: "none", tol: 0.25, ngam: 0, items: [] },
    context: { id: null, mode: "complex", rescued: [] },
    perturbations: [],
    objective: { reaction: defBio, maximize: true, parsimonious: true, secondary: null },
    pools: { mode: "both" },
    dynamic: { hours: 24, biomass: 0.5, pool: 0.5 },
    events: [],
    omics: { exo: null, mtb: null, rna: null, prot: null },
    view: { grouping: "cell", filter: "all", quantity: "carbon", layer: "flux" },
  };
  const same = diffScenarios({
    model: ec, baseModel: ec,
    labelA: "Glucose", capturedA: scenA, editsA: [],
    labelB: "Glucose copy", capturedB: scenA, editsB: [],
  });
  assert.equal(same.counts.different, 0, "identical scenarios should report 0 differences");

  const scenB = {
    ...scenA,
    medium: { id: "m9ace", name: "M9 Acetate", components: aceMed },
    perturbations: [{ type: "gene", target: "sdhA", activity: 0 }],
    omics: {
      exo: null,
      mtb: null,
      rna: null,
      prot: { mode: "diff", diffTable: "gene\tlog2fc\naceA\t4.2\naceB\t3.9", basalTable: "", phosphoTable: "", capsApplied: true },
    },
  };
  const d = diffScenarios({
    model: ec, baseModel: ec,
    labelA: "M9 Glucose", capturedA: scenA, editsA: [], objectiveValA: 0.708,
    labelB: "M9 Acetate", capturedB: scenB, editsB: [], objectiveValB: 0.306,
  });
  const diffIds = d.items.filter((x) => x.changed).map((x) => x.id);
  assert.deepEqual(diffIds, ["medium", "perturbations", "omics"], `expected medium/perturbations/omics diffs, got ${diffIds}`);
  const medD = d.items.find((x) => x.id === "medium").diff;
  assert.ok(medD.added.length >= 1 && medD.removed.length >= 1, "m9glc -> m9ace should show added acetate and removed glucose");
  const omD = d.items.find((x) => x.id === "omics").diff;
  assert.equal(omD.entries.length, 1);
  assert.equal(omD.entries[0].key, "prot");
  assert.equal(omD.entries[0].status, "added");
  console.log("ok   4. diffScenarios detects identical (0) and medium/perturbations/omics differences");

  // 5. Proteomics capsRef differences & "self" scenario name vs PROT_SELF_REF sentinel
  const protBase = { mode: "diff", diffTable: "gene\tlog2fc\naceA\t-2.0", basalTable: "", phosphoTable: "", capsApplied: true };
  const sSelf = { ...scenA, omics: { ...scenA.omics, prot: { ...protBase, capsRef: PROT_SELF_REF } } };
  const sGlc = { ...scenA, omics: { ...scenA.omics, prot: { ...protBase, capsRef: "M9 Glucose" } } };
  const sLitSelf = { ...scenA, omics: { ...scenA.omics, prot: { ...protBase, capsRef: "self" } } };
  const dRef = diffScenarios({ model: ec, baseModel: ec, labelA: "A", capturedA: sSelf, editsA: [], labelB: "B", capturedB: sGlc, editsB: [] });
  const refOm = dRef.items.find((x) => x.id === "omics");
  assert.equal(refOm.changed, true, "diffScenarios must detect capsRef change between self and a scenario");
  assert.ok(refOm.diff.entries[0].detailA.includes("caps (self)") && refOm.diff.entries[0].detailB.includes("caps (× M9 Glucose)"));
  const dLit = diffScenarios({ model: ec, baseModel: ec, labelA: "A", capturedA: sSelf, editsA: [], labelB: "B", capturedB: sLitSelf, editsB: [] });
  assert.equal(dLit.items.find((x) => x.id === "omics").changed, true, "scenario literally named 'self' must stay distinct from PROT_SELF_REF");
  console.log("ok   5. diffScenarios detects proteomics capsRef differences and keeps literal 'self' distinct from PROT_SELF_REF");
}

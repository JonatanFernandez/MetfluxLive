// The worked-example library (js/ui/demos.js) must stay honest: every step needs its texts and an element
// to point at, every action has to be one the application can replay, and the data a demo ships has to
// reproduce the published numbers it claims to come from.
//
// This test exists because the first version of the intracellular table was transcribed by hand and 7 of
// its 9 metabolites were wrong. A worked example with wrong data teaches the wrong thing, and nothing else
// in the suite would have caught it.
//   node tests/test_demos.mjs
import fs from "node:fs";
import { DEMOS, DEMO_CATEGORIES, ACTIONS, MTB_TABLE } from "../js/ui/demos.js";
import { TOUR_STEPS, TOUR_STEPS_MOBILE } from "../js/ui/tour.js";
import { DICT } from "../js/i18n.js";
import { parseExoTable, groupForRates, ratesFromReplicates, growthRate } from "../js/core/exodata.js";
import { parseWideTable, splitByPattern, contrast, ratioChanges } from "../js/core/metcontrast.js";
import { parseRnaDiffTable, inferRegulatorsMultiOmic } from "../js/core/reginfer.js";
import { MEDIA } from "../js/core/medium.js";
import { MEASURED_SETS } from "../js/core/measured.js";
import { OBJECTIVES } from "../js/core/objectives.js";
import { readEditsFile } from "../js/core/edits.js";

const R = new URL("../", import.meta.url).pathname;
let bad = 0;
const ok = (c, msg) => { console.log((c ? "ok  " : "FAIL") + " " + msg); if (!c) bad++; };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a.toPrecision(4)} vs ${b.toPrecision(4)}, tol ${tol})`);
// tools/ belongs to the separate MetfluxTools repo (.gitignore): absent in CI, present locally.
const readVal = (rel) => {
  if (process.env.CI_NO_TOOLS) return null;
  const p = R + rel;
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
};

const html = fs.readFileSync(R + "index.html", "utf8");
const mobileJs = fs.readFileSync(R + "js/ui/mobile.js", "utf8");
const docsHtml = fs.readFileSync(R + "docs.html", "utf8");
const extraLangs = ["de", "el", "fr", "it", "pt"];
const extraDicts = Object.fromEntries(await Promise.all(
  extraLangs.map(async (l) => [l, (await import(`../js/i18n/${l}.js`)).default])
));
const extraDocs = Object.fromEntries(
  extraLangs.map((l) => [l, fs.readFileSync(`${R}docs/${l}.html`, "utf8")])
);
const allDicts = { en: DICT.en, es: DICT.es, ...extraDicts };

function hasSelectorId(sel, allowMobile = false) {
  if (!sel) return true;
  // Check every comma-separated alternative; at least one leading #id must exist in index.html (or mobile.js).
  const alts = sel.split(",").map((s) => s.trim());
  return alts.some((a) => {
    const m = a.match(/^#([^\s.>+~:[\]]+)/);
    if (!m) return true;
    const id = m[1];
    if (html.includes(`id="${id}"`)) return true;
    if (allowMobile && (mobileJs.includes(`id="${id}"`) || mobileJs.includes(`id = "${id}"`) || mobileJs.includes(`"${id}"`))) return true;
    return false;
  });
}

console.log("== general walkthrough (desktop & mobile) is complete in all 7 languages");
{
  const missDeskSel = TOUR_STEPS.map((s) => s.sel).filter((s) => !hasSelectorId(s, false));
  ok(!missDeskSel.length, `desktop walkthrough: every selector exists in index.html${missDeskSel.length ? " — missing " + missDeskSel.join(", ") : ""}`);
  const missMobSel = TOUR_STEPS_MOBILE.map((s) => s.sel).filter((s) => !hasSelectorId(s, true));
  ok(!missMobSel.length, `mobile walkthrough: every selector exists${missMobSel.length ? " — missing " + missMobSel.join(", ") : ""}`);
  const tourKeys = [...new Set([...TOUR_STEPS, ...TOUR_STEPS_MOBILE].flatMap((s) => [`tour.${s.id}.t`, `tour.${s.id}.b`]))];
  for (const [lang, dict] of Object.entries(allDicts)) {
    const miss = tourKeys.filter((k) => !(k in dict));
    ok(!miss.length, `walkthrough texts in ${lang}${miss.length ? " — missing " + miss.join(", ") : ""}`);
  }
}

console.log("\n== every worked example is complete across all 7 languages and linked to Docs");
{
  const catTagKeys = [
    "demo.cat.all", "demo.filter.tags", "demo.filter.clear", "demo.filter.showing",
    ...DEMO_CATEGORIES.map((c) => `demo.cat.${c}`),
    ...[...new Set(DEMOS.flatMap((d) => d.tags || []))].map((tg) => `demo.tag.${tg}`),
    ...[...new Set(DEMOS.map((d) => d.needs?.model).filter(Boolean))].map((sl) => `demo.org.${sl}`),
  ];
  for (const [lang, dict] of Object.entries(allDicts)) {
    const miss = catTagKeys.filter((k) => !(k in dict));
    ok(!miss.length, `demo categories & tags in ${lang}${miss.length ? " — missing " + miss.join(", ") : ""}`);
  }
}
for (const d of DEMOS) {
  ok(DEMO_CATEGORIES.includes(d.category) && Array.isArray(d.tags) && d.tags.length > 0, `${d.id}: declares valid category (${d.category}) and non-empty tags`);
  const keys = [`demo.${d.id}.title`, `demo.${d.id}.what`]
    .concat(d.steps.flatMap((s) => [`tour.${s.id}.t`, `tour.${s.id}.b`, ...(s.tryIt ? [s.tryIt.key || `tour.${s.id}.try`] : [])]));
  const missByLang = Object.entries(allDicts)
    .map(([l, dict]) => [l, keys.filter((k) => !(k in dict))])
    .filter(([, m]) => m.length);
  ok(!missByLang.length, `${d.id}: texts in all 7 languages${missByLang.length ? " — missing " + missByLang.map(([l, m]) => `${l}:${m.join(",")}`).join("; ") : ""}`);
  const wantPrefix = `${DEMOS.indexOf(d) + 1}. `;
  const badNum = Object.entries(allDicts)
    .filter(([, dict]) => !String(dict[`demo.${d.id}.title`] || "").startsWith(wantPrefix))
    .map(([l]) => l);
  ok(!badNum.length, `${d.id}: title starts with "${wantPrefix}" in all 7 languages${badNum.length ? " — wrong in " + badNum.join(",") : ""}`);
  const missSel = d.steps.map((s) => s.sel).filter((s) => !hasSelectorId(s, false));
  ok(!missSel.length, `${d.id}: every step points at an element that exists${missSel.length ? " — missing " + missSel.join(", ") : ""}`);
  ok(d.steps[0]?.intro === true && !d.steps[0]?.sel, `${d.id}: starts with a centered intro modal step`);
  ok(d.steps[1]?.sel === "#secContext", `${d.id}: steps[1] introduces organism & cell-type context (#secContext)`);
  for (const s of d.steps.filter((x) => x.designPreset)) {
    const dp = R + s.designPreset;
    const exists = fs.existsSync(dp);
    const p = exists ? JSON.parse(fs.readFileSync(dp, "utf8")) : null;
    ok(p?.format === "metfluxlive-design-preset", `${d.id}: designPreset exists and is valid (${s.designPreset})`);
    if (p && d.sessionFile) {
      const sess = JSON.parse(fs.readFileSync(R + d.sessionFile, "utf8"));
      const mdl = JSON.parse(fs.readFileSync(`${R}data/${p.slug}/model.json`, "utf8"));
      const trLib = JSON.parse(fs.readFileSync(`${R}data/tracers.json`, "utf8")).tracers;
      const metName = new Map(mdl.mets.map((m) => [m.id, mdl.bases[m.b].n]));
      const inMed = new Set((sess.settings?.medium?.components || []).map((c) => metName.get(c.met)));
      const defTr = ["glc_u", "glc_12", "glc_1", "gln_u", "gln_5", "lac_u"].filter((id) => {
        const tr = trLib.find((x) => x.id === id);
        return tr && inMed.has(tr.met);
      });
      const o2c = (sess.settings?.medium?.components || []).find((c) => metName.get(c.met) === "O2")?.conc;
      const parityOk = p.slug === sess.model?.slug
        && p.rxnId === s.designRxn
        && (p.contextId ?? null) === (sess.settings?.context?.id ?? null)
        && (p.contextMode ?? "complex") === (sess.settings?.context?.mode ?? "complex")
        && p.measuredSet === sess.settings?.measured?.set
        && p.objectiveId === sess.settings?.objective?.reaction
        && (p.o2Conc == null || Math.abs(o2c - p.o2Conc) < 1e-9)
        && JSON.stringify([...p.tracers].sort()) === JSON.stringify([...defTr].sort());
      ok(parityOk, `${d.id}: designPreset matches session setup & in-medium tracers (${p.tracers.join(",")})`);
      const dist = (a, b) => { let sm = 0; for (let k = 0; k < Math.max(a.length, b.length); k++) { const df = (a[k] || 0) - (b[k] || 0); sm += df * df; } return Math.sqrt(sm) / 0.01; };
      const r5p12 = dist(p.mids.glc_12[0]["ribose-5-phosphate"], p.mids.glc_12[1]["ribose-5-phosphate"]);
      const r5pu = dist(p.mids.glc_u[0]["ribose-5-phosphate"], p.mids.glc_u[1]["ribose-5-phosphate"]);
      // uniform glucose is nearly blind: what it still sees on ribose is dilution by unlabelled carbon, not the C1 cut
      ok(r5p12 > 100 && r5pu < r5p12 / 10, `${d.id}: G6PD preset resolves glc_12 (${r5p12.toFixed(1)}σ) far better than glc_u (${r5pu.toFixed(1)}σ) on ribose-5-phosphate`);
    }
  }
  const badAct = d.actions.map(([a]) => a).filter((a) => !ACTIONS.includes(a));
  ok(!badAct.length, `${d.id}: every action is one the application can replay${badAct.length ? " — unknown " + badAct.join(", ") : ""}`);
  const docsOk = !!d.docs
    && docsHtml.includes(`id="en-${d.docs}"`)
    && docsHtml.includes(`id="es-${d.docs}"`)
    && extraLangs.every((l) => extraDocs[l].includes(`id="${l}-${d.docs}"`));
  ok(docsOk, `${d.id}: linked Docs anchor (#${d.docs}) exists in all 7 languages`);
  ok(!!d.cite, `${d.id}: names the work its data comes from`);
}

{
  // a chapter is an i18n key (the tour prints t(chapter)): a bare "q" or "read" would be printed as such
  const LANGS = ["en", "es", "fr", "de", "pt", "it", "el"];
  const badCh = DEMOS.flatMap((d) => d.steps.filter((s) => s.chapter && LANGS.some((l) => !DICT[l][s.chapter])).map((s) => `${d.id}:${s.id}:${s.chapter}`));
  ok(!badCh.length, `every step's chapter is a key translated in the 7 languages${badCh.length ? ": " + badCh.slice(0, 5).join(", ") : ""}`);
}

console.log("\n== every worked example pins its own setup, and for the right organism");
// An example that leaves a setting unpinned inherits whatever the reader had, and the cell-type context is
// remembered per model in localStorage, so it carries across sessions. That made every example's result
// depend on something it never declared. Each one must now name all six.
for (const d of DEMOS) {
  const org = d.needs?.model;
  if (d.sessionFile) {
    const sfPath = R + d.sessionFile;
    const exists = fs.existsSync(sfPath);
    ok(exists, `${d.id}: sessionFile exists (${d.sessionFile})`);
    if (exists) {
      const sess = JSON.parse(fs.readFileSync(sfPath, "utf8"));
      ok(sess.format === "metfluxlive-session" && sess.model?.slug === org && !!sess.model?.id && !!sess.model?.version, `${d.id}: sessionFile is valid metfluxlive-session for ${org}`);
      let editsOk = false;
      try { readEditsFile(sess.model_edits); editsOk = true; } catch { /* fail below */ }
      ok(editsOk, `${d.id}: sessionFile model_edits passes readEditsFile`);
      const st = sess.settings || {};
      const miss = ["medium", "objective", "context", "measured", "perturbations"].filter((k) => !(k in st));
      ok(!miss.length, `${d.id}: sessionFile pins its whole setup${miss.length ? " — missing: " + miss.join(", ") : ""}`);
      // scenario names are cut to 40 characters on import (js/app.js), and a step that names one that is not there
      // silently shows nothing
      const scNames = new Set((sess.scenarios || []).map((sc) => sc.name));
      const longNames = [...scNames].filter((n) => n.length > 40);
      const named = d.steps.flatMap((s) => [s.showScenario, s.compareWith]).filter((n) => n);
      const unknown = [...new Set(named.filter((n) => !scNames.has(n)))];
      ok(!longNames.length && !unknown.length, `${d.id}: the scenarios its steps show exist, with names of at most 40 characters${longNames.length ? " — too long: " + longNames.join(" | ") : ""}${unknown.length ? " — not in the session: " + unknown.join(" | ") : ""}`);
      const ctxData = JSON.parse(fs.readFileSync(`${R}data/${org}/contexts.json`, "utf8"));
      const ctxIds = new Set(ctxData.contexts.map((c) => c.id));
      const allCtxIds = [st.context?.id, ...(sess.scenarios || []).map((sc) => sc.settings?.context?.id)];
      // null is an explicit "no cell type" (a generic-model scenario); undefined means the setting was never pinned
      const badCtx = allCtxIds.filter((id) => id === undefined || (id !== null && !String(id).startsWith("user:") && !ctxIds.has(id)));
      ok(!badCtx.length, `${d.id}: session & scenarios pin a valid ${org} cell-type context (${st.context?.id})${badCtx.length ? " — invalid: " + badCtx.join(", ") : ""}`);
      if (d.category === "dynamic") ok(st.mode === "dynamic", `${d.id}: dynamic example uses mode === "dynamic"`);
    }
    const mdl = JSON.parse(fs.readFileSync(`${R}data/${org}/model.json`, "utf8"));
    const subsLow = mdl.subsystems.map((s) => s.toLowerCase());
    const badPath = d.steps.filter((s) => s.pathway && !subsLow.some((x) => x === s.pathway.toLowerCase() || x.includes(s.pathway.toLowerCase()))).map((s) => s.pathway);
    ok(!badPath.length, `${d.id}: every step.pathway matches a ${org} subsystem${badPath.length ? " — missing: " + badPath.join(", ") : ""}`);
    continue;
  }
  const has = new Set(d.actions.map((a) => a[0]));
  if (d.needs?.model) has.add("model");
  const miss = ["model", "context", "medium", "measured", "objective", "clearPerturb"].filter((k) => !has.has(k));
  ok(!miss.length, `${d.id}: pins its whole setup${miss.length ? " — leaves to chance: " + miss.join(", ") : ""}`);

  const wrong = [];
  for (const [k, v] of d.actions) {
    if (k === "medium") {
      const m = MEDIA.find((x) => x.id === v);
      if (!m) wrong.push(`medium "${v}" does not exist`);
      else if ((m.org || "human-gem") !== org) wrong.push(`medium "${v}" belongs to ${m.org || "the animal models"}, not ${org}`);
    }
    if (k === "measured" && v !== "none") {
      const m = MEASURED_SETS.find((x) => x.id === v);
      if (!m) wrong.push(`measured set "${v}" does not exist`);
      else if ((m.org || "human-gem") !== org) wrong.push(`measured set "${v}" belongs to ${m.org || "the animal models"}, not ${org}`);
    }
    if (k === "objective") {
      const o = OBJECTIVES.find((x) => x.id === v);
      if (!o) wrong.push(`objective "${v}" does not exist`);
      else if (o.rxn && org !== "human-gem") wrong.push(`objective "${v}" names ${o.rxn}, a Human-GEM reaction, in ${org}`);
    }
  }
  ok(!wrong.length, `${d.id}: its medium, rates and objective belong to ${org}${wrong.length ? " — " + wrong.join("; ") : ""}`);
}

console.log("\n== the medium table gives back the rates it was built from");
{
  // Dietmair et al., PLoS ONE 7:e43394 (2012), Table 2 (µmol/gDW/h, mean ± SD of three reactors), Table S1
  // dry mass 514 pg/cell, growth 0.028 1/h. The time course of example 3 was rebuilt from them
  // (tools/validation/dietmair2012_exo.mjs); the importer has to give every mean and SD back.
  const p = parseExoTable(fs.readFileSync(R + "data/demos/exo_dietmair2012.tsv", "utf8"), { gdwPerCell: 514e-12 });
  ok(!p.errors.length && !p.warnings.length, `parses clean (${p.errors.length} errors, ${p.warnings.length} warnings)`);
  const T2 = { parent: { glucose: [528, 63], "L-lactate": [-695, 92], glutamine: [29, 17], serine: [37, 6], alanine: [-11, 17], ammonium: [-17, 3] },
    producer: { glucose: [431, 38], "L-lactate": [-543, 54], glutamine: [6, 21], serine: [38, 4], alanine: [-17, 24], ammonium: [-17, 2] } };
  const groups = groupForRates(p);
  for (const [cond, want] of Object.entries(T2)) {
    const bad = [];
    for (const [met, [mean, sd]] of Object.entries(want)) {
      const g = groups.find((x) => x.condition === cond && x.metabolite === met);
      const r = g && ratesFromReplicates(g);
      if (!r || Math.abs(1000 * r.rate - mean) > 0.01 * Math.abs(mean) + 0.05 || Math.abs(1000 * r.sd - sd) > 0.02 * sd + 0.05)
        bad.push(`${met} ${r ? (1000 * r.rate).toFixed(1) + " ± " + (1000 * r.sd).toFixed(1) : "missing"}`);
    }
    ok(!bad.length, `${cond}: the published rates and SDs come back${bad.length ? " — " + bad.join("; ") : ""}`);
    const g = groups.find((x) => x.condition === cond);
    const mus = g.replicates.map((r) => growthRate(r.times, r.biomass).mu);
    near(mus.reduce((a, b) => a + b, 0) / mus.length, 0.028, 0.0005, `${cond}: growth is the published 0.028 1/h`);
  }
}

console.log("\n== the intracellular table is the published one, value by value");
{
  const src = JSON.parse(fs.readFileSync(R + "tests/fixtures/dietmair2012_intracellular.json"));
  const by = new Map(src.metabolites.map((m) => [m.metabolite || m.label, m]));
  const lines = MTB_TABLE.split("\n");
  ok(lines[1].startsWith("group\t"), "a group row names the condition of each sample");
  let wrong = [];
  for (const line of lines.slice(2)) {
    const c = line.split("\t"), m = by.get(c[0]);
    if (!m) { wrong.push(`${c[0]} is not in the source`); continue; }
    const same = (vals, ref) => vals.every((x, i) => Math.abs(x - ref[i]) / Math.max(1e-9, Math.abs(ref[i])) < 0.005);
    if (!same(c.slice(1, 5).map(Number), m.producer.map((x) => x.mean))) wrong.push(`${c[0]} producer`);
    if (!same(c.slice(5, 9).map(Number), m.nonProducer.map((x) => x.mean))) wrong.push(`${c[0]} non-producer`);
  }
  ok(!wrong.length, `all ${lines.length - 2} metabolites match tests/fixtures/dietmair2012_intracellular.json${wrong.length ? " — wrong: " + wrong.join(", ") : ""}`);

  // and it still shows what the demo says it shows
  const t = parseWideTable(MTB_TABLE);
  const g = splitByPattern(t, "producer", "parent");
  ok(g.nA === 4 && g.nB === 4 && !g.overlap, `the group row splits it ${g.nA} against ${g.nB}, with no sample on both sides`);
  const c = contrast(g.rows);
  const byLabel = new Map(c.rows.map((r) => [r.label, r.log2fc]));
  const atpAmp = ratioChanges([["ATP", "AMP", ""]], byLabel)[0];
  ok(atpAmp && atpAmp.dlog2 < -0.9, `the energy charge falls, as the demo tells the reader: ATP/AMP ${atpAmp?.dlog2.toFixed(2)} log2 (x${atpAmp?.fold.toFixed(2)})`);
  const lacPyr = ratioChanges([["L-lactate", "pyruvate", ""]], byLabel)[0];
  ok(lacPyr && Math.abs(lacPyr.dlog2 + 0.3) < 0.15, `and lactate/pyruvate matches the whole 52-metabolite panel (-0.30): ${lacPyr?.dlog2.toFixed(2)}`);
}

console.log("\n== the HCT116 RNA-seq table is DepMap's full profile, and its cutoffs give the numbers the tour quotes");
{
  const humanModel = JSON.parse(fs.readFileSync(R + "data/human-gem/model.json", "utf8"));
  const validGenes = new Set(humanModel.genes.map((g) => g[1]));
  const rows = fs.readFileSync(R + "data/demos/rna_hct116_depmap26q3.tsv", "utf8").trim().split("\n").slice(1).map((l) => {
    const [gene, tpm] = l.split("\t");
    return { gene, tpm: Number(tpm) };
  });
  const missing = rows.filter((r) => !validGenes.has(r.gene)).map((r) => r.gene);
  const below = (x) => rows.filter((r) => r.tpm < x).length;
  const tpm = new Map(rows.map((r) => [r.gene, r.tpm]));
  ok(!missing.length && rows.length === 2848, `2,848 genes, all in Human-GEM (${rows.length}${missing.length ? "; missing: " + missing.slice(0, 5).join(", ") : ""})`);
  ok(below(0.5) === 769 && below(1) === 856 && below(2) === 940 && below(5) === 1105, `below 0.5/1/2/5 TPM: ${below(0.5)}/${below(1)}/${below(2)}/${below(5)} (769/856/940/1105)`);
  ok(tpm.get("FXYD2") === 0 && tpm.get("ATP1A1") > 100 && Math.abs(tpm.get("MTHFR") - 3.09) < 0.01 && tpm.get("PCK1") === 0 && tpm.get("PKM") > 2000,
    `values the tour quotes: FXYD2 ${tpm.get("FXYD2")}, ATP1A1 ${tpm.get("ATP1A1")}, MTHFR ${tpm.get("MTHFR")}, PCK1 ${tpm.get("PCK1")}, PKM ${tpm.get("PKM")}`);
  const v = readVal("tools/validation/rnaseq_hct116_demo.json")?.screens;
  if (v) {
    ok(v.generic.all.mcc === 0.391 && v.rna1.all.mcc === 0.386 && v.hpa.all.mcc === 0.39 && v.rna1.nonCommon.tp === 1,
      `essentiality vs CRISPR (MCC): generic ${v.generic.all.mcc}, HPA ${v.hpa.all.mcc}, DepMap 1 TPM ${v.rna1.all.mcc}; HCT116-specific hits ${v.rna1.nonCommon.tp}`);
  } else console.log("skip tools/validation/rnaseq_hct116_demo.json (no local tools/ checkout)");
}

console.log("\n== the ΔarcA transcriptome (GSE153906, all expressed genes) ranks ArcA #1 on E. coli RegulonDB");
{
  const ecoliModel = JSON.parse(fs.readFileSync(R + "data/ecoli-gem/model.json", "utf8"));
  const ecoliReg = JSON.parse(fs.readFileSync(R + "data/ecoli-gem/regulons.json", "utf8"));
  const tsv = fs.readFileSync(R + "data/demos/reg_arca_gse153906.tsv", "utf8");
  const p = parseRnaDiffTable(tsv);
  ok(p.map.size === 4186 && !p.warnings.length, `parses clean (${p.map.size} genes, ${p.warnings.length} warnings)`);
  const arcA = p.map.get("arcA") || [...p.map.values()].find((x) => x.gene === "arcA");
  ok(arcA && arcA.log2fc < -9, `the deleted gene is the most depleted (arcA log2FC ${arcA?.log2fc})`);
  const res = inferRegulatorsMultiOmic(ecoliModel, null, ecoliReg, null, null, p.map, { minTargets: 5 });
  const top = res.tfs[0];
  ok(top && top.tf === "ArcA" && Math.abs(top.zRna + 14.46) < 0.05 && top.nObsRna === 208,
    `ArcA ranks #1 with negative activity (${top?.tf}: t=${top?.zRna?.toFixed(2)}, n=${top?.nObsRna})`);
  const names = res.tfs.slice(0, 5).map((x) => x.tf).join(",");
  ok(names === "ArcA,GlcC,RyhB,PuuR,AppY", `top five as the tutorial says (${names})`);
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_reg.json", "utf8"));
  ok(sess.settings?.omics?.rna?.table === tsv, "the session carries the same table");
  const v = readVal("tools/validation/reg_arca_demo.json");
  if (v) {
    const ry = v.top.find((x) => x.tf === "RyhB");
    ok(ry?.tWithoutArcATargets === -1.5 && v.topWithoutArcA[0].tf === "NtrC" && v.strides.filter((x) => x.rank === 1).length === 6,
      `validation numbers as the tutorial quotes them (RyhB without ArcA ${ry?.tWithoutArcATargets}; first without ArcA ${v.topWithoutArcA[0].tf}; ArcA first in ${v.strides.filter((x) => x.rank === 1).length}/10 subsets)`);
  } else console.log("skip tools/validation/reg_arca_demo.json (no local tools/ checkout)");
}

console.log("\n== ΔarcA Δihf (GSE195954 + ST002076): both deletions found, the other double mutants as controls");
{
  const ecoliModel = JSON.parse(fs.readFileSync(R + "data/ecoli-gem/model.json", "utf8"));
  const ecoliReg = JSON.parse(fs.readFileSync(R + "data/ecoli-gem/regulons.json", "utf8"));
  const tsv = fs.readFileSync(R + "data/demos/ecoli_arcA_ihf_rnaseq.tsv", "utf8");
  const p = parseRnaDiffTable(tsv);
  ok(p.map.size === 4137 && !p.warnings.length, `parses clean (${p.map.size} genes, ${p.warnings.length} warnings)`);
  const res = inferRegulatorsMultiOmic(ecoliModel, null, ecoliReg, null, null, p.map, { minTargets: 5 });
  const rank = (tf) => res.tfs.findIndex((x) => x.tf === tf) + 1;
  const first = res.tfs.slice(0, 3).map((x) => x.tf).join(",");
  ok(rank("ArcA") === 3 && rank("IHF") === 8 && rank("FNR") > 100 && first === "FliZ,GadE,ArcA",
    `ArcA #${rank("ArcA")}, IHF #${rank("IHF")}, FNR #${rank("FNR")}; first three ${first}`);
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_multi.json", "utf8"));
  ok(sess.settings?.omics?.rna?.table === tsv && sess.scenarios?.length === 2 && sess.scenarios[1].settings.perturbations?.[0]?.activity === 0.87,
    "the session carries the same table and the wild-type / glucose −13 % scenarios");
  const v = readVal("tools/validation/multi_ai_demo.json");
  if (v) {
    const r = (c, tf) => v[c].deleted[tf]?.rank ?? v[c].controls[tf]?.rank;
    ok(r("FA", "FNR") === 4 && r("FA", "ArcA") === 3 && r("FA", "IHF") === 114 && r("FI", "FNR") === 28 && r("FI", "IHF") === 2 && r("FI", "ArcA") === 43,
      `controls as the tutorial's table (FA: FNR #${r("FA", "FNR")}, ArcA #${r("FA", "ArcA")}, IHF #${r("FA", "IHF")}; FI: FNR #${r("FI", "FNR")}, IHF #${r("FI", "IHF")}, ArcA #${r("FI", "ArcA")})`);
    const w = v.AI.topWithout.slice(0, 4).map((x) => x.tf).join(",");
    const ry = v.AI.top.find((x) => x.tf === "RyhB");
    ok(w === "FliZ,TorR,GadE,RcsB" && ry?.without.startsWith("-0.99") && v.FA.ihfSignature.FliZ.rank > 55 && v.FI.ihfSignature.TorR.rank <= 8,
      `IHF signature: first without ArcA/IHF targets ${w}; RyhB ${ry?.without}; FliZ in FA #${v.FA.ihfSignature.FliZ.rank}, TorR in FI #${v.FI.ihfSignature.TorR.rank}`);
    const m = Object.fromEntries(v.metabolites.map((x) => [x.met, x.log2fc]));
    ok(m.GABA === 2.59 && m.Glutamate === 2.04 && v.AI.genes.puuD === 4.53 && v.AI.genes.gadA === -5.9 && v.counted.AI.up + v.counted.AI.down === 924,
      `GABA ${m.GABA}, glutamate ${m.Glutamate}, puuD ${v.AI.genes.puuD}, gadA ${v.AI.genes.gadA}; changed genes ${v.counted.AI.up + v.counted.AI.down}`);
  } else console.log("skip tools/validation/multi_ai_demo.json (no local tools/ checkout)");
}

console.log("\n== MDF on aerobic E. coli (Noor 2014, Bennett 2009): the FadR fix, glycolysis, MDH and the measured pools");
{
  const v = readVal("tools/validation/pools_mdf_demo.json");
  if (v) {
    const lim = (x) => x.limiting.map((o) => o.rxn).sort().join(",");
    ok(v.whole.Bstar === 3.3 && v.whole.nRxns === 286 && v.whole.nOutliers === 2 && v.whole.atBstar === 60 && v.whole.limiting.slice(0, 4).every((o) => /^(HACD7|ACACT7r|ECOAH7|CTECOAI7)$/.test(o.rxn)),
      `pFBA as it comes: B* ${v.whole.Bstar} over ${v.whole.nRxns} (${v.whole.nOutliers} set aside), ${v.whole.atBstar} at B*, reversed beta-oxidation limits first`);
    ok(v.fadROff.Bstar === 5.34 && v.fadROff.nRxns === 252 && lim(v.fadROff) === "CBMKr,FBA,GAPD,PGCD,PGK,TPI" && Math.abs(v.fadROff.conc["acetyl-CoA"].centred - 0.1) < 1e-9,
      `FadR regulon off: B* ${v.fadROff.Bstar} over ${v.fadROff.nRxns}, limited by ${lim(v.fadROff)}`);
    const pw = Object.fromEntries(v.pathways.map((x) => [x.label.split(",")[0] + (x.label.includes("Noor's ratio, OAA") ? " oaa" : x.label.includes("Noor") ? " noor" : x.label.includes("Bennett") ? " bennett" : x.label.includes("OAA 10") ? " oaa" : x.label.includes("uncertainty") ? " nosd" : ""), x]));
    const top = (x) => x.limiting.map((s) => s.split(" ")[0]).sort().join(",");
    ok(pw["Glycolysis/Gluconeogenesis"].Bstar === 8.69 && top(pw["Glycolysis/Gluconeogenesis"]) === "ENO,FBA,GAPD,PGK,PGM,TPI",
      `glycolysis alone: ${pw["Glycolysis/Gluconeogenesis"].Bstar}, limited by ${top(pw["Glycolysis/Gluconeogenesis"])}`);
    ok(pw["Citric Acid Cycle"].Bstar === 9.73 && pw["Citric Acid Cycle noor"].Bstar === 6.68 && top(pw["Citric Acid Cycle noor"]) === "FUM,MDH" && pw["Citric Acid Cycle bennett"].Bstar === 8.15 && pw["Citric Acid Cycle oaa"].Bstar === 9.73,
      `TCA alone: app windows ${pw["Citric Acid Cycle"].Bstar}, Noor's NAD ratio ${pw["Citric Acid Cycle noor"].Bstar} (${top(pw["Citric Acid Cycle noor"])}), Bennett's ${pw["Citric Acid Cycle bennett"].Bstar}, OAA 10 nM ${pw["Citric Acid Cycle oaa"].Bstar}`);
    ok(pw["whole network (FadR off) oaa"].Bstar === 4.23 && pw["whole network (FadR off) nosd"].Bstar === 3.88,
      `whole network: OAA 10 nM ${pw["whole network (FadR off) oaa"].Bstar}, no uncertainty allowance ${pw["whole network (FadR off) nosd"].Bstar}`);
    const b = v.bennett, bf = v.bennettFadROff;
    ok(b.nResolved === 86 && b.nFree === 55 && b.rhoCentred === 0.5 && b.rhoMdf === -0.08 && b.highAboveMedian === "11/12" && bf.rhoCentred === 0.4 && bf.highAboveMedian === "10/14",
      `Bennett: ${b.nResolved} resolved, ${b.nFree} compared; rho ${b.rhoCentred} centred / ${b.rhoMdf} raw; FadR off ${bf.rhoCentred}`);
  } else console.log("skip tools/validation/pools_mdf_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_pools.json", "utf8"));
  const fad = sess.scenarios?.[1]?.settings?.perturbations || [];
  ok(sess.settings.pools?.mode === "mdf" && sess.settings.view?.layer === "pools" && sess.scenarios?.length === 2 && fad.map((x) => x.target).join(",") === "fadA,fadB,fadE,fadI,fadJ" && fad.every((x) => x.activity === 0),
    "the session carries the pFBA and FadR-regulon-off scenarios");
  const en = (k) => DICT.en["tour.demo.pools." + k] || "";
  ok(en("run.b").includes("3.30") && en("fadoff.b").includes("5.34") && en("glyc.b").includes("8.69") && en("tca.b").includes("6.68") && en("bennett.b").includes("0.50") && !/0\.633/.test(en("run.b") + en("limiting.b")),
    "the English texts quote the numbers above");
}

console.log("\n== E. coli on glucose vs acetate (Schmidt 2016): what sets growth, the shunt, PFOR, Acs, flux caps");
{
  const v = readVal("tools/validation/schmidt_acetate_demo.json");
  if (v) {
    const o2 = Object.fromEntries(v.o2Sweep.map((x) => [x.o2Vmax, x]));
    ok(v.growth.glc === 0.708 && v.growth.ace === 0.2997 && v.exchanges.ace.o2 === -14.93 && v.exchanges.ace.ac === -13.93 && o2[20].ace.mu === 0.4168 && o2[10].glc.mu === 0.5421,
      `growth ${v.growth.glc} / ${v.growth.ace}; on acetate O2 at its ceiling (${v.exchanges.ace.o2}), acetate ${v.exchanges.ace.ac} of 24.7; O2 20 -> ${o2[20].ace.mu}`);
    ok(v.asIs.POR5ace === -0.9 && v.knockouts.aceA.ace === 0.2994 && v.knockouts.aceA.acePforOff === 0 && v.knockouts["aceB glcB"].acePforOff === 0.2767,
      `PFOR runs backwards (${v.asIs.POR5ace}); aceA KO ${v.knockouts.aceA.ace} with PFOR, ${v.knockouts.aceA.acePforOff} without; malate synthase KO ${v.knockouts["aceB glcB"].acePforOff}`);
    const c = Object.fromEntries(v.central.map((x) => [x.rxn, x]));
    ok(c.ICL.vAce === 3.22 && c.ICDHyr.vAce === 6.51 && c.ICDHyr.protLog2fc === -0.22 && c.PPCK.vAce === 1.48 && c.PPCK.protLog2fc === 2.57 && c.ACS.vAce === 0 && c.ACKr.vAce === 14.11,
      `ICL ${c.ICL.vAce}, ICDH ${c.ICDHyr.vAce} (protein ${c.ICDHyr.protLog2fc}), PPCK ${c.PPCK.vAce} (pckA resolved, ${c.PPCK.protLog2fc}), ACS ${c.ACS.vAce}, ACKr ${c.ACKr.vAce}`);
    ok(v.acsRoute.mu === 0.2086 && v.acsRoute.drop === 0.3 && v.globalShift.medianAll === -0.6 && v.agreement.spearman === 0.13 && v.agreement.signExpectedByChance === 0.81,
      `Acs only ${v.acsRoute.mu} (-${v.acsRoute.drop * 100} %); median protein ${v.globalShift.medianAll}; rho ${v.agreement.spearman}; sign by chance ${v.agreement.signExpectedByChance}`);
    ok(v.fluxCaps.nCappedAce === 241 && v.fluxCaps.asApp.mu === 0.0262 && v.fluxCaps.onGlucoseFlux.mu === 0.0618,
      `flux caps: ${v.fluxCaps.nCappedAce} capped, growth ${v.fluxCaps.asApp.mu} (as the app applies them), ${v.fluxCaps.onGlucoseFlux.mu} (against glucose fluxes)`);
    const iso = v.isozymes.knockouts;
    ok(v.isozymes.gpr.ACKr === "ackA or purT or tdcD" && v.isozymes.gpr.PTAr === "pta or eutD" && iso["acs ackA pta"].mu === 0.2997 && iso["acs ackA pta"].flux.ACKr === 14.11 && iso["ackA pta eutD"].mu === 0.2086 && iso["acs ackA pta eutD"].mu === 0 && iso["acs ackA pta purT tdcD"].mu === 0,
      `isozymes: acs ackA pta KO still ${iso["acs ackA pta"].mu} (ACKr ${iso["acs ackA pta"].flux.ACKr} via PurT/TdcD + EutD); + eutD ${iso["ackA pta eutD"].mu} = Acs only; all routes gone 0`);
  } else console.log("skip tools/validation/schmidt_acetate_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_schmidt2016_acetate.json", "utf8"));
  const names = sess.scenarios.map((x) => x.name);
  const hasPfor = (x) => (x.settings.perturbations || []).some((p) => p.target === "pfo" && p.activity === 0);
  ok(sess.compare_with === "Glucose · Schmidt medium" && names.length === 7 && sess.scenarios.filter(hasPfor).length === 5 && sess.settings.omics?.prot?.diffTable?.startsWith("gene\tlog2fc"),
    "the session carries the seven scenarios, PFOR off in five, and the proteomics table");
  const en = (k) => DICT.en["tour.demo.ecoliAce." + k] || "";
  ok(en("run.b").includes("0.708") && en("o2.b").includes("0.42") && en("aceA.b").includes("0.299") && en("acs.b").includes("30 %") && en("acs.b").includes("0.300 h⁻¹") && en("acs.b").includes("Marolewski") && en("caps.b").includes("0.026") && en("caps.b").includes("0.062") && en("caps.b").includes("254") && !/0\.306|253 /.test(Object.keys(DICT.en).filter((k) => k.includes("ecoliAce")).map((k) => DICT.en[k]).join(" ")),
    "the English texts quote the numbers above, and the old 0.306 / 253 claims are gone");
}

console.log("\n== Yeast in a glucose-limited chemostat (Lahtvee 2017 via GECKO; van Hoek 1998): yield, k_app, the Crabtree effect");
{
  const v = readVal("tools/validation/lahtvee_yeast_demo.json");
  if (v) {
    const ref = v.reference, P = v.proteome, vh = Object.fromEntries(v.vanHoek.map((x) => [x.D, x]));
    ok(ref.glucoseOnly.mu === 0.0898 && ref.glucoseOnly.o2 === -2.576 && ref.glucoseOnly.eth === 0 && ref.glucoseOnly.yield_gPerG === 0.453 && ref.yieldMeasured_gPerG === 0.505 && ref.allPinned.mu === 0.1061 && ref.allPinned.glc === -1.32 && ref.allPinnedTol5.mu === 0.0919,
      `D = 0.1: growth ${ref.glucoseOnly.mu} (yield ${ref.glucoseOnly.yield_gPerG} vs ${ref.yieldMeasured_gPerG}); all rates pinned ±20 % ${ref.allPinned.mu} (glucose ${ref.allPinned.glc}), ±5 % ${ref.allPinnedTol5.mu}`);
    ok(P.rows === 1772 && P.totalMeasured_mg === 203.4 && P.measuredShareOfPtot === 0.481 && P.modelGenesMatched === 577 && P.genes.PDC1 === 1.88 && P.genes.ALD4 === 5.197 && P.genes.ADH1 === 0 && P.genes.ENO2 === 0,
      `proteome: ${P.rows} proteins, ${P.totalMeasured_mg} mg/gDW (${P.measuredShareOfPtot} of Ptot), ${P.modelGenesMatched} model genes; PDC1 ${P.genes.PDC1}, ALD4 ${P.genes.ALD4}; ADH1 and ENO2 absent`);
    const k = P.kapp, kr = k.keyRxns;
    ok(k.n === 270 && k.median === 1.55 && kr.GAPDH.kapp_s === 13.564 && kr.FBA.kapp_s === 4.531 && kr.PDC.v === 0 && Math.round(k.keyRxns.ATPsynth.kapp_s) === 1172 && Math.round(P.atpSynthaseByF1_s.ATP2) === 223 && Math.round(kr.GAPDH.kapp035_s) === 134,
      `k_app: ${k.n} reactions, median ${k.median} s-1; GAPDH ${kr.GAPDH.kapp_s} (${kr.GAPDH.kapp035_s} at D 0.35); ATP synthase ${kr.ATPsynth.kapp_s} by its scarcest subunit, ${P.atpSynthaseByF1_s.ATP2} by F1`);
    ok(vh[0.28].o2Free.mu === 0.2835 && vh[0.35].o2Free.mu === 0.7216 && vh[0.35].o2Free.eth === 0 && vh[0.35].o2Free.o2 === 19.17 && vh[0.35].o2Measured.eth === 10.79 && vh[0.35].o2Measured.mu === 0.3143 && vh[0.4].o2Measured.eth === 16.11,
      `van Hoek D 0.35: O2 free ${vh[0.35].o2Free.mu} h-1 with no ethanol (O2 ${vh[0.35].o2Free.o2}); O2 at the measured 5.1: ethanol ${vh[0.35].o2Measured.eth} (measured 9.5)`);
  } else console.log("skip tools/validation/lahtvee_yeast_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_gecko_yeast.json", "utf8"));
  const glcCap = (st) => { const c = st.medium.components.find((x) => x.met === "s_0565"); return c.vmax * c.conc / (c.km + c.conc); };
  ok(sess.scenarios.length === 4 && Math.abs(glcCap(sess.settings) - 1.1) < 1e-4 && Math.abs(glcCap(sess.scenarios[2].settings) - 8.6) < 1e-4 && sess.scenarios[1].settings.measured.items.length === 8 && sess.settings.omics.prot.mode === "basal" && sess.settings.context.id === "strain:CEN.PK113-7D",
    "the session: glucose ceilings 1.1 and 8.6, eight pinned rates, the basal proteome, CEN.PK113-7D");
  const en = (x) => DICT.en["tour.demo.yeastBasal." + x] || "";
  const all = Object.keys(DICT.en).filter((x) => x.includes("yeastBasal")).map((x) => DICT.en[x]).join(" ");
  ok(en("run.b").includes("0.090") && en("pinned.b").includes("0.106") && en("kapp.b").includes("1.6 s") && en("crabtree.b").includes("0.722") && en("o2cap.b").includes("10.8") && !/0\.664|0\.134|28 combined|nmol\/gDW,/.test(all),
    "the English texts quote the numbers above, and the old 0.664 / 0.134 / 28 pool-shift claims are gone");
}

console.log("\n== E. coli in LB vs M9 glucose (Schmidt 2016): growth set by the ceilings, what the model and the cell stop making");
{
  const v = readVal("tools/validation/schmidt_lb_demo.json");
  if (v) {
    const g = v.growth, sw = Object.fromEntries(v.sweep.map((x) => [`${x.aaScale}/${x.o2}`, Math.round(x.mu * 100) / 100]));
    ok(g.glc === 0.708 && g.lb === 0.6615 && g.lbPforOn === 0.6615 && v.aaAtCap.length === 12 && v.o2Lb === 14.93 && sw["2/1000"] === 1.74 && sw["1/30"] === 0.95,
      `growth: M9 glucose ${g.glc}, LB ${g.lb} (measured 0.58 / 1.90); 12 amino acids and O2 at their ceilings; amino acids ×2 with O2 free ${sw["2/1000"]}`);
    const P = v.proteome, O = P.operons, so = v.switchedOff, x = v.rxns;
    ok(P.matched === 911 && P.medianAll === 1.66 && P.ribosomal.relative === 0.73 && O.his.relative === -2.76 && O.arg.relative === -3.54 && so.nOff === 125 && so.nKept === 208 && so.medianOffRel === -1.63 && so.pPerm <= 0.001 && v.rhoPath === 0.69,
      `proteome: baseline +${P.medianAll}, ribosomes +${P.ribosomal.relative} above it, his ${O.his.relative}; switched-off reactions ${so.medianOffRel} vs ${so.medianKeptRel} (p ${so.pPerm}); pathways rho ${v.rhoPath}`);
    ok(x.ATPPRT.vLb === 0 && x.ATPPRT.vGlc === 0.07 && x.DAPDC.vLb === 0 && x.DHDPS.vLb === 0.02 && x.SERD_L.vLb === 1.37 && x.ASPT.vLb === 1.56 && x.TRPAS2.genes.tnaA === 7.22,
      "the quoted reactions: histidine and lysine synthesis off in LB, DAP kept, serine/aspartate burnt, tnaA +7.2");
  } else console.log("skip tools/validation/schmidt_lb_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_schmidt2016_lb.json", "utf8"));
  const cap = (st, met) => { const c = st.medium.components.find((y) => y.met === met); return c ? c.vmax : null; };
  ok(sess.scenarios.length === 3 && sess.settings.context.id === "strain:BW25113" && sess.scenarios.every((sc) => sc.settings.perturbations.some((q) => q.target === "pfo")) && cap(sess.scenarios[2].settings, "his__L_e") === 2 && cap(sess.scenarios[2].settings, "o2_e") === 1000 && sess.settings.omics.prot.mode === "diff",
    "the session: M9 glucose, LB, LB with amino acids ×2 and O2 free; BW25113, PFOR off, the LB/glucose proteome");
  const en = (k) => DICT.en["tour.demo.ecoliLb." + k] || "";
  const all = Object.keys(DICT.en).filter((k) => k.includes("ecoliLb")).map((k) => DICT.en[k]).join(" ");
  ok(en("run.b").includes("0.662") && en("ceil.b").includes("1.74") && en("prot.b").includes("+1.66") && en("agree.b").includes("−1.63") && en("agree.b").includes("0.69") && en("catab.b").includes("1.37") && !/70 reactions|30 pool/.test(all),
    "the English texts quote the numbers above, and the old 70-cap / 30-pool-shift claims are gone");
}

console.log("\n== ccRCC vs normal kidney (Clark 2019 CPTAC, Hakimi 2016): respiratory proteins fall, a proteome-capped model ferments");
{
  const v = readVal("tools/validation/clark_ccrcc_demo.json");
  if (v) {
    const G = v.groups, M = v.model;
    ok(G.complexI.prot === -1.59 && G.complexI.rna === -0.28 && G.glycolysis.prot === 0.81 && G.gluconeogenesis.prot === -2.08 && v.proteome.sig === 1058 && v.genes.NDUFS4.prot === -2.18,
      `proteome: complex I ${G.complexI.prot} protein vs ${G.complexI.rna} mRNA; glycolysis ${G.glycolysis.prot}; ${v.proteome.sig} proteins changed (paper ${v.proteome.paper.sig})`);
    ok(M.A.mu === 0.0238 && M.B.mu === 0.0238 && M.A.lactate === 0 && M.B.lactate > 0.8 && M.B.exchanges.glucose < -0.44 && M.A.exchanges.glucose > -0.03 && M.pdhOnly.lactate === 0 && M.B.idh.every((x) => x.v > 0),
      `model: same growth ${M.B.mu}; glucose ${M.A.exchanges.glucose} -> ${M.B.exchanges.glucose}, lactate 0 -> ${M.B.lactate}; PDH alone no lactate; IDH1 stays oxidative`);
    ok(v.metabolites["fructose-6-phosphate"].fc === 2.75 && v.metabolites.fumarate.fc === -1.74 && v.metabolites["glutathione, reduced (GSH)"].fc === 3.86,
      "metabolites: F6P +2.75, fumarate -1.74, GSH +3.86 as Hakimi reports");
  } else console.log("skip tools/validation/clark_ccrcc_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_cptac_ccrcc.json", "utf8"));
  const kd = (sc) => Object.fromEntries(sc.settings.perturbations.map((p) => [p.target, p.activity]));
  ok(sess.scenarios.length === 3 && sess.scenarios[0].settings.perturbations.length === 0 && kd(sess.scenarios[1]).NDUFS4 === 0.33 && kd(sess.scenarios[1]).PDHB === 0.44 && Object.keys(kd(sess.scenarios[2])).join() === "PDHB" && sess.settings.context.id === "hpa_tissue:kidney" && sess.settings.omics.prot.phosphoTable.length > 0,
    "the session: kidney, kidney with respiration + PDH capped, PDH only; proteome, phosphosites, metabolites and RNA");
  const en = (k) => DICT.en["tour.demo.cptacCcrcc." + k] || "";
  ok(en("rna.b").includes("−1.59") && en("run.b").includes("0.81") && en("oxphos.b").includes("0.142") && en("pdh.b").includes("0.021") && en("phospho.b").includes("+1.13") && en("prot.b").includes("1,058"),
    "the English texts quote the numbers above");
}

console.log("\n== E. coli glucose batch by dFBA (Varma & Palsson 1994, Enjalbert 2015, Crown 2015): overflow, switch to acetate, no growth without the shunt");
{
  const v = readVal("tools/validation/varma_dfba_demo.json");
  if (v) {
    const W = v.dyn.wt, N = v.dyn.noShunt, O = v.dyn.o2x2, at = (s, t) => s.frames.reduce((a, f) => (Math.abs(f.t - t) < Math.abs(a.t - t) ? f : a));
    ok(Math.abs(v.per100.batch.ac - 79.88) < 0.1 && v.per100.batch.o2 >= v.per100.crown.o2[1] && v.per100.batch.o2 <= v.per100.crown.o2[2] && v.onset.glc === 6.99,
      `overflow: ${v.per100.batch.ac} acetate and ${v.per100.batch.o2} O2 per 100 glucose (Crown ${v.per100.crown.ac[0]}, ${v.per100.crown.o2[0]}); starts at glucose ${v.onset.glc}`);
    const a = at(W, 2.57), n = at(N, 2.57), o = at(O, 1.02);
    ok(at(W, 1.02).vAc > 8 && o.vAc === 0 && o.mu > 0.89 && a.mu > 0.18 && a.PTAr < -9 && a.ICL > 2 && W.acMax.ac > 5.8 && W.glcOut > 2.2 && W.glcOut < 2.4,
      `batch: acetate ${at(W, 1.02).vAc} at the O2 cap, none with O2 doubled; on acetate mu ${a.mu}, PTAr ${a.PTAr}, ICL ${a.ICL}; peak ${W.acMax.ac} mM`);
    ok(n.mu === 0 && n.vAc === -1.1 && n.ICL === 0 && N.last.ac > 4 && N.optimal === N.frames.length && W.optimal === W.frames.length && v.dyn.o2x2.optimal === v.dyn.o2x2.frames.length && v.dyn.probe.last.status === "infeasible",
      `without the shunt: growth ${n.mu}, acetate uptake ${-n.vAc}, ${N.last.ac} mM left at ${N.last.t} h; every run of the session feasible to its end; run on to 3.5 h the batch stops (infeasible)`);
  } else console.log("skip tools/validation/varma_dfba_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_dyn_ecoli.json", "utf8"));
  const genes = (sc) => sc.settings.perturbations.map((p) => p.target + ":" + p.activity).join();
  ok(sess.scenarios.length === 3 && sess.scenarios.every((sc) => sc.settings.mode === "dynamic") && sess.scenarios.map((sc) => sc.settings.dynamic.hours).join() === "3.2,3.5,2.05" && genes(sess.scenarios[0]) === "pfo:0" && genes(sess.scenarios[1]) === "pfo:0,aceA:0" && sess.scenarios[2].settings.medium.components.find((c) => c.met === "o2_e").vmax === 30,
    "the session: batch with PFOR off (3.2 h), + aceA off (3.5 h), + O2 cap 30 (2.05 h)");
  const en = (k) => DICT.en["tour.demo.dynEcoli." + k] || "";
  ok(en("overflow.b").includes("79.9") && en("overflow.b").includes("70.7") && en("oxygen.b").includes("6.99") && en("acetate.b").includes("−9.24") && en("enjalbert.b").includes("1.10") && en("end.b").includes("3.27"),
    "the English texts quote the numbers above");
}

console.log("\n== Drosophila gut regeneration (Bellec 2026, GSE253624): 2×2 RNA-seq, slgA switch, and why threshold FBA is brittle");
{
  const v = readVal("tools/validation/cordero_fly_demo.json");
  if (v) {
    ok(v.objectives.biomass.cells.every((x) => x === 0.0355),
      "biomass growth is 0.0355 1/h across all four cells");
    ok(v.objectives.deoxycytidine.cells.join(",") === "0.2007,0.2632,0.2729,0.2104",
      `deoxycytidine capacity: ${v.objectives.deoxycytidine.cells.join(" / ")}`);
    ok(v.separators[0].helpers[0].rxn === "MAR08611" && v.slgA.off.join(",") === "0.2007,0.2007,0.2104,0.2104" && v.slgA.on.join(",") === "0.2632,0.2632,0.2729,0.2729",
      `single reaction ${v.separators[0].helpers[0].rxn} (slgA) accounts for 100 % of the flip`);
  } else console.log("skip tools/validation/cordero_fly_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_cordero_fly.json", "utf8"));
  ok(sess.scenarios.length === 8 && sess.settings.omics?.rna?.table?.length > 100000,
    `the session carries 8 scenarios and the full 2×2 RNA-seq table (${sess.scenarios.length} scenarios)`);
  const en = (k) => DICT.en["tour.demo.cordero." + k] || "";
  ok(en("run.b").includes("0.0355") && en("slga.b").includes("MAR08611") && en("dcyt.b").includes("0.2007") && en("dcyt.b").includes("0.2632") && en("aub.b").includes("0.2104") && en("robust.b").includes("0.5 TPM"),
    "the English texts quote the verified numbers above");
}

console.log("\n== Sdhb knockout in mouse kidney epithelium (Cardaci 2015): TCA truncation, Clybl shortcut, Pcx activation");
{
  const v = readVal("tools/validation/cardaci_sdhb_demo.json");
  if (v) {
    ok(v.context.offGenes === 400 && v.context.blockedRxns === 356,
      `proximal tubule context: ${v.context.offGenes} silenced genes, ${v.context.blockedRxns} blocked reactions`);
    ok(v.growth.wt === 0.03704 && v.growth.ko === 0.03704 && v.growth.koNoClybl === 0.03704 && v.growth.stdBioWT === 0.00016,
      `growth: MFL_biomass_nocof ${v.growth.wt} (WT/KO/KO+Cly0), standard biomass ${v.growth.stdBioWT}`);
    ok(v.fluxes.MAR04652.wt === -0.1701 && v.fluxes.MAR04652.ko === 0 && v.fluxes.MAR20111.ko === 0.0647 && v.fluxes.MAR04143.ko === 0 && v.fluxes.MAR04143.koNoClybl === 0.0134,
      `SDH ${v.fluxes.MAR04652.wt}->0, Clybl 0->${v.fluxes.MAR20111.ko}, Pcx 0->${v.fluxes.MAR04143.koNoClybl} once MAR20111=0`);
    ok(v.pools.ko[0].met === "succinate" && v.pools.ko[0].delta === 0.169 && v.pools.ko[1].met === "fumarate" && v.pools.ko[1].delta === -0.122 && v.pools.ko[2].met === "malate" && v.pools.ko[2].delta === -0.047,
      `pools WT->KO: succinate ${v.pools.ko[0].delta}, fumarate ${v.pools.ko[1].delta}, malate ${v.pools.ko[2].delta}`);
    ok(v.nutrientScreen.essentialWT === 14 && v.nutrientScreen.diffKO.length === 0,
      `conditional nutrient screen: ${v.nutrientScreen.essentialWT} essential in WT, ${v.nutrientScreen.diffKO.length} unique to Sdhb KO`);
  } else console.log("skip tools/validation/cardaci_sdhb_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_ko.json", "utf8"));
  ok(sess.model?.slug === "mouse-gem" && sess.compare_with === "WT" && sess.scenarios?.length === 1,
    "the session uses mouse-gem with saved WT scenario compared against Sdhb KO");
  const en = (k) => DICT.en["tour.demo.ko." + k] || "";
  const all = Object.keys(DICT.en).filter((k) => k.startsWith("tour.demo.ko.")).map((k) => DICT.en[k]).join(" ");
  ok(en("ctx.b").includes("400") && en("ctx.b").includes("356") && en("obj.b").includes("0.0370") && en("consensus.b").includes("+0.169") && en("consensus.b").includes("−0.122") && en("consensus.b").includes("−0.047") && en("clybl.b").includes("+0.065") && en("fix.b").includes("+0.013") && !/403 silenced|Step 5 ·/.test(all),
    "the English texts quote the verified numbers above and drop stale 403 / Step 5 claims");
}

console.log("\n== Known iML1515 artefacts across every E. coli scenario (MetfluxTools validation/ecoli_artifact_audit.mjs)");
{
  // Model-wide artefacts, explained in the documentation ("Known model artefacts") and left in place: pFBA runs the
  // fad cycle backwards to make acyl-CoAs and makes carbamoyl phosphate with carbamate kinase (ybcF) instead of
  // CarAB. Any other flag must be declared here, scenario by scenario, with the reason.
  const MODEL_WIDE = new Set(["revBetaOx", "CBMKr_forward"]);
  const DECLARED = {
    "session_schmidt2016_acetate.json|Acetate · PFOR left on (as it comes)": ["PFOR_reverse"], // example 10 shows it on purpose
    "session_schmidt2016_acetate.json|Acetate · aceA knocked out, PFOR left on": ["PFOR_reverse"], // idem: ΔaceA grows only through it
  };
  const au = readVal("tools/validation/ecoli_artifact_audit.json");
  if (au) {
    // the audit must be current: same E. coli sessions and scenario names as data/demos
    const want = [];
    for (const f of fs.readdirSync(R + "data/demos").filter((x) => x.startsWith("session_") && x.endsWith(".json")).sort()) {
      const se = JSON.parse(fs.readFileSync(R + "data/demos/" + f, "utf8"));
      if ((se.model?.slug || se.model) !== "ecoli-gem") continue;
      want.push(f + "|(current state)", ...(se.scenarios || []).map((x) => f + "|" + x.name));
    }
    const have = au.scenarios.map((x) => x.session + "|" + x.scenario);
    ok(want.join("\n") === have.join("\n"), `the audit covers the ${want.length} E. coli scenarios of the examples (rerun the script after changing a session)`);
    const undeclared = au.scenarios.flatMap((x) => x.flags.filter((fl) => !MODEL_WIDE.has(fl) && !(DECLARED[x.session + "|" + x.scenario] || []).includes(fl)).map((fl) => `${x.demo}: ${x.scenario}: ${fl}`));
    ok(!undeclared.length, undeclared.length ? `undeclared artefacts: ${undeclared.join("; ")}` : "no artefact outside the model-wide ones and the declared exceptions");
    const stale = Object.entries(DECLARED).filter(([k, fls]) => { const x = au.scenarios.find((y) => y.session + "|" + y.scenario === k); return !x || fls.some((fl) => !x.flags.includes(fl)); }).map(([k]) => k);
    ok(!stale.length, stale.length ? `declared but not found: ${stale.join("; ")}` : "every declared exception still occurs");
    const fadOff = au.scenarios.find((x) => x.session === "session_pools.json" && x.scenario === "FadR regulon off (glucose)");
    const pforOff = au.scenarios.filter((x) => /schmidt2016|dyn_ecoli|edit_butyrate/.test(x.session) && !/PFOR left on/.test(x.scenario));
    ok(fadOff && !fadOff.flags.includes("revBetaOx") && pforOff.every((x) => !x.flags.includes("PFOR_reverse")),
      `example 8's FadR-off scenario has no reversed β-oxidation; PFOR stays forward wherever examples 10, 12, 16 and 18 switch it off (${pforOff.length} scenarios)`);
  } else console.log("skip tools/validation/ecoli_artifact_audit.json (no local tools/ checkout)");
}

console.log("\n== E. coli butyrate adaptation & Model Editor gap-filling (Katz, Grajeda-Iglesias 2023)");
{
  const v = readVal("tools/validation/katz_butyrate_demo.json");
  if (v) {
    ok(v.production.uneditedLB === 0 && v.production.editedWtLB === 8.709 && v.production.editedWtLB_noGlc === 7.495,
      `WT butyrate synthesis: stock ${v.production.uneditedLB} -> edited LB ${v.production.editedWtLB} (amino acids only ${v.production.editedWtLB_noGlc})`);
    ok(v.epistasis.wt.status !== "optimal" && v.epistasis.fadR_only.status !== "optimal" && v.epistasis.atoCc_only.status !== "optimal"
      && v.epistasis.doubleMutant.mu === 0.2574 && v.epistasis.doubleNoShunt.mu === 0,
      `epistasis: WT/fadR_only/atoCc_only infeasible, doubleMutant mu=${v.epistasis.doubleMutant.mu}, ΔaceA mu=${v.epistasis.doubleNoShunt.mu}`);
    ok(v.dyn.adapted.allOptimal && v.dyn.adapted.last.B > v.dyn.wt.last.B * 1.25 && v.dyn.noShunt.last.mu === 0,
      `dFBA: adapted allOptimal (${v.dyn.adapted.last.B} gDW/L) > WT (${v.dyn.wt.last.B}), ΔaceA flat (${v.dyn.noShunt.last.B})`);
  } else console.log("skip tools/validation/katz_butyrate_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_edit_butyrate.json", "utf8"));
  const ops = sess.model_edits?.operations || [];
  const addIds = ops.filter((o) => o.op === "addRxn").map((o) => o.id).sort().join(",");
  const butctOp = ops.find((o) => o.op === "editRxn" && o.id === "BUTCT");
  ok(addIds === "FA40ACPHi,FACOAE40" && butctOp?.lb === -1000 && sess.scenarios?.length === 5,
    `session_edit_butyrate.json carries native edits (${addIds}, reversible BUTCT) and 5 scenarios`);
  const en = (k) => DICT.en["tour.demo.editButyrate." + k] || "";
  ok(en("synth.b").includes("8.709") && en("synth.b").includes("7.495") && en("epistasis.b").includes("0.257")
    && en("phase2.b").includes("0.844") && en("shunt.b").includes("iclR"),
    "the English texts quote the verified numbers and RegulonDB FadR->iclR(+) clue");
}

console.log("\n== Acetaminophen detoxification, reversed SHMT2 in MASLD & dynamic PK-dFBA (Ghrayeb 2024)");
{
  const v = readVal("tools/validation/ghrayeb_apap_demo.json");
  if (v) {
    const A = v.approachA, B = v.approachB;
    ok(A.healthy.APAP_GST === 1 && A.masld.APAP_GST === 0.2053 && A.shmt2Ko.APAP_GST === 0.3553 && A.glyRescue.APAP_GST === 0.4011 && A.masldNacOnly.APAP_GST === 0.2053,
      `Approach A APAP_GST: healthy ${A.healthy.APAP_GST}, MASLD ${A.masld.APAP_GST}, SHMT2 KO ${A.shmt2Ko.APAP_GST}, Gly rescue ${A.glyRescue.APAP_GST}, NAC-only ${A.masldNacOnly.APAP_GST}`);
    ok(A.healthy.mids.serC.m2 === 0 && A.masld.mids.serM.m2 > 85 && A.shmt2Ko.mids.serC.m2 === 0 && A.masld.mids.apapGshC.m2 > 85,
      `Approach A [U-13C2]glycine: ser[m] M+2 ${A.healthy.mids.serC.m2}% -> ${A.masld.mids.serM.m2}% -> ${A.shmt2Ko.mids.serC.m2}% (SHMT2 KO); APAP-GSH[c] M+2 ${A.masld.mids.apapGshC.m2}%`);
    const pMe = A.pools.find((p) => p.met === "5,10-methylene-THF"), pGly = A.pools.find((p) => p.met === "glycine"), pSer = A.pools.find((p) => p.met === "serine");
    ok(pMe?.source === "consensus" && pGly?.source === "mixed" && pSer?.source === "mixed",
      `Approach A pools: 5,10-meTHF ${pMe?.source}, glycine ${pGly?.source}, serine ${pSer?.source}`);
    ok(B.overdose.allOptimal && B.therapeutic.allOptimal && B.therapeutic.maxCyp === 0
      && B.overdose.snaps.t2_5.CYP2E1 === 0.23 && B.overdose.snaps.t2_5.ATP === 8.95
      && B.overdose.snaps.t12.CYP2E1 === 0 && B.overdose.tracing5h.apapGlucC.m6 > 95 && B.approachASteady === 0.75,
      `Approach B PK-dFBA: overdose peak CYP=${B.overdose.snaps.t2_5.CYP2E1} ATP=${B.overdose.snaps.t2_5.ATP}, therapeutic maxCYP=${B.therapeutic.maxCyp}, APAP-gluc M+6=${B.overdose.tracing5h.apapGlucC.m6}%`);
  } else console.log("skip tools/validation/ghrayeb_apap_demo.json (no local tools/ checkout)");
  const s19 = JSON.parse(fs.readFileSync(R + "data/demos/session_xeno_apap.json", "utf8"));
  const s20 = JSON.parse(fs.readFileSync(R + "data/demos/session_xeno_apap_dyn.json", "utf8"));
  ok(s19.model_edits?.operations?.length === 10 && s19.scenarios?.length === 3 && s19.compare_with === "Healthy liver"
    && s20.scenarios?.length === 2 && s20.compare_with === "Therapeutic dose (0.5 mM bolus)",
    "sessions 19 & 20 carry the curated edits, saved scenarios, and comparison targets");
  const all19 = Object.keys(DICT.en).filter((k) => k.startsWith("tour.demo.xenoApap.")).map((k) => DICT.en[k]).join(" ");
  const all20 = Object.keys(DICT.en).filter((k) => k.startsWith("tour.demo.xenoApapDyn.")).map((k) => DICT.en[k]).join(" ");
  ok(all19.includes("0.205") && all19.includes("0.355") && all19.includes("0.401") && !all19.includes("Example 19")
    && all20.includes("0.750") && all20.includes("8.95") && all20.includes("42.5 %") && !all20.includes("1.20"),
    "the English texts quote the verified numbers and drop stale Example 19 / 1.20 mM claims");
}

console.log("\n== CCLE NSCLC KEAP1-mut vs WT 3-layer multi-omics (Nusinow 2020, Li 2019, DepMap)");
{
  const v = readVal("tools/validation/ccle_keap1_demo.json");
  if (v) {
    ok(v.targets.NFE2L2.rna === 0.22 && v.targets.NFE2L2.prot === 1.58 && v.targets.KEAP1.rna === -0.07 && v.targets.KEAP1.prot === -1.05,
      `post-translational NRF2 switch: NFE2L2 mRNA ${v.targets.NFE2L2.rna} vs prot ${v.targets.NFE2L2.prot}; KEAP1 mRNA ${v.targets.KEAP1.rna} vs prot ${v.targets.KEAP1.prot}`);
    ok(v.regulators[0].tf === "NFE2L2" && v.regulators[0].z === 5.75 && v.coexModules[0].id === 97 && v.coexModules[0].z === 15.33,
      `#1 ULM regulator ${v.regulators[0].tf} (z=${v.regulators[0].z}) & #1 co-expression module #${v.coexModules[0].id} (z=${v.coexModules[0].z})`);
    ok(v.fba.wt.mu === 0.00831 && v.fba.proteomeCapped.mu === 0.00347 && v.fba.proteomeCapped.nActiveCapped === 140
      && v.fba.xctRos.G6PD === 0.0053 && v.fba.xctRos.EX_glu === 0.0011,
      `FBA: WT ${v.fba.wt.mu}, proteome-capped ${v.fba.proteomeCapped.mu} (${v.fba.proteomeCapped.nActiveCapped} caps), xCT+ROS G6PD=${v.fba.xctRos.G6PD} EX_glu=${v.fba.xctRos.EX_glu}`);
  } else console.log("skip tools/validation/ccle_keap1_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_ccle_keap1.json", "utf8"));
  ok(sess.settings.omics?.prot?.capsApplied === true && sess.settings.omics?.prot?.capsRef === "NSCLC KEAP1-WT (RPMI-1640)"
    && sess.compare_with === "NSCLC KEAP1-WT (RPMI-1640)" && sess.scenarios?.length === 2,
    "session_ccle_keap1.json has 3 distinct scenarios with proteome caps referenced to KEAP1-WT");
  const all13 = Object.keys(DICT.en).filter((k) => k.startsWith("tour.demo.ccleKeap1.")).map((k) => DICT.en[k]).join(" ");
  ok(all13.includes("+1.58") && all13.includes("z = +5.75") && all13.includes("Module #97") && all13.includes("0.00347") && all13.includes("0.0053"),
    "the English texts quote the verified multi-omics, module, and FBA numbers");
}

console.log("\n== Kinetic 13C pulse-chase KFP in A-549 (Example 15): pool size & flux rate isolate t1/2 = ln(2)*[M]/v");
{
  const v = readVal("tools/validation/dyn_pulse_demo.json");
  if (v) {
    const s5 = v.scenarios["A-549 · NCI-60, pool 5 µmol/gDW"];
    const s20 = v.scenarios["Same flux · pool 20 µmol/gDW"];
    const sLow = v.scenarios["Unconstrained pFBA · pool 5 µmol/gDW"];
    ok(s5?.allOptimal && !s5.anyRelaxed && s20?.allOptimal && !s20.anyRelaxed && sLow?.allOptimal,
      "all 3 dynPulse scenarios are 100 % optimal with zero relaxation on NCI-60");
    ok(s5.steady.fluxes.HEX === 0.74 && s5.steady.fluxes.LDH === 1.364 && s5.tHalfG6pMin === 0.3 && s20.tHalfG6pMin === 1.1 && sLow.tHalfG6pMin === 3.2,
      `KFP half-lives: NCI-60 pool 5 (${s5.tHalfG6pMin} min), pool 20 (${s20.tHalfG6pMin} min), unconstrained pFBA (${sLow.tHalfG6pMin} min)`);
    ok(s5.frames["1.04"].enrichPct.G6P === 4.8 && s5.frames["1.04"].enrichPct.Ala === 90.4 && s5.frames["1.60"].enrichPct.MalM === 3.8 && s20.frames["1.60"].enrichPct.CitM === 6.8,
      "post-chase gradient inversion (G6P 4.8 % < Ala 90.4 %) and TCA overshoot (Mal[m] 3.8 %, Cit[m] 6.8 %)");
  } else console.log("skip tools/validation/dyn_pulse_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_dyn_pulse.json", "utf8"));
  ok(sess.scenarios?.length === 3 && sess.compare_with === "Same flux · pool 20 µmol/gDW" && sess.settings.measured?.set === "nci60",
    "session_dyn_pulse.json carries the 3 scenarios and NCI-60 constraints");
  const all15 = Object.keys(DICT.en).filter((k) => k.startsWith("tour.demo.dynPulse.")).map((k) => DICT.en[k]).join(" ");
  ok(all15.includes("0.740") && all15.includes("4.8 %") && all15.includes("3.8 %") && all15.includes("6.8 %") && !all15.includes("Munger"),
    "the English texts quote the verified KFP numbers and drop the old Munger misattribution");
}

console.log("\n== Yeast Crabtree overflow, diauxic ethanol respiration & fed-batch pulse (Example 17)");
{
  const v = readVal("tools/validation/dyn_yeast_demo.json");
  if (v) {
    const crab = v.scenarios["Crabtree batch + pulse (7.5 h)"];
    const resp = v.scenarios["Sub-critical glucose (pure respiration)"];
    const ko = v.scenarios["ICL1 KO · no glyoxylate shunt"];
    ok(crab?.allOptimal && resp?.allOptimal && ko?.allOptimal,
      "all 3 dynYeast scenarios are 100 % optimal (old t = 9.35 h crash fixed)");
    ok(crab.yield_gPerG === 0.172 && resp.yield_gPerG === 0.463 && resp.maxEth_mM === 0 && crab.maxEth_mM === 20.65,
      `rate vs yield: Crabtree ${crab.yield_gPerG} g/g (peak Eth ${crab.maxEth_mM} mM) vs respiration ${resp.yield_gPerG} g/g (${resp.maxEth_mM} mM Eth)`);
    ok(crab.frames["1.88"].fluxes.PDC === 29.01 && crab.frames["4.95"].fluxes.ICL1 === 1.53 && crab.frames["7.70"].mu === 0.627 && ko.frames["4.95"].mu === 0,
      `PDC ${crab.frames["1.88"].fluxes.PDC}, diauxic ICL1 ${crab.frames["4.95"].fluxes.ICL1}, pulse mu ${crab.frames["7.70"].mu}, ICL1 KO mu ${ko.frames["4.95"].mu}`);
  } else console.log("skip tools/validation/dyn_yeast_demo.json (no local tools/ checkout)");
  const sess = JSON.parse(fs.readFileSync(R + "data/demos/session_dyn_yeast.json", "utf8"));
  ok(sess.scenarios?.length === 3 && sess.settings.events?.[0]?.t === 7.5 && sess.settings.dynamic?.hours === 9.5,
    "session_dyn_yeast.json has 3 scenarios and fed-batch pulse at t = 7.5 h over 9.5 h");
  const all17 = Object.keys(DICT.en).filter((k) => k.startsWith("tour.demo.dynYeast.")).map((k) => DICT.en[k]).join(" ");
  ok(all17.includes("29.01") && all17.includes("0.463") && all17.includes("1.53") && all17.includes("0.627") && all17.includes("0.592"),
    "the English texts quote the verified Crabtree, respiration, ICL1 KO and pulse numbers");
}

console.log("\n== UI audit regressions (tour, director, proteomics tabs, restoreView)");
{
  const tourJs = fs.readFileSync(R + "js/ui/tour.js", "utf8");
  const dirJs = fs.readFileSync(R + "js/ui/director.js", "utf8");
  const appJs = fs.readFileSync(R + "js/app.js", "utf8");
  ok(html.includes('id="protTabDiff" data-ptab="diff"') && html.includes('id="protTabBasal" data-ptab="basal"') && html.includes('id="protTabPhospho" data-ptab="phospho"'),
    "index.html: proteomics dialog tabs expose data-ptab for the walkthrough director");
  ok(tourJs.includes('aria-checked="${opts.director.on}"') && !tourJs.includes("aria-pressed"),
    "tour.js: role=switch uses aria-checked instead of aria-pressed");
  ok(tourJs.includes('cs.visibility !== "hidden"') && dirJs.includes('cs.visibility !== "hidden"'),
    "tour.js & director.js: visibility checks ignore visibility:hidden mobile sheets");
  ok(dirJs.includes("flushWaiters") && dirJs.includes("const ok = (g) => g === gen"),
    "director.js: generation token aborts in-flight animations on end()/begin()");
  ok(!appJs.includes("if (!openCoregView(") && appJs.includes("if (!openCoregViewSync("),
    "app.js: restoreView calls synchronous openCoregViewSync");
  const coexDocsOk = docsHtml.includes('id="en-coexpression"') && docsHtml.includes('id="es-coexpression"')
    && extraLangs.every((l) => extraDocs[l].includes(`id="${l}-coexpression"`));
  ok(coexDocsOk, "docs.html & docs/*.html: co-expression & iModulons section (#<lang>-coexpression) exists in all 7 languages");
  ok(tourJs.includes("tour-intent") && tourJs.includes("describeStep") && tourJs.includes('data-a="replay"') && tourJs.includes('data-a="skip"')
    && dirJs.includes("narrate(") && dirJs.includes("dir-narr") && appJs.includes("describeStep, director"),
    "tour.js, director.js & app.js: 3-phase Intention -> Narrated Demo -> Result + Replay flow wired");
  const intentKeys = [
    "tour.intent.badge", "tour.intent.lead", "tour.intent.do", "tour.intent.skip", "tour.replay", "tour.replayTip",
    "tour.act.editOn", "tour.act.editRxn", "tour.act.editMet", "tour.act.medcalc", "tour.act.design", "tour.act.dlg",
    "tour.act.tab", "tour.act.exoCond", "tour.act.exoCheck", "tour.act.pertOn", "tour.act.pertOff", "tour.act.scenario",
    "tour.act.compare", "tour.act.compareOff", "tour.act.cmpView", "tour.act.layer", "tour.act.time", "tour.act.reroute",
    "tour.act.pathway", "tour.act.global", "tour.act.plot", "tour.act.rxn", "tour.act.met",
  ];
  const missIntent = Object.entries(allDicts).filter(([, dict]) => intentKeys.some((k) => !(k in dict))).map(([l]) => l);
  ok(!missIntent.length, `3-phase walkthrough i18n keys (29) present in all 7 languages${missIntent.length ? " — missing in " + missIntent.join(",") : ""}`);

  // WCAG AA (>= 4.5:1) button & accent contrast across all themes and accent palettes
  const appCss = fs.readFileSync(R + "css/app.css", "utf8");
  const palCss = fs.readFileSync(R + "css/palettes.css", "utf8");
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const darkAcc = [
    appCss.match(/:root\s*\{[^}]*--accent:\s*(#[0-9a-fA-F]{6})/)?.[1],
    ...[...palCss.matchAll(/:root\[data-accent="[^"]+"\]\s*\{\s*--accent:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1]),
  ].filter(Boolean);
  const lightAcc = [
    appCss.match(/:root\[data-theme="light"\]\s*\{[^}]*--accent:\s*(#[0-9a-fA-F]{6})/)?.[1],
    ...[...palCss.matchAll(/:root\[data-theme="light"\]\[data-accent="[^"]+"\]\s*\{\s*--accent:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1]),
  ].filter(Boolean);
  ok(darkAcc.length === 6 && darkAcc.every((c) => cr(c, "#080d1a") >= 4.5 && cr(c, "#282c35") >= 4.5),
    `dark theme accents (${darkAcc.length}) meet WCAG AA >= 4.5:1 vs --accent-fg and slate --panel2`);
  ok(lightAcc.length === 6 && lightAcc.every((c) => cr(c, "#ffffff") >= 4.5 && cr(c, "#ece6d8") >= 4.5),
    `light theme accents (${lightAcc.length}) meet WCAG AA >= 4.5:1 vs --accent-fg and paper --panel2`);
  ok(!appCss.includes(':root[data-theme="light"] button.primary')
    && tourJs.includes(".tour-pop button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg);"),
    "primary & walkthrough Next buttons use --accent / --accent-fg without light-theme gradient clash");
}

console.log(bad ? `\n${bad} check(s) FAILED` : "\nall passed");
process.exit(bad ? 1 : 0);

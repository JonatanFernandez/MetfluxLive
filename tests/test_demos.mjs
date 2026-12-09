// The worked-example library (js/ui/demos.js) must stay honest: every step needs its texts and an element
// to point at, every action has to be one the application can replay, and the data a demo ships has to
// reproduce the published numbers it claims to come from.
//
// This test exists because the first version of the intracellular table was transcribed by hand and 7 of
// its 9 metabolites were wrong. A worked example with wrong data teaches the wrong thing, and nothing else
// in the suite would have caught it.
//   node tests/test_demos.mjs
import fs from "node:fs";
import { DEMOS, DEMO_CATEGORIES, ACTIONS, EXO_TABLE, MTB_TABLE, RNA_TABLE, REG_TABLE } from "../js/ui/demos.js";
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
    .concat(d.steps.flatMap((s) => [`tour.${s.id}.t`, `tour.${s.id}.b`]));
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
      ok(r5p12 > 100 && r5pu < 0.5, `${d.id}: G6PD preset resolves glc_12 (${r5p12.toFixed(1)}σ) vs blind glc_u (${r5pu.toFixed(1)}σ) on ribose-5-phosphate`);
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
      const ctxData = JSON.parse(fs.readFileSync(`${R}data/${org}/contexts.json`, "utf8"));
      const ctxIds = new Set(ctxData.contexts.map((c) => c.id));
      const allCtxIds = [st.context?.id, ...(sess.scenarios || []).map((sc) => sc.settings?.context?.id)];
      const badCtx = allCtxIds.filter((id) => !id || (!String(id).startsWith("user:") && !ctxIds.has(id)));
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
  // Dietmair et al., PLoS ONE 7:e43394 (2012): Table 2 glucose 528, lactate -695, glutamine 29 µmol/gDW/h;
  // Table S1 dry mass 514 pg/cell; growth 0.028 1/h
  const p = parseExoTable(EXO_TABLE, { gdwPerCell: 514e-12 });
  ok(!p.errors.length && !p.warnings.length, `parses clean (${p.errors.length} errors, ${p.warnings.length} warnings)`);
  const rate = new Map(groupForRates(p).map((g) => [g.metabolite, ratesFromReplicates(g).rate]));
  near(rate.get("glucose"), 0.528, 0.004, "glucose uptake is the published 0.528");
  near(rate.get("L-lactate"), -0.695, 0.005, "lactate secretion is the published -0.695");
  near(rate.get("glutamine"), 0.029, 0.002, "glutamine uptake is the published 0.029");
  near(growthRate(p.series[0].times, p.series[0].biomass).mu, 0.028, 0.0005, "growth is the published 0.028 1/h");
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

console.log("\n== the RNA-seq TPM table contains real Human-GEM HCT116 genes (33 expressed + 10 silenced)");
{
  const humanModel = JSON.parse(fs.readFileSync(R + "data/human-gem/model.json", "utf8"));
  const validGenes = new Set(humanModel.genes.map((g) => g[1]));
  const rows = RNA_TABLE.trim().split("\n").slice(1).map((l) => {
    const [gene, tpm] = l.split("\t");
    return { gene, tpm: Number(tpm) };
  });
  const missing = rows.filter((r) => !validGenes.has(r.gene)).map((r) => r.gene);
  const on = rows.filter((r) => r.tpm >= 1).length;
  const off = rows.filter((r) => r.tpm < 1).length;
  ok(!missing.length, `all ${rows.length} HCT116 genes exist in Human-GEM${missing.length ? " — missing: " + missing.join(", ") : ""}`);
  ok(on === 33 && off === 10, `exact split at 1 TPM cutoff (${on} expressed >= 1 TPM, ${off} silenced < 1 TPM)`);
}

console.log("\n== the regulatory RNA-seq table ranks ArcA #1 on E. coli RegulonDB");
{
  const ecoliModel = JSON.parse(fs.readFileSync(R + "data/ecoli-gem/model.json", "utf8"));
  const ecoliReg = JSON.parse(fs.readFileSync(R + "data/ecoli-gem/regulons.json", "utf8"));
  const p = parseRnaDiffTable(REG_TABLE);
  ok(p.map.size >= 400 && !p.warnings.length, `parses clean (${p.map.size} genes, ${p.warnings.length} warnings)`);
  const res = inferRegulatorsMultiOmic(ecoliModel, null, ecoliReg, null, null, p.map, { minTargets: 5 });
  const top = res.tfs[0];
  ok(top && top.tf === "ArcA" && top.zRna < -4 && top.qRna < 1e-3,
    `ArcA ranks #1 with negative activity (${top?.tf}: t=${top?.zRna?.toFixed(2)}, q=${top?.qRna?.toExponential(1)}, n=${top?.nObsRna})`);
}

console.log(bad ? `\n${bad} check(s) FAILED` : "\nall passed");
process.exit(bad ? 1 : 0);

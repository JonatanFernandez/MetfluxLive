// Tests of js/core/carbonbudget.js: the carbon that enters the cell is accounted for.
//   node tests/test_carbonbudget.mjs
import fs from "node:fs";
import loadHighs from "../vendor/highs/highs.mjs";
import { FbaProblem, packNetwork } from "../js/core/fba.js";
import { presetMedium, findExchanges, applyMedium } from "../js/core/medium.js";
import { carbonBudget } from "../js/core/carbonbudget.js";
import { buildBaseChem } from "../js/core/metabaxis.js";

let bad = 0;
const ok = (c, msg) => { console.log((c ? "ok  " : "FAIL") + " " + msg); if (!c) bad++; };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a.toPrecision(6)} vs ${b.toPrecision(6)}, tol ${tol})`);
const pct = (x) => (x === null ? "—" : (100 * x).toFixed(1) + " %");

const highs = await loadHighs({ print: () => {}, printErr: () => {} });

function run(slug, mediumId) {
  const model = JSON.parse(fs.readFileSync(new URL(`../data/${slug}/model.json`, import.meta.url)));
  const ex = findExchanges(model);
  const { lb, ub } = applyMedium(model, ex, presetMedium(model, mediumId),
    model.rxns.map((r) => r.lb), model.rxns.map((r) => r.ub));
  const objRxn = model.rxns.findIndex((r) => r.obj);
  const r = new FbaProblem(highs, packNetwork(model))
    .solve({ lb, ub, objective: objRxn, maximize: true, parsimonious: true });
  const b = carbonBudget(model, r.v, { objRxn });
  const name = (m) => model.bases[model.mets[m].b].n;
  console.log(`\n== ${model.meta.id} on ${mediumId}: mu = ${r.objective.toFixed(4)}, sink spans ${b.sinkRxns} rxn(s)`);
  console.log(`   uptake ${b.uptake.toFixed(3)} mmol C/gDW/h  from  ${b.sources.slice(0, 4).map((s) => `${name(s.met)} ${s.flux.toFixed(1)}`).join(", ")}`);
  for (const k of ["biomass", "secreted", "drained", "residual", "unknown"]) {
    if (Math.abs(b[k]) > 1e-7) console.log(`     -> ${k.padEnd(10)} ${b[k].toFixed(3).padStart(10)}   ${pct(b.shares[k])}`);
  }
  console.log(`   out: ${b.products.slice(0, 4).map((p) => `${name(p.met)} ${p.flux.toFixed(2)}`).join(", ") || "—"}`);
  if (b.offenders.length) {
    console.log(`   ${b.offenders.length} internal reaction(s) that should balance and do not:`);
    for (const o of b.offenders.slice(0, 3)) console.log(`     ${model.rxns[o.rxn].id.padEnd(12)} ${o.flux > 0 ? "+" : ""}${o.flux.toFixed(4)}  ${(model.rxns[o.rxn].n || "").slice(0, 44)}`);
  }
  return { model, v: r.v, mu: r.objective, b, name };
}

// ------------------------------------------------- 1. E. coli: the budget has to close exactly ----
console.log("\n== iML1515 is fully carbon-balanced, so the accounting must be exact");
const E = run("ecoli-gem", "m9glc");
ok(E.b.sources.length === 1 && E.name(E.b.sources[0].met) === "glucose", "glucose is the only carbon source in M9");
near(E.b.uptake, 6 * Math.abs(E.v[E.model.rxns.findIndex((r) => r.id === "EX_glc__D_e")]), 1e-9,
  "the uptake is exactly 6 C per molecule of glucose");
near(E.b.closure, 1, 1e-9, "the budget closes: biomass + products = uptake");
near(E.b.residual, 0, 1e-7, "no unbalanced internal reaction");
near(E.b.unknown, 0, 1e-7, "no uncountable metabolite");
near(E.b.biomass + E.b.secreted + E.b.drained + E.b.residual + E.b.unknown, E.b.uptake, 1e-6,
  "every bucket together equals the uptake");
ok(E.b.shares.biomass > 0.3 && E.b.shares.biomass < 0.7, `biomass takes ${pct(E.b.shares.biomass)} of the carbon`);
{ // what the metric is for: under the oxygen ceiling of M9 the cell overflows into acetate, and the
  // budget says how much carbon that costs — a third of the uptake, more than respiration keeps
  const ac = E.b.products.find((p) => E.name(p.met) === "acetate");
  const co2 = E.b.products.find((p) => E.name(p.met) === "CO2");
  ok(ac && co2 && (ac.flux + co2.flux) / E.b.secreted > 0.98, "acetate and CO2 are practically all of the secreted carbon");
  ok(ac.flux > co2.flux, `overflow is visible: acetate carries ${pct(ac.flux / E.b.uptake)} of the carbon taken up, CO2 ${pct(co2.flux / E.b.uptake)}`);
}

// ------------------------------------------------- 2. the two traps ----
console.log("\n== trap 1: a budget built on metabaxis's effC would be nonsense");
{
  const { model, v } = E;
  const chem = buildBaseChem(model);
  // the same imbalance, but with the carbon count metabaxis uses for the size component
  let worst = { imb: 0, j: -1 };
  for (let j = 0; j < model.rxns.length; j++) {
    const r = model.rxns[j];
    if (r.removed || !v[j]) continue;
    let imb = 0;
    for (let q = 0; q < r.m.length; q++) imb += chem.effC[model.mets[r.m[q]].b] * r.c[q];
    if (Math.abs(imb * v[j]) > Math.abs(worst.imb)) worst = { imb: imb * v[j], j };
  }
  ok(Math.abs(worst.imb) > 50,
    `with effC, ${model.rxns[worst.j].id} alone appears to lose ${Math.abs(worst.imb).toFixed(1)} mmol C/h (the CoA handle); the real count gives ${E.b.residual.toFixed(3)}`);
}

console.log("\n== trap 2: yeast-GEM drains carbon in its pool pseudo-reactions, not in the objective");
const Y = run("yeast-gem", "verduyn");
ok(Y.b.sinkRxns > 1, `the sink was traced through ${Y.b.sinkRxns} reactions, not just the objective`);
ok(Y.b.shares.biomass > 0.15, `biomass gets ${pct(Y.b.shares.biomass)} of the carbon`);
{ // yeast on glucose ferments: the budget shows the Crabtree effect as a carbon share
  const et = Y.b.products.find((p) => Y.name(p.met) === "ethanol");
  ok(et && et.flux / Y.b.uptake > 0.3, `ethanol alone carries ${pct(et.flux / Y.b.uptake)} of the carbon taken up`);
}
{ // what the naive version (objective only) would have reported
  const solo = carbonBudget(Y.model, Y.v, { objRxn: -1 });
  ok(solo.shares.biomass === 0 || solo.biomass < 1e-6,
    `without the trace the objective absorbs nothing and ${pct((solo.residual + solo.unknown) / solo.uptake)} of the carbon is unexplained`);
}
ok(Y.b.closure > 0.9, `the budget still closes to ${pct(Y.b.closure)}; the rest is yeast-GEM's own lipid curation (${Y.b.offenders.length} reactions, ${Y.b.residual.toFixed(3)} mmol C/h)`);

// ------------------------------------------------- 3. the X placeholder ----
console.log("\n== trap 3: R, X and Y are placeholders, not elements");
{
  // MAR00022 pulls every cofactor (a lipoyl-protein at C1375, cytochrome-C at C1612) into one unit
  // of Human-GEM's "cofactors and vitamins" pool, whose formula is the single letter X. Read as a
  // carbon-free molecule it made that one reaction look as though it destroyed most of the uptake.
  const M = run("mouse-gem", "defaultSerum");
  ok(M.b.closure > 0.99, `Mouse-GEM closes to ${pct(M.b.closure)} (it read 21.8 % while X counted as zero carbon)`);
  near(M.b.residual, 0, 1e-7, "no reaction is left looking unbalanced");
  const pool = M.model.rxns.findIndex((r) => r.id === "MAR00022");
  ok(pool >= 0 && M.b.offenders.every((o) => o.rxn !== pool), "the cofactor pool reaction is in the biomass sink, not among the offenders");
}

// ------------------------------------------------- 4. every bundled model ----
console.log("\n== the budget closes on every bundled GEM");
for (const [slug, med] of [["human-gem", "defaultSerum"], ["rat-gem", "defaultSerum"],
                           ["fruitfly-gem", "schneider"], ["worm-gem", "default"],
                           ["zebrafish-gem", "default"]]) {
  const { b } = run(slug, med);
  ok(b.closure > 0.98, `${slug}: ${pct(b.closure)} of the carbon taken up is accounted for`);
}

// ------------------------------------------------- 5. robustness & non-biomass objectives ----
console.log("\n== degenerate inputs, non-biomass objectives, and nitrogen");
{
  const z = carbonBudget(E.model, new Float64Array(E.model.rxns.length), { objRxn: 0 });
  ok(z.uptake === 0 && z.closure === null && z.shares.biomass === null && !z.traced,
    "a zero flux vector gives no uptake, no shares, and traced=false");
  const n = carbonBudget(E.model, E.v, { objRxn: E.model.rxns.findIndex((r) => r.obj), element: "N" });
  ok(n.uptake > 0 && Math.abs(n.closure - 1) < 1e-6,
    `iML1515 closes for nitrogen (${n.uptake.toFixed(2)} mmol N/gDW/h, ${pct(n.shares.biomass)} to biomass)`);

  // Human-GEM nitrogen: 61.5 % biomass + 38.5 % secreted (NH4+, urea)
  const H = run("human-gem", "defaultSerum");
  const hN = carbonBudget(H.model, H.v, { biomassRxn: H.model.rxns.findIndex((r) => r.obj), element: "N" });
  ok(hN.uptake > 0 && Math.abs(hN.closure - 1) < 1e-6 && hN.shares.biomass > 0.5 && hN.shares.secreted > 0.2,
    `Human-GEM closes for nitrogen (${hN.uptake.toFixed(3)} mmol N/gDW/h, ${pct(hN.shares.biomass)} biomass, ${pct(hN.shares.secreted)} secreted)`);

  // Non-biomass secretion objective (ketone body output MAR09134): must NEVER be labelled as biomass
  const objKet = H.model.rxns.findIndex((r) => r.id === "MAR09134");
  const ex = findExchanges(H.model);
  const { lb, ub } = applyMedium(H.model, ex, presetMedium(H.model, "defaultSerum"),
    H.model.rxns.map((r) => r.lb), H.model.rxns.map((r) => r.ub));
  lb[objKet] = 0; ub[objKet] = 1000;
  const rKet = new FbaProblem(highs, packNetwork(H.model))
    .solve({ lb, ub, objective: objKet, maximize: true, parsimonious: true });
  const bKet = carbonBudget(H.model, rKet.v, { objRxn: objKet });
  near(bKet.biomass, 0, 1e-9, "secreted-product objective (MAR09134) is not counted as biomass");
  near(bKet.closure, 1, 1e-6, "ketone-body objective still closes to 100 %");
  ok(!bKet.traced && bKet.sinkRoot === -1, "inactive/boundary objective leaves traced=false");
  const bhb = bKet.products.find((p) => p.rxn === objKet);
  ok(bhb && bhb.flux / bKet.uptake > 0.7,
    `target product appears in products (${pct(bhb ? bhb.flux / bKet.uptake : 0)} of carbon uptake)`);

  // Real two-letter elements starting with R/X/Y (Rb, Ru, Xe, Yb) are NOT opaque placeholders
  const syn = {
    bases: [{ n: "sub", f: "C6H12Rb" }, { n: "prod", f: "C6H12Rb" }],
    mets: [{ b: 0, c: "e" }, { b: 0, c: "c" }, { b: 1, c: "e" }],
    rxns: [
      { id: "EX_in", m: [0], c: [-1] },
      { id: "T1", m: [0, 1], c: [-1, 1] },
      { id: "R1", m: [1, 2], c: [-1, 1] },
      { id: "EX_out", m: [2], c: [-1] },
    ],
  };
  const bSyn = carbonBudget(syn, [-1, 1, 1, 1]);
  near(bSyn.uptake, 6, 1e-9, "formula with Rb (C6H12Rb) is counted as 6 C, not treated as opaque R");
  near(bSyn.closure, 1, 1e-9, "synthetic Rb network closes cleanly");
}

// ------------------------------------------------- 6. the panel itself ----
// app.js needs a DOM, so the renderer is lifted out of its source and run here against the real
// dictionaries: this checks the template that actually ships, not a copy of it.
console.log("\n== the summary panel renders in all seven languages");
{
  const src = fs.readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  const from = src.indexOf("function carbonBudgetHtml() {");
  const to = src.indexOf("\nfunction summaryHtml()", from);
  ok(from > 0 && to > from, "carbonBudgetHtml was found in js/app.js");
  const { DICT, setLang, t } = await import("../js/i18n.js");
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtFlux = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : x.toPrecision(3));
  const small = (u) => `<small>${u}</small>`;
  const bars = (rows, color) => rows.map(([l, v, k, sh]) =>
    `<div class="bar-row" data-go="${k}"><span class="nm">${esc(l)}</span><span class="val">${v}</span><div class="bar"><i style="width:${Math.max(1.5, 100 * sh)}%;background:${color}"></i></div></div>`).join("");
  const make = new Function("carbonNow", "S", "t", "bars", "small", "esc", "fmtFlux", "docsLang",
    src.slice(from, to) + "; return carbonBudgetHtml;");

  for (const [slug, med, lang] of [["ecoli-gem", "m9glc", "es"], ["yeast-gem", "verduyn", "en"],
                                   ["human-gem", "defaultSerum", "pt"], ["human-gem", "defaultSerum", "it"],
                                   ["human-gem", "defaultSerum", "fr"], ["human-gem", "defaultSerum", "de"],
                                   ["human-gem", "defaultSerum", "el"]]) {
    const { model, b } = run(slug, med);
    setLang(lang);
    const objRxn = model.rxns.findIndex((r) => r.obj);
    const html = make(() => b, { model, cfg: { objective: objRxn } }, t, bars, small, esc, fmtFlux, () => lang)();
    const leftover = html.match(/\{[a-z]+\}/g);
    ok(!leftover, `${lang}: every placeholder was filled${leftover ? " — left: " + leftover.join(", ") : ""}`);
    ok(html.includes(DICT[lang]["cb.title"] || DICT.en["cb.title"]), `${lang}: the heading is the translated one`);
    ok(html.includes(`data-docs="carbon"`) && html.includes(`#${lang}-carbon`), `${lang}: links to #${lang}-carbon in docs`);
    ok(/data-go="rxn:\d+"/.test(html) && /data-go="met:\d+"/.test(html), `${lang}: the biomass row and the product rows are clickable`);
    ok(!/undefined|NaN/.test(html), `${lang}: no undefined or NaN reached the markup`);
  }
  // the yeast gap warning is the one path the other models do not exercise
  setLang("en");
  const Y2 = run("yeast-gem", "verduyn");
  const h = make(() => Y2.b, { model: Y2.model, cfg: { objective: Y2.model.rxns.findIndex((r) => r.obj) } }, t, bars, small, esc, fmtFlux, () => "en")();
  ok(h.includes("does not balance in carbon") && !/\{[a-z]+\}/.test(h), "the unbalanced-reaction warning renders with its numbers");
  // negative residual (carbon creation) must also trigger the warning
  const negB = { ...Y2.b, residual: -Y2.b.residual };
  const hNeg = make(() => negB, { model: Y2.model, cfg: { objective: Y2.model.rxns.findIndex((r) => r.obj) } }, t, bars, small, esc, fmtFlux, () => "en")();
  ok(hNeg.includes("does not balance in carbon"), "negative residual (carbon creation) also renders the unbalanced-reaction warning");

  // Nitrogen mode rendering across languages + C/N switcher
  const H2 = run("human-gem", "defaultSerum");
  const objH = H2.model.rxns.findIndex((r) => r.obj);
  const hN2 = carbonBudget(H2.model, H2.v, { biomassRxn: objH, element: "N" });
  for (const lang of ["en", "es", "de", "el", "fr", "it", "pt"]) {
    setLang(lang);
    const hN = make(() => hN2, { model: H2.model, cfg: { objective: objH }, cbEl: "N" }, t, bars, small, esc, fmtFlux, () => lang)();
    ok(!hN.match(/\{[a-z]+\}/g), `${lang} (N): every placeholder was filled`);
    ok(hN.includes(DICT[lang]["cb.titleN"] || DICT.en["cb.titleN"]), `${lang} (N): nitrogen heading translated`);
    ok(hN.includes(`data-cbel="N" class="on"`) && hN.includes("mmol N/gDW/h"), `${lang} (N): nitrogen tab active and N units shown`);
    ok(!/undefined|NaN/.test(hN), `${lang} (N): no undefined or NaN`);
  }

  // Comparison delta rendering (pp shifts + disappearing/appearing products): E. coli aerobic vs low O2
  setLang("en");
  const eEx = findExchanges(E.model);
  const { lb: lbLo, ub: ubLo } = applyMedium(E.model, eEx, presetMedium(E.model, "m9glc"),
    E.model.rxns.map((r) => r.lb), E.model.rxns.map((r) => r.ub));
  const o2Rxn = E.model.rxns.findIndex((r) => r.id === "EX_o2_e");
  lbLo[o2Rxn] = -2; // hypoxia -> strong shift from biomass/CO2 toward acetate/formate
  const objE = E.model.rxns.findIndex((r) => r.obj);
  const rLo = new FbaProblem(highs, packNetwork(E.model))
    .solve({ lb: lbLo, ub: ubLo, objective: objE, maximize: true, parsimonious: true });
  const bLo = carbonBudget(E.model, rLo.v, { biomassRxn: objE });
  bLo.refBudget = E.b;
  const hCmp = make(() => bLo, { model: E.model, cfg: { objective: objE } }, t, bars, small, esc, fmtFlux, () => "en")();
  ok(hCmp.includes("cb-d down") && hCmp.includes("cb-d up") && hCmp.includes(" pp</span>"),
    "comparison mode renders both positive and negative percentage-point (pp) deltas");
  ok(!/undefined|NaN/.test(hCmp) && !hCmp.match(/\{[a-z]+\}/g), "comparison markup is clean");
}

console.log(bad ? `\n${bad} FAILED` : "\nall ok");
process.exit(bad ? 1 : 0);

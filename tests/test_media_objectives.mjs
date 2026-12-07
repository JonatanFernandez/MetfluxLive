// Exhaustive HiGHS FBA + i18n + documentation verification for all built-in media (33)
// and cellular/tissue objectives (94) across all 8 GEMs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import loadHighs from "../vendor/highs/highs.mjs";
import { FbaProblem, packNetwork } from "../js/core/fba.js";
import { MEDIA, MEDIA_GROUPS, mediaGroupForSlug, presetMedium, findExchanges, applyMedium } from "../js/core/medium.js";
import { OBJECTIVES, OBJECTIVE_GROUPS, objectiveIndex, OPEN_AS_OBJECTIVE, MAINT_AS_OBJECTIVE } from "../js/core/objectives.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const SLUGS = ["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "fruitfly-gem", "worm-gem", "yeast-gem", "ecoli-gem"];
const highs = await loadHighs();

// Load all 8 models & build solvers once
const models = new Map();
const solvers = new Map();
const exchanges = new Map();
for (const slug of SLUGS) {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, `data/${slug}/model.json`), "utf8"));
  models.set(slug, m);
  solvers.set(slug, new FbaProblem(highs, packNetwork(m)));
  exchanges.set(slug, findExchanges(m));
}

// 1. Verify EVERY built-in medium supports strictly positive, finite biomass growth on its target organism(s)
{
  const targetSlug = (grp) => {
    if (grp === "mammals") return "human-gem";
    if (grp === "zebrafish") return "zebrafish-gem";
    if (grp === "fruitfly") return "fruitfly-gem";
    if (grp === "worm") return "worm-gem";
    if (grp === "yeast") return "yeast-gem";
    if (grp === "ecoli") return "ecoli-gem";
    throw new Error(`Unknown media group: ${grp}`);
  };
  let checked = 0;
  for (const mSpec of MEDIA) {
    assert.ok(MEDIA_GROUPS.includes(mSpec.group), `medium ${mSpec.id} has unknown group ${mSpec.group}`);
    const slug = targetSlug(mSpec.group);
    const m = models.get(slug);
    const ex = exchanges.get(slug);
    const items = presetMedium(m, mSpec.id);
    // Ensure no duplicate metabolite rows in presetMedium
    const seenMets = new Set();
    for (const it of items) {
      assert.ok(!seenMets.has(it.met), `duplicate metabolite in medium ${mSpec.id} (${slug})`);
      seenMets.add(it.met);
    }
    const base = applyMedium(m, ex, items, m.rxns.map((r) => r.lb), m.rxns.map((r) => r.ub));
    const bioIdx = mSpec.id === "williamsE"
      ? m.rxns.findIndex((r) => r.id === "MAR03964")
      : slug === "zebrafish-gem" || slug === "fruitfly-gem" || slug === "worm-gem"
        ? m.rxns.findIndex((r) => r.id === "MAR13082")
        : m.rxns.findIndex((r) => r.obj);
    assert.ok(bioIdx >= 0, `no biomass rxn for ${slug}`);
    const ub = base.ub.slice();
    if (OPEN_AS_OBJECTIVE.has(m.rxns[bioIdx].id)) ub[bioIdx] = 1000;
    const res = solvers.get(slug).solve({ lb: base.lb, ub, objective: bioIdx, maximize: true, parsimonious: false });
    assert.equal(res.status, "optimal", `medium ${mSpec.id} on ${slug} not optimal: ${res.status}`);
    assert.ok(res.objective > 1e-4 && res.objective < 100, `medium ${mSpec.id} on ${slug} unexpected growth: ${res.objective}`);
    checked++;
  }
  console.log(`ok   1. all ${checked} built-in media produce finite positive biomass growth on their target organisms`);
}

// 2. Verify EVERY built-in objective across ALL 8 GEMs has finite strictly positive optimum & no duplicate rxns
{
  let totalPairs = 0;
  for (const slug of SLUGS) {
    const m = models.get(slug);
    const ex = exchanges.get(slug);
    const defMedId = slug === "fruitfly-gem" ? "schneider" : slug === "yeast-gem" ? "verduyn" : slug === "ecoli-gem" ? "m9glc" : "default";
    const base = applyMedium(m, ex, presetMedium(m, defMedId), m.rxns.map((r) => r.lb), m.rxns.map((r) => r.ub));
    const idx = { biomassRxn: m.rxns.findIndex((r) => r.obj) };
    const seenRxns = new Set();
    for (const o of OBJECTIVES) {
      assert.ok(OBJECTIVE_GROUPS.includes(o.group), `objective ${o.id} has unknown group ${o.group}`);
      const j = objectiveIndex(m, idx, o);
      if (j < 0) continue;
      assert.ok(!seenRxns.has(j), `duplicate reaction index ${j} (${m.rxns[j].id}) for objective ${o.id} in ${slug}`);
      seenRxns.add(j);
      const lb = base.lb.slice(), ub = base.ub.slice();
      const r = m.rxns[j];
      if (r.m.length === 1) lb[j] = 0;
      if (OPEN_AS_OBJECTIVE.has(r.id) || MAINT_AS_OBJECTIVE.has(r.id)) ub[j] = 1000;
      const res = solvers.get(slug).solve({ lb, ub, objective: j, maximize: o.max, parsimonious: false });
      assert.equal(res.status, "optimal", `objective ${o.id} (${r.id}) on ${slug} not optimal: ${res.status}`);
      assert.ok(res.objective > 1e-6 && res.objective < 999, `objective ${o.id} (${r.id}) on ${slug} invalid optimum: ${res.objective}`);
      totalPairs++;
    }
  }
  console.log(`ok   2. all ${totalPairs} (organism × objective) pairs across 8 GEMs are finite, strictly positive, and duplicate-free`);
}

// 3. Verify 100% i18n coverage across all 7 languages (en, es, de, el, fr, it, pt)
{
  const i18nSrc = fs.readFileSync(path.join(ROOT, "js/i18n.js"), "utf8");
  const requiredKeys = [
    ...MEDIA_GROUPS.map((g) => `medium.group.${g}`),
    ...MEDIA.flatMap((m) => [`medium.name.${m.id}`, `medium.note.${m.id}`]),
    ...OBJECTIVE_GROUPS.map((g) => `obj.group.${g}`),
    ...OBJECTIVES.flatMap((o) => [`obj.name.${o.id}`, `obj.note.${o.id}`]),
  ];
  for (const k of requiredKeys) {
    assert.ok(i18nSrc.includes(`"${k}"`), `missing i18n key "${k}" in js/i18n.js`);
  }
  for (const lang of ["de", "el", "fr", "it", "pt"]) {
    const mod = (await import(`../js/i18n/${lang}.js`)).default;
    for (const k of requiredKeys) {
      assert.ok(typeof mod[k] === "string" && mod[k].length > 0, `missing i18n key "${k}" in js/i18n/${lang}.js`);
    }
  }
  console.log(`ok   3. all ${requiredKeys.length} media/objective i18n keys present across all 7 languages`);
}

// 4. Verify docs.html (EN and ES) documents every built-in objective reaction ID
{
  const docsHtml = fs.readFileSync(path.join(ROOT, "docs.html"), "utf8");
  const splitIdx = docsHtml.indexOf('id="es-objectives"');
  assert.ok(splitIdx > 0, "docs.html missing #es-objectives");
  const enPart = docsHtml.slice(0, splitIdx);
  const esPart = docsHtml.slice(splitIdx);
  for (const o of OBJECTIVES) {
    if (!o.rxn) continue;
    const ids = Array.isArray(o.rxn) ? o.rxn : [o.rxn];
    for (const id of ids) {
      assert.ok(enPart.includes(id), `docs.html (EN) missing objective reaction ${id} (${o.id})`);
      assert.ok(esPart.includes(id), `docs.html (ES) missing objective reaction ${id} (${o.id})`);
    }
  }
  console.log(`ok   4. docs.html (EN & ES) documents every built-in objective reaction ID`);
}

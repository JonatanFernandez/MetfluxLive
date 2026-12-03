// Biochemical classification of enzymatic reactions and transferred moieties.
// Combines EC hierarchy, stoichiometric cofactor/moiety signatures and reaction naming
// to tag every reaction in a GEM and allow instant browsing of similar reactions.
// Pure ES module (no DOM).

export const RXN_TAGS = [
  { id: "carboxylation",   group: "c1" },
  { id: "decarboxylation", group: "c1" },
  { id: "phosphorylation", group: "p" },
  { id: "dephosphorylation", group: "p" },
  { id: "transamination",  group: "n" },
  { id: "deamination",     group: "n" },
  { id: "methylation",     group: "c1" },
  { id: "acylation",       group: "acyl" },
  { id: "glycosylation",   group: "sugar" },
  { id: "sulfation",       group: "s" },
  { id: "hydroxylation",   group: "ox" },
  { id: "redox",           group: "ox" },
  { id: "isomerization",   group: "iso" },
  { id: "hydrolysis",      group: "hyd" },
  { id: "ligation",        group: "lig" },
  { id: "transport",       group: "tr" },
  { id: "exchange",        group: "ex" },
];

const CO2_SET = new Set(["CO2", "HCO3-"]);
const NH4_SET = new Set(["NH4+", "ammonia"]);
const NTP_SET = new Set(["ATP", "GTP", "CTP", "UTP", "ITP", "dATP", "dGTP", "dCTP", "dTTP"]);
const NDP_SET = new Set(["ADP", "GDP", "CDP", "UDP", "IDP", "dADP", "dGDP", "dCDP", "dTDP"]);
const PI_SET = new Set(["Pi", "PPi"]);
const REDOX_PAIR_NAMES = [
  ["NAD+", "NADH"], ["NADP+", "NADPH"], ["FAD", "FADH2"], ["FMN", "FMNH2"],
  ["ubiquinone", "ubiquinol"], ["GSH", "GSSG"], ["thioredoxin", "reduced thioredoxin"],
];
const TRANSAM_PAIRS = [
  ["glutamate", "AKG"], ["L-glutamate", "2-oxoglutarate"],
  ["aspartate", "OAA"], ["L-aspartate", "oxaloacetate"],
  ["alanine", "pyruvate"], ["L-alanine", "pyruvate"],
];
const FOLATE_C1_RX = /(methyl|methylene|methenyl|formyl|formimino).*THF|THF.*(methyl|methylene|methenyl|formyl)/i;
const SUGAR_NUC_RX = /^(UDP|GDP|CMP|ADP|dTDP)-/i;
const NUC_LEAVE = new Set(["UDP", "GDP", "CMP", "UMP", "GMP", "ADP", "dTDP"]);

/** Classify a single reaction `j` into 1..3 biochemical / moiety tags. */
export function classifyReaction(model, j, flux = 0) {
  const r = model.rxns[j];
  if (!r || r.removed) return [];
  if (r.m.length < 2) return ["exchange"];

  const tags = [];
  const add = (id) => { if (!tags.includes(id)) tags.push(id); };

  // Nominal direction: use active flux if nonzero, else bounds (default forward).
  const dir = Math.abs(flux) > 1e-9 ? (flux > 0 ? 1 : -1) : (r.ub <= 1e-9 && r.lb < -1e-9 ? -1 : 1);

  const subNames = new Set();
  const prodNames = new Set();
  const allNames = new Set();
  const compsByBase = new Map();
  let nSub = 0, nProd = 0;

  for (let q = 0; q < r.m.length; q++) {
    const m = r.m[q], met = model.mets[m], base = model.bases[met.b];
    const nm = base.n;
    const c = r.c[q] * dir;
    allNames.add(nm);
    if (c < 0) { subNames.add(nm); nSub++; }
    else if (c > 0) { prodNames.add(nm); nProd++; }
    let cs = compsByBase.get(met.b);
    if (!cs) compsByBase.set(met.b, (cs = new Set()));
    cs.add(met.c);
  }

  // 1. Transport across compartments (same base metabolite in >= 2 compartments).
  let sharedBase = false, allSameBase = true;
  const subBases = new Set(), prodBases = new Set();
  for (let q = 0; q < r.m.length; q++) {
    const b = model.mets[r.m[q]].b;
    if (r.c[q] * dir < 0) subBases.add(b); else prodBases.add(b);
  }
  for (const [b, cs] of compsByBase) {
    if (cs.size >= 2 && subBases.has(b) && prodBases.has(b)) sharedBase = true;
  }
  for (const b of subBases) if (!prodBases.has(b)) allSameBase = false;
  for (const b of prodBases) if (!subBases.has(b)) allSameBase = false;
  if (sharedBase) add("transport");
  // Pure transport (no chemical modification at all) stops here.
  if (sharedBase && allSameBase) return tags;

  const ecs = r.ec || [];
  const hasEc = (prefix) => ecs.some((e) => String(e).startsWith(prefix));
  const rxName = r.n || "";

  // 2. Carboxylation / Decarboxylation
  const co2In = [...CO2_SET].some((x) => subNames.has(x));
  const co2Out = [...CO2_SET].some((x) => prodNames.has(x));
  if (hasEc("6.4.1") || (co2In && !co2Out) || (/\bcarboxylase\b/i.test(rxName) && !/decarboxylase/i.test(rxName))) {
    add("carboxylation");
  }
  if (hasEc("4.1.1") || (co2Out && !co2In) || /\bdecarboxylase\b/i.test(rxName)) {
    add("decarboxylation");
  }

  // 3. Phosphorylation / Dephosphorylation
  const ntpToNdp = [...NTP_SET].some((x) => subNames.has(x)) && [...NDP_SET].some((x) => prodNames.has(x));
  const ndpToNtp = [...NDP_SET].some((x) => subNames.has(x)) && [...NTP_SET].some((x) => prodNames.has(x));
  const piOut = [...PI_SET].some((x) => prodNames.has(x)) && ![...PI_SET].some((x) => subNames.has(x));
  if (hasEc("2.7.1") || hasEc("2.7.2") || hasEc("2.7.4") || (ntpToNdp && !piOut) || (ndpToNtp && !piOut) || /\bkinase\b/i.test(rxName)) {
    add("phosphorylation");
  }
  if (hasEc("3.1.3") || (subNames.has("H2O") && piOut && !ntpToNdp && !hasEc("6.")) || /\bphosphatase\b/i.test(rxName)) {
    add("dephosphorylation");
  }

  // 4. Transamination
  const hasTransamPair = TRANSAM_PAIRS.some(([a, b]) => (subNames.has(a) && prodNames.has(b)) || (subNames.has(b) && prodNames.has(a)));
  if (hasEc("2.6.1") || hasTransamPair || /transaminase|aminotransferase/i.test(rxName)) {
    add("transamination");
  }

  // 5. Deamination / Amination (NH4+ transfer)
  const nh4Moved = [...NH4_SET].some((x) => subNames.has(x) !== prodNames.has(x));
  if (nh4Moved || hasEc("3.5.4") || hasEc("4.3.1") || /deaminase/i.test(rxName)) {
    add("deamination");
  }

  // 6. Methylation / C1 transfer
  const samPair = (subNames.has("SAM") && prodNames.has("SAH")) || (subNames.has("S-adenosyl-L-methionine") && prodNames.has("S-adenosyl-L-homocysteine"));
  const folateC1 = [...allNames].some((x) => FOLATE_C1_RX.test(x)) && allNames.has("THF");
  if (hasEc("2.1.1") || hasEc("2.1.2") || samPair || folateC1 || /methyltransferase/i.test(rxName)) {
    add("methylation");
  }

  // 7. Acylation / CoA transfer
  const coaIn = subNames.has("CoA") !== prodNames.has("CoA");
  const hasAcylCoa = [...allNames].some((x) => /CoA$/i.test(x) && x !== "CoA");
  if (hasEc("2.3.1") || (coaIn && hasAcylCoa) || /acyltransferase|acetyltransferase/i.test(rxName)) {
    add("acylation");
  }

  // 8. Glycosylation / Sugar transfer
  const sugarNuc = [...subNames].some((x) => SUGAR_NUC_RX.test(x)) && [...prodNames].some((x) => NUC_LEAVE.has(x));
  if (hasEc("2.4.") || sugarNuc || /glycosyltransferase|glucosyltransferase|galactosyltransferase|sialyltransferase|mannosyltransferase/i.test(rxName)) {
    add("glycosylation");
  }

  // 9. Sulfation / Sulfur transfer
  const papsPair = (subNames.has("PAPS") && prodNames.has("PAP")) || (subNames.has("PAP") && prodNames.has("PAPS"));
  if (hasEc("2.8.2") || papsPair || /sulfotransferase/i.test(rxName)) {
    add("sulfation");
  }

  // 10. Hydroxylation / Oxygenation
  const o2In = subNames.has("O2") && !prodNames.has("O2");
  if (hasEc("1.13.") || hasEc("1.14.") || (o2In && (allNames.has("NADPH") || allNames.has("NADH") || allNames.has("BH4") || allNames.has("AKG"))) || /hydroxylase|monooxygenase|dioxygenase/i.test(rxName)) {
    add("hydroxylation");
  }

  // 11. Redox / Dehydrogenation
  const hasRedoxPair = REDOX_PAIR_NAMES.some(([a, b]) => (subNames.has(a) && prodNames.has(b)) || (subNames.has(b) && prodNames.has(a)));
  if (hasRedoxPair || (hasEc("1.") && !tags.includes("hydroxylation")) || /dehydrogenase|reductase|oxidase/i.test(rxName)) {
    add("redox");
  }

  // 12. Isomerization (EC 5.* or 1-to-1 same-formula conversion)
  let sameFormula1to1 = false;
  if (nSub === 1 && nProd === 1 && !sharedBase) {
    const b0 = model.bases[model.mets[r.m[0]].b], b1 = model.bases[model.mets[r.m[1]].b];
    if (b0?.f && b1?.f && b0.f === b1.f && b0 !== b1) sameFormula1to1 = true;
  }
  if (hasEc("5.") || sameFormula1to1 || /isomerase|mutase|epimerase|racemase/i.test(rxName)) {
    add("isomerization");
  }

  // 13. Hydrolysis (EC 3.* or H2O cleavage when not already a specific phosphatase/deaminase)
  if (hasEc("3.") || (subNames.has("H2O") && !prodNames.has("H2O") && !tags.includes("redox") && !tags.includes("hydroxylation") && !ntpToNdp && !tags.includes("dephosphorylation"))) {
    if (!tags.includes("dephosphorylation")) add("hydrolysis");
  }

  // 14. Ligation / Condensation (EC 6.* or lyases EC 4.1/4.2 when not already carboxylation/decarboxylation)
  if (hasEc("6.") || hasEc("4.1.") || hasEc("4.2.") || /synthetase|ligase|synthase|aldolase|hydratase/i.test(rxName)) {
    if (!tags.includes("carboxylation") && !tags.includes("decarboxylation")) add("ligation");
  }

  return tags.slice(0, 3);
}

/** Precompute reaction tags and inverted index for the whole model. */
export function buildReactionTagIndex(model) {
  const tagsOfRxn = new Array(model.rxns.length);
  const rxnsByTag = new Map(RXN_TAGS.map((x) => [x.id, []]));
  for (let j = 0; j < model.rxns.length; j++) {
    const ts = classifyReaction(model, j, 0);
    tagsOfRxn[j] = ts;
    for (const id of ts) rxnsByTag.get(id)?.push(j);
  }
  return { tagsOfRxn, rxnsByTag };
}

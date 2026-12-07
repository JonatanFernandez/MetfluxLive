// Built-in cellular objectives. Display names and notes are in js/i18n.js under obj.name.<id> / obj.note.<id>,
// group labels under obj.group.<group>.
// Reactions are given by their Human-GEM / Metabolic Atlas identifier (shared across all 6 animal GEMs) or by
// microbial reaction ID / extracellular metabolite name; `rxn: null` is the model's own biomass reaction.
// Every objective is written in the direction of the reaction as it stands in the model; exchanges are written
// "X[e] ->", so maximising one asks for net release (the simulator closes the uptake of the objective's own
// metabolite, see Simulator._solve).
//
// Besides growth, the objectives are cell functions of the kind used as "metabolic tasks" (HepatoNet1,
// Gille et al. 2010; Richelle et al. 2021): making a product that a given cell type exports or sustaining a
// tissue-specific flux (e.g., cardiomyocyte oxidative ATP, brown adipocyte UCP1 proton leak). Every single
// objective is verified by HiGHS FBA across every organism in its `orgs` list (tests/test_media_objectives.mjs)
// to give a finite, strictly positive, non-trivial optimum.
//
// cellType: the function of a specialised, usually non-proliferating cell. The NCI-60 measured rates
// (proliferating tumour cells) do not fit it, and the app suggests setting them to "None".

const MAMMALS = ["human-gem", "mouse-gem", "rat-gem"];
const RODENTS = ["mouse-gem", "rat-gem"];
const VERTEBRATES = ["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem"];
const ANIMALS = ["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "fruitfly-gem", "worm-gem"];
const NO_WORM = ["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "fruitfly-gem"];
const NO_FLY = ["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "worm-gem"];
const INVERTS = ["fruitfly-gem", "worm-gem"];

export const OBJECTIVES = [
  // ---- General: growth, energy and stress ----
  { id: "biomass", group: "general", rxn: null, max: true },
  // Non-human animal GEMs: their own biomass reaction (MAR00021) is unweighted; MAR13082 is the generic cell biomass
  // inherited from Human-GEM, closed by default and opened only while it is the objective (OPEN_AS_OBJECTIVE).
  { id: "biomassGeneric", group: "general", rxn: "MAR13082", max: true, notDefault: true, orgs: ANIMALS },
  // Generic cell biomass without the cofactor pool (vitamins, heme, CoQ, carnitine, retinoid and vitamin D/E
  // metabolites) for CRISPR gene essentiality (DepMap validation). Added at build time (tools/build_all.sh).
  { id: "biomassNoCof", group: "general", rxn: "MFL_biomass_nocof", max: true, orgs: ANIMALS },
  { id: "atp", group: "general", rxn: "MAR03964", max: true, orgs: ANIMALS }, // cytosolic ATP hydrolysis
  { id: "atpMicro", group: "general", rxn: ["ATPM", "r_4046"], max: true, orgs: ["ecoli-gem", "yeast-gem"] },
  { id: "gsh", group: "general", rxn: "MAR09351", max: true, orgs: ANIMALS }, // net glutathione (GSH) synthesis

  // ---- Liver & hepatocyte metabolism ----
  { id: "urea", group: "liver", rxn: "MAR09438", max: true, cellType: true, orgs: VERTEBRATES }, // urea cycle, ammonia disposal
  { id: "glucose", group: "liver", rxn: "MAR09034", max: true, cellType: true, orgs: VERTEBRATES }, // gluconeogenesis (liver, kidney)
  { id: "bhb", group: "liver", rxn: "MAR09134", max: true, cellType: true, orgs: VERTEBRATES }, // ketogenesis: (R)-3-hydroxybutanoate
  { id: "acetoacetate", group: "liver", rxn: "MAR09132", max: true, cellType: true, orgs: VERTEBRATES }, // ketogenesis: acetoacetate
  { id: "bile", group: "liver", rxn: "MAR09281", max: true, cellType: true, orgs: MAMMALS }, // glycocholate (dominant human bile acid)
  { id: "taurocholate", group: "liver", rxn: "MAR09282", max: true, cellType: true, orgs: MAMMALS }, // taurocholate (dominant rodent bile acid)
  { id: "cholesterol", group: "liver", rxn: "MAR09285", max: true, cellType: true, orgs: VERTEBRATES }, // de novo cholesterol synthesis
  { id: "creatine", group: "liver", rxn: "MAR09290", max: true, cellType: true, orgs: VERTEBRATES }, // creatine synthesis (liver GAMT)
  { id: "urate", group: "liver", rxn: "MAR09075", max: true, cellType: true, orgs: VERTEBRATES }, // purine catabolism (uric acid)
  { id: "ascorbate", group: "liver", rxn: "MAR09158", max: true, cellType: true, orgs: RODENTS }, // rodent liver vitamin C (GULO; lost in humans)
  { id: "bilirubin", group: "liver", rxn: "MAR09273", max: true, cellType: true, orgs: VERTEBRATES }, // heme catabolism (macrophage-hepatocyte)

  // ---- Kidney (proximal tubule, inner medulla & endocrine) ----
  { id: "ammonia", group: "kidney", rxn: "MAR11420", max: true, cellType: true, orgs: VERTEBRATES }, // ammoniagenesis (acid excretion; gills in zebrafish)
  { id: "gaa", group: "kidney", rxn: "MAR09852", max: true, cellType: true, orgs: VERTEBRATES }, // guanidinoacetate (AGAT, creatine step 1)
  { id: "arginine", group: "kidney", rxn: "MAR09066", max: true, cellType: true, orgs: VERTEBRATES }, // arginine from citrulline (gut-kidney axis)
  { id: "calcitriol", group: "kidney", rxn: "MAR11965", max: true, cellType: true, orgs: VERTEBRATES }, // 1,25-(OH)2-vitamin D3 (CYP27B1)
  { id: "betaine", group: "kidney", rxn: "MAR09341", max: true, cellType: true, orgs: VERTEBRATES }, // renal medullary osmolyte & methyl donor
  { id: "taurine", group: "kidney", rxn: "MAR09418", max: true, cellType: true, orgs: VERTEBRATES }, // renal/cardiac osmolyte & bile conjugation

  // ---- Endocrine glands: Adrenal, Thyroid, Pituitary & Pineal ----
  { id: "cortisol", group: "endocrine", rxn: "MAR09293", max: true, cellType: true, orgs: VERTEBRATES }, // adrenal cortex zona fasciculata / teleost interrenal
  { id: "corticosterone", group: "endocrine", rxn: "MAR09294", max: true, cellType: true, orgs: VERTEBRATES }, // primary rodent glucocorticoid (adrenal cortex)
  { id: "aldosterone", group: "endocrine", rxn: "MAR09261", max: true, cellType: true, orgs: VERTEBRATES }, // adrenal cortex zona glomerulosa (mineralocorticoid)
  { id: "dhea", group: "endocrine", rxn: "MAR11850", max: true, cellType: true, orgs: VERTEBRATES }, // adrenal cortex zona reticularis (DHEA)
  { id: "adrenaline", group: "endocrine", rxn: "MAR09095", max: true, cellType: true, orgs: MAMMALS }, // adrenal medulla chromaffin cell (PNMT)
  { id: "noradrenaline", group: "endocrine", rxn: "MAR09093", max: true, cellType: true, orgs: VERTEBRATES }, // adrenal medulla & sympathetic neurons (DBH)
  { id: "thyroxine", group: "endocrine", rxn: "MAR09424", max: true, cellType: true, orgs: VERTEBRATES }, // thyroid follicular cell (T4, TPO + NIS)
  { id: "triiodothyronine", group: "endocrine", rxn: "MAR09427", max: true, cellType: true, orgs: VERTEBRATES }, // thyroid follicular cell (active T3)
  { id: "melatonin", group: "endocrine", rxn: "MAR11920", max: true, cellType: true, orgs: VERTEBRATES }, // pineal gland (pinealocyte circadian hormone)
  { id: "camp", group: "endocrine", rxn: "MAR09275", max: true, cellType: true, orgs: VERTEBRATES }, // anterior pituitary & endocrine GPCR cAMP signaling

  // ---- Reproductive / Gonads (Testis, Ovary, Placenta & Seminal Vesicle) ----
  { id: "testosterone", group: "gonads", rxn: "MAR09429", max: true, cellType: true, orgs: VERTEBRATES }, // testis Leydig cell
  { id: "estradiol", group: "gonads", rxn: "MAR09314", max: true, cellType: true, orgs: VERTEBRATES }, // ovarian granulosa cell (aromatase CYP19A1)
  { id: "progesterone", group: "gonads", rxn: "MAR09393", max: true, cellType: true, orgs: VERTEBRATES }, // corpus luteum & placenta
  { id: "fructose", group: "gonads", rxn: "MAR09139", max: true, cellType: true, orgs: VERTEBRATES }, // seminal vesicle (polyol/sorbitol pathway)

  // ---- Muscle (Skeletal, Cardiac, Smooth) & Vascular Endothelium ----
  { id: "glnRelease", group: "muscle", rxn: "MAR09063", max: true, cellType: true, orgs: VERTEBRATES }, // skeletal muscle: main source of plasma glutamine
  { id: "alaRelease", group: "muscle", rxn: "MAR09061", max: true, cellType: true, orgs: VERTEBRATES }, // skeletal muscle: Cahill glucose-alanine cycle
  { id: "carnosine", group: "muscle", rxn: "MAR08644", max: true, cellType: true, orgs: MAMMALS }, // fast-twitch skeletal muscle pH buffer (CARNS1)
  { id: "oxATP", group: "muscle", rxn: "MAR06916", max: true, cellType: true, orgs: ANIMALS }, // cardiomyocyte & pancreatic beta-cell mitochondrial ATP synthase
  { id: "pgi2", group: "muscle", rxn: "MAR04094", max: true, cellType: true, orgs: VERTEBRATES }, // vascular endothelium & smooth muscle prostacyclin (PGI2)
  { id: "cgmp", group: "muscle", rxn: "MAR09220", max: true, cellType: true, orgs: VERTEBRATES }, // vascular & visceral smooth muscle NO-sGC-cGMP relaxation
  { id: "adenosine", group: "muscle", rxn: "MAR09254", max: true, cellType: true, orgs: VERTEBRATES }, // myocardium & vascular smooth muscle vasodilator

  // ---- Nervous system (Neurons & Glia) ----
  { id: "glutamate", group: "neuro", rxn: "MAR09071", max: true, cellType: true, orgs: ANIMALS }, // glutamatergic neuron
  { id: "gaba", group: "neuro", rxn: "MAR09091", max: true, cellType: true, orgs: ANIMALS }, // GABAergic neuron & pancreatic beta-cell
  { id: "dopamine", group: "neuro", rxn: "MAR09092", max: true, cellType: true, orgs: ANIMALS }, // dopaminergic neuron
  { id: "serotonin", group: "neuro", rxn: "MAR09412", max: true, cellType: true, orgs: ANIMALS }, // serotonergic neuron, enterochromaffin & pancreatic beta-cell
  { id: "acetylcholine", group: "neuro", rxn: "MAR09247", max: true, cellType: true, orgs: ANIMALS }, // cholinergic neuron & neuromuscular junction
  { id: "kynurenine", group: "neuro", rxn: "MAR09857", max: true, cellType: true, orgs: NO_FLY }, // astrocyte, microglia & IDO1 immunotolerance
  { id: "serine", group: "neuro", rxn: "MAR09069", max: true, cellType: true, orgs: ANIMALS }, // astrocyte de novo L-serine (PHGDH-PSAT1-PSPH)
  { id: "homocarnosine", group: "neuro", rxn: "MAR10248", max: true, cellType: true, orgs: MAMMALS }, // CNS GABA-histidine neuroprotective dipeptide

  // ---- Blood, Bone Marrow, Thymus & Immune cells ----
  { id: "heme", group: "immune", rxn: "MAR09107", max: true, cellType: true, orgs: ANIMALS }, // erythroid precursor (bone marrow)
  { id: "txa2", group: "immune", rxn: "MAR09433", max: true, cellType: true, orgs: VERTEBRATES }, // platelets (megakaryocyte, COX-1)
  { id: "no", group: "immune", rxn: "MAR09381", max: true, cellType: true, orgs: NO_WORM }, // nitric oxide: endothelium, M1 macrophage
  { id: "itaconate", group: "immune", rxn: "MAR09451", max: true, cellType: true, orgs: VERTEBRATES }, // activated macrophage (ACOD1/IRG1)
  { id: "pge2", group: "immune", rxn: "MAR09397", max: true, cellType: true, orgs: VERTEBRATES }, // macrophage (COX-2)
  { id: "ltb4", group: "immune", rxn: "MAR09365", max: true, cellType: true, orgs: VERTEBRATES }, // neutrophil (5-lipoxygenase)
  { id: "pgd2", group: "immune", rxn: "MAR09395", max: true, cellType: true, orgs: VERTEBRATES }, // mast cell & Th2 lymphocyte (H-PGDS)
  { id: "histamine", group: "immune", rxn: "MAR00619", max: true, cellType: true, orgs: ANIMALS }, // mast cell, basophil & insect photoreceptor
  { id: "protein", group: "immune", rxn: "MFL_DM_protein", max: true, cellType: true, orgs: ANIMALS }, // secretory protein demand (plasma cell, exocrine pancreas, pituitary)
  { id: "spermidine", group: "immune", rxn: "MAR11427", max: true, cellType: true, orgs: ANIMALS }, // activated T lymphocyte & thymocyte (polyamines)
  { id: "deoxycytidine", group: "immune", rxn: "MAR09296", max: true, cellType: true, orgs: ANIMALS }, // thymus developing thymocytes (dCK/RNR nucleotide supply)

  // ---- Adipose (White & Brown), Gut, Skin & Connective tissue ----
  { id: "palmitate", group: "adiposeGut", rxn: "MAR00611", max: true, cellType: true, orgs: NO_FLY }, // de novo lipogenesis (white adipocyte, hepatocyte)
  { id: "glycerolRelease", group: "adiposeGut", rxn: "MAR09085", max: true, cellType: true, orgs: NO_FLY }, // white adipocyte lipolysis (glycerol export)
  { id: "thermogenesis", group: "adiposeGut", rxn: "MAR13080", max: true, cellType: true, orgs: MAMMALS }, // brown adipocyte UCP1 mitochondrial proton leak (Htmi)
  { id: "citrulline", group: "adiposeGut", rxn: "MAR09201", max: true, cellType: true, orgs: ANIMALS }, // small intestinal enterocyte (gut-kidney axis)
  { id: "sialicAcid", group: "adiposeGut", rxn: "MAR11348", max: true, cellType: true, orgs: VERTEBRATES }, // intestinal goblet cell & mucosal mucin (N-acetylneuraminate)
  { id: "eumelanin", group: "adiposeGut", rxn: "MAR09708", max: true, cellType: true, orgs: NO_FLY }, // skin melanocyte & retinal pigment epithelium (tyrosinase)
  { id: "squalene", group: "adiposeGut", rxn: "MAR11842", max: true, cellType: true, orgs: ANIMALS }, // sebaceous gland (sebocyte sebum lipid)
  { id: "hydroxyproline", group: "adiposeGut", rxn: "MAR08386", max: true, cellType: true, orgs: ANIMALS }, // fibroblast, osteoblast & chondrocyte (collagen/ECM)

  // ---- Invertebrate physiology (Drosophila & C. elegans) ----
  { id: "flyProline", group: "invertebrate", rxn: "MAR09068", max: true, cellType: true, orgs: INVERTS }, // Drosophila flight muscle proline fuel & C. elegans cuticle
  { id: "flyUrate", group: "invertebrate", rxn: "MAR09075", max: true, cellType: true, orgs: INVERTS }, // Drosophila Malpighian tubule uricotelic excretion
  { id: "invMalate", group: "invertebrate", rxn: "MAR11404", max: true, cellType: true, orgs: INVERTS }, // C. elegans hypoxic/dauer malate dismutation
  { id: "invTyramine", group: "invertebrate", rxn: "MAR11439", max: true, cellType: true, orgs: INVERTS }, // invertebrate biogenic amine neuromodulator

  // ---- Microbes (S. cerevisiae & E. coli): fermentation & bioproduction ----
  { id: "ethanol", group: "microbe", met: "ethanol", max: true, orgs: ["yeast-gem", "ecoli-gem"] },
  { id: "glycerol", group: "microbe", met: "glycerol", max: true, orgs: ["yeast-gem"] },
  { id: "acetate", group: "microbe", met: "acetate", max: true, orgs: ["ecoli-gem", "yeast-gem"] },
  { id: "succinate", group: "microbe", met: "succinate", max: true, orgs: ["ecoli-gem", "yeast-gem"] },
  { id: "dlactate", group: "microbe", met: "D-lactate", max: true, orgs: ["ecoli-gem"] },
  { id: "formate", group: "microbe", met: "formate", max: true, orgs: ["ecoli-gem"] },
  { id: "butanediol", group: "microbe", met: "(R,R)-2,3-butanediol", max: true, orgs: ["yeast-gem"] },
  { id: "isobutanol", group: "microbe", met: "isobutanol", max: true, orgs: ["yeast-gem"] },
  { id: "phenylethanol", group: "microbe", met: "2-phenylethanol", max: true, orgs: ["yeast-gem"] },
  { id: "isoamylol", group: "microbe", met: "isoamylol", max: true, orgs: ["yeast-gem"] },
  { id: "ergosterol", group: "microbe", met: "ergosterol", max: true, orgs: ["yeast-gem"] },
  { id: "citrateMicro", group: "microbe", met: "citrate", max: true, orgs: ["yeast-gem", "ecoli-gem"] },
  { id: "malateMicro", group: "microbe", met: "malate", max: true, orgs: ["yeast-gem", "ecoli-gem"] },
  { id: "palmitateYeast", group: "microbe", met: "palmitate", max: true, orgs: ["yeast-gem"] },
  { id: "lysineProd", group: "microbe", met: "lysine", max: true, orgs: ["ecoli-gem"] },
  { id: "glutamateMicro", group: "microbe", met: "glutamate", max: true, orgs: ["ecoli-gem"] },
  { id: "threonineMicro", group: "microbe", met: "threonine", max: true, orgs: ["ecoli-gem"] },
  { id: "tryptophanMicro", group: "microbe", met: "tryptophan", max: true, orgs: ["ecoli-gem"] },
  { id: "putrescineMicro", group: "microbe", met: "putrescine", max: true, orgs: ["ecoli-gem"] },
];

export const OBJECTIVE_GROUPS = [
  "general",
  "liver",
  "kidney",
  "endocrine",
  "gonads",
  "muscle",
  "neuro",
  "immune",
  "adiposeGut",
  "invertebrate",
  "microbe",
];

// ATP maintenance reactions of microbial models: fixed (yeast-GEM 0.7) or bounded below (iML1515 6.86); as objective their
// upper bound is opened
export const MAINT_AS_OBJECTIVE = new Set(["ATPM", "r_4046"]);

/** Reactions closed in a published model (lb = ub = 0) that are opened (0 .. 1000) only while they are the objective. */
export const OPEN_AS_OBJECTIVE = new Set(["MAR13082", "MFL_DM_protein", "MFL_biomass_nocof"]); // MFL_*: added at build time (tools/build_all.sh)

/** A growth reaction: its flux is a growth rate in h⁻¹ (the model's own biomass objective, MAR13082 or its variant). */
export const isGrowthRxn = (r) => !!r && (!!r.obj || r.id === "MAR13082" || r.id === "MFL_biomass_nocof");

/** Reaction index of a built-in objective in a model, or -1 when the model lacks it. */
export function objectiveIndex(model, index, o) {
  if (o.orgs && !o.orgs.includes(model.meta?.slug)) return -1;
  if (o.rxn === null) return index.biomassRxn;
  if (o.met) { // the exchange of an extracellular metabolite of that name
    const n = o.met.toLowerCase();
    return model.rxns.findIndex((r) => !r.removed && r.m.length === 1 && model.mets[r.m[0]].c === "e" && model.bases[model.mets[r.m[0]].b].n.toLowerCase() === n);
  }
  const ids = Array.isArray(o.rxn) ? o.rxn : [o.rxn];
  const j = model.rxns.findIndex((r) => ids.includes(r.id));
  if (o.notDefault && j === index.biomassRxn) return -1; // already the model's own objective (Human-GEM)
  return j >= 0 && !model.rxns[j].removed ? j : -1;
}

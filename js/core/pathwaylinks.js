// External reference links for metabolic pathways (subsystems) across all 8 bundled GEMs.
// Combines curated organism-specific KEGG Pathway IDs (universal map numbers with organism prefix)
// with species-filtered search links to Metabolic Atlas, Reactome (eukaryotes) and EcoCyc (E. coli).

const ORG_META = {
  "human-gem":     { kegg: "hsa", atlas: "Human-GEM",     reactome: "Homo sapiens" },
  "mouse-gem":     { kegg: "mmu", atlas: "Mouse-GEM",     reactome: "Mus musculus" },
  "rat-gem":       { kegg: "rno", atlas: "Rat-GEM",       reactome: "Rattus norvegicus" },
  "zebrafish-gem": { kegg: "dre", atlas: "Zebrafish-GEM", reactome: "Danio rerio" },
  "fruitfly-gem":  { kegg: "dme", atlas: "Fruitfly-GEM",  reactome: "Drosophila melanogaster" },
  "worm-gem":      { kegg: "cel", atlas: "Worm-GEM",      reactome: "Caenorhabditis elegans" },
  "yeast-gem":     { kegg: "sce", atlas: "Yeast-GEM",     reactome: "Saccharomyces cerevisiae" },
  "ecoli-gem":     { kegg: "eco", atlas: null,            ecocyc: true },
};

// Technical / bookkeeping subsystems that do not correspond to biological pathway databases.
const SKIP_SUB = /^(artificial reactions|pool reactions|exchange\/demand reactions|exchange reaction|extracellular exchange|intracellular demand|isolated|unassigned|miscellaneous|other|growth|biomass and maintenance|slime reaction|transport\b|inorganic ion transport)/i;

// Ordered curated rules mapping subsystem names to universal KEGG Pathway numeric IDs.
// Specific rules appear before broader ones so e.g. "Glycosphingolipid biosynthesis-ganglio" matches 00604 before 00600.
const KEGG_RULES = [
  [/glycolysis|gluconeogenesis/i, "00010"],
  [/tricarboxylic acid|citrate cycle|citric acid cycle|\btca\b/i, "00020"],
  [/pentose phosphate/i, "00030"],
  [/pentose and glucuronate/i, "00040"],
  [/fructose and mannose/i, "00051"],
  [/galactose metabolism/i, "00052"],
  [/ascorbate and aldarate|vitamin c metabolism/i, "00053"],
  [/unsaturated fatty acid|fatty acid desaturation|fatty acid biosynthesis.*unsaturated/i, "01040"],
  [/fatty acid elongation/i, "00062"],
  [/fatty acid biosynthesis/i, "00061"],
  [/beta oxidation|fatty acid degradation|fatty acid oxidation|fatty acid activation/i, "00071"],
  [/fatty acid metabolism/i, "01212"],
  [/cholesterol biosynthesis|steroid biosynthesis/i, "00100"],
  [/cholesterol metabolism|cholesterol esters/i, "04979"],
  [/bile acid/i, "00120"],
  [/ubiquinone/i, "00130"],
  [/androgen|estrogen|glucocorticoid|steroid metabolism/i, "00140"],
  [/oxidative phosphorylation/i, "00190"],
  [/urea cycle|arginine biosynthesis/i, "00220"],
  [/purine and pyrimidine|nucleotide metabolism|nucleotide salvage|cyclic nucleotide/i, "01232"],
  [/purine metabolism/i, "00230"],
  [/pyrimidine metabolism/i, "00240"],
  [/alanine, aspartate and glutamate|alanine and aspartate|glutamate metabolism/i, "00250"],
  [/glycine, serine and threonine|glycine and serine/i, "00260"],
  [/cysteine and methionine|cysteine metabolism|methionine metabolism/i, "00270"],
  [/valine, leucine.*isoleucine/i, "00280"],
  [/threonine and lysine|lysine metabolism/i, "00310"],
  [/arginine and proline/i, "00330"],
  [/histidine metabolism/i, "00340"],
  [/phenylalanine, tyrosine and tryptophan|tyrosine, tryptophan.*phenylalanine/i, "00400"],
  [/tyrosine metabolism/i, "00350"],
  [/phenylalanine metabolism/i, "00360"],
  [/tryptophan metabolism|serotonin and melatonin/i, "00380"],
  [/beta-alanine/i, "00410"],
  [/taurine and hypotaurine/i, "00430"],
  [/glutathione metabolism/i, "00480"],
  [/starch and sucrose/i, "00500"],
  [/n-glycan/i, "00510"],
  [/o-glycan/i, "00512"],
  [/amino sugar and nucleotide sugar/i, "00520"],
  [/chondroitin|heparan sulfate/i, "00532"],
  [/keratan sulfate/i, "00533"],
  [/lipopolysaccharide/i, "00540"],
  [/murein|peptidoglycan/i, "00550"],
  [/gpi.*anchor|glycosylphosphatidylinositol/i, "00563"],
  [/glycerolipid|acylglycerides|triacylglycerol/i, "00561"],
  [/inositol phosphate|phosphatidylinositol/i, "00562"],
  [/glycerophospholipid|membrane lipid/i, "00564"],
  [/ether lipid/i, "00565"],
  [/arachidonic|eicosanoid|prostaglandin|leukotriene/i, "00590"],
  [/linoleate|omega-6/i, "00591"],
  [/omega-3/i, "00592"],
  [/glycosphingolipid.*ganglio/i, "00604"],
  [/glycosphingolipid.*globo/i, "00603"],
  [/glycosphingolipid.*lacto/i, "00601"],
  [/sphingolipid|sphingoglycolipid|glycosphingolipid/i, "00600"],
  [/pyruvate metabolism|methylglyoxal/i, "00620"],
  [/glyoxylate/i, "00630"],
  [/propanoate/i, "00640"],
  [/butanoate/i, "00650"],
  [/c5-branched/i, "00660"],
  [/one carbon pool/i, "00670"],
  [/folate/i, "00790"],
  [/thiamine/i, "00730"],
  [/riboflavin|vitamin b2/i, "00740"],
  [/vitamin b6/i, "00750"],
  [/nicotinate and nicotinamide/i, "00760"],
  [/pantothenate and coa/i, "00770"],
  [/biotin metabolism/i, "00780"],
  [/lipoic acid/i, "00785"],
  [/retinol|vitamin a metabolism/i, "00830"],
  [/porphyrin|heme degradation|vitamin b12/i, "00860"],
  [/terpenoid backbone/i, "00900"],
  [/nitrogen metabolism/i, "00910"],
  [/sulfur metabolism/i, "00920"],
  [/aminoacyl-trna|trna charging|trna metabolism/i, "00970"],
  [/drug metabolism|xenobiotics/i, "00982"],
  [/toluene degradation/i, "00623"],
];

/** Strip compartment/variant suffixes in parentheses to produce a clean search query. */
function cleanPathwayQuery(name) {
  return String(name || "")
    .replace(/\s*\((?:cytosolic|mitochondrial|peroxisomal|endoplasmic reticular|nuclear|lysosomal|golgi|extracellular|even-chain|odd-chain|unsaturated|n-\d+)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Return external database links for a pathway (subsystem) name in a given model slug.
 * @returns {Array<{ label: string, url: string, exact?: boolean }>}
 */
export function pathwayExternalLinks(name, slug) {
  if (!name || SKIP_SUB.test(name.trim())) return [];
  const org = ORG_META[slug] || { kegg: "map", atlas: null };
  const query = cleanPathwayQuery(name);
  if (!query) return [];

  const links = [];
  let keggId = null;
  for (const [rx, id] of KEGG_RULES) {
    if (rx.test(name)) { keggId = id; break; }
  }
  if (keggId) {
    const code = `${org.kegg}${keggId}`;
    links.push({ label: `KEGG ${code}`, url: `https://www.genome.jp/pathway/${encodeURIComponent(code)}`, exact: true });
  } else {
    links.push({
      label: "KEGG",
      url: `https://www.genome.jp/dbget-bin/www_bfind_sub?mode=bfind&max_hit=20&dbkey=pathway&keywords=${encodeURIComponent(query)}`,
      exact: false,
    });
  }

  if (org.atlas) {
    links.push({
      label: "Metabolic Atlas",
      url: `https://metabolicatlas.org/search?term=${encodeURIComponent(query)}`,
      exact: false,
    });
  }
  if (org.reactome) {
    links.push({
      label: "Reactome",
      url: `https://reactome.org/content/query?q=${encodeURIComponent(query)}&species=${encodeURIComponent(org.reactome)}&types=Pathway`,
      exact: false,
    });
  }
  if (org.ecocyc) {
    links.push({
      label: "EcoCyc",
      url: `https://ecocyc.org/ECOLI/search-query?type=PATHWAY&gname=${encodeURIComponent(query)}`,
      exact: false,
    });
  }
  return links;
}

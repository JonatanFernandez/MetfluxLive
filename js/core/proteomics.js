// Proteomics & phosphoproteomics core module (zero DOM dependencies, Node-testable, all 8 GEMs).
//
// Stance: partial universe, asymmetric evidence.
//   - A detected protein can rescue a gene switched off by an RNA-seq context, never switch one off.
//   - Protein groups (e.g. MaxQuant "P00338;P07195" = LDHA;LDHB) are never artificially split:
//     intra-reaction OR groups resolve cleanly as a combined isoenzyme pool; AND-complex groups and
//     cross-reaction paralog groups are marked measured-but-unresolved ("ambiguousGroup").
//   - Relative flux ceilings use differential fold-change E_B / E_A relative to reference flux refV,
//     cancelling k_cat exactly without inventing enzyme turnover numbers.
//   - Phosphosite functional signs come strictly from open-licensed primary literature / UniProtKB
//     MOD_RES (CC BY 4.0) / Signor (CC BY 4.0) — zero proprietary PhosphoSitePlus redistribution.

import { gprGeneWeights } from "./reginfer.js";

// ------------------------------------------------ open-licensed phosphosites ----
// Curated canonical regulatory metabolic phosphosites (UniProtKB / Signor / primary literature, CC BY 4.0).
// Each entry declares the exact organism slugs whose residue numbering is verified, preventing false
// cross-species coordinate transfers (e.g. human LDHA Y10 must never match bacterial E. coli ldhA).
// sign: -1 = phosphorylation inhibits enzyme activity; +1 = phosphorylation activates enzyme activity.
const MAM = ["human-gem", "mouse-gem", "rat-gem"];
const HUM = ["human-gem"];
const ROD = ["mouse-gem", "rat-gem"];
export const METABOLIC_PHOSPHOSITES = [
  // Pyruvate dehydrogenase (Warburg switch: PDK1-4 -> PDHA1)
  { gene: "PDHA1", site: "S293", sign: -1, orgs: MAM, kinase: "PDK1-4", note: "Inhibits PDH E1α (pyruvate → acetyl-CoA)" },
  { gene: "PDHA1", site: "S300", sign: -1, orgs: MAM, kinase: "PDK1-4", note: "Inhibits PDH E1α" },
  { gene: "PDHA1", site: "S232", sign: -1, orgs: MAM, kinase: "PDK1", note: "Inhibits PDH E1α" },
  // Acetyl-CoA carboxylase (AMPK energy switch — Human S80/S222, Mouse/Rat S79/S212, Yeast S1157)
  { gene: "ACACA", site: "S80", sign: -1, orgs: HUM, kinase: "AMPK", note: "Inhibits ACC1 (de novo lipogenesis)" },
  { gene: "Acaca", site: "S79", sign: -1, orgs: ROD, kinase: "AMPK", note: "Inhibits rodent ACC1 (de novo lipogenesis)" },
  { gene: "ACACB", site: "S222", sign: -1, orgs: HUM, kinase: "AMPK", note: "Inhibits ACC2 (relieves CPT1 malonyl-CoA block)" },
  { gene: "Acacb", site: "S212", sign: -1, orgs: ROD, kinase: "AMPK", note: "Inhibits rodent ACC2 (relieves CPT1 malonyl-CoA block)" },
  { gene: "ACC1", site: "S1157", sign: -1, orgs: ["yeast-gem"], kinase: "Snf1", note: "Inhibits yeast Acc1 (de novo lipogenesis)" },
  // Cholesterol / mevalonate synthesis (Human S872, Mouse/Rat S871)
  { gene: "HMGCR", site: "S872", sign: -1, orgs: HUM, kinase: "AMPK", note: "Inhibits HMG-CoA reductase" },
  { gene: "Hmgcr", site: "S871", sign: -1, orgs: ROD, kinase: "AMPK", note: "Inhibits rodent HMG-CoA reductase" },
  // Glycogenolysis & glycogenesis
  { gene: "PYGL", site: "S15", sign: 1, orgs: MAM, kinase: "PHK", note: "Activates liver glycogen phosphorylase" },
  { gene: "PYGM", site: "S15", sign: 1, orgs: MAM, kinase: "PHK", note: "Activates muscle glycogen phosphorylase" },
  { gene: "GYS1", site: "S641", sign: -1, orgs: MAM, kinase: "GSK3", note: "Inhibits glycogen synthase" },
  { gene: "GYS1", site: "S645", sign: -1, orgs: MAM, kinase: "GSK3", note: "Inhibits glycogen synthase" },
  { gene: "GYS1", site: "S8", sign: -1, orgs: MAM, kinase: "AMPK/PKA", note: "Inhibits glycogen synthase" },
  { gene: "GSY2", site: "S651", sign: -1, orgs: ["yeast-gem"], kinase: "Pho85", note: "Inhibits yeast glycogen synthase" },
  // Glycolysis & PPP allosteric/covalent switches
  { gene: "PFKFB2", site: "S466", sign: 1, orgs: MAM, kinase: "AKT/PKA", note: "Activates PFK-2 (raises F2,6BP → PFK1)" },
  { gene: "PFKFB2", site: "S483", sign: 1, orgs: MAM, kinase: "AKT/PKA", note: "Activates PFK-2" },
  { gene: "PFKFB3", site: "S461", sign: 1, orgs: MAM, kinase: "AMPK/MK2", note: "Activates PFKFB3 (glycolytic acceleration)" },
  { gene: "PKM", site: "Y105", sign: -1, orgs: MAM, kinase: "FGFR1", note: "Inhibits PKM2 active tetramer (diverts upper glycolysis)" },
  { gene: "PKM", site: "S37", sign: -1, orgs: MAM, kinase: "ERK2", note: "Promotes PKM2 dimer/nuclear translocation" },
  { gene: "LDHA", site: "Y10", sign: 1, orgs: MAM, kinase: "FGFR1/HER2", note: "Activates LDHA tetramer (lactate fermentation)" },
  { gene: "PGAM1", site: "Y26", sign: 1, orgs: MAM, kinase: "FGFR1", note: "Activates PGAM1" },
  { gene: "G6PD", site: "Y401", sign: 1, orgs: MAM, kinase: "SRC", note: "Activates G6PD (pentose phosphate pathway)" },
  // Citrate cleavage, pyrimidine synthesis, BCAA catabolism, lipolysis
  { gene: "ACLY", site: "S455", sign: 1, orgs: MAM, kinase: "AKT/PKA", note: "Activates ATP-citrate lyase (cytosolic acetyl-CoA)" },
  { gene: "BCKDHA", site: "S337", sign: -1, orgs: MAM, kinase: "BCKDK", note: "Inhibits BCKDH (BCAA catabolism)" },
  { gene: "BCKDHA", site: "S293", sign: -1, orgs: MAM, kinase: "BCKDK", note: "Inhibits BCKDH (mature-peptide numbering)" },
  { gene: "CAD", site: "S1859", sign: 1, orgs: MAM, kinase: "S6K1", note: "Activates CAD (de novo pyrimidine synthesis)" },
  { gene: "LIPE", site: "S563", sign: 1, orgs: MAM, kinase: "PKA", note: "Activates hormone-sensitive lipase (lipolysis)" },
  { gene: "LIPE", site: "S565", sign: -1, orgs: MAM, kinase: "AMPK", note: "Inhibits hormone-sensitive lipase" },
  { gene: "LIPE", site: "S660", sign: 1, orgs: MAM, kinase: "PKA", note: "Activates hormone-sensitive lipase" },
  { gene: "PNPLA2", site: "S406", sign: 1, orgs: MAM, kinase: "AMPK/PKA", note: "Activates ATGL (lipolysis)" },
  // E. coli canonical glyoxylate-shunt switch
  { gene: "icd", site: "S113", sign: -1, orgs: ["ecoli-gem"], kinase: "AceK", note: "Inhibits E. coli isocitrate dehydrogenase (opens glyoxylate shunt)" },
];

const PHOSPHO_MAP = new Map();
for (const e of METABOLIC_PHOSPHOSITES) {
  const k = `${e.gene.toLowerCase()}|${e.site.toUpperCase()}`;
  if (!PHOSPHO_MAP.has(k)) PHOSPHO_MAP.set(k, []);
  PHOSPHO_MAP.get(k).push(e);
}

/** Normalize UniProt/FASTA tokens: "sp|P00338-2|LDHA_HUMAN" -> "p00338". */
export function normalizeProteinToken(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  // FASTA pipe format: sp|P00338|LDHA_HUMAN or tr|Q9...|...
  if (s.includes("|")) {
    const parts = s.split("|").map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 2 && /^(sp|tr|up)$/i.test(parts[0])) s = parts[1];
  }
  // Strip UniProt isoform suffix (-1, -2, ...) for both 6-char and 10-char accessions
  if (/^[A-Z][0-9][A-Z0-9]{3}[0-9]([A-Z][A-Z0-9]{2}[0-9])?(-[0-9]+)?$/i.test(s)) {
    s = s.replace(/-[0-9]+$/, "");
  }
  return s.toLowerCase();
}

/** Normalize phosphosite notation: "Ser293", "pS293", "S293-p", "S293" -> "S293". */
export function normalizePhosphoSite(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.replace(/^p(?=[STY]\d)/i, "").replace(/-p$/i, "").replace(/\s+/g, "");
  s = s.replace(/^Ser(\d+)$/i, "S$1").replace(/^Thr(\d+)$/i, "T$1").replace(/^Tyr(\d+)$/i, "Y$1");
  return s.toUpperCase();
}

/**
 * Build a case-insensitive protein/gene resolver from model.genes and gene_info.json.
 * Maps UniProt accessions, symbols, model IDs, aliases, and Entrez IDs -> { id, sym, low }.
 */
export function buildProteinResolver(model, geneInfo = null) {
  const byKey = new Map();
  const add = (key, rec) => {
    const k = String(key || "").trim().toLowerCase();
    if (k && !byKey.has(k)) byKey.set(k, rec);
  };
  for (const g of model?.genes || []) {
    const id = g[0], sym = g[1] || g[0];
    const rec = { id, sym, low: sym.toLowerCase() };
    add(sym, rec);
    add(id, rec);
    const info = geneInfo?.[id] || geneInfo?.[sym];
    if (info) {
      if (info.up) {
        for (const u of String(info.up).split(/[;,\s]+/)) add(normalizeProteinToken(u), rec);
      }
      if (info.eg) add(info.eg, rec);
      if (info.fb) add(info.fb, rec);
      if (info.ens) add(info.ens, rec);
      if (Array.isArray(info.al)) {
        for (const a of info.al) add(a, rec);
      }
    }
  }

  const resolveToken = (raw) => {
    const k = normalizeProteinToken(raw);
    return k ? byKey.get(k) || null : null;
  };

  const resolveGroup = (rawCell) => {
    const raw = String(rawCell || "").trim();
    if (!raw) return { raw: "", tokens: [], genes: [], isGroup: false };
    const tokens = raw.split(/[;,]+/).map((x) => x.trim()).filter(Boolean);
    const seen = new Set();
    const genes = [];
    for (const tok of tokens) {
      const hit = resolveToken(tok);
      if (hit && !seen.has(hit.low)) {
        seen.add(hit.low);
        genes.push(hit);
      }
    }
    return { raw, tokens, genes, isGroup: genes.length > 1 };
  };

  return { byKey, resolveToken, resolveGroup };
}

/** Detect table delimiter without splitting semicolon-separated protein groups in TSV/CSV files. */
function detectDelimiter(headerLine) {
  if (headerLine.includes("\t")) return "\t";
  if (headerLine.includes(",")) return ",";
  return ";";
}

function splitRow(line, sep) {
  return line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
}

/**
 * Parse a proteomics or phosphoproteomics table (TSV/CSV) against a GEM model.
 * Supports modes: "diff" (log2FC, optional q/stat), "basal" (intensity/iBAQ/LFQ/copies), "phospho" (gene+site+log2FC).
 */
export function parseProteomicsTable(text, model, geneInfo = null, opts = {}) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length < 2) {
    return { mode: opts.mode || "diff", rows: [], byGene: new Map(), groups: [], matchedGenes: new Set(), unmapped: [], nRows: 0, warnings: ["Empty or header-only table"] };
  }
  const sep = detectDelimiter(lines[0]);
  const header = splitRow(lines[0], sep).map((h) => h.toLowerCase());
  const findCol = (rx) => header.findIndex((h) => rx.test(h));

  let idCol = findCol(/^(majority\s*protein\s*ids?|protein\s*ids?|uniprot|accession|protein|gene(\s*names?)?|symbol|id)$/);
  if (idCol < 0) idCol = 0;
  const siteCol = findCol(/^(site|phosphosite|residue|position|ptm|mod_rsd)$/);
  const lfcCol = findCol(/^(log2?_?fc|log2foldchange|lfc|diff|log2_ratio)$/);
  const fcCol = lfcCol < 0 ? findCol(/^(fc|fold_?change|ratio)$/) : -1;
  const qCol = findCol(/^(padj|fdr|q|qval|q_?value|adj\.?p\.?val|p\.?adj)$/);
  const valCol = findCol(/^(ibaq|lfq|lfq\s*intensity|intensity|ribaq|abundance|copies|value|expression|protein)$/);
  const signCol = findCol(/^(sign|effect|direction|activity|regulation|reg_?sign)$/);

  const parseUserSign = (raw) => {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return 0;
    if (s === "+1" || s === "1" || s === "+" || s === "up" || /^(act|induc)/.test(s)) return 1;
    if (s === "-1" || s === "-" || s === "down" || /^(inh|repress)/.test(s)) return -1;
    return 0;
  };

  let mode = opts.mode || "";
  if (!mode) {
    if (siteCol >= 0) mode = "phospho";
    else if (lfcCol >= 0 || fcCol >= 0) mode = "diff";
    else mode = "basal";
  }

  const numCol = mode === "basal"
    ? (valCol >= 0 && valCol !== idCol ? valCol : (header.length > 1 ? 1 : -1))
    : (lfcCol >= 0 ? lfcCol : fcCol >= 0 ? fcCol : (siteCol >= 0 && header.length > 2 ? 2 : 1));

  const resolver = buildProteinResolver(model, geneInfo);
  const rows = [];
  const byGene = new Map();
  const groups = [];
  const matchedGenes = new Set();
  const unmapped = [];
  const warnings = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i], sep);
    if (cols.length <= Math.max(idCol, numCol)) continue;
    let rawId = cols[idCol];
    let rawSite = siteCol >= 0 ? cols[siteCol] : "";
    // Support embedded "PDHA1_S293" or "P08559_S293" in phospho mode
    if (mode === "phospho" && !rawSite && /[_-][STY]\d+/i.test(rawId)) {
      const m = rawId.match(/^(.+?)[_-]([STY]\d+(?:-p)?)$/i);
      if (m) { rawId = m[1]; rawSite = m[2]; }
    }
    const rawNum = parseFloat(cols[numCol]);
    if (!Number.isFinite(rawNum)) continue;
    if (mode === "basal" && rawNum <= 0) continue;

    const log2fc = mode === "basal" ? NaN : (lfcCol < 0 && fcCol >= 0 ? (rawNum > 0 ? Math.log2(rawNum) : NaN) : rawNum);
    if (mode !== "basal" && !Number.isFinite(log2fc)) continue;
    const q = qCol >= 0 && cols[qCol] !== "" ? parseFloat(cols[qCol]) : NaN;
    const grp = resolver.resolveGroup(rawId);

    if (!grp.genes.length) {
      unmapped.push(rawId);
      continue;
    }

    const groupId = groups.length;
    const site = mode === "phospho" ? normalizePhosphoSite(rawSite) : "";
    const userSign = mode === "phospho" && signCol >= 0 ? parseUserSign(cols[signCol]) : 0;
    const entry = {
      groupId, raw: rawId, genes: grp.genes, isGroup: grp.isGroup,
      value: mode === "basal" ? rawNum : NaN,
      log2fc, q: Number.isFinite(q) ? q : NaN, site, userSign,
    };
    rows.push(entry);
    groups.push(entry);

    for (const g of grp.genes) {
      matchedGenes.add(g.low);
      const prev = byGene.get(g.low);
      // Prefer unambiguous single-gene quantification over a protein group, or larger magnitude / intensity
      const better = !prev
        || (prev.isGroup && !grp.isGroup)
        || (prev.isGroup === grp.isGroup && (
          mode === "basal" ? rawNum > prev.value : Math.abs(log2fc) > Math.abs(prev.log2fc)
        ));
      if (better) {
        byGene.set(g.low, {
          gene: g.sym, id: g.id, low: g.low,
          value: entry.value, log2fc: entry.log2fc, q: entry.q,
          isGroup: grp.isGroup, groupId, groupSize: grp.genes.length,
          groupGenes: grp.genes.map((x) => x.sym), raw: rawId,
        });
      }
    }
  }

  return { mode, rows, byGene, groups, matchedGenes, unmapped, nRows: rows.length, warnings };
}

// ------------------------------------------------ GPR DNF & projection ----
/** Parse a GPR boolean string into DNF: array of OR-branches, each an array of lowercase gene tokens (AND). */
export function parseGprDnf(gpr) {
  if (!gpr || typeof gpr !== "string") return [];
  const toks = gpr.match(/\(|\)|\band\b|\bor\b|[^\s()]+/gi);
  if (!toks?.length) return [];
  let pos = 0;

  const parseOr = () => {
    let left = parseAnd();
    while (pos < toks.length && /^or$/i.test(toks[pos])) {
      pos++;
      const right = parseAnd();
      left = left.concat(right);
      if (left.length > 64) left = left.slice(0, 64);
    }
    return left;
  };
  const parseAnd = () => {
    let left = parseAtom();
    while (pos < toks.length && /^and$/i.test(toks[pos])) {
      pos++;
      const right = parseAtom();
      const prod = [];
      for (const a of left) {
        for (const b of right) {
          prod.push([...new Set([...a, ...b])]);
          if (prod.length >= 64) break;
        }
        if (prod.length >= 64) break;
      }
      left = prod;
    }
    return left;
  };
  const parseAtom = () => {
    if (pos >= toks.length) return [];
    if (toks[pos] === "(") {
      pos++;
      const inner = parseOr();
      if (toks[pos] === ")") pos++;
      return inner;
    }
    const tok = toks[pos++].toLowerCase();
    if (/^(and|or|\))$/i.test(tok)) return [];
    return [[tok]];
  };

  return parseOr().filter((b) => b.length > 0);
}

/**
 * Project parsed proteomics (basal or diff) onto GEM reactions with honest protein-group disambiguation:
 *  - Intra-reaction OR protein group (e.g. LDHA;LDHB on LDH: LDHA or LDHB) -> resolved cleanly (no artificial split).
 *  - AND-complex protein group or cross-reaction paralog protein group -> status: "ambiguousGroup" (left unconstrained).
 *  - Basal abundance: min over AND subunits, sum over OR isoenzymes.
 *  - Differential log2FC: min (bottleneck-limiting) over AND subunits, mean over measured OR branches.
 */
export function projectProteomicsToReactions(model, parsed) {
  const byRxn = new Map();
  let nResolved = 0, nAmbiguous = 0, nUnmeasured = 0;
  if (!model?.rxns || !parsed?.byGene?.size) {
    return { byRxn, nResolved, nAmbiguous, nUnmeasured: model?.rxns?.length || 0 };
  }

  // Map model gene IDs <-> lowercase symbols so GPRs using either Ensembl IDs or symbols resolve
  const gprNorm = new Map();
  for (const g of model.genes || []) {
    const low = (g[1] || g[0]).toLowerCase();
    gprNorm.set(g[0].toLowerCase(), low);
    gprNorm.set(low, low);
  }
  const normTok = (tok) => gprNorm.get(tok) || tok;

  // Determine which distinct reactions each multi-gene protein group touches
  const rxnsOfGroup = new Map(); // groupId -> Set<rxnIdx>
  const rxnBranches = new Map();
  for (let j = 0; j < model.rxns.length; j++) {
    const r = model.rxns[j];
    if (!r || r.removed || !r.g) continue;
    const branches = parseGprDnf(r.g).map((br) => br.map(normTok));
    if (!branches.length) continue;
    rxnBranches.set(j, branches);
    const rxnGenes = new Set(branches.flat());
    for (const g of rxnGenes) {
      const rec = parsed.byGene.get(g);
      if (rec?.isGroup) {
        if (!rxnsOfGroup.has(rec.groupId)) rxnsOfGroup.set(rec.groupId, new Set());
        rxnsOfGroup.get(rec.groupId).add(j);
      }
    }
  }

  for (const [j, branches] of rxnBranches) {
    const allGenes = new Set(branches.flat());
    const measuredHere = [...allGenes].map((g) => parsed.byGene.get(g)).filter(Boolean);
    if (!measuredHere.length) { nUnmeasured++; continue; }

    // Check protein-group ambiguity for this reaction:
    // 1. Does any protein group touch >1 distinct reaction? (cross-reaction paralog ambiguity)
    // 2. Does any protein group span >=2 subunits inside the same AND branch? (complex stoichiometry ambiguity)
    let ambiguous = false;
    const seenGroupIds = new Set();
    for (const rec of measuredHere) {
      if (!rec.isGroup) continue;
      seenGroupIds.add(rec.groupId);
      const touched = rxnsOfGroup.get(rec.groupId);
      if (touched && touched.size > 1) { ambiguous = true; break; }
      for (const br of branches) {
        if (br.length > 1) {
          const inBranch = br.filter((g) => parsed.byGene.get(g)?.groupId === rec.groupId).length;
          if (inBranch > 1) { ambiguous = true; break; }
        }
      }
      if (ambiguous) break;
    }

    if (ambiguous) {
      nAmbiguous++;
      byRxn.set(j, {
        rxn: j, status: "ambiguousGroup", ambiguous: true,
        log2fc: NaN, abundance: NaN, q: NaN,
        genes: measuredHere.map((x) => x.gene),
      });
      continue;
    }

    // Evaluate each OR branch (avoid double-counting a shared intra-reaction OR protein group!)
    const branchVals = [];
    const countedGroups = new Set();
    for (const br of branches) {
      const recs = br.map((g) => parsed.byGene.get(g)).filter(Boolean);
      if (!recs.length) continue;
      // If single-gene OR branch belongs to an intra-reaction protein group already counted, skip duplicate
      if (br.length === 1 && recs[0].isGroup) {
        if (countedGroups.has(recs[0].groupId)) continue;
        countedGroups.add(recs[0].groupId);
      }
      if (parsed.mode === "basal") {
        branchVals.push(Math.min(...recs.map((x) => x.value)));
      } else {
        // AND complex bottleneck: lowest log2FC subunit
        branchVals.push(Math.min(...recs.map((x) => x.log2fc)));
      }
    }

    if (!branchVals.length) { nUnmeasured++; continue; }
    nResolved++;
    const qs = measuredHere.map((x) => x.q).filter(Number.isFinite);
    const minQ = qs.length ? Math.min(...qs) : NaN;
    if (parsed.mode === "basal") {
      // Parallel OR isoenzymes SUM their enzyme abundance capacity
      const abundance = branchVals.reduce((a, b) => a + b, 0);
      byRxn.set(j, { rxn: j, status: "ok", ambiguous: false, abundance, log2fc: NaN, q: minQ, genes: measuredHere.map((x) => x.gene) });
    } else {
      const log2fc = branchVals.reduce((a, b) => a + b, 0) / branchVals.length;
      byRxn.set(j, { rxn: j, status: "ok", ambiguous: false, log2fc, abundance: NaN, q: minQ, genes: measuredHere.map((x) => x.gene) });
    }
  }

  return { byRxn, nResolved, nAmbiguous, nUnmeasured };
}

/**
 * Asymmetric basal context rescue: detected proteins can rescue genes switched off by an RNA-seq
 * cell-type context, NEVER switch any gene off.
 */
export function findProteomicsRescues(model, parsed, offGenes) {
  if (!parsed?.byGene?.size || !offGenes?.size) return [];
  const offLow = new Set([...offGenes].map((g) => String(g).toLowerCase()));
  const rescues = [];
  for (const [low, rec] of parsed.byGene) {
    if (offLow.has(low) || offLow.has(rec.id.toLowerCase())) {
      rescues.push({ gene: rec.gene, id: rec.id, low, value: rec.value, log2fc: rec.log2fc });
    }
  }
  rescues.sort((a, b) => (b.value || 0) - (a.value || 0) || a.gene.localeCompare(b.gene));
  return rescues;
}

/**
 * Differential proteomics as flux ceilings: the ratio E_B / E_A of every reaction whose protein fell.
 * Because v_max,B / v_max,A = (k_cat * E_B) / (k_cat * E_A) = E_B / E_A, k_cat cancels, and with condition A's flux
 * the ceiling is |v_B| <= (E_B / E_A) |v_A|. This function returns the ratios only; which fluxes they multiply is
 * chosen by the caller (js/app.js, protCapsPlan): a saved steady run of condition A (absolute ceilings, the formula
 * as written) or the run's own unperturbed optimum (the ratios then act as knockdowns, like a gene perturbation).
 * Either way v_A is not v_max,A: the bound assumes the same saturation of the enzyme in both conditions.
 * Only downregulated proteins (log2fc <= -fcMin, i.e. at least ~22 % down) on unambiguously measured reactions get a
 * ratio, floored at minFloor; undetected and ambiguousGroup reactions remain unconstrained, and so does any reaction
 * without flux in the reference (there is nothing to scale).
 * @param refV fluxes used only to count/list the reactions active in it (`caps`, `details`); `allCaps` has every ratio
 */
export function buildProteomicsFluxCaps(model, projected, refV = null, opts = {}) {
  const { fcMin = 0.35, minFloor = 0.05 } = opts;
  const caps = new Map();
  const allCaps = new Map();
  const details = [];
  let nSkippedAmbiguous = 0;
  if (!projected?.byRxn?.size) return { caps, allCaps, nCapped: 0, nTotalDown: 0, nSkippedAmbiguous, details };

  for (const [j, entry] of projected.byRxn) {
    if (entry.status === "ambiguousGroup") { nSkippedAmbiguous++; continue; }
    if (entry.status !== "ok" || !Number.isFinite(entry.log2fc) || entry.log2fc > -fcMin) continue;
    const activity = Math.max(minFloor, Math.min(1, Math.pow(2, entry.log2fc)));
    allCaps.set(j, activity);
    if (!refV || Math.abs(refV[j] || 0) > 1e-9) {
      caps.set(j, activity);
      details.push({
        rxn: j, id: model.rxns[j]?.id || "", name: model.rxns[j]?.n || "",
        log2fc: entry.log2fc, activity, genes: entry.genes,
      });
    }
  }
  details.sort((a, b) => a.activity - b.activity);
  return { caps, allCaps, nCapped: caps.size, nTotalDown: allCaps.size, nSkippedAmbiguous, details };
}

/**
 * Compare differential RNA-seq and differential Proteomics on overlapping metabolic genes:
 * computes Pearson r and highlights post-transcriptional discordances (e.g. mRNA flat/up, protein down).
 */
export function compareRnaAndProteomics(rnaByGene, protByGene, opts = {}) {
  const { fcMin = 0.35 } = opts;
  const empty = { nOverlap: 0, r: NaN, discordant: [], counts: { concordant: 0, protDownOnly: 0, protUpOnly: 0, rnaOnly: 0, flat: 0 } };
  if (!rnaByGene?.size || !protByGene?.size) return empty;
  const rnaLow = new Map();
  for (const [k, v] of rnaByGene) {
    const fc = typeof v === "number" ? v : v?.log2fc;
    if (Number.isFinite(fc)) rnaLow.set(String(k).toLowerCase(), fc);
  }
  const pairs = [];
  const counts = { concordant: 0, protDownOnly: 0, protUpOnly: 0, rnaOnly: 0, flat: 0 };
  const discordant = [];
  for (const [low, p] of protByGene) {
    if (!Number.isFinite(p.log2fc)) continue;
    const rfc = rnaLow.get(low);
    if (rfc === undefined) continue;
    const pfc = p.log2fc;
    pairs.push([rfc, pfc]);
    const rHit = Math.abs(rfc) >= fcMin ? Math.sign(rfc) : 0;
    const pHit = Math.abs(pfc) >= fcMin ? Math.sign(pfc) : 0;
    if (rHit === 0 && pHit === 0) counts.flat++;
    else if (rHit !== 0 && pHit === rHit) counts.concordant++;
    else if (pHit < 0 && rHit >= 0) { counts.protDownOnly++; discordant.push({ gene: p.gene, rnaFc: rfc, protFc: pfc, kind: "protDownOnly", delta: Math.abs(pfc - rfc) }); }
    else if (pHit > 0 && rHit <= 0) { counts.protUpOnly++; discordant.push({ gene: p.gene, rnaFc: rfc, protFc: pfc, kind: "protUpOnly", delta: Math.abs(pfc - rfc) }); }
    else { counts.rnaOnly++; }
  }
  const n = pairs.length;
  let r = NaN;
  if (n >= 3) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of pairs) { sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    const dx = sxx - (sx * sx) / n, dy = syy - (sy * sy) / n;
    if (dx > 1e-12 && dy > 1e-12) r = (sxy - (sx * sy) / n) / Math.sqrt(dx * dy);
  }
  discordant.sort((a, b) => b.delta - a.delta);
  return { nOverlap: n, r, discordant, counts };
}

/**
 * Parse a user-supplied local PhosphoSitePlus Regulatory_sites TSV file (BYOD, never redistributed).
 * Skips CST's preamble lines, filters to the active organism and -p phosphorylation sites on GEM
 * metabolic genes, and extracts unambiguous enzymatic activity signs (+1 induced / -1 inhibited).
 */
export function parsePhosphoSitePlus(text, model, geneInfo = null, opts = {}) {
  const SLUG_TO_PSP = { "human-gem": "human", "mouse-gem": "mouse", "rat-gem": "rat" };
  const slug = opts.slug || model?.meta?.slug || null;
  const wantOrg = slug ? SLUG_TO_PSP[slug] || null : null;
  const lines = String(text || "").split(/\r?\n/);
  let headIdx = -1, head = [];
  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const cols = lines[i].split("\t").map((c) => c.trim().toUpperCase());
    if (cols.includes("GENE") && cols.includes("MOD_RSD") && cols.includes("ON_FUNCTION")) {
      headIdx = i;
      head = cols;
      break;
    }
  }
  const map = new Map();
  if (headIdx < 0) return { map, nTotalRows: 0, nOrgRows: 0, nMetabolicSigned: 0, organism: wantOrg };

  const iGene = head.indexOf("GENE");
  const iAcc = head.indexOf("ACC_ID");
  const iOrg = head.indexOf("ORGANISM");
  const iMod = head.indexOf("MOD_RSD");
  const iFn = head.indexOf("ON_FUNCTION");
  const iNotes = head.indexOf("NOTES");
  const resolver = buildProteinResolver(model, geneInfo);

  let nTotalRows = 0, nOrgRows = 0;
  for (let i = headIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.includes("\t")) continue;
    nTotalRows++;
    const cols = line.split("\t");
    const org = iOrg >= 0 ? String(cols[iOrg] || "").trim().toLowerCase() : "";
    if (wantOrg && org !== wantOrg) continue;
    nOrgRows++;

    const mod = String(cols[iMod] || "").trim();
    if (!/-p$/i.test(mod)) continue; // keep phosphorylation sites only (-p), skip -ac, -ub, -me
    const site = normalizePhosphoSite(mod);
    if (!site) continue;

    const fn = String(cols[iFn] || "").toLowerCase();
    const ind = fn.includes("enzymatic activity, induced");
    const inh = fn.includes("enzymatic activity, inhibited");
    if (ind === inh) continue; // skip non-enzymatic or conflicting induced+inhibited entries
    const sign = ind ? 1 : -1;

    const hit = resolver.resolveToken(cols[iGene]) || (iAcc >= 0 ? resolver.resolveToken(cols[iAcc]) : null);
    if (!hit) continue;

    const key = `${hit.low}|${site}`;
    if (!map.has(key)) {
      const note = iNotes >= 0 && cols[iNotes] ? String(cols[iNotes]).trim().slice(0, 120) : (ind ? "Enzymatic activity induced (PSP)" : "Enzymatic activity inhibited (PSP)");
      map.set(key, { gene: hit.sym, site, sign, source: "PhosphoSitePlus (local)", kinase: "", note });
    }
  }
  return { map, nTotalRows, nOrgRows, nMetabolicSigned: map.size, organism: wantOrg };
}

/**
 * Proposal 3: annotate parsed phosphoproteomics against:
 *   1. Explicit user `sign` column in the uploaded table,
 *   2. Locally loaded PhosphoSitePlus Regulatory_sites (`opts.extraSites`),
 *   3. Built-in open-licensed canonical metabolic phosphosites (strictly scoped by organism `slug`).
 */
export function annotatePhosphosites(parsedPhospho, model, opts = {}) {
  const { fcMin = 0.35, slug = model?.meta?.slug || null, extraSites = null } = opts;
  const byRxn = new Map();
  const annotated = [];
  if (!parsedPhospho?.rows?.length || !model?.rxns) {
    return { byRxn, annotated, nKnownSign: 0, nMoved: 0 };
  }

  // Build geneLower -> rxn indices
  const rxnsByGene = new Map();
  const gprNorm = new Map();
  for (const g of model.genes || []) {
    const low = (g[1] || g[0]).toLowerCase();
    gprNorm.set(g[0].toLowerCase(), low);
    gprNorm.set(low, low);
  }
  model.rxns.forEach((r, j) => {
    if (!r || r.removed || !r.g) return;
    for (const tok of new Set(r.g.match(/[^\s()]+/g).filter((x) => !/^(and|or)$/i.test(x)))) {
      const k = gprNorm.get(tok.toLowerCase()) || tok.toLowerCase();
      if (!rxnsByGene.has(k)) rxnsByGene.set(k, []);
      rxnsByGene.get(k).push(j);
    }
  });

  let nKnownSign = 0, nMoved = 0;
  for (const row of parsedPhospho.rows) {
    const moved = Number.isFinite(row.log2fc) && Math.abs(row.log2fc) >= fcMin;
    if (moved) nMoved++;
    for (const g of row.genes) {
      const key = `${g.low}|${row.site}`;
      const pspRef = extraSites?.get(key) || null;
      const curRef = (PHOSPHO_MAP.get(key) || []).find((e) => !slug || !e.orgs || e.orgs.includes(slug)) || null;
      let regSign = 0, source = "none", kinase = "", note = "";
      if (row.userSign) {
        regSign = row.userSign; source = "user";
        kinase = curRef?.kinase || ""; note = curRef?.note || "User-supplied sign";
      } else if (pspRef) {
        regSign = pspRef.sign; source = pspRef.source || "PhosphoSitePlus (local)";
        kinase = pspRef.kinase || ""; note = pspRef.note || "";
      } else if (curRef) {
        regSign = curRef.sign; source = "curated";
        kinase = curRef.kinase || ""; note = curRef.note || "";
      }
      if (regSign !== 0) nKnownSign++;
      // If phosphorylation went UP (log2fc > 0) on an inhibiting site (regSign = -1), effect = -1 (inhibits)
      const effect = moved && regSign !== 0 ? Math.sign(row.log2fc) * regSign : 0;
      const rec = {
        gene: g.sym, site: row.site, log2fc: row.log2fc, q: row.q,
        regSign, effect, moved, source,
        kinase, note,
        rxns: rxnsByGene.get(g.low) || [],
      };
      annotated.push(rec);
      for (const j of rec.rxns) {
        if (!byRxn.has(j)) byRxn.set(j, { sites: [], effect: 0, hasKnownSign: false, hasMoved: false });
        const box = byRxn.get(j);
        box.sites.push(rec);
        if (moved) box.hasMoved = true;
        if (regSign !== 0) box.hasKnownSign = true;
        if (effect !== 0) box.effect = box.effect === 0 || box.effect === effect ? effect : 0;
      }
    }
  }
  annotated.sort((a, b) => (Math.abs(b.effect) - Math.abs(a.effect)) || (Math.abs(b.log2fc) - Math.abs(a.log2fc)));
  return { byRxn, annotated, nKnownSign, nMoved };
}

/**
 * Proposal 1 + 3: Multi-layer bottleneck classifier (mRNA + Protein + Phosphosite + Metabolomics).
 * Backward-compatible: when neither protByGene nor phosphoByRxn is supplied, emits the exact
 * legacy 3-state verdict ("transcriptional" | "postTranscriptional" | "unmeasuredRna").
 * When proteomics is loaded, splits "postTranscriptional" honestly into:
 *   - "translational"     (mRNA flat, protein down)
 *   - "covalent"          (mRNA flat, protein flat, regulatory phosphosite moved)
 *   - "allosteric"        (mRNA flat, protein measured & flat, no phosphosite moved)
 *   - "unresolvedProtein" (mRNA flat, protein NOT detected — never miscalled as allostery!)
 */
export function classifyBottlenecksMultiLayer(model, bottleneckSteps, opts = {}) {
  const {
    rnaByGene = null,
    protByGene = null,
    phosphoByRxn = null,
    topTfByGene = null,
    offGenes = null,
    rnaFcMin = 0.35,
    protFcMin = 0.35,
  } = opts;

  const hasProt = !!(protByGene && protByGene.size > 0);
  const hasPhospho = !!(phosphoByRxn && phosphoByRxn.size > 0);

  // Normalize rnaByGene keys to lowercase if needed
  const rnaLow = new Map();
  if (rnaByGene) {
    for (const [k, v] of rnaByGene) rnaLow.set(String(k).toLowerCase(), v);
  }

  return (bottleneckSteps || []).map((b) => {
    const mr = model?.rxns?.[b.rxn];
    const gw = mr?.g ? gprGeneWeights(mr.g, offGenes) : new Map();
    const genes = [];
    const protGenes = [];
    for (const [g, w] of gw) {
      const k = g.toLowerCase();
      const rna = rnaLow.get(k);
      const prot = protByGene?.get(k) || null;
      if (rna) {
        genes.push({
          gene: g, weight: w, log2fc: rna.log2fc, q: rna.q,
          protLog2fc: prot ? prot.log2fc : NaN,
          tfs: topTfByGene?.get(k) || [],
        });
      }
      if (prot) {
        protGenes.push({ gene: g, weight: w, log2fc: prot.log2fc, q: prot.q, isGroup: prot.isGroup });
      }
    }
    genes.sort((a, b2) => a.log2fc - b2.log2fc);
    protGenes.sort((a, b2) => a.log2fc - b2.log2fc);

    const phospho = phosphoByRxn?.get(b.rxn) || null;
    const anyRnaDown = genes.some((g) => g.log2fc <= -rnaFcMin);
    const anyProtDown = protGenes.some((g) => g.log2fc <= -protFcMin);
    const phosphoMoved = !!(phospho && phospho.hasMoved);

    let mechanism = "unmeasuredRna";
    if (genes.length) {
      if (anyRnaDown) {
        mechanism = "transcriptional";
      } else if (!hasProt && !hasPhospho) {
        mechanism = "postTranscriptional";
      } else if (anyProtDown) {
        mechanism = "translational";
      } else if (phosphoMoved) {
        mechanism = "covalent";
      } else if (protGenes.length) {
        mechanism = "allosteric";
      } else {
        mechanism = "unresolvedProtein";
      }
    } else if (hasProt || hasPhospho) {
      if (anyProtDown) mechanism = "translational";
      else if (phosphoMoved) mechanism = "covalent";
      else if (protGenes.length) mechanism = "allosteric";
      else mechanism = "unresolvedProtein";
    }

    return {
      ...b,
      mechanism,
      rnaGenes: genes,
      protGenes,
      phosphoSites: phospho?.sites || [],
      phosphoEffect: phospho?.effect || 0,
    };
  });
}

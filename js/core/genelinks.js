// External gene database links for all 8 bundled GEMs + clickable GPR rule formatter.
// 100 % local: builds standard external reference URLs only when the user clicks them.

const ENSEMBL_SPECIES = {
  "human-gem":     "Homo_sapiens",
  "mouse-gem":     "Mus_musculus",
  "rat-gem":       "Rattus_norvegicus",
  "zebrafish-gem": "Danio_rerio",
  "fruitfly-gem":  "Drosophila_melanogaster",
  "worm-gem":      "Caenorhabditis_elegans",
  "yeast-gem":     "Saccharomyces_cerevisiae",
};

const TAX_ID = {
  "human-gem":     "9606",
  "mouse-gem":     "10090",
  "rat-gem":       "10116",
  "zebrafish-gem": "7955",
  "fruitfly-gem":  "7227",
  "worm-gem":      "6239",
  "yeast-gem":     "559292",
  "ecoli-gem":     "83333",
};

/**
 * Return curated external reference links for a gene across all 8 GEMs.
 * Uses exact IDs from offline `gene_info.json` when available, else clean organism-scoped URLs.
 * @returns {Array<{ label: string, url: string }>}
 */
export function geneExternalLinks(gid, sym, slug, info = null) {
  const id = String(gid || "").trim();
  const s = String(sym || gid || "").trim();
  if (!s) return [];
  const q = encodeURIComponent(s);
  const links = [];

  if (slug === "human-gem") {
    const isEns = /^ENSG\d+/i.test(id);
    links.push({
      label: "Ensembl",
      url: isEns
        ? `https://www.ensembl.org/Homo_sapiens/Gene/Summary?g=${encodeURIComponent(id)}`
        : `https://www.ensembl.org/Homo_sapiens/Search/Results?q=${q}`,
    });
    if (isEns) {
      links.push({ label: "Protein Atlas", url: `https://www.proteinatlas.org/${encodeURIComponent(id)}` });
    }
    links.push({
      label: info?.mim ? `OMIM ${info.mim}` : "OMIM",
      url: info?.mim
        ? `https://www.omim.org/entry/${encodeURIComponent(info.mim)}`
        : `https://www.omim.org/search?search=${q}`,
    });
    links.push({ label: "GeneCards", url: `https://www.genecards.org/cgi-bin/carddisp.pl?gene=${q}` });
  } else if (slug === "mouse-gem") {
    links.push({
      label: info?.mgi ? info.mgi : "MGI",
      url: info?.mgi
        ? `https://www.informatics.jax.org/marker/${encodeURIComponent(info.mgi)}`
        : `https://www.informatics.jax.org/quicksearch/summary?query=${q}`,
    });
    links.push({
      label: "Ensembl",
      url: info?.ens
        ? `https://www.ensembl.org/Mus_musculus/Gene/Summary?g=${encodeURIComponent(info.ens)}`
        : `https://www.ensembl.org/Mus_musculus/Search/Results?q=${q}`,
    });
  } else if (slug === "rat-gem") {
    links.push({
      label: info?.rgd ? `RGD:${info.rgd}` : "RGD",
      url: info?.rgd
        ? `https://rgd.mcw.edu/rgdweb/report/gene/main.html?id=${encodeURIComponent(info.rgd)}`
        : `https://rgd.mcw.edu/rgdweb/elasticResults.html?term=${q}&category=Gene`,
    });
    links.push({
      label: "Ensembl",
      url: info?.ens
        ? `https://www.ensembl.org/Rattus_norvegicus/Gene/Summary?g=${encodeURIComponent(info.ens)}`
        : `https://www.ensembl.org/Rattus_norvegicus/Search/Results?q=${q}`,
    });
  } else if (slug === "zebrafish-gem") {
    links.push({
      label: "ZFIN",
      url: info?.zfin
        ? `https://zfin.org/${encodeURIComponent(info.zfin)}`
        : `https://zfin.org/search?q=${q}&category=Gene+%2F+Transcript`,
    });
    links.push({
      label: "Ensembl",
      url: info?.ens
        ? `https://www.ensembl.org/Danio_rerio/Gene/Summary?g=${encodeURIComponent(info.ens)}`
        : `https://www.ensembl.org/Danio_rerio/Search/Results?q=${q}`,
    });
  } else if (slug === "fruitfly-gem") {
    links.push({
      label: info?.fb ? `FlyBase ${info.fb}` : "FlyBase",
      url: info?.fb
        ? `https://flybase.org/reports/${encodeURIComponent(info.fb)}`
        : `https://flybase.org/search/${q}`,
    });
    links.push({
      label: "Ensembl",
      url: info?.ens
        ? `https://www.ensembl.org/Drosophila_melanogaster/Gene/Summary?g=${encodeURIComponent(info.ens)}`
        : `https://www.ensembl.org/Drosophila_melanogaster/Search/Results?q=${q}`,
    });
  } else if (slug === "worm-gem") {
    links.push({
      label: info?.wb ? `WormBase ${info.wb}` : "WormBase",
      url: info?.wb
        ? `https://wormbase.org/species/c_elegans/gene/${encodeURIComponent(info.wb)}`
        : `https://wormbase.org/search/gene/${q}`,
    });
    links.push({
      label: "Ensembl",
      url: info?.ens
        ? `https://www.ensembl.org/Caenorhabditis_elegans/Gene/Summary?g=${encodeURIComponent(info.ens)}`
        : `https://www.ensembl.org/Caenorhabditis_elegans/Search/Results?q=${q}`,
    });
  } else if (slug === "yeast-gem") {
    links.push({
      label: info?.sgd ? `SGD ${info.sgd}` : "SGD",
      url: `https://www.yeastgenome.org/locus/${encodeURIComponent(info?.sgd || id || s)}`,
    });
  } else if (slug === "ecoli-gem") {
    links.push({
      label: "EcoCyc",
      url: info?.ecocyc
        ? `https://ecocyc.org/gene?orgid=ECOLI&id=${encodeURIComponent(info.ecocyc)}`
        : `https://ecocyc.org/ECOLI/search-query?type=GENE&gname=${q}`,
    });
    links.push({ label: "RegulonDB", url: `https://regulondb.ccg.unam.mx/search?term=${q}` });
  } else if (ENSEMBL_SPECIES[slug]) {
    links.push({ label: "Ensembl", url: `https://www.ensembl.org/${ENSEMBL_SPECIES[slug]}/Search/Results?q=${q}` });
  }

  // UniProt + NCBI Gene (universal across all 8 GEMs)
  const tax = TAX_ID[slug];
  links.push({
    label: info?.up ? `UniProt ${info.up}` : "UniProt",
    url: info?.up
      ? `https://www.uniprot.org/uniprotkb/${encodeURIComponent(info.up)}/entry`
      : `https://www.uniprot.org/uniprotkb?query=${encodeURIComponent(`gene_exact:${s}${tax ? ` AND organism_id:${tax}` : ""}`)}`,
  });
  links.push({
    label: "NCBI Gene",
    url: info?.eg
      ? `https://www.ncbi.nlm.nih.gov/gene/${encodeURIComponent(info.eg)}`
      : `https://www.ncbi.nlm.nih.gov/gene/?term=${encodeURIComponent(`${s}[sym]${tax ? ` AND txid${tax}[orgn]` : ""}`)}`,
  });

  return links;
}

/**
 * Format a GPR boolean rule ("(SDHA and SDHB) or SDHC") with clickable gene links.
 * Preserves logical operators ("and", "or") and parentheses cleanly.
 * @param off optional Set of gene symbols with no detected transcript: those get class "gpr-gene off"
 *            and a strike-through, so the rule itself shows which subunit is missing.
 */
export function formatGprHtml(gpr, esc, off = null) {
  if (!gpr) return "";
  return String(gpr).replace(/([()]|\band\b|\bor\b|\s+|[^\s()]+)/gi, (tok) => {
    if (/^\s+$/.test(tok)) return tok;
    if (tok === "(" || tok === ")") return `<span class="gpr-op">${tok}</span>`;
    if (/^(and|or)$/i.test(tok)) return `<span class="gpr-op">${tok.toLowerCase()}</span>`;
    const isOff = off?.has(tok);
    return `<span class="gpr-gene${isOff ? " off" : ""}" data-go="gene:${esc(tok)}">${esc(tok)}</span>`;
  });
}

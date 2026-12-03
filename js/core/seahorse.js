// Seahorse XF Analyzer (OCR / ECAR / PER) -> FBA exchange fluxes (mmol/gDW/h) and bioenergetic metrics.
//
// References:
//   - Mookerjee SA et al. (2015) J. Biol. Chem. 290:15129-15141 (ECAR -> PER & CO2 acidification factor CCF)
//   - Mookerjee SA et al. (2017) J. Biol. Chem. 292:7189-7207 (ATP production rates from OCR & glycoPER)
//
// Conventions:
//   - Positive FBA exchange rate = uptake (O2), negative = secretion (L-lactate), matching exodata.js.
//   - 1 pmol/min = 60e-9 mmol/h; dividing by well biomass in gDW gives mmol/gDW/h.
//   - Pure arithmetic: no solver, no DOM.

import { CELL_MASS_PG, PROTEIN_PER_GDW, toGdw } from "./exodata.js";

/** Standard Seahorse XF microchamber presets (Mookerjee et al. 2015; Agilent Glycolytic Rate Assay). */
export const SEAHORSE_PLATFORMS = {
  xfe96: { id: "xfe96", label: "XFe96 / XF Pro", volUl: 2.28, kVol: 1.60, bf: 2.4, ccf: 0.61 },
  xfe24: { id: "xfe24", label: "XFe24 / XF24",   volUl: 7.00, kVol: 1.19, bf: 2.4, ccf: 0.61 },
  xfp:   { id: "xfp",   label: "XFp (8-well)",   volUl: 2.28, kVol: 1.60, bf: 2.4, ccf: 0.61 },
};

/** Published-range example (HEK293 / HeLa in XF DMEM, 20,000 cells/well on XFe96). */
export const SEAHORSE_EXAMPLE = {
  platform: "xfe96",
  normUnit: "cells",
  normVal: 20000,
  cellMassPg: CELL_MASS_PG,
  basalOcr: 95,
  oligoOcr: 24,
  fccpOcr: 145,
  rotAaOcr: 14,
  acidMode: "ecar", // "ecar" | "per" | "glycoper"
  acidVal: 28,
  bf: 2.4,
  ccf: 0.61,
};

/**
 * Convert Seahorse XF measurements into FBA exchange rates (O2 uptake, L-lactate secretion)
 * and derived bioenergetic metrics.
 *
 * @param input {
 *   platform?: "xfe96"|"xfe24"|"xfp",
 *   normUnit: "cells"|"per10k"|"ugProtein",
 *   normVal: number,           // ignored when normUnit === "per10k" (uses 10000 cells)
 *   cellMassPg?: number,       // dry mass per cell in pg (default 300)
 *   basalOcr?: number,         // pmol O2 / min
 *   oligoOcr?: number,         // pmol O2 / min (optional)
 *   fccpOcr?: number,          // pmol O2 / min (optional)
 *   rotAaOcr?: number,         // pmol O2 / min (optional, non-mitochondrial)
 *   acidMode?: "ecar"|"per"|"glycoper",
 *   acidVal?: number,          // mpH/min (ecar) or pmol H+/min (per / glycoper)
 *   bf?: number,               // buffer factor (mmol H+/L/pH, default 2.4 for XF DMEM)
 *   ccf?: number,              // CO2 contribution factor (pmol H+ / pmol O2, default 0.61)
 *   poRatio?: number,          // effective P/O ratio for ATP-linked respiration (default 2.3)
 * }
 */
export function convertSeahorse(input) {
  const plat = SEAHORSE_PLATFORMS[input.platform] || SEAHORSE_PLATFORMS.xfe96;
  const cellMassPg = Number.isFinite(+input.cellMassPg) && +input.cellMassPg > 0 ? +input.cellMassPg : CELL_MASS_PG;
  const normUnit = input.normUnit || "cells";
  const normVal = normUnit === "per10k" ? 10000 : +input.normVal;
  const gdw = normUnit === "ugProtein"
    ? toGdw(normVal, "ugProtein", { proteinPerGdw: PROTEIN_PER_GDW })
    : toGdw(normVal, "cells", { gdwPerCell: cellMassPg * 1e-12 });

  const errors = [], warnings = [];
  if (!(gdw > 0)) errors.push("seahorse.err.biomass");

  const num = (x) => (x === "" || x === null || x === undefined ? NaN : +x);
  const basalOcr = num(input.basalOcr);
  const oligoOcr = num(input.oligoOcr);
  const fccpOcr = num(input.fccpOcr);
  const rotAaOcr = num(input.rotAaOcr);
  const acidMode = input.acidMode || "ecar";
  const acidVal = num(input.acidVal);
  const bf = Number.isFinite(num(input.bf)) && num(input.bf) > 0 ? num(input.bf) : plat.bf;
  const ccf = Number.isFinite(num(input.ccf)) && num(input.ccf) >= 0 ? num(input.ccf) : plat.ccf;
  const poRatio = Number.isFinite(num(input.poRatio)) && num(input.poRatio) > 0 ? num(input.poRatio) : 2.3;

  if (!Number.isFinite(basalOcr) && !Number.isFinite(acidVal)) errors.push("seahorse.err.empty");
  if (Number.isFinite(basalOcr) && basalOcr < 0) errors.push("seahorse.err.neg");
  if (Number.isFinite(acidVal) && acidVal < 0) errors.push("seahorse.err.neg");
  if (errors.length) return { ok: false, errors, warnings, rates: [], metrics: null };

  // pmol/min -> mmol/gDW/h
  const toFlux = (pmolMin) => (pmolMin * 60e-9) / gdw;

  const nonMito = Number.isFinite(rotAaOcr) ? Math.max(0, rotAaOcr) : 0;
  if (Number.isFinite(basalOcr) && !Number.isFinite(rotAaOcr)) warnings.push("seahorse.warn.noRot");

  const mitoOcr = Number.isFinite(basalOcr) ? Math.max(0, basalOcr - nonMito) : NaN;
  const o2Rate = Number.isFinite(mitoOcr) ? toFlux(mitoOcr) : NaN;

  // Derived respiratory metrics
  const atpLinkedOcr = Number.isFinite(basalOcr) && Number.isFinite(oligoOcr)
    ? Math.max(0, basalOcr - Math.max(oligoOcr, nonMito)) : NaN;
  const protonLeakOcr = Number.isFinite(oligoOcr) && Number.isFinite(rotAaOcr)
    ? Math.max(0, oligoOcr - nonMito) : NaN;
  const couplingEff = Number.isFinite(atpLinkedOcr) && mitoOcr > 1e-9
    ? Math.min(1, atpLinkedOcr / mitoOcr) : NaN;
  const maxOcr = Number.isFinite(fccpOcr) ? Math.max(0, fccpOcr - nonMito) : NaN;
  const spareOcr = Number.isFinite(maxOcr) && Number.isFinite(mitoOcr) ? Math.max(0, maxOcr - mitoOcr) : NaN;

  // Acidification -> glycoPER (pmol H+/min ≈ pmol L-lactate/min) -> L-lactate secretion flux (negative)
  let totalPer = NaN, mitoPer = NaN, glycoPer = NaN;
  if (Number.isFinite(acidVal)) {
    if (acidMode === "glycoper") {
      glycoPer = Math.max(0, acidVal);
      totalPer = glycoPer + (Number.isFinite(mitoOcr) ? ccf * mitoOcr : 0);
    } else {
      totalPer = acidMode === "ecar" ? acidVal * bf * plat.volUl * plat.kVol : acidVal;
      mitoPer = Number.isFinite(mitoOcr) ? ccf * mitoOcr : 0;
      if (mitoPer > totalPer && totalPer > 0) warnings.push("seahorse.warn.co2Dom");
      glycoPer = Math.max(0, totalPer - mitoPer);
    }
  }
  const lacRate = Number.isFinite(glycoPer) ? -toFlux(glycoPer) : NaN;

  // ATP production rate breakdown (mmol ATP / gDW / h; Mookerjee et al. 2017)
  // 2 O atoms per O2 molecule => J_ATP,ox = 2 * P/O * J_O2,ATP-linked
  const jAtpOx = Number.isFinite(atpLinkedOcr) ? 2 * poRatio * toFlux(atpLinkedOcr)
    : (Number.isFinite(o2Rate) ? 2 * poRatio * 0.8 * o2Rate : NaN);
  const jAtpGlyc = Number.isFinite(glycoPer) ? toFlux(glycoPer) : NaN;
  const glycAtpShare = Number.isFinite(jAtpOx) && Number.isFinite(jAtpGlyc) && (jAtpOx + jAtpGlyc) > 1e-9
    ? jAtpGlyc / (jAtpOx + jAtpGlyc) : NaN;

  const rates = [];
  if (Number.isFinite(o2Rate) && o2Rate > 0) {
    rates.push({ key: "O2", name: "O2", rate: o2Rate, pmolMin: mitoOcr });
  }
  if (Number.isFinite(lacRate) && Math.abs(lacRate) > 0) {
    rates.push({ key: "L-lactate", name: "L-lactate", rate: lacRate, pmolMin: glycoPer });
  }

  return {
    ok: true,
    errors,
    warnings,
    rates,
    metrics: {
      gdw,
      mitoOcr,
      o2Rate,
      atpLinkedOcr,
      atpLinkedRate: Number.isFinite(atpLinkedOcr) ? toFlux(atpLinkedOcr) : NaN,
      protonLeakOcr,
      protonLeakPct: Number.isFinite(protonLeakOcr) && mitoOcr > 1e-9 ? (100 * protonLeakOcr) / mitoOcr : NaN,
      couplingPct: Number.isFinite(couplingEff) ? 100 * couplingEff : NaN,
      maxOcr,
      maxO2Rate: Number.isFinite(maxOcr) ? toFlux(maxOcr) : NaN,
      spareOcr,
      sparePct: Number.isFinite(spareOcr) && mitoOcr > 1e-9 ? (100 * spareOcr) / mitoOcr : NaN,
      totalPer,
      mitoPer,
      glycoPer,
      lacRate,
      jAtpOx,
      jAtpGlyc,
      glycAtpSharePct: Number.isFinite(glycAtpShare) ? 100 * glycAtpShare : NaN,
      ecarToPerFactor: bf * plat.volUl * plat.kVol,
    },
  };
}

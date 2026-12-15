// Gene keys shared by every module that matches gene names across sources (regulons, RNA-seq tables, GPR rules,
// co-expression networks): lower case, Greek letters spelled out (the fly model writes Gycα99B, NCBI, FlyBase
// tables and COXPRESdb Gycalpha99B).  Pure ES module, zero DOM.
const GREEK = { α: "alpha", β: "beta", γ: "gamma", δ: "delta", ε: "epsilon", ζ: "zeta", η: "eta", θ: "theta", ι: "iota",
  κ: "kappa", λ: "lambda", μ: "mu", ν: "nu", ξ: "xi", ο: "omicron", π: "pi", ρ: "rho", σ: "sigma", τ: "tau", υ: "upsilon",
  φ: "phi", χ: "chi", ψ: "psi", ω: "omega" };
export const geneKey = (g) => String(g).trim().toLowerCase().replace(/[α-ω]/g, (c) => GREEK[c] || c);

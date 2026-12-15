// Pure session-state diffing and summary logic (zero DOM dependencies, testable in Node).
// Compares a captured session against the base model's defaults so the UI can show
// unambiguously what changed, what datasets are loaded, and what was left at default.

export const PROT_SELF_REF = "__self__";

const EPS = 1e-9;
const numEq = (a, b) => Math.abs((+a || 0) - (+b || 0)) <= EPS;

function tableRowCount(text) {
  if (!text || typeof text !== "string") return 0;
  let n = 0;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (l && !l.startsWith("#")) n++;
  }
  return Math.max(0, n - 1);
}

/**
 * Compare two medium component arrays ({ met, conc, conc0, vmax, km, unlimited, hold, label, fraction })
 * keyed by metabolite ID.
 */
export function diffMediumComponents(current = [], baseline = [], resolveName = (id) => id) {
  const curMap = new Map(current.map((c) => [c.met, c]));
  const baseMap = new Map(baseline.map((c) => [c.met, c]));
  const added = [];
  const removed = [];
  const modified = [];
  const tracers = [];
  let unchangedCount = 0;

  for (const c of current) {
    const name = resolveName(c.met);
    if (c.label?.length) {
      tracers.push({ met: c.met, name, atoms: c.label, fraction: c.fraction ?? 1 });
    }
    const b = baseMap.get(c.met);
    if (!b) {
      added.push({
        met: c.met, name,
        conc: +c.conc, vmax: +c.vmax, km: +c.km,
        unlimited: !!c.unlimited, hold: !!c.hold, forced: !!c.forced,
      });
      continue;
    }
    const sameUnlim = !!c.unlimited === !!b.unlimited;
    const sameHold = !!c.hold === !!b.hold;
    const sameForced = !!c.forced === !!b.forced;
    const sameConc = !!c.unlimited ? true : numEq(c.conc, b.conc);
    const sameVmax = numEq(c.vmax, b.vmax);
    const sameKm = numEq(c.km, b.km);
    if (sameUnlim && sameHold && sameForced && sameConc && sameVmax && sameKm) {
      unchangedCount++;
    } else {
      modified.push({
        met: c.met, name,
        conc: +c.conc, defaultConc: +b.conc,
        vmax: +c.vmax, defaultVmax: +b.vmax,
        km: +c.km, defaultKm: +b.km,
        unlimited: !!c.unlimited, defaultUnlimited: !!b.unlimited,
        hold: !!c.hold, defaultHold: !!b.hold,
        forced: !!c.forced, defaultForced: !!b.forced,
      });
    }
  }

  for (const b of baseline) {
    if (!curMap.has(b.met)) {
      removed.push({
        met: b.met, name: resolveName(b.met),
        defaultConc: +b.conc, defaultVmax: +b.vmax, defaultUnlimited: !!b.unlimited,
      });
    }
  }

  const changed = added.length > 0 || removed.length > 0 || modified.length > 0 || tracers.length > 0;
  return { total: current.length, added, removed, modified, tracers, unchangedCount, changed };
}

function buildResolvers(model, baseModel) {
  const M = model || baseModel;
  const metName = (id) => {
    if (!M?.mets) return id;
    const m = M.mets.find((x) => x.id === id) || baseModel?.mets?.find((x) => x.id === id);
    if (!m) return id;
    const base = (M.bases?.[m.b] || baseModel?.bases?.[m.b]);
    const nm = base?.n || id;
    const comp = M.comps?.[m.c] || baseModel?.comps?.[m.c];
    return comp ? `${nm} [${comp}]` : nm;
  };
  const rxnInfo = (id) => {
    if (!id) return { id: "", name: "" };
    const r = M?.rxns?.find((x) => x.id === id) || baseModel?.rxns?.find((x) => x.id === id);
    return { id, name: r?.n || id };
  };
  const geneLabel = (id) => {
    const g = M?.genes?.find((x) => x[0] === id || x[1] === id) || baseModel?.genes?.find((x) => x[0] === id || x[1] === id);
    return g ? (g[1] || g[0]) : id;
  };
  return { metName, rxnInfo, geneLabel };
}

function summarizeEditOp(op) {
  if (!op || typeof op !== "object") return { op: "edit", summary: "" };
  const k = op.op || op.type || "edit";
  if (op.id && op.name) return { op: k, summary: `${op.id} (${op.name})` };
  if (op.id) return { op: k, summary: op.id };
  if (op.rxn) return { op: k, summary: op.rxn };
  if (op.met) return { op: k, summary: op.met };
  return { op: k, summary: k };
}

/**
 * Produce a complete, deterministic summary of what differs from the base model's defaults,
 * what datasets are loaded, and what was left at default.
 */
export function summarizeSessionState({
  model,
  baseModel,
  slug = "",
  modelLabel = "",
  captured = {},
  defaults = {},
  edits = [],
  scenarios = [],
  compareWith = null,
  omicsLive = {},
  meta = null,
}) {
  const { metName, rxnInfo, geneLabel } = buildResolvers(model, baseModel);

  // 1. Model edits
  const editOps = (edits || []).map(summarizeEditOp);
  const editsItem = {
    id: "edits",
    changed: editOps.length > 0,
    tab: "sim",
    secId: "secEdits",
    dialog: null,
    diff: { count: editOps.length, ops: editOps },
  };

  // 2. Cell-type context
  const ctx = captured.context || {};
  const ctxLive = omicsLive.basalRna || null;
  const ctxActive = !!ctx.id;
  const ctxIsUser = !!(ctx.id && String(ctx.id).startsWith("user:"));
  const contextItem = {
    id: "context",
    changed: ctxActive,
    tab: "sim",
    secId: "secContext",
    dialog: null,
    diff: {
      id: ctx.id || null,
      name: ctxLive?.name || ctx.user?.name || ctx.id || null,
      isUser: ctxIsUser,
      mode: ctx.mode || "complex",
      info: ctxLive?.info || ctx.user?.info || null,
      nOff: ctxLive?.nOff ?? ctx.user?.nOff0 ?? null,
      nBlocked: ctxLive?.nBlocked ?? ctx.user?.nBlocked ?? null,
      nRescued: ctxLive?.nRescued ?? ctx.user?.rescued?.length ?? 0,
      rescuedRna: Array.isArray(ctx.rescued) ? ctx.rescued : [],
    },
  };

  // 3. Medium
  const med = captured.medium || {};
  const defMedId = defaults.mediumId || "default";
  const defMedName = defaults.mediumName || defMedId;
  const medId = med.id || defMedId;
  const medIsUser = String(medId).startsWith("user:");
  const medName = med.name || (medIsUser ? String(medId).slice(5) : medId);
  const medDiff = diffMediumComponents(med.components || [], defaults.mediumComponents || [], metName);
  const medChanged = medId !== defMedId || medDiff.changed;
  const mediumItem = {
    id: "medium",
    changed: medChanged,
    tab: "sim",
    secId: "secMedium",
    dialog: null,
    diff: {
      id: medId,
      name: medName,
      defaultId: defMedId,
      defaultName: defMedName,
      isUser: medIsUser,
      ...medDiff,
      all: (med.components || []).map((c) => ({
        met: c.met, name: metName(c.met),
        conc: +c.conc, vmax: +c.vmax, unlimited: !!c.unlimited, hold: !!c.hold, forced: !!c.forced,
      })),
    },
  };

  // 4. Measured exchange fluxes
  const meas = captured.measured || {};
  const defMeasSet = defaults.measuredSet || "nci60";
  const measSet = meas.set ?? defMeasSet;
  const defTol = defaults.measuredTol ?? 0.25;
  const defNgam = defaults.measuredNgam ?? 0;
  const measItems = (meas.items || []).map((x) => ({ met: x.met, name: metName(x.met), rate: +x.rate }));
  const bothNone = measSet === "none" && defMeasSet === "none" && !measItems.length;
  const measChanged = !bothNone && (measSet !== defMeasSet || !!meas.edited || !numEq(meas.tol ?? defTol, defTol) || !numEq(meas.ngam ?? defNgam, defNgam));
  const measuredItem = {
    id: "measured",
    changed: measChanged,
    tab: "sim",
    secId: "secMeasured",
    dialog: null,
    diff: {
      set: measSet,
      userName: meas.userName || null,
      defaultSet: defMeasSet,
      tol: meas.tol ?? defTol,
      defaultTol: defTol,
      ngam: meas.ngam ?? defNgam,
      defaultNgam: defNgam,
      edited: !!meas.edited,
      count: measItems.length,
      items: measItems,
    },
  };

  // 5. Objective
  const obj = captured.objective || {};
  const defObjId = defaults.objectiveRxnId || "";
  const curObjId = obj.reaction || defObjId;
  const curObj = rxnInfo(curObjId);
  const defObj = rxnInfo(defObjId);
  const maximize = obj.maximize !== false;
  const parsimonious = obj.parsimonious !== false;
  const secObj = obj.secondary ? {
    rxnId: obj.secondary.reaction,
    rxnName: rxnInfo(obj.secondary.reaction).name,
    maximize: obj.secondary.maximize !== false,
    keep: +obj.secondary.keep || 0,
  } : null;
  const objChanged = (!!defObjId && curObjId !== defObjId) || !maximize || !parsimonious || !!secObj;
  const objectiveItem = {
    id: "objective",
    changed: objChanged,
    tab: "sim",
    secId: "secObjective",
    dialog: null,
    diff: {
      rxnId: curObj.id,
      rxnName: curObj.name,
      defaultRxnId: defObj.id,
      defaultRxnName: defObj.name,
      maximize,
      parsimonious,
      secondary: secObj,
    },
  };

  // 6. Perturbations
  const perts = (captured.perturbations || []).map((p) => ({
    type: p.type,
    target: p.target,
    label: p.type === "gene" ? geneLabel(p.target) : rxnInfo(p.target).name,
    activity: +p.activity,
  }));
  const perturbationsItem = {
    id: "perturbations",
    changed: perts.length > 0,
    tab: "sim",
    secId: "secPerturb",
    dialog: null,
    diff: { count: perts.length, items: perts },
  };

  // 7. Pool prediction mode
  const defaultPoolMode = defaults.poolMode || "both";
  const poolMode = captured.pools?.mode || defaultPoolMode;
  const poolsItem = {
    id: "pools",
    changed: poolMode !== defaultPoolMode,
    tab: "sim",
    secId: "secPools",
    dialog: null,
    diff: { mode: poolMode },
  };

  // 8. Dynamic mode & events
  const mode = captured.mode === "dynamic" ? "dynamic" : "steady";
  const dyn = captured.dynamic || {};
  const hours = +dyn.hours || 24;
  const biomass = +dyn.biomass || 0.5;
  const pool = +dyn.pool || 0.5;
  const res = dyn.res || "std";
  const events = (captured.events || []).map((ev) => (
    ev.type === "medium"
      ? { t: +ev.t, type: "medium", label: ev.medium?.startsWith("user:") ? ev.medium.slice(5) : ev.medium }
      : { t: +ev.t, type: "add", met: ev.met, label: metName(ev.met), conc: +ev.conc }
  ));
  const dynParamsChanged = !numEq(hours, 24) || !numEq(biomass, 0.5) || !numEq(pool, 0.5) || res !== "std";
  const dynChanged = mode === "dynamic" || dynParamsChanged || events.length > 0;
  const dynamicItem = {
    id: "dynamic",
    changed: dynChanged,
    tab: "sim",
    secId: events.length > 0 && mode !== "dynamic" && !dynParamsChanged ? "secEvents" : "dynSection",
    dialog: null,
    diff: { mode, hours, biomass, pool, res, eventsCount: events.length, events },
  };

  // 9. Scenarios & comparison
  const scList = (scenarios || []).map((sc) => ({
    name: sc.name,
    summary: sc.summary || "",
    nEdits: sc.ops?.length ?? sc.model_edits?.length ?? 0,
  }));
  const scenariosItem = {
    id: "scenarios",
    changed: scList.length > 0 || !!compareWith,
    tab: "cmp",
    secId: "secCompare",
    dialog: null,
    diff: { count: scList.length, compareWith: compareWith || null, list: scList },
  };

  // 10. Exometabolomics
  const om = captured.omics || {};
  const exoCap = om.exo || null;
  const exoLive = omicsLive.exo || null;
  const exoLoaded = !!(exoCap?.table || exoLive?.nRates);
  const exoItem = {
    id: "exo",
    changed: exoLoaded,
    tab: "data",
    secId: "secExo",
    dialog: "exo",
    diff: {
      hasTable: !!exoCap?.table,
      nRows: tableRowCount(exoCap?.table),
      condition: exoLive?.condition || exoCap?.condition || "",
      nRates: exoLive?.nRates ?? 0,
      nMapped: exoLive?.nMapped ?? 0,
      nUnmapped: exoLive?.nUnmapped ?? 0,
      applied: !!(exoLive?.applied ?? exoCap?.applied),
      gdwPerCell: exoCap?.gdwPerCell || "",
      mu: exoCap?.mu || "",
    },
  };

  // 11. Intracellular metabolomics
  const mtbCap = om.mtb || null;
  const mtbLive = omicsLive.mtb || null;
  const mtbLoaded = !!(mtbCap?.table || mtbLive?.nMatched);
  const mtbItem = {
    id: "mtb",
    changed: mtbLoaded,
    tab: "data",
    secId: "secMtb",
    dialog: "mtb",
    diff: {
      hasTable: !!mtbCap?.table,
      nRows: tableRowCount(mtbCap?.table),
      mode: mtbLive?.mode || mtbCap?.mode || "matrix",
      nMatched: mtbLive?.nMatched ?? 0,
      nUnmapped: mtbLive?.nUnmapped ?? 0,
      overlay: !!(mtbLive?.overlay ?? mtbCap?.overlay),
      patternA: mtbCap?.patternA || "",
      patternB: mtbCap?.patternB || "",
      unit: (mtbCap?.mode === "abs" ? mtbCap?.absUnit : mtbCap?.matrixUnit) || "",
    },
  };

  // 12. RNA-seq (differential TF/regulon + basal user context if present)
  const rnaCap = om.rna || null;
  const rnaLive = omicsLive.rna || null;
  const rnaDiffLoaded = !!(rnaCap?.table || rnaLive?.nGenes);
  const rnaLoaded = rnaDiffLoaded || ctxIsUser;
  const rnaItem = {
    id: "rna",
    changed: rnaLoaded,
    tab: "data",
    secId: "secRna",
    dialog: rnaDiffLoaded ? "reg" : null,
    diff: {
      hasTable: !!rnaCap?.table,
      nRows: tableRowCount(rnaCap?.table),
      hasDiff: rnaDiffLoaded,
      hasBasal: ctxIsUser,
      basalName: ctxIsUser ? (ctxLive?.name || ctx.user?.name || "") : "",
      basalFile: ctxIsUser ? (ctxLive?.info?.file || ctx.user?.info?.file || "") : "",
      basalMatched: ctxIsUser ? (ctxLive?.info?.matched ?? ctx.user?.info?.matched ?? 0) : 0,
      nGenes: rnaLive?.nGenes ?? 0,
      nTfs: rnaLive?.nTfs ?? 0,
      overlay: !!(rnaLive?.overlay ?? rnaCap?.overlay),
      markedTf: rnaLive?.markedTf || rnaCap?.markedTf || null,
      fluxMethod: rnaCap?.fluxMethod || "",
      condA: rnaLive?.condA || rnaCap?.condA || "",
      condB: rnaLive?.condB || rnaCap?.condB || "",
    },
  };

  // 13. Proteomics & phosphoproteomics
  const protCap = om.prot || null;
  const protLive = omicsLive.prot || null;
  const protLoaded = !!(protCap?.diffTable || protCap?.basalTable || protCap?.phosphoTable || protLive?.nDiff || protLive?.nBasal || protLive?.nPhospho);
  const protItem = {
    id: "prot",
    changed: protLoaded,
    tab: "data",
    secId: "secProt",
    dialog: "prot",
    diff: {
      hasDiff: !!(protCap?.diffTable || protLive?.nDiff),
      hasBasal: !!(protCap?.basalTable || protLive?.nBasal),
      hasPhospho: !!(protCap?.phosphoTable || protLive?.nPhospho),
      nDiff: protLive?.nDiff ?? 0,
      nBasal: protLive?.nBasal ?? 0,
      nPhospho: protLive?.nPhospho ?? 0,
      nDiffRows: tableRowCount(protCap?.diffTable),
      nBasalRows: tableRowCount(protCap?.basalTable),
      nPhosphoRows: tableRowCount(protCap?.phosphoTable),
      nKnownSites: protLive?.nKnownSites ?? 0,
      capsApplied: !!(protLive?.capsApplied ?? protCap?.capsApplied),
      nCapped: protLive?.nCapped ?? 0,
      capsRef: protLive?.capsRef ?? protCap?.capsRef ?? null,
      capsMissing: !!protLive?.capsMissing,
    },
  };

  // 14. View options (only non-default entries)
  const vw = captured.view || null;
  const viewChanges = [];
  if (vw) {
    const check = (key, val, def) => {
      if (val !== undefined && val !== def) viewChanges.push({ key, value: val, def });
    };
    check("grouping", vw.grouping, defaults.grouping ?? "cell");
    check("filter", vw.filter, defaults.filter ?? "all");
    check("quantity", vw.quantity, defaults.quantity ?? "carbon");
    check("layer", vw.layer, defaults.layer ?? "flux");
    if (vw.cbEl && vw.cbEl !== "C") check("cbEl", vw.cbEl, "C");
    if (vw.cofTab && vw.cofTab !== "ATP") check("cofTab", vw.cofTab, "ATP");
  }
  const viewItem = {
    id: "view",
    changed: viewChanges.length > 0,
    tab: null,
    secId: null,
    dialog: null,
    diff: { changes: viewChanges },
  };

  const items = [
    editsItem, contextItem, mediumItem, measuredItem, objectiveItem,
    perturbationsItem, poolsItem, dynamicItem, scenariosItem,
    exoItem, mtbItem, rnaItem, protItem, viewItem,
  ];

  const modified = items.filter((x) => x.changed).length;
  const simModified = items.filter((x) => x.tab === "sim" && x.changed).length;
  const cmpModified = items.filter((x) => x.tab === "cmp" && x.changed).length;
  const dataLoaded = items.filter((x) => x.tab === "data" && x.changed).length;

  return {
    model: { slug, label: modelLabel || slug },
    meta: meta || null,
    counts: { modified, defaults: items.length - modified, total: items.length, simModified, cmpModified, dataLoaded },
    items,
  };
}

/**
 * Compare two captured scenario states (A -> B) across all 10 configuration & omics categories.
 * Pure, zero-DOM, Node-testable.
 */
export function diffScenarios({
  model,
  baseModel,
  labelA = "A",
  capturedA = {},
  editsA = [],
  objectiveValA = null,
  labelB = "B",
  capturedB = {},
  editsB = [],
  objectiveValB = null,
}) {
  const { metName, rxnInfo, geneLabel } = buildResolvers(model, baseModel);

  // 1. Model edits
  const opsA = editsA || [], opsB = editsB || [];
  const sigA = new Map(opsA.map((op) => [JSON.stringify(op), op]));
  const sigB = new Map(opsB.map((op) => [JSON.stringify(op), op]));
  const editsAdded = opsB.filter((op) => !sigA.has(JSON.stringify(op))).map(summarizeEditOp);
  const editsRemoved = opsA.filter((op) => !sigB.has(JSON.stringify(op))).map(summarizeEditOp);
  const editsItem = {
    id: "edits",
    changed: editsAdded.length > 0 || editsRemoved.length > 0,
    diff: { countA: opsA.length, countB: opsB.length, added: editsAdded, removed: editsRemoved },
  };

  // 2. Cell-type context
  const ctxA = capturedA.context || {}, ctxB = capturedB.context || {};
  const idA = ctxA.id || null, idB = ctxB.id || null;
  const modeA = ctxA.mode || "complex", modeB = ctxB.mode || "complex";
  const rescA = [...(ctxA.rescued || [])].sort(), rescB = [...(ctxB.rescued || [])].sort();
  const ctxChanged = idA !== idB || (idA && modeA !== modeB) || JSON.stringify(rescA) !== JSON.stringify(rescB);
  const contextItem = {
    id: "context",
    changed: !!ctxChanged,
    diff: {
      idA, nameA: ctxA.user?.name || idA || null, modeA, rescuedA: rescA,
      idB, nameB: ctxB.user?.name || idB || null, modeB, rescuedB: rescB,
    },
  };

  // 3. Culture medium
  const medA = capturedA.medium || {}, medB = capturedB.medium || {};
  const medIdA = medA.id || "default", medIdB = medB.id || "default";
  const medNameA = medA.name || (String(medIdA).startsWith("user:") ? String(medIdA).slice(5) : medIdA);
  const medNameB = medB.name || (String(medIdB).startsWith("user:") ? String(medIdB).slice(5) : medIdB);
  const medDiff = diffMediumComponents(medB.components || [], medA.components || [], metName);
  const mediumItem = {
    id: "medium",
    changed: medIdA !== medIdB || medDiff.changed,
    diff: { idA: medIdA, nameA: medNameA, idB: medIdB, nameB: medNameB, ...medDiff },
  };

  // 4. Measured exchange fluxes
  const measA = capturedA.measured || {}, measB = capturedB.measured || {};
  const mMapA = new Map((measA.items || []).map((x) => [x.met, +x.rate]));
  const mMapB = new Map((measB.items || []).map((x) => [x.met, +x.rate]));
  const mAdded = [], mRemoved = [], mMod = [];
  for (const [m, rB] of mMapB) {
    if (!mMapA.has(m)) mAdded.push({ met: m, name: metName(m), rate: rB });
    else if (!numEq(rB, mMapA.get(m))) mMod.push({ met: m, name: metName(m), rateA: mMapA.get(m), rateB: rB });
  }
  for (const [m, rA] of mMapA) {
    if (!mMapB.has(m)) mRemoved.push({ met: m, name: metName(m), rate: rA });
  }
  const setA = measA.set || "none", setB = measB.set || "none";
  const tolA = measA.tol ?? 0.25, tolB = measB.tol ?? 0.25;
  const ngamA = measA.ngam ?? 0, ngamB = measB.ngam ?? 0;
  const measChanged = setA !== setB || !numEq(tolA, tolB) || !numEq(ngamA, ngamB) || mAdded.length > 0 || mRemoved.length > 0 || mMod.length > 0;
  const measuredItem = {
    id: "measured",
    changed: measChanged,
    diff: {
      setA: measA.userName || setA, setB: measB.userName || setB,
      tolA, tolB, ngamA, ngamB,
      added: mAdded, removed: mRemoved, modified: mMod,
    },
  };

  // 5. Objective
  const objA = capturedA.objective || {}, objB = capturedB.objective || {};
  const rA = rxnInfo(objA.reaction || ""), rB = rxnInfo(objB.reaction || "");
  const maxA = objA.maximize !== false, maxB = objB.maximize !== false;
  const pfbaA = objA.parsimonious !== false, pfbaB = objB.parsimonious !== false;
  const secA = objA.secondary ? `${objA.secondary.reaction}:${objA.secondary.maximize !== false}:${+objA.secondary.keep || 0}` : "";
  const secB = objB.secondary ? `${objB.secondary.reaction}:${objB.secondary.maximize !== false}:${+objB.secondary.keep || 0}` : "";
  const objChanged = rA.id !== rB.id || maxA !== maxB || pfbaA !== pfbaB || secA !== secB;
  const objectiveItem = {
    id: "objective",
    changed: objChanged,
    diff: {
      rxnIdA: rA.id, rxnNameA: rA.name, maxA, pfbaA, secondaryA: objA.secondary || null, valA: objectiveValA,
      rxnIdB: rB.id, rxnNameB: rB.name, maxB, pfbaB, secondaryB: objB.secondary || null, valB: objectiveValB,
    },
  };

  // 6. Perturbations
  const pMapA = new Map((capturedA.perturbations || []).map((p) => [`${p.type}:${p.target}`, p]));
  const pMapB = new Map((capturedB.perturbations || []).map((p) => [`${p.type}:${p.target}`, p]));
  const pAdded = [], pRemoved = [], pMod = [];
  const pLbl = (p) => (p.type === "gene" ? geneLabel(p.target) : rxnInfo(p.target).name);
  for (const [k, pB] of pMapB) {
    const pA = pMapA.get(k);
    if (!pA) pAdded.push({ type: pB.type, target: pB.target, label: pLbl(pB), activityB: +pB.activity });
    else if (!numEq(pA.activity, pB.activity)) pMod.push({ type: pB.type, target: pB.target, label: pLbl(pB), activityA: +pA.activity, activityB: +pB.activity });
  }
  for (const [k, pA] of pMapA) {
    if (!pMapB.has(k)) pRemoved.push({ type: pA.type, target: pA.target, label: pLbl(pA), activityA: +pA.activity });
  }
  const perturbationsItem = {
    id: "perturbations",
    changed: pAdded.length > 0 || pRemoved.length > 0 || pMod.length > 0,
    diff: { added: pAdded, removed: pRemoved, modified: pMod },
  };

  // 7. Pool prediction mode
  const pmA = capturedA.pools?.mode || "both", pmB = capturedB.pools?.mode || "both";
  const poolsItem = {
    id: "pools",
    changed: pmA !== pmB,
    diff: { modeA: pmA, modeB: pmB },
  };

  // 8. Dynamic simulation & events
  const dModeA = capturedA.mode === "dynamic" ? "dynamic" : "steady";
  const dModeB = capturedB.mode === "dynamic" ? "dynamic" : "steady";
  const dynA = capturedA.dynamic || {}, dynB = capturedB.dynamic || {};
  const evA = capturedA.events || [], evB = capturedB.events || [];
  const dynChanged = dModeA !== dModeB
    || !numEq(dynA.hours || 24, dynB.hours || 24)
    || !numEq(dynA.biomass || 0.5, dynB.biomass || 0.5)
    || !numEq(dynA.pool || 0.5, dynB.pool || 0.5)
    || (dynA.res || "std") !== (dynB.res || "std")
    || JSON.stringify(evA) !== JSON.stringify(evB);
  const dynamicItem = {
    id: "dynamic",
    changed: dynChanged,
    diff: {
      modeA: dModeA, modeB: dModeB,
      hoursA: +dynA.hours || 24, hoursB: +dynB.hours || 24,
      biomassA: +dynA.biomass || 0.5, biomassB: +dynB.biomass || 0.5,
      poolA: +dynA.pool || 0.5, poolB: +dynB.pool || 0.5,
      resA: dynA.res || "std", resB: dynB.res || "std",
      eventsCountA: evA.length, eventsCountB: evB.length,
    },
  };

  // 9. Omics datasets (exo, mtb, rna, prot)
  const omA = capturedA.omics || {}, omB = capturedB.omics || {};
  const normCapsRef = (o) => (!o?.capsApplied ? "" : (o.capsRef || PROT_SELF_REF));
  const describeOmic = (key, o) => {
    if (!o) return "";
    if (key === "exo") return o.table ? `${o.condition || "table"} (${tableRowCount(o.table)} rows${o.applied ? ", applied" : ""})` : "";
    if (key === "mtb") return o.table ? `${o.mode || "matrix"} (${tableRowCount(o.table)} rows)` : "";
    if (key === "rna") return o.table ? `${tableRowCount(o.table)} rows${o.condA && o.condB ? ` (${o.condA} → ${o.condB})` : ""}` : "";
    if (key === "prot") {
      const p = [];
      if (o.diffTable) p.push(`diff ${tableRowCount(o.diffTable)}`);
      if (o.basalTable) p.push(`basal ${tableRowCount(o.basalTable)}`);
      if (o.phosphoTable) p.push(`phospho ${tableRowCount(o.phosphoTable)}`);
      if (o.capsApplied) {
        const ref = normCapsRef(o);
        p.push(ref === PROT_SELF_REF ? "caps (self)" : `caps (× ${ref})`);
      }
      return p.join(" · ");
    }
    return "";
  };
  const omicSig = (key, o) => {
    if (!o) return "";
    if (key === "prot") return `${o.diffTable || ""}|${o.basalTable || ""}|${o.phosphoTable || ""}|${!!o.capsApplied}|${normCapsRef(o)}`;
    return `${o.table || ""}|${o.mode || ""}|${o.condition || ""}|${!!o.applied}`;
  };
  const omicsEntries = [];
  for (const key of ["exo", "mtb", "rna", "prot"]) {
    const dA = describeOmic(key, omA[key]), dB = describeOmic(key, omB[key]);
    const sA = omicSig(key, omA[key]), sB = omicSig(key, omB[key]);
    if (sA === sB) continue;
    const status = !dA && dB ? "added" : dA && !dB ? "removed" : "changed";
    omicsEntries.push({ key, status, detailA: dA || "—", detailB: dB || "—" });
  }
  const omicsItem = {
    id: "omics",
    changed: omicsEntries.length > 0,
    diff: { entries: omicsEntries },
  };

  // 10. Map & view options
  const vwA = capturedA.view || {}, vwB = capturedB.view || {};
  const viewChanges = [];
  for (const key of ["grouping", "filter", "quantity", "layer", "cbEl", "cofTab"]) {
    const a = vwA[key], b = vwB[key];
    if (a !== undefined && b !== undefined && a !== b) viewChanges.push({ key, valA: a, valB: b });
  }
  const viewItem = {
    id: "view",
    changed: viewChanges.length > 0,
    diff: { changes: viewChanges },
  };

  const items = [
    editsItem, contextItem, mediumItem, measuredItem, objectiveItem,
    perturbationsItem, poolsItem, dynamicItem, omicsItem, viewItem,
  ];
  const different = items.filter((x) => x.changed).length;
  return {
    labelA,
    labelB,
    objectiveValA,
    objectiveValB,
    counts: { different, identical: items.length - different, total: items.length },
    items,
  };
}

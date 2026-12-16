// MetfluxLive — application shell: state, panels, navigation and simulation control.
import { Simulator, timeGrid, TIME_RES } from "./sim.js";
import { RESULTS } from "./core/rescache.js";
import { MEDIA, MEDIA_GROUPS, mediaGroupForSlug, presetMedium, exportMedium, importMedium, uptakeCapacity, kineticsFor } from "./core/medium.js";
import { MEASURED_SETS, DEFAULT_TOL, measuredPreset, measuredNgam, measuredSetsFor } from "./core/measured.js";
import { parseExoTable, groupForRates, ratesFromReplicates, growthRate, toGdw, CELL_MASS_PG } from "./core/exodata.js";
import { SEAHORSE_EXAMPLE, convertSeahorse } from "./core/seahorse.js";
import { fitBounds, exchangeBalance } from "./core/fitexchange.js";
import { carbonBudget } from "./core/carbonbudget.js";
import { buildMetIndex, resolveMetabolite, suggestMetabolites } from "./core/metnames.js";
import { DEMOS, DEMO_CATEGORIES, demoById, runDemo } from "./ui/demos.js";
import { parseWideTable, splitByPattern, contrast, normaliseByMedian, metaboliteNetwork, observability,
  bottlenecks, pathwayShifts, ratioChanges, permutationNull, deltaDeltaG, physiologicalSensors, thermoFluxCoherence,
  detectMetabolomicsFormat, parseDiffMetTable, parseAbsoluteMetTable, concMapsFromSplit, absoluteSensors, absoluteThermoCoherence, compareAbsoluteWithMdf } from "./core/metcontrast.js";
import { parseRnaDiffTable, inferRegulatorsMultiOmic, jointFluxTest, regulonRoutes, buildRegulonIndex, regulatorsOfReaction, regulonReactions, regulatorsOfGene, summarizeRnaOnModel, computeMultiOmicDiscrepancies,
  PROCESS_KEYS, rankRegulatorsByProcess, tfProcessProfile, metaboliteRegulators, pathwayRegulators, activeTfsForReaction,
  buildTfCounterfactualPerturbation, evaluateCounterfactualEffect, predictTestableMetabolites,
  detectContextRnaConflicts, compareRnaMetabolitePredictions, gprGeneWeights } from "./core/reginfer.js";
import { gprActivity, gprBlockReason, gprGenes } from "./core/gpr.js";
import { loadContexts, offGenes, blockedReactions, offGenesOf, ContextIndex, taskName, geneOffCounts, isMitoGene } from "./core/contexts.js";
import { ModelIndex, fmtFlux, fmtTime, escapeHtml as esc } from "./modelindex.js";
import { MapView, compColor, setCompAliases, enrichColor, deltaColor, energyColor, setMapTheme, revColor, regColors, layerColors, nodeStyle, nodeShapeSvg } from "./ui/mapview.js";
import { MAP_LAYERS, buildPoolLayerData, buildRnaPoolsLayerData, buildMultiomicsLayerData, buildThermoCohLayerData, buildCoexprLayerData } from "./core/maplayers.js";
import { decodeCoexpression, loadCoexpression, renameLociToSymbols, reactionPressure, pressureCandidates, tfActivityFromTable, coregulatedReactions, seedFromReaction, seedFromGenes, geneNeighbourhood, forceLayout, geneKey, moduleScores } from "./core/coexprop.js";
import { fluxChange, FLUX_EPS } from "./core/change.js";
import { loadLook, applyLook, openLookDialog } from "./ui/look.js";
import { OBJECTIVES, OBJECTIVE_GROUPS, objectiveIndex, isGrowthRxn } from "./core/objectives.js";
import { SearchIndex, attachSearch } from "./ui/search.js";
import { renderMolecule, tracerName } from "./ui/molecule.js";
import { buildCellLayout } from "./celllayout.js";
import { metDepths, cascadeGlobal, cascadeSub } from "./cascade.js";
import { IsotopologueSampler, naturalMid, withNaturalAbundance } from "./core/isotopologues.js";
import { DATASETS, buildResults } from "./export/results.js";
import { exportMapSvg } from "./export/mapsvg.js";
import { makeZip, readStoredZip } from "./export/zip.js";
import { t, initLang, setLang, getLang, docsLang, applyDom, LANGS } from "./i18n.js";
import { applyEdits, editedLayout, editsFile, readEditsFile, modelLookups, EDIT_FORMAT } from "./core/edits.js";
import { createEditor } from "./ui/editor.js";
import { createCompare } from "./ui/compare.js";
import { createTimePlot } from "./ui/timeplot.js";
import { renderCtxTable, renderTablePreview, CTT_CSS } from "./ui/ctxtable.js";
import { startTour, TOUR_STEPS, TOUR_STEPS_MOBILE } from "./ui/tour.js";
import { createDirector } from "./ui/director.js";
import { initMobile, isMobile, showSheet, hideSheet } from "./ui/mobile.js";
import { createDesign } from "./ui/design.js";
import { loadTracers, tracerLabel } from "./core/tracerlib.js";
import { QUANTITIES, ATOM_Q, COFACTOR_Q, REDOX_PAIRS, carrierBases, excludedPools, carrierShare, transferableAtoms, cofactorWeights, groupEnergy, dgRunning } from "./core/flows.js";
import { buildMembraneFamilies, compsUsedBySubsystem, subsystemFamily, buildEtcScene, buildMembraneScene } from "./scenes/membrane.js";
import { buildRegulonScene, buildFocusScene } from "./scenes/regulon.js";
import { findMetabolicPaths, suggestElementForBase } from "./core/pathfind.js";
import { buildPathQueryScene } from "./scenes/pathquery.js";
import { analyzeFluxRerouting, perturbationSeedRxns } from "./core/reroute.js";
import { buildRerouteScene } from "./scenes/reroute.js";
import { buildBaseChem, computePathwayMetabAxis, computeAllPathwayAxes, bowtieGlobal, doubleAxisGlobal } from "./core/metabaxis.js";
import { RXN_TAGS, classifyReaction, buildReactionTagIndex } from "./core/rxntags.js";
import { pathwayExternalLinks } from "./core/pathwaylinks.js";
import { geneExternalLinks, formatGprHtml } from "./core/genelinks.js";
import { summarizeSessionState, diffScenarios, PROT_SELF_REF } from "./core/session.js";
import { parseProteomicsTable, projectProteomicsToReactions, findProteomicsRescues, buildProteomicsFluxCaps, annotatePhosphosites, parsePhosphoSitePlus, classifyBottlenecksMultiLayer, compareRnaAndProteomics } from "./core/proteomics.js";

const SESSION_FORMAT = "metfluxlive-session";

const $ = (id) => document.getElementById(id);
const S = {
  slug: null, model: null, structures: null, layout: null, index: null, search: null, sim: null,
  context: { id: null, mode: "complex" }, ctxData: null, ctxBlock: null, ctxIndex: null, ctxRescuedRna: new Set(), // cell-type context (genes off)
  supplies: [], perturb: [], events: [], measured: { set: "nci60", tol: DEFAULT_TOL, items: [], ngam: 0, edited: false }, cfg: { objective: 0, maximize: true, parsimonious: true },
  mode: "steady", result: null, frameIdx: 0, stale: false,
  poolMode: "both", poolPred: null, poolBusy: false, poolSeq: 0, // MOMA-slack / MDF accumulation-depletion predictor
  auto: { steady: true, dynamic: false }, // re-run automatically after a change, per mode
  grouping: "cell", filter: "all", cmpView: "b", quantity: "carbon", layer: "flux", layerData: null, // lines quantity + active map visualization layer
  view: { kind: "global", ss: -1 }, sel: null, detFold: new Set(), runSeq: 0, playing: null,
  scenes: {}, subScenes: new Map(), cell: undefined, statusFn: null,
  base: null, edits: [], edited: null, editMode: false, // model editor: published model + edit operations
  scenarios: [], compare: null, // comparison mode: saved scenarios, id of the one compared with
};
const PQ = {
  fromBase: -1, fromComp: null, toBase: -1, toComp: null,
  mode: "all", element: "any", noTransport: false,
  allowCurrency: false, allowDeoxy: false, allowMacro: false,
  maxPaths: 6, maxSteps: 14, showCo: false,
  avoidBases: [], avoidRxns: [],
  result: null, pathNodeSets: [], expanded: new Set([0]),
};
const rxnTagIndex = () => (S.model ? (S.rxnTags || (S.rxnTags = buildReactionTagIndex(S.model))) : null);
const RTAG_GROUP = new Map(RXN_TAGS.map((x) => [x.id, x.group]));
const RTAG_UI = { activeOnly: false, filter: "" };
let map, editor, compare, tplot;
const director = createDirector();
window.__metfluxDirector = director; // __metfluxDirector.log in the console: what the walkthrough pointer did
const metIdCache = new WeakMap(); // model -> Map(met id -> index), for the time-course plotter
const small = (s) => ` <small style="color:var(--muted);font-weight:400">${s}</small>`;
// dG'm (kJ/mol, low end of the estimate) above which a direction is impossible in any cell
const IMPOSSIBLE_DG = 100;

// ------------------------------------------------------------------ boot ----
async function boot() {
  initLang();
  const ls = $("langSel");
  for (const [code] of LANGS) ls.add(new Option(code.toUpperCase(), code));
  ls.value = getLang();
  bindFolds(); bindResizers();
  applyDom(); initMobile({ onLayout: () => fitHeader() }); fitHeader();
  let fitTimer = null;
  window.addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitHeader, 120); });
  $("docsBtn").href = "docs.html?lang=" + docsLang();
  document.querySelectorAll("a[data-docs]").forEach((a) => { a.href = `docs.html?lang=${docsLang()}#${docsLang()}-${a.dataset.docs}`; });
  // "metflux.view2" replaces "metflux.view" (v1.3), so first-time & updated visitors see the redesigned cell view by default
  try { const g = localStorage.getItem("metflux.view2"); if (g === "cell" || g === "pathway" || g === "cascade" || g === "bowtie" || g === "double") S.grouping = g; } catch { /* storage unavailable */ }
  try { const a = JSON.parse(localStorage.getItem("metflux.auto") || "null"); if (a) S.auto = { steady: a.steady !== false, dynamic: !!a.dynamic }; } catch { /* storage unavailable */ }
  setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark", false);
  try {
    const q = localStorage.getItem("metflux.quantity");
    if (q === "dg") { S.quantity = "carbon"; S.layer = "dg"; }
    else if (QUANTITIES.includes(q)) S.quantity = q;
  } catch { /* storage unavailable */ }
  window.__metflux = { S, RESULTS, get map() { return map; }, frame: () => frame(), mid: (m, f = frame()) => sampler(f).mid(m, 4000, 4000) }; // for diagnostics and automated tests (tools/build_demo_cache.mjs)
  map = new MapView($("map"), { onSelect: onMapSelect, onOpen: onMapOpen, onHover: onMapHover, onContext: openCtxMenu, onNav: navGo });
  editor = createEditor({ S, setEdits, gotoReaction, gotoMet, refreshDetails: renderDetails });
  compare = createCompare({
    S, capture, opsKey, statusWhy, load: (sc) => loadScenario(sc), show: showScenario,
    redraw: () => { applyFrame(); renderDetails(); refreshSidebarBadges(); if (S.poolMode !== "none") runPoolPred(); tplot?.render(); },
    onScenarioRemoved: (sc) => {
      const hit = PROT.capsRef === sc.name;
      if (PROT.diff || PROT.basal || PROT.phospho) protRender();
      refreshSidebarBadges();
      if (hit && PROT.capsApplied) {
        changed();
        setStatus(() => t("prot.capsRefGoneHint", { name: sc.name }), true);
      }
    },
    mediumName, frame,
  });
  tplot = createTimePlot({
    S, esc, fmtFlux, fmtTime, isGrowthRxn, compName,
    rxnIdx: (id) => S.index?.rxnIndex?.get(id),
    metIdx: (id) => { let L = metIdCache.get(S.model); if (!L) metIdCache.set(S.model, (L = modelLookups(S.model).met)); return L.get(id); },
    turnover: frameTurnover,
    // the compared scenario, when it is a dynamic run of the same model: its curves are drawn dashed. With other model
    // edits its reactions and metabolites are looked up by ID in its own model (absent ones are simply not drawn).
    compareRun: () => {
      const sc = S.compare ? S.scenarios.find((x) => x.id === S.compare && x.ctx.slug === S.slug) : null;
      if (!sc || !sc.result || sc.result.frames.length < 2) return null;
      const end = compare.runEnd(sc);
      if (sc.opsKey === opsKey()) return { name: sc.name, frames: sc.result.frames, end };
      const c = sc.ctx, L = modelLookups(c.model);
      return { name: sc.name, frames: sc.result.frames, end, differs: true, model: c.model,
        rxnIdx: (id) => c.index.rxnIndex.get(id), metIdx: (id) => L.met.get(id),
        turnover: (f) => f.turnover || (f.turnover = c.index.turnover(f.v)) };
    },
    // where the run on screen stops, if it stopped before its horizon
    shownEnd: () => { const F = S.result?.frames, k = F ? compare.lastOk(F) : -1; return F && F.length > 1 && k < F.length - 1 ? { t: F[Math.max(0, k)].t, stopT: F[F.length - 1].t } : null; },
    shownName: () => S.scenarios.find((x) => x.id === S.shown)?.name ?? t("cmp.now"),
    onSeek: (k) => { stopPlay(); S.frameIdx = k; $("timeSlider").value = k; applyFrame(); renderDetails(); schedulePoolPred(); },
    gotoRxn: (j) => gotoReaction(j),
    gotoMet: (m) => gotoMet(m),
    onChange: () => renderDetails(),
  });
  bindUi();
  syncModeUi();
  editor.bind();
  let models;
  try {
    models = await (await fetch("data/models.json")).json();
    S.models = models;
  } catch {
    $("loadingText").textContent = t("load.missing");
    return;
  }
  const sel = $("modelSelect");
  for (const m of models) sel.add(new Option(`${m.name} ${m.version}`, m.slug));
  let wanted = models[0].slug;
  try { const saved = localStorage.getItem("metflux.model"); if (models.some((m) => m.slug === saved)) wanted = saved; } catch { /* storage unavailable */ }
  const urlModel = new URLSearchParams(location.search).get("model"); // links from the cell-type catalogue
  if (models.some((m) => m.slug === urlModel)) wanted = urlModel;
  sel.value = wanted;
  const url = new URLSearchParams(location.search), vs = url.get("vs"), ctxA = url.get("context");
  await loadModel(wanted, { noRun: !!vs });
  if (vs) await compareContexts(ctxA, vs);
  // first visit in this browser: open the walkthrough once (closing it early also counts)
  let seen = true;
  try { seen = !!localStorage.getItem("metflux.tourSeen"); if (!seen) localStorage.setItem("metflux.tourSeen", "1"); } catch { /* no storage: never auto-open */ }
  if (!seen && !ctxA) tour();
}

/** Switch the left-panel task tab ("sim" | "cmp" | "data"). */
function setTask(task) {
  const left = $("left");
  if (!left || !["sim", "cmp", "data"].includes(task)) return;
  left.dataset.task = task;
  document.querySelectorAll("#taskTabs button[data-task]").forEach((b) => {
    const on = b.dataset.task === task;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", String(on));
  });
  left.scrollTop = 0;
}

/** The walkthrough of the layout on screen (desktop or phone). */
function tour() {
  if (isMobile()) startTour(TOUR_STEPS_MOBILE, { sheet: (s) => (s ? showSheet(s, s === "mMore") : hideSheet()), task: setTask });
  else startTour(TOUR_STEPS, { task: setTask });
}

async function loadModel(slug, opts = {}) {
  const loading = $("loading");
  loading.classList.remove("done");
  $("loadingText").textContent = t("load.model");
  const get = async (f) => {
    const r = await fetch(`data/${slug}/${f}`);
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return r.json();
  };
  try {
    const optional = (f) => fetch(`data/${slug}/${f}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [model, structures, atommaps, layout, thermo, geneInfo, ctxData] = await Promise.all([get("model.json"), get("structures.json"), get("atommaps.json"), get("layout.json"), optional("thermo.json"), optional("gene_info.json"), loadContexts(slug)]);
    model.meta = { ...model.meta, slug };
    Object.assign(S, { slug, base: { model, structures, atommaps, layout, thermo, geneInfo: geneInfo?.genes || null }, result: null, sel: null, frameIdx: 0 });
    S._membFam = S._ssComps = null;   // these index subsystems of the model being replaced
    S.ctxData = ctxData || { meta: {}, taskNames: [], contexts: [], byId: new Map() };
    mergeUserContexts(slug);
    S.context = storedContext(slug);
    const urlCtx = new URLSearchParams(location.search).get("context");
    if (urlCtx && ctxData?.byId.has(urlCtx)) {
      S.context = { id: urlCtx, mode: S.context.mode };
      try { localStorage.setItem("metflux.context." + slug, JSON.stringify(S.context)); } catch { /* ignore */ }
      history.replaceState(null, "", location.pathname);
    }
    S.edits = opts.edits ?? storedEdits(slug);
    $("loadingText").textContent = t("load.solver");
    exoClear(false);
    mtbClear(false);
    regClear(false);
    protClear(false);
    pqReset();
    REG.data = null; REG.index = null; REG.slug = null;   // the cached file belongs to the previous model
    updateRegButton();
    rebuildModel();
    S.supplies = []; S.events = [];
    loadMedium(storedMediumId(), false);
    S.perturb = []; S.events = [];
    loadMeasured(storedMeasuredId(), false);
    S.cfg = { objective: Math.max(0, S.index.biomassRxn), maximize: true, parsimonious: true };
    S.scenes = {}; S.subScenes = new Map(); S.cell = undefined; S.depth = null; S.baseChem = null; S.axisCache = null;
    setCompAliases(S.index.compRole, S.index.membraneOf);
    try { localStorage.setItem("metflux.model", slug); } catch { /* ignore */ }
    // Keep the picker in step. When the change came from the picker the browser has already moved it, but a
    // programmatic load -- a worked example switching organism, a restored session -- leaves it naming the
    // model that is no longer loaded.
    $("modelSelect").value = slug;
    $("groupSel").querySelector('[value="cell"]').disabled = !cellLayout();
    if (!cellLayout() && S.grouping === "cell") S.grouping = "pathway";
    $("groupSel").value = S.grouping;
    renderContext(); renderSupplies(); renderMeasured(); renderPerturb(); renderEvents(); renderObjective(); renderSecondary(); openGlobal(); renderDetails();
    editor.render(); compare.render(); refreshSidebarBadges();
    loading.classList.add("done");
    navReset();
    if (!opts.noRun) run();
  } catch (err) {
    console.error(err);
    $("loadingText").textContent = t("load.error", { msg: err.message });
  }
}

// ------------------------------------------------------------ model edits ----
function storedEdits(slug) {
  try { const o = JSON.parse(localStorage.getItem("metflux.edits." + slug) || "null"); return o ? readEditsFile(o).ops : []; } catch { return []; }
}
function storeEdits() {
  try {
    if (S.edits.length) localStorage.setItem("metflux.edits." + S.slug, JSON.stringify(editsFile(S.base.model, S.edits)));
    else localStorage.removeItem("metflux.edits." + S.slug);
  } catch { setStatus(() => t("ed.storageError"), true); }
}
const opsKey = () => JSON.stringify(S.edits);

/** Published model + edit operations -> the model every view and the simulator work on. */
function rebuildModel() {
  const B = S.base, E = S.edits.length ? applyEdits(B, S.edits) : null;
  S.edited = E;
  S.model = E ? E.model : B.model;
  S.structures = E ? E.structures : B.structures;
  S.atommaps = E ? E.atommaps : B.atommaps;
  S.layout = E ? editedLayout(B.layout, S.model) : B.layout;
  S.index = new ModelIndex(S.model, S.layout);
  // what the lines can carry: carriers (recycled moieties), pools left out per element, cofactor weights, dG'm
  const carriers = carrierBases(S.model, S.index.currency);
  const th = B.thermo?.rxns || {};
  S.flowData = {
    carriers, excl: { C: excludedPools(S.model, S.index.currency, carriers, "C"), N: excludedPools(S.model, S.index.currency, carriers, "N") },
    cof: {}, noSkip: new Uint8Array(S.model.bases.length),
    // reactions added by an edit have no dG'm (their conditions and identifiers were not computed)
    dG: Float64Array.from(S.model.rxns, (r) => (!r.user && th[r.id] ? th[r.id][0] : NaN)),
    dGsd: Float64Array.from(S.model.rxns, (r) => (!r.user && th[r.id] ? th[r.id][1] : NaN)),
    hasDG: !!B.thermo,
  };
  S.rxnTags = null;
  S.search = new SearchIndex(S.model, S.index, rxnTagIndex());
  S.sim?.dispose();
  S.sim = new Simulator(S.model, S.structures, S.atommaps);
  computeContextBlock();
  S.scenes = {}; S.subScenes = new Map(); S.cell = undefined; S.depth = null; S.depthKey = null; S.baseChem = null; S.axisCache = null;
  S.result = null;
  MTB.net = null; MTB.index = null;
  if (typeof CX !== "undefined") { CX.rows = null; CX.byRxn = null; CX.coreg = null; CX.cand = null; CX.sym = null; }
  protReprojectForModel();
  renderEditBadge();
}

function renderEditBadge() {
  const n = S.edits.length, bad = S.edited ? S.edited.results.filter((r) => !r.ok).length : 0;
  $("editBadge").hidden = !n;
  $("editBadge").innerHTML = t("ed.badge", { n }) + (bad ? ` <b class="err">${t("ed.badgeErr", { n: bad })}</b>` : "");
}

/** Replace the edit list: rebuild the model and carry every setting over by id. */
function setEdits(ops, focusRxn = null) {
  const snap = capture(), view = S.view, sel = S.sel;
  S.edits = ops;
  storeEdits();
  rebuildModel();
  const lost = applySettings(snap);
  editor.render(); compare.attach(); compare.render();
  $("groupSel").querySelector('[value="cell"]').disabled = !cellLayout();
  if (view.kind === "sub" && S.layout.subs[view.ss]) openSubsystem(view.ss, true); else openGlobal();
  const okSel = sel && ((sel.type === "rxn" && S.model.rxns[sel.rxn] && !S.model.rxns[sel.rxn].removed) || (sel.type === "met" && S.model.mets[sel.met] && !S.model.mets[sel.met].removed) || sel.type === "sub" || sel.type === "gene");
  S.sel = okSel ? sel : null;
  renderDetails();
  run().then(() => {
    if (focusRxn) { const j = modelLookups(S.model).rxn.get(focusRxn); if (j !== undefined) gotoReaction(j); }
    if (lost) { const prev = S.statusFn; setStatus(() => prev() + " " + t("imp.lost", { n: lost })); }
  });
}

// ------------------------------------------------ settings by id (sessions) ----
const labelIdx = (label) => (label ? Array.from(label, (x, a) => (x > 0 ? a : -1)).filter((a) => a >= 0) : null);

/** Everything that defines the current situation, with ids instead of indices (portable across edits and sessions). */
function capture() {
  const M = S.model, mid = (m) => M.mets[m].id;
  const savedMedium = (id) => (id.startsWith(USER) ? userMedia()[id.slice(USER.length)] || null : null);
  return {
    mode: S.mode,
    medium: {
      id: S.mediumId, name: mediumName(S.mediumId), saved: savedMedium(S.mediumId),
      components: S.supplies.map((it) => ({ met: mid(it.met), conc: it.conc, conc0: it.conc0, vmax: it.vmax, km: it.km, unlimited: !!it.unlimited, hold: !!it.hold, forced: !!it.forced, label: labelIdx(it.label), fraction: it.fraction ?? 1 })),
    },
    measured: {
      set: S.measured.set, tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace,
      userName: S.measured.userName || null, edited: S.measured.edited,
      items: S.measured.items.map((x) => ({ met: mid(x.met), rate: x.rate })),
    },
    context: {
      id: S.context.id, mode: S.context.mode,
      user: S.context.id?.startsWith("user:") ? currentContext() : undefined,
      rescued: [...(S.ctxRescuedRna || [])],
    },
    perturbations: S.perturb.map((p) => ({ type: p.type, target: p.type === "gene" ? p.ref : M.rxns[p.ref].id, activity: p.a })),
    objective: { reaction: M.rxns[S.cfg.objective].id, maximize: S.cfg.maximize, parsimonious: S.cfg.parsimonious,
      secondary: S.cfg.secondary ? { reaction: M.rxns[S.cfg.secondary.rxn].id, maximize: S.cfg.secondary.maximize !== false, keep: S.cfg.secondary.frac } : null },
    pools: { mode: S.poolMode || "both" },
    dynamic: { hours: +$("dynHours").value || 24, biomass: +$("dynBiomass").value || 0.5, pool: +$("dynPool").value || 0.5, res: $("dynRes").value },
    // The omics the Interpret tab holds. The RAW tables are saved rather than the computed results: they are
    // text, they compress, and they let the analysis be recomputed -- which is what makes a saved session
    // reproducible instead of merely restorable. The hand mapping travels with them, since without it the
    // same table resolves differently on another machine.
    omics: {
      exo: $("exoText")?.value ? { table: $("exoText").value, condition: $("exoCond")?.value || "",
        gdwPerCell: $("exoGdw")?.value || "", mu: $("exoMu")?.value || "", muSd: $("exoMuSd")?.value || "",
        applied: S.measured.set === "user" && !!EXO.rates?.length } : null,
      mtb: $("mtbText")?.value ? { table: $("mtbText").value, mode: MTB.mode || "matrix", patternA: $("mtbPatA")?.value || "", patternB: $("mtbPatB")?.value || "", matrixUnit: $("mtbMatrixUnit")?.value || "rel", matrixPinMdf: $("mtbMatrixPinMdf")?.checked !== false, absUnit: $("mtbAbsUnit")?.value || "mM", diffCenter: !!$("mtbDiffCenter")?.checked, absPinMdf: $("mtbAbsPinMdf")?.checked !== false, overlay: !!MTB.overlay } : null,
      rna: $("regText")?.value ? { table: $("regText").value, fluxMethod: $("regFluxMethod")?.value || "",
        condA: $("regCondA")?.value || "", condB: $("regCondB")?.value || "",
        file: REG.fileName || "", overlay: !!REG.overlay, markedTf: REG.markedTf || null } : null,
      // The basal expression table the user cell type was built from, so the session can show and re-search it.
      rnaBasal: RNA.kept && RNA.kept.ctxId === S.context.id
        ? { table: RNA.kept.text, file: RNA.kept.file, column: RNA.kept.column, thr: RNA.kept.thr, log: !!RNA.kept.log }
        : null,
      prot: (PROT.texts.diff || PROT.texts.basal || PROT.texts.phospho) ? {
        mode: PROT.mode,
        diffTable: PROT.texts.diff || "",
        basalTable: PROT.texts.basal || "",
        phosphoTable: PROT.texts.phospho || "",
        capsApplied: !!PROT.capsApplied,
        capsRef: PROT.capsRef || null,
      } : null,
      // One mapping, not two: both importers read and write metflux.metmap.<slug>. Whatever either of them
      // has in memory is merged, since they are separate Map objects over the same store.
      mapping: Object.fromEntries([...(EXO.manual || []), ...(MTB.manual || [])]),
    },
    events: S.events.map((ev) => (ev.type === "medium" ? { t: ev.t, type: "medium", medium: ev.mediumId, saved: savedMedium(ev.mediumId) } : { t: ev.t, type: "add", met: mid(ev.met), conc: ev.conc, label: labelIdx(ev.label), fraction: ev.fraction ?? 1 })),
    view: {
      grouping: S.grouping, filter: S.filter, quantity: S.quantity, layer: S.layer,
      inactive: !!map?.options?.inactive, blocked: !!map?.options?.blocked,
      particles: !!map?.options?.particles, adaptive: !!S.adaptive,
      cbEl: S.cbEl || "C", cofTab: S.cofTab || "ATP",
      plot: tplot ? tplot.getState() : undefined,
    },
  };
}

/** Inverse of capture() on the current model. Returns how many entries had no counterpart in it. */
function applySettings(o, opts = {}) {
  const L = modelLookups(S.model);
  let lost = 0;
  const met = (id) => { const m = L.met.get(id); if (m === undefined || S.model.mets[m].removed) { lost++; return undefined; } return m; };
  const label = (m, idx) => {
    if (!idx || !idx.length) return null;
    const st = supplyStruct({ met: m }), n = st ? st.e.length : 1, a = new Float64Array(n);
    for (const i of idx) if (i < n) a[i] = 1;
    return a.some((x) => x > 0) ? a : null;
  };
  const ensureMedium = (id, saved) => {
    if (!id.startsWith(USER) || mediumExists(id) || !Array.isArray(saved)) return mediumExists(id) ? id : "default";
    const all = userMedia(); all[id.slice(USER.length)] = saved;
    try { localStorage.setItem("metflux.media", JSON.stringify(all)); } catch { return "default"; }
    return id;
  };
  setMode(o.mode === "dynamic" ? "dynamic" : "steady", false);
  S.mediumId = ensureMedium(o.medium.id, o.medium.saved);
  savePref("medium", S.mediumId);
  S.supplies = [];
  for (const c of o.medium.components) {
    const m = met(c.met);
    if (m === undefined) continue;
    S.supplies.push({ met: m, conc: +c.conc, conc0: +(c.conc0 ?? c.conc), vmax: +c.vmax, km: +c.km, unlimited: !!c.unlimited, hold: !!c.hold, forced: !!c.forced, label: label(m, c.label), fraction: +c.fraction || 1 });
  }
  const set = o.measured.set === "user" || MEASURED_SETS.some((x) => x.id === o.measured.set) ? o.measured.set : "none";
  S.measured = {
    set, tol: +o.measured.tol || 0, ngam: +o.measured.ngam || 0,
    trace: o.measured.trace !== undefined ? o.measured.trace : MEASURED_SETS.find((x) => x.id === set)?.trace,
    userName: o.measured.userName || null,
    edited: !!o.measured.edited, items: [],
  };
  for (const x of o.measured.items) { const m = met(x.met); if (m !== undefined && S.sim.exchanges.has(m)) S.measured.items.push({ met: m, rate: +x.rate }); }
  if (o.context?.user && !S.ctxData.byId.has(o.context.id)) addUserContext(o.context.user); // a session carries its own RNA-seq cell type
  if (o.context && o.context.id && !S.ctxData?.byId.has(o.context.id)) lost++;
  setContext(o.context?.id && S.ctxData?.byId.has(o.context.id) ? o.context.id : null, o.context?.mode || "complex", false); // setContext validates the mode
  if (Array.isArray(o.context?.rescued) && o.context.rescued.length) {
    S.ctxRescuedRna = new Set(o.context.rescued.map((g) => String(g).toLowerCase()));
    computeContextBlock();
  }
  S.perturb = [];
  for (const p of o.perturbations) {
    if (p.type === "gene") { if (S.search.geneRxns.has(p.target)) S.perturb.push({ type: "gene", ref: p.target, a: +p.activity }); else lost++; }
    else { const j = L.rxn.get(p.target); if (j !== undefined && !S.model.rxns[j].removed) S.perturb.push({ type: "rxn", ref: j, a: +p.activity }); else lost++; }
  }
  const oj = L.rxn.get(o.objective.reaction);
  if (oj === undefined || S.model.rxns[oj].removed) lost++;
  S.cfg = { objective: oj !== undefined && !S.model.rxns[oj].removed ? oj : Math.max(0, S.index.biomassRxn), maximize: o.objective.maximize !== false, parsimonious: o.objective.parsimonious !== false };
  { const s2 = o.objective.secondary, sj = s2 ? L.rxn.get(s2.reaction) : undefined;
    S.cfg.secondary = sj !== undefined && !S.model.rxns[sj].removed && sj !== S.cfg.objective ? { rxn: sj, maximize: s2.maximize !== false, frac: Math.min(1, Math.max(0, +s2.keep || 0)) } : null; }
  const pm = o.pools?.mode;
  S.poolMode = pm === "none" || pm === "moma" || pm === "mdf" || pm === "both" ? pm : "both";
  S.poolPred = null;
  if ($("poolMode")) $("poolMode").value = S.poolMode;
  $("dynHours").value = o.dynamic.hours; $("dynBiomass").value = o.dynamic.biomass; $("dynPool").value = o.dynamic.pool;
  $("dynRes").value = o.dynamic.res in TIME_RES ? o.dynamic.res : "std"; // sessions before the selector: the default
  S.events = [];
  for (const ev of o.events) {
    if (ev.type === "medium") { S.events.push({ type: "medium", t: +ev.t, mediumId: ensureMedium(ev.medium, ev.saved) }); continue; }
    const m = met(ev.met);
    if (m !== undefined) S.events.push({ type: "add", t: +ev.t, met: m, conc: +ev.conc, label: label(m, ev.label), fraction: +ev.fraction || 1 });
  }
  // Restore omics tables and parameters into their dialogs and merge manual mappings.
  const om = o.omics;
  if (om) {
    const put = (id, v) => { const el = $(id); if (el && v !== undefined && v !== null) el.value = v; };
    if (om.exo) {
      put("exoText", om.exo.table); put("exoGdw", om.exo.gdwPerCell); put("exoMu", om.exo.mu); put("exoMuSd", om.exo.muSd);
      EXO._wantCond = om.exo.condition || "";
    }
    if (om.mtb) {
      put("mtbText", om.mtb.table); put("mtbPatA", om.mtb.patternA); put("mtbPatB", om.mtb.patternB);
      if (om.mtb.matrixUnit && $("mtbMatrixUnit")) { $("mtbMatrixUnit").value = om.mtb.matrixUnit; if ($("mtbMatrixPinWrap")) $("mtbMatrixPinWrap").hidden = om.mtb.matrixUnit === "rel"; }
      if ($("mtbMatrixPinMdf")) $("mtbMatrixPinMdf").checked = om.mtb.matrixPinMdf !== false;
      if (om.mtb.absUnit && $("mtbAbsUnit")) $("mtbAbsUnit").value = om.mtb.absUnit;
      if ($("mtbDiffCenter")) $("mtbDiffCenter").checked = !!om.mtb.diffCenter;
      if ($("mtbAbsPinMdf")) $("mtbAbsPinMdf").checked = om.mtb.absPinMdf !== false;
      setMtbTab(om.mtb.mode || "matrix");
    }
    if (om.rna) {
      put("regText", om.rna.table); put("regFluxMethod", om.rna.fluxMethod);
      put("regCondA", om.rna.condA); put("regCondB", om.rna.condB);
      REG.fileName = om.rna.file || "";
    }
    // A session's scenarios are usually four views of ONE expression table, so only one of them needs to carry
    // the text: an entry without `table` keeps whatever is already in memory, as long as it names the same file.
    if (om.rnaBasal?.table) {
      RNA.kept = { ctxId: o.context?.id || null, file: om.rnaBasal.file || "", text: om.rnaBasal.table, column: om.rnaBasal.column || "", thr: om.rnaBasal.thr, log: !!om.rnaBasal.log };
    } else if (om.rnaBasal && RNA.kept?.text && RNA.kept.file === (om.rnaBasal.file || "")) {
      RNA.kept = { ...RNA.kept, ctxId: o.context?.id || null, column: om.rnaBasal.column || RNA.kept.column, thr: om.rnaBasal.thr ?? RNA.kept.thr, log: !!om.rnaBasal.log };
    } else if (!om.rnaBasal) {
      RNA.kept = null;
    }
    if (om.prot) {
      PROT.texts.diff = om.prot.diffTable || "";
      PROT.texts.basal = om.prot.basalTable || "";
      PROT.texts.phospho = om.prot.phosphoTable || "";
      PROT.mode = om.prot.mode || "diff";
      PROT.capsApplied = !!om.prot.capsApplied;
      // sessions saved before PROT_SELF_REF used "self" as the sentinel; preserve a real scenario literally named "self"
      const rawRef = om.prot.capsRef;
      const legacySelf = rawRef === "self" && !S.scenarios.some((x) => x.ctx.slug === S.slug && x.name === "self");
      PROT.capsRef = !rawRef ? (om.prot.capsApplied ? PROT_SELF_REF : null) : legacySelf ? PROT_SELF_REF : rawRef;
      if ($("protText")) $("protText").value = PROT.texts[PROT.mode] || "";
    }
    const mp = om.mapping || {};
    if (Object.keys(mp).length) {
      const merged = new Map([...loadMetMap(S.slug), ...Object.entries(mp)]);
      saveMetMap(S.slug, merged);
      if (EXO.manual) EXO.manual = new Map(merged);
      if (MTB.manual) MTB.manual = new Map(merged);
    }
  }
  if (opts.restoreView !== false && o.view) {
    const v = o.view;
    if (v.grouping && ["cell", "pathway", "cascade", "bowtie", "double"].includes(v.grouping)) {
      S.grouping = v.grouping === "cell" && !cellLayout() ? "pathway" : v.grouping;
      if ($("groupSel")) $("groupSel").value = S.grouping;
    }
    if (v.filter && $("filterSel")) { S.filter = v.filter; $("filterSel").value = v.filter; }
    if (v.quantity && QUANTITIES.includes(v.quantity)) { S.quantity = v.quantity; if ($("quantSel")) $("quantSel").value = v.quantity; }
    if (v.cbEl === "C" || v.cbEl === "N") S.cbEl = v.cbEl;
    if (v.cofTab) S.cofTab = v.cofTab;
    if (v.plot) tplot?.setState(v.plot);
    if (v.adaptive !== undefined && $("optAdaptive")) { S.adaptive = !!v.adaptive; $("optAdaptive").checked = S.adaptive; }
    if (map?.options) {
      if (v.inactive !== undefined) { map.options.inactive = !!v.inactive; if ($("optInactive")) $("optInactive").checked = !!v.inactive; }
      if (v.blocked !== undefined) { map.options.blocked = !!v.blocked; if ($("optBlocked")) $("optBlocked").checked = !!v.blocked; }
      if (v.particles !== undefined) { map.options.particles = !!v.particles; if ($("optParticles")) $("optParticles").checked = !!v.particles; }
    }
  }
  renderContext(); renderMediumSel(); renderSupplies(); renderMeasured(); renderPerturb(); renderEvents(); renderObjective(); renderSecondary();
  refreshSidebarBadges();
  return lost;
}

/** Make a saved scenario the current situation (its model edits included) and run it. */
async function loadScenario(sc, ask = true) {
  if (ask && !confirm(t("cmp.loadConfirm", { name: sc.name }))) return;
  if (JSON.stringify(sc.ops) !== opsKey()) {
    S.edits = sc.ops.map((op) => ({ ...op }));
    storeEdits();
    rebuildModel();
    editor.render();
    openGlobal();
  }
  const lost = applySettings(sc.settings, { restoreView: false });
  S.sel = null;
  compare.render(); renderDetails();
  await run();
  S.shown = sc.id; compare.render(); applyFrame(); renderDetails();
  if (lost) { const prev = S.statusFn; setStatus(() => prev() + " " + t("imp.lost", { n: lost })); }
}

/**
 * Put a saved scenario on screen again (the "Show" side of a comparison). With the same model edits its stored
 * result is reused as it is; otherwise the scenario is loaded and recomputed. Replacing an unsaved situation asks first.
 * @returns whether the scenario is now shown
 */
async function showScenario(sc, ask = true) {
  if (!sc || sc.ctx.slug !== S.slug) return false;
  if (ask && !S.shown && S.result && !confirm(t("cmp.loadConfirm", { name: sc.name }))) return false;
  if (JSON.stringify(sc.ops) !== opsKey()) { await loadScenario(sc, false); return true; }
  clearTimeout(autoTimer); S.runSeq++; stopPlay();
  // the time-course plot stays as it is: switching what is shown is how two runs are compared on it
  const plot = tplot?.getState();
  applySettings(sc.settings);
  if (plot) tplot.setState(plot);
  S.result = sc.result; S.frameIdx = Math.min(sc.frameIdx ?? sc.result.frames.length - 1, sc.result.frames.length - 1);
  S.stale = false; S.shown = sc.id; S.sel = null;
  $("runBtn").classList.remove("pending");
  compare.attach(); compare.render();
  setupTimeline(); applyFrame(); renderDetails();
  setStatus(() => t("status.shown", { name: sc.name }), false, "done");
  return true;
}

function syncModeUi() {
  const isDyn = S.mode === "dynamic";
  $("modeToggle").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.mode === S.mode));
  // Keep mode-specific sections visible everywhere, greyed out with a clear switch hint when inactive
  for (const id of ["dynSection", "secEvents"]) {
    const el = $(id);
    if (!el) continue;
    el.classList.toggle("mode-disabled", !isDyn);
    el.querySelectorAll('.mode-only[data-only="dynamic"]').forEach((b) => { b.hidden = isDyn; });
  }
  for (const id of ["simScreens", "secDiffScreens", "secDesign"]) {
    const el = $(id);
    if (!el) continue;
    el.classList.toggle("mode-disabled", isDyn);
    el.querySelectorAll('.mode-only[data-only="steady"]').forEach((b) => { b.hidden = !isDyn; });
  }
}

function setMode(mode, rerun = true) {
  S.mode = mode;
  renderAuto();
  syncModeUi();
  if (!rerun) return;
  if (S.auto[mode]) run();
  else { S.stale = true; clearTimeout(autoTimer); setStatus(() => t("status.changed")); $("runBtn").classList.add("pending"); }
}

// ------------------------------------------------- compartments and groups ----
function compName(c) {
  const role = S.index.compRole[c];
  if (role === "peri" && !/periplasm/i.test(S.model.compartments[c])) return t("comp.wall"); // yeast cell envelope
  return role ? t("comp." + role) : S.index.compName(c);
}

/** Name of a location in the cell view: a compartment, or the membrane of one. */
function locName(loc) {
  if (!loc.startsWith("mem:")) return compName(loc);
  const c = loc.slice(4), role = S.index.compRole[c], peri = S.index.roleComp.peri;
  // with a periplasm or cell wall the plasma membrane is the inner one (drawn as "mem:" + that layer)
  if (peri && role === "ext") return t(/periplasm/i.test(S.model.compartments[peri]) ? "loc.outer" : "loc.wall");
  if (peri && role === "peri") return t("loc.plasma");
  if (role === "ext") return t("loc.plasma");
  if (role === "inner") return t("loc.mitoInner");
  return t("loc.membrane", { c: compName(c) });
}

function cellLayout() {
  if (S.cell === undefined) S.cell = buildCellLayout(S.model, S.index);
  return S.cell;
}

/** Reaction grouping behind the global map. */
function groups() {
  if (S.grouping === "cell" && cellLayout()) {
    const c = cellLayout();
    return c.G || (c.G = { key: "cell", n: c.groups.length, groupOf: c.groupOf, skip: null, perMet: true });
  }
  return S.index.pathwayGroups;
}
const isCell = () => groups().key === "cell";

// ---------------------------------------------------------------- cascade ----
const isCascade = () => S.grouping === "cascade";
const isBowtie = () => S.grouping === "bowtie";
const isDouble = () => S.grouping === "double";
const isAxisView = () => S.grouping === "bowtie" || S.grouping === "double";
const depthKey = () => S.supplies.filter((it) => it.unlimited || it.conc > 0).map((it) => it.met).sort((a, b) => a - b).join(",");

function baseChem() {
  if (!S.baseChem && S.model) S.baseChem = buildBaseChem(S.model);
  return S.baseChem;
}

/** Per-pathway Catabolic <-> Anabolic metrics, dynamically updated for the active simulation frame. */
function metabAxes() {
  const f = frame(), v = f?.v || null, obj = S.cfg?.objective;
  const c = S.axisCache;
  if (c && c.model === S.model && c.result === S.result && c.frameIdx === S.frameIdx && c.obj === obj) return c.bySs;
  const res = computeAllPathwayAxes(S.model, S.index, v, { chem: baseChem(), objRxn: obj });
  S.axisCache = { model: S.model, result: S.result, frameIdx: S.frameIdx, obj, bySs: res.bySs };
  return res.bySs;
}

/** Steps of every metabolite from the current medium; cascade layouts are rebuilt when the medium changes. */
function depths() {
  const key = depthKey();
  if (!S.depth || S.depthKey !== key) {
    S.depth = metDepths(S.model, S.index, key ? key.split(",").map(Number) : []);
    S.depthKey = key;
    delete S.scenes.cascade;
    delete S.scenes.double;
    for (const k of [...S.subScenes.keys()]) if (String(k).startsWith("c")) S.subScenes.delete(k);
  }
  return S.depth;
}

function stepLabel(from, to) {
  if (from > S.depth.max) return t("cascade.unreach");
  if (to <= 0) return t("cascade.medium");
  return from === to ? t("cascade.step", { a: from }) : t("cascade.steps", { a: from, b: Math.min(to, S.depth.max) });
}

/** After a medium change: redraw the cascade or double-axis view if its order moved. */
function refreshCascade() {
  if (!S.model || (!isCascade() && !isDouble()) || !S.depth || depthKey() === S.depthKey) return;
  if (S.view.kind === "global") { map.setScene(globalScene(), true); applyFrame(); }
  else if (S.view.kind === "sub" && isCascade()) { const sc = subScene(S.view.ss); if (sc) { map.setScene(sc, true); applyFrame(); } }
}

// ----------------------------------------------------------------- scenes ----
function globalScene() {
  const key = isCascade() ? "cascade" : isBowtie() ? "bowtie" : isDouble() ? "double" : groups().key;
  if (key === "cascade" || key === "double") depths();
  // Bowtie & Double-axis are dynamic: rebuild when the active frame / objective / depth changes
  const dynKey = (key === "bowtie" || key === "double") ? `${S.result ? "r" : "0"}:${S.frameIdx}:${S.cfg?.objective}:${S.depthKey || ""}` : null;
  if (S.scenes[key] && (!dynKey || S.scenes[key]._dynKey === dynKey)) return S.scenes[key];
  const listOnly = new Set(S.layout.listOnly);
  let sc;
  if (key === "cell") {
    const c = cellLayout();
    const nodes = c.nodes.map((n) => ({ ...n, label: S.model.subsystems[n.ss], listOnly: listOnly.has(n.ss) }));
    const regions = c.regions.map((r) => ({ ...r, label: locName(r.loc), color: compColor(r.comp) }));
    sc = { kind: "global", cell: true, nodes, edges: [], regions };
  } else {
    const g = S.layout.global;
    const addTransport = key === "cascade" || key === "double";
    const gn = addTransport
      ? [...g.nodes, ...S.model.subsystems.map((_, ss) => ss).filter((ss) => S.index.isTransportSub[ss] && !g.nodes.some((n) => n.ss === ss)).map((ss) => ({ ss, x: 0, y: 0, n: S.index.rxnsOfSub[ss].length, r: 0.6 }))]
      : g.nodes;
    const axisMap = (key === "bowtie" || key === "double") ? metabAxes() : null;
    const C = key === "cascade" ? cascadeGlobal(S.model, S.index, gn, g.edges, depths())
      : key === "bowtie" ? bowtieGlobal(S.model, S.index, gn, axisMap)
      : key === "double" ? doubleAxisGlobal(S.model, S.index, gn, depths(), axisMap)
      : null;
    const nodes = gn.map((n) => ({ type: 2, ref: n.ss, ss: n.ss, x: C ? C.pos.get(n.ss)[0] : n.x, y: C ? C.pos.get(n.ss)[1] : n.y, size: n.n, r: n.r, label: S.model.subsystems[n.ss], listOnly: listOnly.has(n.ss) }));
    const at = new Map(nodes.map((n, i) => [n.ref, i]));
    // In structured axis/cascade layouts the coordinates carry the topology: only live flows are drawn
    const edges = C ? [] : g.edges.filter((e) => at.has(e[0]) && at.has(e[1])).map((e) => ({ a: at.get(e[0]), b: at.get(e[1]) }));
    sc = { kind: "global", nodes, edges };
    if (C) {
      if (key === "cascade") sc.cascade = true;
      if (key === "bowtie") { sc.bowtie = true; sc.bowtieShape = C.bounds; sc.axisHalfW = C.bounds.halfW; sc.axisTopY = C.bounds.minY; }
      if (key === "double") { sc.doubleAxis = true; sc.axisHalfW = C.bounds.halfW; sc.axisTopY = C.bounds.minY; }
      if (C.guides?.length) sc.guides = C.guides.map((gd) => ({ y: gd.y, label: gd.kind ? t("cascade." + gd.kind) : stepLabel(gd.from, gd.to) }));
      if (C.vGuides?.length) sc.vGuides = C.vGuides.map((vg) => ({ ...vg, label: t("ma.axis." + vg.kind) }));
      if (dynKey) sc._dynKey = dynKey;
    }
  }
  return (S.scenes[key] = sc);
}

function subScene(ss) {
  const casc = isCascade(), key = casc ? "c" + ss : ss;
  if (casc) depths();
  if (S.subScenes.has(key)) return S.subScenes.get(key);
  const L0 = S.layout.subs[ss];
  if (!L0) return null;
  const { model } = S;
  const C = casc ? cascadeSub(model, L0, depths(), S.index) : null;
  const L = C ? { m: C.m, mx: C.mx, my: C.my, r: C.r, rx: C.rx, ry: C.ry } : L0;
  const nodes = [], at = new Map();
  const seen = new Map();
  for (const m of L.m) seen.set(model.mets[m].b, (seen.get(model.mets[m].b) || 0) + 1);
  L.m.forEach((m, k) => {
    const met = model.mets[m];
    at.set(m, nodes.length);
    // the same metabolite in several compartments gets its compartment in the label
    nodes.push({ type: 0, ref: m, x: L.mx[k], y: L.my[k], label: model.bases[met.b].n + (seen.get(met.b) > 1 ? ` [${met.c}]` : ""), comp: met.c });
  });
  const edges = [];
  L.r.forEach((j, k) => {
    const r = model.rxns[j], ri = nodes.length;
    nodes.push({ type: 1, ref: j, x: L.rx[k], y: L.ry[k], label: r.n.length <= 26 ? r.n : r.id, transport: r.ss !== ss });
    r.m.forEach((m, q) => { if (at.has(m)) edges.push({ r: ri, m: at.get(m), coef: r.c[q] }); });
  });
  const sc = { kind: "sub", ss, nodes, edges };
  if (C) sc.guides = C.guides.map((gd) => ({ y: gd.y, label: gd.kind ? t("cascade." + gd.kind) : gd.unreachable ? t("cascade.unreach") : gd.level === 0 ? t("cascade.entry") : t("cascade.local", { a: gd.level + 1 }) }));
  S.subScenes.set(key, sc);
  return sc;
}

function openGlobal() {
  if (S.view?.kind !== "global") navPush();
  S.view = { kind: "global", ss: -1 };
  $("listView").hidden = true;
  map.setScene(globalScene());
  renderCrumbs(); applyFrame();
  if (S.filter !== "all") map.fit(false, true);
}

/** Open a pathway map; `grp` restricts a list view to one cell-view group. */
function openSubsystem(ss, keepSel = false, grp = null, asPart = false, preserveTrail = false) {
  // Any drawable pathway that spans or occupies an organelle opens with its membranes by default, from every
  // entry point (cell view, pathway view, cascade, search). The plain pathway view stays one click away via
  // `asPart = true` (the top-left switcher button or the sidebar card).
  if (!asPart && !NAV.restoring) {
    const fam = familyOf(ss);
    if (fam && openMembraneView(ss, false, keepSel, preserveTrail)) return;
  }
  const sc = subScene(ss);
  if (S.view?.kind !== (sc ? "sub" : "list") || S.view.ss !== ss || (S.view.grp ?? null) !== grp) navPush();
  if (!keepSel && !preserveTrail && !NAV.restoring) SEL_TRAIL = [];
  S.view = { kind: sc ? "sub" : "list", ss, grp: sc ? null : grp, part: asPart || undefined };
  if (!keepSel) S.sel = grp !== null && !sc ? { type: "grp", g: grp } : { type: "sub", ss };
  if (sc) { $("listView").hidden = true; map.setScene(sc); }
  else map.setScene({ kind: "empty", nodes: [], edges: [] });
  renderCrumbs(); applyFrame(); renderDetails();
  if (sc) map.fit(false, true);
}

const openGroup = (g, preserveTrail = false) => openSubsystem(cellLayout().groups[g].ss, false, g, false, preserveTrail);

function closeMembMenu() { const m = $("membMenu"); if (m) m.hidden = true; }
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => {
    const w = $("membWrap"), m = $("membMenu");
    if (m && !m.hidden && w && !w.contains(e.target)) m.hidden = true;
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMembMenu(); });
}

function renderCrumbs() {
  const c = $("crumbs");
  c.textContent = "";
  const a = document.createElement("a");
  a.textContent = t(isCascade() ? "crumb.cascade" : isBowtie() ? "crumb.bowtie" : isDouble() ? "crumb.double" : isCell() ? "crumb.cell" : "crumb.global"); a.onclick = () => { S.sel = null; openGlobal(); renderDetails(); };
  c.appendChild(a);
  if (S.view.kind === "focus") {
    const sep = document.createElement("span"); sep.className = "sep"; sep.textContent = "›";
    const cur = document.createElement("span"), cn = S.view.center;
    cur.textContent = cn.type === "membrane"
      ? t("crumb.membrane", { name: cn.ref })
      : cn.type === "regulon"
      ? t("crumb.regulon", { tf: cn.ref })
      : cn.type === "coexpr"
      ? (cn.seedType === "mod" ? t(parseModRef(cn.ref).set === "im" ? "crumb.coexIm" : "crumb.coexMod", { name: modName(parseModRef(cn.ref).set, parseModRef(cn.ref).k) }) : t("crumb.coexpr", { name: cn.seedType === "tf" ? cn.ref : S.model.rxns[cn.ref]?.n || "?" }))
      : cn.type === "pathquery"
      ? `${S.model.bases[PQ.fromBase]?.n || "?"} → ${S.model.bases[PQ.toBase]?.n || "?"}`
      : cn.type === "reroute"
      ? t(RR.mode === "forward" ? "rr.crumbFwd" : "rr.crumbRev", { name: RR.title || "?" })
      : t("crumb.focus", { n: cn.type === "met" ? S.index.metName(cn.ref) : S.model.rxns[cn.ref].n });
    c.append(sep, cur);
  } else if (S.view.kind !== "global") {
    const sep = document.createElement("span"); sep.className = "sep"; sep.textContent = "›";
    const cur = document.createElement("span");
    cur.textContent = S.model.subsystems[S.view.ss] + (S.view.grp != null ? " · " + locName(cellLayout().groups[S.view.grp].loc) : "");
    c.append(sep, cur);
  }
  const mw = $("membWrap"), mb = $("membBtn"), mm = $("membMenu");
  if (mw && mb && mm) {
    mm.hidden = true;
    mm.textContent = "";
    if ((S.view.kind === "sub" || S.view.kind === "list") && S.view.ss >= 0) {
      const fam = familyOf(S.view.ss);
      if (fam) {
        mw.hidden = false;
        mb.className = "memb-pill";
        mb.textContent = fam.solo ? t("memb.openSolo") : t("memb.open", { n: fam.parts.length });
        mb.title = fam.solo ? t("memb.whySolo") : t("memb.why", { base: fam.base });
        mb.onclick = () => openMembraneView(S.view.ss);
      } else {
        mw.hidden = true;
        mb.onclick = null;
      }
    } else if (S.view.kind === "focus" && S.view.center?.type === "membrane") {
      const cn = S.view.center;
      const famParts = cn.ss >= 0 ? [{ ss: cn.ss }] : (membraneFamilies().get(cn.ref) || []);
      if (famParts.length === 1) {
        mw.hidden = false;
        mb.className = "memb-pill plain";
        mb.textContent = t("memb.toPlain");
        mb.title = t("memb.plain");
        mb.onclick = () => openSubsystem(famParts[0].ss, false, null, true);
      } else if (famParts.length > 1) {
        mw.hidden = false;
        mb.className = "memb-pill plain has-menu";
        mb.textContent = t("memb.toPlainParts", { n: famParts.length });
        mb.title = t("memb.choosePart");
        const originSs = cn.originSs ?? -1;
        const ordered = [...famParts].sort((x, y) => (y.ss === originSs ? 1 : 0) - (x.ss === originSs ? 1 : 0));
        const head = document.createElement("div");
        head.className = "mm-head";
        head.textContent = t("memb.choosePart");
        mm.appendChild(head);
        for (const p of ordered) {
          const b = document.createElement("button");
          b.type = "button";
          b.role = "menuitem";
          if (p.ss === originSs) b.className = "origin";
          const nm = document.createElement("span");
          nm.className = "mm-nm";
          nm.textContent = S.model.subsystems[p.ss];
          const cnt = document.createElement("span");
          cnt.className = "mm-n";
          cnt.textContent = String(S.index.rxnsOfSub[p.ss]?.length || 0);
          b.append(nm, cnt);
          b.onclick = () => { mm.hidden = true; openSubsystem(p.ss, false, null, true); };
          mm.appendChild(b);
        }
        mb.onclick = (e) => { e.stopPropagation(); mm.hidden = !mm.hidden; };
      } else {
        mw.hidden = true;
        mb.onclick = null;
      }
    } else if (S.view.kind === "focus" && S.view.center?.type === "regulon") {
      const tf = S.view.center.ref;
      const pws = routePathways(activeRegulonRouteRxns());
      if (pws.length === 1) {
        mw.hidden = false;
        mb.className = "memb-pill";
        mb.textContent = "↗ " + t("reg.viewInPath", { name: pws[0].name });
        mb.title = t("reg.viewInPathTip", { tf, name: pws[0].name });
        mb.onclick = () => openRegulonPathway(pws[0].ss);
      } else if (pws.length > 1) {
        mw.hidden = false;
        mb.className = "memb-pill has-menu";
        mb.textContent = "↗ " + t("reg.viewInPaths", { n: pws.length });
        mb.title = t("reg.choosePathTip", { tf });
        const head = document.createElement("div");
        head.className = "mm-head";
        head.textContent = t("reg.choosePath", { tf });
        mm.appendChild(head);
        for (const p of pws.slice(0, 10)) {
          const b = document.createElement("button");
          b.type = "button";
          b.role = "menuitem";
          const nm = document.createElement("span");
          nm.className = "mm-nm";
          nm.textContent = p.name;
          const cnt = document.createElement("span");
          cnt.className = "mm-n";
          cnt.textContent = String(p.count);
          b.append(nm, cnt);
          b.onclick = () => { mm.hidden = true; openRegulonPathway(p.ss); };
          mm.appendChild(b);
        }
        mb.onclick = (e) => { e.stopPropagation(); mm.hidden = !mm.hidden; };
      } else {
        mw.hidden = true;
        mb.onclick = null;
      }
    } else if (S.view.kind === "focus" && S.view.center?.type === "pathquery") {
      mw.hidden = false;
      mb.className = PQ.noTransport ? "memb-pill plain" : "memb-pill";
      mb.textContent = PQ.noTransport ? t("pq.showTransPill") : t("pq.hideTransPill");
      mb.title = t("pq.noTransportTip");
      mb.onclick = () => { PQ.noTransport = !PQ.noTransport; runPathQuery(true); };
    } else {
      mw.hidden = true;
      mb.onclick = null;
    }
  }
  const ad = $("optAdaptive");
  if (ad) {
    const fixed = S.view.kind === "focus" && S.view.center?.type === "membrane";
    ad.disabled = fixed;
    const lab = ad.closest("label");
    if (lab) {
      lab.classList.toggle("off", fixed);
      lab.title = t(fixed ? "h.adaptiveFixed" : "h.adaptiveTitle");
    }
  }
}

function renderListView(mask) {
  const box = $("listView"), ss = S.view.ss, f = frame();
  let all = S.view.grp != null ? cellLayout().groups[S.view.grp].rxns : S.index.rxnsOfSub[ss];
  if (mask) all = all.filter((j) => mask.rxn[j]);
  const rows = all.map((j) => [f ? Math.max(Math.abs(f.v[j]), f.ref ? Math.abs(f.ref.v[j]) : 0) : 0, j]).sort((a, b) => b[0] - a[0]).slice(0, 400);
  const ref = f?.ref;
  box.hidden = false;
  box.innerHTML = `<p class="hint">${t("list.hint", { k: rows.length, n: S.index.rxnsOfSub[ss].length })}</p>
    <table class="list"><thead><tr><th>ID</th><th>${t("th.rxn")}</th><th>${t("th.eq")}</th>${ref ? `<th>${t("th.ref")}</th>` : ""}<th>${t("th.flux")}</th></tr></thead><tbody>${rows.map(([, j]) => {
    const v = f ? f.v[j] : 0;
    return `<tr data-rxn="${j}"><td>${S.model.rxns[j].id}</td><td>${esc(S.model.rxns[j].n)}</td><td>${esc(S.index.equation(j, v || (ref ? ref.v[j] : 0)))}</td>${ref ? `<td class="num">${fmtFlux(ref.v[j])}</td>` : ""}<td class="num">${fmtFlux(v)}</td></tr>`;
  }).join("")}</tbody></table>`;
  box.querySelectorAll("tr[data-rxn]").forEach((tr) => {
    tr.onclick = () => {
      navPush();
      const parent = viewCardSel();
      SEL_TRAIL = parent ? [trailEntry(parent)] : [];
      S.sel = { type: "rxn", rxn: +tr.dataset.rxn };
      renderDetails();
    };
  });
}

// ------------------------------------------------------------- navigation ----
const drawable = (ss) => !!S.layout.subs[ss];

// History of views (pathway, global, centred view) with their selection and camera: back / forward.
const NAV = { back: [], fwd: [], restoring: false };
let SEL_TRAIL = [];   // the sidebar breadcrumb; declared here because navState() captures it
// Two different questions, two different controls. The breadcrumb answers "what is this inside of?" and
// walks the hierarchy. Back and forward answer "where was I a moment ago?" and walk time -- which is the
// only way to undo a sideways move, such as leaving a pathway for a regulon, or to return to the previous
// reaction after zooming into another one. The history carries the breadcrumb so the two never disagree.
const cloneView = (v) => (v ? { ...v, center: v.center ? { ...v.center } : undefined } : null);
const sameSel = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
function sameView(a, b) {
  if (!a || !b || a.kind !== b.kind || a.ss !== b.ss || (a.grp ?? null) !== (b.grp ?? null)) return false;
  if (!!a.part !== !!b.part) return false;
  const ca = a.center, cb = b.center;
  if (!ca && !cb) return true;
  if (!ca || !cb) return false;
  return ca.type === cb.type && ca.ref === cb.ref && (ca.ss ?? -1) === (cb.ss ?? -1) && (ca.routeIdx ?? 0) === (cb.routeIdx ?? 0);
}
/** The card that represents the current map view itself (pathway, membrane family, or regulon), or null for global/focus. */
function viewCardSel() {
  if (!S.view) return null;
  if (S.view.kind === "sub") return { type: "sub", ss: S.view.ss };
  if (S.view.kind === "list") return S.view.grp != null ? { type: "grp", g: S.view.grp } : { type: "sub", ss: S.view.ss };
  if (S.view.kind === "focus" && S.view.center?.type === "membrane") return { type: "membrane", base: S.view.center.ref, ss: S.view.center.ss ?? -1 };
  if (S.view.kind === "focus" && S.view.center?.type === "regulon") return { type: "regulon", tf: S.view.center.ref };
  if (S.view.kind === "focus" && S.view.center?.type === "coexpr") {
    if (S.view.center.seedType === "mod") return { type: "cxmod", ...parseModRef(S.view.center.ref) };
    if (S.view.center.seedType === "rxn") return { type: "rxn", rxn: S.view.center.ref };
    if (S.view.center.seedType === "tf") return { type: "regulon", tf: S.view.center.ref };
  }
  if (S.view.kind === "focus" && S.view.center?.type === "pathquery") return { type: "pathquery" };
  if (S.view.kind === "focus" && S.view.center?.type === "reroute") return { type: "reroute" };
  return null;
}
const trailEntry = (sel = S.sel) => ({ sel: sel ? { ...sel } : null, view: cloneView(S.view), cam: { ...map.cam } });
const navState = () => ({ view: cloneView(S.view), sel: S.sel ? { ...S.sel } : null, cam: { ...map.cam }, trail: SEL_TRAIL.map((e) => ({ sel: e.sel ? { ...e.sel } : null, view: cloneView(e.view), cam: e.cam ? { ...e.cam } : null })) });
const sameNavState = (a, b) => a && b && sameView(a.view, b.view) && sameSel(a.sel, b.sel);
function navPush() {
  if (NAV.restoring || !S.model || !S.view) return;
  const st = navState();
  if (sameNavState(NAV.back[NAV.back.length - 1], st)) return;   // gotoReaction() arrives twice per click
  NAV.back.push(st);
  if (NAV.back.length > 60) NAV.back.shift();
  NAV.fwd = [];
  renderNavBtns();
}
function restoreView(v, cam) {
  if (!v) return;
  if (sameView(v, S.view)) {
    if (cam) { map.cam = { ...cam }; map.camTarget = null; }
    return;
  }
  const prev = NAV.restoring;
  NAV.restoring = true;
  try {
    if (v.kind === "global") openGlobal();
    else if (v.kind === "focus") {
      if (v.center?.type === "membrane") {
        const fam = membraneFamilies().get(v.center.ref);
        const ss = v.center.originSs >= 0 ? v.center.originSs : (fam ? fam[0].ss : (v.center.ss ?? -1));
        if (ss < 0 || !openMembraneView(ss, false, true, true)) openGlobal();
      } else if (v.center?.type === "regulon") {
        const rxns = REG.result?.tfs.find((x) => x.tf === v.center.ref)?.metRxns
          || (REG.markedTf === v.center.ref ? REG.markedRxns : null)
          || (REG.index ? regulonReactions(REG.index, v.center.ref).rxns : null);
        if (!rxns?.size || !openRegulonView(rxns, true, v.center.ref, v.center.routeIdx ?? 0)) openGlobal();
      } else if (v.center?.type === "coexpr") {
        if (!openCoregViewSync({ type: v.center.seedType, ref: v.center.ref }, true)) openGlobal();
      } else if (v.center?.type === "pathquery") {
        if (PQ.fromBase >= 0 && PQ.toBase >= 0) runPathQuery(true);
        else openGlobal();
      } else if (v.center?.type === "reroute") {
        if (RR.seedRxns.length || RR.perturbRef) runReroute(true);
        else openGlobal();
      } else openFocus(v.center);
    } else openSubsystem(v.ss, true, v.grp ?? null, !!v.part, true);
    if (cam) { map.cam = { ...cam }; map.camTarget = null; }
  } finally { NAV.restoring = prev; }
}
function navGo(dir) {
  const from = dir < 0 ? NAV.back : NAV.fwd, to = dir < 0 ? NAV.fwd : NAV.back;
  if (!from.length) return;
  to.push(navState());
  const st = from.pop();
  NAV.restoring = true;
  try {
    restoreView(st.view, st.cam);
    if (st.sel?.type === "regulon" && REG.markedTf !== st.sel.tf) regSyncMark(st.sel.tf);
    S.sel = st.sel;
    SEL_TRAIL = st.trail ? st.trail.slice() : [];
    applyGhosts();
    if (st.sel?.type === "met" || st.sel?.type === "rxn") map.selected = map.findNode(st.sel.type === "met" ? 0 : 1, st.sel.type === "met" ? st.sel.met : st.sel.rxn);
    else if (st.sel?.type === "grp" && map.scene.cell) map.selected = map.findNode(2, st.sel.g);
    else if (st.sel?.type === "sub" && map.scene.kind === "global" && !map.scene.cell) map.selected = map.findNode(2, st.sel.ss);
    else map.selected = -1;
    applyFrame();
    renderDetails();
  } finally { NAV.restoring = false; }
  renderNavBtns();
}
function navReset() { NAV.back = []; NAV.fwd = []; renderNavBtns(); }
function renderNavBtns() { if (!$("navBack")) return; $("navBack").disabled = !NAV.back.length; $("navFwd").disabled = !NAV.fwd.length; }

/** Open the pathway of a reaction (a reaction of another pathway clicked on the map) and select it there. */
function goToPathwayOf(j) {
  descend({ type: "rxn", rxn: j });
  S.sel = { type: "rxn", rxn: j };
  openSubsystem(S.model.rxns[j].ss, true);
  const i = map.findNode(1, j);
  if (i >= 0) map.focusNode(i);
  renderDetails();
}

/**
 * Inside a pathway, a selected metabolite also shows, around it and for as long as it is selected, the reactions
 * of other pathways that make or use it with flux (up to 8, dashed ring; click one to go to its pathway).
 */
function applyGhosts(force = false) {
  const cur = map.scene, base = cur.ghostBase || cur, f = frame();
  let m = null;
  // Which views may fan out a metabolite's other reactions. A pathway may, and so may a regulon,
  // membrane view, or A->B path query, where a metabolite at the edge of the stretch would otherwise
  // look like a dead end -- the reactions that feed or drain it are exactly what you want to click on
  // next. A metabolite-centred focus scene may not: it has already fanned them out by construction.
  const hosts = S.view.kind === "sub"
    || (S.view.kind === "focus" && (S.view.center?.type === "regulon" || S.view.center?.type === "coexpr" || S.view.center?.type === "membrane" || S.view.center?.type === "pathquery" || S.view.center?.type === "reroute"));
  if (hosts && S.sel?.type === "met" && f && base.nodes.some((n) => n.type === 0 && n.ref === S.sel.met)) m = S.sel.met;
  if (m === null && !force && cur.ghostBase && S.sel?.type === "rxn" && cur.nodes.some((n) => n.ghost && n.ref === S.sel.rxn)) return;
  if (m === null) { if (cur.ghostBase) { map.setScene(base, true); map.selected = -1; applyFrame(); } return; }
  if (!force && cur.ghostBase && cur.ghostOf === m && cur.ghostResult === S.result && cur.ghostFrame === S.frameIdx) return;
  const { index, model } = S, inScene = new Set(base.nodes.filter((n) => n.type === 1).map((n) => n.ref));
  const list = [];
  for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) {
    const j = index.rxnList[p], x = f.v[j] * index.rxnCoef[p];
    if (Math.abs(x) > 1e-9 && !inScene.has(j) && !model.rxns[j].removed) list.push({ j, x, coef: index.rxnCoef[p] });
  }
  list.sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
  const top = list.slice(0, 8), mi = base.nodes.findIndex((n) => n.type === 0 && n.ref === m), c = base.nodes[mi];
  if (!top.length) { if (cur.ghostBase) { map.setScene(base, true); applyFrame(); } map.selected = mi; return; }
  const nodes = base.nodes.slice(), edges = base.edges.slice();
  top.forEach((g, k) => {
    const a = -Math.PI / 2 + ((k + 0.5) * 2 * Math.PI) / top.length, R = 3.4;
    const r = model.rxns[g.j], name = r.n.length <= 22 ? r.n : r.id;
    edges.push({ r: nodes.length, m: mi, coef: g.coef });
    nodes.push({ type: 1, ref: g.j, x: c.x + R * Math.cos(a), y: c.y + R * Math.sin(a), label: `${name} → ${model.subsystems[r.ss]}`, ghost: true });
  });
  map.setScene({ ...base, nodes, edges, labelOrder: undefined, ghostBase: base, ghostOf: m, ghostResult: S.result, ghostFrame: S.frameIdx }, true);
  map.selected = mi;
  applyFrame();
}

/**
 * A map arranged around one metabolite or reaction. Metabolite: the reactions that make it on the left, those that
 * use it on the right, inactive ones below, and their other metabolites further out. Reaction: its substrates on the
 * left, products on the right, and the reactions with flux that make or use them further out.
 */
/**
 * A map laid out around a marked regulon, the way the adaptive view lays one out around a clicked node.
 *
 * A regulon is far too big to draw whole -- ArcA reaches 291 reactions -- so this takes the regulated steps
 * that actually carry flux in the current solution, largest first, which are the ones the regulator is in a
 * position to change. The reactions go on a ring; each metabolite sits at the centroid of the reactions that
 * use it, so anything shared pulls into the middle and the shared metabolites become the centre of the
 * picture. Currency metabolites are left out, as everywhere else, or ATP would tie everything to everything.
 */
function regulonScene(rxns, limit = 16, routeIdx = 0) {
  const res = buildRegulonScene({
    model: S.model, index: S.index, frame: frame(),
    rnaFc: REG.rnaSummary?.fcByRxn || null, regulonRoutes,
  }, rxns, limit, routeIdx);
  REG.routes = { routes: res.routes, scattered: res.scattered };
  REG.routeIdx = res.routeIdx;
  return res.scene;
}

/** Show the map centred on the marked regulon (or one of its contiguous routes). */
function openRegulonView(rxns, skipPush = false, tfName = REG.markedTf, routeIdx = 0) {
  const sc = regulonScene(rxns, 16, routeIdx);
  if (!sc) return false;
  if (!skipPush) navPush();
  S.view = { kind: "focus", ss: -1, center: { type: "regulon", ref: tfName, routeIdx: REG.routeIdx } };
  $("listView").hidden = true;
  map.setScene(sc);
  renderCrumbs();
  return true;
}

// ---------------------------------------------------------------- pathways across a membrane ----
// Human-GEM splits some pathways by compartment: "Carnitine shuttle (cytosolic)", "(mitochondrial)",
// "(peroxisomal)". That split hides the point. The carnitine shuttle exists BECAUSE acyl-CoA cannot cross
// the inner mitochondrial membrane; drawn as two separate pathways, the membrane -- the whole reason for the
// chemistry -- is nowhere on the picture. These functions put the family back together and draw the
// membrane it works across, reusing the compartment regions the cell view already knows how to render.

const membraneFamilies = () => S._membFam || (S._membFam = buildMembraneFamilies(S.model));
const compsUsedBy = (ss) => compsUsedBySubsystem(S.model, S.index, ss, (S._ssComps ||= new Map()));
const familyOf = (ss) => subsystemFamily(S.model, S.index, drawable, ss, membraneFamilies(), (S._ssComps ||= new Map()));
const etcScene = (ss) => buildEtcScene({ model: S.model, index: S.index, frame: frame(), compColor, t }, ss);
const membraneScene = (base, parts) => buildMembraneScene({ model: S.model, index: S.index, frame: frame(), compColor, locName }, base, parts);

/** The merged, membrane-aware view of a split pathway family. */
function membraneHtml(base, soloSs = -1) {
  const head = `<div class="kind">${t("memb.kind")}</div><h3>${esc(base)}</h3>`;
  const fam = membraneFamilies().get(base);
  if (!fam) {
    if (soloSs < 0) return head;
    // one pathway, not split by name, drawn in the compartments its reactions actually occupy
    const own = [];
    S.model.rxns.forEach((r, j) => { if (!r.removed && r.ss === soloSs) own.push(j); });
    const props = `<p class="hint" style="margin-top:0">${t("memb.cardSolo", { comps: compsUsedBy(soloSs).all.map(compName).join(", ") })}</p>`
      + pathwayLinksHtml(base)
      + pathwayKnownTfsHtml(own);
    const acts = `<h4>${t("memb.other")}</h4><div class="reg-list">`
      + `<div class="reg-row flat" data-go="part:${soloSs}"><span class="nm">${t("memb.plain")}</span>`
      + `<span class="val">${own.length}</span></div></div>`
      + flexHtml(soloSs, own);
    const res = scopeCards(own, frame())
      + metabAxisCardHtml(own, soloSs)
      + pathwayResultsHtml(own, soloSs)
      + neighborsHtml(soloSs, false);
    return head
      + detSec("sub.props", "det.properties", props)
      + detSec("sub.actions", "det.actions", acts)
      + detSec("sub.results", "det.results", res);
  }
  const rxns = [];
  for (const p of fam) S.model.rxns.forEach((r, j) => { if (!r.removed && r.ss === p.ss) rxns.push(j); });
  const props = `<p class="hint" style="margin-top:0">${t("memb.card", { n: fam.length, comps: fam.map((p) => compName(p.comp)).join(", ") })}</p>`
    + pathwayLinksHtml(base)
    + pathwayKnownTfsHtml(rxns);
  const acts = `<h4>${t("memb.focusHead")}</h4><div class="reg-list">`
    + fam.map((p) => `<div class="reg-row flat" data-go="part:${p.ss}"><span class="nm">${esc(S.model.subsystems[p.ss])}</span>`
        + `<span class="val">${rxns.filter((j) => S.model.rxns[j].ss === p.ss).length}</span></div>`).join("")
    + `</div>`;
  const res = scopeCards(rxns, frame())
    + metabAxisCardHtml(rxns, -1)
    + pathwayResultsHtml(rxns, -1)
    + neighborsHtml(fam.map((p) => p.ss), false);
  return head
    + detSec("sub.props", "det.properties", props)
    + detSec("sub.actions", "det.actions", acts)
    + detSec("sub.results", "det.results", res);
}

/** Open the membrane view of the family a subsystem belongs to. */
function openMembraneView(ss, quiet = false, keepSel = false, preserveTrail = false) {
  const fam = familyOf(ss);
  if (!fam) return false;
  const sc = etcScene(ss) || membraneScene(fam.base, fam.parts);
  if (!sc) return false;
  navPush();
  S.view = { kind: "focus", ss: -1, center: { type: "membrane", ref: fam.base, ss: fam.solo ? ss : -1, originSs: ss } };
  $("listView").hidden = true;
  map.setScene(sc);
  if (!keepSel && !preserveTrail && !NAV.restoring) SEL_TRAIL = [];
  if (!keepSel) S.sel = { type: "membrane", base: fam.base, ss: fam.solo ? ss : -1 };
  renderCrumbs(); applyFrame(); renderDetails();
  return true;
}

const focusScene = (center) => buildFocusScene({ model: S.model, index: S.index, frame: frame() }, center);

// ------------------------------------------------ ad-hoc path search (From X to Z) ----
function pqReset() {
  PQ.fromBase = -1; PQ.fromComp = null; PQ.toBase = -1; PQ.toComp = null;
  PQ.avoidBases = []; PQ.avoidRxns = []; PQ.result = null; PQ.pathNodeSets = []; PQ.expanded = new Set([0]);
  if ($("pqFrom")) $("pqFrom").value = "";
  if ($("pqTo")) $("pqTo").value = "";
  if ($("pqFromComp")) $("pqFromComp").textContent = "";
  if ($("pqToComp")) $("pqToComp").textContent = "";
  if ($("pqErr")) $("pqErr").textContent = "";
  closePathPopover();
}

function pqPopulateComp(selEl, baseIdx, selectedComp = null) {
  if (!selEl) return;
  selEl.textContent = "";
  selEl.add(new Option(t("pq.anyComp"), ""));
  if (baseIdx >= 0 && S.index?.metsOfBase?.[baseIdx]) {
    const comps = [...new Set(S.index.metsOfBase[baseIdx].filter((m) => !S.model.mets[m].removed).map((m) => S.model.mets[m].c))];
    for (const c of comps) selEl.add(new Option(compName(c), c));
    selEl.disabled = comps.length <= 1;
    if (selectedComp && comps.includes(selectedComp)) selEl.value = selectedComp;
    else selEl.value = "";
  } else {
    selEl.disabled = true;
  }
}

function closePathPopover() {
  const pop = $("pqPop");
  if (pop) pop.hidden = true;
  if ($("pqFromRes")) $("pqFromRes").hidden = true;
  if ($("pqToRes")) $("pqToRes").hidden = true;
}

function openPathPopover(seedFromBase = -1, seedFromComp = null) {
  const pop = $("pqPop");
  if (!pop || !S.model) return;
  if (seedFromBase >= 0) {
    PQ.fromBase = seedFromBase;
    PQ.fromComp = seedFromComp || null;
    PQ.element = suggestElementForBase(S.model, seedFromBase);
    PQ.avoidBases = []; PQ.avoidRxns = [];
  }
  $("pqFrom").value = PQ.fromBase >= 0 ? (S.model.bases[PQ.fromBase]?.n || "") : "";
  $("pqTo").value = PQ.toBase >= 0 ? (S.model.bases[PQ.toBase]?.n || "") : "";
  pqPopulateComp($("pqFromComp"), PQ.fromBase, PQ.fromComp);
  pqPopulateComp($("pqToComp"), PQ.toBase, PQ.toComp);
  $("pqMode").value = PQ.mode;
  $("pqEl").value = PQ.element;
  $("pqNoTrans").checked = PQ.noTransport;
  if ($("pqAllowCur")) $("pqAllowCur").checked = PQ.allowCurrency;
  if ($("pqAllowDeoxy")) $("pqAllowDeoxy").checked = PQ.allowDeoxy;
  if ($("pqAllowMacro")) $("pqAllowMacro").checked = PQ.allowMacro;
  $("pqErr").textContent = "";
  pop.hidden = false;
  if (PQ.fromBase >= 0 && PQ.toBase < 0) { $("pqTo").focus(); $("pqTo").select(); }
  else { $("pqFrom").focus(); $("pqFrom").select(); }
}

/** Run the current "From X to Z" query and open (or refresh) the ad-hoc subgraph view. */
function runPathQuery(refresh = false) {
  if (!S.model || PQ.fromBase < 0 || PQ.toBase < 0) return;
  const f = frame();
  PQ.result = findMetabolicPaths(
    { model: S.model, index: S.index, structures: S.structures, atommaps: S.atommaps, frame: f, ctxBlock: S.ctxBlock },
    {
      fromBase: PQ.fromBase, fromComp: PQ.fromComp,
      toBase: PQ.toBase, toComp: PQ.toComp,
      mode: PQ.mode, element: PQ.element, noTransport: PQ.noTransport,
      allowCurrency: PQ.allowCurrency, allowDeoxy: PQ.allowDeoxy, allowMacro: PQ.allowMacro,
      maxPaths: PQ.maxPaths, maxSteps: PQ.maxSteps,
      avoidBases: PQ.avoidBases, avoidRxns: PQ.avoidRxns,
    },
  );
  const { scene, pathNodeSets } = buildPathQueryScene({ model: S.model, index: S.index, frame: f, showCo: PQ.showCo }, PQ.result);
  PQ.pathNodeSets = pathNodeSets;
  if (!refresh) {
    PQ.expanded = new Set([0]);
    if (!NAV.restoring) {
      if (S.sel && S.sel.type !== "pathquery") descend({ type: "pathquery" });
      else navPush();
    }
  }
  S.view = { kind: "focus", ss: -1, center: { type: "pathquery", ref: `${PQ.fromBase}->${PQ.toBase}`, fromBase: PQ.fromBase, toBase: PQ.toBase } };
  $("listView").hidden = true;
  if (scene) {
    map.setScene(scene, refresh);
    if (!refresh) map.fit(false, true);
  } else {
    map.setScene({ kind: "empty", nodes: [], edges: [] }, true);
  }
  S.sel = { type: "pathquery" };
  renderCrumbs();
  applyFrame();
  renderDetails();
}

function pathQueryHtml() {
  const { model } = S, r = PQ.result, f = frame();
  const fromName = model.bases[PQ.fromBase]?.n || "?";
  const toName = model.bases[PQ.toBase]?.n || "?";
  const fromTag = !PQ.noTransport && PQ.fromComp ? ` [${PQ.fromComp}]` : "";
  const toTag = !PQ.noTransport && PQ.toComp ? ` [${PQ.toComp}]` : "";
  let h = `<div class="kind">${t("pq.kind")}</div><h3>${esc(fromName + fromTag)} → ${esc(toName + toTag)}</h3>`;

  // Live controls: change mode, element, K, transport collapse, co-reactants, or advanced filters right from the panel
  const advOpen = PQ.allowCurrency || PQ.allowDeoxy || PQ.allowMacro ? " open" : "";
  h += `<div class="pq-live">`
    + `<div class="pq-live-row">`
    + `<select id="pqLiveMode" title="${esc(t("pq.modeTitle"))}"><option value="all"${PQ.mode === "all" ? " selected" : ""}>${esc(t("pq.modeAll"))}</option><option value="active"${PQ.mode === "active" ? " selected" : ""}>${esc(t("pq.modeActive"))}</option></select>`
    + `<select id="pqLiveEl" title="${esc(t("pq.elTitle"))}"><option value="any"${PQ.element === "any" ? " selected" : ""}>${esc(t("pq.elAny"))}</option><option value="C"${PQ.element === "C" ? " selected" : ""}>${esc(t("pq.elC"))}</option><option value="N"${PQ.element === "N" ? " selected" : ""}>${esc(t("pq.elN"))}</option><option value="P"${PQ.element === "P" ? " selected" : ""}>${esc(t("pq.elP"))}</option><option value="S"${PQ.element === "S" ? " selected" : ""}>${esc(t("pq.elS"))}</option><option value="stoich"${PQ.element === "stoich" ? " selected" : ""}>${esc(t("pq.elStoich"))}</option></select>`
    + `<select id="pqLiveK" title="${esc(t("pq.kTitle"))}">${[3, 6, 10].map((k) => `<option value="${k}"${PQ.maxPaths === k ? " selected" : ""}>${t("pq.kOpt", { k })}</option>`).join("")}</select>`
    + `</div>`
    + `<div class="pq-live-chks">`
    + `<label title="${esc(t("pq.noTransportTip"))}"><input type="checkbox" id="pqLiveNoTrans"${PQ.noTransport ? " checked" : ""}> ${esc(t("pq.noTransport"))}</label>`
    + `<label title="${esc(t("pq.showCoTip"))}"><input type="checkbox" id="pqLiveCo"${PQ.showCo ? " checked" : ""}> ${esc(t("pq.showCo"))}</label>`
    + `</div>`
    + `<details class="pq-adv"${advOpen}><summary>${esc(t("pq.advTitle"))}</summary><div class="pq-adv-body">`
    + `<label class="pq-chk"><input type="checkbox" id="pqLiveAllowCur"${PQ.allowCurrency ? " checked" : ""}> <span>${esc(t("pq.allowCur"))}</span></label>`
    + `<label class="pq-chk"><input type="checkbox" id="pqLiveAllowDeoxy"${PQ.allowDeoxy ? " checked" : ""}> <span>${esc(t("pq.allowDeoxy"))}</span></label>`
    + `<label class="pq-chk"><input type="checkbox" id="pqLiveAllowMacro"${PQ.allowMacro ? " checked" : ""}> <span>${esc(t("pq.allowMacro"))}</span></label>`
    + `<p class="hint">${esc(t("pq.advWarn"))}</p></div></details>`
    + `<div class="actions"><button type="button" id="pqLiveFlip">⇄ ${esc(t("pq.swap"))}</button><button type="button" id="pqLiveEdit">${esc(t("pq.edit"))}</button></div>`
    + `</div>`;

  // Active exclusions ("Avoiding: Pyruvate ×")
  if (PQ.avoidBases.length || PQ.avoidRxns.length) {
    const chips = [
      ...PQ.avoidBases.map((b) => `<span class="pq-avoid-chip">${esc(model.bases[b]?.n || String(b))} <button type="button" data-pq-unavoid-b="${b}" aria-label="×">×</button></span>`),
      ...PQ.avoidRxns.map((j) => `<span class="pq-avoid-chip">${esc(model.rxns[j]?.n || model.rxns[j]?.id || String(j))} <button type="button" data-pq-unavoid-r="${j}" aria-label="×">×</button></span>`),
    ];
    h += `<div class="pq-avoid-bar"><span class="meta">${esc(t("pq.avoiding"))}</span><div class="pq-avoid-chips">${chips.join("")}</div><button type="button" class="link" id="pqClearAvoid">${esc(t("pq.clearAvoid"))}</button></div>`;
  }

  if (!r || !r.paths.length) {
    const reason = r?.stats?.reason || "noPath";
    h += `<div class="note">${esc(t("pq.empty." + reason, { from: fromName, to: toName }))}</div>`;
    const fixes = [];
    if (PQ.mode === "active") fixes.push(`<button type="button" id="pqTryAll">${esc(t("pq.tryAll"))}</button>`);
    if (PQ.element !== "stoich") fixes.push(`<button type="button" id="pqTryStoich">${esc(t("pq.tryStoich"))}</button>`);
    if (!PQ.noTransport && (PQ.fromComp || PQ.toComp)) fixes.push(`<button type="button" id="pqTryAnyComp">${esc(t("pq.tryAnyComp"))}</button>`);
    if (fixes.length) h += `<div class="actions">${fixes.join("")}</div>`;
    return h;
  }

  h += `<div class="meta">${t("pq.summary", { n: r.paths.length, r: r.subRxns.size, ms: Math.max(1, Math.round(r.stats.searchedMs)) })}</div>`;

  // List each discovered route with hover highlight + step-by-step sequence + one-click "avoid"
  const allPws = new Map();
  h += r.paths.map((p, pi) => {
    for (const ss of p.pathways) allPws.set(ss, (allPws.get(ss) || 0) + 1);
    const open = PQ.expanded.has(pi) ? " open" : "";
    const pwNames = p.pathways.slice(0, 2).map((ss) => model.subsystems[ss]).filter(Boolean);
    const fluxTxt = PQ.mode === "active" && p.minFlux > 1e-9 ? ` · min ${fmtFlux(p.minFlux)}` : "";
    const stepsHtml = p.edges.map((e, si) => {
      const rx = model.rxns[e.rxn];
      const v = f?.v ? f.v[e.rxn] : 0;
      const srcBase = model.mets[e.sm].b, dstBase = model.mets[e.pm].b;
      const srcRow = si === 0
        ? `<div class="pq-step-met ep"><span class="linkish" data-go="met:${e.sm}">${esc(PQ.noTransport ? model.bases[srcBase].n : S.index.metName(e.sm))}</span></div>`
        : "";
      const isLast = si === p.edges.length - 1;
      const dstAvoid = !isLast
        ? `<button type="button" class="pq-av" data-pq-avoid-b="${dstBase}" title="${esc(t("pq.avoidMetTip", { name: model.bases[dstBase].n }))}">⊘</button>`
        : "";
      const rxnAvoid = `<button type="button" class="pq-av" data-pq-avoid-r="${e.rxn}" title="${esc(t("pq.avoidRxnTip", { name: rx.n || rx.id }))}">⊘</button>`;
      const alts = r.altByRxn.get(e.rxn);
      const altTag = alts?.length > 1 ? ` <span class="rna-badge">+${alts.length - 1}</span>` : "";
      const rxnRow = `<div class="pq-step-rxn${e.transport ? " trans" : ""}">`
        + `<span class="pq-arrow">↓</span>`
        + `<span class="nm linkish" data-go="rxn:${e.rxn}" title="${esc(rx.id + " · " + (model.subsystems[rx.ss] || ""))}">${esc(rx.n || rx.id)}${altTag}</span>`
        + `<span class="val">${Math.abs(v) > 1e-9 ? fmtFlux(Math.abs(v)) : "—"}</span>${rxnAvoid}</div>`;
      const dstRow = `<div class="pq-step-met${isLast ? " ep" : ""}">`
        + `<span class="nm linkish" data-go="met:${e.pm}">${esc(PQ.noTransport ? model.bases[dstBase].n : S.index.metName(e.pm))}</span>`
        + `${dstAvoid}</div>`;
      return srcRow + rxnRow + dstRow;
    }).join("");
    return `<details class="pq-route" data-pqroute="${pi}"${open}><summary>`
      + `<span class="pq-rnum">#${pi + 1}</span>`
      + `<span class="pq-rmeta"><b>${t("pq.steps", { n: p.steps })}</b>${esc(fluxTxt)}`
      + (pwNames.length ? `<small> · ${esc(pwNames.join(", "))}${p.pathways.length > 2 ? ` +${p.pathways.length - 2}` : ""}</small>` : "")
      + `</span></summary><div class="pq-steps">${stepsHtml}</div></details>`;
  }).join("");

  // General pathways touched by the subgraph (clickable to jump into context, with ← back!)
  const pwSorted = [...allPws.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (pwSorted.length) {
    h += `<h4>${t("pq.pathways")}</h4><div class="rna-chips">`
      + pwSorted.map(([ss]) => `<span class="rna-chip known" data-go="sub:${ss}">${esc(model.subsystems[ss])}</span>`).join("")
      + `</div>`;
  }
  return h;
}

// -------------------------------------- perturbation compensation / reroute ----
const RR = {
  mode: "forward",       // "forward" ("How did the cell compensate?") | "reverse" ("Why did reaction X change?")
  title: "",
  perturbRef: null,      // optional single perturbation item { type, ref, a } when launched from #perturbList
  seedRxns: [],
  sourceRxns: [],
  perturbedGenes: [],
  maxHops: 3,
  includeCofactors: true,
  showTable: false,
  adaptiveCenter: null,
  result: null,
  rxnNodeIdx: new Map(),
};

async function openPerturbCompensation(p = null) {
  if (!S.model) return;
  if (!frame()?.ref) {
    await run();
    if (!frame()?.ref) return;
  }
  const seeds = perturbationSeedRxns(S.model, S.perturb, p);
  RR.mode = "forward";
  RR.perturbRef = p;
  RR.adaptiveCenter = null;
  RR.title = p
    ? (p.type === "gene" ? geneSymbol(p.ref) : (S.model.rxns[p.ref]?.n || S.model.rxns[p.ref]?.id || ""))
    : t("rr.allPerturbs");
  RR.seedRxns = seeds.rxns;
  RR.sourceRxns = seeds.rxns;
  RR.perturbedGenes = [...seeds.genes];
  RR.maxHops = 3;
  runReroute(false);
}

function openReactionReroute(j, mode = "auto") {
  const f = frame();
  if (!S.model || !f?.ref || !S.model.rxns[j]) return;
  const r = S.model.rxns[j];
  const pertSeeds = perturbationSeedRxns(S.model, S.perturb);
  const dMag = Math.abs(f.v[j]) - Math.abs(f.ref.v[j]);
  const resolvedMode = mode === "forward" || (mode === "auto" && dMag < -1e-8 && (pertSeeds.rxns.includes(j) || !pertSeeds.rxns.length))
    ? "forward" : "reverse";
  RR.mode = resolvedMode;
  RR.perturbRef = null;
  RR.adaptiveCenter = null;
  RR.title = r.n || r.id;
  RR.seedRxns = [j];
  RR.sourceRxns = resolvedMode === "forward" ? [j] : pertSeeds.rxns;
  RR.perturbedGenes = [...pertSeeds.genes];
  RR.maxHops = resolvedMode === "reverse" ? 5 : 3;
  runReroute(false);
}

function runReroute(refresh = false) {
  const f = frame();
  if (!S.model || !f?.ref) {
    if (refresh && S.view?.center?.type === "reroute") { S.sel = null; openGlobal(); renderDetails(); }
    return;
  }
  // Re-sync perturbation seeds on live refresh (e.g. after adding an isoenzyme knockdown)
  if (refresh && RR.mode === "forward") {
    const activePert = RR.perturbRef && S.perturb.includes(RR.perturbRef) ? RR.perturbRef : null;
    if (S.perturb.length) {
      const seeds = perturbationSeedRxns(S.model, S.perturb, activePert);
      RR.seedRxns = seeds.rxns;
      RR.sourceRxns = seeds.rxns;
      RR.perturbedGenes = [...seeds.genes];
      RR.title = activePert
        ? (activePert.type === "gene" ? geneSymbol(activePert.ref) : (S.model.rxns[activePert.ref]?.n || S.model.rxns[activePert.ref]?.id || ""))
        : (S.perturb.length === 1 ? (S.perturb[0].type === "gene" ? geneSymbol(S.perturb[0].ref) : S.model.rxns[S.perturb[0].ref]?.n) : S.perturb.map((x) => (x.type === "gene" ? geneSymbol(x.ref) : S.model.rxns[x.ref]?.id)).join(" + "));
    }
  } else if (refresh && RR.mode === "reverse") {
    const seeds = perturbationSeedRxns(S.model, S.perturb);
    RR.sourceRxns = seeds.rxns;
    RR.perturbedGenes = [...seeds.genes];
  }

  RR.result = analyzeFluxRerouting(
    { model: S.model, index: S.index, vRef: f.ref.v, vCur: f.v },
    {
      mode: RR.mode,
      seedRxns: RR.seedRxns,
      sourceRxns: RR.sourceRxns,
      perturbedGenes: RR.perturbedGenes,
      maxHops: RR.maxHops,
      includeCofactors: RR.includeCofactors,
    },
  );
  const adaptiveCenter = S.adaptive
    ? (RR.adaptiveCenter || (RR.seedRxns[0] !== undefined ? { type: "rxn", ref: RR.seedRxns[0] } : null))
    : null;
  const { scene, rxnNodeIdx } = buildRerouteScene({ model: S.model, index: S.index }, RR.result, { adaptiveCenter });
  RR.rxnNodeIdx = rxnNodeIdx;

  if (!refresh && !NAV.restoring) {
    if (S.sel && S.sel.type !== "reroute") descend({ type: "reroute" });
    else navPush();
  }
  S.view = { kind: "focus", ss: -1, center: { type: "reroute", ref: `${RR.mode}:${RR.title}` } };
  $("listView").hidden = true;
  if (scene) {
    map.setScene(scene, refresh);
    if (!refresh) map.fit(false, true);
  } else {
    map.setScene({ kind: "empty", nodes: [], edges: [] }, true);
  }
  S.sel = { type: "reroute" };
  renderCrumbs();
  applyFrame();
  renderDetails();
}

function rerouteHtml() {
  const { model } = S, res = RR.result, f = frame();
  const titleTxt = RR.mode === "forward"
    ? t("rr.fwdTitle", { name: RR.title || "?" })
    : t("rr.revTitle", { name: RR.title || "?" });
  let h = `<div class="kind">${esc(t("rr.kind"))}</div><h3>${esc(titleTxt)}</h3>`;

  // Live controls: search depth + private cofactors toggle
  h += `<div class="pq-live">`
    + `<div class="pq-live-row">`
    + `<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)"><span>${esc(t("rr.hops"))}</span>`
    + `<select id="rrLiveHops">${[2, 3, 4, 5].map((k) => `<option value="${k}"${RR.maxHops === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>`
    + `<label class="pq-chk" style="margin:0"><input type="checkbox" id="rrLiveCof"${RR.includeCofactors ? " checked" : ""}> <span>${esc(t("rr.privCof"))}</span></label>`
    + `</div>`
    + `</div>`;

  if (!res || !f?.ref) return h + `<p class="meta">${esc(t("rr.noRef"))}</p>`;

  if (res.reason === "isoenzymeBuffered") {
    const isos = (res.isoenzymes || []).map((g) => `<code>${esc(geneSymbol(g))}</code>`).join(", ");
    h += `<div class="note warnbox">${t("rr.isoBuffered", { genes: isos || "?" })}</div>`;
    if (res.isoenzymes?.length) {
      h += `<div class="rr-iso-acts">` + res.isoenzymes.map((g) => `<button type="button" data-rr-addgene="${esc(g)}">${esc(t("rr.addIsoBtn", { gene: geneSymbol(g) }))}</button>`).join("") + `</div>`;
    }
    return h;
  }
  if (res.reason === "noFluxChange") {
    return h + `<div class="note">${esc(t("rr.noFluxChange"))}</div>`;
  }
  if (res.reason === "noDirectBridge") {
    const j0 = RR.seedRxns[0];
    h += `<div class="note warnbox">${esc(t("rr.noBridge"))}</div>`;
    if (j0 !== undefined) {
      h += `<div class="actions"><button type="button" id="rrCheckFva">${esc(t("rr.checkFva"))}</button><button type="button" data-go="rxn:${j0}">${esc(t("rr.openRxn"))}</button></div>`;
    }
  } else if (res.reason === "isolatedDrop") {
    h += `<div class="note">${esc(t("rr.isolatedDrop"))}</div>`;
  }

  // Deterministic mechanism findings
  if (res.findings?.length) {
    h += `<div class="rr-findings">`;
    for (const fn of res.findings.slice(0, 8)) {
      const rObj = model.rxns[fn.rxn];
      const rLbl = `<span class="linkish" data-go="rxn:${fn.rxn}">${esc(rObj.id)}</span>`;
      if (fn.kind === "isoenzymeBypass") {
        const bObj = model.rxns[fn.ofRxn];
        const bLbl = `<span class="linkish" data-go="rxn:${fn.ofRxn}">${esc(bObj.id)}</span>`;
        const isos = fn.isoenzymes.map((g) => `<b>${esc(geneSymbol(g))}</b>`).join(", ");
        h += `<div class="rr-find iso" data-rr-hover="${fn.rxn}"><span class="rr-badge">${esc(t("rr.role.isoenzymeBypass"))}</span>${t("rr.findIso", { pct: fn.pct ?? "—", blocked: bLbl, alt: rLbl, genes: isos })}</div>`;
      } else if (fn.kind === "parallelBypass") {
        const bObj = model.rxns[fn.ofRxn];
        const bLbl = `<span class="linkish" data-go="rxn:${fn.ofRxn}">${esc(bObj.id)}</span>`;
        h += `<div class="rr-find iso" data-rr-hover="${fn.rxn}"><span class="rr-badge">${esc(t("rr.role.parallelBypass"))}</span>${t("rr.findParallel", { pct: fn.pct ?? "—", blocked: bLbl, alt: rLbl })}</div>`;
      } else if (fn.kind === "cofactorRecycler") {
        const cofTxt = fn.cofactors.map(esc).join(" / ");
        const partTxt = fn.partners.map((pj) => `<span class="linkish" data-go="rxn:${pj}">${esc(model.rxns[pj].id)}</span>`).join(", ");
        h += `<div class="rr-find cof" data-rr-hover="${fn.rxn}"><span class="rr-badge">${esc(t("rr.role.cofactorRecycler"))}</span>${t("rr.findCof", { rxn: rLbl, cof: cofTxt, partners: partTxt })}</div>`;
      } else if (fn.kind === "altRoute") {
        h += `<div class="rr-find" data-rr-hover="${fn.rxn}"><span class="rr-badge">${esc(t("rr.role.altRoute"))}</span>${t("rr.findAlt", { rxn: rLbl, name: esc(rObj.n || rObj.id), dv: (fn.dv >= 0 ? "+" : "") + fmtFlux(fn.dv) })}</div>`;
      }
    }
    h += `</div>`;
  }

  // 1-click button to also knock down any bypassing OR isoenzyme (e.g. SCD5!)
  if (res.bypassGenes?.length) {
    const newGenes = res.bypassGenes.filter((g) => !S.perturb.some((p) => p.type === "gene" && p.ref === g));
    if (newGenes.length) {
      h += `<div class="rr-iso-acts">`
        + newGenes.map((g) => `<button type="button" class="primary" data-rr-addgene="${esc(g)}">${esc(t("rr.addIsoBtn", { gene: geneSymbol(g) }))}</button>`).join("")
        + `</div>`;
    }
  }

  if (res.mets?.some((m) => m.kind === "cofactor")) {
    h += `<div class="rr-leg-note">${esc(t("rr.dashLegend"))}</div>`;
  }

  // Complementary detail table ("View detail in table")
  if (res.rxns?.length) {
    const refLbl = f.ref.scen ? esc(f.ref.scen.name) : esc(t("rxn.ref"));
    const rowsHtml = res.rxns.map((x) => {
      const sign = x.dv > 0 ? "+" : "";
      const roleKey = `rr.role.${x.role}`;
      const roleTxt = t(roleKey);
      return `<tr data-go="rxn:${x.j}" data-rr-hover="${x.j}" title="${esc(x.id + " · " + x.name + (x.sub ? " (" + x.sub + ")" : ""))}">`
        + `<td><b>${esc(x.id)}</b><div class="meta" style="margin:0;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.name)}</div></td>`
        + `<td><span class="rr-role ${esc(x.role)}">${esc(roleTxt)}</span></td>`
        + `<td class="rr-gpr" title="${esc(x.gpr)}">${esc(x.gpr || "—")}</td>`
        + `<td class="num">${fmtFlux(x.vRef)} → <b>${fmtFlux(x.vCur)}</b><div class="meta" style="margin:0">Δ ${sign}${fmtFlux(x.dv)}</div></td>`
        + `</tr>`;
    }).join("");
    h += `<details class="rr-tbl-det" id="rrTblDet"${RR.showTable ? " open" : ""}>`
      + `<summary><span>${esc(t("rr.tableTitle", { n: res.rxns.length }))}</span><button type="button" class="link" id="rrCopyTsv">${esc(t("rr.copyTsv"))}</button></summary>`
      + `<div class="rr-tbl-wrap"><table class="rr-tbl"><thead><tr>`
      + `<th>${esc(t("rr.thRxn"))}</th><th>${esc(t("rr.thRole"))}</th><th>GPR</th><th class="num">${refLbl} → ${esc(t("rr.thNow"))}</th>`
      + `</tr></thead><tbody>${rowsHtml}</tbody></table></div></details>`;
  }

  return h;
}

/** Browse all reactions in the model sharing an enzymatic / moiety tag (e.g. Carboxylation). */
function rxnTagHtml(tagId) {
  const { model } = S, f = frame();
  const idx = rxnTagIndex();
  const all = idx?.rxnsByTag?.get(tagId) || [];
  const activeCount = f?.v ? all.filter((j) => Math.abs(f.v[j]) > 1e-9).length : 0;
  const q = RTAG_UI.filter.trim().toLowerCase();
  let list = all;
  if (RTAG_UI.activeOnly && f?.v) list = list.filter((j) => Math.abs(f.v[j]) > 1e-9);
  if (q) {
    list = list.filter((j) => {
      const r = model.rxns[j];
      return (r.n || "").toLowerCase().includes(q)
        || (r.id || "").toLowerCase().includes(q)
        || (model.subsystems[r.ss] || "").toLowerCase().includes(q);
    });
  }
  const sorted = list.slice().sort((a, b) => (f?.v ? Math.abs(f.v[b]) - Math.abs(f.v[a]) : 0) || (model.rxns[a].n || "").localeCompare(model.rxns[b].n || ""));
  const shown = sorted.slice(0, 100);

  let h = `<div class="kind">${esc(t("rtag.kind"))}</div><h3>${esc(t("rtag." + tagId))}</h3>`
    + `<p class="hint">${esc(t("rtag.desc." + tagId))}</p>`
    + `<div class="meta">${t("rtag.meta", { total: all.length, active: activeCount })}</div>`
    + `<div class="rtag-bar">`
    + `<input type="search" id="rtagFilter" value="${esc(RTAG_UI.filter)}" placeholder="${esc(t("rtag.filterPh"))}" autocomplete="off">`
    + `<label class="pq-chk"><input type="checkbox" id="rtagActiveOnly"${RTAG_UI.activeOnly ? " checked" : ""}> <span>${esc(t("rtag.activeOnly"))}</span></label>`
    + `</div>`;

  if (!shown.length) {
    h += `<p class="meta">${esc(t("rtag.none"))}</p>`;
  } else {
    h += `<div class="reg-list">`
      + shown.map((j) => {
        const r = model.rxns[j], v = f?.v ? f.v[j] : 0, act = Math.abs(v) > 1e-9;
        const ssName = model.subsystems[r.ss] || "";
        return `<div class="reg-row ${act ? "reg-up" : "flat"}" data-go="rxn:${j}" title="${esc(r.id + " · " + ssName)}">`
          + `<span class="reg-arrow">${act ? "→" : "·"}</span>`
          + `<span class="nm">${esc(r.n || r.id)}</span>`
          + `<span class="val">${act ? fmtFlux(Math.abs(v)) : "0"}</span>`
          + `<span class="reg-genes">${esc(r.id)}${ssName ? ` · ${esc(ssName)}` : ""}</span></div>`;
      }).join("") + `</div>`;
    if (sorted.length > shown.length) h += `<p class="hint">${t("rtag.more", { n: sorted.length - shown.length })}</p>`;
  }

  const others = RXN_TAGS.filter((x) => x.id !== tagId && (idx?.rxnsByTag?.get(x.id)?.length || 0) > 0);
  if (others.length) {
    h += `<h4>${esc(t("rtag.otherTypes"))}</h4><div class="rxn-tags">`
      + others.map((x) => `<button type="button" class="rtag-chip g-${x.group}" data-rxntag="${x.id}">${esc(t("rtag." + x.id))} <span class="rt-n">${idx.rxnsByTag.get(x.id).length}</span></button>`).join("")
      + `</div>`;
  }
  return h;
}

// ---------------------------------------------------------------- worked examples ----
// The demo library (js/ui/demos.js). A demo is replayed through the application's own functions, so it
// cannot drift from what the application really does, and then handed to the walkthrough.

const designPresetCache = new Map();

/** Everything a demo is allowed to do, each one the function a click would reach. */
function demoApi() {
  const settle = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const DLG_IDS = { exo: "exoDialog", mtb: "mtbDialog", reg: "regDialog", rna: "rnaDialog", prot: "protDialog", medcalc: "medCalcDialog", editRxn: "rxnDialog", editMet: "metDialog" };
  const closeAllDialogs = () => {
    for (const id of Object.values(DLG_IDS)) if ($(id)?.open) $(id).close();
    document.querySelector("dialog.design[open]")?.close();
  };
  // Non-destructive modal & view switcher for tour Back/Next: re-opens dialogs, zooms pathways, or selects hits.
  // Entered forwards, each change is acted out first by the director (js/ui/director.js): the pointer goes to the
  // control a user would use and clicks it, then the change is made through the same function that control calls.
  const D = director;
  const OPENERS = { exo: "#exoOpen", mtb: "#mtbOpen", reg: "#regOpen", rna: "#rnaOpen", prot: "#protOpen" };
  const tabName = (tk) => t(`tab.${tk}`);
  const reveal = (el) => {
    if (!el) return;
    const sec = el.closest("section.fold"); if (sec?.classList.contains("folded")) { sec.classList.remove("folded"); sec.querySelector("h2")?.setAttribute("aria-expanded", "true"); }
    const det = el.closest("details"); if (det && !det.open) det.open = true;
  };
  const toTask = async (tk) => {
    if (!tk || $("left")?.dataset.task === tk) return;
    await D.cue(`#taskTabs button[data-task="${tk}"]`, { label: tabName(tk) });
    setTask(tk); await settle();
  };
  const sectionTask = (sel) => document.querySelector(sel)?.closest("section[data-task]")?.dataset.task || null;
  const busyRun = (label) => D.busy(async () => { await run(); if (S.poolMode !== "none") await runPoolPred(); }, label);
  // a pathway can have a node in several compartments (Human-GEM files the ER and peroxisomal pyrophosphatase under
  // Oxidative phosphorylation): point at the largest one, where the pathway really is
  const subOf = (ss) => {
    let best = -1;
    map.scene?.nodes?.forEach((n, i) => { if (n.type === 2 && n.ss === ss && !n.listOnly && (best < 0 || (n.size || 0) > (map.scene.nodes[best].size || 0))) best = i; });
    return best;
  };
  const nodeAt = (i) => () => (i >= 0 ? map.screenOf(i) : null);
  const goGlobal = async () => {
    if (S.view?.kind === "global") return;
    await D.cue("#crumbs a", { label: $("crumbs")?.querySelector("a")?.textContent || "" });
    S.sel = null; openGlobal(); renderDetails();
    if (D.active) { map.arrive(false, 1.6); await D.pause(450); }
    await settle();
  };
  const describeStep = (step, ctx = {}) => {
    if (!step || step.intro) return [];
    const out = [];
    if (step.editMode === true && !S.editMode) out.push(t("tour.act.editOn"));
    if (step.open) {
      if (step.open === "editRxn") out.push(t("tour.act.editRxn", { id: step.editId || "" }));
      else if (step.open === "editMet") out.push(t("tour.act.editMet", { id: step.editId || "" }));
      else if (step.open === "medcalc") {
        if (!$(DLG_IDS.medcalc)?.open || step.calcPrefill) out.push(t("tour.act.medcalc", { met: step.calcMet || "" }));
      } else if (step.open === "design") {
        if (!document.querySelector("dialog.design[open]")) out.push(t("tour.act.design", { rxn: step.designRxn || "" }));
      } else if (DLG_IDS[step.open]) {
        const wasOpen = !!$(DLG_IDS[step.open])?.open;
        if (!wasOpen || (step.open === "prot" && step.protTab)) {
          const btn = OPENERS[step.open] ? $(OPENERS[step.open].slice(1)) : null;
          out.push(t("tour.act.dlg", { name: btn?.textContent?.trim() || step.open }));
        }
      }
    }
    if (step.exoCond && $("exoDialog")?.open && $("exoCond")?.value !== step.exoCond) out.push(t("tour.act.exoCond", { name: step.exoCond }));
    if (step.exoCheck && $("exoDialog")?.open && !$("exoFit")?.textContent?.trim()) out.push(t("tour.act.exoCheck"));
    if (!step.open && ctx.task && $("left")?.dataset.task !== ctx.task) {
      const tb = document.querySelector(`#taskTabs button[data-task="${ctx.task}"]`);
      out.push(t("tour.act.tab", { tab: tb?.textContent?.trim() || ctx.task }));
    }
    if (step.ensurePerturb && S.model) {
      const ep = step.ensurePerturb;
      const ref = ep.type === "rxn" ? S.index?.rxnIndex?.get(ep.id) : ep.id;
      const ex = ref !== undefined ? S.perturb.find((p) => p.type === ep.type && p.ref === ref) : null;
      if (ref !== undefined && (!ex || ex.a !== (ep.a ?? 0))) out.push(t("tour.act.pertOn", { id: ep.id }));
    }
    if (step.dropPerturb && S.model) {
      const dp = step.dropPerturb;
      const ref = dp.type === "rxn" ? S.index?.rxnIndex?.get(dp.id) : dp.id;
      if (ref !== undefined && S.perturb.some((p) => p.type === dp.type && p.ref === ref)) out.push(t("tour.act.pertOff", { id: dp.id }));
    }
    if (step.showScenario) {
      const sc = S.scenarios.find((x) => x.ctx.slug === S.slug && x.name === step.showScenario);
      if (sc && S.shown !== sc.id) out.push(t("tour.act.scenario", { name: sc.name }));
    }
    if (step.compareWith !== undefined) {
      const refSc = step.compareWith ? S.scenarios.find((x) => x.ctx.slug === S.slug && x.name === step.compareWith) : null;
      const wantId = refSc ? refSc.id : null;
      if (S.compare !== wantId) out.push(refSc ? t("tour.act.compare", { name: refSc.name }) : t("tour.act.compareOff"));
    }
    if (step.cmpView && S.cmpView !== step.cmpView) {
      const b = document.querySelector(`#cmpViews button[data-v="${step.cmpView}"]`);
      out.push(t("tour.act.cmpView", { v: b?.textContent?.trim() || step.cmpView }));
    }
    if (step.layer && S.layer !== step.layer) out.push(t("tour.act.layer", { layer: t(`layer.${step.layer}`) }));
    if (step.frameTime !== undefined && S.result?.frames?.length > 1) {
      let best = 0, bestD = Infinity;
      S.result.frames.forEach((f, idx) => { const d = Math.abs(f.t - step.frameTime); if (d < bestD) { bestD = d; best = idx; } });
      if (S.frameIdx !== best) out.push(t("tour.act.time", { t: fmtTime(S.result.frames[best].t) }));
    }
    if (step.view === "reroute" && S.view?.center?.type !== "reroute") out.push(t("tour.act.reroute"));
    else if (step.view === "sub" && step.pathway && S.model?.subsystems) {
      const want = step.pathway.toLowerCase();
      let ss = S.model.subsystems.findIndex((x) => x.toLowerCase() === want);
      if (ss < 0) ss = S.model.subsystems.findIndex((x) => x.toLowerCase().includes(want));
      const here = (S.view?.kind === "sub" || S.view?.kind === "list" || S.view?.kind === "focus") && S.view.ss === ss;
      if (ss >= 0 && !here) out.push(t("tour.act.pathway", { name: S.model.subsystems[ss] }));
    } else if (step.view === "global" && S.view?.kind !== "global") out.push(t("tour.act.global"));
    if (step.plot && (!$("plotDock") || $("plotDock").hidden)) out.push(t("tour.act.plot"));
    if (step.selectRxn && S.index?.rxnIndex) {
      const j = S.index.rxnIndex.get(step.selectRxn);
      if (j !== undefined && !(S.sel?.type === "rxn" && S.sel.rxn === j)) out.push(t("tour.act.rxn", { id: step.selectRxn }));
    } else if (step.selectMet && S.model?.mets) {
      const low = String(step.selectMet).toLowerCase();
      const cand = S.model.mets.map((m, i) => [i, m]).filter(([, m]) => !m.removed && S.model.bases[m.b].n.toLowerCase() === low);
      const pick = cand.find(([, m]) => m.c === "m") || cand.find(([, m]) => m.c === "c") || cand[0];
      if (pick && !(S.sel?.type === "met" && S.sel.met === pick[0])) out.push(t("tour.act.met", { name: S.model.bases[pick[1].b].n }));
    }
    return out;
  };
  const onStep = async (step, ctx = {}) => {
    const stop = () => !!ctx.cancelled?.();
    if (step.editMode !== undefined && S.editMode !== !!step.editMode) {
      if (step.editMode) await D.cue("#editBtn", { label: t("dir.editOn") });
      if (stop()) return;
      S.editMode = !!step.editMode;
      $("editBtn")?.classList.toggle("on", S.editMode);
      editor.render();
      renderDetails();
    }
    if (step.open !== undefined) {
      if (!step.open) { closeAllDialogs(); await settle(); }
      else if (step.open === "editMet" || step.open === "editRxn") {
        const already = $(DLG_IDS[step.open])?.open;
        for (const [k, id] of Object.entries(DLG_IDS)) if (k !== step.open && $(id)?.open) $(id).close();
        document.querySelector("dialog.design[open]")?.close();
        const isMet = step.open === "editMet";
        const i = S.edits.findIndex((op) => (isMet ? op.op === "addMet" && (op.id === step.editId || op.name === step.editId) : (op.op === "addRxn" || op.op === "editRxn") && op.id === step.editId));
        if (!already || D.active) {
          if (D.active && $(DLG_IDS[step.open])?.open) { $(DLG_IDS[step.open]).close(); await settle(); }
          await toTask("sim");
          const row = document.querySelector(`#editList .editrow[data-opid="${CSS.escape(step.editId || "")}"]`);
          reveal(row);
          await D.cue(row?.querySelector("button:not([hidden])") || row, { label: `✎ ${step.editId}` });
        }
        if (isMet) editor.openMetDialog(i >= 0 ? { op: S.edits[i], index: i } : {});
        else editor.openRxnDialog(i >= 0 ? { op: S.edits[i], index: i } : {});
        await settle();
      } else if (step.open === "design") {
        for (const id of Object.values(DLG_IDS)) if ($(id)?.open) $(id).close();
        const rxn = step.designRxn && S.index?.rxnIndex ? S.index.rxnIndex.get(step.designRxn) : null;
        let preset = null;
        if (step.designPreset) {
          if (designPresetCache.has(step.designPreset)) preset = designPresetCache.get(step.designPreset);
          else {
            try {
              const resp = await fetch(step.designPreset);
              if (resp.ok) { preset = await resp.json(); designPresetCache.set(step.designPreset, preset); }
            } catch { /* fall back to live run */ }
          }
        }
        if (!document.querySelector("dialog.design[open]")) { await toTask(sectionTask("#designBtn")); reveal($("designBtn")); await D.cue("#designBtn", { label: $("designBtn")?.textContent?.trim() || "" }); }
        await D.busy(async () => { await design.openFor({ mode: step.designMode || "B", rxn: rxn ?? null, autoRun: !!step.designAutoRun, preset }); await settle(); });
      } else {
        document.querySelector("dialog.design[open]")?.close();
        const targetId = DLG_IDS[step.open];
        if (targetId) {
          for (const [k, id] of Object.entries(DLG_IDS)) if (k !== step.open && $(id)?.open) $(id).close();
          const wasOpen = $(targetId)?.open;
          if (!wasOpen) {
            if (step.open === "medcalc") {
              await toTask("sim");
              const want = step.calcMet ? String(step.calcMet).toLowerCase() : null;
              const it = want && S.model ? S.supplies.find((x) => !x.unlimited && S.model.bases[S.model.mets[x.met].b].n.toLowerCase() === want) : null;
              const row = it ? document.querySelector(`#secMedium .supply[data-met="${it.met}"]`) : null;
              reveal(row);
              await D.cue(row?.querySelector(".calc") || row, { label: t("medcalc.btnTitle") });
            } else if (OPENERS[step.open]) {
              await toTask(sectionTask(OPENERS[step.open]));
              reveal($(OPENERS[step.open].slice(1)));
              await D.cue(OPENERS[step.open], { label: $(OPENERS[step.open].slice(1))?.textContent?.trim() || "" });
            }
          }
          if (step.open === "prot" && step.protTab) {
            const tabSel = `#protDialog [data-ptab="${step.protTab}"], #protDialog [data-tab="${step.protTab}"]`;
            if (wasOpen) await D.cue(tabSel, { label: document.querySelector(tabSel)?.textContent?.trim() || "" });
            if (stop()) return;
            setProtTab(step.protTab);
          }
          if (step.open === "rna" && RNA.kept?.text && (!RNA.table || $("rnaParsed")?.hidden)) {
            readRnaText(RNA.kept.text, RNA.kept.file || "sample.tsv");
          }
          if (step.open === "medcalc") {
            const want = step.calcMet ? String(step.calcMet).toLowerCase() : null;
            const targetIt = want && S.model
              ? S.supplies.find((it) => !it.unlimited && S.model.bases[S.model.mets[it.met].b].n.toLowerCase() === want)
              : null;
            if (!wasOpen || step.calcPrefill) openMedCalcDialog(targetIt, step.calcPrefill || null);
            await settle();
          } else if (step.open === "reg") {
            if (!$("regDialog")?.open || !$("regMeta")?.textContent?.trim()) await D.busy(() => openRegDialog());
            await settle();
          } else {
            const dlg = $(targetId);
            if (dlg && !dlg.open) dlg.showModal();
            await settle();
          }
        }
      }
    }
    // the medium-data dialog: show another condition of the table, and run its consistency fit, as a user would
    if (step.exoCond && $("exoDialog")?.open && $("exoCond").value !== step.exoCond
        && [...$("exoCond").options].some((o) => o.value === step.exoCond)) {
      await D.cue("#exoCond", { label: step.exoCond });
      $("exoCond").value = step.exoCond;
      $("exoCond").onchange();
      await settle();
    }
    if (step.exoCheck && $("exoDialog")?.open && !$("exoCheck").disabled && !$("exoFit").textContent.trim()) {
      await D.cue("#exoCheck", { label: $("exoCheck").textContent.trim() });
      await D.busy(() => exoCheck());
      await settle();
    }
    if (stop()) return;
    // the left-panel tab of the step (dialogs are above it, and choose their own)
    if (!step.open) await toTask(ctx.task);
    if (stop()) return;
    const checkbox = async (id, want) => {
      const cb = $(id);
      if (cb && cb.checked !== want) await D.cue(cb.closest("label") || cb, { label: cb.closest("label")?.textContent?.trim() || "" });
      if (cb) cb.checked = want;
    };
    if (step.inactive !== undefined && map?.options) {
      await checkbox("optInactive", !!step.inactive);
      map.options.inactive = !!step.inactive;
    }
    if (step.blocked !== undefined && map?.options) {
      await checkbox("optBlocked", !!step.blocked);
      map.options.blocked = !!step.blocked;
    }
    let adaptiveChanged = false;
    if (step.adaptive !== undefined && S.adaptive !== !!step.adaptive) {
      await checkbox("optAdaptive", !!step.adaptive);
      S.adaptive = !!step.adaptive;
      adaptiveChanged = true;
    }
    let pertChanged = false, pertLabel = "";
    if (step.ensurePerturb && S.model) {
      const ep = step.ensurePerturb;
      const ref = ep.type === "rxn" ? S.index?.rxnIndex?.get(ep.id) : ep.id;
      if (ref !== undefined) {
        const ex = S.perturb.find((p) => p.type === ep.type && p.ref === ref);
        const targetA = ep.a ?? 0;
        if (!ex) { S.perturb.push({ type: ep.type, ref, a: targetA }); pertChanged = true; }
        else if (ex.a !== targetA) { ex.a = targetA; pertChanged = true; }
        pertLabel = t("dir.koOn", { x: ep.id });
      }
    }
    if (step.dropPerturb && S.model) {
      const dp = step.dropPerturb;
      const ref = dp.type === "rxn" ? S.index?.rxnIndex?.get(dp.id) : dp.id;
      const before = S.perturb.length;
      if (ref !== undefined) S.perturb = S.perturb.filter((p) => !(p.type === dp.type && p.ref === ref));
      if (S.perturb.length !== before) { pertChanged = true; pertLabel = t("dir.koOff", { x: dp.id }); }
    }
    if (pertChanged) {
      await toTask("sim");
      if (stop()) return;
      reveal($("perturbList"));
      await D.cue("#perturbList, #secPerturb", { label: pertLabel });
      if (stop()) return;
      renderPerturb();
      await D.cue("#runBtn", { label: t("h.run") });
      if (stop()) return;
      await busyRun();
      if (stop()) return;
    }
    if (step.showScenario) {
      const sc = S.scenarios.find((x) => x.ctx.slug === S.slug && x.name === step.showScenario);
      if (sc && S.shown !== sc.id) {
        await toTask("cmp");
        if (stop()) return;
        if (D.active) { reveal($("cmpPick")?.hidden ? $("scenarioList") : $("cmpShow")); await settle(); }
        if (stop()) return;
        await D.cue("#cmpShow, #scenarioList", { label: sc.name });
        if (stop()) return;
        if (S.compare === sc.id) S.compare = null;
        await D.busy(async () => { await showScenario(sc, false); if (S.poolMode !== "none") await runPoolPred(); });
        if (stop()) return;
      }
    }
    if (step.compareWith !== undefined) {
      const refSc = step.compareWith ? S.scenarios.find((x) => x.ctx.slug === S.slug && x.name === step.compareWith) : null;
      const wantId = refSc ? refSc.id : null;
      if (S.compare !== wantId) {
        await toTask("cmp");
        if (stop()) return;
        if (D.active) { reveal($("cmpRef")); await settle(); }
        if (stop()) return;
        await D.cue("#cmpRef", { label: refSc ? refSc.name : t("cmp.noneOpt") });
        if (stop()) return;
        compare.setCompare(wantId);
        if (S.poolMode !== "none") await D.busy(() => runPoolPred());
        if (stop()) return;
      }
    }
    if (step.grouping && S.grouping !== step.grouping) {
      await D.cue("#groupSel");
      S.grouping = step.grouping;
      if ($("groupSel")) $("groupSel").value = step.grouping;
      applyFrame();
    }
    if (step.cmpView && S.cmpView !== step.cmpView) {
      const b = document.querySelector(`#cmpViews button[data-v="${step.cmpView}"]`);
      await D.cue(b, { label: b?.textContent?.trim() || "" });
      S.cmpView = step.cmpView;
      applyFrame();
    }
    if (step.layer && S.layer !== step.layer) {
      await D.cue("#layerSel", { label: t(`layer.${step.layer}`) });
      try { setLayer(step.layer); } catch { /* layer unavailable */ }
    } else if (step.layer) {
      try { setLayer(step.layer); } catch { /* layer unavailable */ }
    }
    let cofChanged = false;
    if (step.includeCofactors !== undefined && RR.includeCofactors !== !!step.includeCofactors) {
      RR.includeCofactors = !!step.includeCofactors;
      cofChanged = true;
    }
    if (step.frameTime !== undefined && S.result?.frames?.length > 1) {
      stopPlay();
      let best = 0, bestD = Infinity;
      S.result.frames.forEach((f, idx) => { const d = Math.abs(f.t - step.frameTime); if (d < bestD) { bestD = d; best = idx; } });
      if (S.frameIdx !== best) {
        await D.drag("#timeSlider", best, (k) => {
          S.frameIdx = k;
          if ($("timeSlider")) $("timeSlider").value = k;
          applyFrame();
        }, { label: fmtTime(S.result.frames[best].t) });
        if (stop()) return;
        renderDetails();
      }
    }
    if (stop()) return;
    if (step.view === "reroute") {
      if (S.view?.center?.type !== "reroute") {
        await toTask("sim");
        reveal($("perturbList"));
        await D.cue("#perturbList .pert-why", { label: t("rr.compTip") });
        await D.busy(() => openPerturbCompensation(S.perturb[0] || null));
        if (D.active) map.arrive(false, 0.5);
      } else if (adaptiveChanged || pertChanged || cofChanged) { await D.busy(async () => runReroute(true)); map.fit(true, false); }
      if (step.showTable !== undefined && RR.showTable !== step.showTable) {
        await D.cue("#rrTblDet summary, #rrTblDet");
        RR.showTable = step.showTable;
        renderDetails();
      }
      await settle();
    } else if (step.view === "sub" && step.pathway && S.model?.subsystems) {
      const want = step.pathway.toLowerCase();
      let ss = S.model.subsystems.findIndex((x) => x.toLowerCase() === want);
      if (ss < 0) ss = S.model.subsystems.findIndex((x) => x.toLowerCase().includes(want));
      const here = (S.view?.kind === "sub" || S.view?.kind === "list" || S.view?.kind === "focus") && S.view.ss === ss;
      if (ss >= 0 && !here) {
        if (D.active) {
          // as a user would: back to the overview, double-click the pathway's group, and the camera goes in
          if (subOf(ss) < 0) await goGlobal();
          const i = subOf(ss);
          if (i >= 0) {
            map.focusNode(i, Math.max(map.cam.z, (map.homeZoom || 1) * 1.15));
            await D.pause(380);
            await D.cue(nodeAt(i), { label: S.model.subsystems[ss], double: true, hold: 60 });
            map.zoomTowards(i, 3);
            await D.pause(320);
          } else {
            await D.type("#search", S.model.subsystems[ss], { label: t("dir.search") });
            await D.pause(250);
            const inp = $("search"); if (inp) { inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.blur(); }
          }
        }
        openSubsystem(ss);
        renderDetails();
        if (D.active) { map.arrive(true, 0.4); await D.pause(500); }
        if (stop()) return;
      } else if (ss >= 0 && here) renderDetails();
      await settle();
    } else if (step.view === "global" && S.view?.kind !== "global") {
      await goGlobal();
    }
    if (stop()) return;
    // the time-course plot for the step: { series: [...], log, open } as stored by tplot.getState()
    if (step.plot) {
      if (!$("plotDock") || $("plotDock").hidden) await D.cue("#plotBtn", { label: t("tp.open") });
      tplot?.setState({ open: true, ...step.plot });
      await D.pause(300);
    } else if (step.plot === false && tplot?.getState().open) tplot.setState({ open: false });
    if (step.selectRxn && S.index?.rxnIndex) {
      const j = S.index.rxnIndex.get(step.selectRxn);
      if (j !== undefined && !(S.sel?.type === "rxn" && S.sel.rxn === j)) {
        const i = map.findNode(1, j);
        if (i >= 0) await D.cue(nodeAt(i), { label: S.model.rxns[j].id });
        gotoReaction(j); await settle();
        await D.pause(350);
      }
    } else if (step.selectMet && S.model?.mets) {
      const low = String(step.selectMet).toLowerCase();
      const cand = S.model.mets.map((m, i) => [i, m]).filter(([, m]) => !m.removed && S.model.bases[m.b].n.toLowerCase() === low);
      const pick = cand.find(([, m]) => m.c === "m") || cand.find(([, m]) => m.c === "c") || cand[0];
      if (pick) {
        if (!(S.sel?.type === "met" && S.sel.met === pick[0])) {
          const i = map.findNode(0, pick[0]);
          if (i >= 0) await D.cue(nodeAt(i), { label: S.model.bases[pick[1].b].n });
        }
        if (step.scrollDetails) S.detFold.delete("met.results");
        S.sel = { type: "met", met: pick[0] };
        renderDetails();
        await settle();
        if (step.scrollDetails) {
          await new Promise((r) => setTimeout(r, 70));
          const el = $("details")?.querySelector(step.scrollDetails);
          if (el) el.scrollIntoView({ behavior: D.active ? "smooth" : "instant", block: "nearest" });
          await settle();
        }
      }
    }
  };
  let lastScId = null;
  return {
    note: (msg) => console.warn(msg),
    task: async (name) => { setTask(name); await settle(); },
    model: async (slug) => { if (S.slug !== slug) await loadModel(slug); },
    medium: async (id) => { if (mediumExists(id)) loadMedium(id, false); await settle(); },
    measured: async (id) => { loadMeasured(id, false); await settle(); },
    context: async (id, mode) => { setContext(id, mode, false); await settle(); },
    objective: async (objId) => {
      const o = OBJECTIVES.find((x) => x.id === objId);
      const j = o ? objectiveIndex(S.model, S.index, o) : -1;
      if (j >= 0) { S.cfg.objective = j; renderObjective(); renderSecondary(); }
      await settle();
    },
    perturb: async (type, target, activity) => {
      addPerturb(type, type === "gene" ? target : S.index.rxnIndex.get(target));
      if (activity !== undefined) { const p = S.perturb[S.perturb.length - 1]; if (p) p.a = +activity; }
      renderPerturb(); await settle();
    },
    clearPerturb: async () => { S.perturb = []; renderPerturb(); renderMeasured(); await settle(); },
    tracer: async (id) => { await applyLibraryTracer(id); await settle(); },
    setConc: async (name, conc) => {
      const low = String(name).toLowerCase();
      const it = S.supplies.find((s) => S.model.bases[S.model.mets[s.met].b].n.toLowerCase() === low);
      if (it) { it.conc = +conc; it.unlimited = false; renderSupplies(); }
      await settle();
    },
    selectMet: async (name) => {
      const low = String(name).toLowerCase();
      // Prefer mitochondrial pool when available (e.g. citrate[m] in TCA tracing), else cytosolic or first match
      const cand = S.model.mets.map((m, i) => [i, m]).filter(([, m]) => !m.removed && S.model.bases[m.b].n.toLowerCase() === low);
      const pick = cand.find(([, m]) => m.c === "m") || cand.find(([, m]) => m.c === "c") || cand[0];
      if (pick) { S.sel = { type: "met", met: pick[0] }; renderDetails(); }
      await settle();
    },
    run: async () => { await run(); },
    saveScenario: async (name) => {
      let nm = name || "WT";
      if (S.scenarios.some((x) => x.name === nm)) {
        let k = 2; while (S.scenarios.some((x) => x.name === `${nm} ${k}`)) k++;
        nm = `${nm} ${k}`;
      }
      const sc = compare.save(nm);
      if (sc) { lastScId = sc.id; S.shown = sc.id; compare.render(); }
      await settle();
    },
    compare: async (id) => {
      const target = id === "last" ? lastScId : id;
      if (target !== undefined) compare.setCompare(target);
      await settle();
    },
    poolMode: async (mode) => {
      const m = mode || "none";
      S.poolMode = m;
      if ($("poolMode")) $("poolMode").value = m;
      if (m === "none") {
        S.poolPred = null; S.poolBusy = false;
        if ($("poolNote")) $("poolNote").textContent = "";
        applyFrame(); renderDetails();
      } else {
        S.sel = null;
        await runPoolPred();
      }
      await settle();
    },
    layer: async (id) => {
      setLayer(id || "flux");
      await settle();
    },
    open: async (which) => {
      const fn = which === "exo" ? openExoDialog : which === "reg" ? openRegDialog : which === "rna" ? openRnaDialog : openMtbDialog;
      await fn(); await settle();
    },
    closeDialogs: async () => { closeAllDialogs(); await settle(); },
    fill: async (id, value) => { const el = $(id); if (el) { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); } await settle(); },
    // Same as fill, but the text comes from a file under data/demos/. A whole-genome RNA-seq table is 75 kB
    // and does not belong inside the application bundle, where every reader would pay for it.
    fillFrom: async (id, path) => {
      const el = $(id);
      if (!el) return;
      const r = await fetch(path);
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      el.value = await r.text();
      el.dispatchEvent(new Event("input", { bubbles: true }));
      await settle();
    },
    click: async (id) => { const el = $(id); if (el) el.click(); await settle(); await settle(); },
    loadRnaText: async (text, name) => { readRnaText(text, name || "sample.tsv"); await settle(); },
    setOverlay: async (on) => {
      const cb = $("mtbOverlay");
      if (cb) { cb.checked = !!on; cb.dispatchEvent(new Event("change", { bubbles: true })); }
      await settle();
    },
    markTopTf: async () => {
      const top = REG.result?.tfs.find((x) => x.metRxns?.size);
      if (top) regMarkTf(top.tf);
      await settle();
    },
    // The stored results of this example (js/core/rescache.js): ?cache=off solves everything live,
    // ?cache=record keeps what is solved so tools/build_demo_cache.mjs can write the file.
    loadCache: async (demo) => {
      const mode = new URLSearchParams(location.search).get("cache");
      if (mode === "record") { RESULTS.record(); return; }
      RESULTS.recording = false;
      if (mode === "off") { RESULTS.clear(); return; }
      await RESULTS.load(`data/demos/cache/${demo.id}.mfcache`);
      // ?cache=extend: keep what is stored and add what this walk still has to solve (tools/build_demo_cache.mjs)
      if (mode === "extend") RESULTS.recording = true;
    },
    importSessionFile: async (url, onSummaryClose) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      const obj = await r.json();
      await importSession(obj, { fileName: url.split("/").pop(), isDemo: true, onSummaryClose });
    },
    showSummaryThenTour: (demo) => {
      closeAllDialogs();
      const sheet = isMobile() ? (s) => (s ? showSheet(s, s === "mMore") : hideSheet()) : undefined;
      openSessionSummary({
        isImport: true,
        fileName: `${demo.id}.json`,
        onClose: () => startTour(demo.steps, { task: setTask, sheet, onStep, describeStep, director }),
      });
    },
    tour: (steps) => {
      const sheet = isMobile() ? (s) => (s ? showSheet(s, s === "mMore") : hideSheet()) : undefined;
      startTour(steps, { task: setTask, sheet, onStep, describeStep, director });
    },
  };
}

/** A question in the page's own style (a native confirm() looks like an error, and blocks the page). */
function askConfirm(text, okLabel = t("ask.ok"), cancelLabel = t("ask.cancel")) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dlg = document.createElement("dialog");
    dlg.className = "ask-dlg";
    dlg.setAttribute("role", "alertdialog");
    dlg.setAttribute("aria-modal", "true");
    const p = document.createElement("p");
    p.id = "askConfirmMsg";
    p.textContent = text;
    dlg.setAttribute("aria-describedby", p.id);
    const row = document.createElement("div"); row.className = "row";
    const no = document.createElement("button"); no.type = "button"; no.textContent = cancelLabel;
    const yes = document.createElement("button"); yes.type = "button"; yes.className = "primary"; yes.textContent = okLabel;
    row.append(no, yes); dlg.append(p, row);
    document.body.appendChild(dlg);
    let settled = false;
    const done = (v) => {
      if (settled) return;
      settled = true;
      if (dlg.open) dlg.close();
      dlg.remove();
      if (prevFocus?.isConnected) prevFocus.focus();
      resolve(v);
    };
    no.onclick = () => done(false); yes.onclick = () => done(true);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) done(false); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === "ArrowLeft" || e.key === "ArrowRight") e.stopPropagation();
    });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); done(false); });
    dlg.showModal(); yes.focus();
  });
}

/** The picker: categorized & tagged worked examples, each linked to its corresponding section in docs.html. */
function openDemoDialog() {
  const filters = $("demoFilters"), list = $("demoList");
  const dl = docsLang();
  let activeCat = "all", activeTag = null;

  const tagCounts = new Map();
  for (const d of DEMOS) for (const tg of d.tags || []) tagCounts.set(tg, (tagCounts.get(tg) || 0) + 1);
  const allTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);

  const renderCard = (d) => {
    const org = d.needs?.model ? t(`demo.org.${d.needs.model}`) : "";
    const tagsHtml = (d.tags || []).map((tg) => `<button type="button" class="demo-tag${activeTag === tg ? " on" : ""}" data-tag="${esc(tg)}">#${esc(t(`demo.tag.${tg}`))}</button>`).join("");
    return `<div class="demo-row"><div class="row"><button type="button" class="link" data-demo="${esc(d.id)}">${esc(t(`demo.${d.id}.title`))}</button>`
      + (org ? `<span class="demo-org">${esc(org)}</span>` : "")
      + `<span class="spacer"></span>`
      + (d.docs ? `<a class="link" href="docs.html?lang=${dl}#${dl}-${esc(d.docs)}" target="_blank" rel="noopener">${esc(t("obj.help"))}</a>` : "")
      + `</div><p class="hint">${esc(t(`demo.${d.id}.what`))}</p><p class="hint cite">${esc(d.cite)}</p>`
      + (tagsHtml ? `<div class="demo-tags">${tagsHtml}</div>` : "") + `</div>`;
  };

  const render = () => {
    const catBtns = [
      `<button type="button" class="demo-cat-btn${activeCat === "all" ? " on" : ""}" data-cat="all">${esc(t("demo.cat.all"))} (${DEMOS.length})</button>`,
      ...DEMO_CATEGORIES.map((c) => {
        const n = DEMOS.filter((d) => d.category === c).length;
        return `<button type="button" class="demo-cat-btn${activeCat === c ? " on" : ""}" data-cat="${c}">${esc(t(`demo.cat.${c}`))} (${n})</button>`;
      }),
    ].join("");
    const tagBtns = allTags.map((tg) => `<button type="button" class="demo-tag${activeTag === tg ? " on" : ""}" data-tag="${esc(tg)}">#${esc(t(`demo.tag.${tg}`))}</button>`).join("");
    if (filters) {
      filters.innerHTML = `<div class="demo-cats">${catBtns}</div><div class="demo-tagbar"><span class="lbl">${esc(t("demo.filter.tags"))}</span>${tagBtns}${activeTag ? ` <button type="button" class="link" data-clear-tag="1">${esc(t("demo.filter.clear"))}</button>` : ""}</div>`;
      filters.querySelectorAll("[data-cat]").forEach((b) => { b.onclick = () => { activeCat = b.dataset.cat; render(); }; });
      filters.querySelectorAll("[data-tag]").forEach((b) => { b.onclick = () => { activeTag = activeTag === b.dataset.tag ? null : b.dataset.tag; render(); }; });
      filters.querySelector("[data-clear-tag]")?.addEventListener("click", () => { activeTag = null; render(); });
    }
    const matched = DEMOS.filter((d) => (activeCat === "all" || d.category === activeCat) && (!activeTag || (d.tags || []).includes(activeTag)));
    if (activeCat === "all" && !activeTag) {
      list.innerHTML = DEMO_CATEGORIES.map((c) => {
        const items = matched.filter((d) => d.category === c);
        if (!items.length) return "";
        return `<h4 class="demo-cat-h">${esc(t(`demo.cat.${c}`))} <small>(${items.length})</small></h4>` + items.map(renderCard).join("");
      }).join("");
    } else {
      list.innerHTML = `<p class="hint" style="margin:2px 0 6px">${esc(t("demo.filter.showing", { n: matched.length, total: DEMOS.length }))}</p>` + matched.map(renderCard).join("");
    }
    list.querySelectorAll("[data-tag]").forEach((b) => {
      b.onclick = () => { activeTag = activeTag === b.dataset.tag ? null : b.dataset.tag; render(); };
    });
    list.querySelectorAll("[data-demo]").forEach((b) => {
      b.onclick = async () => {
        const d = demoById(b.dataset.demo);
        if (!d) return;
        $("demoDialog").close();
        if (d.needs?.model && S.slug !== d.needs.model) {
          if (!(await askConfirm(t("demo.switchModel", { model: $("modelSelect")?.querySelector(`option[value="${d.needs.model}"]`)?.textContent || d.needs.model }), t("demo.start")))) return;
        }
        $("demoBtn").disabled = true;
        design.clearTouched?.();
        try { await runDemo(d, demoApi()); }
        catch (err) { alert(t("demo.failed", { msg: err?.message || String(err) })); }
        finally { $("demoBtn").disabled = false; }
      };
    });
  };
  render();
  $("demoDialog").showModal();
}

// ---------------------------------------------------- intracellular metabolomics ----
// A contrast between two conditions placed on the network (js/core/metcontrast.js). What is shown here is
// what the validation kept: the metabolites that changed, the candidate steps with their permutation null,
// the ratio changes, and the two things that decide whether any of it means anything — whether the panel
// had to be normalised, and which reactions the panel can see at all.

const MTB = { table: null, net: null, index: null, result: null, overlay: false, mode: "matrix" };

const PANEL_SHIFT = 0.3;   // log2: beyond this the whole panel moved and the samples have to be normalised
const RATIO_PAIRS = [      // only as a CHANGE between the conditions: see metcontrast.js
  ["ATP", "AMP", "rat.energy"], ["ATP", "ADP", "rat.atpAdp"],
  ["L-lactate", "pyruvate", "rat.lacPyr"], ["GSH", "GSSG", "rat.gshGssg"],
  ["NADPH", "NADP+", "rat.nadph"], ["glutamate", "AKG", "rat.gluAkg"],
];

function setMtbTab(mode) {
  MTB.mode = mode === "diff" || mode === "abs" ? mode : "matrix";
  const m = MTB.mode;
  $("mtbTabMatrix")?.classList.toggle("on", m === "matrix");
  $("mtbTabDiff")?.classList.toggle("on", m === "diff");
  $("mtbTabAbs")?.classList.toggle("on", m === "abs");
  if ($("mtbMatrixOpts")) $("mtbMatrixOpts").hidden = m !== "matrix";
  if ($("mtbDiffOpts")) $("mtbDiffOpts").hidden = m !== "diff";
  if ($("mtbAbsOpts")) $("mtbAbsOpts").hidden = m !== "abs";
  if ($("mtbAbsWarn")) $("mtbAbsWarn").hidden = m !== "abs";
  if ($("mtbText")) $("mtbText").placeholder = t(m === "diff" ? "mtb.pasteDiff" : m === "abs" ? "mtb.pasteAbs" : "mtb.paste");
  if ($("mtbHowBody")) $("mtbHowBody").innerHTML = t(m === "diff" ? "mtb.howDiff" : m === "abs" ? "mtb.howAbs" : "mtb.how");
}

function fmtConcMm(c) {
  if (!(c > 0)) return "—";
  if (c >= 1) return `${c.toFixed(2)} mM`;
  if (c >= 0.01) return `${c.toFixed(3)} mM`;
  return `${(c * 1000).toFixed(1)} µM`;
}

function openMtbDialog() {
  MTB.index = null;
  setMtbTab(MTB.mode || "matrix");
  if (!MTB.result && !$("mtbText").value.trim()) {
    MTB.table = null;
    $("mtbFile").value = ""; $("mtbText").value = "";
    $("mtbOut").hidden = true; $("mtbOut").textContent = ""; $("mtbStatus").textContent = "";
    $("mtbUnmappedBox").hidden = true;
  } else if (MTB.result) {
    $("mtbOut").hidden = false;
    mtbRender();
  }
  $("mtbDialog").showModal();
}

function mtbClear(redraw = true) {
  MTB.table = null; MTB.result = null; MTB.overlay = false;
  if (S.layer === "mtb" || S.layer === "multiomics" || S.layer === "thermoCoh") S.layer = REG.rnaSummary ? "rna" : "flux";
  if ($("mtbOverlay")) $("mtbOverlay").checked = false;
  if ($("mtbOverlayWrap")) $("mtbOverlayWrap").hidden = true;
  if ($("mtbNote")) $("mtbNote").textContent = "";
  if ($("mtbText")) $("mtbText").value = "";
  if ($("mtbOut")) { $("mtbOut").hidden = true; $("mtbOut").textContent = ""; }
  if (redraw && REG.rnaMap) regRun();
  if (redraw) { applyFrame(); renderDetails(); refreshSidebarBadges(); }
}

/** Per-node metabolomics overlay data for MapView (pathway or global scene). */
function mtbMapData(kind, force = false) {
  if ((!force && !MTB.overlay) || !MTB.result || !S.model) return null;
  const R = MTB.result;
  if (kind === "sub") {
    if (!R.subOverlay) {
      const fcByMet = new Map(), sigMets = new Set();
      S.model.mets.forEach((m, i) => {
        const fc = R.fcByBase.get(m.b);
        if (fc !== undefined) {
          fcByMet.set(i, fc);
          if ((R.qByBase.get(m.b) ?? 1) < 0.05) sigMets.add(i);
        }
      });
      R.subOverlay = { fcByMet, sigMets, obsRxns: R.obsRxns, topSteps: R.topSteps };
    }
    return R.subOverlay;
  }
  const G = groups();
  R.globalCache ??= new Map();
  if (!R.globalCache.has(G.key)) {
    const medFc = new Float32Array(G.n).fill(NaN);
    const hasObs = new Uint8Array(G.n), hasTop = new Uint8Array(G.n);
    const byG = Array.from({ length: G.n }, () => new Set());
    const cur = MTB.net?.currency || new Set();
    S.model.rxns.forEach((r, j) => {
      if (r.removed) return;
      const g = G.groupOf[j];
      if (g < 0 || g >= G.n) return;
      if (R.obsRxns.has(j)) hasObs[g] = 1;
      if (R.topSteps.has(j)) hasTop[g] = 1;
      for (const m of r.m) {
        const b = S.model.mets[m].b;
        if (!cur.has(b) && R.fcByBase.has(b)) byG[g].add(b);
      }
    });
    for (let g = 0; g < G.n; g++) {
      const vals = [...byG[g]].map((b) => R.fcByBase.get(b)).sort((a, b) => a - b);
      if (vals.length) medFc[g] = vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;
    }
    R.globalCache.set(G.key, { medFc, hasObs, hasTop });
  }
  return R.globalCache.get(G.key);
}

/** Close the loop: knock out a candidate bottleneck in the model, compare against baseline, and open Compare. */
async function mtbTestBlock(j) {
  $("mtbDialog").close();
  if (S.stale || !S.result) { await run(); if (S.stale || !S.result) return; }
  let baseId = S.compare;
  if (!baseId) {
    let nm = t("mtb.baseline");
    if (S.scenarios.some((x) => x.name === nm)) {
      let k = 2; while (S.scenarios.some((x) => x.name === `${nm} ${k}`)) k++;
      nm = `${nm} ${k}`;
    }
    const sc = compare.save(nm);
    if (sc) baseId = sc.id;
  }
  const ex = S.perturb.find((p) => p.type === "rxn" && p.ref === j);
  if (ex) ex.a = 0; else S.perturb.push({ type: "rxn", ref: j, a: 0 });
  renderPerturb(); renderMeasured();
  await run();
  if (baseId) compare.setCompare(baseId);
  openSubsystem(S.model.rxns[j].ss, true);
  S.sel = { type: "rxn", rxn: j };
  const ni = map.findNode(1, j);
  if (ni >= 0) map.focusNode(ni);
  renderDetails();
  setTask("cmp");
}

/** The index for intracellular data covers every metabolite of the model, not only the medium. */
function mtbResolve(label) {
  if (!MTB.index) {
    MTB.index = buildMetIndex(S.model);
    MTB.baseById = new Map(S.model.bases.map((b, i) => [b.id, i]));
    MTB.manual = loadMetMap(S.slug);   // the same hand mapping the medium importer remembers
  }
  const key = String(label).trim().toLowerCase();
  const byHand = MTB.manual.get(key);
  if (byHand !== undefined) {
    if (byHand === "") return { base: undefined, via: "ignored" };
    const b = MTB.baseById.get(byHand);
    if (b !== undefined) return { base: b, via: "manual" };
  }
  return resolveMetabolite(label, MTB.index);
}

async function mtbRun() {
  const text = $("mtbText").value.trim();
  const status = $("mtbStatus"), out = $("mtbOut");
  if (!text) { status.textContent = t("mtb.errEmpty"); return; }

  // Auto-switch away from matrix if user pasted an obvious diff or single-column absolute table
  if (MTB.mode === "matrix") {
    const det = detectMetabolomicsFormat(text);
    if (det.mode === "diff") setMtbTab("diff");
    else if (det.mode === "abs") { setMtbTab("abs"); if ($("mtbAbsUnit")) $("mtbAbsUnit").value = det.unit; }
  }

  MTB.net ??= metaboliteNetwork(S.model, S.layout);
  const thermo = S.base?.thermo?.rxns || null;
  const curFlux = frame()?.v || null;

  // --- Mode 2: Precomputed differential table (log2FC / FC + optional FDR / p) ---
  if (MTB.mode === "diff") {
    const parsed = parseDiffMetTable(text);
    const warn = parsed.warnings.length ? `<details><summary>${t("mtb.nWarn", { n: parsed.warnings.length })}</summary>${parsed.warnings.map(esc).join("<br>")}</details>` : "";
    if (parsed.errors.length) { out.hidden = true; status.innerHTML = `<span class="err">${parsed.errors.map(esc).join("<br>")}</span>${warn}`; return; }
    status.innerHTML = warn;

    const rawMedian = parsed.panelMedian;
    const centerOn = !!$("mtbDiffCenter")?.checked;
    const shiftNeeded = Math.abs(rawMedian) > PANEL_SHIFT;
    const cRows = parsed.rows.map((r) => ({ ...r, log2fc: centerOn ? r.log2fc - rawMedian : r.log2fc }));
    const c = { rows: cRows, panelMedian: centerOn ? 0 : rawMedian };

    const fcByBase = new Map(), qByBase = new Map(), unresolved = [], rows = [];
    for (const r of c.rows) {
      const { base, via } = mtbResolve(r.label);
      if (base === undefined) { unresolved.push({ ...r, via }); continue; }
      rows.push({ ...r, bases: [base], via });
      fcByBase.set(base, r.log2fc);
      qByBase.set(base, Number.isFinite(r.q) ? r.q : 1);
    }
    const obs = observability(MTB.net, fcByBase.keys());
    const steps = bottlenecks(MTB.net, fcByBase, qByBase, { thermo, flux: curFlux });
    const shifts = pathwayShifts(MTB.net, rows, { panelMedian: c.panelMedian });
    const byName = new Map(rows.map((r) => [S.model.bases[r.bases[0]].n, r.log2fc]));
    const ratios = ratioChanges(RATIO_PAIRS.map(([a, b, k]) => [a, b, t(k)]), byName);
    const sensors = physiologicalSensors(S.model, fcByBase, parsed.hasSig ? qByBase : null);
    const thermoCoh = thermoFluxCoherence(S.model, MTB.net, fcByBase, curFlux, thermo, { T: S.base?.thermo?.cond?.T });

    MTB.result = {
      mode: "diff",
      c, rawMedian, rows, steps, shifts, ratios, sensors, thermoCoh, obs,
      perm: null,
      needed: centerOn && shiftNeeded,
      diffShiftWarn: !centerOn && shiftNeeded,
      diffMeta: { hasSig: parsed.hasSig, fromLinearFc: parsed.fromLinearFc, bhApplied: parsed.bhApplied },
      norm: { rows: cRows, factors: [] },
      split: { nA: 0, nB: 0, namesA: [], namesB: [] },
      fcByBase, qByBase,
      obsRxns: new Set(obs.bothSides.map((r) => r.rxn)),
      topSteps: new Set(steps.slice(0, 8).map((s) => s.rxn)),
      stepByRxn: new Map(steps.map((s) => [s.rxn, s])),
      unresolved,
    };
    MTB.overlay = true;
    S.layer = REG.rnaSummary ? "multiomics" : "mtb";
    if ($("mtbOverlay")) $("mtbOverlay").checked = true;
    if ($("mtbOverlayWrap")) $("mtbOverlayWrap").hidden = false;
    out.hidden = false;
    mtbRender();
    mtbRenderUnmapped(unresolved);
    if (REG.rnaMap) await regRun();
    applyFrame(); renderDetails();
    return;
  }

  // --- Mode 3: Single-condition absolute molar concentrations (mM / µM / M) ---
  if (MTB.mode === "abs") {
    const unit = $("mtbAbsUnit")?.value || "mM";
    const parsed = parseAbsoluteMetTable(text, unit);
    const warn = parsed.warnings.length ? `<details><summary>${t("mtb.nWarn", { n: parsed.warnings.length })}</summary>${parsed.warnings.map(esc).join("<br>")}</details>` : "";
    if (parsed.errors.length) { out.hidden = true; status.innerHTML = `<span class="err">${parsed.errors.map(esc).join("<br>")}</span>${warn}`; return; }
    status.innerHTML = warn;

    const concMmByBase = new Map(), fcByBase = new Map(), qByBase = new Map(), unresolved = [], rows = [];
    for (const r of parsed.rows) {
      const { base, via } = mtbResolve(r.label);
      if (base === undefined) { unresolved.push({ ...r, via }); continue; }
      rows.push({ ...r, log2fc: r.log2VsBase, q: NaN, bases: [base], via });
      concMmByBase.set(base, r.concMm);
      // Map colour encodes log2(c_mM / 0.1 mM) so high mM pools show warm and low µM pools show cool
      fcByBase.set(base, Math.max(-2, Math.min(2, r.log2VsBase / 3.32)));
    }
    const obs = observability(MTB.net, concMmByBase.keys());
    const absSens = absoluteSensors(S.model, concMmByBase);
    const thermoCoh = absoluteThermoCoherence(S.model, MTB.net, concMmByBase, curFlux, thermo, { T: S.base?.thermo?.cond?.T });
    const mdfCmp = compareAbsoluteWithMdf(S.model, concMmByBase, S.poolPred?.res?.mdf);

    MTB.result = {
      mode: "abs",
      c: { rows, panelMedian: 0 },
      rawMedian: 0,
      rows,
      steps: [],
      shifts: [],
      ratios: [],
      sensors: absSens,
      thermoCoh,
      mdfCmp,
      obs,
      perm: null,
      needed: false,
      norm: { rows: [], factors: [] },
      split: { nA: 0, nB: 0, namesA: [], namesB: [] },
      absMeta: { unit, medianMm: parsed.medianMm, looksLikeRelative: parsed.looksLikeRelative, detectedGroups: parsed.detectedGroups || [] },
      concMmByBase,
      fcByBase,
      qByBase,
      obsRxns: new Set(obs.bothSides.map((r) => r.rxn)),
      topSteps: new Set(thermoCoh.rows.filter((x) => x.status === "reversalRisk").slice(0, 8).map((x) => x.rxn)),
      stepByRxn: new Map(),
      unresolved,
    };
    MTB.overlay = true;
    S.layer = "mtb";
    if ($("mtbOverlay")) $("mtbOverlay").checked = true;
    if ($("mtbOverlayWrap")) $("mtbOverlayWrap").hidden = false;
    out.hidden = false;
    mtbRender();
    mtbRenderUnmapped(unresolved);
    if ($("mtbAbsPinMdf")?.checked && (S.poolMode === "mdf" || S.poolMode === "both")) await runPoolPred();
    applyFrame(); renderDetails();
    return;
  }

  // --- Mode 1: Wide sample replicate matrix (existing default) ---
  const table = parseWideTable(text);
  if (table.errors.length) { out.hidden = true; status.innerHTML = `<span class="err">${table.errors.map(esc).join("<br>")}</span>`; return; }
  MTB.table = table;
  // if the table named the groups, offer them; otherwise the patterns the user typed decide
  const named = [...new Set(table.groups.filter(Boolean))];
  if (named.length >= 2 && !$("mtbPatA").value && !$("mtbPatB").value) { $("mtbPatA").value = named[0]; $("mtbPatB").value = named[1]; }
  const split = splitByPattern(table, $("mtbPatA").value, $("mtbPatB").value);
  const warn = table.warnings.length ? `<details><summary>${t("mtb.nWarn", { n: table.warnings.length })}</summary>${table.warnings.map(esc).join("<br>")}</details>` : "";
  if (!split.nA || !split.nB) {
    out.hidden = true;
    status.innerHTML = `<span class="err">${t("mtb.errSplit", { a: split.nA, b: split.nB, samples: esc(table.samples.slice(0, 8).join(", ")) })}</span>${warn}`;
    return;
  }
  if (split.overlap) { status.innerHTML = `<span class="err">${t("mtb.errOverlap", { n: split.overlap })}</span>${warn}`; out.hidden = true; return; }
  status.innerHTML = warn;

  // normalise only when the panel as a whole has moved, and never silently
  const raw = contrast(split.rows);
  const needed = Math.abs(raw.panelMedian) > PANEL_SHIFT;
  const norm = needed ? normaliseByMedian(split.rows) : { rows: split.rows, factors: [] };
  const c = needed ? contrast(norm.rows) : raw;

  // place the metabolites on the network
  const fcByBase = new Map(), qByBase = new Map(), unresolved = [];
  const rows = [];
  for (const r of c.rows) {
    const { base, via } = mtbResolve(r.label);
    if (base === undefined) { unresolved.push({ ...r, via }); continue; }
    rows.push({ ...r, bases: [base], via });
    fcByBase.set(base, r.log2fc); qByBase.set(base, r.q);
  }
  const obs = observability(MTB.net, fcByBase.keys());
  const steps = bottlenecks(MTB.net, fcByBase, qByBase, { thermo, flux: curFlux });
  const shifts = pathwayShifts(MTB.net, rows, { panelMedian: c.panelMedian });
  const byName = new Map(rows.map((r) => [S.model.bases[r.bases[0]].n, r.log2fc]));
  const ratios = ratioChanges(RATIO_PAIRS.map(([a, b, k]) => [a, b, t(k)]), byName);
  const sensors = physiologicalSensors(S.model, fcByBase, qByBase);
  const thermoCoh = thermoFluxCoherence(S.model, MTB.net, fcByBase, curFlux, thermo, { T: S.base?.thermo?.cond?.T });

  // can noise do as well? Shuffling the sample labels keeps the correlation between metabolites.
  out.hidden = false;
  out.innerHTML = `<p class="hint">${t("mtb.busyPerm")}</p>`;
  await new Promise((r) => setTimeout(r, 0));
  const perm = steps.length
    ? permutationNull(needed ? norm.rows : split.rows, (rr) => {
        const cc = contrast(rr);
        const fc = new Map(), qq = new Map();
        for (const x of cc.rows) { const { base } = mtbResolve(x.label); if (base !== undefined) { fc.set(base, x.log2fc); qq.set(base, x.q); } }
        const b = bottlenecks(MTB.net, fc, qq, { thermo, flux: curFlux });
        return b.length ? b[0].score : 0;
      }, { rounds: 60 })
    : null;

  const matUnit = $("mtbMatrixUnit")?.value || "rel";
  let absExtra = {};
  if (matUnit !== "rel") {
    const absSplit = concMapsFromSplit(split.rows, (lbl) => mtbResolve(lbl).base, matUnit);
    const absSensorsA = absoluteSensors(S.model, absSplit.concMmA);
    const absSensorsB = absoluteSensors(S.model, absSplit.concMmB);
    const absThermoCoh = absoluteThermoCoherence(S.model, MTB.net, absSplit.concMmB, curFlux, thermo, { T: S.base?.thermo?.cond?.T });
    const mdfCmp = compareAbsoluteWithMdf(S.model, absSplit.concMmB, S.poolPred?.res?.mdf);
    absExtra = {
      concMmAByBase: absSplit.concMmA,
      concMmByBase: absSplit.concMmB,
      absMeta: { unit: matUnit, medianMm: absSplit.medianMm, looksLikeRelative: absSplit.looksLikeRelative },
      absSensorsA, absSensorsB, absThermoCoh, mdfCmp,
    };
  }

  MTB.result = {
    mode: "matrix",
    c, rawMedian: raw.panelMedian, rows, steps, shifts, ratios, sensors, thermoCoh, obs, perm, needed, norm, split,
    fcByBase, qByBase,
    obsRxns: new Set(obs.bothSides.map((r) => r.rxn)),
    topSteps: new Set(steps.slice(0, 8).map((s) => s.rxn)),
    stepByRxn: new Map(steps.map((s) => [s.rxn, s])),
    ...absExtra,
  };
  MTB.overlay = true;
  S.layer = REG.rnaSummary ? "multiomics" : "mtb";
  if ($("mtbOverlay")) $("mtbOverlay").checked = true;
  if ($("mtbOverlayWrap")) $("mtbOverlayWrap").hidden = false;
  mtbRender();
  MTB.result.unresolved = unresolved;   // kept so the download dialog can write them out with their mapping
  mtbRenderUnmapped(unresolved);
  if (REG.rnaMap) await regRun();
  if (matUnit !== "rel" && $("mtbMatrixPinMdf")?.checked && (S.poolMode === "mdf" || S.poolMode === "both")) await runPoolPred();
  applyFrame();
  renderDetails();
}

function mtbDesignTracerForRxn(rxnIdx, extraBases = []) {
  const b = MTB.result?.stepByRxn?.get(rxnIdx);
  const r = S.model?.rxns?.[rxnIdx];
  if (!r) return;
  const bases = [
    ...extraBases,
    ...(b ? [...b.measured.sub, ...b.measured.prod] : r.m.map((m) => S.model.mets[m].b).filter((x) => !S.index.currency[x])),
    ...(MTB.result?.rows || []).slice(0, 6).map((x) => x.bases[0]),
  ].filter((x) => x !== undefined && x >= 0);
  if ($("mtbDialog")?.open) $("mtbDialog").close();
  const hasScen = S.scenarios.some((x) => x.ctx.slug === S.slug && x.opsKey === opsKey()) && !!S.compare;
  design.openFor({ mode: hasScen ? "A" : "B", rxn: rxnIdx, bases: bases.slice(0, 12), autoRun: true });
}

function mtbDesignTracerForMet(metIdx) {
  const { model, index } = S, f = frame();
  const b = model.mets[metIdx].b;
  // Pick the best reaction touching this metabolite (prefer bottleneck step, then highest active flux non-transport reaction)
  const candStep = (MTB.result?.steps || []).find((s) => s.measured.sub.includes(b) || s.measured.prod.includes(b));
  let rxnIdx = candStep ? candStep.rxn : -1;
  if (rxnIdx < 0) {
    let bestV = -1;
    for (const m of index.metsOfBase[b]) {
      for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) {
        const j = index.rxnList[p], r = model.rxns[j];
        if (!r || r.removed || r.m.length < 2) continue;
        const ss = model.subsystems[r.ss] || "";
        if (/transport|exchange|biomass/i.test(ss)) continue;
        const av = Math.abs(f?.v?.[j] || 0);
        if (av > bestV) { bestV = av; rxnIdx = j; }
      }
    }
  }
  if (rxnIdx < 0) return;
  mtbDesignTracerForRxn(rxnIdx, [b]);
}

function mtbRender() {
  refreshSidebarBadges();
  if (PROT.diff || PROT.phospho) protRender();
  const { mode = "matrix", c, rawMedian, rows, steps, shifts, ratios, sensors = [], thermoCoh, obs, perm, needed, norm, split, fcByBase, diffShiftWarn, diffMeta, absMeta, concMmByBase } = MTB.result;
  const name = (b) => S.model.bases[b].n;
  const fmtq = (q) => (!Number.isFinite(q) ? "—" : q < 1e-4 ? q.toExponential(0) : q.toFixed(3));

  // --- Dedicated rendering for Single-condition Absolute molar concentrations ---
  if (mode === "abs") {
    const sorted = [...rows].sort((a, b) => b.concMm - a.concMm);
    const mdfCmp = compareAbsoluteWithMdf(S.model, concMmByBase, S.poolPred?.res?.mdf);
    MTB.result.mdfCmp = mdfCmp;
    const absSensHtml = sensors.length
      ? `<details class="scr-group" open><summary>${t("mtb.absSensorsTitle")} (${sensors.length})</summary>`
        + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thSensor")}</th><th class="num">${t("mtb.absRatioVal")}</th><th>${t("mtb.thInterp")}</th></tr></thead><tbody>`
        + sensors.map((s) => {
            const ssBtn = s.ss >= 0 ? `<br><span class="linkish" data-mtbss="${s.ss}" style="font-size:10px">${esc(s.ssName)}</span>` : "";
            return `<tr><td><b>${esc(s.label)}</b><br><span class="meta" style="font-size:10px">${esc(t("sens.axis." + s.axis))}</span></td>`
              + `<td class="num">${esc(s.fmtVal)}</td>`
              + `<td><span class="mo-tag ${s.status}">${esc(t(s.interpKey))}</span>${ssBtn}</td></tr>`;
          }).join("")
        + `</tbody></table></details>` : "";
    const absThermoHtml = thermoCoh?.rows?.length
      ? `<details class="scr-group" open><summary>${t("mtb.absThermoTitle")} (${thermoCoh.nReversalRisk} ${t("mtb.thermo.reversalRisk")} / ${thermoCoh.rows.length})</summary>`
        + `<p class="hint" style="margin:3px 0 5px">${t("mtb.absThermoHint")}</p>`
        + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thRxn")}</th><th class="num">FBA</th><th class="num">&Delta;G&prime;</th><th>${t("mtb.thStatus")}</th></tr></thead><tbody>`
        + thermoCoh.rows.slice(0, 12).map((r) => {
            const cls = r.status === "reversalRisk" ? "bad" : r.status === "opposes" ? "warn" : "ok";
            return `<tr><td><span class="linkish" data-mtbrxn="${r.rxn}" title="${esc(r.ss)}">${esc(r.name.slice(0, 34))}</span></td>`
              + `<td class="num">${fmtFlux(r.flux)}</td>`
              + `<td class="num">${r.ddg > 0 ? "+" : ""}${r.ddg.toFixed(1)}${r.partial ? "*" : ""}</td>`
              + `<td><span class="mo-tag ${cls}">${esc(t("mtb.thermo." + r.status))}</span></td></tr>`;
          }).join("")
        + `</tbody></table></details>` : "";
    const mdfHtml = mdfCmp?.rows?.length
      ? `<details class="scr-group" open><summary>${t("mtb.absMdfTitle")} (${mdfCmp.nMatched}${mdfCmp.spearman !== null ? ` · ρ = ${mdfCmp.spearman.toFixed(2)}` : ""})</summary>`
        + `<table class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">${t("mtb.absMeas")}</th><th class="num">MDF</th></tr></thead><tbody>`
        + mdfCmp.rows.slice(0, 10).map((r) => `<tr><td><span class="linkish" data-mtbmet="${r.base}">${esc(r.name)}</span></td><td class="num">${fmtConcMm(r.measMm)}</td><td class="num">${fmtConcMm(r.predMm)}</td></tr>`).join("")
        + `</tbody></table></details>`
      : `<p class="hint"><button type="button" class="link" id="mtbRunMdfBtn">◎ ${esc(t("mtb.absRunMdf"))}</button></p>`;

    const grpWarnHtml = absMeta?.detectedGroups?.length >= 2
      ? `<div class="note warnbox">${t("mtb.absTwoGroups", { a: esc(absMeta.detectedGroups[0]), b: esc(absMeta.detectedGroups[1]) })} <button type="button" class="link" id="mtbSwitchMatrixAbs">${esc(t("mtb.absSwitchMatrix"))}</button></div>`
      : "";

    $("mtbOut").innerHTML =
      grpWarnHtml
      + (absMeta?.looksLikeRelative ? `<div class="note warnbox">${t("mtb.absLooksRel", { med: fmtConcMm(absMeta.medianMm) })}</div>` : "")
      + `<div class="note">${t("mtb.absSummary", { n: rows.length, med: fmtConcMm(absMeta?.medianMm || 0), unit: esc(absMeta?.unit || "mM") })}</div>`
      + `<p class="hint">${t("mtb.observability", { both: obs.nBothSides, one: obs.nOneSide, paths: obs.pathways.size })}</p>`
      + absSensHtml
      + absThermoHtml
      + mdfHtml
      + `<details class="scr-group"><summary>${t("mtb.absListTitle")} (${rows.length})</summary><div class="scr-list">`
        + sorted.slice(0, 24).map((r) => `<div class="mtb-row"><span class="linkish" data-mtbmet="${r.bases[0]}" title="${esc(name(r.bases[0]))}">${esc(r.label)}</span>`
            + `<span class="val">${fmtConcMm(r.concMm)}</span><span class="q">${r.nReps > 1 ? `n=${r.nReps}` : ""}</span></div>`).join("")
        + `</div></details>`;
    const swBtn = $("mtbSwitchMatrixAbs");
    if (swBtn && absMeta?.detectedGroups?.length >= 2) swBtn.onclick = () => {
      if ($("mtbPatA")) $("mtbPatA").value = absMeta.detectedGroups[0];
      if ($("mtbPatB")) $("mtbPatB").value = absMeta.detectedGroups[1];
      if ($("mtbMatrixUnit")) $("mtbMatrixUnit").value = absMeta.unit || "mM";
      if ($("mtbMatrixPinWrap")) $("mtbMatrixPinWrap").hidden = false;
      setMtbTab("matrix");
      mtbRun();
    };
    const mdfBtn = $("mtbRunMdfBtn");
    if (mdfBtn) mdfBtn.onclick = async () => {
      S.poolMode = "mdf";
      if ($("poolMode")) $("poolMode").value = "mdf";
      await runPoolPred();
      mtbRender();
    };
  } else {
    // --- Matrix & Precomputed Differential rendering ---
    const top = [...rows].sort((a, b) => Math.abs(b.log2fc) - Math.abs(a.log2fc)).slice(0, 18);
    const factors = norm.factors.length
      ? `${Math.min(...norm.factors.map((f) => f.factor)).toFixed(2)}–${Math.max(...norm.factors.map((f) => f.factor)).toFixed(2)}` : "";
    const sig = c.rows.filter((x) => Number.isFinite(x.q) && x.q < 0.05).length;

    const sensorsHtml = sensors.length
      ? `<details class="scr-group" open><summary>${t("mtb.sensorsTitle")} (${sensors.length})</summary>`
        + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thSensor")}</th><th class="num">&Delta;log2</th><th class="num">${t("mtb.thFold")}</th><th>${t("mtb.thInterp")}</th></tr></thead><tbody>`
        + sensors.map((s) => {
            const cls = Math.abs(s.dlog2) < 0.2 ? "flat" : (s.interpKey === "sens.energyDown" || s.interpKey === "sens.oxStress" || s.interpKey === "sens.methDown" || s.interpKey === "sens.sdhBlock" || s.interpKey === "sens.idhBlock") ? "bad" : "ok";
            const ssBtn = s.ss >= 0 ? `<br><span class="linkish" data-mtbss="${s.ss}" style="font-size:10px">${esc(s.ssName)}</span>` : "";
            return `<tr><td><b>${esc(s.label)}</b><br><span class="meta" style="font-size:10px">${esc(t("sens.axis." + s.axis))}</span></td>`
              + `<td class="num">${s.dlog2 > 0 ? "+" : ""}${s.dlog2.toFixed(2)}${s.sig ? "*" : ""}</td>`
              + `<td class="num">×${s.fold.toFixed(2)}</td>`
              + `<td><span class="mo-tag ${cls}">${esc(t(s.interpKey))}</span>${ssBtn}</td></tr>`;
          }).join("")
        + `</tbody></table><p class="hint">${t("mtb.ratioNote")}</p></details>`
      : (ratios.length ? `<details class="scr-group" open><summary>${t("mtb.ratios")}</summary><div class="scr-list">`
          + ratios.map((x) => `<div class="mtb-row"><span title="${esc(x.what)}">${esc(x.a)}/${esc(x.b)}</span>`
            + `<span class="val">${x.dlog2 > 0 ? "+" : ""}${x.dlog2.toFixed(2)}</span><span class="q">×${x.fold.toFixed(2)}</span></div>`).join("")
          + `</div><p class="hint">${t("mtb.ratioNote")}</p></details>` : "");

    const thermoHtml = thermoCoh?.rows?.length
      ? `<details class="scr-group"${thermoCoh.nOpposes > 0 ? " open" : ""}><summary>${t("mtb.thermoTitle")} (${thermoCoh.nOpposes} ${t("mtb.thermoOppShort")} / ${thermoCoh.rows.length})</summary>`
        + `<p class="hint" style="margin:3px 0 5px">${t("mtb.thermoHint")}</p>`
        + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thRxn")}</th><th class="num">FBA</th><th class="num">&Delta;(&Delta;G&prime;)</th><th>${t("mtb.thStatus")}</th></tr></thead><tbody>`
        + thermoCoh.rows.slice(0, 10).map((r) => {
            const cls = r.status === "reversalRisk" ? "bad" : r.status === "opposes" ? "warn" : "ok";
            return `<tr><td><span class="linkish" data-mtbrxn="${r.rxn}" title="${esc(r.ss)}">${esc(r.name.slice(0, 34))}</span></td>`
              + `<td class="num">${fmtFlux(r.flux)}</td>`
              + `<td class="num">${r.ddg > 0 ? "+" : ""}${r.ddg.toFixed(1)}${r.partial ? "*" : ""}</td>`
              + `<td><span class="mo-tag ${cls}">${esc(t("mtb.thermo." + r.status))}</span></td></tr>`;
          }).join("")
        + `</tbody></table></details>` : "";

    const headNote = mode === "diff"
      ? `<div class="note">${t("mtb.diffSummary", { n: rows.length, total: c.rows.length, sig })}`
        + (diffMeta?.fromLinearFc ? ` · ${t("mtb.diffLinConv")}` : "")
        + (diffMeta?.bhApplied ? ` · ${t("mtb.diffBhConv")}` : "")
        + (!diffMeta?.hasSig ? ` · ${t("mtb.diffNoSig")}` : "")
        + `</div>`
      : `<div class="note">${t("mtb.summary", { a: split.nA, b: split.nB, n: rows.length, total: c.rows.length, sig })}</div>`;

    const normNote = mode === "diff"
      ? (diffShiftWarn
          ? `<div class="note warnbox">${t("mtb.diffShiftWarn", { med: rawMedian.toFixed(2) })}</div>`
          : `<div class="note">${needed ? t("mtb.diffCentered", { raw: rawMedian.toFixed(2) }) : t("mtb.normNot", { med: c.panelMedian.toFixed(2) })}</div>`)
      : `<div class="note${needed ? " warnbox" : ""}">${needed
          ? t("mtb.normApplied", { med: c.panelMedian.toFixed(2), raw: rawMedian.toFixed(2), f: factors })
          : t("mtb.normNot", { med: c.panelMedian.toFixed(2) })}</div>`;

    // Optional calibrated molar metrics when Sample matrix is uploaded in absolute units (mM / µM / M)
    const { absSensorsA = [], absSensorsB = [], absThermoCoh = null } = MTB.result;
    let absContrastHtml = "";
    if (mode === "matrix" && concMmByBase?.size) {
      const aById = new Map(absSensorsA.map((x) => [x.id, x]));
      const mdfCmpM = compareAbsoluteWithMdf(S.model, concMmByBase, S.poolPred?.res?.mdf);
      MTB.result.mdfCmp = mdfCmpM;
      absContrastHtml += (absMeta?.looksLikeRelative ? `<div class="note warnbox">${t("mtb.absLooksRel", { med: fmtConcMm(absMeta.medianMm) })}</div>` : "");
      if (absSensorsB.length) {
        absContrastHtml += `<details class="scr-group" open><summary>${t("mtb.absContrastTitle")} (${esc(absMeta?.unit || "mM")})</summary>`
          + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thSensor")}</th><th class="num">${t("mtb.absValA")}</th><th class="num">${t("mtb.absValB")}</th><th>${t("mtb.thInterp")}</th></tr></thead><tbody>`
          + absSensorsB.map((sb) => {
              const sa = aById.get(sb.id);
              return `<tr><td><b>${esc(sb.label)}</b></td><td class="num">${esc(sa?.fmtVal || "—")}</td><td class="num">${esc(sb.fmtVal)}</td><td><span class="mo-tag ${sb.status}">${esc(t(sb.interpKey))}</span></td></tr>`;
            }).join("")
          + `</tbody></table>`
          + (mdfCmpM?.rows?.length
              ? `<p class="hint" style="margin-top:4px">${t("mtb.absMdfTitle")}: ${mdfCmpM.nMatched}${mdfCmpM.spearman !== null ? ` · ρ = ${mdfCmpM.spearman.toFixed(2)}` : ""}</p>`
              : `<p class="hint" style="margin-top:4px"><button type="button" class="link" id="mtbRunMdfBtn">◎ ${esc(t("mtb.absRunMdf"))}</button></p>`)
          + `</details>`;
      }
      if (absThermoCoh?.rows?.length) {
        absContrastHtml += `<details class="scr-group"><summary>${t("mtb.absThermoTitle")} (${absThermoCoh.nReversalRisk} ${t("mtb.thermo.reversalRisk")} / ${absThermoCoh.rows.length})</summary>`
          + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thRxn")}</th><th class="num">&Delta;G&prime; (B)</th><th>${t("mtb.thStatus")}</th></tr></thead><tbody>`
          + absThermoCoh.rows.slice(0, 8).map((r) => {
              const cls = r.status === "reversalRisk" ? "bad" : r.status === "opposes" ? "warn" : "ok";
              return `<tr><td><span class="linkish" data-mtbrxn="${r.rxn}">${esc(r.name.slice(0, 34))}</span></td><td class="num">${r.ddg > 0 ? "+" : ""}${r.ddg.toFixed(1)}${r.partial ? "*" : ""}</td><td><span class="mo-tag ${cls}">${esc(t("mtb.thermo." + r.status))}</span></td></tr>`;
            }).join("")
          + `</tbody></table></details>`;
      }
    }

    $("mtbOut").innerHTML =
      headNote
      + normNote
      + `<p class="hint">${t("mtb.observability", { both: obs.nBothSides, one: obs.nOneSide, paths: obs.pathways.size })}</p>`
      + `<details class="scr-group" open><summary>${t("mtb.changed")} (${sig})</summary><div class="scr-list">`
        + top.map((r) => `<div class="mtb-row"><span class="linkish" data-mtbmet="${r.bases[0]}" title="${esc(name(r.bases[0]))}">${esc(r.label)}</span>`
            + `<span class="val">${r.log2fc > 0 ? "+" : ""}${r.log2fc.toFixed(2)}</span><span class="q">q ${fmtq(r.q)}</span></div>`).join("")
        + `</div></details>`
      + sensorsHtml
      + absContrastHtml
      + (steps.length ? `<details class="scr-group" open><summary>${t("mtb.steps")} (${steps.length})</summary><div class="scr-list">`
          + steps.slice(0, 8).map((b) => {
              const ddg = deltaDeltaG(S.model, b.rxn, fcByBase, { direction: b.direction, T: S.base?.thermo?.cond?.T });
              const ddgTxt = ddg ? ` · ${t(ddg.partial ? "mtb.ddgPartial" : "mtb.ddg", { x: (ddg.ddg > 0 ? "+" : "") + ddg.ddg.toFixed(1), m: ddg.measured, n: ddg.total })}` : "";
              const cls = REG.result?.classifiedSteps?.find((x) => x.rxn === b.rxn);
              const mechBadge = cls?.mechanism === "transcriptional"
                ? `<span class="reg-tag tx">${t("reg.mechTx")}</span>`
                : cls?.mechanism === "postTranscriptional"
                  ? `<span class="reg-tag ptx">${t("reg.mechPtx")}</span>` : "";
              return `<div class="mtb-step"><span class="linkish" data-mtbrxn="${b.rxn}">${esc(b.name)}</span>${mechBadge}`
                + `<span class="meta">${esc(b.ss)} · ${t("mtb.stepScore", { s: b.score.toFixed(2) })} · ${t("mtb.stepSides", {
                    sub: esc(b.measured.sub.map(name).join(", ")), up: b.subUp.toFixed(2),
                    prod: esc(b.measured.prod.map(name).join(", ")), down: b.prodDown.toFixed(2) })}${ddgTxt}`
                + (b.couldBeReversal ? ` · <span class="warn">${t("mtb.couldReverse")}</span>` : "")
                + (b.carriesFlux === false ? ` · <span class="warn">${t("mtb.noFlux")}</span>` : "") + `</span>`
                + `<div class="mtb-step-acts"><button type="button" class="link" data-mtbopen="${b.rxn}">${t("mtb.openPath")}</button><button type="button" class="link" data-mtbtest="${b.rxn}">${t("mtb.testBlock")}</button><button type="button" class="link" data-mtbtrace="${b.rxn}">${t("mtb.designTracer")}</button></div></div>`;
            }).join("")
          + `</div>`
          + (perm
              ? `<p class="hint${perm.p > 0.05 ? " warn" : ""}">${t("mtb.perm", { p: perm.p.toFixed(3), better: perm.better, rounds: perm.rounds })}</p>`
              : (mode === "diff" ? `<p class="hint">${t("mtb.diffNoPerm")}</p>` : ""))
          + (REG_MODELS.has(S.slug) ? `<p class="hint"><button type="button" class="link" id="mtbCrossRna">${t("mtb.crossRna")}</button></p>` : "")
          + `</details>` : `<p class="hint">${t("mtb.noSteps")}</p>`)
      + thermoHtml
      + (shifts.length ? `<details class="scr-group"><summary>${t("mtb.classes")}</summary><div class="scr-list">`
          + shifts.slice(0, 6).map((p) => `<div class="mtb-row"><span title="${esc(p.ss)}">${esc(p.ss)}</span>`
            + `<span class="val">${p.median > 0 ? "+" : ""}${p.median.toFixed(2)}</span><span class="q">q ${fmtq(p.q)}</span></div>`).join("")
          + `</div><p class="hint">${t("mtb.classNote")}</p></details>` : "");
    const mdfBtnM = $("mtbRunMdfBtn");
    if (mdfBtnM) mdfBtnM.onclick = async () => {
      S.poolMode = "mdf";
      if ($("poolMode")) $("poolMode").value = "mdf";
      await runPoolPred();
      mtbRender();
    };
  }

  $("mtbOut").querySelectorAll("[data-mtbmet]").forEach((el) => {
    el.onclick = () => { const b = +el.dataset.mtbmet;
      const m = S.model.mets.findIndex((x) => x.b === b);
      if (m >= 0) { resetTrail(); S.sel = { type: "met", met: m }; renderDetails(); $("mtbDialog").close(); } };
  });
  $("mtbOut").querySelectorAll("[data-mtbrxn]").forEach((el) => {
    el.onclick = () => { resetTrail(); S.sel = { type: "rxn", rxn: +el.dataset.mtbrxn }; renderDetails(); $("mtbDialog").close(); };
  });
  $("mtbOut").querySelectorAll("[data-mtbss]").forEach((el) => {
    el.onclick = () => {
      const ss = +el.dataset.mtbss;
      $("mtbDialog").close();
      resetTrail();
      openSubsystem(ss, true);
      applyFrame(); renderDetails();
    };
  });
  $("mtbOut").querySelectorAll("[data-mtbopen]").forEach((el) => {
    el.onclick = () => {
      const j = +el.dataset.mtbopen;
      $("mtbDialog").close();
      MTB.overlay = true;
      if ($("mtbOverlay")) $("mtbOverlay").checked = true;
      resetTrail();
      openSubsystem(S.model.rxns[j].ss, true);
      const p = viewCardSel();
      if (p) SEL_TRAIL = [trailEntry(p)];
      S.sel = { type: "rxn", rxn: j };
      const ni = map.findNode(1, j);
      if (ni >= 0) map.focusNode(ni);
      applyFrame(); renderDetails();
    };
  });
  $("mtbOut").querySelectorAll("[data-mtbtest]").forEach((el) => {
    el.onclick = () => mtbTestBlock(+el.dataset.mtbtest);
  });
  $("mtbOut").querySelectorAll("[data-mtbtrace]").forEach((el) => {
    el.onclick = () => mtbDesignTracerForRxn(+el.dataset.mtbtrace);
  });
  const cross = $("mtbCrossRna");
  if (cross) cross.onclick = () => { $("mtbDialog").close(); openRegDialog(); };
  $("mtbNote").textContent = t("mtb.loaded", { n: rows.length, sig });
}

/** The labels nothing resolved, offered for hand mapping exactly as in the medium importer. */
function mtbRenderUnmapped(rows) {
  const box = $("mtbUnmappedBox"), out = $("mtbUnmapped");
  box.hidden = !rows.length;
  if (!rows.length) { out.textContent = ""; return; }
  $("mtbUnmappedH").textContent = t("exo.unmappedH", { n: rows.length, ignored: rows.filter((r) => r.via === "ignored").length });
  out.innerHTML = rows.map((r) => {
    const sug = suggestMetabolites(r.label, MTB.index, 10);
    const opts = [`<option value="">${esc(t("exo.pick"))}</option>`]
      .concat(sug.map((c) => `<option value="${esc(S.model.bases[c.base].id)}">${esc(c.name)} · ${Math.round(100 * c.score)} %</option>`))
      .concat([`<option value="__skip">${esc(t("exo.skip"))}</option>`]);
    return `<div class="exo-map"><span class="lbl" title="${esc(r.label)}">${esc(r.label)}</span>`
      + (sug.length ? `<select data-mtbmap="${esc(r.label)}">${opts.join("")}</select>` : `<span class="absent">${esc(t("exo.noCandidate"))}</span>`)
      + `<span class="val meta">${r.log2fc > 0 ? "+" : ""}${r.log2fc.toFixed(2)}</span></div>`;
  }).join("");
  out.querySelectorAll("[data-mtbmap]").forEach((sel) => {
    sel.onchange = () => {
      const key = sel.dataset.mtbmap.trim().toLowerCase();
      if (!sel.value) MTB.manual.delete(key); else MTB.manual.set(key, sel.value === "__skip" ? "" : sel.value);
      saveMetMap(S.slug, MTB.manual);
      mtbRun();
    };
  });
}

// ------------------------------------------------ regulatory network inference ----
// Signed TF activity via ULM (js/core/reginfer.js) from user differential RNA-seq (A vs B), optionally
// combined with intracellular metabolomics for 3-step causal chains and bottleneck mechanism classification.
// Validated on E. coli single & double TF knockouts (GSE153906 / GSE195954); metabolomics-only TF inference
// is intentionally omitted because whole-sample permutation testing showed it is underpowered.

const REG_MODELS = new Set(["human-gem", "mouse-gem", "rat-gem", "zebrafish-gem", "fruitfly-gem", "worm-gem", "yeast-gem", "ecoli-gem"]);
const REG = { data: null, index: null, slug: null, markedStatic: false, rnaMap: null, result: null, rnaSummary: null, overlay: true, markedTf: null, markedRxns: null, joint: null, routes: null, routeIdx: 0, sortProc: "ulm", sortMet: -1, fbaImpact: null, fbaBusy: null, fileName: "" };

function rnaMapData(kind, force = false) {
  if ((!force && !REG.overlay) || !REG.rnaSummary || !S.model) return null;
  if (kind === "sub") return REG.rnaSummary;
  const G = groups();
  const buckets = Array.from({ length: G.n }, () => []);
  for (const [j, fc] of REG.rnaSummary.fcByRxn) {
    const g = G.groupOf[j];
    if (g >= 0) buckets[g].push(fc);
  }
  const medFc = new Float64Array(G.n).fill(NaN);
  const count = new Int32Array(G.n);
  for (let g = 0; g < G.n; g++) {
    const arr = buckets[g];
    if (!arr.length) continue;
    arr.sort((a, b) => a - b);
    const mid = arr.length >> 1;
    medFc[g] = arr.length % 2 ? arr[mid] : 0.5 * (arr[mid - 1] + arr[mid]);
    count[g] = arr.length;
  }
  return { medFc, count };
}

// ---------------------------------------------------------------- co-expression network ----
// data/<slug>/coexpression.bin (MetfluxTools build_coexpression.py; core/coexprop.js), fetched on first use. Two uses:
// · the "coexpr" map layer: with a differential RNA-seq table loaded, each reaction is coloured by whether its
//   co-expression neighbourhood moved (zEmp, empirical null).  The permutation null takes 5-15 s on the animal
//   networks, so it runs in a worker (core/coexpr.worker.js) right after the RNA-seq analysis;
// · "co-regulated with": from a reaction or a regulator, the reactions nearest in the network.  Network only, no data
//   needed.  Co-expression is association, not regulation: the wording says "moves with", never "regulated by".
const CX = { slug: null, net: null, loading: null, loadingSlug: null, meta: null, src: null, sup: null, rows: null, byRxn: null,
  busy: false, prog: 0, err: "", worker: null, cand: new Map(), tfAct: null, coreg: null, sym: null, netOpen: true,
  mods: {}, modsLoading: {}, modScore: {} };
const cxUrl = (slug) => `data/${slug}/coexpression.bin`;
const cxReady = () => !!(CX.rows && CX.slug === S.slug && CX.src && CX.src === REG.rnaMap);

async function loadCoexpr() {
  if (!REG_MODELS.has(S.slug)) return null;
  if (CX.net && CX.slug === S.slug) return CX.net;
  if (CX.loading && CX.loadingSlug === S.slug) return CX.loading;
  const slug = S.slug;
  CX.loadingSlug = slug;
  // a load for another organism may finish after this one started: each clears CX.loading only if it is still its own
  const p = fetch(cxUrl(slug)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    const j = b && decodeCoexpression(b);
    if (CX.loading === p) CX.loading = null;
    if (!j || S.slug !== slug) return null;
    CX.net = loadCoexpression(j); CX.slug = slug; CX.meta = j.meta; CX.coreg = null;
    return CX.net;
  }).catch(() => { if (CX.loading === p) CX.loading = null; return null; });
  CX.loading = p;
  return p;
}

function cxReset() {
  CX.seq = (CX.seq || 0) + 1; // invalidates a cxStart still waiting for the network
  if (CX.worker) { CX.worker.terminate(); CX.worker = null; }
  CX.src = null; CX.sup = null; CX.rows = null; CX.byRxn = null; CX.busy = false; CX.prog = 0; CX.err = "";
  CX.cand = new Map(); CX.tfAct = null; CX.modScore = {};
  if (S.layer === "coexpr") S.layer = "flux";
}

/** Neighbourhood support for the loaded RNA-seq table, in a worker; reaction scores on the page when it is back. */
async function cxStart() {
  cxReset();
  const src = REG.rnaMap, slug = S.slug, seq = CX.seq;
  if (!src) return;
  CX.busy = true; CX.src = src;
  const [net] = await Promise.all([loadCoexpr(), loadAllModules()]);
  if (seq !== CX.seq) return; // another start or a reset came in meanwhile: it owns CX now
  if (!net || REG.rnaMap !== src || S.slug !== slug) { if (CX.src === src) { CX.busy = false; CX.err = net ? "" : "no network"; } return; }
  // the module summary needs only the network and the table (no permutations): show it in the results now
  if (modSetsFor().some((k) => cxModsData(k)) && REG.result && $("regOut") && !$("regOut").hidden) regRender();
  const w = new Worker(new URL("./core/coexpr.worker.js", import.meta.url), { type: "module" });
  CX.worker = w;
  w.onmessage = (ev) => {
    const m = ev.data;
    if (CX.worker !== w) return;
    if (m.type === "progress") { CX.prog = m.i / m.n; syncLayerSel(frame()); return; }
    w.terminate(); CX.worker = null; CX.busy = false;
    if (m.type === "error" || REG.rnaMap !== src || S.slug !== slug) { CX.err = m.message || ""; syncLayerSel(frame()); return; }
    CX.sup = m.sup;
    CX.rows = reactionPressure(net, S.model, m.sup);
    CX.byRxn = new Map(CX.rows.map((r) => [r.rxn, r]));
    applyFrame(); renderDetails();
  };
  w.onerror = (e) => { if (CX.worker !== w) return; w.terminate(); CX.worker = null; CX.busy = false; CX.err = String(e.message || "worker"); syncLayerSel(frame()); };
  const entries = [...src].map(([k, v]) => [k, Number.isFinite(v.stat) ? v.stat : v.log2fc]).filter(([, x]) => Number.isFinite(x));
  // 100 permutations on the animal networks (> 10 000 genes): half the wait (about 9 s instead of 18 in Firefox for
  // human); the per-gene sd is then good to about 7 %, and the empirical null rescales z anyway
  w.postMessage({ url: new URL(cxUrl(slug), location.href).href, entries, nPerm: net.n > 10000 ? 100 : 200 });
}

function cxTfActivity() {
  if (!REG.data || !REG.rnaMap) return null;
  if (CX.tfAct?.src !== REG.rnaMap) CX.tfAct = { src: REG.rnaMap, list: tfActivityFromTable(REG.data, REG.rnaMap) };
  return CX.tfAct.list;
}

/** Target genes of a regulator in the regulon file (any sign). */
function regulonTargetGenes(tf) {
  const e = REG.data?.tfs?.find(([n]) => n === tf);
  if (!e) return [];
  const out = [];
  for (let k = 0; k < e[1].length; k += 2) out.push(REG.data.genes[e[1][k]]);
  return out;
}

const fmtFold = (l2) => { const x = 2 ** l2; return x >= 10 ? Math.round(x).toString() : x.toFixed(1); };

function coregListHtml(c, withNet = true) {
  const row = (x) => {
    const r = S.model.rxns[x.rxn];
    return `<div class="reg-row reg-up" data-regrxn="${x.rxn}" title="${esc(r.id + " · " + (S.model.subsystems[r.ss] || ""))}">`
      + `<span class="reg-arrow">${x.nSeed ? "●" : "⟡"}</span><span class="nm">${esc(r.n || r.id)}</span><span class="val">×${fmtFold(x.log2e)}</span>`
      + `<span class="reg-genes">${esc(x.genes.slice(0, 3).map((g) => g.gene).join(", "))}</span></div>`;
  };
  const list = (rows) => `<div class="reg-list">${rows.map(row).join("")}</div>`;
  if (!c.res.rows.length) return `<div class="hint">${esc(t("cx.none"))}</div>`;
  if (c.seed.type === "rxn") return `<div class="hint" style="margin-top:4px">${t("cx.listHint")}</div>` + list(c.res.rows.slice(0, 8)) + (withNet ? coregNetHtml(c) : "");
  // a regulon: its co-expressed core (known targets), then what moves with them without being in the regulon file
  const core = c.res.rows.filter((x) => x.nSeed).slice(0, 6), beyond = c.res.rows.filter((x) => !x.nSeed).slice(0, 5);
  const mod = c.seed.type === "mod";
  return `<div class="hint" style="margin-top:4px">${t(mod ? "cx.modCore" : "cx.listCore")}</div>` + list(core)
    + (beyond.length ? `<div class="hint" style="margin-top:4px">${t(mod ? "cx.modBeyond" : "cx.listBeyond")}</div>` + list(beyond) : "") + (withNet ? coregNetHtml(c) : "");
}
const coregFor = (type, ref) => (CX.coreg && CX.coreg.slug === S.slug && CX.coreg.seed.type === type && CX.coreg.seed.ref === ref ? CX.coreg : null);

// Gene network of a "moves with" neighbourhood: the seed genes and the genes the propagation reaches most
// (coexprop.geneNeighbourhood), drawn by force layout.  Genes without a model reaction (regulators, transporters,
// lncRNAs) are kept: they are often the explanation (SREBF2, INSIG1 and PCSK9 around HMGCR).
function cxModelSymbols() {
  if (CX.sym?.slug === S.slug && CX.sym.net === CX.net) return CX.sym.map;
  const map = new Map();
  for (const sym of S.search.geneRxns.keys()) { const i = CX.net.index.get(geneKey(sym)); if (i !== undefined && !map.has(i)) map.set(i, sym); }
  CX.sym = { slug: S.slug, net: CX.net, map };
  return map;
}
function coregNet(c) {
  if (c.gnet) return c.gnet;
  const syms = cxModelSymbols();
  const g = geneNeighbourhood(CX.net, c.s, { maxNodes: 50, maxSeed: 20, metabolic: new Set(syms.keys()) });
  const anchor = new Set(g.nodes.length && g.nodes.filter((x) => x.seed).length <= 3 ? g.nodes.map((x, k) => (x.seed ? k : -1)).filter((k) => k >= 0) : []);
  const { x, y } = forceLayout(g.nodes.length, g.edges, { anchor });
  g.nodes.forEach((nd, k) => { nd.x = x[k]; nd.y = y[k]; nd.sym = syms.get(nd.i) || null; });
  return (c.gnet = g);
}
function cxGeneFc(nd) {
  const m = REG.rnaMap;
  if (!m) return null;
  for (const k of [nd.gene, CX.net.loci[nd.i], nd.sym]) { const v = k && m.get(String(k).toLowerCase()); if (v && Number.isFinite(v.log2fc)) return v.log2fc; }
  return NaN;
}
function coregNetHtml(c) {
  const g = coregNet(c);
  if (g.nodes.length < 3) return "";
  const W = 300, H = 230, P = 10, X = (nd) => P + nd.x * (W - 2 * P - 40), Y = (nd) => P + nd.y * (H - 2 * P);
  const tfs = REG.data && REG.slug === S.slug ? new Map(REG.data.tfs.map(([n]) => [geneKey(n), n])) : null;
  const wMax = Math.max(1e-9, ...g.edges.map((e) => e.w)), hasData = !!REG.rnaMap;
  const edges = g.edges.map((e, k) => {
    const a = g.nodes[e.a], b = g.nodes[e.b], r = e.w / wMax;
    return `<line data-cxe="${e.a} ${e.b}" x1="${X(a).toFixed(1)}" y1="${Y(a).toFixed(1)}" x2="${X(b).toFixed(1)}" y2="${Y(b).toFixed(1)}" stroke-width="${(0.5 + 1.2 * r).toFixed(2)}" stroke-opacity="${(0.18 + 0.4 * r).toFixed(2)}"/>`;
  }).join("");
  // labels: seeds first, then metabolic genes, then the rest, each placed right (or left) of its node if free
  const boxes = [], lab = new Map(), cw = 4.5;
  const order = g.nodes.map((nd, k) => k).sort((a, b) => (g.nodes[b].seed - g.nodes[a].seed) || (g.nodes[b].metabolic - g.nodes[a].metabolic) || (g.nodes[b].log2e - g.nodes[a].log2e));
  for (const k of order) {
    const nd = g.nodes[k], w = cw * nd.gene.length, x = X(nd), y = Y(nd);
    for (const [bx, anc] of [[x + 6, "start"], [x - 6 - w, "end"]]) {
      const bb = [bx, y - 4, bx + w, y + 4];
      if (bb[0] < 0 || bb[2] > W) continue;
      const hitNode = g.nodes.some((o, m) => m !== k && X(o) > bb[0] - 3 && X(o) < bb[2] + 3 && Y(o) > bb[1] - 3 && Y(o) < bb[3] + 3);
      if (hitNode || boxes.some((o) => !(bb[2] < o[0] || bb[0] > o[2] || bb[3] < o[1] || bb[1] > o[3]))) continue;
      boxes.push(bb); lab.set(k, [anc === "start" ? x + 6 : x - 6, anc]); break;
    }
  }
  const nodes = g.nodes.map((nd, k) => {
    const x = X(nd), y = Y(nd), fc = hasData ? cxGeneFc(nd) : null, tfName = tfs?.get(geneKey(nd.gene)), isTf = !!tfName;
    const r = nd.seed ? 5 : nd.metabolic ? 4 : 3;
    const cls = `cxn${nd.seed ? " seed" : ""}${nd.metabolic ? " met" : ""}${isTf ? " tf" : ""}${hasData && !Number.isFinite(fc) ? " nodata" : ""}`;
    const fill = hasData && Number.isFinite(fc) ? ` style="fill:${deltaColor(Math.max(-1, Math.min(1, fc / 2)))}"` : "";
    const shape = isTf ? `<rect x="${(x - r).toFixed(1)}" y="${(y - r).toFixed(1)}" width="${2 * r}" height="${2 * r}" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"${fill}/>`
      : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"${fill}/>`;
    const tip = `${nd.gene}${nd.sym && nd.sym !== nd.gene ? ` (${nd.sym})` : ""} · ${nd.seed ? t("cx.netSeed") : `×${fmtFold(nd.log2e)}`}`
      + (hasData ? ` · log2FC ${Number.isFinite(fc) ? (fc > 0 ? "+" : "") + fc.toFixed(2) : "—"}` : "")
      + (isTf ? ` · ${t("reg.clickMarkTf")}` : nd.metabolic ? ` · ${t("cx.netClickGene")}` : ` · ${t("cx.netNoRxn")}`);
    const l = lab.get(k);
    return `<g class="${cls}" data-cxg="${k}"${isTf ? ` data-cxtf="${esc(tfName)}"` : ""}><title>${esc(tip)}</title>${shape}${l ? `<text x="${l[0].toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="${l[1]}">${esc(nd.gene)}</text>` : ""}</g>`;
  }).join("");
  return `<details class="cx-net"${CX.netOpen === false ? "" : " open"}><summary>${esc(t("cx.netTitle", { n: g.nodes.length }))}</summary>`
    + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("cx.netTitle", { n: g.nodes.length }))}"><g class="cxe">${edges}</g>${nodes}</svg>`
    + `<div class="hint">${t(hasData ? "cx.netLegData" : "cx.netLeg")}</div></details>`;
}

/** Reaction card, properties: the network-only "co-regulated with" button (and its list once computed). */
function coregKvHtml(j) {
  if (!REG_MODELS.has(S.slug) || !S.model.rxns[j]?.g) return "";
  const cur = coregFor("rxn", j);
  // the gene network spans the card (in the value column its labels would be ~6 px)
  const netHtml = cur?.res.rows.length ? coregNetHtml(cur) : "";
  return `<dt>${t("cx.rxnLabel")}</dt><dd><button type="button" class="map-view-btn" data-coreg="${j}" title="${esc(t("cx.btnTip"))}">⟡ ${esc(t("cx.btn"))}</button>${cur ? coregListHtml(cur, false) : ""}</dd>`
    + (netHtml ? `<dd class="cx-wide">${netHtml}</dd>` : "");
}

/** Regulon card: the same from the regulator's targets. */
function coregTfHtml(tf) {
  if (!REG_MODELS.has(S.slug) || !REG.data) return "";
  const cur = coregFor("tf", tf);
  return `<div style="margin:6px 0"><button type="button" class="map-view-btn" data-coreg="tf:${esc(tf)}" title="${esc(t("cx.btnTfTip", { tf }))}">⟡ ${esc(t("cx.btnTf"))}</button>${cur ? coregListHtml(cur) : ""}</div>`;
}

/** Reaction card, results: pressure of the co-expression neighbourhood and the regulators that could explain it. */
function cxPressureKvHtml(j) {
  if (!cxReady()) return "";
  const row = CX.byRxn.get(j);
  if (!row) return "";
  const strong = row.q < 0.05 || Math.abs(row.z) >= 1.96;
  let cand = CX.cand.get(j);
  if (cand === undefined && strong && REG.data) {
    cand = pressureCandidates(CX.net, S.model, REG.data, j, { tfActivity: cxTfActivity() })
      .filter((c) => Number.isFinite(c.joint) && c.joint > 0).sort((a, b) => b.joint - a.joint).slice(0, 4);
    CX.cand.set(j, cand);
  }
  const chips = (cand || []).map((c) => {
    const cls = c.supported ? (c.activity > 0 ? " up" : " down") : " known";
    const tip = `${c.tf} · ${t("cx.candTip", { za: c.zAssoc.toFixed(1), act: (c.activity > 0 ? "+" : "") + c.activity.toFixed(1) })}${c.direct ? " · " + t("cx.candDirect") : ""} — ${t("reg.clickMarkTf")}`;
    return `<span class="rna-chip${cls}" data-marktf="${esc(c.tf)}" title="${esc(tip)}">${esc(c.tf)}${c.direct ? " ●" : ""}</span>`;
  }).join("");
  const z = (row.z > 0 ? "+" : "") + row.z.toFixed(1);
  return `<dt>${t("cx.pressLabel")}</dt><dd><b>z ${z}</b>${row.q < 0.05 ? ` · q = ${row.q < 1e-4 ? row.q.toExponential(1) : row.q.toFixed(3)}` : ""}`
    + `${row.discordant ? ` <span class="reg-tag unres">${esc(t("cx.discShort"))}</span>` : ""} ${layerBtnHtml("coexpr")}`
    + `<div class="hint">${t(row.discordant ? "cx.pressHintDisc" : "cx.pressHint")}</div>`
    + (chips ? `<div class="tf-line"><span class="tf-lbl">${t("cx.candLbl")}</span><span class="rna-chips">${chips}</span></div>` : "")
    + `</dd>`;
}

// Gene modules, two sets.  "cx": co-expression modules (data/<slug>/coexmodules.json, MetfluxTools
// build_coexpression_modules.mjs), the network cut once, offline, into programmes of genes that move together (Louvain
// + connected components; 129-474 modules of >= 10 genes), each named by the model subsystems and curated regulons
// enriched in it.  "im": for E. coli also the iModulons of PRECISE-1K (data/ecoli-gem/imodulons.json; independent
// components of the same compendium, curated names and regulators, signed gene weights, may overlap).  Uses: the
// module(s) of a reaction (its card), the module card and map, and a differential table summarised by module
// (coexprop.moduleScores).  Module refs are "<set>:<index>".
const MODSETS = { cx: { file: "coexmodules.json" }, im: { file: "imodulons.json", slugs: new Set(["ecoli-gem"]) } };
const modSetsFor = () => Object.keys(MODSETS).filter((k) => REG_MODELS.has(S.slug) && (!MODSETS[k].slugs || MODSETS[k].slugs.has(S.slug)));
function loadCxModules(set = "cx") {
  if (!modSetsFor().includes(set)) return Promise.resolve(null);
  const cur = CX.mods[set];
  if (cur?.slug === S.slug) return Promise.resolve(cur.data);
  if (CX.modsLoading[set]?.slug === S.slug) return CX.modsLoading[set].p;
  const slug = S.slug;
  const p = fetch(`data/${slug}/${MODSETS[set].file}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
    if (CX.modsLoading[set]?.p === p) CX.modsLoading[set] = null;
    if (S.slug !== slug) return null;
    CX.mods[set] = { slug, data: d };   // null data is remembered too: no refetch loop from the cards
    return d;
  });
  CX.modsLoading[set] = { slug, p };
  return p;
}
const loadAllModules = () => Promise.all(modSetsFor().map((k) => loadCxModules(k)));
const cxModsData = (set = "cx") => (CX.mods[set]?.slug === S.slug ? CX.mods[set].data : null);
const modRef = (set, k) => `${set}:${k}`;
const parseModRef = (ref) => { const i = String(ref).indexOf(":"); return i < 0 ? { set: "cx", k: +ref } : { set: ref.slice(0, i), k: +ref.slice(i + 1) }; };
const modName = (set, k) => (set === "im" ? cxModsData("im")?.modules[k]?.name || `iM${k + 1}` : `M${k + 1}`);
function modLabel(set, m) {
  if (set === "im") return m.function || m.category || m.hubs.slice(0, 3).join(", ");
  if (m.ss.length) return m.ss.slice(0, 2).map((x) => x[0]).join(" · ");
  if (m.tfs.length) return t("cx.modRegLbl", { tfs: m.tfs.slice(0, 2).map((x) => x[0]).join(", ") });
  return m.hubs.slice(0, 3).join(", ");
}
const shortLbl = (x, n = 40) => (x.length > n ? x.slice(0, n - 1).replace(/[\s·,;]+\S*$/, "") + "…" : x);
/** Scores of the loaded table per module of a set (null until the network, the set and a table are all there). */
function cxModScores(set = "cx") {
  const d = cxModsData(set);
  if (!d || !REG.rnaMap || !CX.net || CX.slug !== S.slug) return null;
  const c = CX.modScore[set];
  if (c?.src !== REG.rnaMap || c.data !== d) CX.modScore[set] = { src: REG.rnaMap, data: d, rows: moduleScores(CX.net, d.modules, REG.rnaMap) };
  return CX.modScore[set].rows;
}
const fmtZ = (z) => (z > 0 ? "+" : "") + z.toFixed(1);
const fmtQ = (q) => (q < 1e-4 ? q.toExponential(1) : q.toFixed(3));
const fmtAct = (set, r) => (Number.isFinite(r.meanFc) ? (r.meanFc > 0 ? "+" : "") + r.meanFc.toFixed(set === "im" ? 1 : 2) : "—");
function modRowHtml(set, d, r) {
  const m = d.modules[r.mod], up = r.zEmp > 0;
  const tip = `${modName(set, r.mod)} · ${modLabel(set, m)} — ${t(set === "im" ? "cx.imRowTip" : "cx.modRowTip", { n: m.n, meas: r.nMeas, fc: fmtAct(set, r) })}`;
  return `<div class="reg-row ${up ? "reg-up" : "reg-down"}" data-cxmod="${modRef(set, r.mod)}" title="${esc(tip)}"><span class="reg-arrow">${up ? "▲" : "▼"}</span>`
    + `<span class="nm">${esc(modName(set, r.mod))} · ${esc(shortLbl(modLabel(set, m), 60))}</span><span class="val">z ${fmtZ(r.zEmp)}</span>`
    + `<span class="reg-genes">${esc(m.hubs.slice(0, 4).join(", "))} · ${t("cx.modNGenes", { n: m.n })}</span></div>`;
}
/** RNA-seq results (dialog): the programmes that moved, for each set of the model. */
function cxModRegHtml() {
  return modSetsFor().map((set) => {
    const d = cxModsData(set), rows = cxModScores(set);
    if (!d || !rows) return "";
    const tested = rows.filter((r) => Number.isFinite(r.zEmp));
    const sig = tested.filter((r) => r.q < 0.05).sort((a, b) => Math.abs(b.zEmp) - Math.abs(a.zEmp));
    const up = sig.filter((r) => r.zEmp > 0).slice(0, 8), down = sig.filter((r) => r.zEmp < 0).slice(0, 8);
    const pre = set === "im" ? "cx.im" : "cx.mod";
    return `<details class="scr-group" open><summary>${t(pre + "Title", { n: sig.length, total: tested.length })}</summary>`
      + `<div class="hint">${t(pre + "Hint")}</div>`
      + (sig.length ? `<div class="reg-list">${[...up, ...down].map((r) => modRowHtml(set, d, r)).join("")}</div>` : `<p class="hint">${t(pre + "None")}</p>`)
      + `</details>`;
  }).join("");
}
/** Reaction card: the module(s) of its genes, one row per set. */
function cxModKvHtml(j) {
  const r = S.model.rxns[j];
  if (!r?.g) return "";
  return modSetsFor().map((set) => {
    const d = cxModsData(set);
    if (!d) {
      if (CX.mods[set]?.slug !== S.slug) loadCxModules(set).then((x) => { if (x && S.sel?.type === "rxn" && S.sel.rxn === j) renderDetails(); });
      return "";
    }
    const cnt = new Map();
    for (const tok of gprGeneWeights(r.g).keys()) for (const k of [].concat(d.gpr[tok] ?? [])) cnt.set(k, (cnt.get(k) || 0) + 1);
    if (!cnt.size) return "";
    const sc = cxModScores(set);
    const chips = [...cnt].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4).map(([k, nG]) => {
      const m = d.modules[k], row = sc?.[k], sig = row && row.q < 0.05;
      const cls = sig ? (row.zEmp > 0 ? " up" : " down") : " known";
      const tip = `${modName(set, k)} · ${modLabel(set, m)} · ${t("cx.modNGenes", { n: m.n })}${cnt.size > 1 ? ` (${t("cx.modOfRxn", { n: nG })})` : ""}`
        + (row && Number.isFinite(row.zEmp) ? ` · z ${fmtZ(row.zEmp)}${sig ? `, q ${fmtQ(row.q)}` : ""}` : "") + ` — ${t("cx.modClick")}`;
      const lbl = set === "im" ? modName(set, k) : `${modName(set, k)} · ${shortLbl(modLabel(set, m))}`;
      return `<span class="rna-chip${cls}" data-cxmod="${modRef(set, k)}" title="${esc(tip)}">${esc(lbl)}</span>`;
    }).join("");
    return `<dt>${t(set === "im" ? "cx.imLabel" : "cx.modLabel")}</dt><dd><span class="rna-chips">${chips}</span></dd>`;
  }).join("");
}
/** Module card (either set). */
function cxModHtml(set, k) {
  const d = cxModsData(set), m = d?.modules[k], im = set === "im";
  const kind = t(im ? "cx.imKind" : "cx.modKind");
  if (!m) return `<div class="kind">${kind}</div><h3>${esc(modName(set, k))}</h3><div class="note">${t("cx.modGone")}</div>`;
  const row = cxModScores(set)?.[k];
  const known = (tf) => REG.data?.tfs?.find(([n]) => n.toLowerCase() === tf.toLowerCase())?.[0];
  const tfChip = (x) => {
    const kn = known(x[0]);
    const tip = t("cx.modTfTip", { tf: x[0], k: x[1], fold: x[2], q: x[3] }) + (kn ? " — " + t("reg.clickMarkTf") : "");
    return `<span class="rna-chip known"${kn ? ` data-marktf="${esc(kn)}"` : ""} title="${esc(tip)}">${esc(x[0])} ×${x[2]}</span>`;
  };
  const ss = m.ss.map((x) => `<div>${esc(x[0])} <span class="meta">×${x[2]} · ${t("cx.modNGenes", { n: x[1] })} · q ${x[3]}</span></div>`).join("");
  const cur = coregFor("mod", modRef(set, k));
  const gene = (g, r) => {
    const w = im ? `<span class="meta">${m.w[r] > 0 ? "+" : "−"}</span>` : "";
    return (S.search.geneRxns.has(g) ? `<span class="linkish" data-go="gene:${esc(g)}">${esc(g)}</span>` : esc(g)) + w;
  };
  // iModulon: the curated regulator(s) of PRECISE-1K ("GadX+GadW", "Crp/Fis"), each linked to its regulon if we have it
  const regChips = im && m.regulator ? m.regulator.split(/[+/,]/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const kn = known(x);
    return `<span class="rna-chip known"${kn ? ` data-marktf="${esc(kn)}" title="${esc(t("reg.clickMarkTf"))}"` : ""}>${esc(x)}</span>`;
  }).join("") : "";
  const meta = d.meta;
  return `<div class="kind">${kind}</div><h3>${esc(modName(set, k))}${im ? "" : ` · ${esc(modLabel(set, m))}`}</h3>`
    + (im && m.function ? `<p style="margin:2px 0 6px">${esc(m.function)}</p>` : "")
    + `<dl class="kv">`
    + (im ? `<dt>${t("cx.imCat")}</dt><dd>${esc([m.category, m.system].filter(Boolean).join(" · ") || "—")}${m.singleGene ? ` <span class="reg-tag unres">${t("cx.imSingle")}</span>` : ""}</dd>`
      + (regChips ? `<dt>${t("cx.imReg")}</dt><dd><span class="rna-chips">${regChips}</span>${m.f1 != null ? ` <span class="meta">F1 ${m.f1}</span>` : ""}</dd>` : "")
      + `<dt>${t("cx.imVar")}</dt><dd>${(100 * m.expVar).toFixed(1)} %</dd>` : "")
    + `<dt>${t("cx.modSize")}</dt><dd>${t("cx.modSizeVal", { n: m.n, met: m.nMet, rx: m.nRxns })}</dd>`
    + (ss ? `<dt>${t("cx.modSs")}</dt><dd>${ss}</dd>` : "")
    + (m.tfs.length ? `<dt>${t("cx.modTfs")}</dt><dd><span class="rna-chips">${m.tfs.map(tfChip).join("")}</span></dd>` : "")
    + `<dt>${t(im ? "cx.imHubs" : "cx.modHubs")}</dt><dd>${esc(m.hubs.join(", "))}</dd>`
    + (row && Number.isFinite(row.zEmp)
      ? `<dt>${t("cx.modData")}</dt><dd><b>z ${fmtZ(row.zEmp)}</b>${row.q < 0.05 ? ` · q = ${fmtQ(row.q)}` : ""} · ${t(im ? "cx.imDataVal" : "cx.modDataVal", { meas: row.nMeas, fc: fmtAct(set, row) })}<div class="hint">${t(im ? "cx.imDataHint" : "cx.modDataHint")}</div></dd>`
      : "")
    + `<dt>${t("cx.rxnLabel")}</dt><dd><button type="button" class="map-view-btn" data-coreg="mod:${modRef(set, k)}" title="${esc(t("cx.modBtnTip"))}">⟡ ${esc(t("cx.modBtn"))}</button>${cur ? coregListHtml(cur, false) : ""}</dd>`
    + (cur?.res.rows.length ? `<dd class="cx-wide">${coregNetHtml(cur)}</dd>` : "")
    + `</dl>`
    + `<details class="scr-group"><summary>${t(im ? "cx.imGenes" : "cx.modGenes", { n: m.n })}</summary><div class="hint" style="line-height:1.7">${m.genes.map(gene).join(", ")}</div></details>`
    + `<div class="hint">${im ? t("cx.imMethod", { n: d.modules.length }) : t("cx.modMethod", { g: meta.resolution, q: meta.modularity.toFixed(2), n: d.modules.length })}</div>`;
}

/** Map of the reactions nearest to a seed in the co-expression network (network loaded; returns false otherwise). */
function openCoregViewSync(seed, skipPush = false) {
  const net = CX.net && CX.slug === S.slug ? CX.net : null;
  if (!net) return false;
  let c = coregFor(seed.type, seed.ref);
  if (!c) {
    let s, exclude = null;
    if (seed.type === "rxn") { s = seedFromReaction(net, S.model, seed.ref); exclude = new Set([seed.ref]); }
    else if (seed.type === "mod") { const { set, k } = parseModRef(seed.ref); s = seedFromGenes(net, cxModsData(set)?.modules[k]?.genes || []); }
    else s = seedFromGenes(net, regulonTargetGenes(seed.ref));
    if (!s.size) return false;
    const isSet = seed.type !== "rxn";   // a regulon or a module: the seed genes are the programme, their reactions count
    c = CX.coreg = { slug: S.slug, seed, s, res: coregulatedReactions(net, S.model, s, { exclude, limit: isSet ? 400 : 40, perGeneSet: 2, includeSeed: isSet }) };
  }
  // a regulon's (or module's) map: its co-expressed core plus up to 5 partners outside it
  const rxns = seed.type === "rxn" ? [seed.ref, ...c.res.rows.map((x) => x.rxn)]
    : [...c.res.rows.filter((x) => x.nSeed).slice(0, 11), ...c.res.rows.filter((x) => !x.nSeed).slice(0, 5)].map((x) => x.rxn);
  if (rxns.length < 2) return false;
  const out = buildRegulonScene({ model: S.model, index: S.index, frame: frame(), rnaFc: REG.rnaSummary?.fcByRxn || null, regulonRoutes }, rxns, 16, "given");
  if (!out.scene) return false;
  if (!skipPush) navPush();
  S.view = { kind: "focus", ss: -1, center: { type: "coexpr", ref: seed.ref, seedType: seed.type } };
  $("listView").hidden = true;
  map.setScene(out.scene);
  renderCrumbs();
  return true;
}
let cxModSeq = 0;
/** Module card plus its map (reactions of the module and their closest partners). */
async function cxOpenModule(ref) {
  const my = ++cxModSeq;
  const { set, k } = parseModRef(ref);
  descend({ type: "cxmod", set, k });
  S.sel = { type: "cxmod", set, k };
  renderDetails();
  const ok = await openCoregView({ type: "mod", ref: modRef(set, k) }, true);
  if (my !== cxModSeq) return;
  if (ok) applyFrame();
  renderDetails();
}
async function openCoregView(seed, skipPush = false, restoring = false) {
  if (restoring) return openCoregViewSync(seed, true);
  // the regulon file also for a reaction seed: regulators in its gene network are drawn as such (0.1-0.5 MB; worm 2.8)
  const [net] = await Promise.all([loadCoexpr(), loadRegulons().catch(() => null), loadAllModules()]);
  if (!net) return false;
  return openCoregViewSync(seed, skipPush);
}

function updateRegButton() {
  const btn = $("regOpen");
  if (!btn) return;
  const ok = REG_MODELS.has(S.slug);
  btn.disabled = !ok;
  btn.title = ok ? t("reg.openTitle") : t("reg.noModel");
  // Fetch the regulon file alongside the model, in the background. Which factors are known to regulate a
  // reaction is a property of the model, not of an experiment, so the reaction cards should not have to
  // wait for someone to open the RNA-seq dialog. Failure is silent: the cards simply show no regulators.
  if (ok && REG.slug !== S.slug) loadRegulons().then(() => { if (S.sel?.type === "rxn") renderDetails(); }).catch(() => {});
}

async function loadRegulons() {
  if (REG.data && REG.slug === S.slug) return REG.data;
  if (!REG_MODELS.has(S.slug)) return null;
  const slug = S.slug;
  if (REG.loading?.slug === slug) return REG.loading.p;
  // the slug is fixed before the first await: a model switched meanwhile must not get the previous organism's regulons
  const p = (async () => {
    try {
      const r = await fetch(`data/${slug}/regulons.json`);
      if (!r.ok) return null;
      const data = await r.json();
      if (S.slug !== slug) return null;
      REG.data = data;
      REG.index = buildRegulonIndex(S.model, REG.data);   // usable with no RNA-seq at all
      REG.slug = slug;
      return REG.data;
    } catch { return null; }
    finally { if (REG.loading?.p === p) REG.loading = null; }
  })();
  REG.loading = { slug, p };
  return p;
}

function regClear(redraw = true) {
  if (REG.fbaBusy) REG.fbaBusy.stop = true;
  REG.rnaMap = null; REG.result = null; REG.rnaSummary = null; REG.overlay = false;
  cxReset();
  if (S.layer === "rna" || S.layer === "rnaPools" || S.layer === "multiomics") S.layer = MTB.result ? "mtb" : "flux";
  REG.markedTf = null; REG.markedRxns = null; REG.markedDir = null; REG.joint = null; REG.routes = null; REG.routeIdx = 0;
  REG.sortProc = "ulm"; REG.sortMet = -1; REG.fbaImpact = null; REG.fbaBusy = null;
  REG.conflicts = null; REG.likelyDegList = false; REG.scorecard = null;
  if (S.ctxRescuedRna?.size) { S.ctxRescuedRna = new Set(); computeContextBlock(); renderContext(); }
  map.markDir = null;
  if ($("regBar")) $("regBar").hidden = true;
  if ($("regShowMap")) $("regShowMap").checked = false;
  if ($("regNote")) $("regNote").textContent = "";
  if ($("regMarkTxt")) $("regMarkTxt").textContent = "";
  if ($("regText")) $("regText").value = "";
  if ($("regOut")) { $("regOut").hidden = true; $("regOut").textContent = ""; }
  if (map && S.sel?.type !== "gene") map.marks = null;
  if (MTB.result) mtbRender();
  if (redraw) { applyFrame(); renderDetails(); refreshSidebarBadges(); }
}

async function openRegDialog() {
  if (!REG_MODELS.has(S.slug)) return;
  if (!REG.result && !$("regText").value.trim()) {
    $("regFile").value = "";
    $("regText").value = "";
    $("regOut").hidden = true; $("regOut").textContent = ""; $("regStatus").textContent = "";
  }
  $("regMeta").textContent = t("reg.loading");
  renderFluxMethods();
  if (!$("regDialog").open) $("regDialog").showModal();
  const data = await loadRegulons();
  if (!data) { $("regMeta").textContent = t("reg.noModel"); return; }
  const lims = Array.isArray(data.meta?.limitations) ? data.meta.limitations : [];
  $("regMeta").innerHTML = esc(t("reg.meta", { src: data.meta.source, n: data.meta.nTFs }))
    + (lims.length
      ? `<details class="reg-lim" style="margin-top:4px;font-size:11.5px;color:var(--muted)"><summary style="cursor:pointer">${esc(t("reg.limitations", { n: lims.length }))}</summary><ul style="margin:4px 0 0 16px;padding:0">${lims.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`
      : "");
  // If metabolomics state changed since the last run, re-run automatically to refresh concordance
  if (REG.rnaMap && (!REG.result || REG.result.hasMet !== !!MTB.result)) await regRun();
  else if (REG.result) { $("regOut").hidden = false; regRender(); }
}

async function regRun() {
  const text = $("regText").value.trim();
  const status = $("regStatus"), out = $("regOut");
  if (!text) { status.textContent = t("reg.errEmpty"); return; }
  const parsed = parseRnaDiffTable(text);
  if (parsed.map.size < 20) {
    out.hidden = true;
    status.innerHTML = `<span class="err">${t("reg.errFew", { n: parsed.map.size })}</span>`;
    return;
  }
  const data = await loadRegulons();
  if (!data) { status.innerHTML = `<span class="err">${t("reg.noModel")}</span>`; return; }
  status.textContent = "";
  // a table keyed by loci (yeast ORFs, worm sequence names, fly CG numbers) misses the regulon and GPR symbols: when
  // fewer than half of its genes are regulon genes, rename the loci through the co-expression network's locus list
  const regKeys = new Set(data.genes.map(geneKey));
  let nReg = 0;
  for (const k of parsed.map.keys()) if (regKeys.has(k)) nReg++;
  if (nReg < 0.5 * parsed.map.size) {
    const net = await loadCoexpr();
    if (net) { const rn = renameLociToSymbols(net, parsed.map); if (rn.nRenamed) parsed.map = rn.map; }
  }
  const ctx = currentContext();
  const rawOff = ctx && S.base?.model?.genes ? offGenes(ctx, S.base.model.genes) : new Set();
  const effOff = effectiveOffGenes(ctx);
  const offSet = effOff.size ? new Set([...effOff].map((g) => g.toLowerCase())) : null;
  REG.conflicts = rawOff.size ? detectContextRnaConflicts(S.model, parsed.map, rawOff) : { genes: [], nRxns: 0 };
  const nChanged = [...parsed.map.values()].filter((v) => Math.abs(v.log2fc) >= 0.5).length;
  REG.likelyDegList = parsed.map.size < 1500 && (parsed.map.size < 400 || (nChanged / Math.max(1, parsed.map.size)) > 0.6);
  const hasMtb = !!MTB.result;
  if (hasMtb) MTB.net ??= metaboliteNetwork(S.model, S.layout);
  // the flux axis, if the user chose a method for it
  const sel = $("regFluxMethod");
  const method = sel && !sel.disabled ? sel.value : "";
  let fluxPair = null;
  if (method) {
    status.textContent = t("reg.solvingFlux");
    try { fluxPair = await fluxForRegulators(method, $("regCondA")?.value, $("regCondB")?.value); }
    catch { fluxPair = null; }
    status.textContent = "";
  }
  const res = inferRegulatorsMultiOmic(
    S.model,
    hasMtb ? MTB.net : null,
    data,
    hasMtb ? MTB.result.fcByBase : null,
    hasMtb ? MTB.result.qByBase : null,
    parsed.map,
    {
      thermo: S.base?.thermo?.rxns || null,
      flux: fluxPair,
      fluxVec: frame()?.v || null,
      offGenes: offSet,
      bottleneckSteps: hasMtb ? MTB.result.steps.slice(0, 12) : [],
      protByGene: PROT.diff?.byGene || null,
      phosphoByRxn: PROT.phosphoAnn?.byRxn || null,
    },
  );
  REG.rnaMap = parsed.map;
  REG.result = res;
  cxStart();   // co-expression neighbourhood layer: permutation null in a worker, ready a few seconds later
  REG.rnaSummary = summarizeRnaOnModel(S.model, parsed.map, res, { offGenes: offSet });
  REG.overlay = true;
  S.layer = MTB.result ? "multiomics" : "rna";
  REG.fbaImpact = null;
  if ($("regBar")) $("regBar").hidden = false;
  if ($("regShowMap")) $("regShowMap").checked = true;
  // one joint test per regulator, computed once. It returns p = null, with a reason, whenever the question
  // cannot be asked honestly -- which is most of the time, and is the point.
  REG.joint = new Map();
  if (res.flux) for (const e of res.tfs.slice(0, 40)) REG.joint.set(e.tf, jointFluxTest(e, res, 2000));
  out.hidden = false;
  regRender();
  if (MTB.result) mtbRender();
  applyFrame();
  renderDetails();
}

/**
 * Highlight a regulator's reactions on the map.
 *
 * With RNA-seq loaded this uses the inferred entry, where the sign per reaction is the DIRECTION the
 * regulator pushes it. Without RNA-seq it falls back to the regulon file, where the sign is only whether
 * the factor activates or represses those genes -- real knowledge, but a different claim. `REG.markedStatic`
 * records which of the two is on screen so the legend and the sidebar say the right thing.
 */
function regSyncMark(tfName) {
  let entry = REG.result?.tfs.find((x) => x.tf === tfName);
  REG.markedStatic = false;
  if (!entry || !entry.metRxns?.size) {
    if (!REG.index) return null;
    const rr = regulonReactions(REG.index, tfName);
    if (!rr.rxns.size) return null;
    entry = { tf: tfName, metRxns: rr.rxns, metRxnDir: rr.sign, rxnDrivers: rr.drivers, metGenes: [], nMetTargets: rr.rxns.size };
    REG.markedStatic = true;
  }
  REG.markedTf = entry.tf;
  REG.markedRxns = entry.metRxns;
  REG.markedDir = entry.metRxnDir || null;
  if ($("regMarkTxt")) $("regMarkTxt").textContent = t("reg.marked", { tf: entry.tf, n: entry.metRxns.size });
  if ($("regBar")) $("regBar").hidden = false;
  map.marks = REG.markedRxns;
  map.markDir = REG.markedDir;
  return entry;
}

function regMarkTf(tfName, fromTrail = false) {
  const entry = regSyncMark(tfName);
  if (!entry) return;
  if (!fromTrail) resetTrail();
  $("regDialog").close();
  // Centre the map on the regulon itself rather than on whichever single pathway holds most of it: a
  // regulon crosses pathways, and that is usually the interesting part. Falling back to the busiest
  // pathway keeps the old behaviour when the regulon has nothing to draw.
  if (!openRegulonView(entry.metRxns, fromTrail) && S.view.kind === "global") {
    const counts = new Map();
    for (const j of entry.metRxns) {
      const ss = S.model.rxns[j]?.ss;
      if (ss >= 0 && drawable(ss)) counts.set(ss, (counts.get(ss) || 0) + 1);
    }
    const best = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (best) openSubsystem(best[0], true);
  }
  S.sel = { type: "regulon", tf: entry.tf };   // its own view, with a way back to the summary
  map.marks = REG.markedRxns;
  map.markDir = entry.metRxnDir || null;
  applyFrame();
  renderDetails();
}

async function regTestTf(tfName) {
  if (REG.result?.signed === false) return;
  const entry = REG.result?.tfs.find((x) => x.tf === tfName);
  if (!entry) return;
  // Map concordantly downregulated metabolic target genes to canonical model gene refs
  const symToRef = new Map();
  for (const g of S.model.genes) {
    const ref = g[1] || g[0];
    if (g[1]) symToRef.set(g[1].toLowerCase(), ref);
    if (g[0] && !symToRef.has(g[0].toLowerCase())) symToRef.set(g[0].toLowerCase(), ref);
  }
  const downs = entry.metGenes
    .filter((mg) => mg.log2fc <= -0.35 && symToRef.has(mg.gene.toLowerCase()))
    .sort((a, b) => a.log2fc - b.log2fc)
    .slice(0, 8);
  if (!downs.length) return;
  $("regDialog").close();
  if (S.stale || !S.result) { await run(); if (S.stale || !S.result) return; }
  let baseId = S.compare;
  if (!baseId) {
    let nm = t("mtb.baseline");
    if (S.scenarios.some((x) => x.name === nm)) {
      let k = 2; while (S.scenarios.some((x) => x.name === `${nm} ${k}`)) k++;
      nm = `${nm} ${k}`;
    }
    const sc = compare.save(nm);
    if (sc) baseId = sc.id;
  }
  for (const mg of downs) {
    const ref = symToRef.get(mg.gene.toLowerCase());
    // Convert mRNA fold change into fractional activity cap (full KO if <= -2 log2FC)
    const a = mg.log2fc <= -2 ? 0 : Math.max(0.05, Math.min(0.5, Number(Math.pow(2, mg.log2fc).toFixed(2))));
    const ex = S.perturb.find((p) => p.type === "gene" && p.ref === ref);
    if (ex) ex.a = Math.min(ex.a, a); else S.perturb.push({ type: "gene", ref, a });
  }
  renderPerturb(); renderMeasured();
  await run();
  if (baseId) compare.setCompare(baseId);
  REG.markedTf = entry.tf;
  REG.markedRxns = entry.metRxns;
  REG.markedDir = entry.metRxnDir || null;
  $("regMarkTxt").textContent = t("reg.marked", { tf: entry.tf, n: entry.metRxns.size });
  $("regBar").hidden = false;
  map.marks = REG.markedRxns;
  map.markDir = REG.markedDir;
  setTask("cmp");
  applyFrame();
  renderDetails();
}

function regProcessOpts() {
  return { objective: S.cfg.objective, biomassRxn: S.index?.biomassRxn ?? -1 };
}

function regProcessSpec() {
  return REG.sortProc === "met" && REG.sortMet >= 0 ? { kind: "met", base: REG.sortMet } : REG.sortProc;
}

/** Active non-currency metabolites sorted by turnover on the current flux frame, for the process dropdown. */
function activeMetChoices(f) {
  if (!S.model || !f?.v) return [];
  const { model, index } = S, turn = new Float64Array(model.bases.length);
  model.rxns.forEach((r, j) => {
    const vj = f.v[j];
    if (!vj || r.removed || r.m.length < 2) return;
    const byB = new Map();
    for (let k = 0; k < r.m.length; k++) {
      const b = model.mets[r.m[k]].b;
      if (!index.currency[b]) byB.set(b, (byB.get(b) || 0) + r.c[k] * vj);
    }
    for (const [b, net] of byB) if (net > 1e-9) turn[b] += net;
  });
  const out = [];
  for (let b = 0; b < turn.length; b++) if (turn[b] > 1e-6) out.push({ base: b, name: model.bases[b].n, turnover: turn[b] });
  out.sort((a, b) => b.turnover - a.turnover);
  return out.slice(0, 45);
}

/** Format a Level 2 counterfactual FBA effect-size badge for `tfName` on `processSpec` (if already computed). */
function fbaBadgeHtml(tfName, processSpec) {
  const imp = REG.fbaImpact;
  if (!imp || imp.result !== S.result || !imp.byTf?.has(tfName)) return "";
  const rec = imp.byTf.get(tfName);
  if (rec.mode === "none") return "";
  const eff = evaluateCounterfactualEffect(S.model, imp.base.v, rec.res?.v, imp.base.objective, rec.res?.objective, processSpec, regProcessOpts());
  if (!eff) return "";
  const pct = Math.round(100 * eff.relDelta);
  const sgn = pct > 0 ? "+" : "";
  const lbl = rec.mode === "induced"
    ? t("reg.fbaDep", { x: `${sgn}${pct} %` })
    : t("reg.fbaLoss", { x: `${sgn}${pct} %` });
  const tip = t(rec.mode === "induced" ? "reg.fbaDepTip" : "reg.fbaLossTip", { g: rec.nGenes, r: rec.nRxns, x: `${sgn}${pct} %` });
  return `<span class="reg-fba-tag${pct < -2 ? " down" : ""}" title="${esc(tip)}">${esc(lbl)}</span>`;
}

/** Compact chips showing which core metabolic processes (`atp`, `nadph`, `redox`, `protein`, `obj`) a TF affects. */
function tfProfileHtml(entry, f, interactive = false) {
  if (!entry || !f?.v || !REG.result) return "";
  const prof = tfProcessProfile(S.model, REG.result, REG.rnaSummary, f.v, entry, regProcessOpts());
  if (!prof.length) return "";
  return `<div class="reg-proc-chips">` + prof.map((p) => {
    const pct = Math.round(100 * p.totalShare);
    const pushPct = Math.round(100 * p.netPush);
    const dirCls = p.netPush > 0.02 ? " up" : p.netPush < -0.02 ? " down" : "";
    const arrow = p.netPush > 0.02 ? "&uarr;" : p.netPush < -0.02 ? "&darr;" : "&middot;";
    const imp = REG.fbaImpact && REG.fbaImpact.result === S.result ? REG.fbaImpact.byTf?.get(entry.tf) : null;
    let fbaBit = "";
    if (imp && imp.mode !== "none") {
      const eff = evaluateCounterfactualEffect(S.model, REG.fbaImpact.base.v, imp.res?.v, REG.fbaImpact.base.objective, imp.res?.objective, p.key, regProcessOpts());
      if (eff) { const fp = Math.round(100 * eff.relDelta); fbaBit = ` · FBA ${fp > 0 ? "+" : ""}${fp}%`; }
    }
    const tip = t("reg.procChipTip", {
      proc: t("reg.proc." + p.key),
      cov: pct,
      push: `${pushPct > 0 ? "+" : ""}${pushPct}`,
      n: p.nActiveRxns,
    }) + fbaBit;
    const attr = interactive ? ` data-regproc="${p.key}"` : "";
    return `<span class="reg-proc-chip${dirCls}"${attr} title="${esc(tip)}">${esc(t("reg.procShort." + p.key))} <b>${pct}%</b> ${arrow}${fbaBit ? `<small>${esc(fbaBit)}</small>` : ""}</span>`;
  }).join("") + `</div>`;
}

/** Level 2: run counterfactual pFBA screens for the top 12 TFs in the Web Worker and cache the flux vectors. */
async function regFbaImpactRun() {
  if (REG.result?.signed === false) return;
  if (REG.fbaBusy) { REG.fbaBusy.stop = true; return; }
  const f = frame();
  if (!REG.result || S.mode !== "steady" || !f || f.status !== "optimal") {
    const st = $("regFbaStatus");
    if (st) st.textContent = t("scr.needSteady");
    return;
  }
  const spec = regProcessSpec();
  const ranked = REG.sortProc !== "ulm"
    ? rankRegulatorsByProcess(S.model, REG.result, REG.rnaSummary, f.v, spec, regProcessOpts()).items.map((x) => x.entry)
    : REG.result.tfs;
  const targets = ranked.slice(0, 12);
  if (!targets.length) return;

  const ctx = currentContext();
  const offSet = ctx && S.base?.model?.genes ? offGenes(ctx, S.base.model.genes) : null;
  const built = targets.map((e) => ({ entry: e, ...buildTfCounterfactualPerturbation(S.model, e, offSet) }));
  const pertList = built.map((b) => b.pert);
  const cfg = runCfg();
  const pref = "pertRef" in f ? f.pertRef : f.ref;
  const refV = cfg.perturb?.length ? (pref?.v || f.v) : null;

  const busy = (REG.fbaBusy = { stop: false });
  const btn = $("regFbaBtn"), st = $("regFbaStatus");
  if (btn) btn.textContent = t("scr.stop");
  if (st) st.textContent = t("reg.fbaProg", { done: 0, total: built.length });
  setProgress(0);
  try {
    const screen = await S.sim.screenRegulators(cfg, S.supplies, pertList, refV, (done, total) => {
      if ($("regFbaStatus")) $("regFbaStatus").textContent = t("reg.fbaProg", { done, total });
      setProgress(done / total);
      return !busy.stop;
    });
    if (!busy.stop && screen.results.length === built.length) {
      const byTf = new Map();
      built.forEach((b, i) => byTf.set(b.entry.tf, { mode: b.mode, nGenes: b.nGenes, nRxns: b.nRxns, res: screen.results[i] }));
      REG.fbaImpact = { result: S.result, base: screen.base, byTf };
    }
  } catch (err) {
    if ($("regFbaStatus")) $("regFbaStatus").textContent = err.message;
  } finally {
    if (REG.fbaBusy === busy) REG.fbaBusy = null;
    setProgress(null);
    if (REG.result) regRender();
    renderDetails();
  }
}

function ctxConflictHtml() {
  const ctx = currentContext(), cf = REG.conflicts;
  if (!ctx || !cf?.genes?.length) return "";
  const rescued = cf.genes.filter((g) => S.ctxRescuedRna?.has(g.sym.toLowerCase())).length;
  const topTxt = cf.genes.slice(0, 5).map((g) => `<b>${esc(g.sym)}</b> (${g.log2fc > 0 ? "+" : ""}${g.log2fc.toFixed(1)})`).join(", ")
    + (cf.genes.length > 5 ? ` +${cf.genes.length - 5}` : "");
  const acts = [];
  if (S.context.mode !== "penalty") acts.push(`<button type="button" class="link" data-rnaact="ctxPenalty">${esc(t("reg.ctxPenalty"))}</button>`);
  if (rescued < cf.genes.length) acts.push(`<button type="button" class="link" data-rnaact="ctxRescue">${esc(t("reg.ctxRescue"))}</button>`);
  else acts.push(`<button type="button" class="link" data-rnaact="ctxUnrescue">${esc(t("reg.ctxUnrescue"))}</button>`);
  const body = rescued >= cf.genes.length
    ? t("reg.ctxRescuedMsg", { n: cf.genes.length, ctx: esc(ctx.name), list: topTxt })
    : t("reg.ctxConflictMsg", { n: cf.genes.length, r: cf.nRxns, ctx: esc(ctx.name), list: topTxt });
  return `<div class="ctx-conflict">${body}<div class="ctx-c-acts">${acts.join("")}</div></div>`;
}

function handleRnaCtxAction(act) {
  const ctx = currentContext(), cf = REG.conflicts;
  if (!ctx) return;
  if (act === "ctxPenalty") {
    setContext(ctx.id, "penalty", true);
    if (REG.rnaMap) regRun();
  } else if (act === "ctxRescue" && cf?.genes?.length) {
    S.ctxRescuedRna = new Set(cf.genes.map((g) => g.sym.toLowerCase()));
    computeContextBlock(); renderContext(); changed();
    if (REG.rnaMap) regRun();
  } else if (act === "ctxUnrescue") {
    S.ctxRescuedRna = new Set();
    computeContextBlock(); renderContext(); changed();
    if (REG.rnaMap) regRun();
  }
}

function regRender() {
  refreshSidebarBadges();
  if (PROT.diff || PROT.phospho) protRender();
  const res = REG.result;
  if (!res) return;
  const f = frame();
  const fmtq = (q) => (q < 1e-4 ? q.toExponential(1) : q.toFixed(3));
  const sig = res.tfs.filter((x) => x.qRna < 0.05).length;
  const symSet = new Set(S.model.genes.flatMap((g) => [g[0]?.toLowerCase(), g[1]?.toLowerCase()]).filter(Boolean));
  const hasFlux = !!(f?.v && f.status === "optimal");
  const metChoices = hasFlux ? activeMetChoices(f) : [];
  if (REG.sortProc === "met" && (!metChoices.length || !metChoices.some((m) => m.base === REG.sortMet))) {
    REG.sortMet = metChoices[0]?.base ?? -1;
  }
  const signed = res.signed !== false;
  const hasFba = signed && !!(REG.fbaImpact && REG.fbaImpact.result === S.result);
  const spec = regProcessSpec();

  const procOptsHtml = ["ulm", ...PROCESS_KEYS, ...(metChoices.length ? ["met"] : [])]
    .map((k) => `<option value="${k}"${REG.sortProc === k ? " selected" : ""}>${esc(t("reg.proc." + k))}</option>`)
    .join("");
  const metSelHtml = REG.sortProc === "met" && metChoices.length
    ? `<select id="regProcMet">${metChoices.map((m) => `<option value="${m.base}"${REG.sortMet === m.base ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select>`
    : "";
  const procBarHtml = hasFlux
    ? `<div class="reg-proc-bar">`
      + `<label for="regProcSel">${t("reg.sortBy")}</label>`
      + `<select id="regProcSel">${procOptsHtml}</select>${metSelHtml}`
      + (signed ? `<button type="button" id="regFbaBtn" class="link" title="${esc(t("reg.fbaBtnTip"))}">${t(REG.fbaBusy ? "scr.stop" : hasFba ? "reg.fbaAgain" : "reg.fbaBtn")}</button>` : "")
      + `</div><div class="hint" id="regFbaStatus">${hasFba ? t("reg.fbaDone", { n: REG.fbaImpact.byTf.size }) : ""}</div>`
    : "";

  let tfHtml = "", listHeading = `${t(signed ? "reg.topTfs" : "reg.topTfsShift")} (${sig})`, procEmpty = false;
  if (REG.sortProc === "ulm" || !hasFlux) {
    const top = res.tfs.slice(0, 14);
    tfHtml = top.map((x) => {
      const up = x.combinedScore >= 0;
      const arrow = signed
        ? `<span class="reg-dir ${up ? "up" : "down"}">${up ? "↑" : "↓"}</span>`
        : `<span class="reg-dir ${up ? "up" : "down"}" title="${esc(t("reg.topTfsShift"))}">${up ? "↗" : "↘"}</span>`;
      const sample = x.metGenes.slice(0, 4).map((g) => `${esc(g.gene)}(${g.log2fc > 0 ? "+" : ""}${g.log2fc.toFixed(1)})`).join(", ");
      const chainTxt = signed && res.hasMet && x.concordant.length
        ? ` · <b>${t("reg.chains", { n: x.concordant.length })}</b>` : "";
      const pctTxt = Number.isFinite(x.universePct) ? ` (${(100 * x.universePct).toFixed(1)}%)` : "";
      const broadBadge = x.broad
        ? ` <span class="reg-broad" title="${esc(t("reg.broadTip"))}">${esc(t("reg.broadTag"))}</span>` : "";
      const hasDown = signed && x.metGenes.some((g) => g.log2fc <= -0.35 && symSet.has(g.gene.toLowerCase()));
      const profHtml = hasFlux ? tfProfileHtml(x, f, true) : "";
      const objBadge = hasFba ? fbaBadgeHtml(x.tf, "obj") : "";
      return `<div class="mtb-step${x.broad ? " broad" : ""}">${arrow}<b>${esc(x.tf)}</b>`
        + ` <span class="val">t = ${x.zRna > 0 ? "+" : ""}${x.zRna.toFixed(2)}</span>`
        + ` <span class="q">q ${fmtq(x.qRna)}</span>${broadBadge}${objBadge}`
        + `<span class="meta">${t("reg.tfMeta", { obs: x.nObsRna, tot: x.nTotalRna, met: x.metGenes.length, rxns: x.metRxns.size })}${pctTxt}${chainTxt}`
        + (sample ? `<br>${t("reg.topMet")}: ${sample}` : "") + `</span>`
        + profHtml
        + `<div class="mtb-step-acts">`
        + (x.metRxns.size ? `<button type="button" class="link" data-regmark="${esc(x.tf)}">${t("reg.markMap")}</button>` : "")
        + (hasDown ? `<button type="button" class="link" data-regtest="${esc(x.tf)}">${t("reg.testKd")}</button>` : "")
        + `</div></div>`;
    }).join("");
  } else {
    const ranked = rankRegulatorsByProcess(S.model, res, REG.rnaSummary, f.v, spec, regProcessOpts());
    const procLabel = REG.sortProc === "met" && REG.sortMet >= 0
      ? S.model.bases[REG.sortMet]?.n || ""
      : t("reg.proc." + REG.sortProc);
    listHeading = `${t("reg.procRankTitle", { proc: esc(procLabel) })} (${ranked.items.length})`;
    procEmpty = !ranked.items.length;
    tfHtml = ranked.items.slice(0, 14).map((it) => {
      const x = it.entry;
      const up = it.netPush >= 0;
      const dirCls = it.netPush > 0.01 ? "up" : it.netPush < -0.01 ? "down" : "";
      const arrow = `<span class="reg-dir ${dirCls}">${it.netPush > 0.01 ? "↑" : it.netPush < -0.01 ? "↓" : "·"}</span>`;
      const covPct = Math.round(100 * it.totalShare);
      const pushPct = Math.round(100 * it.netPush);
      const fbaTag = hasFba ? fbaBadgeHtml(it.tf, spec) : "";
      const drvHtml = it.drivers.slice(0, 3).map((d) =>
        `<span class="linkish" data-regrxn="${d.rxn}">${esc(d.name.slice(0, 32))}</span> (${Math.round(100 * d.share)}%${Number.isFinite(d.fc) ? `, ${fmtFc(d.fc)}` : ""})`
      ).join(", ");
      const ovHtml = it.sharedWith.length
        ? `<div class="reg-overlap">${t("reg.sharedWith", { list: it.sharedWith.map((p) => `${p.tf} (${p.pct}%)`).join(", ") })}</div>`
        : "";
      const hasDown = signed && x.metGenes.some((g) => g.log2fc <= -0.35 && symSet.has(g.gene.toLowerCase()));
      return `<div class="mtb-step${x.broad ? " broad" : ""}">${arrow}<b>${esc(it.tf)}</b>`
        + ` <span class="val">${t("reg.covShort", { cov: covPct, push: `${pushPct > 0 ? "+" : ""}${pushPct}` })}</span>`
        + ` <span class="q">t=${it.zRna.toFixed(1)}, q ${fmtq(it.qRna)}</span>${fbaTag}`
        + `<div class="reg-cov-bar ${dirCls}"><i style="width:${Math.max(2, Math.min(100, covPct))}%"></i></div>`
        + `<span class="meta">${t("reg.procMeta", { prod: Math.round(100 * it.prodShare), cons: Math.round(100 * it.consShare), n: it.nActiveRxns })}`
        + (drvHtml ? `<br>${drvHtml}` : "") + `</span>`
        + ovHtml
        + `<div class="mtb-step-acts">`
        + (x.metRxns.size ? `<button type="button" class="link" data-regmark="${esc(it.tf)}">${t("reg.markMap")}</button>` : "")
        + (hasDown ? `<button type="button" class="link" data-regtest="${esc(it.tf)}">${t("reg.testKd")}</button>` : "")
        + `</div></div>`;
    }).join("");
  }

  const MECH_META = {
    transcriptional: ["tx", "reg.mechTx"],
    translational: ["tr", "reg.mechTr"],
    covalent: ["cov", "reg.mechCov"],
    allosteric: ["allo", "reg.mechAllo"],
    unresolvedProtein: ["unres", "reg.mechUnres"],
    postTranscriptional: ["ptx", "reg.mechPtx"],
    unmeasuredRna: ["", "reg.mechUnk"],
  };
  const mechHtml = res.hasMet && res.classifiedSteps.length
    ? `<details class="scr-group" open><summary>${t("reg.mechTitle")} (${res.classifiedSteps.length})</summary><div class="scr-list">`
      + res.classifiedSteps.slice(0, 8).map((s) => {
          const [tagCls, tagKey] = MECH_META[s.mechanism] || ["", "reg.mechUnk"];
          const gTxt = s.rnaGenes.slice(0, 3).map((g) => `${esc(g.gene)} (${g.log2fc > 0 ? "+" : ""}${g.log2fc.toFixed(2)}${Number.isFinite(g.protLog2fc) ? `, P:${g.protLog2fc > 0 ? "+" : ""}${g.protLog2fc.toFixed(1)}` : ""})`).join(", ");
          const phTxt = s.phosphoSites?.length
            ? ` · <span class="phospho-badge">${s.phosphoSites.slice(0, 2).map((p) => `${esc(p.gene)} ${esc(p.site)}${p.effect < 0 ? " ⊣" : p.effect > 0 ? " →" : ""}`).join(", ")}</span>` : "";
          const tfList = [...new Set(s.rnaGenes.flatMap((g) => g.tfs.map((u) => u.tf)))].slice(0, 4).join(", ");
          return `<div class="mtb-step"><span class="linkish" data-regrxn="${s.rxn}">${esc(s.name)}</span>`
            + `<span class="reg-tag ${tagCls}">${t(tagKey)}</span>`
            + `<span class="meta">${gTxt || t("reg.noRnaGene")}${phTxt}${tfList ? ` · TFs: ${esc(tfList)}` : ""}</span></div>`;
        }).join("") + `</div></details>`
    : "";

  const unsignedWarnHtml = !signed
    ? `<div class="note warnbox">${esc(t("reg.unsignedWarn"))} <a class="link" href="docs.html?lang=${docsLang()}#${docsLang()}-regulators" target="_blank">${esc(t("reg.univLink"))}</a></div>`
    : "";
  const degWarnHtml = REG.likelyDegList
    ? `<div class="note warnbox">${t("reg.degWarn", { n: res.nRnaGenes })} <a class="link" href="docs.html?lang=${docsLang()}#${docsLang()}-regulators" target="_blank">${esc(t("reg.univLink"))}</a></div>`
    : "";

  $("regOut").innerHTML =
    `<div class="note">${t("reg.summary", { g: res.nRnaGenes, n: res.tfs.length, sig })} `
    + `${res.hasMet ? t("reg.linkedMet", { rxns: res.nObservableRxns }) : t("reg.rnaOnlyNote")}</div>`
    + unsignedWarnHtml
    + degWarnHtml
    + ctxConflictHtml()
    + procBarHtml
    + (tfHtml
      ? `<details class="scr-group" open><summary>${listHeading}</summary><div class="scr-list">${tfHtml}</div></details>`
      : `<p class="hint">${t(procEmpty ? "reg.procNone" : "reg.noTfs")}</p>`)
    + cxModRegHtml()
    + mechHtml;

  $("regOut").querySelectorAll("[data-rnaact]").forEach((b) => { b.onclick = () => handleRnaCtxAction(b.dataset.rnaact); });

  const pSel = $("regProcSel");
  if (pSel) pSel.onchange = () => { REG.sortProc = pSel.value; regRender(); };
  const mSel = $("regProcMet");
  if (mSel) mSel.onchange = () => { REG.sortMet = +mSel.value; regRender(); };
  const fBtn = $("regFbaBtn");
  if (fBtn) fBtn.onclick = regFbaImpactRun;
  $("regOut").querySelectorAll("[data-regproc]").forEach((el) => {
    el.onclick = () => { REG.sortProc = el.dataset.regproc; regRender(); };
  });
  $("regOut").querySelectorAll("[data-regmark]").forEach((b) => { b.onclick = () => regMarkTf(b.dataset.regmark); });
  $("regOut").querySelectorAll("[data-cxmod]").forEach((el) => { el.onclick = () => { $("regDialog").close(); resetTrail(); cxOpenModule(el.dataset.cxmod); }; });
  $("regOut").querySelectorAll("[data-regtest]").forEach((b) => { b.onclick = () => regTestTf(b.dataset.regtest); });
  $("regOut").querySelectorAll("[data-regrxn]").forEach((el) => {
    el.onclick = () => {
      const j = +el.dataset.regrxn;
      $("regDialog").close();
      resetTrail();
      openSubsystem(S.model.rxns[j].ss, true);
      const p = viewCardSel();
      if (p) SEL_TRAIL = [trailEntry(p)];
      S.sel = { type: "rxn", rxn: j };
      const ni = map.findNode(1, j);
      if (ni >= 0) map.focusNode(ni);
      renderDetails();
    };
  });
  $("regNote").textContent = t("reg.loaded", { n: res.tfs.length, sig });
}

// --------------------------------------------------------- proteomics ----
const PROT = {
  mode: "diff",
  // which fluxes the ceilings scale: "self" (this condition's own unperturbed optimum), the name of a saved steady
  // scenario (condition A: v_B <= E_B/E_A * v_A), or null (not chosen yet: the compared scenario if any, else "self")
  capsRef: null,
  texts: { diff: "", basal: "", phospho: "" },
  fileNames: { diff: "", basal: "", phospho: "" },
  diff: null, diffProj: null,
  basal: null, basalProj: null,
  phospho: null, phosphoAnn: null,
  psp: null, // local-only PhosphoSitePlus Regulatory_sites (never serialized into session.json)
  capsApplied: false, caps: null,
};

function setProtTab(mode) {
  const m = mode === "basal" || mode === "phospho" ? mode : "diff";
  if ($("protText")) PROT.texts[PROT.mode] = $("protText").value;
  PROT.mode = m;
  $("protTabDiff")?.classList.toggle("on", m === "diff");
  $("protTabBasal")?.classList.toggle("on", m === "basal");
  $("protTabPhospho")?.classList.toggle("on", m === "phospho");
  if ($("protPspBox")) $("protPspBox").hidden = m !== "phospho";
  if ($("protText")) {
    $("protText").value = PROT.texts[m] || "";
    $("protText").placeholder = t(m === "basal" ? "prot.pasteBasal" : m === "phospho" ? "prot.pastePhospho" : "prot.pasteDiff");
  }
  if ($("protHowBody")) {
    $("protHowBody").innerHTML = t(m === "basal" ? "prot.howBasal" : m === "phospho" ? "prot.howPhospho" : "prot.howDiff");
  }
  protRender();
}

function openProtDialog(tab = null) {
  setProtTab(tab || PROT.mode || "diff");
  $("protDialog").showModal();
}

function protClear(redraw = true) {
  PROT.texts = { diff: "", basal: "", phospho: "" };
  PROT.diff = null; PROT.diffProj = null;
  PROT.basal = null; PROT.basalProj = null;
  PROT.phospho = null; PROT.phosphoAnn = null; PROT.psp = null;
  const hadCaps = PROT.capsApplied;
  PROT.capsApplied = false; PROT.caps = null; PROT.capsRef = null;
  if ($("protFile")) $("protFile").value = "";
  if ($("protPspFile")) $("protPspFile").value = "";
  if ($("protPspStatus")) $("protPspStatus").textContent = "";
  if ($("protPspClear")) $("protPspClear").hidden = true;
  if ($("protText")) $("protText").value = "";
  if ($("protStatus")) $("protStatus").textContent = "";
  if ($("protOut")) { $("protOut").hidden = true; $("protOut").textContent = ""; }
  if ($("protNote")) $("protNote").textContent = "";
  if (redraw) {
    if (REG.rnaMap) regRun();
    if (hadCaps) changed();
    refreshSidebarBadges();
  }
}

function protRunMode(mode, text) {
  const t0 = String(text || "").trim();
  PROT.texts[mode] = t0;
  if (!t0 || !S.model) {
    if (mode === "diff") { PROT.diff = null; PROT.diffProj = null; PROT.caps = null; PROT.capsApplied = false; }
    else if (mode === "basal") { PROT.basal = null; PROT.basalProj = null; }
    else { PROT.phospho = null; PROT.phosphoAnn = null; }
    return null;
  }
  const parsed = parseProteomicsTable(t0, S.model, S.base?.geneInfo || null, { mode });
  if (mode === "diff") {
    PROT.diff = parsed;
    PROT.diffProj = projectProteomicsToReactions(S.model, parsed);
    const f = frame();
    PROT.caps = buildProteomicsFluxCaps(S.model, PROT.diffProj, f?.v || null).allCaps;
  } else if (mode === "basal") {
    PROT.basal = parsed;
    PROT.basalProj = projectProteomicsToReactions(S.model, parsed);
  } else {
    PROT.phospho = parsed;
    PROT.phosphoAnn = annotatePhosphosites(parsed, S.model, { slug: S.slug, extraSites: PROT.psp?.map || null });
  }
  return parsed;
}

/** Re-project loaded proteomics tables and flux caps after model edits change reaction indices. */
function protReprojectForModel() {
  if (typeof PROT === "undefined" || !S.model) return;
  if (PROT.texts.diff) {
    protRunMode("diff", PROT.texts.diff);
    if (PROT.capsApplied && !PROT.caps?.size) PROT.capsApplied = false;
  } else {
    PROT.diff = null; PROT.diffProj = null; PROT.caps = null; PROT.capsApplied = false;
  }
  if (PROT.texts.basal) protRunMode("basal", PROT.texts.basal);
  else { PROT.basal = null; PROT.basalProj = null; }
  if (PROT.texts.phospho) protRunMode("phospho", PROT.texts.phospho);
  else { PROT.phospho = null; PROT.phosphoAnn = null; }
  if ($("protDialog")?.open) protRender();
}

function protRun() {
  const text = $("protText")?.value?.trim() || "";
  if (!text) { if ($("protStatus")) $("protStatus").textContent = t("prot.errEmpty"); return; }
  const parsed = protRunMode(PROT.mode, text);
  if ($("protStatus")) $("protStatus").textContent = parsed?.nRows ? "" : t("prot.errNone");
  protRender();
  if (REG.rnaMap) regRun();
  if (PROT.capsApplied && PROT.mode === "diff") changed();
  refreshSidebarBadges();
}

function protApplyRescues() {
  const ctx = currentContext();
  const src = PROT.mode === "basal" ? PROT.basal : PROT.diff;
  if (!ctx || !src) return;
  const off = offGenes(ctx, S.base.model.genes);
  const rescues = findProteomicsRescues(S.model, src, off);
  if (!rescues.length) return;
  if (!S.ctxRescuedRna) S.ctxRescuedRna = new Set();
  for (const r of rescues) S.ctxRescuedRna.add(r.low);
  computeContextBlock();
  renderContext();
  changed();
  protRender();
  refreshSidebarBadges();
}

function protToggleCaps() {
  if (!PROT.diffProj) return;
  const f = frame();
  if (!PROT.capsApplied) {
    const built = buildProteomicsFluxCaps(S.model, PROT.diffProj, f?.v || null);
    PROT.caps = built.allCaps;
    PROT.capsApplied = built.allCaps.size > 0;
    PROT.capsRef = protRefName(); // fix the reference now, so that a later change of the compared scenario does not move it
  } else {
    PROT.capsApplied = false;
  }
  protRender();
  changed();
  refreshSidebarBadges();
}

function protRender() {
  const out = $("protOut");
  if (!out) return;
  const m = PROT.mode;
  const parsed = m === "basal" ? PROT.basal : m === "phospho" ? PROT.phospho : PROT.diff;
  if (!parsed || !parsed.nRows) { out.hidden = true; out.textContent = ""; return; }
  out.hidden = false;
  let html = `<div class="note">${esc(t("prot.summary", { n: parsed.matchedGenes.size, rows: parsed.nRows, unm: parsed.unmapped.length }))}</div>`;

  if (m === "diff" && PROT.diffProj) {
    const f = frame();
    const built = buildProteomicsFluxCaps(S.model, PROT.diffProj, f?.v || null);
    html += `<p class="hint">${esc(t("prot.projMeta", { res: PROT.diffProj.nResolved, amb: PROT.diffProj.nAmbiguous }))}</p>`;
    if (built.nTotalDown > 0) {
      // the reference whose fluxes the fold changes scale (see protCapsPlan): a saved steady scenario of condition A, or
      // this condition's own optimum; the count is of the reactions that will actually get a ceiling
      const refName = protRefName(), isSelf = refName === PROT_SELF_REF, cands = protRefCandidates();
      const refSc = isSelf ? null : (cands.find((x) => x.name === refName) || null);
      const prev = refSc ? protFluxCapsFrom(refSc, built.allCaps) : null;
      const nCap = isSelf ? built.nCapped || built.nTotalDown : prev ? prev.fluxCaps.length : 0;
      html += `<div class="row" style="margin:6px 0"><button type="button" id="protCapsBtn" class="${PROT.capsApplied ? "primary" : ""}"${!PROT.capsApplied && nCap === 0 ? " disabled" : ""}>${esc(t(PROT.capsApplied ? "prot.capsRemove" : "prot.capsApply", { n: nCap }))}</button></div>`;
      const curVal = isSelf ? PROT_SELF_REF : `scen:${refName}`;
      const opt = (v, label, dis = false) => `<option value="${esc(v)}"${v === curVal ? " selected" : ""}${dis ? " disabled" : ""}>${esc(label)}</option>`;
      html += `<label class="field"><span class="t" title="${esc(t("prot.capsRefTitle"))}">${esc(t("prot.capsRef"))}</span> <select id="protCapsRef">`
        + cands.map((x) => opt(`scen:${x.name}`, t("prot.capsRefScen", { name: x.name }))).join("")
        + (!isSelf && !refSc ? opt(`scen:${refName}`, t("prot.capsRefGone", { name: refName }), true) : "")
        + opt(PROT_SELF_REF, t("prot.capsRefSelf")) + `</select></label>`;
      html += `<p class="hint">${isSelf
        ? esc(t(cands.length ? "prot.capsRefSelfHint" : "prot.capsRefSelfNone"))
        : refSc
          ? esc(t("prot.capsRefScenHint", { name: refName, n: prev.fluxCaps.length, z: prev.noFlux + prev.missing, down: built.nTotalDown }))
          : `<b>${esc(t("prot.capsRefGoneHint", { name: refName }))}</b>`}</p>`;
    }
    const ctx = currentContext();
    if (ctx) {
      const rescues = findProteomicsRescues(S.model, PROT.diff, offGenes(ctx, S.base.model.genes));
      if (rescues.length) {
        html += `<div class="row" style="margin:6px 0"><button type="button" id="protRescueBtn" class="link">${esc(t("prot.rescueBtn", { n: rescues.length }))}</button></div>`;
      }
    }
    if (REG.rnaMap?.size) {
      const cmp = compareRnaAndProteomics(REG.rnaMap, PROT.diff.byGene);
      if (cmp.nOverlap >= 3) {
        const rTxt = Number.isFinite(cmp.r) ? cmp.r.toFixed(2) : "—";
        const discRows = cmp.discordant.slice(0, 6).map((d) =>
          `<div class="mtb-step"><b>${esc(d.gene)}</b> <span class="val">mRNA ${fmtFc(d.rnaFc)} · Prot ${fmtFc(d.protFc)}</span></div>`
        ).join("");
        html += `<details class="scr-group" open><summary>${esc(t("prot.rnaCmpTitle"))} (n=${cmp.nOverlap}, r=${rTxt})</summary>`
          + `<p class="hint">${esc(t("prot.rnaCmpMeta", { conc: cmp.counts.concordant, dn: cmp.counts.protDownOnly, up: cmp.counts.protUpOnly }))}</p>`
          + (discRows ? `<div class="scr-list">${discRows}</div>` : "") + `</details>`;
      }
    }
    if (MTB.result?.steps?.length) {
      const steps = classifyBottlenecksMultiLayer(S.model, MTB.result.steps.slice(0, 10), {
        rnaByGene: REG.rnaMap || null, protByGene: PROT.diff.byGene, phosphoByRxn: PROT.phosphoAnn?.byRxn || null,
      });
      html += `<details class="scr-group" open><summary>${esc(t("reg.mechTitle"))} (${steps.length})</summary><div class="scr-list">`
        + steps.map((s) => `<div class="mtb-step"><span>${esc(s.name)}</span> <span class="reg-tag">${esc(s.mechanism)}</span></div>`).join("")
        + `</div></details>`;
    }
  } else if (m === "basal" && PROT.basalProj) {
    html += `<p class="hint">${esc(t("prot.projMeta", { res: PROT.basalProj.nResolved, amb: PROT.basalProj.nAmbiguous }))}</p>`;
    const ctx = currentContext();
    if (ctx) {
      const rescues = findProteomicsRescues(S.model, PROT.basal, offGenes(ctx, S.base.model.genes));
      if (rescues.length) {
        html += `<div class="row" style="margin:6px 0"><button type="button" id="protRescueBtn" class="primary">${esc(t("prot.rescueBtn", { n: rescues.length }))}</button></div>`;
      }
    }
  } else if (m === "phospho" && PROT.phosphoAnn) {
    html += `<p class="hint">${esc(t("prot.phosphoMeta", { known: PROT.phosphoAnn.nKnownSign, moved: PROT.phosphoAnn.nMoved }))}</p>`;
    const rows = PROT.phosphoAnn.annotated.slice(0, 16).map((p) => {
      const eff = p.effect < 0 ? "⊣ inhibits" : p.effect > 0 ? "→ activates" : (p.moved ? "• moved" : "—");
      return `<div class="mtb-step"><b>${esc(p.gene)} ${esc(p.site)}</b> <span class="val">log2FC ${p.log2fc > 0 ? "+" : ""}${p.log2fc.toFixed(2)}</span> <span class="phospho-badge">${esc(eff)}</span>${p.note ? `<span class="meta">${esc(p.note)}</span>` : ""}</div>`;
    }).join("");
    if (rows) html += `<div class="scr-list">${rows}</div>`;
  }

  out.innerHTML = html;
  $("protCapsBtn")?.addEventListener("click", protToggleCaps);
  $("protCapsRef")?.addEventListener("change", (ev) => {
    const v = ev.target.value;
    PROT.capsRef = v.startsWith("scen:") ? v.slice(5) : PROT_SELF_REF;
    protRender();
    if (PROT.capsApplied) changed();
    refreshSidebarBadges();
  });
  $("protRescueBtn")?.addEventListener("click", protApplyRescues);
}

// ---------------------------------------------------------- exometabolomics ----
// Concentrations measured in the spent medium -> exchange fluxes (js/core/exodata.js), and the fit of
// those rates to the network (js/core/fitexchange.js). Everything runs in this browser.

// ---------------------------------------------------------------- the flux axis of the cross-omic read ----
// The regulatory inference can be told how the flux CHANGED between two states, and then asks whether the
// steps a regulator controls move the way its targets' mRNA says they should. Where that change comes from
// decides whether the comparison is evidence at all, so the user picks the method and the result carries the
// label.

/** Which flux methods this session can offer right now. */
function fluxMethods() {
  const out = [];
  const f = frame();
  if (f?.ref?.v) out.push({ id: "contrast", name: cmpNames(f) });
  const conds = [...new Set((EXO.groups || []).map((g) => g.condition))];
  if (conds.length >= 2) out.push({ id: "fitted", conds });
  return out;
}

/** Solve once with the exchange rates measured for one condition of the spent-medium table. */
async function exoFluxForCondition(cond) {
  const groups = (EXO.groups || []).filter((g) => g.condition === cond);
  const rows = groups.map((g) => {
    const r = ratesFromReplicates(g);
    const hit = exoResolve(g.metabolite);
    return { rate: r.rate, met: hit.met };
  }).filter((r) => r.met !== undefined && Number.isFinite(r.rate));
  if (!rows.length) return null;
  const cfg = {
    ...S.cfg,
    perturb: [...perturbActivities()], fluxCaps: protCapsPlan().fluxCaps,
    measured: { items: rows.map((r) => ({ met: r.met, rate: +r.rate.toPrecision(4) })), tol: S.measured.tol ?? DEFAULT_TOL, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined,
  };
  const res = await S.sim.runSteady(cfg, S.supplies, S.structures);
  const fr = res?.frames?.[0];
  return fr && /optimal/i.test(fr.status) ? fr.v : null;
}

/**
 * Build the { v, vRef, source } the inference wants.
 *  "contrast" -- the A/B already on screen. Honest about what it is: unless the difference between A and B is
 *                itself measured, the flux change is the model's answer to a change the user imposed, so it
 *                is labelled "contrast" and the joint test still declines.
 *  "fitted"    -- two conditions of the spent-medium table, each solved against its own measured exchange
 *                rates. This is the only one independent of the transcriptome, so it is the only one the
 *                joint test will put a p-value on.
 */
async function fluxForRegulators(method, condA, condB) {
  if (method === "contrast") {
    const f = frame();
    return f?.ref?.v ? { v: f.v, vRef: f.ref.v, source: "contrast" } : null;
  }
  if (method === "fitted") {
    const [vRef, v] = await Promise.all([exoFluxForCondition(condA), exoFluxForCondition(condB)]);
    return v && vRef ? { v, vRef, source: "fitted" } : null;
  }
  return null;
}

/** Fill the flux-method picker, and say in one line what each method would mean. */
function renderFluxMethods() {
  const sel = $("regFluxMethod"), why = $("regFluxWhy"), a = $("regCondA"), b = $("regCondB");
  if (!sel) return;
  const methods = fluxMethods();
  sel.innerHTML = `<option value="">${t("reg.fluxNone")}</option>`
    + methods.map((m) => `<option value="${m.id}">${esc(t("reg.flux." + m.id))}</option>`).join("");
  sel.disabled = !methods.length;
  const fitted = methods.find((m) => m.id === "fitted");
  for (const el of [a, b]) {
    if (!el) continue;
    el.innerHTML = (fitted?.conds || []).map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  }
  if (fitted && a && b && fitted.conds.length >= 2) { a.value = fitted.conds[0]; b.value = fitted.conds[1]; }
  const explain = () => {
    const v = sel.value;
    const showConds = v === "fitted";
    if (a) a.hidden = !showConds;
    if (b) b.hidden = !showConds;
    why.innerHTML = !methods.length ? t("reg.fluxWhyNone")
      : v === "fitted" ? t("reg.fluxWhyFitted")
      : v === "contrast" ? t("reg.fluxWhyContrast")
      : t("reg.fluxWhyOff");
  };
  sel.onchange = explain;
  explain();
}

const EXO = { groups: null, rates: null, unit: null, index: null, baseToMet: null, baseById: null, manual: null, fit: null, growth: null };

function setExoTab(tab = "table") {
  const isSh = tab === "seahorse";
  if ($("exoTablePane")) $("exoTablePane").hidden = isSh;
  if ($("exoSeahorsePane")) $("exoSeahorsePane").hidden = !isSh;
  if ($("exoTabTable")) $("exoTabTable").classList.toggle("on", !isSh);
  if ($("exoTabSeahorse")) $("exoTabSeahorse").classList.toggle("on", isSh);
}

function exoClear(redraw = true) {
  EXO.groups = null; EXO.rates = null; EXO.unit = null; EXO.index = null;
  EXO.baseToMet = null; EXO.baseById = null; EXO.manual = null; EXO.fit = null; EXO.growth = null; EXO._wantCond = null;
  if ($("exoFile")) $("exoFile").value = "";
  if ($("exoText")) $("exoText").value = "";
  if ($("exoOut")) $("exoOut").hidden = true;
  if ($("exoStatus")) $("exoStatus").textContent = "";
  if ($("exoFit")) $("exoFit").textContent = "";
  if ($("exoCond")) $("exoCond").textContent = "";
  if ($("exoGdw")) $("exoGdw").value = CELL_MASS_PG;
  if ($("exoMu")) $("exoMu").value = "";
  if ($("exoMuSd")) $("exoMuSd").value = "";
  if (redraw) refreshSidebarBadges();
}

function openExoDialog(tab = "table") {
  const hasData = !!(EXO.groups?.length || $("exoText")?.value?.trim());
  if (!hasData) {
    exoClear(false);
  } else {
    EXO.index = null; EXO.baseToMet = null; EXO.baseById = null;
    if (EXO.groups?.length) exoRender();
  }
  setExoTab(tab);
  shSyncFields();
  $("exoDialog").showModal();
}

let SH_LAST = null;

function shFindExchangeMet(kind) {
  if (!S.sim?.exchanges || !S.model) return undefined;
  const rx = kind === "O2" ? /^(o2|oxygen)$/i : /^(l-lactate|lactate|\(s\)-lactate)$/i;
  for (const mi of S.sim.exchanges.keys()) {
    const nm = S.model.bases[S.model.mets[mi].b]?.n || "";
    if (rx.test(nm)) return mi;
  }
  return undefined;
}

function shSyncFields() {
  const u = $("shNormUnit")?.value || "cells";
  if ($("shNormValWrap")) $("shNormValWrap").hidden = u === "per10k";
  if ($("shCellMassWrap")) $("shCellMassWrap").hidden = u === "ugProtein";
  const am = $("shAcidMode")?.value || "ecar";
  if ($("shBf")) $("shBf").disabled = am !== "ecar";
  if ($("shCcf")) $("shCcf").disabled = am === "glycoper";
}

function shLoadExample() {
  const ex = SEAHORSE_EXAMPLE;
  $("shPlatform").value = ex.platform;
  $("shNormUnit").value = ex.normUnit;
  $("shNormVal").value = ex.normVal;
  $("shCellMass").value = ex.cellMassPg;
  $("shBasal").value = ex.basalOcr;
  $("shOligo").value = ex.oligoOcr;
  $("shFccp").value = ex.fccpOcr;
  $("shRotAa").value = ex.rotAaOcr;
  $("shAcidMode").value = ex.acidMode;
  $("shAcidVal").value = ex.acidVal;
  $("shBf").value = ex.bf;
  $("shCcf").value = ex.ccf;
  shSyncFields();
  shCalc();
}

function shCalc() {
  const res = convertSeahorse({
    platform: $("shPlatform").value,
    normUnit: $("shNormUnit").value,
    normVal: $("shNormVal").value,
    cellMassPg: $("shCellMass").value,
    basalOcr: $("shBasal").value,
    oligoOcr: $("shOligo").value,
    fccpOcr: $("shFccp").value,
    rotAaOcr: $("shRotAa").value,
    acidMode: $("shAcidMode").value,
    acidVal: $("shAcidVal").value,
    bf: $("shBf").value,
    ccf: $("shCcf").value,
  });
  SH_LAST = res;
  const st = $("shStatus"), out = $("shOut");
  if (!res.ok) {
    st.textContent = res.errors.map((k) => t(k)).join(" · ");
    out.hidden = true;
    return;
  }
  st.textContent = res.warnings.map((k) => t(k)).join(" ");
  const m = res.metrics;
  const rowsHtml = res.rates.map((r) => {
    const met = shFindExchangeMet(r.key);
    const label = met !== undefined ? S.model.bases[S.model.mets[met].b].n : r.name;
    return `<div class="exo-row${met === undefined ? " unmapped" : ""}">`
      + `<span><b>${esc(label)}</b> <small class="meta">(${r.pmolMin.toFixed(1)} pmol/min)</small></span>`
      + `<span class="val">${fmtFlux(r.rate)} mmol/gDW/h</span>`
      + `<span class="val meta">${r.rate > 0 ? t("sh.uptake") : t("sh.secretion")}</span><span></span></div>`;
  }).join("");
  const cards = [];
  if (Number.isFinite(m.couplingPct)) cards.push(`<div class="card"><div class="lbl">${esc(t("sh.coupling"))}</div><div class="big">${m.couplingPct.toFixed(0)}<small>%</small></div></div>`);
  if (Number.isFinite(m.protonLeakPct)) cards.push(`<div class="card"><div class="lbl">${esc(t("sh.leak"))}</div><div class="big">${m.protonLeakPct.toFixed(0)}<small>%</small></div></div>`);
  if (Number.isFinite(m.sparePct)) cards.push(`<div class="card"><div class="lbl">${esc(t("sh.spare"))}</div><div class="big">+${m.sparePct.toFixed(0)}<small>%</small></div></div>`);
  if (Number.isFinite(m.glycAtpSharePct)) cards.push(`<div class="card"><div class="lbl">${esc(t("sh.glycAtp"))}</div><div class="big">${m.glycAtpSharePct.toFixed(0)}<small>%</small></div></div>`);
  $("shSummary").innerHTML = rowsHtml + (cards.length ? `<div class="cards" style="margin-top:8px">${cards.join("")}</div>` : "");
  const mappedCount = res.rates.filter((r) => shFindExchangeMet(r.key) !== undefined).length;
  $("shApply").disabled = $("shMerge").disabled = !mappedCount;
  out.hidden = false;
}

function shApply(merge = false) {
  if (!SH_LAST?.ok || !SH_LAST.rates.length) return;
  const newItems = SH_LAST.rates
    .map((r) => ({ met: shFindExchangeMet(r.key), rate: +r.rate.toPrecision(4) }))
    .filter((x) => x.met !== undefined);
  if (!newItems.length) return;
  let items;
  if (merge && S.measured.items?.length) {
    const byMet = new Map(S.measured.items.map((x) => [x.met, x]));
    for (const it of newItems) byMet.set(it.met, it);
    items = [...byMet.values()];
  } else {
    items = newItems;
  }
  S.measured = {
    set: "user",
    tol: S.measured.tol ?? DEFAULT_TOL,
    ngam: S.measured.ngam,
    trace: S.measured.trace,
    items,
    edited: merge,
    userName: merge && S.measured.userName ? `${S.measured.userName} + Seahorse XF` : "Seahorse XF",
  };
  renderMeasured(); renderSupplies(); renderObjective(); renderSecondary(); renderContext();
  $("exoDialog").close();
  changed();
}

/**
 * What the user mapped by hand, per model, remembered so that the same table does not have to be mapped
 * twice. Stored by the metabolite's own identifier (MAM…), not by its index, so it survives a rebuild of the
 * model files or an edit of the network.
 */
function loadMetMap(slug) {
  try {
    const o = JSON.parse(localStorage.getItem("metflux.metmap." + slug) || "{}");
    return new Map(Object.entries(o));
  } catch { return new Map(); }
}
function saveMetMap(slug, map) {
  try { localStorage.setItem("metflux.metmap." + slug, JSON.stringify(Object.fromEntries(map))); } catch { /* storage unavailable */ }
}

/**
 * A metabolite of the medium from the label in the user's table. In order: what the user mapped by hand,
 * then an identifier, the model's own name, one of the model's abbreviations, and the same compound written
 * by another convention (js/core/metnames.js). A hand mapping wins, so that a wrong automatic match can be
 * corrected as well as a missing one.
 * @returns { met, via } — via tells the interface how it was resolved; met is undefined when nothing did
 */
function exoResolve(label) {
  if (!EXO.index) {
    EXO.index = buildMetIndex(S.model, [...S.sim.exchanges.keys()]);
    EXO.baseToMet = new Map();
    for (const [met] of S.sim.exchanges) { const b = S.model.mets[met].b; if (!EXO.baseToMet.has(b)) EXO.baseToMet.set(b, met); }
    EXO.manual = loadMetMap(S.slug);
    EXO.baseById = new Map(S.model.bases.map((b, i) => [b.id, i]));
  }
  const key = String(label).trim().toLowerCase();
  const byHand = EXO.manual.get(key);
  if (byHand !== undefined) {
    if (byHand === "") return { met: undefined, via: "ignored" }; // the user said: leave this one out
    const b = EXO.baseById.get(byHand);
    if (b !== undefined && EXO.baseToMet.has(b)) return { met: EXO.baseToMet.get(b), via: "manual" };
  }
  const { base, via } = resolveMetabolite(label, EXO.index);
  return { met: base === undefined ? undefined : EXO.baseToMet.get(base), via };
}

/** Candidates offered for a label nothing resolved, best first (js/core/metnames.js). */
function exoSuggest(label) {
  return suggestMetabolites(label, EXO.index, 10).filter((c) => EXO.baseToMet.has(c.base));
}

function exoParse() {
  const text = $("exoText").value.trim();
  if (!text) { $("exoStatus").textContent = t("exo.errEmpty"); return; }
  const gdw = Math.max(0, +$("exoGdw").value || CELL_MASS_PG) * 1e-12;
  const parsed = parseExoTable(text, { gdwPerCell: gdw });
  if (parsed.errors.length) { $("exoOut").hidden = true; $("exoStatus").innerHTML = `<span class="err">${parsed.errors.map(esc).join("<br>")}</span>`; return; }
  EXO.groups = groupForRates(parsed);
  EXO.unit = parsed.biomassUnit;
  const conds = [...new Set(EXO.groups.map((g) => g.condition))];
  const sel = $("exoCond"), keep = EXO._wantCond || sel.value;
  EXO._wantCond = null;
  sel.textContent = "";
  for (const c of conds) sel.add(new Option(c, c));
  sel.value = conds.includes(keep) ? keep : conds[0];
  $("exoStatus").innerHTML = parsed.warnings.length
    ? `<details><summary>${t("exo.nWarn", { n: parsed.warnings.length })}</summary>${parsed.warnings.map(esc).join("<br>")}</details>` : "";
  exoRender();
}

function exoRender() {
  const cond = $("exoCond").value;
  const groups = EXO.groups.filter((g) => g.condition === cond);
  const rows = groups.map((g) => {
    const r = ratesFromReplicates(g);
    const hit = exoResolve(g.metabolite);
    return { ...r, name: g.metabolite, met: hit.met, via: hit.via };
  }).filter((r) => Number.isFinite(r.rate)).sort((a, b) => a.rate - b.rate);
  EXO.rates = rows;
  const FLAG = { twoPoints: "exo.flag.twoPoints", noBlank: "exo.flag.noBlank", depleted: "exo.flag.depleted",
    blankDominates: "exo.flag.blankDominates", noDecayFit: "exo.flag.noDecayFit", badReplicate: "exo.flag.badReplicate" };
  $("exoRates").innerHTML = rows.length ? rows.map((r) => {
    const flags = r.flags.filter((f) => FLAG[f]);
    const title = flags.map((f) => t(FLAG[f])).join("\n");
    const via = r.met === undefined ? "" :
      `<span class="via${r.via === "rule" || r.via === "manual" ? " weak" : ""}" title="${esc(t("exo.via." + r.via))}">${esc(t("exo.viaShort." + r.via))}</span>`;
    return `<div class="exo-row${r.met === undefined ? " unmapped" : ""}"><span title="${esc(r.met === undefined ? t("exo.unmapped") : S.model.bases[S.model.mets[r.met].b].n)}">${esc(r.name)}${r.met === undefined ? " ?" : ""}${via}</span>`
      + `<span class="val">${fmtFlux(r.rate)}${r.sd > 0 ? ` ± ${fmtFlux(r.sd)}` : ""}</span>`
      + `<span class="val meta">n=${r.n}</span>`
      + `<span class="flags" title="${esc(title)}">${flags.length ? "⚠" : ""}</span></div>`;
  }).join("") : `<p class="hint">${t("exo.noRates")}</p>`;
  // growth rate from the biomass series of this condition, if it is there
  const g0 = groups[0];
  if (g0) {
    const mus = g0.replicates.map((r) => growthRate(r.times, r.biomass).mu).filter(Number.isFinite);
    if (mus.length) {
      const m0 = mus.reduce((a, b) => a + b, 0) / mus.length;
      EXO.growth = { condition: cond, mu: m0, n: mus.length,
        sd: mus.length > 1 ? Math.sqrt(mus.reduce((a, x) => a + (x - m0) ** 2, 0) / (mus.length - 1)) : null };
    }
    if (mus.length && !$("exoMu").value) {
      const mu = mus.reduce((a, b) => a + b, 0) / mus.length;
      $("exoMu").value = mu.toPrecision(3);
      $("exoMuSd").value = mus.length > 1 ? (Math.sqrt(mus.reduce((a, x) => a + (x - mu) ** 2, 0) / (mus.length - 1))).toPrecision(2) : "";
    }
  }
  const mapped = rows.filter((r) => r.met !== undefined).length;
  $("exoOut").hidden = false;
  $("exoApply").disabled = $("exoCheck").disabled = !mapped;
  $("exoRates").insertAdjacentHTML("afterbegin", `<p class="hint">${t("exo.mapped", { n: mapped, total: rows.length, unit: EXO.unit })}</p>`);
  exoRenderUnmapped(rows.filter((r) => r.met === undefined));
  refreshSidebarBadges();
}

/**
 * The labels nothing resolved. They are not dropped silently: each one is listed with the closest
 * metabolites of the medium and their similarity, so the user decides. Choices are remembered per model.
 */
function exoRenderUnmapped(rows) {
  const box = $("exoUnmappedBox"), out = $("exoUnmapped");
  box.hidden = !rows.length;
  if (!rows.length) { out.textContent = ""; return; }
  const ignored = rows.filter((r) => r.via === "ignored").length;
  $("exoUnmappedH").textContent = t("exo.unmappedH", { n: rows.length, ignored });
  out.innerHTML = rows.map((r) => {
    const sug = exoSuggest(r.name);
    const opts = [`<option value="">${esc(t("exo.pick"))}</option>`]
      .concat(sug.map((c) => `<option value="${esc(S.model.bases[c.base].id)}">${esc(c.name)} · ${Math.round(100 * c.score)} %</option>`))
      .concat([`<option value="__skip">${esc(t("exo.skip"))}</option>`]);
    const note = sug.length ? "" : `<span class="absent">${esc(t("exo.noCandidate"))}</span>`;
    return `<div class="exo-map"><span class="lbl" title="${esc(r.name)}">${esc(r.name)}</span>`
      + (sug.length ? `<select data-map="${esc(r.name)}">${opts.join("")}</select>` : note)
      + `<span class="val meta">${fmtFlux(r.rate)}</span></div>`;
  }).join("");
  out.querySelectorAll("[data-map]").forEach((sel) => {
    sel.onchange = () => {
      const key = sel.dataset.map.trim().toLowerCase();
      if (!sel.value) EXO.manual.delete(key);
      else EXO.manual.set(key, sel.value === "__skip" ? "" : sel.value);
      saveMetMap(S.slug, EXO.manual);
      exoRender();
    };
  });
}

/** The rates of the chosen condition become the measured exchange fluxes. */
function exoApply() {
  const rows = (EXO.rates || []).filter((r) => r.met !== undefined);
  if (!rows.length) return;
  S.measured = { set: "user", tol: S.measured.tol ?? DEFAULT_TOL, ngam: S.measured.ngam, trace: S.measured.trace,
    items: rows.map((r) => ({ met: r.met, rate: +r.rate.toPrecision(4) })), edited: false,
    userName: $("exoCond").value };
  renderMeasured(); renderSupplies(); renderObjective(); renderSecondary(); renderContext();
  $("exoDialog").close();
  changed();
}

/** The consistency fit: are these rates compatible with the network, and with the observed growth? */
async function exoCheck() {
  const out = $("exoFit");
  const rows = (EXO.rates || []).filter((r) => r.met !== undefined);
  if (!rows.length) return;
  const mu = +$("exoMu").value, muSd = +$("exoMuSd").value;
  const obj = S.model.rxns[S.cfg.objective];
  if (!isGrowthRxn(obj)) { out.innerHTML = `<div class="note">${t("exo.needGrowth")}</div>`; return; }
  out.innerHTML = `<p class="hint">${t("exo.fitBusy")}</p>`;
  const measurements = rows.map((r) => ({ rxn: S.sim.exchanges.get(r.met).rxn, dir: S.sim.exchanges.get(r.met).dir,
    met: r.met, rate: r.rate, sigma: r.sd > 0 ? r.sd : Math.max(1e-4, Math.abs(r.rate) * 0.1) }));
  if (mu > 0) measurements.push({ rxn: S.cfg.objective, dir: 1, met: -1, rate: mu, sigma: muSd > 0 ? muSd : Math.abs(mu) * 0.1 });
  // bounds: the medium and the cell type, then the measured exchanges freed and unmeasured secretion capped
  const lb0 = S.model.rxns.map((r) => r.lb), ub0 = S.model.rxns.map((r) => r.ub);
  // the cell type closes those reactions, except in "only make them costlier" mode, where it acts on the
  // parsimonious stage and not on the bounds (sim.js _solve does the same)
  if (S.context.mode !== "penalty") for (const j of S.ctxBlock || []) { lb0[j] = 0; ub0[j] = 0; }
  const { lb, ub } = fitBounds(S.model, S.sim.exchanges, lb0, ub0, {
    measuredMets: new Set(rows.map((r) => r.met)),
    presentMets: new Set(S.supplies.filter((it) => it.unlimited || it.conc > 0).map((it) => it.met)),
    openRxns: [S.cfg.objective],
  });
  let res;
  try { res = await S.sim.fitExchanges({ lb, ub, measurements }); }
  catch (err) { out.innerHTML = `<div class="note err">${esc(err.message)}</div>`; return; }
  if (res.status !== "optimal") { out.innerHTML = `<div class="note err">${t("exo.fitFailed", { status: esc(res.status) })}</div>`; return; }
  const bal = exchangeBalance(S.model, S.sim.exchanges, res.v);
  // Kept so the download dialog can write it out: until now the fit existed only as HTML in the dialog.
  EXO.fit = { condition: $("exoCond").value, deviation: res.deviation, residuals: res.residuals, balance: bal,
    growthObserved: mu > 0 ? mu : null, growthSd: muSd > 0 ? muSd : null,
    growthFitted: mu > 0 ? res.v[S.cfg.objective] : null, objective: S.model.rxns[S.cfg.objective].id,
    nMeasurements: measurements.length };
  const name = (m) => (m === -1 ? t("exo.growth") : S.model.bases[S.model.mets[m].b].n);
  const off = res.residuals.filter((r) => Math.abs(r.residual) > 1e-6);
  const fitted = mu > 0 ? res.v[S.cfg.objective] : null;
  out.innerHTML = `<div class="note">${t("exo.fitSummary", { n: measurements.length, dev: res.deviation.toPrecision(3), off: off.length })}`
    + (fitted !== null ? "<br>" + t("exo.fitGrowth", { fit: fmtFlux(fitted), obs: fmtFlux(mu) }) : "") + "</div>"
    + (off.length ? `<details class="scr-group" open><summary>${t("exo.residuals")} (${off.length})</summary><div class="scr-list">`
        + off.map((r) => `<div class="exo-row"><span>${esc(name(r.met))}</span><span class="val">${fmtFlux(r.observed)} → ${fmtFlux(r.fitted)}</span>`
          + `<span class="val meta">${Math.round(100 * r.share)} %</span><span></span></div>`).join("") + "</div></details>"
      : `<p class="hint good">${t("exo.allFit")}</p>`)
    + `<div class="note">${t("exo.balance", { rq: Number.isFinite(bal.rq) ? bal.rq.toFixed(2) : "—", c: Number.isFinite(bal.closure.C) ? Math.round(100 * bal.closure.C) : "—" })}`
      // The boundary closure alone looks like a defect and is not one: the carbon missing from it is
      // the carbon that went into biomass. Say so, with the budget of this very fit.
      + (() => {
        const cb = carbonBudget(S.model, res.v, { biomassRxn: activeBiomassRxn() });
        return cb.uptake > 1e-7
          ? `<br>${t("exo.balanceBio", { bio: Math.round(100 * cb.shares.biomass), acc: Math.round(100 * cb.closure) })}`
          : "";
      })() + "</div>"
    + bal.warnings.map((w) => `<p class="hint bad">⚠ ${esc(w)}</p>`).join("");
}

function openFocus(center) {
  const nextSel = center.type === "met" ? { type: "met", met: center.ref } : { type: "rxn", rxn: center.ref };
  if (!(S.view?.kind === "focus" && S.view.center.type === center.type && S.view.center.ref === center.ref)) {
    if (!NAV.restoring) descend(nextSel);
  }
  S.view = { kind: "focus", ss: -1, center: { ...center } };
  $("listView").hidden = true;
  map.setScene(focusScene(center));
  S.sel = nextSel;
  renderCrumbs(); applyFrame();
  map.selected = map.findNode(center.type === "met" ? 0 : 1, center.ref);
  renderDetails();
}

/** Right-click menu on a map node. */
function openCtxMenu(node, x, y) {
  const menu = $("ctxMenu"), { model } = S, items = [];
  const selectNodeCard = (sel) => {
    navPush();
    const parent = viewCardSel();
    SEL_TRAIL = parent ? [trailEntry(parent)] : [];
    S.sel = sel;
  };
  let head = "";
  if (node.type === 0) {
    const m = node.ref, ppMet = S.supplies.find((it) => model.mets[it.met].b === model.mets[m].b && S.sim.exchanges.has(it.met))?.met;
    head = S.index.metName(m);
    items.push(["cm.focus", () => openFocus({ type: "met", ref: m })]);
    items.push(["cm.pathFrom", () => openPathPopover(model.mets[m].b, model.mets[m].c)]);
    if (node.ghost !== true && S.view.kind !== "sub") items.push(["cm.openMet", () => openPathwayOfMet(m)]);
    items.push(["cm.details", () => { selectNodeCard({ type: "met", met: m }); applyGhosts(); renderDetails(); }]);
    items.push(["cm.label", () => addSupply(m, true)]);
    if (ppMet !== undefined) items.push(["cm.phase", () => { selectNodeCard({ type: "met", met: m }); renderDetails(); phasePlane(ppMet); }]);
    items.push(["cm.copy", () => navigator.clipboard?.writeText(model.mets[m].id)]);
  } else if (node.type === 1) {
    const j = node.ref;
    head = model.rxns[j].n;
    items.push(["cm.focus", () => openFocus({ type: "rxn", ref: j })]);
    if (node.ghost || S.view.kind !== "sub" || S.view.ss !== model.rxns[j].ss) items.push(["cm.openRxn", () => goToPathwayOf(j)]);
    items.push(["cm.details", () => { selectNodeCard({ type: "rxn", rxn: j }); renderDetails(); }]);
    items.push(["cm.fva", () => { selectNodeCard({ type: "rxn", rxn: j }); renderDetails(); fluxRange(j); }]);
    items.push(["cm.ko", () => addPerturb("rxn", j)]);
    items.push(["cm.objective", () => { S.cfg.objective = j; renderObjective(); renderSecondary(); changed(); }]);
    items.push(["cm.copy", () => navigator.clipboard?.writeText(model.rxns[j].id)]);
  } else {
    head = node.label;
    items.push(["cm.open", () => onMapOpen(node)]);
    if (!map.scene.cell) items.push(["cm.flex", () => { openSubsystem(node.ref); computeFlex(node.ref); }]);
  }
  menu.innerHTML = `<div class="cm-head">${esc(head)}</div>` + items.map(([k], i) => `<button type="button" role="menuitem" data-i="${i}">${t(k)}</button>`).join("");
  menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.min(x, innerWidth - w - 8) + "px"; menu.style.top = Math.min(y, innerHeight - h - 8) + "px";
  menu.onclick = (ev) => {
    const b = ev.target.closest("[data-i]"); if (!b) return;
    const [k, fn] = items[+b.dataset.i];
    menu.hidden = true; fn();
    if (isMobile() && /^cm\.(details|fva|phase)$/.test(k)) showSheet("right");
  };
  menu.querySelector("button")?.focus();
}

function gotoReaction(j, lateral = false) {
  const nextSel = { type: "rxn", rxn: j };
  if (lateral) resetTrail(); else descend(nextSel);
  S.sel = nextSel;
  let i = map.findNode(1, j);
  if (i >= 0 && map.scene.nodes[i].ghost) i = -1;
  if (i < 0) {
    openSubsystem(S.model.rxns[j].ss, true);
    i = map.findNode(1, j);
  }
  if (i >= 0) map.focusNode(i);
  renderDetails();
}

function bestSubsystemForMet(m) {
  const f = frame(), score = new Map();
  const { index, model } = S;
  for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) {
    const j = index.rxnList[p], ss = model.rxns[j].ss;
    if (!drawable(ss) || !S.layout.subs[ss].m.includes(m)) continue;
    score.set(ss, (score.get(ss) || 0) + 1e-6 + (f ? Math.abs(f.v[j] * index.rxnCoef[p]) : 0));
  }
  let best = -1, bs = 0;
  for (const [ss, sc] of score) if (sc > bs) { bs = sc; best = ss; }
  return best;
}

/** Open the best drawable pathway containing metabolite `m` (even when `m` is already drawn in a focus/pathquery scene). */
function openPathwayOfMet(m) {
  let target = m, ss = bestSubsystemForMet(m);
  if (ss < 0) {
    for (const alt of S.index.metsOfBase[S.model.mets[m].b] || []) {
      const cand = bestSubsystemForMet(alt);
      if (cand >= 0) { ss = cand; target = alt; break; }
    }
  }
  if (ss < 0) { gotoMet(m); return; }
  const nextSel = { type: "met", met: target };
  descend(nextSel);
  S.sel = nextSel;
  openSubsystem(ss, true);
  const i = map.findNode(0, target);
  if (i >= 0) map.focusNode(i);
  applyGhosts();
  if (i >= 0) map.focusNode(map.findNode(0, target));
  renderDetails();
}

/** Show a gene: its panel, and the map of the pathway where its reactions carry most flux. */
function gotoGene(sym, lateral = false) {
  const nextSel = { type: "gene", sym };
  if (lateral) resetTrail(); else descend(nextSel);
  S.sel = nextSel;
  const f = frame(), rx = S.search.geneRxns.get(sym) || [];
  let best = -1, bs = -1;
  for (const j of rx) {
    if (!drawable(S.model.rxns[j].ss) || !S.layout.subs[S.model.rxns[j].ss].r.includes(j)) continue;
    const sc = f ? Math.abs(f.v[j]) : 0;
    if (sc > bs) { bs = sc; best = j; }
  }
  if (best >= 0) {
    let i = map.findNode(1, best);
    if (i < 0) { openSubsystem(S.model.rxns[best].ss, true); i = map.findNode(1, best); }
    if (i >= 0) map.focusNode(i);
  }
  renderDetails();
}

function gotoMet(m, lateral = false) {
  const nextSel = { type: "met", met: m };
  if (lateral) resetTrail(); else descend(nextSel);
  S.sel = nextSel;
  if (map.scene.ghostBase) { map.setScene(map.scene.ghostBase, true); applyFrame(); }
  let i = map.findNode(0, m);
  if (i < 0) {
    const ss = bestSubsystemForMet(m);
    if (ss >= 0) { openSubsystem(ss, true); i = map.findNode(0, m); }
  }
  if (i >= 0) map.focusNode(i);
  applyGhosts();
  if (i >= 0) map.focusNode(map.findNode(0, m));
  renderDetails();
}

function gotoBase(b, lateral = false) {
  const f = frame(), turnover = f ? frameTurnover(f) : null;
  const mets = S.index.metsOfBase[b];
  let best = mets[0], bs = -1;
  for (const m of mets) {
    const sc = (turnover ? turnover[m] : 0) + (S.model.mets[m].c === "c" ? 1e-9 : 0) + (bestSubsystemForMet(m) >= 0 ? 1e-12 : 0);
    if (sc > bs) { bs = sc; best = m; }
  }
  gotoMet(best, lateral);
}

function onSearchPick(it) {
  if (it.type === "sub") openSubsystem(it.ref);
  else if (it.type === "rxn") gotoReaction(it.ref, true);
  else if (it.type === "met") gotoBase(it.ref, true);
  else if (it.type === "gene") gotoGene(it.ref, true);
  else if (it.type === "rxntag") { resetTrail(); RTAG_UI.filter = ""; S.sel = { type: "rxntag", tag: it.ref }; renderDetails(); }
  if (isMobile()) { $("search").blur(); if (it.type === "sub") hideSheet(); else showSheet("right"); }
}

function onMapSelect(node) {
  if (node?.ghost) {
    // Single-click a ghost reaction: show its details without leaving the current view; double-click jumps to its pathway.
    navPush();
    const parent = viewCardSel();
    SEL_TRAIL = parent ? [trailEntry(parent)] : [];
    S.sel = { type: "rxn", rxn: node.ref };
    map.selected = map.scene.nodes.indexOf(node);
    renderDetails();
    if (isMobile()) showSheet("right");
    return;
  }
  // adaptive view: a click on a metabolite or reaction re-arranges the map around it
  // Adaptive re-layout rebuilds the map around the clicked node, which would throw away the biological
  // compartments of a membrane view; in membrane views a click selects without re-arranging.
  // In an ad-hoc reroute view, adaptive mode re-centers the COMPLETE reroute DAG around the clicked node
  // instead of replacing it with focusScene (which would destroy the ad-hoc compensation map).
  if (S.adaptive && S.view.kind === "focus" && S.view.center?.type === "reroute" && node && node.type < 2) {
    RR.adaptiveCenter = { type: node.type ? "rxn" : "met", ref: node.ref };
    runReroute(true);
    S.sel = node.type === 0 ? { type: "met", met: node.ref } : { type: "rxn", rxn: node.ref };
    map.selected = map.findNode(node.type, node.ref);
    applyGhosts();
    renderDetails();
    if (isMobile()) showSheet("right");
    return;
  }
  const keepsLayout = S.view.kind === "focus" && S.view.center?.type === "membrane";
  if (S.adaptive && !keepsLayout && node && node.type < 2 && !(S.view.kind === "focus" && S.view.center.type === (node.type ? "rxn" : "met") && S.view.center.ref === node.ref)) { openFocus({ type: node.type ? "rxn" : "met", ref: node.ref }); return; }
  // Clicking empty space deselects to whatever the map is showing: the pathway in a pathway view, the
  // membrane pathway card in a membrane view, or the regulon in a regulon view.
  if (!node) {
    resetTrail();
    S.sel = viewCardSel();
  } else if (node.type === 0 || node.type === 1) {
    navPush();
    const parent = viewCardSel();
    SEL_TRAIL = parent ? [trailEntry(parent)] : [];
    S.sel = node.type === 0 ? { type: "met", met: node.ref } : { type: "rxn", rxn: node.ref };
  } else {
    resetTrail();
    S.sel = map.scene.cell ? { type: "grp", g: node.ref } : { type: "sub", ss: node.ref };
  }
  applyGhosts();
  renderDetails();
  if (isMobile()) { if (node) showSheet("right"); else hideSheet(); }
}

function onMapOpen(node) {
  if (node?.ghost) { goToPathwayOf(node.ref); return; } // double-click a ghost reaction: jump to its pathway
  if (node.type !== 2) return;
  if (map.scene.cell) openGroup(node.ref); else openSubsystem(node.ref);
}

function onMapHover(node, x, y) {
  const tip = $("tooltip");
  if (!node) { tip.hidden = true; return; }
  const f = frame(), L = S.layer, LD = S.layerData;
  let html = `<b>${esc(node.type === 0 ? S.index.metName(node.ref) : node.type === 1 ? S.model.rxns[node.ref].n : node.label)}</b>`;
  if (node.type === 0) {
    // Active metabolite-focused layer callout first
    if (L === "pools" && LD?.pools?.sub?.detailByMet?.has(node.ref)) {
      const info = LD.pools.sub.detailByMet.get(node.ref);
      const arrow = info.dir > 0 ? "↑" : "↓";
      const lbl = LD.pools.hasRef
        ? t(info.dir > 0 ? "pool.accum" : "pool.depl")
        : t(info.dir > 0 ? "pool.high" : "pool.low");
      const parts = [];
      if (Math.abs(info.delta || 0) >= 1e-5) parts.push(`δ ${info.delta > 0 ? "+" : ""}${info.delta.toFixed(3)}`);
      if (Math.abs(info.dMdf || 0) >= 0.35) parts.push(`ΔMDF ${info.dMdf > 0 ? "+" : ""}${info.dMdf.toFixed(1)} log₂`);
      else if (Number.isFinite(info.cMm) && !LD.pools.hasRef) parts.push(`${info.cMm >= 1 ? info.cMm.toFixed(2) : info.cMm.toFixed(3)} mM`);
      html += `<span><b>${arrow} ${esc(lbl)}</b> (${esc(t("pool.src." + info.source))}${parts.length ? " · " + parts.join(", ") : ""})</span>`;
    } else if (L === "rnaPools" && LD?.rnaPools?.sub?.detailByMet?.has(node.ref)) {
      const it = LD.rnaPools.sub.detailByMet.get(node.ref);
      html += `<span><b>${it.dir > 0 ? "↑" : "↓"} ${esc(t(it.dir > 0 ? "rna.testUpShort" : "rna.testDownShort"))}</b> (push ${it.push > 0 ? "+" : ""}${it.push.toFixed(2)}${it.pinch ? " · " + esc(t("rna.testPinch")) : ""}${it.inMedium ? " · " + esc(t("rna.testMed")) : ""})</span>`;
    } else if ((L === "mtb" || L === "multiomics") && Number.isFinite(node.mtbFc)) {
      const b = S.model.mets[node.ref].b;
      if (MTB.result?.mode === "abs" && MTB.result.concMmByBase?.has(b)) {
        html += `<span><b>${fmtConcMm(MTB.result.concMmByBase.get(b))}</b></span>`;
      } else {
        const q = MTB.result?.qByBase?.get(b);
        const mo = L === "multiomics" ? LD?.multi?.sub?.detailByMet?.get(node.ref) : null;
        const cB = MTB.result?.concMmByBase?.get(b), cA = MTB.result?.concMmAByBase?.get(b);
        const cTxt = Number.isFinite(cB) ? ` · ${Number.isFinite(cA) ? `${fmtConcMm(cA)} → ` : ""}${fmtConcMm(cB)}` : "";
        html += `<span><b>log₂FC ${node.mtbFc > 0 ? "+" : ""}${node.mtbFc.toFixed(2)}</b>${Number.isFinite(q) && q < 0.05 ? ` (q=${q.toExponential(1)})` : ""}${cTxt}${mo ? ` · ${esc(t("rna.sc." + mo.status))}` : ""}</span>`;
      }
    }
    html += `<span>${t("tip.turnover", { x: fmtFlux(node.flux) })}</span>`;
    if (f?.metE) html += `<span>${t("tip.label", { x: (100 * node.e).toFixed(1) })}${node.unc ? t("tip.uncertain") : ""}</span>`;
    if (f?.ref?.scen && (f.metE || f.ref.metE)) html += `<span>${t("tip.labelScen", { name: esc(f.ref.scen.name), x: (100 * (f.ref.metE ? f.ref.metE[node.ref] : 0)).toFixed(1) })}</span>`;
  } else if (node.type === 1) {
    const dg = S.flowData.dG[node.ref];
    if (L === "dg") html += `<span>${Number.isFinite(dg) ? t("tip.dg", { x: (dg > 0 ? "+" : "") + dg.toFixed(1), sd: S.flowData.dGsd[node.ref].toFixed(1) }) : t("dg.none")}</span>`;
    else if (L === "thermoCoh" && LD?.thermo?.sub?.detailByRxn?.has(node.ref)) {
      const r = LD.thermo.sub.detailByRxn.get(node.ref);
      const lbl = MTB.result?.mode === "abs" ? "ΔG′" : "Δ(ΔG′)";
      html += `<span><b>${esc(t("mtb.thermo." + r.status))}</b> · ${lbl} ${r.ddg > 0 ? "+" : ""}${r.ddg.toFixed(1)} kJ/mol</span>`;
    } else if (L === "coexpr" && LD?.coexpr?.sub?.detailByRxn?.has(node.ref)) {
      const r = LD.coexpr.sub.detailByRxn.get(node.ref);
      html += `<span><b>${esc(t("cx.tipZ", { z: (r.z > 0 ? "+" : "") + r.z.toFixed(1) }))}</b>${r.q < 0.05 ? ` (q=${r.q.toExponential(1)})` : ""}${Number.isFinite(r.own) ? ` · ${esc(t("cx.tipOwn", { z: (r.own > 0 ? "+" : "") + r.own.toFixed(1) }))}` : ""}${r.discordant ? `<br>${esc(t("cx.legDisc"))}` : ""}</span>`;
    } else if (L === "flex" && node.fx) {
      const fx = S.flex?.map?.get(node.ref);
      html += `<span><b>${esc(t("flex.c." + node.fx))}</b>${fx ? ` [${fmtFlux(fx.lo)}, ${fmtFlux(fx.hi)}]` : ""}</span>`;
    } else if ((L === "rna" || L === "multiomics") && Number.isFinite(node.rnaFc)) {
      html += `<span><b>RNA log₂FC ${node.rnaFc > 0 ? "+" : ""}${node.rnaFc.toFixed(2)}</b>${node.rnaIso ? " · " + esc(t("rna.legendIso")) : ""}</span>`;
    }
    if (f?.ref) { // comparing: both conditions, whatever the map shows
      const nm = cmpNames(f), a = f.ref.v[node.ref], b = f.v[node.ref], c = fluxChange(a, b);
      html += `<span>${S.model.rxns[node.ref].id} · ${t("tip.ab", { a: esc(nm.a), x: fmtFlux(a), b: esc(nm.b), y: fmtFlux(b) })}${["rev", "on", "off"].includes(c.kind) ? `<br><b${c.kind === "rev" ? ` style="color:${revColor()}"` : ""}>${t("tip.ch." + c.kind)}</b>` : ""}${node.pert !== undefined ? t("tip.activity", { x: Math.round(100 * node.pert) }) : ""}</span>`;
    } else html += `<span>${S.model.rxns[node.ref].id} · ${t("tip.flux", { x: fmtFlux(f ? f.v[node.ref] : 0) })}${node.pert !== undefined ? t("tip.activity", { x: Math.round(100 * node.pert) }) : ""}</span>`;
  } else {
    const en = f && L === "dg" ? frameFlows(f, "dg").energy : null;
    if (en) html += `<span>${t("tip.dgGroup", { d: fmtFlux(en.diss[node.ref]), u: fmtFlux(en.up[node.ref]), c: Math.round(100 * en.cover[node.ref]) })}</span>`;
    else if (L === "pools" && LD?.pools?.global?.topByG?.[node.ref]?.length) {
      const fmtMag = (x) => {
        if (LD.pools.hasRef) {
          if (Math.abs(x.delta || 0) >= 1e-5) return ` (${x.delta > 0 ? "+" : ""}${x.delta.toFixed(2)})`;
          if (Math.abs(x.dMdf || 0) >= 0.35) return ` (${x.dMdf > 0 ? "+" : ""}${x.dMdf.toFixed(1)} log₂)`;
          return "";
        }
        if (Number.isFinite(x.cMm)) {
          const c = x.cMm >= 1 ? `${x.cMm.toFixed(1)} mM` : x.cMm >= 0.01 ? `${x.cMm.toFixed(2)} mM` : `${(x.cMm * 1000).toFixed(0)} µM`;
          return ` (${c})`;
        }
        return "";
      };
      const tops = LD.pools.global.topByG[node.ref].map((x) => `${x.dir > 0 ? "↑" : "↓"} ${esc(x.name)}${fmtMag(x)}`).join(", ");
      html += `<span><b>${esc(t("layer.pools"))}:</b> ${tops}</span>`;
    } else if (L === "rnaPools" && LD?.rnaPools?.global?.topByG?.[node.ref]?.length) {
      const tops = LD.rnaPools.global.topByG[node.ref].map((x) => `${x.dir > 0 ? "↑" : "↓"} ${esc(x.name)}${x.pinch ? " ★" : ""}`).join(", ");
      html += `<span><b>${esc(t("layer.rnaPools"))}:</b> ${tops}</span>`;
    } else if (L === "thermoCoh" && LD?.thermo?.global?.statusByG?.[node.ref]) {
      const c = LD.thermo.global.countsByG[node.ref];
      html += `<span><b>${esc(t("mtb.thermo." + LD.thermo.global.statusByG[node.ref]))}</b> (${c.rev ? `${c.rev} rev · ` : ""}${c.opp ? `${c.opp} opp · ` : ""}${c.sup} sup)</span>`;
    } else if (L === "coexpr" && Number.isFinite(node.cxZ)) {
      const g = LD?.coexpr?.global;
      html += `<span><b>${esc(t("layer.coexpr"))}:</b> ${esc(t("cx.tipMed", { z: (node.cxZ > 0 ? "+" : "") + node.cxZ.toFixed(1), n: node.cxN }))}${g?.nSig[node.ref] ? ` · ${g.nSig[node.ref]} q&lt;0.05` : ""}${g?.nDisc[node.ref] ? ` · ${g.nDisc[node.ref]} ${esc(t("cx.discShort"))}` : ""}</span>`;
    } else if (L === "mtb" && Number.isFinite(node.mtbFc)) {
      html += `<span><b>${esc(t("layer.mtb"))}:</b> median log₂FC ${node.mtbFc > 0 ? "+" : ""}${node.mtbFc.toFixed(2)}</span>`;
    } else if (L === "rna" && Number.isFinite(node.rnaFc)) {
      html += `<span><b>${esc(t("layer.rna"))}:</b> median log₂FC ${node.rnaFc > 0 ? "+" : ""}${node.rnaFc.toFixed(2)} (n=${node.rnaN})</span>`;
    } else if (L === "multiomics" && (Number.isFinite(node.mtbFc) || Number.isFinite(node.rnaFc))) {
      const parts = [];
      if (Number.isFinite(node.mtbFc)) parts.push(`Mtb ${node.mtbFc > 0 ? "+" : ""}${node.mtbFc.toFixed(2)}`);
      if (Number.isFinite(node.rnaFc)) parts.push(`RNA ${node.rnaFc > 0 ? "+" : ""}${node.rnaFc.toFixed(2)}`);
      const tops = LD?.multi?.global?.topByG?.[node.ref]?.map((x) => `${esc(x.name)} (${esc(t("rna.sc." + x.status))})`).join(", ");
      html += `<span><b>${parts.join(" · ")}</b>${tops ? `<br>${tops}` : ""}</span>`;
    }
    const ma = node.ss >= 0 ? metabAxes().get(node.ss) : null;
    const maLine = ma && (map.scene.bowtie || map.scene.doubleAxis || ma.dynamic)
      ? `<br>${esc(t("ma.kind." + ma.kind))} (${ma.index >= 0 ? "+" : ""}${ma.index.toFixed(2)})` : "";
    html += `<span>${map.scene.cell ? esc(locName(node.loc)) + "<br>" : ""}${t("tip.group", { n: node.size, x: fmtFlux(en ? frameGroupFlux(f, node.ref) : node.flux) })}${f?.metE ? t("tip.label", { x: (100 * node.e).toFixed(1) }) : ""}${maLine}<br>${t("tip.open")}</span>`;
  }
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = Math.min(window.innerWidth - 330, x + 14) + "px"; tip.style.top = y + 14 + "px";
}

/** Total absolute reaction flux of a group (node.flux holds the dissipation in the energy view). */
function frameGroupFlux(f, g) {
  const G = groups(); let s = 0;
  for (let j = 0; j < f.v.length; j++) if (G.groupOf[j] === g) s += Math.abs(f.v[j]);
  return s;
}

// ------------------------------------------------------------- simulation ----
const frame = () => (S.result ? S.result.frames[Math.min(S.frameIdx, S.result.frames.length - 1)] : null);
const frameTurnover = (f) => f.turnover || (f.turnover = S.index.turnover(f.v));

// ------------------------------------------------- comparison: A, B, A → B ----
// With a reference (a compared scenario, or the unperturbed run behind a perturbation) the map can show
// condition A (the reference), B (what is on screen) or the change A → B. The right panel always describes B.
/** View in force for a frame: "a", "b" or "ab" ("b" when there is nothing to compare with). */
const cmpView = (f) => (f?.ref ? S.cmpView : "b");
/** Condition A as a frame of its own, so the map can draw it like any result. */
function aFrame(f) {
  if (f.aFrame) return f.aFrame;
  const r = f.ref, rf = r.frame;
  return (f.aFrame = { t: r.t ?? f.t, v: r.v, metE: r.metE || null, status: r.status || "optimal", objective: r.objective,
    inputs: rf?.inputs || f.inputs, elements: rf?.elements || f.elements, isA: true });
}
const refTurnover = (f) => f.refTurn || (f.refTurn = S.index.turnover(f.ref.v));
/** Names of the two conditions, for the selector, the legend and the tooltip. */
function cmpNames(f) {
  if (f?.ref?.scen) return { a: f.ref.scen.name, b: compare.shownName() };
  return { a: t("cmpv.refAuto"), b: t("cmpv.pert") };
}
function setCmpView(v) {
  if (!frame()?.ref || S.cmpView === v) return;
  S.cmpView = v;
  applyFrame();
}
function renderCmpViews(f) {
  const box = $("cmpViews"), on = !!f?.ref;
  box.hidden = !on;
  if (!on) return;
  const nm = cmpNames(f), v = S.cmpView;
  const lab = { a: `<b>A</b> <span>${esc(nm.a)}</span>`, b: `<b>B</b> <span>${esc(nm.b)}</span>`, ab: `<b>B vs A</b>` };
  const tip = { a: t("cmpv.aTitle", { name: nm.a }), b: t("cmpv.bTitle", { name: nm.b }), ab: t("cmpv.abTitle", { a: nm.a, b: nm.b }) };
  box.querySelectorAll("button").forEach((b) => {
    const k = b.dataset.v;
    b.innerHTML = lab[k]; b.title = tip[k];
    b.setAttribute("aria-checked", String(k === v)); b.classList.toggle("on", k === v);
  });
}

/** Weights of the current quantity for a frame: { w per metabolite, skipBase, lineLabel }. */
function quantitySpec(f, kind = S.quantity) {
  const D = S.flowData, el = ATOM_Q[kind];
  if (el) {
    const share = f.carrier || (f.carrier = carrierShare(S.sim.tracer, f.v, f.inputs || [], D.carriers));
    const w = (f.wAtoms ||= {})[el] || (f.wAtoms[el] = transferableAtoms(S.sim.tracer, share, el));
    return { w, skipBase: D.excl[el], lineLabel: !!f.metE && !!f.elements?.has(el) };
  }
  return { w: D.cof[kind] || (D.cof[kind] = cofactorWeights(S.model, kind)), skipBase: D.noSkip, lineLabel: false };
}

function frameFlows(f, kind = (S.layer === "dg" ? "dg" : S.quantity), G = groups()) {
  const cache = f.flowsBy || (f.flowsBy = {}), key = G.key + ":" + kind;
  if (cache[key]) return cache[key];
  if (kind === "dg") { // no lines: groups sized by the free energy they dissipate
    const D = S.flowData, base = S.index.groupFlows(f.v, f.metE, G, f.ref?.v, { w: D.zeroW || (D.zeroW = new Float32Array(S.model.mets.length)), skipBase: D.noSkip });
    const en = groupEnergy(S.model, f.v, S.flowData.dG, G);
    return (cache[key] = { ...base, gFlux: en.diss, flows: [], energy: en });
  }
  return (cache[key] = S.index.groupFlows(f.v, f.metE, G, f.ref?.v, quantitySpec(f, kind)));
}

/** The filter actually in force for a frame (the chosen one may not be available). */
const canDlabel = (f) => !!(f?.ref?.scen && (f.metE || f.ref.metE));
function activeFilter(f) {
  if (S.filter === "label" && f?.metE) return "label";
  if ((S.filter === "delta" || S.filter === "rev") && f?.ref) return S.filter;
  if (S.filter === "dlabel" && canDlabel(f)) return "dlabel";
  return "all";
}

/** Metabolites whose label differs from the compared scenario, and the active reactions that touch them. */
function dlabelMask(f, thr = 0.01) {
  const { mets, rxns } = S.model, A = f.ref.metE, B = f.metE;
  const met = new Uint8Array(mets.length), rxn = new Uint8Array(rxns.length);
  for (let m = 0; m < mets.length; m++) if (Math.abs((B ? B[m] : 0) - (A ? A[m] : 0)) > thr && !S.index.currency[mets[m].b]) met[m] = 1;
  rxns.forEach((r, j) => { if ((f.v[j] || f.ref.v[j]) && r.m.some((m) => met[m])) rxn[j] = 1; });
  return { rxn, met };
}

function frameMask(f, kind) {
  const cache = f.masks || (f.masks = {});
  return cache[kind] || (cache[kind] = kind === "label" ? S.index.labelMask(f.v, f.metE) : kind === "dlabel" ? dlabelMask(f) : kind === "rev" ? revMask(f) : S.index.deltaMask(f.v, f.ref.v));
}

/** Reactions that run the other way in B than in A, and the metabolites they touch. */
function revMask(f) {
  const { mets, rxns } = S.model, met = new Uint8Array(mets.length), rxn = new Uint8Array(rxns.length);
  rxns.forEach((r, j) => {
    if (fluxChange(f.ref.v[j], f.v[j]).kind !== "rev") return;
    rxn[j] = 1;
    for (const m of r.m) met[m] = 1;
  });
  return { rxn, met };
}

/** Residual activity of every perturbed reaction (genes go through their GPR rule). */
function perturbActivities() {
  const out = new Map(), levels = new Map();
  for (const p of S.perturb) if (p.type === "gene") levels.set(p.ref, Math.min(levels.get(p.ref) ?? 1, p.a));
  const touched = new Set();
  for (const sym of levels.keys()) for (const j of S.search.geneRxns.get(sym) || []) touched.add(j);
  for (const j of touched) { const a = gprActivity(S.model.rxns[j].g, levels); if (a < 1) out.set(j, a); }
  for (const p of S.perturb) if (p.type === "rxn" && p.a < 1) out.set(p.ref, Math.min(out.get(p.ref) ?? 1, p.a));
  if (protCapsPlan().mode === "self") for (const [j, a] of PROT.caps) out.set(j, Math.min(out.get(j) ?? 1, a));
  return out;
}

// ------------------------------------------------ proteomics flux ceilings ----
// A protein that falls from E_A to E_B lowers the enzyme's v_max in the same proportion (k_cat cancels), so with
// condition A's flux v_A the ceiling is |v_B| <= (E_B/E_A) |v_A|. Two references are offered:
//  - a saved steady scenario of condition A (what the formula asks for): absolute ceilings, cfg.fluxCaps;
//  - "self", this condition's own unperturbed optimum: the ratios act as knockdowns of whatever the model would do
//    here without them (a different hypothesis, and the only one possible without a run of condition A).
// Either way the flux of A is not its v_max (saturation may differ between conditions), and a reaction without flux
// in the reference gets no ceiling: there is nothing to scale.

/** Saved scenarios that can serve as condition A: steady, solved, same organism. */
function protRefCandidates() {
  return S.scenarios.filter((x) => x.ctx.slug === S.slug && x.result?.frames?.length === 1 && x.result.frames[0].status === "optimal");
}
/** The reference in force: the one chosen, or before any choice the compared scenario when it qualifies, else PROT_SELF_REF. */
function protRefName() {
  if (PROT.capsRef) return PROT.capsRef;
  const sc = compare.current();
  return sc && protRefCandidates().includes(sc) ? sc.name : PROT_SELF_REF;
}
/** Absolute ceilings from the fold changes and scenario sc's fluxes (matched by reaction ID if its edits differ). */
function protFluxCapsFrom(sc, ratios) {
  const v = sc.result.frames[0].v, a = compare.alignment(sc), fluxCaps = [];
  let noFlux = 0, missing = 0;
  for (const [j, r] of ratios) {
    const jj = a ? a.rxn[j] : j;
    if (jj < 0) { missing++; continue; }
    const vA = Math.abs(v[jj]);
    if (vA > 1e-9) fluxCaps.push([j, r * vA]); else noFlux++;
  }
  return { fluxCaps, noFlux, missing };
}
/**
 * The proteomics ceilings of the next run: mode "off", "self" (ratios merged into the perturbations), "scenario"
 * (fluxCaps, absolute) or "missing" (the chosen scenario is gone or has no steady solution: nothing applied).
 */
function protCapsPlan() {
  if (!PROT.capsApplied || !PROT.caps?.size) return { mode: "off", fluxCaps: [] };
  const name = protRefName();
  if (name === PROT_SELF_REF) return { mode: "self", fluxCaps: [] };
  const sc = protRefCandidates().find((x) => x.name === name);
  if (!sc) return { mode: "missing", name, fluxCaps: [] };
  return { mode: "scenario", name, sc, ...protFluxCapsFrom(sc, PROT.caps) };
}

/** Status line, bottom right. kind: "busy" (amber, a calculation is running), "done" (green, result ready) or none. */
/**
 * Progress bar next to the status: null hides it, true = working without a known end (moving bar),
 * a number 0..1 = share done. Hidden again whenever the status stops being "busy".
 */
function setProgress(x) {
  const p = $("progress"), bar = p.firstElementChild;
  if (x === null || x === undefined || x === false) { p.hidden = true; return; }
  p.hidden = false;
  const indet = x === true;
  p.classList.toggle("indet", indet);
  if (!indet) { const pc = Math.round(100 * Math.min(1, Math.max(0, x))); bar.style.width = pc + "%"; p.setAttribute("aria-valuenow", pc); p.title = pc + " %"; }
  else { bar.style.width = ""; p.removeAttribute("aria-valuenow"); p.title = ""; }
}

function setStatus(fn, err = false, kind = null) {
  S.statusFn = fn; S.statusErr = err; S.statusKind = kind;
  if (kind !== "busy") setProgress(null);
  const s = $("status"); s.textContent = fn(); s.classList.toggle("err", err);
  s.classList.toggle("busy", kind === "busy" && !err); s.classList.toggle("done", kind === "done" && !err);
}

/** Simulate button: "Simulating…" while a run is in progress. */
function setRunning(on) {
  const b = $("runBtn");
  b.disabled = on; b.classList.toggle("running", on);
  b.textContent = t(on ? "h.running" : "h.run");
}

const statusWhy = (st) => { const k = "st." + st, s = t(k); return s === k ? st : s; };

const SUPERSEDED = new Error("superseded");
async function run() {
  const seq = ++S.runSeq;
  clearTimeout(autoTimer);
  const btn = $("runBtn");
  setRunning(true); btn.classList.remove("pending");
  stopPlay();
  const t0 = performance.now(), hits0 = RESULTS.stats.hits, miss0 = RESULTS.stats.misses;
  const pert = perturbActivities();
  const cfg = { ...S.cfg, perturb: [...pert], fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  const mode = S.mode;
  try {
    const dyn = { hours: +$("dynHours").value || 24, biomass: +$("dynBiomass").value || 0.5, pool: (+$("dynPool").value || 0.5) / 1000, frames: 30, res: $("dynRes").value, events: mode === "dynamic" ? resolveEvents() : [] };
    const evList = mode === "dynamic" ? S.events.map((ev) => ({ ...ev })) : [];
    let res;
    if (mode === "steady") {
      setStatus(() => t("status.fba"), false, "busy"); setProgress(true);
      res = await S.sim.runSteady(cfg, S.supplies, S.structures, (phase) => { if (seq === S.runSeq) setStatus(() => t(phase === "ref" ? "status.ref" : "status.fba"), false, "busy"); });
    } else {
      setStatus(() => t("status.dyn", { p: 0, t: fmtTime(0) }), false, "busy");
      res = await S.sim.runDynamic(cfg, S.supplies, S.structures, dyn, (p, fr, frames, phase) => {
        if (seq !== S.runSeq) throw SUPERSEDED; // a newer run started: stop computing this one
        const pc = Math.round(100 * p); setProgress(p);
        if (phase === "ref") { setStatus(() => t("status.dynRef", { p: pc }), false, "busy"); return; }
        setStatus(() => t("status.dyn", { p: pc, t: fmtTime(fr.t) }), false, "busy");
        // show frames as they are computed
        S.result = { frames, pert, evList }; S.frameIdx = frames.length - 1;
        compare.attach();
        setupTimeline(); applyFrame();
        if (!S.sel) renderDetails();
      });
    }
    if (seq !== S.runSeq) return;
    res.pert = pert; res.dyn = dyn; res.evList = evList;
    S.result = res; S.stale = false;
    compare.attach();
    S.frameIdx = res.frames.length - 1;
    const last = res.frames[res.frames.length - 1];
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    // said, so nobody takes the speed of a stored example for the speed of a new problem
    const cached = RESULTS.stats.hits > hits0 && RESULTS.stats.misses === miss0 ? t("status.cached") : "";
    // a dynamic run that stops partway keeps its earlier frames: say where it stops rather than "no solution"
    const okUntil = res.frames.length > 2 && last.status !== "optimal" ? compare.lastOk(res.frames) : -1;
    if (okUntil >= 1) setStatus(() => t("status.dynStop", { t: fmtTime(last.t), last: fmtTime(res.frames[okUntil].t), why: statusWhy(last.status) }), true);
    else if (last.status !== "optimal") setStatus(() => t("status.nosol", { why: statusWhy(last.status) }), true);
    else setStatus(() => t("status.done", { mode: mode === "steady" ? t("status.steady") : t("status.dynamic", { n: res.solves }), s: secs }) + (last.converged === false ? t("status.notconv") : "") + (res.frames.some((f) => f.relaxed) ? t("status.relaxed") : "") + cached, false, "done");
    setupTimeline();
    if (S.view?.kind === "focus" && S.view.center?.type === "pathquery" && PQ.fromBase >= 0 && PQ.toBase >= 0) runPathQuery(true);
    else if (S.view?.kind === "focus" && S.view.center?.type === "reroute") runReroute(true);
    else { applyFrame(); applyGhosts(true); renderDetails(); }
    if (mode === "dynamic" && res.frames.length > 1) {
      S.frameIdx = 0; $("timeSlider").value = 0; applyFrame(); startPlay();
    } else if (S.poolMode !== "none" && last.status === "optimal") {
      schedulePoolPred();
    }
  } catch (err) {
    if (err === SUPERSEDED) return;
    if (seq === S.runSeq) setStatus(() => t("status.error", { msg: err.message }), true);
    console.error(err);
  } finally {
    if (seq === S.runSeq) setRunning(false);
  }
}

let autoTimer = null;
function changed() {
  S.stale = true;
  if (S.shown) { S.shown = null; compare.render(); } // what is on screen is no longer that scenario
  if (S.model) measuredFlags();
  refreshCascade();
  refreshSidebarBadges();
  clearTimeout(autoTimer);
  if (S.auto[S.mode]) autoTimer = setTimeout(run, S.mode === "steady" ? 700 : 1500);
  else { setStatus(() => t("status.changed")); $("runBtn").classList.add("pending"); }
}

/** Automatic re-run after each change, remembered separately for the two modes. */
function renderAuto() {
  const on = !!S.auto[S.mode], b = $("autoBtn");
  b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
}
function toggleAuto() {
  S.auto[S.mode] = !S.auto[S.mode];
  try { localStorage.setItem("metflux.auto", JSON.stringify(S.auto)); } catch { /* ignore */ }
  renderAuto();
  if (S.auto[S.mode] && S.stale) run();
}

// ------------------------------------------------------------------ theme ----
function setTheme(name, redraw = true) {
  if (name === "light") document.documentElement.dataset.theme = "light"; else delete document.documentElement.dataset.theme;
  setMapTheme(name);
  applyLook(loadLook()); // surfaces depend on the theme; the map scales are re-applied on top of it
  const b = $("themeBtn");
  b.setAttribute("aria-checked", String(name !== "light")); // the switch reads "dark mode: on"
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = name === "light" ? "#f3efe6" : "#000000";
  try { localStorage.setItem("metflux.theme", name); } catch { /* ignore */ }
  if (!redraw || !S.model) return;
  S.scenes = {}; // the cell backdrop carries its compartment colours
  if (S.view.kind === "global") map.setScene(globalScene(), true);
  applyFrame(); renderDetails();
}

async function clearAppCache() {
  const keys = [];
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("metflux.")) {
        keys.push(k);
        bytes += (k.length + (localStorage.getItem(k)?.length || 0)) * 2;
      }
    }
  } catch { /* storage unavailable */ }
  const kb = bytes < 10240 ? (bytes / 1024).toFixed(1) : String(Math.round(bytes / 1024));
  const msg = keys.length ? t("h.clearCacheConfirm", { n: keys.length, kb }) : t("h.clearCacheConfirmEmpty");
  if (!confirm(msg)) return;
  try { for (const k of keys) localStorage.removeItem(k); } catch { /* ignore */ }
  try {
    const skeys = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("metflux.")) skeys.push(k);
    }
    for (const k of skeys) sessionStorage.removeItem(k);
  } catch { /* ignore */ }
  try {
    if ("caches" in window && caches?.keys) {
      const clear = caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k))));
      await Promise.race([clear, new Promise((r) => setTimeout(r, 400))]);
    }
  } catch { /* ignore */ }
  if (location.search || location.hash) location.replace(location.href.split(/[?#]/)[0]);
  else location.reload();
}

function poolPredValid() {
  const w = S.poolPred;
  if (!w || !w.res || w.result !== S.result || w.frameIdx !== S.frameIdx || w.compare !== S.compare) return null;
  const p = w.res;
  if (p.mode === "none") return null;
  if (p.combined?.length || p.moma?.rows?.length || p.moma?.byMet?.length || p.mdfDiff?.length || p.mdf?.rows?.length || p.mdf?.byBase?.length) return p;
  return null;
}

function currentThermoCoh(f) {
  if (!MTB.result || !S.model) return null;
  if (f?.v && S.base?.thermo?.rxns) {
    if (MTB.result._thCohV !== f.v) {
      MTB.result.thermoCoh = MTB.result.mode === "abs"
        ? absoluteThermoCoherence(S.model, MTB.net, MTB.result.concMmByBase, f.v, S.base.thermo)
        : thermoFluxCoherence(S.model, MTB.net, MTB.result.fcByBase, f.v, S.base.thermo);
      MTB.result._thCohV = f.v;
    }
  }
  return MTB.result.thermoCoh?.rows?.length ? MTB.result.thermoCoh : null;
}

function currentRnaPools(f) {
  if (!REG.rnaSummary || !S.model) return null;
  const key = `${REG.rnaSummary === REG._rpSrc ? "1" : "0"}:${f?.v ? S.runSeq : 0}`;
  if (REG._rpCache && REG._rpKey === key) return REG._rpCache;
  const pred = predictTestableMetabolites(S.model, S.index, REG.rnaSummary, { v: f?.v, regResult: REG.result, exchanges: S.sim?.exchanges, limit: 80 });
  REG._rpSrc = REG.rnaSummary; REG._rpKey = key; REG._rpCache = pred;
  return pred;
}

function layerAvailability(f) {
  const poolsOk = !!poolPredValid();
  const dgOk = !!S.flowData?.hasDG;
  const flexOk = !!(S.flex && S.flex.result === S.result && S.flex.frameIdx === S.frameIdx);
  const mtbOk = !!MTB.result;
  const rnaOk = !!REG.rnaSummary;
  const multiOk = mtbOk && MTB.result.mode !== "abs" && rnaOk;
  const thOk = !!(mtbOk && dgOk && currentThermoCoh(f));
  return {
    flux: true, pools: poolsOk, dg: dgOk, flex: flexOk,
    mtb: mtbOk, rna: rnaOk, rnaPools: rnaOk, multiomics: multiOk, thermoCoh: thOk, coexpr: cxReady(),
  };
}

function syncLayerSel(f) {
  const avail = layerAvailability(f);
  if (!avail[S.layer]) S.layer = "flux";
  const sel = $("layerSel");
  if (sel) {
    for (const l of MAP_LAYERS) {
      const opt = sel.querySelector(`option[value="${l.id}"]`);
      if (!opt) continue;
      opt.disabled = !avail[l.id];
      const base = t("layer." + l.id);
      const need = l.id === "coexpr" && CX.busy ? t("layer.coexprBusy", { p: Math.round(100 * CX.prog) })
        : l.id === "coexpr" && CX.err ? t("layer.coexprErr") : t("layer.need." + l.id);
      opt.textContent = avail[l.id] ? base : `${base} (${need})`;
    }
    sel.value = S.layer;
  }
  const bar = $("mapFocusBar");
  if (bar) bar.classList.toggle("lens-on", S.layer !== "flux");
  // Keep legacy sidebar checkboxes in sync with the unified map layer selector
  MTB.overlay = S.layer === "mtb" || S.layer === "multiomics";
  REG.overlay = S.layer === "rna" || S.layer === "multiomics";
  if ($("mtbOverlay")) $("mtbOverlay").checked = MTB.overlay;
  if ($("regShowMap")) $("regShowMap").checked = REG.overlay;
  return avail;
}

function setLayer(id) {
  const f = frame(), avail = layerAvailability(f);
  const next = avail[id] ? id : "flux";
  S.layer = next;
  applyFrame();
  renderDetails();
}

function layerBtnHtml(id) {
  const on = S.layer === id;
  return `<button type="button" class="map-view-btn${on ? " on" : ""}" data-setlayer="${id}" title="${esc(t(on ? "layer.backFlux" : "layer.showOnMap"))}">${on ? "✓ " + esc(t("layer.onMap")) : "◎ " + esc(t("layer.showOnMap"))}</button>`;
}

function applyFrame() {
  if (S.model && S.view?.kind === "global" && isAxisView()) {
    const sc = globalScene();
    if (sc !== map.scene) map.setScene(sc, true);
  }
  const f = frame();
  const avail = syncLayerSel(f);
  const L = S.layer;
  // the filter options follow what the current result can answer
  const fs = $("filterSel");
  fs.querySelector('[value="label"]').disabled = !f?.metE;
  fs.querySelector('[value="delta"]').disabled = !f?.ref;
  fs.querySelector('[value="rev"]').disabled = !f?.ref;
  fs.querySelector('[value="dlabel"]').disabled = !canDlabel(f);
  const filt = activeFilter(f);
  fs.value = filt;
  const view = cmpView(f), mf = view === "a" ? aFrame(f) : f; // mf: the frame drawn on the map
  renderCmpViews(f);
  const mode = filt === "dlabel" ? "dlabel" : view === "ab" ? "change" : mf?.metE ? "tracer" : "flux";
  const mask = filt === "all" ? null : frameMask(f, filt);

  // Build active layer payload (zero solver cost: reads already-computed analysis results)
  const G = groups(), extC = S.index?.roleComp?.ext || "e";
  const LD = {};
  if (L === "pools" && avail.pools) LD.pools = buildPoolLayerData(S.model, G, poolPredValid(), extC, f?.v || null, f?.ref?.v || null);
  if (L === "rnaPools" && avail.rnaPools) LD.rnaPools = buildRnaPoolsLayerData(S.model, G, currentRnaPools(mf), extC);
  if (L === "thermoCoh" && avail.thermoCoh) LD.thermo = buildThermoCohLayerData(S.model, G, currentThermoCoh(mf));
  if (L === "coexpr" && avail.coexpr) LD.coexpr = buildCoexprLayerData(S.model, G, CX.rows);
  const mtbSub = (L === "mtb" || L === "multiomics") ? mtbMapData("sub", true) : null;
  const mtbGlob = (L === "mtb" || L === "multiomics") ? mtbMapData("global", true) : null;
  const rnaSub = (L === "rna" || L === "multiomics") ? rnaMapData("sub", true) : null;
  const rnaGlob = (L === "rna" || L === "multiomics") ? rnaMapData("global", true) : null;
  if (L === "multiomics" && mtbSub && rnaSub) {
    const sc = compareRnaMetabolitePredictions(currentRnaPools(mf), MTB.result.fcByBase, MTB.result.qByBase);
    LD.multi = buildMultiomicsLayerData(S.model, G, mtbSub, mtbGlob, rnaSub, rnaGlob, sc, extC);
  }
  S.layerData = LD;

  const flexActive = view !== "a" && S.flex && S.flex.result === S.result && S.flex.frameIdx === S.frameIdx;
  if (S.view.kind === "sub" || S.view.kind === "focus") {
    const pertA = f?.ref?.scen ? f.ref.scen.result.pert : null; // what A itself had knocked out (nothing for the unperturbed reference)
    const supplied = new Set();
    for (const it of S.supplies) if (it.unlimited || it.conc > 0) supplied.add(it.met);
    map.setData(f ? {
      layer: L,
      v: mf.v, turnover: frameTurnover(mf), metE: mf.metE, uncertain: view === "a" ? null : f.uncertain,
      mode, mask, ref: f.ref?.v, refE: f.ref?.metE, refTurnover: view === "ab" ? refTurnover(f) : null,
      perturb: view === "a" ? pertA : S.result.pert,
      dG: L === "dg" ? S.flowData.dG : null,
      blocked: S.ctxBlock ? (S.ctxBlockSet ??= new Set(S.ctxBlock)) : null,
      supplied, qflux: view === "ab" && L === "flux" ? null : cofactorRxnFlux(mf, S.quantity),
      flex: flexActive ? S.flex.map : null,
      mtb: mtbSub, rna: rnaSub,
      poolsSub: LD.pools?.sub || null,
      rnaPoolsSub: LD.rnaPools?.sub || null,
      multiSub: LD.multi?.sub || null,
      thermoSub: LD.thermo?.sub || null,
      coexSub: LD.coexpr?.sub || null,
    } : {});
  } else if (S.view.kind === "global") {
    let gHas = null;
    if (mask) {
      gHas = new Uint8Array(G.n);
      for (let j = 0; j < mask.rxn.length; j++) if (mask.rxn[j] && G.groupOf[j] >= 0) gHas[G.groupOf[j]] = 1;
    }
    let fl = f ? frameFlows(mf, L === "dg" ? "dg" : S.quantity) : null;
    if (f && L === "flux" && mode === "dlabel") { // group colour: change of the flux-weighted label against the compared scenario
      const cache = f.flowsBy, k = "ref:" + G.key;
      const D = S.flowData, refFl = cache[k] || (cache[k] = S.index.groupFlows(f.ref.v, f.ref.metE || new Float32Array(S.model.mets.length), G, null, { w: D.zeroW || (D.zeroW = new Float32Array(S.model.mets.length)), skipBase: D.noSkip }));
      fl = { ...fl, gD: Float32Array.from(fl.gE, (e, g) => Math.max(-1, Math.min(1, 3 * ((f.metE ? e : 0) - refFl.gE[g])))) };
    }
    map.setData(f ? {
      ...fl, layer: L, mode, gHas, minE: filt === "label" ? 0.005 : 0,
      energy: L === "dg" && fl.energy ? fl.energy.g : null,
      mtbGlobal: mtbGlob, rnaGlobal: rnaGlob,
      poolsGlobal: LD.pools?.global || null,
      rnaPoolsGlobal: LD.rnaPools?.global || null,
      multiGlobal: LD.multi?.global || null,
      thermoGlobal: LD.thermo?.global || null,
      coexGlobal: LD.coexpr?.global || null,
      flexGlobal: flexActive ? { ss: S.flex.ss } : null,
    } : {});
  } else renderListView(mask);
  $("emptyNote").hidden = !(mask && S.view.kind !== "list" && map.visibleCount() === 0);
  renderLegend(mode, view);
  if (S.result && S.result.frames.length > 1 && f) $("timeLabel").textContent = fmtTime(f.t);
  tplot?.cursor();
}

function setupTimeline() {
  const n = S.result ? S.result.frames.length : 0;
  $("timeline").hidden = n <= 1;
  const sl = $("timeSlider");
  sl.max = Math.max(0, n - 1); sl.value = S.frameIdx;
  tplot?.render();
}
function startPlay() {
  stopPlay();
  $("playBtn").textContent = "❚❚";
  S.playing = setInterval(() => {
    if (S.frameIdx >= S.result.frames.length - 1) { stopPlay(); return; }
    S.frameIdx++; $("timeSlider").value = S.frameIdx; applyFrame(); renderDetails();
  }, 420);
}
function stopPlay() { if (S.playing) clearInterval(S.playing); S.playing = null; $("playBtn").textContent = "▶"; }

/** Legend of the A → B view: one line per visual channel, each with its own sample. */
function changeLegend(sub) {
  const nm = cmpNames(frame()), ramp = [-1, -0.33, 0, 0.33, 1].map((x) => deltaColor(x));
  const sw = (svg, txt) => `<div class="chl"><svg width="34" height="14" aria-hidden="true">${svg}</svg><span>${txt}</span></div>`;
  const line = (col, w, dash = "") => `<line x1="2" y1="7" x2="32" y2="7" stroke="${col}" stroke-width="${w}" stroke-linecap="${dash ? "butt" : "round"}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  const sq = (fill, stroke = "none") => `<rect x="12" y="2" width="10" height="10" transform="rotate(45 17 7)" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
  let h = `<div class="chhead">${t("legend.chTitle", { a: esc(nm.a), b: esc(nm.b) })}</div>`;
  h += `<div class="chsec"><b>${t("legend.chColour")}</b> ${t("legend.chColourHint")}</div>`;
  h += `<div class="ramp" style="background:linear-gradient(90deg,${ramp.join(",")})"></div><div class="scale"><span>÷8</span><span>÷2</span><span>${t("legend.same")}</span><span>×2</span><span>×8</span></div>`;
  if (!sub) return h + `<div class="chsec">${t("legend.chGlobal")}</div>`;
  h += `<div class="chsec"><b>${t("legend.chWidth")}</b> ${t("legend.chWidthHint")}</div>`;
  h += sw(`<line x1="2" y1="7" x2="12" y2="7" stroke="${deltaColor(0.5)}" stroke-width="1.5" stroke-linecap="round"/><line x1="19" y1="7" x2="31" y2="7" stroke="${deltaColor(0.5)}" stroke-width="5.5" stroke-linecap="round"/>`, t("legend.chWidthSample"));
  h += `<div class="chsec"><b>${t("legend.chMarks")}</b></div>`;
  h += sw(line(deltaColor(0.2), 3, "6 3.5") + `<circle cx="17" cy="7" r="5.2" fill="none" stroke="${revColor()}" stroke-width="1.8"/>`, `<b style="color:${revColor()}">⇄</b> ${t("legend.chRev")}`);
  h += sw(sq(deltaColor(1)) + `<circle cx="17" cy="7" r="6.3" fill="none" stroke="${deltaColor(1)}" stroke-width="1.5"/>`, t("legend.chOn", { b: esc(nm.b) }));
  h += sw(sq("var(--panel)", deltaColor(-1)), t("legend.chOff", { a: esc(nm.a) }));
  h += sw(line(deltaColor(0), 1), t("legend.chSame"));
  h += `<div class="chnote">${t("legend.chEps", { eps: FLUX_EPS })}</div>`;
  return h;
}

function renderLegend(mode, view = "b") {
  const sub = S.view.kind === "sub" || S.view.kind === "focus";
  const comps = sub ? [...new Set(map.scene.nodes.filter((n) => n.type === 0).map((n) => n.comp))] : [];
  const ramp = (colors, labels) => `<div class="ramp" style="background:linear-gradient(90deg,${colors.join(",")})"></div><div class="scale">${labels.map((l) => `<span>${l}</span>`).join("")}</div>`;
  const ns = nodeStyle();
  const dot = (c) => nodeShapeSvg(sub ? ns.metShape : "circle", c, "none", 14);
  const ring = (c, dash = "") => `<svg width="16" height="12" aria-hidden="true"><circle cx="8" cy="6" r="4.6" fill="none" stroke="${c}" stroke-width="2"${dash ? ` stroke-dasharray="${dash}"` : ""}/></svg>`;
  const dia = (c, stroke = "") => nodeShapeSvg(ns.rxnShape, c, stroke || "none", 14);
  const q = S.quantity, L = S.layer, lc = layerColors();
  let h = "";

  if (L === "dg") {
    h += `<div><b style="color:var(--text)">${t("layer.dg")}</b>${t(!sub ? "legend.dgScale" : "legend.scale")}</div>`;
    h += `<div style="margin-top:6px">${t(sub ? "legend.dgSub" : "legend.dgGlobal")}</div>${ramp([-1, -0.4, 0, 0.5, 1].map((x) => energyColor(x)), sub ? ["+40", "0", "−40 kJ/mol"] : [t("legend.dgUp"), t("legend.dgDown")])}`;
    h += `<div><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${energyColor(NaN)};margin-right:4px"></i>${t("legend.dgUnknown")}</div>`;
    if (!S.flowData.hasDG) h += `<div class="err">${t("legend.dgMissing")}</div>`;
  } else if (L === "pools") {
    const isDiff = !!S.layerData?.pools?.hasRef;
    h += `<div><b style="color:var(--text)">${t("layer.pools")}</b></div>`;
    h += ramp([-1, -0.4, 0, 0.4, 1].map((x) => deltaColor(x)), isDiff ? [t("pool.depl"), t("legend.same"), t("pool.accum")] : [t("pool.low"), "0.1 mM", t("pool.high")]);
    h += `<div class="chl"><svg width="16" height="12" aria-hidden="true"><circle cx="8" cy="6" r="3.4" fill="${deltaColor(0.8)}"/><circle cx="8" cy="6" r="5.4" fill="none" stroke="${deltaColor(0.8)}" stroke-width="1.4"/></svg><span>${t("layer.leg.poolsConsensus")}</span></div>`;
    h += `<div class="chl">${ring(lc.warn, "2.8 2")}<span>${t("layer.leg.poolsMixed")}</span></div>`;
    h += `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else if (L === "rnaPools") {
    h += `<div><b style="color:var(--text)">${t("layer.rnaPools")}</b></div>`;
    h += ramp([-1, -0.4, 0, 0.4, 1].map((x) => deltaColor(x)), [t("rna.testDownShort"), "0", t("rna.testUpShort")]);
    h += `<div class="chl">${ring(lc.warn)}<span>${t("layer.leg.rnaPinch")}</span></div>`;
    if (sub) h += `<div class="chl">${ring(lc.ok, "2.8 2")}<span>${t("layer.leg.rnaMedium")}</span></div>`;
    h += `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else if (L === "mtb" && MTB.result) {
    const isAbs = MTB.result.mode === "abs";
    h += `<div><b style="color:var(--text)">${t(isAbs ? "mtb.absLegendTitle" : "mtb.legendTitle")}</b></div>`
      + ramp([-1, -0.5, 0, 0.5, 1].map((x) => deltaColor(x)), isAbs ? ["1 µM", "10 µM", "0.1 mM", "1 mM", "10 mM"] : ["÷4 (−2)", "÷2", "0", "×2", "×4 (+2)"])
      + `<div class="chl"><svg width="16" height="12" aria-hidden="true"><circle cx="8" cy="6" r="4.5" fill="var(--panel2)" stroke="var(--muted)" stroke-width="1.2" stroke-dasharray="2.5 2"/></svg><span>${t("mtb.legendUnmeas")}</span></div>`
      + (sub ? `<div class="chl"><svg width="16" height="12" aria-hidden="true"><rect x="4.5" y="2.5" width="7" height="7" transform="rotate(45 8 6)" fill="var(--panel)" stroke="var(--muted)" stroke-width="1.2" stroke-dasharray="2.2 1.8"/></svg><span>${t("mtb.legendUnobs")}</span></div>` : "")
      + `<div class="chl">${ring(lc.warn)}<span>${t(isAbs ? "mtb.absLegendTop" : "mtb.legendTop")}</span></div>`
      + `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else if (L === "rna" && REG.rnaSummary) {
    h += `<div><b style="color:var(--text)">${t("rna.legendTitle")}</b></div>`
      + ramp([-1, -0.5, 0, 0.5, 1].map((x) => deltaColor(x)), ["÷4 (−2)", "÷2", "0", "×2", "×4 (+2)"])
      + `<div class="chl">${dia(deltaColor(0.7), "var(--text)")}<span>${t(sub ? "rna.legendRxn" : "rna.legendPath")}</span></div>`
      + (sub && REG.rnaSummary.isoSwitches.length ? `<div class="chl">${ring(lc.rev, "2.8 2")}<span>${t("rna.legendIso")}</span></div>` : "")
      + `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else if (L === "multiomics" && MTB.result && REG.rnaSummary) {
    h += `<div><b style="color:var(--text)">${t("layer.multiomics")}</b></div>`
      + ramp([-1, -0.5, 0, 0.5, 1].map((x) => deltaColor(x)), ["÷4 (−2)", "0", "×4 (+2)"])
      + `<div class="chl">${dot(deltaColor(0.7))}<span>${t(sub ? "layer.leg.moMet" : "layer.leg.moGlobalFill")}</span></div>`
      + `<div class="chl">${sub ? dia(deltaColor(0.7), "var(--text)") : ring(deltaColor(0.7))}<span>${t(sub ? "rna.legendRxn" : "rna.legendRing")}</span></div>`
      + `<div class="chl">${ring(lc.ok)}<span>${t("rna.sc.confirmed")}</span></div>`
      + `<div class="chl">${ring(lc.rev)}<span>${t("layer.leg.moContra")}</span></div>`
      + (sub ? `<div class="chl">${ring(lc.warn, "2.8 2")}<span>${t("rna.sc.buffered")}</span></div>` : "")
      + `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else if (L === "thermoCoh") {
    h += `<div><b style="color:var(--text)">${t("layer.thermoCoh")}</b></div>`
      + `<div class="chl">${sub ? dia(lc.ok) : dot(lc.ok)}<span>${t("mtb.thermo.supports")}</span></div>`
      + `<div class="chl">${sub ? dia(lc.warn) : dot(lc.warn)}<span>${t("mtb.thermo.opposes")}</span></div>`
      + `<div class="chl">${sub ? dia(lc.bad) : dot(lc.bad)}<span><b style="color:${lc.bad}">⇄</b> ${t("mtb.thermo.reversalRisk")}</span></div>`
      + `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else if (L === "coexpr" && CX.rows) {
    const c = S.layerData?.coexpr?.counts;
    h += `<div><b style="color:var(--text)">${t("layer.coexpr")}</b></div>`
      + ramp([-1, -0.5, 0, 0.5, 1].map((x) => deltaColor(x)), ["z −4", "0", "+4"])
      + `<div class="chl">${sub ? dia(deltaColor(0.7), "var(--text)") : ring("var(--text)")}<span>${t("cx.legSig")}${c ? ` (${c.nSig})` : ""}</span></div>`
      + `<div class="chl">${ring(lc.rev, "2.8 2")}<span>${t("cx.legDisc")}${c ? ` (${c.nDisc})` : ""}</span></div>`
      + `<div class="chnote">${t("cx.legNote")}</div>`;
  } else if (L === "flex" && S.flex) {
    h += `<div><b style="color:var(--text)">${t("layer.flex")}</b> (${Math.round(S.flex.frac * 100)} %)</div>`
      + `<div class="chl">${dia(lc.flexFix)}<span>${t("flex.c.fixed")}</span></div>`
      + `<div class="chl">${dia(lc.flexReq)}<span>${t("flex.c.required")}</span></div>`
      + `<div class="chl">${dia(lc.flexOpt)}<span>${t("flex.c.optional")}</span></div>`
      + `<div class="chl">${dia(lc.flexLoop)}<span>${t("flex.c.loop")}</span></div>`
      + `<div class="chnote">${t("layer.leg.skel")}</div>`;
  } else {
    // Default "flux" view
    h += `<div><b style="color:var(--text)">${t(sub ? "legend.rxnflux" : "legend.q." + q)}</b>${t("legend.scale")}</div>`;
    if (!sub) h += `<div>${t("legend.unit." + q)}</div>`;
    if (sub && (COFACTOR_Q[q] || q === "redox")) h += `<div>${t("legend.qSubCof", { q: esc(t("qty." + q)) })}</div>`;
    else if (sub && q !== "carbon") h += `<div>${t("legend.qSubOnly")}</div>`;
    if (mode === "tracer") h += `<div style="margin-top:6px">${t("legend.enrich")}</div>${ramp([0, 0.05, 0.2, 0.5, 1].map((x) => enrichColor(x)), ["0 %", "5", "20", "50", "100 %"])}<div>${t("legend.uncertain")}</div>`;
    if (mode === "dlabel") h += `<div style="margin-top:6px">${t("legend.dlabel", { name: esc(frame()?.ref?.scen?.name || ""), cur: esc(compare.shownName()) })}</div>${ramp([-1, -0.3, 0, 0.3, 1].map((x) => deltaColor(x)), [t("legend.lessLabel"), t("legend.same"), t("legend.moreLabel")])}`;
    if (mode === "change") h += `<div class="chleg">${changeLegend(sub)}</div>`;
    if (view === "a") h += `<div class="chnote">${t("legend.viewA", { a: esc(cmpNames(frame()).a), b: esc(cmpNames(frame()).b) })}</div>`;
    if (sub && S.flex && S.flex.result === S.result && S.view.ss === S.flex.ss) h += `<div style="margin-top:4px">${t("flex.legend", { frac: Math.round(S.flex.frac * 100) })}<br>${["fixed", "required", "optional", "loop"].map((c) => `<span class="fx-dot fx-${c}"></span>${t("flex.c." + c)}`).join(" ")}</div>`;
  }

  if (REG.markedTf) {
    const rc = regColors();
    const st = REG.markedStatic;
    h += `<div style="margin-top:6px"><b style="color:var(--text)">${t("legend.regTitle", { tf: esc(REG.markedTf) })}</b></div>`
      + `<div class="chl">${ring(rc.up)}${t(st ? "legend.regActivates" : "legend.regUp")}</div>`
      + `<div class="chl">${ring(rc.down)}${t(st ? "legend.regRepresses" : "legend.regDown")}</div>`
      + `<div class="chl">${ring(rc.mixed)}${t(st ? "legend.regBoth" : "legend.regMixed")}</div>`
      + (st ? `<div class="chnote">${t("legend.regStaticNote")}</div>` : "");
  }
  if (sub && S.result?.pert?.size) h += `<div>${t("legend.pert")}</div>`;
  if (sub && map.scene.ghostBase) h += `<div style="margin-top:4px">${t("legend.ghost")}</div>`;
  if (S.view.kind === "focus") h += `<div style="margin-top:4px">${t("legend.focus")}</div>`;
  if (sub && S.ctxBlock?.length && L === "flux") h += `<div><svg width="26" height="10" style="vertical-align:middle;margin-right:4px"><line x1="1" y1="5" x2="25" y2="5" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 3"/></svg>${t(S.context.mode === "penalty" ? "legend.ctxPenal" : "legend.ctxBlocked", { ctx: esc(currentContext()?.name || "") })}</div>`;
  if (comps.length) h += `<div class="comps">${comps.map((c) => `<span><i style="border-color:${compColor(c)}"></i>${esc(compName(c))}</span>`).join("")}</div>`;
  h += `<div style="margin-top:4px">${sub ? t("legend.subHint") : t("legend.globalHint") + (map.scene.cell ? "<br>" + t("legend.cellHint") : "")}</div>`;
  if (map.scene.bowtie) h += `<div>${t("legend.bowtieHint")}</div>`;
  else if (map.scene.doubleAxis) h += `<div>${t("legend.doubleHint")}</div>`;
  else if (map.scene.guides) h += `<div>${t(sub ? "legend.cascadeSub" : "legend.cascadeHint")}</div>`;
  $("legend").innerHTML = h;
}

// ------------------------------------------------------------------ media ----
// Built-in media have plain ids ("plasmax"); media saved by the user are "user:<name>" and live in localStorage.
const USER = "user:";
function userMedia() {
  try { const o = JSON.parse(localStorage.getItem("metflux.media") || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; }
}
const mediumExists = (id) => (id.startsWith(USER) ? Array.isArray(userMedia()[id.slice(USER.length)]) : MEDIA.some((m) => m.id === id));
// Medium and measured set are remembered per model. A model with its own defaults in data/models.json (the
// organisms other than human and mouse) starts from them; human and mouse also read the older key they shared.
const modelDefaults = () => S.models?.find((m) => m.slug === S.slug)?.defaults || {};
const isMicrobe = () => modelDefaults().kind === "microbe";
function storedPref(k) {
  try { return localStorage.getItem(`metflux.${k}.${S.slug}`) ?? (modelDefaults()[k] ? null : localStorage.getItem("metflux." + k)); } catch { return null; }
}
function savePref(k, v) { try { localStorage.setItem(`metflux.${k}.${S.slug}`, v); } catch { /* ignore */ } }
function storedMediumId() {
  const id = storedPref("medium");
  return id && mediumExists(id) ? id : modelDefaults().medium || "default";
}
const mediumName = (id) => (id.startsWith(USER) ? id.slice(USER.length) : t("medium.name." + id));

/** Replace the medium, keeping the isotope labels of metabolites present in both. */
function loadMedium(id, rerun = true) {
  if (!mediumExists(id)) id = "default";
  const items = id.startsWith(USER) ? importMedium(S.model, userMedia()[id.slice(USER.length)]) : presetMedium(S.model, id);
  const old = new Map(S.supplies.map((it) => [it.met, it]));
  S.supplies = items.map((it) => { const o = old.get(it.met); return { ...it, label: o?.label ?? null, fraction: o?.fraction ?? 1 }; });
  S.mediumId = id;
  savePref("medium", id);
  renderMediumSel(); renderSupplies();
  if (rerun) changed();
}

function compatibleMediaGroups() {
  const cur = mediaGroupForSlug(S.slug);
  if (isMicrobe()) return [cur];
  const animalGroups = ["mammals", "zebrafish", "fruitfly", "worm"];
  return [cur, ...animalGroups.filter((g) => g !== cur)];
}

function renderMediumSel() {
  const sel = $("mediumSel");
  sel.textContent = "";
  const group = (label, ids) => {
    if (!ids.length) return;
    const g = document.createElement("optgroup"); g.label = label;
    for (const id of ids) g.appendChild(new Option(mediumName(id), id));
    sel.appendChild(g);
  };
  for (const grp of compatibleMediaGroups()) {
    group(t("medium.group." + grp), MEDIA.filter((m) => m.group === grp).map((m) => m.id));
  }
  group(t("medium.saved"), Object.keys(userMedia()).sort((a, b) => a.localeCompare(b)).map((n) => USER + n));
  sel.value = S.mediumId;
  const mine = S.mediumId.startsWith(USER);
  $("deleteMedium").hidden = !mine;
  $("mediumNote").innerHTML = t(mine ? "medium.note.user" : "medium.note." + S.mediumId);
  renderEvents(); // medium-change events list the same media
}

function saveMedium() {
  const mine = S.mediumId.startsWith(USER);
  const asked = prompt(t("medium.savePrompt"), mine ? mediumName(S.mediumId) : t("medium.copyOf", { name: mediumName(S.mediumId) }));
  const name = (asked || "").trim().slice(0, 60);
  if (!name) return;
  const all = userMedia();
  if (name in all && USER + name !== S.mediumId && !confirm(t("medium.overwrite", { name }))) return;
  all[name] = exportMedium(S.model, S.supplies);
  try { localStorage.setItem("metflux.media", JSON.stringify(all)); } catch { alert(t("medium.storageError")); return; }
  for (const it of S.supplies) it.conc0 = it.conc;
  S.mediumId = USER + name;
  savePref("medium", S.mediumId);
  renderMediumSel(); renderSupplies();
}

function deleteMedium() {
  if (!S.mediumId.startsWith(USER)) return;
  const name = S.mediumId.slice(USER.length);
  if (!confirm(t("medium.deleteConfirm", { name }))) return;
  const all = userMedia();
  delete all[name];
  try { localStorage.setItem("metflux.media", JSON.stringify(all)); } catch { /* ignore */ }
  loadMedium("default");
}

// ------------------------------------------------------- collapsible panel ----
function setFold(sec, folded, save = false) {
  if (!sec) return;
  sec.classList.toggle("folded", folded);
  sec.querySelector("h2")?.setAttribute("aria-expanded", String(!folded));
  if (save) {
    const openIds = [...document.querySelectorAll("section.fold:not(.folded)")].map((x) => x.id);
    try { localStorage.setItem("metflux.openFolds", JSON.stringify(openIds)); } catch { /* ignore */ }
  }
}

function bindFolds() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem("metflux.openFolds") || "null"); } catch { /* storage unavailable */ }
  const openSet = Array.isArray(saved) ? new Set(saved) : null;
  document.querySelectorAll("section.fold").forEach((sec) => {
    const h = sec.querySelector("h2");
    const toggle = () => setFold(sec, !sec.classList.contains("folded"), true);
    h.tabIndex = 0; h.setAttribute("role", "button"); h.dataset.i18nTitle = "h.fold";
    // Simulate / Compare / Interpret sections start collapsed by default; user-opened sections are remembered.
    setFold(sec, openSet ? !openSet.has(sec.id) : sec.hasAttribute("data-task"));
    h.addEventListener("click", (ev) => { if (!ev.target.closest("button")) toggle(); });
    h.addEventListener("keydown", (ev) => { if (ev.target === h && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); toggle(); } });
  });
}

// ------------------------------------------------------- cell-type context ----
// Genes not detected in a cell line, cell type or tissue are switched off (js/core/contexts.js).
const ctxLabels = {
  group: (c) => t("ctx.group." + c.group),
  badge: (c) => t("ctx.badge." + c.group),
  badgeClass: (c) => ctxBadgeClass(c.group),
  sub: (c) => {
    const i = c.info || {};
    if (c.id === "nci60") return t("ctx.nci60Sub", { n: (i.lines || []).length });
    if (c.group === "user") return [t("ctx.src.user"), i.file].filter(Boolean).join(" · ");
    return [i.genotype || i.disease || (c.group === "lineOther" ? i.category : ""), i.site, t("ctx.src." + c.src)].filter(Boolean).join(" · ");
  },
};
const currentContext = () => (S.context.id && S.ctxData ? S.ctxData.byId.get(S.context.id) || null : null);

function storedContext(slug) {
  try {
    const o = JSON.parse(localStorage.getItem("metflux.context." + slug) || "null");
    if (o && (o.id === null || S.ctxData?.byId.has(o.id))) return { id: o.id, mode: (["block", "complex", "penalty"].includes(o.mode) ? o.mode : "complex") };
  } catch { /* storage unavailable */ }
  return { id: null, mode: "complex" };
}

/** Reactions with no detected enzyme in the current context, on the current (possibly edited) model. */
function effectiveOffGenes(ctx) {
  if (!ctx || !S.base?.model?.genes) return new Set();
  const off = new Set(offGenes(ctx, S.base.model.genes));
  if (S.ctxRescuedRna?.size) {
    for (const g of off) if (S.ctxRescuedRna.has(g.toLowerCase())) off.delete(g);
  }
  return off;
}

function computeContextBlock() {
  const ctx = currentContext();
  S.ctxBlock = ctx && S.model ? blockedReactions(S.model, effectiveOffGenes(ctx), { complexes: S.context.mode === "complex" }) : null;
  S.ctxBlockSet = null;
}

function setContext(id, mode = "complex", rerun = true) {
  if (id !== S.context.id) S.ctxRescuedRna = new Set();
  S.context = { id: id && S.ctxData?.byId.has(id) ? id : null, mode: (["block", "complex", "penalty"].includes(mode) ? mode : "complex") };
  try { localStorage.setItem("metflux.context." + S.slug, JSON.stringify(S.context)); } catch { /* ignore */ }
  computeContextBlock();
  if (rerun) { renderContext(); renderDetails(); changed(); }
}

/** The off-gene set exactly as blockedReactions() sees it: rescues applied and, in "complexes by majority"
 *  mode, mitochondrial genes exempt. Used wherever the app has to explain a block truthfully. */
function ctxOffForRules(ctx) {
  const off = effectiveOffGenes(ctx);
  return S.context.mode === "complex" ? new Set([...off].filter((g) => !isMitoGene(g))) : off;
}

/** Why this reaction lost its enzyme in the current cell type: the failing alternatives of its GPR rule. */
function ctxWhyHtml(j, ctx, ruleOff) {
  const r = S.model.rxns[j];
  const head = t(S.context.mode === "penalty" ? "rxn.ctxWhyPenal" : "rxn.ctxWhyBlock", { ctx: esc(ctx.name) });
  const why = r.g ? gprBlockReason(r.g, ruleOff, { complexes: S.context.mode === "complex" }) : [];
  if (!why.length) return head;
  const items = why.map((w) => `<li>${formatGprHtml(w.branch, esc, ruleOff)}<span class="why-miss">${esc(t("rxn.ctxWhyMissing", { list: w.missing.join(", ") }))}</span></li>`).join("");
  const miss = [...new Set(why.flatMap((w) => w.missing))];
  const act = `<button type="button" class="link" data-ctxrescue="${esc(miss.join(","))}">${esc(t("rxn.ctxRescueThese", { n: miss.length }))}</button>`;
  return `${head}<ul class="rxn-why">${items}</ul><div class="rxn-why-acts">${act}</div>`;
}

/** Switch one gene (or a few) of the current cell type back on, or off again, leaving the rest of the context alone. */
function setGeneRescued(sym, on) {
  if (!S.ctxRescuedRna) S.ctxRescuedRna = new Set();
  const syms = (Array.isArray(sym) ? sym : [sym]).map((g) => String(g).toLowerCase()).filter(Boolean);
  if (!syms.length) return;
  for (const low of syms) { if (on) S.ctxRescuedRna.add(low); else S.ctxRescuedRna.delete(low); }
  computeContextBlock();
  renderContext();
  renderDetails();
  changed();
  if (REG.rnaMap) regRun();
}

/** Open the model editor on a reaction with its GPR rule ready to change (a model edit: it affects every scenario). */
function openGprEditor(rxnId) {
  const j = modelLookups(S.model).rxn.get(rxnId);
  if (j === undefined || S.model.rxns[j].removed) return;
  if (!S.editMode) $("editBtn")?.click();                       // the same path as the toolbar toggle
  const i = S.edits.findIndex((op) => op.op === "editRxn" && op.id === rxnId);
  editor.openRxnDialog(i >= 0 ? { op: S.edits[i], index: i, j } : { j });
  setTimeout(() => { const f = $("rxGpr"); if (f) { f.focus(); f.select?.(); } }, 60);
}

// The table of what the cell type switches off. It lives in a wide dialog rather than inline in the sidebar: six
// columns (the GPR rule, why it fails, the switch, the editor link) need about 780 px and the left panel is 318.
let ctxExploreApi = null;

/** The one line in the Cell type section that opens it. */
function renderCtxExplore() {
  const line = $("ctxExploreLine"), ctx = currentContext();
  const on = !!(ctx && S.ctxBlock);
  line.hidden = !on;
  if (!on) { ctxExploreApi = null; $("ctxExploreDialog")?.close(); return; }
  $("ctxExploreBtn").textContent = t("ctt.summary", { off: effectiveOffGenes(ctx).size, rx: S.ctxBlock.length, ctx: ctx.name });
  if ($("ctxExploreDialog")?.open) fillCtxExplore();
}

/** (Re)build the table. Keeps the tab, the filter and the scroll position: the switches below rebuild it. */
function fillCtxExplore() {
  const ctx = currentContext(), boxEl = $("ctxExploreBox");
  if (!ctx || !S.ctxBlock || !boxEl) return;
  const off = effectiveOffGenes(ctx), ruleOff = ctxOffForRules(ctx);
  $("ctxExploreTitle").textContent = t("ctt.summary", { off: off.size, rx: S.ctxBlock.length, ctx: ctx.name });
  const keep = { tab: ctxExploreApi?.tab(), q: ctxExploreApi?.query() || "", top: boxEl.scrollTop || 0 };
  ctxExploreApi = renderCtxTable(boxEl, S.model, off, S.ctxBlock, {
    name: ctx.name, tab: keep.tab, ruleOff, complexes: S.context.mode === "complex",
    onRxn: (j) => { $("ctxExploreDialog").close(); gotoReaction(j, true); },
    onGene: (sym) => { $("ctxExploreDialog").close(); resetTrail(); S.sel = { type: "gene", sym }; renderDetails(); },
    toggle: { title: t("ctt.keepOnTitle"), get: (sym) => !!S.ctxRescuedRna?.has(String(sym).toLowerCase()), set: setGeneRescued },
    act: { label: t("ctt.editGpr"), title: t("ctt.editGprTitle"), run: (id) => { $("ctxExploreDialog").close(); openGprEditor(id); } },
  });
  if (keep.q) ctxExploreApi.setQuery(keep.q);
  if (keep.top) boxEl.scrollTop = keep.top;
}

function openCtxExplore() {
  if (!currentContext() || !S.ctxBlock) return;
  ctxExploreApi = null;
  fillCtxExplore();
  $("ctxExploreDialog").showModal();
}

function renderContext() {
  renderCtxExplore();
  const sec = $("secContext");
  sec.hidden = !S.ctxData;
  if (!S.ctxData) return;
  $("ctxBrowse").href = `contexts.html?model=${encodeURIComponent(S.slug)}`;
  const ctx = currentContext();
  $("ctxMode").value = S.context.mode;
  $("clearContext").hidden = !ctx;
  const cur = $("ctxCurrent"), note = $("ctxNote");
  if (!ctx) {
    cur.innerHTML = `<div class="chip ctx-chip none">${esc(t("ctx.none"))}</div>`;
    note.innerHTML = t("ctx.noneNote", { lang: docsLang() });
    return;
  }
  const i = ctx.info || {}, genes = S.base.model.genes;
  const extra = [];
  if (i.cellosaurus) extra.push(`<a href="https://www.cellosaurus.org/${encodeURIComponent(i.cellosaurus)}" target="_blank" rel="noopener">Cellosaurus ${esc(i.cellosaurus)}</a>`);
  if (i.entity) extra.push(`<a href="https://www.bgee.org/search/anat-entities?search=${encodeURIComponent(i.entity)}" target="_blank" rel="noopener">${esc(i.entity)}</a>`);
  if (i.category && ctx.group !== "lineCancer" && ctx.group !== "lineOther") extra.push(esc(i.category));
  if (i.note) extra.push(esc(i.note));
  if (ctx.group === "user") extra.push(t("rna.chipInfo", { file: esc(i.file), matched: i.matched, total: S.base.model.genes.length, thr: i.thr }) + ` <button class="link" id="rnaDelete">${t("rna.delete")}</button>`);
  cur.innerHTML = `<div class="chip ctx-chip"><span class="badge b-${ctxBadgeClass(ctx.group)}">${esc(t("ctx.badge." + ctx.group))}</span> <b>${esc(ctx.name)}</b>
    <div class="sub">${esc(ctxLabels.sub(ctx))}${extra.length ? "<br>" + extra.join(" · ") : ""}</div></div>`;
  const off = offGenes(ctx, genes);
  const parts = [t("ctx.summary", { off: off.size, n: genes.length, rx: S.ctxBlock ? S.ctxBlock.length : 0 })];
  if (ctx.rescued.length) {
    const byTask = new Map();
    for (const [g, ti] of ctx.rescued) { const task = taskName(S.ctxData, ti); if (!byTask.has(task)) byTask.set(task, []); byTask.get(task).push(genes[g][1]); }
    parts.push(`<details class="ctx-rescued"><summary>${t("ctx.rescued", { n: ctx.rescued.length })}</summary><ul>${[...byTask].map(([task, gs]) => `<li><b>${esc(gs.join(", "))}</b> ← ${esc(task)}</li>`).join("")}</ul></details>`);
  }
  if (ctx.failed.length) parts.push(`<span class="err">${t("ctx.failed", { list: esc(ctx.failed.map((x) => taskName(S.ctxData, x)).join("; ")) })}</span>`);
  if (i.problematic) parts.push(`<span class="warn">${esc(i.problematic)}</span>`);
  if (ctx.pairs.length && !ctx.pairs.includes(S.measured.set)) parts.push(t("ctx.pair", { sets: ctx.pairs.map((p) => `<button class="link" data-pair="${p}">${esc(t("meas.name." + p))}</button>`).join(", ") }));
  else if (!ctx.pairs.includes(S.measured.set) && S.measured.set !== "none") parts.push(`<span class="warn">${t("ctx.measOther", { set: esc(t("meas.name." + S.measured.set)) })}</span>`);
  if (S.context.mode === "penalty" && !S.cfg.parsimonious) parts.push(`<span class="warn">${t("ctx.penaltyNoPfba")}</span>`);
  parts.push(`<span class="ctx-src">${t("ctx.license." + (S.slug === "human-gem" ? "hpa" : ctx.src === "genotype" ? "genotype" : "bgee"), { lang: docsLang() })}</span>`);
  note.innerHTML = parts.join("<br>");
  $("rnaDelete")?.addEventListener("click", () => { if (confirm(t("rna.deleteConfirm", { name: ctx.name }))) { deleteUserContext(ctx.id); setContext(null, S.context.mode); } });
  note.querySelectorAll("[data-pair]").forEach((b) => { b.onclick = () => { loadMeasured(b.dataset.pair); renderObjective(); renderSecondary(); renderContext(); }; });
}
const ctxBadgeClass = (g) => ({ user: "sub", lineCancer: "cancer", lineOther: "gene", cellType: "met", tissue: "rxn", consensus: "sub" }[g] || "sub");

// ------------------------------------------------- cell type from the user's RNA-seq ----
// The table is parsed in the page, matched to the model genes, and the context is built in a worker with the same
// metabolic-task rescue as the catalogue (js/core/ctxbuild.js). Nothing leaves the browser; the result is kept in
// localStorage (metflux.userctx.<slug>) and inside exported sessions.
const userCtxKey = (slug) => "metflux.userctx." + slug;
function storedUserContexts(slug) {
  try { const a = JSON.parse(localStorage.getItem(userCtxKey(slug)) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
}
function addUserContext(c, store = true) {
  const D = S.ctxData;
  if (!D.byId.has(c.id)) { D.contexts.unshift(c); D.byId.set(c.id, c); }
  if (store) {
    const all = storedUserContexts(S.slug).filter((x) => x.id !== c.id); all.unshift(c);
    try { localStorage.setItem(userCtxKey(S.slug), JSON.stringify(all)); } catch { setStatus(() => t("rna.storageFull"), true); }
  }
  S.ctxIndex = new ContextIndex(D, ctxLabels);
}
function deleteUserContext(id) {
  const D = S.ctxData;
  D.contexts = D.contexts.filter((c) => c.id !== id); D.byId.delete(id);
  try { localStorage.setItem(userCtxKey(S.slug), JSON.stringify(storedUserContexts(S.slug).filter((c) => c.id !== id))); } catch { /* ignore */ }
  S.ctxIndex = new ContextIndex(D, ctxLabels);
}
function mergeUserContexts(slug) {
  for (const c of storedUserContexts(slug).reverse()) addUserContext(c, false);
  S.ctxIndex = new ContextIndex(S.ctxData, ctxLabels);
}

// `kept` is the raw text of the table the current user cell type was built from. The derived bitmask is what the
// simulation needs, but without the table there is nothing to show, search or re-threshold afterwards, so it is
// held here and written to saved sessions (omics.rnaBasal) -- not to localStorage, which has no room for it.
const RNA = { table: null, file: "", text: "", kept: null };
function openRnaDialog() {
  RNA.table = null; $("rnaFile").value = ""; $("rnaParsed").hidden = true; $("rnaBuild").disabled = true; $("rnaStatus").textContent = "";
  $("rnaDialog").showModal();
}

/** Parse a delimited text table: delimiter, header, identifier and numeric columns are detected. */
function parseExpressionTable(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  if (lines.length < 2) throw new Error(t("rna.errEmpty"));
  const first = lines[0];
  const delim = ["\t", ",", ";"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const split = (l) => l.split(delim).map((x) => x.trim().replace(/^"(.*)"$/, "$1"));
  const rows = lines.map(split);
  const num = (x) => x !== "" && Number.isFinite(+x);
  const nCol = Math.max(...rows.slice(0, 50).map((r) => r.length));
  const header = rows[0].some((x, k) => !num(x) && rows.slice(1, 20).some((r) => num(r[k])));
  const body = header ? rows.slice(1) : rows;
  const names = Array.from({ length: nCol }, (_, k) => (header && rows[0][k]) || t("rna.column", { n: k + 1 }));
  const numeric = names.map((_, k) => body.slice(0, 500).filter((r) => num(r[k])).length >= 0.8 * Math.min(500, body.length));
  return { names, body, numeric };
}

/** Model gene (symbol used in the GPR rules) for an identifier: Ensembl gene ID (version stripped) or symbol. */
function geneMatcher() {
  const m = new Map();
  for (const g of S.base.model.genes) { m.set(g[1].toUpperCase(), g[1]); if (g[0]) m.set(String(g[0]).toUpperCase().replace(/\.\d+$/, ""), g[1]); }
  return (id) => m.get(String(id).toUpperCase().replace(/^(ENS[A-Z]*G\d+)\.\d+$/, "$1"));
}

function readRnaText(text, name = "expression.tsv") {
  $("rnaStatus").textContent = "";
  try {
    const tbl = parseExpressionTable(text);
    RNA.table = tbl; RNA.file = name; RNA.text = text;
    const match = geneMatcher();
    const hits = tbl.names.map((_, k) => tbl.body.slice(0, 2000).filter((r) => match(r[k] ?? "")).length);
    const idCol = hits.indexOf(Math.max(...hits));
    const fill = (sel, opts, val) => { sel.textContent = ""; for (const [v, l] of opts) sel.add(new Option(l, v)); sel.value = val; };
    fill($("rnaIdCol"), tbl.names.map((n, k) => [k, n]), idCol);
    const numCols = tbl.names.map((n, k) => [k, n]).filter(([k]) => tbl.numeric[k] && k !== idCol);
    if (!numCols.length) throw new Error(t("rna.errNoValues"));
    fill($("rnaValCol"), [...numCols, ...(numCols.length > 1 ? [["mean", t("rna.meanCols", { n: numCols.length })]] : [])], numCols[0][0]);
    const looksLog = numCols.every(([k]) => tbl.body.slice(0, 2000).every((r) => !num0(r[k]) || +r[k] < 25));
    $("rnaLog").checked = looksLog;
    $("rnaName").value = name.replace(/\.[^.]+$/, "").slice(0, 60);
    $("rnaParsed").hidden = false;
    rnaPreview();
  } catch (err) { RNA.table = null; $("rnaParsed").hidden = true; $("rnaBuild").disabled = true; $("rnaStatus").innerHTML = `<span class="err">${esc(err.message)}</span>`; }
}
async function readRnaFile(file) {
  if (!file) return;
  readRnaText(await file.text(), file.name);
}
const num0 = (x) => x !== undefined && x !== "" && Number.isFinite(+x);

/** Expression per model gene from the chosen columns (several rows for a gene: the highest). */
function rnaLevels() {
  const tbl = RNA.table, idCol = +$("rnaIdCol").value, vc = $("rnaValCol").value, log = $("rnaLog").checked;
  const cols = vc === "mean" ? tbl.names.map((_, k) => k).filter((k) => tbl.numeric[k] && k !== idCol) : [+vc];
  const match = geneMatcher(), level = new Map();
  let rows = 0;
  for (const r of tbl.body) {
    const g = match(r[idCol] ?? "");
    const xs = cols.map((k) => +r[k]).filter(Number.isFinite);
    if (!g || !xs.length) continue;
    rows++;
    let x = xs.reduce((s, v) => s + v, 0) / xs.length;
    if (log) x = Math.pow(2, x) - 1;
    level.set(g, Math.max(level.get(g) ?? -Infinity, x));
  }
  return { level, rows };
}

function rnaPreview() {
  if (!RNA.table) return;
  const { level, rows } = rnaLevels(), thr = Math.max(0, +$("rnaThr").value || 0), n = S.base.model.genes.length;
  const off = [...level.values()].filter((x) => x < thr).length;
  const low = level.size < 0.5 * n;
  $("rnaInfo").innerHTML = t("rna.preview", { rows: RNA.table.body.length, used: rows, matched: level.size, n, pct: Math.round(100 * level.size / n), off, thr })
    + (low ? `<br><span class="warn">${t("rna.lowMatch")}</span>` : "");
  $("rnaBuild").disabled = !level.size;
}

let rnaWorker = null;
async function buildRnaContext() {
  const { level } = rnaLevels(), thr = Math.max(0, +$("rnaThr").value || 0);
  const name = $("rnaName").value.trim() || RNA.file;
  $("rnaBuild").disabled = true;
  $("rnaStatus").textContent = t("rna.loading");
  const tasksText = await fetch("data/tasks/metabolicTasks_Essential.txt").then((r) => r.text());
  rnaWorker?.terminate();
  rnaWorker = new Worker(new URL("./core/ctxbuild.worker.js", import.meta.url), { type: "module" });
  const t0 = performance.now();
  rnaWorker.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === "progress") { // shown in the dialog and in the status bar, so the dialog can be closed meanwhile
      const msg = () => `${esc(name)}: ${t("rna.progress", { i: m.i + 1, n: m.n, s: Math.round((performance.now() - t0) / 1000) })}`;
      $("rnaStatus").textContent = msg(); setStatus(msg, false, "busy"); setProgress(m.i / m.n);
      return;
    }
    rnaWorker.terminate(); rnaWorker = null; setProgress(null);
    if (m.type === "error") { $("rnaStatus").innerHTML = `<span class="err">${esc(m.message)}</span>`; $("rnaBuild").disabled = false; setStatus(() => t("status.error", { msg: m.message }), true); return; }
    const genes = S.base.model.genes, gi = new Map(genes.map((g, i) => [g[1], i]));
    const b = new Uint8Array(Math.ceil(genes.length / 8));
    for (const g of m.off) { const i = gi.get(g); if (i !== undefined) b[i >> 3] |= 1 << (i & 7); }
    let bin = ""; for (const x of b) bin += String.fromCharCode(x);
    const c = { id: "user:" + Date.now().toString(36), name, group: "user", src: "user",
      info: { file: RNA.file, column: $("rnaValCol").selectedOptions[0]?.text || "", matched: level.size, thr, log: $("rnaLog").checked, created: new Date().toISOString() },
      off: btoa(bin), nOff0: m.nOff0, rescued: m.rescued.map(([g, task]) => [gi.get(g), task]).filter(([i]) => i !== undefined), nBlocked: m.nBlocked, failed: m.failed, pairs: [] };
    addUserContext(c);
    RNA.kept = { ctxId: c.id, file: RNA.file, text: RNA.text, idCol: +$("rnaIdCol").value, valCol: $("rnaValCol").value, column: c.info.column, thr, log: c.info.log };
    $("rnaDialog").close();
    setContext(c.id, S.context.mode);
  };
  rnaWorker.postMessage({ model: S.base.model, levels: [...level], thr, tasksText });
}

/** From the catalogue's comparator: B is simulated and saved as the reference scenario, then A becomes current. */
async function compareContexts(a, b) {
  const D = S.ctxData;
  if (!D.byId.has(a) || !D.byId.has(b)) { run(); return; }
  setContext(b, S.context.mode, false); renderContext();
  await run();
  const scB = compare.save(D.byId.get(b).name);
  setContext(a, S.context.mode, false); renderContext();
  await run();
  if (scB) { compare.setCompare(scB.id); setTask("cmp"); }
  renderDetails();
}

/** The context as written to the exports. */
function contextExport() {
  const ctx = currentContext();
  if (!ctx) return null;
  const genes = S.base.model.genes;
  return { id: ctx.id, name: ctx.name, group: ctx.group, source: ctx.src, info: ctx.info, mode: S.context.mode,
    genes_off: [...offGenes(ctx, genes)].sort(), genes_rescued: ctx.rescued.map(([g, ti]) => ({ gene: genes[g][1], task: taskName(S.ctxData, ti) })), tasks_failed: ctx.failed.map((x) => taskName(S.ctxData, x)),
    reactions_blocked: S.ctxBlock ? Array.from(S.ctxBlock, (j) => S.model.rxns[j].id) : [], license: S.ctxData.meta.license };
}

// ------------------------------------------------- measured exchange fluxes ----
function storedMeasuredId() {
  const id = storedPref("measured");
  return measuredSetsFor(S.slug, isMicrobe()).some((x) => x.id === id) ? id : modelDefaults().measured || "nci60";
}

function loadMeasured(id, rerun = true) {
  // a microbial set belongs to one cultivation: its medium (aerobic / anaerobic, carbon source) comes with it
  const setMedium = MEASURED_SETS.find((x) => x.id === id)?.medium;
  if (setMedium && setMedium !== S.mediumId && S.model && mediumExists(setMedium)) loadMedium(setMedium, false);
  S.measured = { set: id, tol: S.measured.tol ?? DEFAULT_TOL, items: measuredPreset(S.model, S.sim.exchanges, id), ngam: measuredNgam(id), trace: MEASURED_SETS.find((x) => x.id === id)?.trace, edited: false };
  savePref("measured", id);
  renderMeasured(); renderSupplies();
  if (rerun) changed();
}

const measuredOf = (met) => S.measured.items.find((x) => x.met === met);
const inMedium = (met) => S.supplies.some((it) => it.met === met && (it.unlimited || it.conc > 0));

function renderMeasured() {
  const sel = $("measuredSel");
  sel.textContent = "";
  for (const x of measuredSetsFor(S.slug, isMicrobe())) sel.add(new Option(t("meas.name." + x.id), x.id));
  // rates the user imported from their own spent medium (exo dialog): not a preset, listed while it is on
  if (S.measured.set === "user") sel.add(new Option(t("meas.name.user", { name: S.measured.userName ? " · " + S.measured.userName : "" }), "user"));
  sel.value = S.measured.set;
  $("measTol").value = Math.round(100 * S.measured.tol);
  $("measuredNote").innerHTML = t("meas.note." + S.measured.set, { lang: docsLang() }) + (S.measured.edited ? " " + t("meas.note.edited") : "") + (S.measured.items.length && S.perturb.length ? t("meas.perturbNote") : "");
  const list = $("measuredList");
  list.textContent = "";
  if (!S.measured.items.length && !S.measured.ngam) return;
  const head = document.createElement("div"); head.className = "meas-head";
  head.innerHTML = `<span>${t("meas.th.met")}</span><span>${t("meas.th.dir")}</span><span>${t("meas.th.rate")}</span><span></span>`;
  list.appendChild(head);
  const edited = () => { S.measured.edited = true; renderMeasured(); renderSupplies(); changed(); };
  // ATP maintenance: a fixed demand, not an exchange
  {
    const row = document.createElement("div"); row.className = "meas";
    const name = document.createElement("div"); name.className = "name"; name.textContent = t("meas.ngam"); name.title = t("meas.ngamTitle");
    const dir = document.createElement("div"); dir.className = "hint"; dir.style.margin = "0"; dir.textContent = t("meas.ngamDir");
    const val = document.createElement("input"); val.type = "number"; val.min = 0; val.step = "any"; val.value = S.measured.ngam; val.title = t("meas.ngamTitle");
    val.onchange = () => { S.measured.ngam = Math.max(0, +val.value || 0); edited(); };
    row.append(name, dir, val, document.createElement("span"));
    list.appendChild(row);
  }
  for (const x of S.measured.items) {
    const met = S.model.mets[x.met], base = S.model.bases[met.b];
    const off = x.rate > 0 && !inMedium(x.met);
    const row = document.createElement("div"); row.className = "meas" + (off ? " off" : ""); row.dataset.met = x.met;
    const name = document.createElement("div"); name.className = "name";
    name.innerHTML = `${esc(base.n)} <small>[${met.c}]</small>`;
    name.title = off ? t("meas.notInMedium") : base.n;
    name.onclick = () => gotoMet(x.met);
    const dir = document.createElement("select");
    dir.add(new Option(t("meas.uptake"), "up")); dir.add(new Option(t("meas.secretion"), "out"));
    dir.value = x.rate >= 0 ? "up" : "out";
    dir.onchange = () => { x.rate = (dir.value === "up" ? 1 : -1) * Math.abs(x.rate); edited(); };
    const val = document.createElement("input"); val.type = "number"; val.min = 0; val.step = "any"; val.value = Math.abs(x.rate); val.title = t("meas.rateTitle");
    val.onchange = () => { x.rate = (dir.value === "up" ? 1 : -1) * Math.max(0, +val.value || 0); edited(); };
    const rm = document.createElement("button"); rm.textContent = "✕"; rm.title = t("meas.removeTitle");
    rm.onclick = () => { S.measured.items = S.measured.items.filter((y) => y !== x); edited(); };
    row.append(name, dir, val, rm);
    list.appendChild(row);
  }
}

/** The medium decides whether a measured uptake can apply: refresh the strike-through without rebuilding the rows. */
function measuredFlags() {
  $("measuredList").querySelectorAll(".meas[data-met]").forEach((row) => {
    const x = measuredOf(+row.dataset.met), off = !!x && x.rate > 0 && !inMedium(x.met);
    row.classList.toggle("off", off);
    row.querySelector(".name").title = off ? t("meas.notInMedium") : S.model.bases[S.model.mets[+row.dataset.met].b].n;
  });
}

function addMeasured(base) {
  const met = S.index.metsOfBase[base].find((m) => S.sim.exchanges.has(m));
  if (met === undefined || measuredOf(met)) return;
  S.measured.items.push({ met, rate: 0.01 });
  S.measured.edited = true;
  renderMeasured(); renderSupplies(); changed();
}

// ------------------------------------------------------- scheduled events ----
// Dynamic mode only. { type: "add", t, met, conc, label, fraction } or { type: "medium", t, mediumId }.
const mediumItems = (id) => (id.startsWith(USER) ? importMedium(S.model, userMedia()[id.slice(USER.length)]) : presetMedium(S.model, mediumExists(id) ? id : "default"));
const eventName = (ev) => { const base = S.model.bases[S.model.mets[ev.met].b]; return isLabelled(ev) ? tracerName(supplyStruct(ev), ev.label, base.n) : base.n; };

/** Events as the simulator wants them: kinetics and medium compositions filled in. */
function resolveEvents() {
  return S.events.map((ev) => {
    if (ev.type === "medium") return { t: ev.t, type: "medium", items: mediumItems(ev.mediumId) };
    const cur = S.supplies.find((it) => it.met === ev.met);
    const [vmax, km] = cur ? [cur.vmax, cur.km] : kineticsFor(S.model.bases[S.model.mets[ev.met].b].n);
    return { t: ev.t, type: "add", met: ev.met, conc: ev.conc, vmax, km, label: ev.label, fraction: ev.fraction };
  });
}

function newEventTime() {
  const T = +$("dynHours").value || 24, last = S.events.length ? Math.max(...S.events.map((ev) => ev.t)) : 0;
  return last + 4 < T ? last + 4 : +(T / 2).toFixed(2);
}

// Cost and coarsest detail of the chosen time resolution: the number of time points (computing time grows roughly with
// it; twice with perturbations, which need an unperturbed reference run on the same grid) and the longest step, over
// which a nutrient running out is smeared.
function renderDynRes() {
  const T = +$("dynHours").value || 24, ev = S.events.map((e) => +e.t).filter((x) => x > 0 && x < T);
  const g = timeGrid(T, ev, 30, $("dynRes").value), base = timeGrid(T, ev, 30, "log");
  let step = 0;
  for (let i = 1; i < g.length; i++) step = Math.max(step, g[i] - g[i - 1]);
  $("dynResNote").textContent = t("h.dynResNote", { n: g.length - 1, x: ((g.length - 1) / (base.length - 1)).toFixed(1), step: fmtTime(step) });
}

function renderEvents() {
  renderDynRes();
  const list = $("eventList"), T = +$("dynHours").value || 24;
  list.textContent = "";
  $("clearEvents").hidden = !S.events.length;
  S.events.sort((a, b) => a.t - b.t);
  const mk = (tag, cls) => { const x = document.createElement(tag); if (cls) x.className = cls; return x; };
  for (const ev of S.events) {
    const row = mk("div", "event" + (ev.type === "medium" ? " medium" : "") + (ev.t >= T ? " late" : ""));
    if (ev.t >= T) row.title = t("ev.late");
    const when = mk("div", "when"), tm = mk("input");
    tm.type = "number"; tm.min = 0; tm.step = "any"; tm.value = ev.t; tm.title = t("ev.time");
    tm.onchange = () => { ev.t = Math.max(0, +tm.value || 0); renderEvents(); changed(); };
    when.append(tm, "h"); row.appendChild(when);
    if (ev.type === "medium") {
      const sel = mk("select"); sel.title = t("ev.mediumTitle");
      for (const grp of compatibleMediaGroups()) {
        const og = document.createElement("optgroup"); og.label = t("medium.group." + grp);
        for (const m of MEDIA.filter((x) => x.group === grp)) og.appendChild(new Option("→ " + mediumName(m.id), m.id));
        if (og.children.length) sel.appendChild(og);
      }
      const savedIds = Object.keys(userMedia()).sort((a, b) => a.localeCompare(b)).map((n) => USER + n);
      if (savedIds.length) {
        const og = document.createElement("optgroup"); og.label = t("medium.saved");
        for (const id of savedIds) og.appendChild(new Option("→ " + mediumName(id), id));
        sel.appendChild(og);
      }
      if (!mediumExists(ev.mediumId)) ev.mediumId = modelDefaults().medium || "default";
      sel.value = ev.mediumId;
      sel.onchange = () => { ev.mediumId = sel.value; changed(); };
      row.appendChild(sel);
    } else {
      const base = S.model.bases[S.model.mets[ev.met].b], name = mk("div", "name");
      name.innerHTML = `+ ${esc(base.n)}<small class="${isLabelled(ev) ? "" : "muted"}">${isLabelled(ev) ? "⚛ " + esc(t("ev.labelled", { name: tracerName(supplyStruct(ev), ev.label, base.n), p: Math.round(100 * ev.fraction) })) : t("ev.unlabelled")}</small>`;
      name.title = base.n;
      const conc = mk("input"); conc.type = "number"; conc.min = 0; conc.step = "any"; conc.value = ev.conc; conc.title = t("ev.conc");
      conc.oninput = () => { ev.conc = Math.max(0, +conc.value || 0); changed(); };
      const lab = mk("button", "lab" + (isLabelled(ev) ? " on" : "")); lab.textContent = "⚛"; lab.title = t("ev.label");
      lab.onclick = () => openMolEditor(ev, () => { renderEvents(); changed(); });
      row.append(name, conc, lab);
    }
    const rm = mk("button"); rm.textContent = "✕"; rm.title = t("ev.remove");
    rm.onclick = () => { S.events = S.events.filter((x) => x !== ev); renderEvents(); changed(); };
    row.appendChild(rm);
    list.appendChild(row);
  }
}

function addMetEvent(base) {
  const met = S.index.metsOfBase[base].find((m) => S.sim.exchanges.has(m));
  if (met === undefined) return;
  const cur = S.supplies.find((it) => it.met === met);
  S.events.push({ type: "add", t: newEventTime(), met, conc: cur && !cur.unlimited && cur.conc > 0 ? cur.conc : 1, label: null, fraction: 1 });
  renderEvents(); changed();
}

/** Frame positions of the events of the current result, for marks on the time charts. */
function eventMarks(px, H) {
  const frames = S.result.frames;
  return (S.result.evList || []).map((ev) => {
    const k = frames.findIndex((f) => f.t >= ev.t - 1e-9);
    return k < 0 ? "" : `<line x1="${px(k)}" x2="${px(k)}" y1="4" y2="${H - 4}" stroke="rgba(76,201,240,.7)" stroke-dasharray="1 3"/>`;
  }).join("");
}

// --------------------------------------------------------------- supplies ----
function supplyStruct(it) { return S.structures[S.model.bases[S.model.mets[it.met].b].id] || null; }
const isLabelled = (it) => !!(it.label && it.label.some((x) => x > 0));

function renderSupplies() {
  const list = $("supplyList"), tl = $("tracerList");
  list.textContent = ""; tl.textContent = "";
  for (const it of S.supplies) {
    if (!isLabelled(it)) continue;
    const base = S.model.bases[S.model.mets[it.met].b];
    const d = document.createElement("div"); d.className = "tracer";
    d.innerHTML = `<span>⚛</span><span class="grow"><b>${esc(tracerName(supplyStruct(it), it.label, base.n))}</b> [${S.model.mets[it.met].c}] · ${t("supply.marked", { p: Math.round(100 * it.fraction) })}</span>`;
    const ed = document.createElement("button"); ed.className = "link"; ed.textContent = t("supply.edit"); ed.onclick = () => openMolEditor(it);
    const rm = document.createElement("button"); rm.className = "link"; rm.textContent = t("supply.remove"); rm.onclick = () => { it.label = null; renderSupplies(); changed(); };
    d.append(ed, rm); tl.appendChild(d);
  }
  for (const it of S.supplies) {
    const met = S.model.mets[it.met], base = S.model.bases[met.b];
    const row = document.createElement("div");
    const pinned = measuredOf(it.met)?.rate > 0;
    row.className = "supply" + (!it.unlimited && it.conc !== it.conc0 ? " changed" : "") + (pinned ? " fixed" : "");
    row.dataset.met = String(it.met);
    const name = document.createElement("div"); name.className = "name";
    name.innerHTML = `${esc(base.n)} <small>[${met.c}]</small>${it.forced && !it.unlimited ? `<span class="forced-tag" title="${esc(t("supply.forcedTitle"))}">PK</span>` : ""}`;
    name.title = `${base.n} — ${compName(met.c)}${S.sim.exchanges.has(it.met) ? "" : t("supply.injection")}${pinned ? t("supply.fixed") : ""}`;
    name.onclick = () => gotoMet(it.met);
    row.appendChild(name);
    if (it.unlimited) {
      const inf = document.createElement("div"); inf.className = "inf"; inf.textContent = t("supply.unlimited"); row.appendChild(inf);
    } else {
      if (it.hold) name.title += t("supply.hold");
      if (it.forced) name.title += t("supply.forced");
      const calc = document.createElement("button");
      calc.type = "button";
      calc.className = "calc";
      calc.title = t("medcalc.btnTitle");
      calc.innerHTML = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="1.5" width="11" height="13" rx="1.6"/><line x1="5" y1="4.8" x2="11" y2="4.8"/><circle cx="5.5" cy="8.2" r=".7" fill="currentColor"/><circle cx="8" cy="8.2" r=".7" fill="currentColor"/><circle cx="10.5" cy="8.2" r=".7" fill="currentColor"/><circle cx="5.5" cy="11.4" r=".7" fill="currentColor"/><circle cx="8" cy="11.4" r=".7" fill="currentColor"/><circle cx="10.5" cy="11.4" r=".7" fill="currentColor"/></svg>`;
      calc.onclick = () => openMedCalcDialog(it);
      const inp = document.createElement("input");
      inp.type = "number"; inp.min = 0; inp.step = "any"; inp.value = it.conc;
      const tip = () => { inp.title = t("supply.cap", { x: fmtFlux(uptakeCapacity(it.conc, it.vmax, it.km)), vmax: it.vmax, km: it.km }); };
      tip();
      inp.oninput = () => { it.conc = Math.max(0, +inp.value || 0); tip(); row.classList.toggle("changed", it.conc !== it.conc0); changed(); };
      row.append(calc, inp);
    }
    const lab = document.createElement("button");
    lab.className = "lab" + (isLabelled(it) ? " on" : ""); lab.textContent = "⚛"; lab.title = t("supply.labelTitle");
    lab.onclick = () => openMolEditor(it);
    const rm = document.createElement("button"); rm.textContent = "✕"; rm.title = t("supply.removeTitle");
    rm.onclick = () => { S.supplies = S.supplies.filter((x) => x !== it); renderSupplies(); changed(); };
    row.append(lab, rm);
    list.appendChild(row);
  }
}

function addSupply(met, focusEditor = false) {
  let it = S.supplies.find((x) => x.met === met);
  if (!it) {
    const ext = S.sim.exchanges.has(met);
    it = { met, conc: 1, conc0: 0, vmax: ext ? 0.5 : 1, km: 1, unlimited: false, label: null, fraction: 1 };
    S.supplies.unshift(it);
    renderSupplies(); changed();
  }
  if (focusEditor) openMolEditor(it);
  return it;
}

function pickSupplyMet(base) {
  // prefer the extracellular species (uptake); otherwise cytosol
  const mets = S.index.metsOfBase[base];
  return mets.find((m) => S.sim.exchanges.has(m)) ?? mets.find((m) => S.model.mets[m].c === "c") ?? mets[0];
}

// ---------------------------------------------------------- perturbations ----
function renderPerturb() {
  if (S.measured.items.length) $("measuredNote").innerHTML = t("meas.note." + S.measured.set, { lang: docsLang() }) + (S.measured.edited ? " " + t("meas.note.edited") : "") + (S.perturb.length ? t("meas.perturbNote") : "");
  const list = $("perturbList");
  list.textContent = "";
  $("clearPerturb").hidden = !S.perturb.length;
  for (const p of S.perturb) {
    const row = document.createElement("div"); row.className = "pert";
    const name = document.createElement("div"); name.className = "name";
    if (p.type === "gene") {
      const rx = S.search.geneRxns.get(p.ref) || [];
      const dep = rx.filter((j) => gprActivity(S.model.rxns[j].g, new Map([[p.ref, 0]])) < 1).length;
      name.innerHTML = `${esc(geneSymbol(p.ref))} <small>${t("pert.gene")} · ${dep}/${rx.length}</small>`;
      name.title = dep ? t("pert.geneTitle", { sym: geneSymbol(p.ref), n: dep, total: rx.length }) : t("pert.noEffect");
      row.classList.toggle("noeffect", !dep);
      name.onclick = () => { resetTrail(); S.sel = { type: "gene", sym: p.ref }; renderDetails(); };
    } else {
      const r = S.model.rxns[p.ref];
      name.innerHTML = `${esc(r.n)} <small>${r.id}</small>`;
      name.title = `${r.id} · ${r.n}`;
      name.onclick = () => gotoReaction(p.ref, true);
    }
    const sl = document.createElement("input");
    sl.type = "range"; sl.min = 0; sl.max = 100; sl.step = 5; sl.value = Math.round(100 * p.a); sl.title = t("pert.activity");
    const out = document.createElement("output");
    const show = () => { out.textContent = p.a === 0 ? t("pert.ko") : Math.round(100 * p.a) + " %"; out.classList.toggle("ko", p.a === 0); };
    show();
    sl.oninput = () => { p.a = +sl.value / 100; show(); changed(); };
    const why = document.createElement("button"); why.className = "pert-why"; why.textContent = "↳"; why.title = t("rr.compTip");
    why.onclick = () => openPerturbCompensation(p);
    const rm = document.createElement("button"); rm.textContent = "✕"; rm.title = t("pert.removeTitle");
    rm.onclick = () => { S.perturb = S.perturb.filter((x) => x !== p); renderPerturb(); changed(); };
    row.append(name, sl, out, why, rm);
    list.appendChild(row);
  }
}

function addPerturb(type, ref) {
  if (S.perturb.some((p) => p.type === type && p.ref === ref)) return;
  S.perturb.push({ type, ref, a: 0 });
  renderPerturb(); changed();
}

function geneSymbol(ref) {
  const g = S.model.genes.find((x) => x[1] === ref || x[0] === ref);
  return g ? g[1] || g[0] : ref;
}

// -------------------------------------------- medium concentration -> flux calc ----
const ATOMIC_W = {
  C: 12.011, H: 1.008, N: 14.007, O: 15.999, P: 30.974, S: 32.06,
  Na: 22.99, K: 39.098, Ca: 40.078, Mg: 24.305, Cl: 35.45, Fe: 55.845,
  Zn: 65.38, Cu: 63.546, Se: 78.971, I: 126.904, F: 18.998, Br: 79.904, Co: 58.933, Mn: 54.938,
};
function formulaMw(formula) {
  if (!formula || typeof formula !== "string") return null;
  let mw = 0, any = false;
  for (const m of formula.matchAll(/([A-Z][a-z]?)(\d*(?:\.\d+)?)/g)) {
    const w = ATOMIC_W[m[1]];
    if (!w) continue;
    mw += w * (m[2] ? +m[2] : 1);
    any = true;
  }
  return any && mw > 0 ? +mw.toFixed(2) : null;
}

function openMedCalcDialog(targetIt = null, prefill = null) {
  const dlg = $("medCalcDialog"), sel = $("mcMetSel");
  if (!dlg || !sel || !S.model) return;
  sel.textContent = "";
  const customOpt = new Option(t("medcalc.custom"), "__custom");
  sel.add(customOpt);
  const finite = S.supplies.filter((it) => !it.unlimited);
  for (const it of finite) {
    const m = S.model.mets[it.met], b = S.model.bases[m.b];
    sel.add(new Option(`${b.n} (${it.conc} mM)`, String(it.met)));
  }
  const pick = (targetIt && !targetIt.unlimited ? targetIt : null)
    || finite.find((it) => S.model.bases[S.model.mets[it.met].b].n.toLowerCase() === "glucose")
    || finite[0];
  if (pick) sel.value = String(pick.met);
  if ($("mcPgCell")) $("mcPgCell").value = S.slug === "ecoli-gem" ? "0.28" : S.slug === "yeast-gem" ? "13" : "300";
  medCalcSyncMet();
  if (prefill) {
    if (prefill.val !== undefined && $("mcVal")) $("mcVal").value = String(prefill.val);
    if (prefill.unit && $("mcUnit")) $("mcUnit").value = prefill.unit;
    medCalcRender();
  }
  if (!dlg.open) dlg.showModal();
}

function medCalcSyncMet() {
  const v = $("mcMetSel")?.value;
  const it = v && v !== "__custom" ? S.supplies.find((x) => String(x.met) === v) : null;
  if (it) {
    const b = S.model.bases[S.model.mets[it.met].b];
    const mw = formulaMw(b.f);
    $("mcVal").value = String(it.conc);
    $("mcUnit").value = "mM";
    if (mw) $("mcMw").value = String(mw);
    $("mcVmax").value = String(it.vmax);
    $("mcKm").value = String(it.km);
  }
  if ($("mcForced")) { $("mcForced").checked = !!it?.forced; $("mcForced").disabled = !it; }
  if ($("mcApply")) $("mcApply").disabled = !it;
  medCalcRender();
}

function medCalcRender() {
  const out = $("mcOut");
  if (!out) return;
  const val = +$("mcVal").value, unit = $("mcUnit").value, mw = +$("mcMw").value;
  const vmax = +$("mcVmax").value, km = +$("mcKm").value, pgCell = +$("mcPgCell").value;
  if (!(val >= 0) || !(vmax >= 0) || !(km > 0) || (unit !== "mM" && unit !== "uM" && !(mw > 0))) {
    out.innerHTML = `<span class="err">${esc(t("medcalc.invalid"))}</span>`;
    return;
  }
  let cMm = val, step1Expr = `${val} mM`;
  if (unit === "uM") { cMm = val / 1000; step1Expr = `${val} µM ÷ 1000 = <b>${cMm.toPrecision(4)} mM</b>`; }
  else if (unit === "gL") { cMm = (val / mw) * 1000; step1Expr = `${val} g/L ÷ ${mw} g/mol × 1000 = <b>${cMm.toPrecision(4)} mM</b>`; }
  else if (unit === "mgL") { cMm = val / mw; step1Expr = `${val} mg/L ÷ ${mw} g/mol = <b>${cMm.toPrecision(4)} mM</b>`; }
  else if (unit === "pct") { cMm = ((val * 10) / mw) * 1000; step1Expr = `${val} % w/v (${val * 10} g/L) ÷ ${mw} g/mol × 1000 = <b>${cMm.toPrecision(4)} mM</b>`; }
  else { step1Expr = `<b>${cMm.toPrecision(4)} mM</b>`; }
  const sat = cMm > 0 ? cMm / (km + cMm) : 0;
  const vCap = vmax * sat;
  const umol = vCap * 1000;
  const fmol = pgCell > 0 ? vCap * pgCell : null;
  const forced = !!$("mcForced")?.checked;
  out.innerHTML = `<div><b>1. ${esc(t("medcalc.step1"))}:</b> ${step1Expr}</div>`
    + `<div><b>2. ${esc(t("medcalc.step2"))}:</b> <code>${vmax} × ${cMm.toPrecision(4)} / (${km} + ${cMm.toPrecision(4)})</code> = <b>${vCap.toPrecision(4)} mmol/gDW/h</b> (${umol.toPrecision(4)} µmol/gDW/h${fmol !== null ? ` · ${fmol.toPrecision(4)} fmol/cell/h` : ""})</div>`
    + (forced ? `<div class="hint" style="margin-top:4px;color:var(--accent)"><b>PK:</b> ${esc(t("medcalc.forcedOut"))}</div>` : "")
    + `<div class="hint" style="margin-top:4px">${esc(t("medcalc.sat", { pct: (sat * 100).toFixed(1) }))} ${esc(t("medcalc.inorgNote"))}</div>`;
}

function medCalcApply() {
  const v = $("mcMetSel")?.value;
  const it = v && v !== "__custom" ? S.supplies.find((x) => String(x.met) === v) : null;
  if (!it) return;
  const val = +$("mcVal").value, unit = $("mcUnit").value, mw = +$("mcMw").value;
  const vmax = +$("mcVmax").value, km = +$("mcKm").value;
  let cMm = val;
  if (unit === "uM") cMm = val / 1000;
  else if (unit === "gL") cMm = (val / mw) * 1000;
  else if (unit === "mgL") cMm = val / mw;
  else if (unit === "pct") cMm = ((val * 10) / mw) * 1000;
  if (!(cMm >= 0) || !(vmax >= 0) || !(km > 0)) return;
  it.conc = +cMm.toPrecision(5);
  it.conc0 = it.conc;
  it.vmax = vmax;
  it.km = km;
  it.forced = !!$("mcForced")?.checked;
  renderSupplies();
  changed();
  $("medCalcDialog")?.close();
}

// --------------------------------------------------------- molecule editor ----
function openMolEditor(it, done) {
  const dlg = $("molDialog"), st = supplyStruct(it);
  const base = S.model.bases[S.model.mets[it.met].b];
  const n = st ? st.e.length : 1;
  const label = it.label ? Float64Array.from(it.label) : new Float64Array(n);
  let view = null;
  const update = () => { $("molName").textContent = tracerName(st, label, base.n); };
  $("molTitle").textContent = `${base.n} [${S.model.mets[it.met].c}]`;
  const frac = $("molFraction");
  frac.value = Math.round(100 * (it.fraction ?? 1)); $("molFractionOut").textContent = frac.value + " %";
  frac.oninput = () => { $("molFractionOut").textContent = frac.value + " %"; };
  const box = $("molCanvas");
  if (st) {
    $("molHint").textContent = t("mol.hint");
    view = renderMolecule(box, st, { label, height: 380, onToggle: (i) => { label[i] = label[i] > 0 ? 0 : 1; update(); } });
  } else {
    $("molHint").textContent = t("mol.noStruct");
    box.innerHTML = `<label class="check"><input type="checkbox" id="molWhole" ${label[0] > 0 ? "checked" : ""}> ${t("mol.whole")}</label>`;
    box.querySelector("#molWhole").onchange = (ev) => { label[0] = ev.target.checked ? 1 : 0; update(); };
  }
  dlg.querySelectorAll(".mol-tools button").forEach((b) => {
    b.disabled = !st;
    b.onclick = () => {
      const act = b.dataset.act;
      st.e.forEach((sym, i) => {
        if (act === "clear") label[i] = 0;
        else if (act === "allC" && sym === "C") label[i] = 1;
        else if (act === "allN" && sym === "N") label[i] = 1;
      });
      view.repaint(); update();
    };
  });
  update();
  dlg.onclose = () => {
    if (dlg.returnValue !== "ok") return;
    it.label = label.some((x) => x > 0) ? label : null;
    it.fraction = Math.max(0.01, +frac.value / 100);
    if (done) done(); else { renderSupplies(); changed(); }
  };
  dlg.showModal();
}

// -------------------------------------------------------------- objective ----
// Built-in objectives are "preset:<id>"; objectives saved by the user are "user:<name>" ({ rxn: id, max }) in
// localStorage, by reaction identifier, so that they work in both models when the reaction exists.
function userObjectives() {
  try { const o = JSON.parse(localStorage.getItem("metflux.objectives") || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; }
}
function objectiveChoices() {
  const out = [];
  for (const o of OBJECTIVES) { const j = objectiveIndex(S.model, S.index, o); if (j >= 0) out.push({ key: "preset:" + o.id, name: t("obj.name." + o.id), j, max: o.max, preset: o.id, group: o.group, cellType: !!o.cellType }); }
  const L = modelLookups(S.model), all = userObjectives();
  for (const name of Object.keys(all).sort((a, b) => a.localeCompare(b))) {
    const j = L.rxn.get(all[name].rxn);
    if (j !== undefined && !S.model.rxns[j].removed) out.push({ key: USER + name, name, j, max: all[name].max !== false });
  }
  return out;
}
/** The choice matching the current objective and direction, if any. */
const currentObjective = () => objectiveChoices().find((c) => c.j === S.cfg.objective && c.max === S.cfg.maximize) || null;

function renderObjective() {
  const r = S.model.rxns[S.cfg.objective];
  $("objCurrent").textContent = `${r.id} · ${r.n}`;
  $("objCurrent").title = S.index.equation(S.cfg.objective);
  $("objSense").value = S.cfg.maximize ? "max" : "min";
  $("pfba").checked = S.cfg.parsimonious;
  const sel = $("objPreset"), choices = objectiveChoices(), cur = currentObjective();
  sel.textContent = "";
  const group = (label, list) => {
    if (!list.length) return;
    const g = document.createElement("optgroup"); g.label = label;
    for (const c of list) g.appendChild(new Option(c.name, c.key));
    sel.appendChild(g);
  };
  for (const g of OBJECTIVE_GROUPS) group(t("obj.group." + g), choices.filter((c) => c.preset && c.group === g));
  group(t("obj.saved"), choices.filter((c) => !c.preset));
  if (!cur) sel.appendChild(new Option(t("obj.custom", { dir: t(S.cfg.maximize ? "h.max" : "h.min"), name: r.n }), "custom"));
  sel.value = cur ? cur.key : "custom";
  $("deleteObjective").hidden = !cur || !!cur.preset;
  $("saveObjective").hidden = !!cur;
  $("objNote").innerHTML = (cur?.preset ? t("obj.note." + cur.preset) : cur ? t("obj.note.user") : t("obj.note.custom"))
    + (cur?.cellType && S.measured.items.length ? `<br><b>${t("obj.measHint")}</b>` : "");
}

// ---- secondary objective: optimised while the objective keeps a fraction of its optimum (epsilon-constraint)
function renderSecondary() {
  const sel = $("secPreset"), sec = S.cfg.secondary, choices = objectiveChoices().filter((c) => c.j !== S.cfg.objective);
  sel.textContent = "";
  sel.appendChild(new Option(t("sec.none"), ""));
  for (const g of OBJECTIVE_GROUPS) {
    const list = choices.filter((c) => c.preset && c.group === g);
    if (!list.length) continue;
    const og = document.createElement("optgroup"); og.label = t("obj.group." + g);
    for (const c of list) og.appendChild(new Option(c.name, c.key));
    sel.appendChild(og);
  }
  const saved = choices.filter((c) => !c.preset);
  if (saved.length) { const og = document.createElement("optgroup"); og.label = t("obj.saved"); for (const c of saved) og.appendChild(new Option(c.name, c.key)); sel.appendChild(og); }
  const cur = sec ? choices.find((c) => c.j === sec.rxn && c.max === (sec.maximize !== false)) : null;
  if (sec && !cur) S.cfg.secondary = null; // the objective changed to the secondary's reaction, or it was removed
  sel.value = cur ? cur.key : "";
  const frac = Math.round(100 * (S.cfg.secondary?.frac ?? S.secFrac ?? 0.9));
  $("secFrac").value = frac; $("secFracVal").textContent = frac + " %";
  $("secFrac").disabled = $("secCurveBtn").disabled = !S.cfg.secondary;
  if (S.cfg.secondary) $("secBox").open = true;
}

function pickSecondary(key) {
  const c = objectiveChoices().find((x) => x.key === key);
  S.secFrac = S.cfg.secondary?.frac ?? S.secFrac ?? 0.9;
  S.cfg.secondary = c ? { rxn: c.j, maximize: c.max, frac: S.secFrac } : null;
  $("secCurve").innerHTML = "";
  renderSecondary(); changed();
}

/** Trade-off curve (Pareto front): the best secondary at each fraction of the first objective's optimum. */
async function tradeoffCurve() {
  const out = $("secCurve"), sec = S.cfg.secondary;
  if (!sec) return;
  if (S.mode !== "steady") { out.innerHTML = `<div class="note">${t("scr.needSteady")}</div>`; return; }
  const cfg = { ...S.cfg, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  const fracs = Array.from({ length: 11 }, (_, i) => 1 - i / 10);
  out.innerHTML = `<p class="meta">${t("pp.busy")}</p>`;
  const pts = await S.sim.tradeoff(cfg, S.supplies, fracs, (i, n) => { out.innerHTML = `<p class="meta">${t("sec.progress", { i, n })}</p>`; setProgress(i / n); });
  setProgress(null);
  const ok = pts.filter((p) => p.status === "optimal");
  if (!ok.length) { out.innerHTML = `<div class="note">${t("sec.noCurve")}</div>`; return; }
  const M = S.model, o = M.rxns[S.cfg.objective], s = M.rxns[sec.rxn];
  const unit = (r) => (isGrowthRxn(r) ? "h⁻¹" : "mmol/gDW/h");
  const xmax = Math.max(1e-12, ...ok.map((p) => p.primary)) * 1.05, ymax = Math.max(1e-12, ...ok.map((p) => p.secondary)) * 1.05;
  const W = 300, H = 160, P = { l: 44, r: 8, t: 8, b: 28 };
  const X = (x) => P.l + ((W - P.l - P.r) * x) / xmax, Y = (y) => H - P.b - ((H - P.t - P.b) * y) / ymax;
  const path = ok.map((p, i) => `${i ? "L" : "M"}${X(p.primary).toFixed(1)},${Y(p.secondary).toFixed(1)}`).join("");
  const dots = ok.map((p) => `<circle cx="${X(p.primary).toFixed(1)}" cy="${Y(p.secondary).toFixed(1)}" r="${Math.abs(p.frac - sec.frac) < 1e-6 ? 5 : 3}" fill="${Math.abs(p.frac - sec.frac) < 1e-6 ? "var(--hot)" : "var(--accent)"}"><title>${Math.round(100 * p.frac)} %: ${esc(o.n)} ${fmtFlux(p.primary)}, ${esc(s.n)} ${fmtFlux(p.secondary)}</title></circle>`).join("");
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(t("sec.curve"))}" style="font-size:10px">
    <line x1="${P.l}" y1="${H - P.b}" x2="${W - P.r}" y2="${H - P.b}" stroke="var(--line)"/><line x1="${P.l}" y1="${P.t}" x2="${P.l}" y2="${H - P.b}" stroke="var(--line)"/>
    <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2"/>${dots}
    <text x="${P.l - 4}" y="${P.t + 8}" text-anchor="end" fill="var(--muted)">${fmtFlux(ymax / 1.05)}</text><text x="${P.l - 4}" y="${H - P.b}" text-anchor="end" fill="var(--muted)">0</text>
    <text x="${P.l}" y="${H - 14}" fill="var(--muted)">0</text><text x="${W - P.r}" y="${H - 14}" text-anchor="end" fill="var(--muted)">${fmtFlux(xmax / 1.05)}</text>
    <text x="${(P.l + W - P.r) / 2}" y="${H - 2}" text-anchor="middle" fill="var(--muted)">${esc(o.n)} (${unit(o)})</text></svg>`;
  // where giving up the first objective buys the most of the second: the steepest stretch of the front
  let best = null;
  for (let i = 1; i < ok.length; i++) { const dx = ok[i - 1].primary - ok[i].primary, dy = ok[i].secondary - ok[i - 1].secondary; if (dx > 1e-12) { const r = dy / dx; if (!best || r > best.r) best = { r, a: ok[i - 1], b: ok[i] }; } }
  out.innerHTML = `<h4>${t("sec.curveHead")}<small> · ${esc(s.n)} (${unit(s)})</small></h4>${svg}
    <table class="sec-tab"><tr><th>%</th><th>${esc(o.n)}</th><th>${esc(s.n)}</th></tr>${ok.filter((_, i) => i % 2 === 0 || i === ok.length - 1).map((p) => `<tr><td>${Math.round(100 * p.frac)}</td><td class="num">${fmtFlux(p.primary)}</td><td class="num">${fmtFlux(p.secondary)}</td></tr>`).join("")}</table>
    ${best && best.r > 0 ? `<p class="meta">${t("sec.steep", { a: Math.round(100 * best.a.frac), b: Math.round(100 * best.b.frac), r: fmtFlux(best.r) })}</p>` : ""}<p class="meta">${t("sec.curveNote")}</p>`;
}

function pickObjective(key) {
  const c = objectiveChoices().find((x) => x.key === key);
  if (!c) return;
  S.cfg.objective = c.j; S.cfg.maximize = c.max;
  renderObjective(); renderSecondary(); changed();
}

function saveObjective() {
  const r = S.model.rxns[S.cfg.objective];
  const asked = prompt(t("obj.savePrompt"), `${t(S.cfg.maximize ? "h.max" : "h.min")} ${r.n}`);
  const name = (asked || "").trim().slice(0, 60);
  if (!name) return;
  const all = userObjectives();
  if (name in all && !confirm(t("medium.overwrite", { name }))) return;
  all[name] = { rxn: r.id, max: S.cfg.maximize };
  try { localStorage.setItem("metflux.objectives", JSON.stringify(all)); } catch { alert(t("medium.storageError")); return; }
  renderObjective(); renderSecondary();
}

function deleteObjective() {
  const cur = currentObjective();
  if (!cur || cur.preset) return;
  const name = cur.key.slice(USER.length);
  if (!confirm(t("obj.deleteConfirm", { name }))) return;
  const all = userObjectives();
  delete all[name];
  try { localStorage.setItem("metflux.objectives", JSON.stringify(all)); } catch { /* ignore */ }
  renderObjective(); renderSecondary();
}

// ---------------------------------------------------------------- details ----
function bars(rows, color, wide = false) {
  // rows: [label, value, onclick-key, share 0..1, optional tooltip]
  return rows.map(([label, val, key, share, tip]) => `<div class="bar-row${wide ? " wide" : ""}" data-go="${key}"><span class="nm" title="${esc(tip || label)}">${esc(label)}</span><span class="val">${val}</span><div class="bar"><i style="width:${Math.max(1.5, 100 * share)}%;background:${color}"></i></div></div>`).join("");
}

// --------------------------------------------------------- sidebar breadcrumb ----
// The cards form a hierarchy -- summary, then a pathway or a regulon, then a reaction, then a metabolite --
// but selecting one used to replace the last, so descending into a reaction from a regulon lost the regulon
// and the only way back was the summary. SEL_TRAIL remembers the cards you came through.
//
// Only a DESCENT pushes: clicking a link inside the card you are reading. Any other way of selecting
// (clicking the map, a search result) is a lateral move and clears the trail, because the card you land on
// is not "inside" the one you were reading. Each descent records the card it is leaving at the moment it
// leaves, so the sidebar can be redrawn any number of times afterwards without losing it -- which matters,
// because gotoReaction() reaches it through openSubsystem() and the redraw happens twice for one click.
/** Record the card being left (along with its map view and camera), before S.sel moves into something inside it. */
function descend(nextSel = undefined) {
  navPush();                                    // the card you are leaving is a place you can come back to
  if (!S.sel) return;
  if (nextSel !== undefined && sameSel(S.sel, nextSel)) return;
  const last = SEL_TRAIL[SEL_TRAIL.length - 1];
  if (last && sameSel(last.sel, S.sel) && sameView(last.view, S.view)) return;
  // Avoid loops (e.g. toggling between metabolite compartments or clicking back to an ancestor in the trail).
  const dupIdx = nextSel !== undefined ? SEL_TRAIL.findIndex((e) => sameSel(e.sel, nextSel)) : -1;
  if (dupIdx >= 0) { SEL_TRAIL = SEL_TRAIL.slice(0, dupIdx); return; }
  SEL_TRAIL.push(trailEntry(S.sel));
  if (SEL_TRAIL.length > 16) SEL_TRAIL.shift();
}
/** A move that is not a descent: the new card is not inside the old one. */
function resetTrail() { navPush(); SEL_TRAIL = []; }

/** Select something that lives inside the card currently shown, keeping a way back to it. */
function selectDown(sel) {
  descend(sel);
  S.sel = sel;
  renderDetails();
}

/** Go back up to a card in the trail (index) or, with -1, to the summary. */
function selectUp(idx) {
  navPush();                                    // climbing the breadcrumb is a move like any other
  if (idx < 0) { SEL_TRAIL = []; S.sel = null; map.selected = -1; applyGhosts(); renderDetails(); return; }
  const entry = SEL_TRAIL[idx];
  const target = entry?.sel !== undefined ? entry.sel : entry;
  SEL_TRAIL = SEL_TRAIL.slice(0, idx);
  if (entry?.view) restoreView(entry.view, entry.cam);
  if (target?.type === "regulon" && REG.markedTf !== target.tf) regSyncMark(target.tf);
  S.sel = target;
  applyGhosts();
  if (target?.type === "rxn") map.selected = map.findNode(1, target.rxn);
  else if (target?.type === "met") map.selected = map.findNode(0, target.met);
  else if (target?.type === "grp" && map.scene.cell) map.selected = map.findNode(2, target.g);
  else if (target?.type === "sub" && map.scene.kind === "global" && !map.scene.cell) map.selected = map.findNode(2, target.ss);
  else map.selected = -1;
  applyFrame();
  renderDetails();
}

/** A short name for a card, for the breadcrumb. */
function selLabel(entry) {
  const sel = entry?.sel !== undefined ? entry.sel : entry;
  if (!sel) return t("sum.title");
  const { model } = S;
  switch (sel.type) {
    case "rxn": return model.rxns[sel.rxn]?.n || model.rxns[sel.rxn]?.id || "";
    case "met": return S.index.metName(sel.met);
    case "sub": return model.subsystems[sel.ss] || "";
    case "grp": {
      const grp = cellLayout()?.groups?.[sel.g];
      if (!grp) return "";
      const ssName = model.subsystems[grp.ss] || "";
      return grp.loc ? `${ssName} · ${locName(grp.loc)}` : ssName;
    }
    case "gene": return geneSymbol(sel.sym);
    case "regulon": return sel.tf;
    case "cxmod": return modName(sel.set || "cx", sel.k);
    case "membrane": return sel.base;
    case "pathquery": return `${model.bases[PQ.fromBase]?.n || "?"} → ${model.bases[PQ.toBase]?.n || "?"}`;
    case "reroute": return t(RR.mode === "forward" ? "rr.crumbFwd" : "rr.crumbRev", { name: RR.title || "?" });
    case "rxntag": return t("rtag." + sel.tag);
    default: return "";
  }
}

/** The trail above the current card: ← Summary › pathway or regulon › reaction ... */
function trailHtml() {
  const backIdx = SEL_TRAIL.length - 1;
  const backName = backIdx >= 0 ? selLabel(SEL_TRAIL[backIdx]) : t("sum.title");
  const backTitle = t("nav.backTo", { name: backName });
  const backBtn = `<button type="button" class="trail-back" data-up="${backIdx}" title="${esc(backTitle)}" aria-label="${esc(backTitle)}">←</button>`;
  const parts = [`<span class="linkish" data-up="-1">${esc(t("sum.title"))}</span>`];
  SEL_TRAIL.forEach((entry, i) => {
    const name = selLabel(entry);
    if (name) parts.push(`<span class="linkish" data-up="${i}" title="${esc(name)}">${esc(name.length > 26 ? name.slice(0, 25) + "…" : name)}</span>`);
  });
  return `<div class="sel-trail">${backBtn}<span class="trail-path">${parts.join('<span class="sep">›</span>')}</span></div>`;
}

function wireGo(root) {
  root.querySelectorAll("[data-go]").forEach((elx) => {
    const raw = elx.dataset.go, i = raw.indexOf(":");
    const k = raw.slice(0, i), id = raw.slice(i + 1);
    elx.addEventListener("click", () => {
      map.setExternalHover(null);
      if (k === "rxn") gotoReaction(+id);
      else if (k === "met") gotoMet(+id);
      else if (k === "sub") {
        const ss = +id, fam = familyOf(ss);
        descend(fam ? { type: "membrane", base: fam.base, ss: fam.solo ? ss : -1 } : { type: "sub", ss });
        openSubsystem(ss, false, null, false, true);
      } else if (k === "grp") {
        const g = +id, ss = cellLayout().groups[g].ss, fam = familyOf(ss);
        descend(fam ? { type: "membrane", base: fam.base, ss: fam.solo ? ss : -1 } : { type: "grp", g });
        openGroup(g, true);
      } else if (k === "part") {
        const ss = +id;
        descend({ type: "sub", ss });
        openSubsystem(ss, false, null, true, true);   // this one half, on purpose
      } else if (k === "base") gotoBase(+id);
      else if (k === "gene") selectDown({ type: "gene", sym: id });
    });
    elx.addEventListener("mouseenter", () => {
      if (k === "rxn") map.setExternalHover({ type: 1, ref: +id });
      else if (k === "met") map.setExternalHover({ type: 0, ref: +id });
      else if ((k === "sub" || k === "grp") && map.scene.kind === "global") {
        const ni = map.findNode(2, +id);
        if (ni >= 0) {
          if (map.selected >= 0 && map.selected !== ni) map.setExternalHover({ edge: [map.selected, ni] });
          else map.setExternalHover({ node: ni });
        }
      }
    });
    elx.addEventListener("mouseleave", () => map.setExternalHover(null));
  });
}

function labelFate(f) {
  if (!f.e) return null;
  const { model, sim } = S, sol = { e: f.e }, els = f.elements;
  let total = 0;
  for (const inp of f.inputs) {
    if (!inp.label) continue;
    const b = model.mets[inp.met].b, pseudo = sim.tracer.basePseudo[b];
    let atoms = 0;
    for (const x of inp.label) atoms += x;
    total += inp.flux * atoms * (pseudo ? sim.tracer.baseW[b] : 1);
  }
  if (!(total > 0)) return null;
  const rows = [];
  for (const [met, ex] of sim.exchanges) {
    const out = -f.v[ex.rxn] * ex.dir;
    if (out <= 1e-9 || /biomass/i.test(model.bases[model.mets[met].b].n)) continue;
    const lab = out * sim.tracer.labelPerMole(sol, met, els);
    if (lab > total * 1e-4) rows.push([t("sum.excreted", { n: model.bases[model.mets[met].b].n }), lab, `met:${met}`]);
  }
  const bj = S.index.biomassRxn;
  if (bj >= 0 && Math.abs(f.v[bj]) > 1e-12) {
    const r = model.rxns[bj];
    let lab = 0;
    r.m.forEach((m, q) => { if (!/biomass$/i.test(model.bases[model.mets[m].b].n) || r.c[q] < 0) lab -= r.c[q] * f.v[bj] * sim.tracer.labelPerMole(sol, m, els); });
    if (lab > total * 1e-4) rows.push([t("sum.biomassFate"), lab, `rxn:${bj}`]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  const acc = rows.reduce((s, r) => s + r[1], 0);
  return { rows, total, rest: Math.max(0, total - acc) };
}

function changedHtml(f) {
  const mask = frameMask(f, "delta"), rows = [];
  let n = 0, nRev = 0;
  for (let j = 0; j < mask.rxn.length; j++) {
    if (!mask.rxn[j]) continue;
    n++;
    rows.push([S.model.rxns[j].n, Math.abs(f.v[j] - f.ref.v[j]), j]);
    if (fluxChange(f.ref.v[j], f.v[j]).kind === "rev") nRev++;
  }
  if (!n) return `<h4>${t("sum.changed")}</h4><p class="meta">${t("sum.noChange")}</p>`;
  rows.sort((a, b) => b[1] - a[1]);
  const mx = rows[0][1];
  // against a scenario the arrows read "scenario → shown"; against the perturbation reference, "reference → perturbed"
  const unit = (f.ref.scen ? `${t("cmp.metTitle", { name: esc(f.ref.scen.name), cur: esc(compare.shownName()) })} · ${n}` : t("sum.changedUnit", { n })) + (nRev ? ` · <span style="color:${revColor()}">⇄ ${t("sum.revCount", { n: nRev })}</span>` : "");
  return `<h4>${t("sum.changed")}${small(unit)}</h4>` +
    rows.slice(0, 12).map(([name, d, j]) => {
      const a = f.ref.v[j], b = f.v[j], rev = fluxChange(a, b).kind === "rev";
      const isDrop = Math.abs(b) < Math.abs(a) - 1e-8 && !rev;
      const lbl = (rev ? "⇄ " : "") + name;
      const tip = t(isDrop ? "rr.compTip" : "rr.whyTip");
      return `<div class="bar-row wide has-why" data-go="rxn:${j}">`
        + `<span class="nm" title="${esc(lbl)}">${esc(lbl)}</span>`
        + `<span class="val">${fmtFlux(a)} → ${fmtFlux(b)}</span>`
        + `<button type="button" class="bar-why" data-rr-rxn="${j}" title="${esc(tip)}" aria-label="${esc(tip)}">↳</button>`
        + `<div class="bar"><i style="width:${Math.max(1.5, 100 * (d / mx))}%;background:linear-gradient(90deg,${deltaColor(-1)},${deltaColor(1)})"></i></div>`
        + `</div>`;
    }).join("");
}

/** Cached single-reaction FVA entry for `j` in the current solution (or synthesized from pathway FVA at 100%). */
function rxnFvaFor(j) {
  const cyc = S.flexCycles !== false;
  if (S.rxnFva && S.rxnFva.result === S.result && S.rxnFva.frameIdx === S.frameIdx && S.rxnFva.cycles === cyc) {
    const hit = S.rxnFva.map.get(j);
    if (hit) return hit;
  }
  if (S.flex && S.flex.result === S.result && S.flex.frameIdx === S.frameIdx && S.flex.cycles === cyc && S.flex.frac === 1 && S.flex.map.has(j)) {
    const fx = S.flex.map.get(j);
    return { range: [fx.lo, fx.hi], relaxed: false, alts: null };
  }
  return null;
}

function rxnFvaStore(j, patch) {
  const cyc = S.flexCycles !== false;
  if (!S.rxnFva || S.rxnFva.result !== S.result || S.rxnFva.frameIdx !== S.frameIdx || S.rxnFva.cycles !== cyc) {
    S.rxnFva = { result: S.result, frameIdx: S.frameIdx, cycles: cyc, map: new Map() };
  }
  const prev = S.rxnFva.map.get(j) || rxnFvaFor(j) || {};
  const next = { ...prev, ...patch };
  S.rxnFva.map.set(j, next);
  return next;
}

function renderFvaAltHtml(alts) {
  if (!alts) return "";
  if (!alts.diff) return `<p class="meta">—</p>`;
  const mx = alts.diff.length ? Math.abs(alts.diff[0][1]) : 1;
  return `<h4>${t("flex.altTitle")}${small(t("flex.altUnit"))}</h4>`
    + bars(alts.diff.map(([k, d]) => [S.model.rxns[k].n + " · " + S.model.subsystems[S.model.rxns[k].ss], `${d > 0 ? "+" : ""}${fmtFlux(d)}`, `rxn:${k}`, Math.abs(d) / mx]), "linear-gradient(90deg,#b48cff,#4cc9f0)", true)
    + `<p class="meta">${t("flex.altNote", { d: fmtFlux(alts.dj) })}</p>`;
}

function renderRxnFvaHtml(entry) {
  if (!entry) return "";
  if (!entry.range) return `<div class="note">${t("sum.nosol", { why: esc(statusWhy(entry.status)) })}</div>`;
  const [lo, hi] = entry.range, fixed = Math.abs(hi - lo) <= 1e-6 * Math.max(1, Math.abs(hi), Math.abs(lo));
  const fmt = (x) => (Number.isFinite(x) ? fmtFlux(x) : x > 0 ? "∞" : "−∞");
  const kind = fixed ? (Math.abs(lo) < 1e-9 ? "rxn.fvaZero" : "rxn.fvaFixed") : lo > 1e-9 || hi < -1e-9 ? "rxn.fvaRequired" : "rxn.fvaFree";
  const flexible = !fixed && Math.max(Math.abs(lo), Math.abs(hi)) < 999;
  const altHtml = entry.alts ? renderFvaAltHtml(entry.alts) : "";
  return `${flexible ? `<button class="link" id="fvaAltBtn">${t("flex.altButton")}</button><div id="fvaAlt">${altHtml}</div>` : ""}<div class="note"><b>${t("rxn.fvaRange", { lo: fmt(lo), hi: fmt(hi) })}</b><br>${t(kind)}${Math.max(Math.abs(lo), Math.abs(hi)) >= 999 ? " " + t("rxn.fvaLoop") : ""}${entry.relaxed ? " " + t("sum.relaxed") : ""}</div>`;
}

/** Flux variability of the selected reaction, on demand (two LPs with the objective held at its optimum). */
async function fluxRange(j) {
  const box = $("fvaOut");
  if (!box) return;
  if (S.mode !== "steady") { box.innerHTML = `<div class="note">${t("rxn.fvaSteady")}</div>`; return; }
  box.innerHTML = `<p class="meta">${t("rxn.fvaBusy")}</p>`; setProgress(true);
  const result = S.result, frameIdx = S.frameIdx;
  const cfg = { ...S.cfg, perturb: [...perturbActivities()], fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  try {
    const r = await S.sim.fluxRange(cfg, S.supplies, j, frame()?.ref?.v, S.flexCycles === false ? null : 0.05).finally(() => setProgress(null));
    if (S.result !== result || S.frameIdx !== frameIdx) return;
    const entry = rxnFvaStore(j, { range: r.range, relaxed: r.relaxed, status: r.status, alts: null });
    if (!$("fvaOut") || S.sel?.rxn !== j) return;
    $("fvaOut").innerHTML = renderRxnFvaHtml(entry);
    $("fvaAltBtn")?.addEventListener("click", () => fvaAlternatives(j));
  } catch (err) { if ($("fvaOut")) $("fvaOut").innerHTML = `<div class="note err">${esc(err.message)}</div>`; }
}

/**
 * Essential-gene screen in the current situation (cell type included): knock out, one by one, every detected gene
 * whose reactions carry flux. Genes that close the same reactions share one LP; genes whose loss is covered by an
 * isoenzyme need none.
 */
async function geneScreen() {
  const out = $("screenOut"), f = frame();
  if (S.mode !== "steady" || !f || f.status !== "optimal") { out.innerHTML = `<div class="note">${t("scr.needSteady")}</div>`; return; }
  // The screen runs on top of the current knockouts and knockdowns (the background): what it finds essential is
  // essential in this perturbed cell. Genes essential only there are then checked in the unperturbed cell, and the
  // ones that do not matter there are synthetic lethal with the background.
  const pert = [...perturbActivities()], pref = "pertRef" in f ? f.pertRef : f.ref; // pref: the unperturbed run
  const ref = f.objective;
  if (!(Math.abs(ref) > 1e-12)) { out.innerHTML = `<div class="note">${t("sum.zero")}</div>`; return; }
  const ctx = currentContext(), off = ctx ? offGenes(ctx, S.base.model.genes) : new Set();
  const blocked = S.ctxBlock ? (S.ctxBlockSet ??= new Set(S.ctxBlock)) : new Set();
  const koGenes = new Set(S.perturb.filter((p) => p.type === "gene" && p.a <= 0).map((p) => p.ref));
  const bgClosed = new Set(pert.filter(([, a]) => a <= 0).map(([j]) => j));
  // reactions a gene's knockout closes, given the genes already off
  const lostBy = (sym, rx, offSet, closed) => {
    const levels = new Map([...offSet].map((g) => [g, 0])); levels.set(sym, 0);
    return rx.filter((j) => !blocked.has(j) && !closed.has(j) && gprActivity(S.model.rxns[j].g, levels) === 0).sort((a, b) => a - b);
  };
  const offBg = new Set([...off, ...koGenes]);
  const groups = new Map(); // key -> { rxns, genes }
  const free = [];
  for (const [sym, rx] of S.search.geneRxns) {
    if (off.has(sym) || koGenes.has(sym) || !rx.some((j) => Math.abs(f.v[j]) > 1e-9)) continue;
    const lost = lostBy(sym, rx, offBg, bgClosed);
    if (!lost.length) { free.push(sym); continue; }
    const key = lost.join(",");
    if (!groups.has(key)) groups.set(key, { rxns: Int32Array.from(lost), genes: [] });
    groups.get(key).genes.push(sym);
  }
  const list = [...groups.values()];
  const cfg = { ...S.cfg, perturb: pert, fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  const refV = pert.length ? (pref?.v || f.v) : null;
  S.screening = { stop: false };
  $("geneScreen").textContent = t("scr.stop");
  const t0 = performance.now();
  let res;
  try {
    res = await S.sim.screenKnockouts(cfg, S.supplies, list.map((g) => g.rxns), (done, total) => {
      out.innerHTML = `<p class="meta">${t("scr.progress", { done, total, genes: list.reduce((s, g) => s + g.genes.length, 0) })}</p>`;
      setProgress(done / total);
      return !S.screening.stop;
    }, refV);
  } catch (err) { out.innerHTML = `<div class="note err">${esc(err.message)}</div>`; }
  // the unperturbed-cell phase below is part of the screen: it stays stoppable, and the button stays "stop"
  const finish = () => { S.screening = null; $("geneScreen").textContent = t("scr.button"); setProgress(null); };
  if (!res) { finish(); return; }
  const rows = [];
  res.forEach((r, i) => { for (const g of list[i].genes) rows.push({ g, x: r.objective / ref, relaxed: r.relaxed, status: r.status, rxns: list[i].rxns }); });
  // with a background: the same genes in the unperturbed cell (one LP per distinct set of reactions; none when the
  // gene closes nothing there, e.g. its isoenzyme is what the background knocked out)
  if (pert.length && pref && Math.abs(pref.objective) > 1e-12 && !S.screening.stop) {
    const hit = rows.filter((r) => r.x < 0.95), wtGroups = new Map();
    for (const r of hit) {
      const lost = lostBy(r.g, S.search.geneRxns.get(r.g), off, new Set());
      if (!lost.length) { r.wt = 1; continue; }
      const key = lost.join(",");
      if (!wtGroups.has(key)) wtGroups.set(key, { rxns: Int32Array.from(lost), rows: [] });
      wtGroups.get(key).rows.push(r);
    }
    const wl = [...wtGroups.values()];
    if (wl.length) {
      out.innerHTML = `<p class="meta">${t("scr.wtProgress", { n: wl.length })}</p>`;
      const wres = await S.sim.screenKnockouts({ ...cfg, perturb: [], fluxCaps: [] }, S.supplies, wl.map((g) => g.rxns), (done, total) => {
        out.innerHTML = `<p class="meta">${t("scr.wtProgress", { n: wl.length })}</p>`; setProgress(done / total); return !S.screening.stop;
      });
      wres.forEach((r, i) => { for (const row of wl[i].rows) row.wt = r.objective / pref.objective; });
    }
  }
  finish();
  const rescued = new Map((ctx?.rescued || []).map(([k, ti]) => [S.base.model.genes[k][1], taskName(S.ctxData, ti)]));
  rows.sort((a, b) => a.x - b.x);
  const ess = rows.filter((r) => r.x < 0.01), red = rows.filter((r) => r.x >= 0.01 && r.x < 0.95);
  const row = (r) => {
    const names = Array.from(r.rxns, (j) => S.model.rxns[j].n).join("\n"), resc = rescued.get(r.g);
    const sl = r.wt === undefined ? "" : r.wt >= 0.95 ? `<b class="slb" title="${esc(t("scr.slTitle", { wt: Math.round(100 * r.wt) }))}">SL</b>` : `<small class="meta" title="${esc(t("scr.wtTitle"))}"> (${Math.round(100 * r.wt)} %)</small>`;
    return `<div class="scr-row"><span><span class="linkish" data-gene="${esc(r.g)}">${esc(r.g)}</span>${sl}</span>${resc ? `<span class="warn" title="${esc(t("scr.rescuedTitle", { task: resc }))}">↺</span>` : "<span></span>"}<small class="meta" title="${esc(names)}">${t("scr.nRxns", { n: r.rxns.length })}${r.relaxed ? " *" : ""}</small><span class="val">${Math.round(100 * r.x)} %</span><button class="link" data-ko="${esc(r.g)}" title="${esc(t("scr.addTitle"))}">✂</button></div>`;
  };
  const slRows = pert.length ? rows.filter((r) => r.x < 0.95 && r.wt >= 0.95) : [];
  const essRest = ess.filter((r) => !(pert.length && r.wt >= 0.95));
  const redRest = red.filter((r) => !(pert.length && r.wt >= 0.95));
  const none = rows.filter((r) => r.x >= 0.95).map((r) => r.g).concat(free).sort();
  out.innerHTML = `<div class="note">${t("scr.summary", { n: rows.length + free.length, lp: res.length, s: ((performance.now() - t0) / 1000).toFixed(0), ess: ess.length, red: red.length, ctx: esc(ctx?.name || t("ctx.none")) })}${res.length < list.length ? " " + t("scr.stopped") : ""}${pert.length ? "<br>" + t("scr.bgNote", { list: esc(S.perturb.map((p) => (p.type === "gene" ? geneSymbol(p.ref) : S.model.rxns[p.ref].id) + (p.a > 0 ? ` ${Math.round(100 * p.a)} %` : "")).join(", ")), sl: slRows.length }) : ""}</div>`
    + (slRows.length ? `<details class="scr-group sl-top" open><summary>${t("scr.slGroup")} (${slRows.length})</summary><div class="scr-list">${slRows.map(row).join("")}</div></details>` : "")
    + (essRest.length ? `<details class="scr-group"${slRows.length ? "" : " open"}><summary>${t("scr.ess")} (${essRest.length})</summary><div class="scr-list">${essRest.map(row).join("")}</div></details>` : "")
    + (redRest.length ? `<details class="scr-group"><summary>${t("scr.red")} (${redRest.length})</summary><div class="scr-list">${redRest.map(row).join("")}</div></details>` : "")
    + (none.length ? `<details class="scr-group"><summary>${t("scr.none", { n: none.length })}</summary><div class="scr-list"><p class="meta">${none.map(esc).join(", ")}</p></div></details>` : "")
    + (rows.some((r) => rescued.has(r.g)) ? `<p class="meta">${t("scr.rescuedNote")}</p>` : "")
    + (rows.some((r) => r.relaxed) ? `<p class="meta">${t("scr.relaxedNote")}</p>` : "");
  out.querySelectorAll("[data-ko]").forEach((b) => { b.onclick = () => addPerturb("gene", b.dataset.ko); });
  out.querySelectorAll("[data-gene]").forEach((b) => { b.onclick = () => { resetTrail(); S.sel = { type: "gene", sym: b.dataset.gene }; renderDetails(); }; });
}

/**
 * Medium screen: leave out each component of the medium, one by one, and see which ones lower the objective. With
 * knockouts in the list it runs on top of them, and the nutrients the unperturbed cell does not need are flagged SL
 * (the cell depends on them only because of the knockouts: a synthetic-lethal pair of one gene and one nutrient).
 */
async function nutrientScreen() {
  const out = $("nutOut"), f = frame();
  if (S.mode !== "steady" || !f || f.status !== "optimal") { out.innerHTML = `<div class="note">${t("scr.needSteady")}</div>`; return; }
  if (!(Math.abs(f.objective) > 1e-12)) { out.innerHTML = `<div class="note">${t("nut.noGrowth")}</div>`; return; }
  const pert = [...perturbActivities()], pref = "pertRef" in f ? f.pertRef : f.ref;
  const name = (m) => S.model.bases[S.model.mets[m].b].n;
  const mets = S.supplies.filter((it) => !it.unlimited && it.conc > 0).map((it) => it.met);
  const cfg = { ...S.cfg, perturb: pert, fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  const refV = pert.length ? (pref?.v || f.v) : null;
  S.screening = { stop: false };
  $("nutScreen").textContent = t("scr.stop");
  const t0 = performance.now();
  let res, wt = null;
  try {
    res = await S.sim.screenMedium(cfg, S.supplies, mets, (done, total) => {
      out.innerHTML = `<p class="meta">${t("nut.progress", { done, total })}</p>`; setProgress(done / total); return !S.screening.stop;
    }, refV);
    if (pert.length && pref && Math.abs(pref.objective) > 1e-12 && !S.screening.stop) {
      wt = await S.sim.screenMedium({ ...cfg, perturb: [], fluxCaps: [] }, S.supplies, mets, (done, total) => {
        out.innerHTML = `<p class="meta">${t("nut.wtProgress", { n: mets.length })}</p>`; setProgress(done / total); return !S.screening.stop;
      });
    }
  } catch (err) { out.innerHTML = `<div class="note err">${esc(err.message)}</div>`; }
  S.screening = null; $("nutScreen").textContent = t("nut.button"); setProgress(null);
  if (!res) return;
  const rows = res.map((r, i) => ({ m: mets[i], x: r.objective / f.objective, wt: wt && wt[i] ? wt[i].objective / pref.objective : undefined, relaxed: r.relaxed }))
    .sort((a, b) => a.x - b.x);
  const ess = rows.filter((r) => r.x < 0.01), red = rows.filter((r) => r.x >= 0.01 && r.x < 0.95), none = rows.filter((r) => r.x >= 0.95);
  const slRows = pert.length ? rows.filter((r) => r.x < 0.95 && r.wt >= 0.95) : [];
  const essRest = ess.filter((r) => !(pert.length && r.wt >= 0.95));
  const redRest = red.filter((r) => !(pert.length && r.wt >= 0.95));
  const row = (r) => {
    const sl = r.wt === undefined ? "" : r.wt >= 0.95 ? `<b class="slb" title="${esc(t("nut.slTitle", { wt: Math.round(100 * r.wt) }))}">SL</b>` : `<small class="meta" title="${esc(t("nut.wtTitle"))}"> (${Math.round(100 * r.wt)} %)</small>`;
    return `<div class="scr-row"><span><span class="linkish" data-met="${r.m}">${esc(name(r.m))}</span>${sl}</span><span></span><small class="meta">${r.relaxed ? "*" : ""}</small><span class="val">${Math.round(100 * r.x)} %</span><span></span></div>`;
  };
  out.innerHTML = `<div class="note">${t("nut.summary", { n: rows.length, s: ((performance.now() - t0) / 1000).toFixed(0), ess: ess.length, red: red.length })}${res.length < mets.length ? " " + t("scr.stopped") : ""}${pert.length ? "<br>" + t("nut.bgNote", { list: esc(S.perturb.map((p) => (p.type === "gene" ? geneSymbol(p.ref) : S.model.rxns[p.ref].id) + (p.a > 0 ? ` ${Math.round(100 * p.a)} %` : "")).join(", ")), sl: slRows.length }) : ""}</div>`
    + (slRows.length ? `<details class="scr-group sl-top" open><summary>${t("nut.slGroup")} (${slRows.length})</summary><div class="scr-list">${slRows.map(row).join("")}</div></details>` : "")
    + (essRest.length ? `<details class="scr-group"${slRows.length ? "" : " open"}><summary>${t("nut.ess")} (${essRest.length})</summary><div class="scr-list">${essRest.map(row).join("")}</div></details>` : "")
    + (redRest.length ? `<details class="scr-group"><summary>${t("scr.red")} (${redRest.length})</summary><div class="scr-list">${redRest.map(row).join("")}</div></details>` : "")
    + (none.length ? `<details class="scr-group"><summary>${t("nut.none", { n: none.length })}</summary><div class="scr-list"><p class="meta">${none.map((r) => esc(name(r.m))).join(", ")}</p></div></details>` : "")
    + (rows.some((r) => r.relaxed) ? `<p class="meta">${t("scr.relaxedNote")}</p>` : "");
  out.querySelectorAll("[data-met]").forEach((b) => { b.onclick = () => { resetTrail(); S.sel = { type: "met", met: +b.dataset.met }; renderDetails(); }; });
}

// ------------------------------------------------ differential screens (Compare tab) ----
/** Reconstruct a solver-ready state from captured scenario settings without touching the UI. */
function stateFromSettings(o, scFrame, label) {
  const L = modelLookups(S.model);
  const supplies = [];
  for (const c of o.medium.components) {
    const m = L.met.get(c.met);
    if (m !== undefined && !S.model.mets[m].removed) supplies.push({ met: m, conc: +c.conc, conc0: +(c.conc0 ?? c.conc), vmax: +c.vmax, km: +c.km, unlimited: !!c.unlimited, hold: !!c.hold, forced: !!c.forced });
  }
  const measItems = [];
  for (const x of o.measured.items) { const m = L.met.get(x.met); if (m !== undefined && S.sim.exchanges.has(m)) measItems.push({ met: m, rate: +x.rate }); }
  const trace = MEASURED_SETS.find((x) => x.id === o.measured.set)?.trace;
  const ctxId = o.context?.id || null;
  const ctx = ctxId ? (S.ctxData?.byId.get(ctxId) || o.context?.user || null) : null;
  const ctxMode = o.context?.mode || "complex";
  const off = ctx ? offGenes(ctx, S.base.model.genes) : new Set();
  const block = ctx ? blockedReactions(S.model, off, { complexes: ctxMode === "complex" }) : null;
  const levels = new Map(), touched = new Set(), pertMap = new Map(), koGenes = new Set();
  for (const p of o.perturbations) {
    if (p.type === "gene") {
      levels.set(p.target, Math.min(levels.get(p.target) ?? 1, +p.activity));
      if (+p.activity <= 0) koGenes.add(p.target);
      for (const j of S.search.geneRxns.get(p.target) || []) touched.add(j);
    }
  }
  for (const j of touched) { const a = gprActivity(S.model.rxns[j].g, levels); if (a < 1) pertMap.set(j, a); }
  for (const p of o.perturbations) {
    if (p.type === "rxn" && +p.activity < 1) { const j = L.rxn.get(p.target); if (j !== undefined && !S.model.rxns[j].removed) pertMap.set(j, Math.min(pertMap.get(j) ?? 1, +p.activity)); }
  }
  const pert = [...pertMap];
  const bgClosed = new Set(pert.filter(([, a]) => a <= 0).map(([j]) => j));
  const oj = L.rxn.get(o.objective.reaction);
  const s2 = o.objective.secondary, sj = s2 ? L.rxn.get(s2.reaction) : undefined;
  const cfg = {
    objective: oj !== undefined && !S.model.rxns[oj].removed ? oj : Math.max(0, S.index.biomassRxn),
    maximize: o.objective.maximize !== false,
    parsimonious: o.objective.parsimonious !== false,
    secondary: sj !== undefined && !S.model.rxns[sj].removed && sj !== oj ? { rxn: sj, maximize: s2.maximize !== false, frac: Math.min(1, Math.max(0, +s2.keep || 0)) } : null,
    perturb: pert,
    measured: { items: measItems, tol: +o.measured.tol || 0, ngam: +o.measured.ngam || 0, trace },
    context: block ? { id: ctxId, mode: ctxMode, block } : undefined,
  };
  const pref = "pertRef" in scFrame ? scFrame.pertRef : scFrame.ref;
  return { name: label, cfg, supplies, off, blocked: new Set(block || []), koGenes, bgClosed, f: scFrame, obj: scFrame.objective, refV: pert.length ? (pref?.v || scFrame.v) : null };
}

function stateFromCurrent(f, label) {
  const pert = [...perturbActivities()], pref = "pertRef" in f ? f.pertRef : f.ref;
  const ctx = currentContext(), off = ctx ? offGenes(ctx, S.base.model.genes) : new Set();
  const koGenes = new Set(S.perturb.filter((p) => p.type === "gene" && p.a <= 0).map((p) => p.ref));
  const bgClosed = new Set(pert.filter(([, a]) => a <= 0).map(([j]) => j));
  const cfg = {
    ...S.cfg, perturb: pert, fluxCaps: protCapsPlan().fluxCaps,
    measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined,
  };
  return { name: label, cfg, supplies: S.supplies, off, blocked: new Set(S.ctxBlock || []), koGenes, bgClosed, f, obj: f.objective, refV: pert.length ? (pref?.v || f.v) : null };
}

/** Pair (A reference, B current) for the differential screens in the Compare tab. */
function diffPair() {
  const f = frame();
  if (S.mode !== "steady" || !f || f.status !== "optimal") return { error: t("scr.needSteady") };
  if (!(Math.abs(f.objective) > 1e-12)) return { error: t("nut.noGrowth") };
  const sc = compare.current();
  if (sc) {
    if (sc.opsKey !== opsKey()) return { error: t("diff.modelsDiffer") };
    if (sc.settings.mode === "dynamic") return { error: t("scr.needSteady") };
    const sf = sc.result.frames[sc.result.frames.length - 1];
    if (!sf || sf.status !== "optimal" || !(Math.abs(sf.objective) > 1e-12)) return { error: t("diff.refNoGrowth", { name: esc(sc.name) }) };
    return { A: stateFromSettings(sc.settings, sf, sc.name), B: stateFromCurrent(f, compare.shownName()) };
  }
  if (S.perturb.length) {
    const pref = "pertRef" in f ? f.pertRef : f.ref;
    if (!pref || pref.status !== "optimal" || !(Math.abs(pref.objective) > 1e-12)) return { error: t("diff.refNoGrowth", { name: esc(t("diff.wt")) }) };
    const lbl = S.perturb.map((p) => (p.type === "gene" ? geneSymbol(p.ref) : S.model.rxns[p.ref].id) + (p.a > 0 ? ` ${Math.round(100 * p.a)} %` : "")).join(", ");
    const B = stateFromCurrent(f, lbl);
    const A = { ...B, name: t("diff.wt"), cfg: { ...B.cfg, perturb: [], fluxCaps: [] }, koGenes: new Set(), bgClosed: new Set(), f: pref, obj: pref.objective, refV: null };
    return { A, B };
  }
  return { error: t("diff.needPair") };
}

/** Auxotrophy screen (A → B): which non-essential nutrients in A become essential in B. */
async function compareNutrientScreen() {
  const out = $("cmpScreenOut"), pair = diffPair();
  if (pair.error) { out.innerHTML = `<div class="note">${pair.error}</div>`; return; }
  const { A, B } = pair;
  const name = (m) => S.model.bases[S.model.mets[m].b].n;
  const metsB = B.supplies.filter((it) => !it.unlimited && it.conc > 0).map((it) => it.met);
  const setA = new Set(A.supplies.filter((it) => !it.unlimited && it.conc > 0).map((it) => it.met));
  const mets = metsB.filter((m) => setA.has(m));
  if (!mets.length) { out.innerHTML = `<div class="note">${t("diff.noSharedMets")}</div>`; return; }
  const mediaDiffer = mets.length < metsB.length || mets.length < setA.size;
  S.screening = { stop: false };
  $("cmpNutScreen").textContent = t("scr.stop");
  const t0 = performance.now();
  let resB, resA;
  try {
    resB = await S.sim.screenMedium(B.cfg, B.supplies, mets, (done, total) => {
      out.innerHTML = `<p class="meta">${t("diff.nutProg", { who: esc(B.name), done, total })}</p>`; setProgress(done / (2 * total)); return !S.screening.stop;
    }, B.refV);
    if (!S.screening.stop && resB.length === mets.length) {
      resA = await S.sim.screenMedium(A.cfg, A.supplies, mets, (done, total) => {
        out.innerHTML = `<p class="meta">${t("diff.nutProg", { who: esc(A.name), done, total })}</p>`; setProgress(0.5 + done / (2 * total)); return !S.screening.stop;
      }, A.refV);
    }
  } catch (err) { out.innerHTML = `<div class="note err">${esc(err.message)}</div>`; }
  S.screening = null; $("cmpNutScreen").textContent = t("diff.nutBtn"); setProgress(null);
  if (!resB || !resA || resA.length !== mets.length) return;
  const rows = mets.map((m, i) => ({ m, a: resA[i].objective / A.obj, b: resB[i].objective / B.obj, relaxed: resA[i].relaxed || resB[i].relaxed }));
  const onlyB = rows.filter((r) => r.a >= 0.95 && r.b < 0.95).sort((p, q) => p.b - q.b);
  const onlyA = rows.filter((r) => r.a < 0.95 && r.b >= 0.95).sort((p, q) => p.a - q.a);
  const both = rows.filter((r) => r.a < 0.95 && r.b < 0.95).sort((p, q) => p.b - q.b);
  const neither = rows.filter((r) => r.a >= 0.95 && r.b >= 0.95);
  const row = (r) => `<div class="scr-row diff-row"><span><span class="linkish" data-met="${r.m}">${esc(name(r.m))}</span></span><span class="val">${Math.round(100 * r.a)} % → ${Math.round(100 * r.b)} %${r.relaxed ? " *" : ""}</span><button class="link" data-zero="${r.m}" title="${esc(t("diff.tryZero"))}">0</button></div>`;
  out.innerHTML = `<div class="note">${t("diff.nutSummary", { a: esc(A.name), b: esc(B.name), n: mets.length, s: ((performance.now() - t0) / 1000).toFixed(1), onlyB: onlyB.length, onlyA: onlyA.length })}${mediaDiffer ? "<br>" + t("diff.mediaNote") : ""}</div>`
    + (onlyB.length ? `<details class="scr-group sl-top" open><summary>${t("diff.onlyB", { b: esc(B.name) })} (${onlyB.length})</summary><div class="scr-list">${onlyB.map(row).join("")}</div></details>` : `<p class="meta">${t("diff.noNewNut", { b: esc(B.name) })}</p>`)
    + (onlyA.length ? `<details class="scr-group" open><summary>${t("diff.onlyA", { a: esc(A.name) })} (${onlyA.length})</summary><div class="scr-list">${onlyA.map(row).join("")}</div></details>` : "")
    + (both.length ? `<details class="scr-group"><summary>${t("diff.bothNut")} (${both.length})</summary><div class="scr-list">${both.map(row).join("")}</div></details>` : "")
    + (neither.length ? `<details class="scr-group"><summary>${t("diff.neitherNut", { n: neither.length })}</summary><div class="scr-list"><p class="meta">${neither.map((r) => esc(name(r.m))).join(", ")}</p></div></details>` : "");
  out.querySelectorAll("[data-met]").forEach((b) => { b.onclick = () => { resetTrail(); S.sel = { type: "met", met: +b.dataset.met }; renderDetails(); }; });
  out.querySelectorAll("[data-zero]").forEach((b) => {
    b.onclick = () => {
      const it = S.supplies.find((x) => x.met === +b.dataset.zero);
      if (!it || it.unlimited) return;
      it.conc = 0; renderSupplies(); changed();
    };
  });
}

/** Synthetic-lethality gene screen (A → B): genes dispensable in A that become essential in B (and vice versa). */
async function compareGeneScreen() {
  const out = $("cmpScreenOut"), pair = diffPair();
  if (pair.error) { out.innerHTML = `<div class="note">${pair.error}</div>`; return; }
  const { A, B } = pair;
  const groupsFor = (st) => {
    const offBg = new Set([...st.off, ...st.koGenes]);
    const groups = new Map();
    for (const [sym, rx] of S.search.geneRxns) {
      if (st.off.has(sym) || st.koGenes.has(sym) || !rx.some((j) => Math.abs(st.f.v[j]) > 1e-9)) continue;
      const levels = new Map([...offBg].map((g) => [g, 0])); levels.set(sym, 0);
      const lost = rx.filter((j) => !st.blocked.has(j) && !st.bgClosed.has(j) && gprActivity(S.model.rxns[j].g, levels) === 0).sort((a, b) => a - b);
      if (!lost.length) continue;
      const key = lost.join(",");
      if (!groups.has(key)) groups.set(key, { rxns: Int32Array.from(lost), genes: [] });
      groups.get(key).genes.push(sym);
    }
    return [...groups.values()];
  };
  const listB = groupsFor(B), listA = groupsFor(A);
  S.screening = { stop: false };
  $("cmpGeneScreen").textContent = t("scr.stop");
  const t0 = performance.now();
  let resB, resA;
  try {
    resB = await S.sim.screenKnockouts(B.cfg, B.supplies, listB.map((g) => g.rxns), (done, total) => {
      out.innerHTML = `<p class="meta">${t("diff.geneProg", { who: esc(B.name), done, total })}</p>`; setProgress(done / (2 * Math.max(1, total))); return !S.screening.stop;
    }, B.refV);
    if (!S.screening.stop && resB.length === listB.length) {
      resA = await S.sim.screenKnockouts(A.cfg, A.supplies, listA.map((g) => g.rxns), (done, total) => {
        out.innerHTML = `<p class="meta">${t("diff.geneProg", { who: esc(A.name), done, total })}</p>`; setProgress(0.5 + done / (2 * Math.max(1, total))); return !S.screening.stop;
      }, A.refV);
    }
  } catch (err) { out.innerHTML = `<div class="note err">${esc(err.message)}</div>`; }
  S.screening = null; $("cmpGeneScreen").textContent = t("diff.geneBtn"); setProgress(null);
  if (!resB || !resA || resA.length !== listA.length) return;
  const mapA = new Map(), mapB = new Map();
  resA.forEach((r, i) => { for (const g of listA[i].genes) mapA.set(g, r.objective / A.obj); });
  resB.forEach((r, i) => { for (const g of listB[i].genes) mapB.set(g, r.objective / B.obj); });
  const all = new Set([...mapA.keys(), ...mapB.keys()]);
  const rows = [];
  for (const g of all) {
    if (A.koGenes.has(g) || B.koGenes.has(g)) continue; // already knocked out by the user
    rows.push({ g, a: mapA.get(g) ?? 1, b: mapB.get(g) ?? 1 });
  }
  const onlyB = rows.filter((r) => r.a >= 0.95 && r.b < 0.95).sort((p, q) => p.b - q.b);
  const onlyA = rows.filter((r) => r.a < 0.95 && r.b >= 0.95).sort((p, q) => p.a - q.a);
  const both = rows.filter((r) => r.a < 0.95 && r.b < 0.95).sort((p, q) => p.b - q.b);
  const row = (r) => `<div class="scr-row diff-row"><span><span class="linkish" data-gene="${esc(r.g)}">${esc(r.g)}</span></span><span class="val">${Math.round(100 * r.a)} % → ${Math.round(100 * r.b)} %</span><button class="link" data-ko="${esc(r.g)}" title="${esc(t("scr.addTitle"))}">✂</button></div>`;
  out.innerHTML = `<div class="note">${t("diff.geneSummary", { a: esc(A.name), b: esc(B.name), s: ((performance.now() - t0) / 1000).toFixed(1), onlyB: onlyB.length, onlyA: onlyA.length })}</div>`
    + (onlyB.length ? `<details class="scr-group sl-top" open><summary>${t("diff.slB", { b: esc(B.name) })} (${onlyB.length})</summary><div class="scr-list">${onlyB.map(row).join("")}</div></details>` : `<p class="meta">${t("diff.noNewGene", { b: esc(B.name) })}</p>`)
    + (onlyA.length ? `<details class="scr-group" open><summary>${t("diff.slA", { a: esc(A.name) })} (${onlyA.length})</summary><div class="scr-list">${onlyA.map(row).join("")}</div></details>` : "")
    + (both.length ? `<details class="scr-group"><summary>${t("diff.bothGene")} (${both.length})</summary><div class="scr-list">${both.map(row).join("")}</div></details>` : "");
  out.querySelectorAll("[data-ko]").forEach((b) => { b.onclick = () => addPerturb("gene", b.dataset.ko); });
  out.querySelectorAll("[data-gene]").forEach((b) => { b.onclick = () => { resetTrail(); S.sel = { type: "gene", sym: b.dataset.gene }; renderDetails(); }; });
}

/**
 * Phase plane of one medium metabolite: the objective as its maximum uptake goes from 0 to about three times the
 * current one, with the stretches where the same bound limits the objective (its "regimes").
 */
async function phasePlane(m) {
  const out = $("ppOut"), f = frame();
  if (!out) return;
  if (S.mode !== "steady" || !f || f.status !== "optimal") { out.innerHTML = `<div class="note">${t("scr.needSteady")}</div>`; return; }
  const it = S.supplies.find((x) => x.met === m), e = S.sim.exchanges.get(m);
  const cap = it.unlimited ? Infinity : uptakeCapacity(it.conc, it.vmax, it.km), now = Math.max(0, f.v[e.rxn] * e.dir);
  const xmax = Math.min(cap, Math.max(3 * now, 0.05)), N = 24, xs = Array.from({ length: N + 1 }, (_, i) => (xmax * i) / N);
  const cfg = { ...S.cfg, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  out.innerHTML = `<p class="meta">${t("pp.busy")}</p>`;
  const seq = (S.ppSeq = (S.ppSeq || 0) + 1), sel = S.sel; // stop if the details panel moves on
  const pts = await S.sim.phasePlane(cfg, S.supplies, m, xs, (i, n) => { if ($("ppOut")) $("ppOut").innerHTML = `<p class="meta">${t("pp.progress", { i, n })}</p>`; setProgress(i / n); return S.sel === sel && S.ppSeq === seq; });
  setProgress(null);
  if (!$("ppOut") || S.sel !== sel || S.ppSeq !== seq) return;
  // regimes, from the curve itself: where it rises, the metabolite varied is what limits (its marginal value is the
  // slope); where it is flat, the bound that limits the objective there (most frequent over the stretch, since a
  // degenerate LP can name a different bound at each point)
  const name = S.model.bases[S.model.mets[m].b].n, ytop = Math.max(1e-12, ...pts.map((p) => p.objective));
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const a0 = pts[i - 1], a1 = pts[i];
    let l;
    if (a0.status !== "optimal" || a1.status !== "optimal") l = t(S.measured.items.length ? "pp.infeasibleMeas" : "pp.infeasible");
    else {
      const slope = (a1.objective - a0.objective) / (a1.x - a0.x);
      l = slope > 1e-4 * ytop / (xmax || 1) ? t("pp.self", { n: name }) : a1.limit ? limitLabel(a1.limit, a1) : t("pp.none");
    }
    segs.push({ l, x0: a0.x, x1: a1.x, rise: l === t("pp.self", { n: name }) ? (a1.objective - a0.objective) / (a1.x - a0.x) : 0 });
  }
  const reg = [];
  for (const g of segs) { const last = reg.at(-1); if (last && last.l === g.l) { last.x1 = g.x1; last.rise.push(g.rise); } else reg.push({ l: g.l, x0: g.x0, x1: g.x1, rise: [g.rise] }); }
  for (const r of reg) if (r.l === t("pp.self", { n: name })) r.l += t("pp.slope", { x: fmtFlux(r.rise.reduce((s, x) => s + x, 0) / r.rise.length) });
  const W = 300, H = 150, P = { l: 40, r: 8, t: 8, b: 26 }, ymax = ytop * 1.05;
  const X = (x) => P.l + ((W - P.l - P.r) * x) / (xmax || 1), Y = (y) => H - P.b - ((H - P.t - P.b) * y) / ymax;
  let path = "", pen = false; // gaps where there is no solution
  for (const p of pts) { if (p.status !== "optimal") { pen = false; continue; } path += `${pen ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.objective).toFixed(1)}`; pen = true; }
  const shades = reg.map((r, i) => `<rect x="${X(r.x0)}" y="${P.t}" width="${Math.max(1, X(r.x1) - X(r.x0))}" height="${H - P.t - P.b}" fill="var(--panel2)" opacity="${i % 2 ? 0.9 : 0}"><title>${esc(r.l)}</title></rect>`).join("");
  const unit = isGrowthRxn(S.model.rxns[S.cfg.objective]) ? "h⁻¹" : "mmol/gDW/h";
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(t("pp.button"))}" style="font-size:10px">
    ${shades}<line x1="${P.l}" y1="${H - P.b}" x2="${W - P.r}" y2="${H - P.b}" stroke="var(--line)"/><line x1="${P.l}" y1="${P.t}" x2="${P.l}" y2="${H - P.b}" stroke="var(--line)"/>
    <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2"/>
    ${now > 0 && now <= xmax ? `<line x1="${X(now)}" y1="${P.t}" x2="${X(now)}" y2="${H - P.b}" stroke="var(--hot)" stroke-dasharray="3 3"><title>${esc(t("pp.now"))}</title></line>` : ""}
    <text x="${P.l - 4}" y="${P.t + 8}" text-anchor="end" fill="var(--muted)">${fmtFlux(ymax / 1.05)}</text><text x="${P.l - 4}" y="${H - P.b}" text-anchor="end" fill="var(--muted)">0</text>
    <text x="${P.l}" y="${H - 8}" fill="var(--muted)">0</text><text x="${W - P.r}" y="${H - 8}" text-anchor="end" fill="var(--muted)">${fmtFlux(xmax)}</text>
    <text x="${(P.l + W - P.r) / 2}" y="${H - 2}" text-anchor="middle" fill="var(--muted)">${esc(t("pp.xAxis", { n: S.model.bases[S.model.mets[m].b].n }))}</text></svg>`;
  const ppHtml = `<h4>${t("pp.head")}${small(t("pp.yAxis", { u: unit }))}</h4>${svg}<div class="pp-reg">${reg.map((r) => `<div><b>${fmtFlux(r.x0)}–${fmtFlux(r.x1)}</b>: ${esc(r.l)}</div>`).join("")}</div><p class="meta">${t("pp.note")}</p>`;
  if (!S.phasePlaneCache || S.phasePlaneCache.result !== S.result || S.phasePlaneCache.frameIdx !== S.frameIdx) {
    S.phasePlaneCache = { result: S.result, frameIdx: S.frameIdx, map: new Map() };
  }
  S.phasePlaneCache.map.set(m, ppHtml);
  out.innerHTML = ppHtml;
}

/**
 * Inside a pathway, with a cofactor chosen in "Lines": per reaction, how much of that cofactor it makes or uses
 * (|sum of coefficient x flux| over all compartments, so transports cancel out; redox carriers weighted in electron
 * pairs as in the global map). Reactions without the cofactor get 0 and are drawn as inactive. null otherwise.
 */
function cofactorRxnFlux(f, q) {
  const w = q === "redox" ? REDOX_PAIRS : COFACTOR_Q[q] ? Object.fromEntries(COFACTOR_Q[q].map((n) => [n, 1])) : null;
  if (!w || !f?.v) return null;
  const key = q + "|" + S.frameIdx;
  if (f.qfluxCache?.key === key) return f.qfluxCache.v;
  const { model } = S, out = new Float64Array(model.rxns.length);
  model.rxns.forEach((r, j) => {
    const v = f.v[j];
    if (!v) return;
    let net = 0;
    r.m.forEach((mi, k) => { const x = w[model.bases[model.mets[mi].b].n]; if (x) net += x * r.c[k]; });
    out[j] = Math.abs(net * v) < 1e-12 ? 0 : Math.abs(net * v);
  });
  f.qfluxCache = { key, v: out };
  return out;
}

/** Readable name of a limiting bound (from FbaProblem._limits). */
function limitLabel(L, f) {
  const { model } = S;
  if (L.j < 0) { const it = f?.srcItems?.[-1 - L.j]; return t("lim.injection", { n: it ? S.index.metName(it.met) : "?" }); }
  const ex = [...S.sim.exchanges].find(([, e]) => e.rxn === L.j);
  let txt;
  if (ex) {
    const n = model.bases[model.mets[ex[0]].b].n, upt = L.half * ex[1].dir > 0;
    txt = t(L.kind === "closed" ? "lim.exClosed" : L.kind === "ub" ? (upt ? "lim.maxUptake" : "lim.maxSecretion") : upt ? "lim.minUptake" : "lim.minSecretion", { n });
  } else {
    const n = model.rxns[L.j].n;
    txt = t(L.kind === "closed" ? "lim.closed" : L.kind === "ub" ? (L.half > 0 ? "lim.maxFwd" : "lim.maxRev") : L.half > 0 ? "lim.minFwd" : "lim.minRev", { n });
  }
  if (L.kind === "closed" && S.ctxBlock && (S.ctxBlockSet ??= new Set(S.ctxBlock)).has(L.j)) txt += t("lim.byCtx");
  else if (S.result?.pert?.has(L.j)) txt += t("lim.byKo");
  return txt;
}

/** Metabolites whose free supply would raise the objective most (shadow prices), one per value: the smallest molecule. */
function metValueHtml(f) {
  if (!f.metValue) return "";
  const { model } = S, nAtoms = (fm) => (fm || "").match(/\d+|[A-Z]/g)?.reduce((s, x) => s + (/\d/.test(x) ? +x - 1 : 1), 0) ?? 999;
  const groups = new Map();
  model.mets.forEach((m, i) => {
    const v = f.metValue[i];
    if (!(v > 1e-9) || m.removed) return;
    const b = model.bases[m.b];
    if (!/^([A-Z][a-z]?\d*)+$/.test(b.f || "")) return; // no formula: pools, macromolecules
    const key = v.toPrecision(4), cur = groups.get(key), size = nAtoms(b.f);
    if (!cur) groups.set(key, { i, v, size, all: [i] });
    else {
      cur.all.push(i);
      if (size < cur.size || (size === cur.size && m.c === "c")) { cur.i = i; cur.size = size; }
    }
  });
  const top = [...groups.values()].sort((a, b) => b.v - a.v).slice(0, 5);
  if (!top.length) return "";
  const mx = top[0].v, mn = top[top.length - 1].v;
  // Shadow prices can span 2+ orders of magnitude when a trace biomass precursor (tiny stoichiometric
  // coefficient, e.g. 0.001) is limiting: use a log bar scale so #2..#5 stay readable alongside #1.
  const useLog = mx / Math.max(mn, 1e-9) > 15;
  const shareOf = (v) => (useLog ? Math.log1p(v) / Math.log1p(mx) : v / mx);
  return `<h4>${t("sum.metValue")}${small(t("sum.metValueUnit") + (useLog ? " · log" : ""))}</h4>`
    + bars(top.map((g) => {
      const main = S.index.metName(g.i);
      const others = g.all.filter((k) => k !== g.i).map((k) => S.index.metName(k));
      const label = others.length ? `${main} · ${t("sum.metValueMore", { n: others.length })}` : main;
      const tip = others.length
        ? t("sum.metValueEqTip", { main, val: "+" + fmtFlux(g.v), list: others.slice(0, 6).join(", ") + (others.length > 6 ? "…" : "") })
        : `${main}: +${fmtFlux(g.v)} ${t("sum.metValueUnit")}`;
      return [label, "+" + fmtFlux(g.v), `met:${g.i}`, shareOf(g.v), tip];
    }), "linear-gradient(90deg,#5fd38d,#ffbe3c)")
    + `<p class="meta">${t("sum.metValueNote")}</p>`;
}

/**
 * Energy and redox balance: which pathways produce and consume ATP, NADH and NADPH (all compartments summed, so
 * transports between compartments cancel out).
 */
const COFACTORS = { ATP: ["ATP"], NADH: ["NADH"], NADPH: ["NADPH"] };
function cofactorBalance(f, key) {
  const { model } = S, names = new Set(COFACTORS[key]);
  const byPath = new Map(), byRxn = [];
  let made = 0, used = 0;
  model.rxns.forEach((r, j) => {
    const v = f.v[j];
    if (!v || r.removed) return;
    let net = 0;
    r.m.forEach((mi, q) => { if (names.has(model.bases[model.mets[mi].b].n)) net += r.c[q] * v; });
    if (Math.abs(net) < 1e-9) return;
    if (net > 0) made += net; else used -= net;
    const o = byPath.get(r.ss) || { made: 0, used: 0 };
    if (net > 0) o.made += net; else o.used -= net;
    byPath.set(r.ss, o);
    byRxn.push([j, net]);
  });
  return { made, used, byPath, byRxn };
}
function cofactorHtml(f) {
  const key = S.cofTab || "ATP", b = cofactorBalance(f, key);
  if (!b.made && !b.used) return "";
  const rows = (sel, tot) => [...b.byPath].map(([ss, o]) => [ss, sel(o)]).filter(([, x]) => x > 1e-9).sort((a, c) => c[1] - a[1]).slice(0, 6)
    .map(([ss, x]) => [S.model.subsystems[ss], `${fmtFlux(x)} · ${Math.round((100 * x) / tot)} %`, `sub:${ss}`, x / tot]);
  return `<h4>${t("cof.title")}${small(t("cof.unit"))}</h4><div class="tabs cof-tabs">${Object.keys(COFACTORS).map((k) => `<button data-cof="${k}" class="${k === key ? "on" : ""}">${k}</button>`).join("")}</div>
    <div class="meta">${t("cof.total", { x: fmtFlux(b.made), c: key })}</div>
    <h5>${t("cof.made")}</h5>${bars(rows((o) => o.made, b.made), "#5fd38d")}<h5>${t("cof.used")}</h5>${bars(rows((o) => o.used, b.used), "#ff9f5a")}`;
}

/** A few plain sentences about the result, built from the same numbers as the panels below. */
/**
 * What a marked regulon is doing, for the summary sidebar. A regulon can hold hundreds of reactions
 * (ArcA reaches 291), so the list is the ones carrying flux in the current solution, largest first:
 * those are the steps where the regulator is actually able to change something. The rest are counted.
 */
const fmtFc = (x) => (Math.abs(x) < 0.005 ? "0.00" : (x > 0 ? "+" : "−") + Math.abs(x).toFixed(2));

/**
 * Metric cards for a SUBSET of the network, so that zooming into a regulon or a pathway stops reporting the
 * whole model. A reader who has narrowed the view down to 40 reactions is asking about those 40; growth and
 * the model-wide reaction count answer a question they did not ask, and reading them as if they described
 * the subset is an easy mistake to make.
 *
 * @param rxns iterable of reaction indices
 * @param f    the frame, or null when nothing has been solved
 */
function scopeCards(rxns, f) {
  const list = [...rxns].filter((j) => S.model.rxns[j] && !S.model.rxns[j].removed);
  if (!list.length) return "";
  if (!f?.v) {
    return `<div class="cards"><div class="card"><div class="lbl">${t("scope.reactions")}</div>`
      + `<div class="big">${list.length}</div></div></div>`
      + `<p class="hint">${t("scope.noRun")}</p>`;
  }
  let carried = 0, active = 0, maxAbs = 0, top = -1;
  for (const j of list) {
    const x = Math.abs(f.v[j]);
    carried += x;
    if (x > 1e-9) active++;
    if (x > maxAbs) { maxAbs = x; top = j; }
  }
  let total = 0;
  for (let j = 0; j < f.v.length; j++) total += Math.abs(f.v[j]);
  const share = total > 0 ? (100 * carried) / total : 0;
  // which pathways this subset falls in, busiest first: a regulon usually spans several
  const bySs = new Map();
  for (const j of list) {
    const ss = S.model.rxns[j].ss;
    if (!(ss >= 0)) continue;
    bySs.set(ss, (bySs.get(ss) || 0) + Math.abs(f.v[j]));
  }
  const paths = [...bySs].filter(([, v]) => v > 1e-9).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([ss]) => ({ ss, name: S.model.subsystems[ss] })).filter((p) => p.name);
  const linkSpans = S.sel?.type === "regulon" || (paths.length > 1);
  const spansHtml = paths.length
    ? paths.map((p) => (linkSpans ? `<span class="linkish" data-go="sub:${p.ss}">${esc(p.name)}</span>` : esc(p.name))).join(", ")
    : "";
  return `<div class="cards">`
    + `<div class="card"><div class="lbl">${t("scope.active")}</div><div class="big">${active}<small>${t("sum.of", { n: list.length })}</small></div></div>`
    + `<div class="card"><div class="lbl">${t("scope.flux")}</div><div class="big">${fmtFlux(carried)}<small>mmol/gDW/h</small></div></div>`
    + `<div class="card"><div class="lbl">${t("scope.share")}</div><div class="big">${share < 0.1 && share > 0 ? "<0.1" : share.toFixed(1)}<small>%</small></div></div>`
    + `</div>`
    + (top >= 0 ? `<div class="meta">${t("scope.busiest")}: <span class="linkish" data-go="rxn:${top}">${esc(S.model.rxns[top].n)}</span> (${fmtFlux(maxAbs)})</div>` : "")
    + (spansHtml ? `<div class="meta">${t("scope.spans", { p: spansHtml })}</div>` : "");
}

/** The marked regulon as a view of its own: only its reactions, and metrics scoped to them. */
function regulonHtml(tf) {
  const f = frame();
  const body = regulonSummaryHtml(f);
  if (!body) return `<div class="kind">${t("reg.kind")}</div><h3>${esc(tf)}</h3><div class="note">${t("reg.gone")}</div>`;
  return `<div class="kind">${t("reg.kind")}</div><h3>${esc(tf)}</h3>`
    + scopeCards(REG.markedRxns || [], f)
    + coregTfHtml(tf)
    + body;
}

/** General pathway(s) covered by a regulon subroute (or full regulon), sorted by reaction count and active flux. */
function routePathways(rxns) {
  const f = frame(), bySs = new Map();
  for (const j of rxns) {
    const r = S.model.rxns[j];
    if (!r || r.removed || !(r.ss >= 0)) continue;
    let e = bySs.get(r.ss);
    if (!e) bySs.set(r.ss, (e = { ss: r.ss, name: S.model.subsystems[r.ss] || "", count: 0, flux: 0 }));
    e.count++;
    if (f?.v) e.flux += Math.abs(f.v[j]);
  }
  return [...bySs.values()].filter((e) => e.name).sort((a, b) => b.count - a.count || b.flux - a.flux);
}

function activeRegulonRouteRxns() {
  if (!REG.routes) return REG.markedRxns ? [...REG.markedRxns] : [];
  if (REG.routeIdx === "scattered") return REG.routes.scattered || [];
  return REG.routes.routes?.[REG.routeIdx] || (REG.markedRxns ? [...REG.markedRxns] : []);
}

/** Open a full general pathway keeping the active regulon highlighted in context (with ← back to the regulon). */
function openRegulonPathway(ss) {
  const fam = familyOf(ss);
  descend(fam ? { type: "membrane", base: fam.base, ss: fam.solo ? ss : -1 } : { type: "sub", ss });
  openSubsystem(ss, false, null, false, true);
}

/**
 * A name for a contiguous route of a regulon.
 *
 * Preference: the pathway its reactions mostly belong to, when most of them agree, because that is a name
 * the reader already knows. Otherwise the route is named by where it starts and where it ends -- the
 * metabolite only produced in it and the one only consumed -- which reads like the chemistry it is
 * ("calcidiol -> 25-hydroxyvitamin D3-26,23-lactone"). Failing both, its busiest reaction.
 */
function routeName(rxns) {
  const { model, index } = S;
  const list = [...rxns];
  if (!list.length) return "";
  const bySs = new Map();
  for (const j of list) { const ss = model.rxns[j].ss; if (ss >= 0) bySs.set(ss, (bySs.get(ss) || 0) + 1); }
  const top = [...bySs].sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] / list.length >= 0.6 && model.subsystems[top[0]]) return model.subsystems[top[0]];

  // ends of the stretch: non-currency metabolites that only enter it, and that only leave it
  const made = new Map(), used = new Map();
  for (const j of list) {
    const r = model.rxns[j], v = frame()?.v ? frame().v[j] : 1;
    r.m.forEach((m, q) => {
      if (index.currency[model.mets[m].b]) return;
      const produced = (r.c[q] > 0) === (v >= 0);
      (produced ? made : used).set(m, (produced ? made : used).get(m) || 0);
    });
  }
  const starts = [...used.keys()].filter((m) => !made.has(m));
  const ends = [...made.keys()].filter((m) => !used.has(m));
  if (starts.length && ends.length) {
    return `${index.metName(starts[0]).replace(/\s*\[[^\]]*\]$/, "")} → ${index.metName(ends[0]).replace(/\s*\[[^\]]*\]$/, "")}`;
  }
  const busiest = list.slice().sort((a, b) => Math.abs(frame()?.v?.[b] ?? 0) - Math.abs(frame()?.v?.[a] ?? 0))[0];
  return model.rxns[busiest]?.n || "";
}

/** Dual targets of a regulator (RegulonDB "-+": activated or repressed depending on conditions), named apart. */
function dualNote(genes, key) {
  if (!genes.length) return "";
  const list = genes.slice(0, 8).map((g) => `<i>${esc(g)}</i>`).join(", ") + (genes.length > 8 ? ", …" : "");
  return `<p class="hint">${t(key, { n: genes.length, genes: list, src: esc(REG.index?.meta?.source || "") })}</p>`;
}

function regulonSummaryHtml(f) {
  if (!REG.markedTf || !REG.markedRxns?.size) return "";
  // A regulon can be marked without any RNA-seq, straight from the curated network. Then there is no
  // inference entry to read, so one is built from the regulon file, and `stat` tells the rest of this
  // function to speak of activation and repression rather than of a direction of change.
  const stat = !!REG.markedStatic;
  const e = stat
    ? (() => { const rr = regulonReactions(REG.index, REG.markedTf);
        return { tf: REG.markedTf, metRxns: rr.rxns, metRxnDir: rr.sign, rxnDrivers: rr.drivers,
          metGenes: [], nMetTargets: rr.rxns.size, zRna: NaN, qRna: NaN }; })()
    : REG.result?.tfs.find((x) => x.tf === REG.markedTf);
  if (!e) return "";
  const { model } = S, dir = REG.markedRxns;
  let up = 0, down = 0, unclear = 0;
  for (const j of dir) { const d = e.metRxnDir?.get(j); if (d > 0) up++; else if (d < 0) down++; else unclear++; }

  const rnaInfo = REG.rnaSummary?.rxnInfo;
  const rows = [...dir]
    .map((j) => ({ j, v: f?.v ? f.v[j] : 0, d: e.metRxnDir?.get(j) ?? 0, fc: rnaInfo?.get(j)?.fc ?? NaN }))
    .filter((x) => Math.abs(x.v) > 1e-9 || (Number.isFinite(x.fc) && Math.abs(x.fc) >= 0.75))
    .sort((a, b) => (Math.abs(b.v) > 1e-9 ? 1 : 0) - (Math.abs(a.v) > 1e-9 ? 1 : 0) || Math.abs(b.v) - Math.abs(a.v) || Math.abs(b.fc || 0) - Math.abs(a.fc || 0));
  const shown = rows.slice(0, 12);
  const arrow = (d) => (d > 0 ? "&uarr;" : d < 0 ? "&darr;" : "&middot;");
  const cls = (d) => (d > 0 ? "reg-up" : d < 0 ? "reg-down" : "reg-mixed");

  // Static: the sign is what the curated network says the factor does to those genes. Inferred: the sign is
  // the direction this reaction is pushed, which needs a measured change in the factor's activity.
  // In its own view the name is the heading already (regulonHtml), so this one would just repeat it.
  let h = S.sel?.type === "regulon" ? "" : `<h4>${t("reg.sumTitle")}${small(esc(e.tf))}</h4>`;
  if (stat) {
    h += `<div class="reg-head"><span class="reg-act known">${t("reg.act.known")}</span></div>`
      + `<div class="reg-counts"><span class="reg-up">+ ${t("reg.nActivates", { n: up })}</span>`
      + `<span class="reg-down">&minus; ${t("reg.nRepresses", { n: down })}</span>`
      + (unclear ? `<span class="reg-mixed">&plusmn; ${t("reg.nBoth", { n: unclear })}</span>` : "")
      + `</div>`
      + `<p class="hint">${t("reg.sumHowStatic", { r: dir.size, src: esc(REG.index?.meta?.source || "") })}</p>`
      + dualNote(REG.index?.signed ? (REG.index.genesOfTf.get(e.tf) || []).filter((x) => x.sign === 0 && REG.index.rxnsOfGene.has(geneKey(x.gene))).map((x) => x.gene) : [], "reg.dualStatic");
  } else {
    const act = e.zRna >= 0 ? "up" : "down";
    h += `<div class="reg-head"><span class="reg-act ${act}">${t("reg.act." + act)}</span>`
      + `<span class="hint">t = ${e.zRna.toFixed(2)}${Number.isFinite(e.qRna) ? `, q = ${e.qRna < 1e-4 ? e.qRna.toExponential(1) : e.qRna.toFixed(3)}` : ""}</span></div>`
      + `<div class="reg-counts"><span class="reg-up">${arrow(1)} ${t("reg.nUp", { n: up })}</span>`
      + `<span class="reg-down">${arrow(-1)} ${t("reg.nDown", { n: down })}</span>`
      + (unclear ? `<span class="reg-mixed">${arrow(0)} ${t("reg.nMixed", { n: unclear })}</span>` : "")
      + `</div>`
      + (f?.v ? tfProfileHtml(e, f, false) : "")
      + `<p class="hint">${t("reg.sumHow", { n: e.nMetTargets, r: dir.size })}</p>`
      + dualNote(e.dualGenes || [], "reg.dualInferred");
  }

  // Jump to the full general pathway(s) containing the active subroute (or the regulon), keeping this regulon highlighted.
  const ctxJumpHtml = (rxns) => {
    const pws = routePathways(rxns).slice(0, 3);
    if (!pws.length) return "";
    return `<div class="reg-ctx-jump">`
      + pws.map((p) => `<button type="button" class="reg-ctx-btn" data-regpath="${p.ss}" title="${esc(t("reg.viewInPathTip", { tf: e.tf, name: p.name }))}">↗ ${esc(t("reg.viewInPath", { name: p.name }))}${pws.length > 1 ? ` <span class="rt-n">${p.count}</span>` : ""}</button>`).join("")
      + `</div>`;
  };

  // Ad-hoc contiguous route selector when the regulon spans multiple connected stretches
  if (REG.routes && (REG.routes.routes.length > 1 || (REG.routes.routes.length >= 1 && REG.routes.scattered.length))) {
    const inReg = S.view.center?.type === "regulon";
    // Named, and each one opens into the reactions it holds, because "Route 2" tells the reader nothing.
    const pills = REG.routes.routes.slice(0, 6).map((rt, idx) => {
      const nm = routeName(rt);
      const isOn = inReg && REG.routeIdx === idx;
      return `<button type="button" data-regroute="${idx}" class="${isOn ? "on" : ""}" title="${esc(t("reg.route", { i: idx + 1, n: rt.length }))}">`
        + `<span class="rt-dot" aria-hidden="true">${isOn ? "●" : "▸"}</span>`
        + `<span class="rt-name">${esc(nm || t("reg.route", { i: idx + 1, n: rt.length }))}</span>`
        + `<span class="rt-badge">${rt.length}</span></button>`;
    });
    if (REG.routes.scattered.length) {
      const isSc = inReg && REG.routeIdx === "scattered";
      pills.push(`<button type="button" data-regroute="scattered" class="scattered${isSc ? " on" : ""}">`
        + `<span class="rt-dot" aria-hidden="true">${isSc ? "●" : "▸"}</span>`
        + `<span class="rt-name">${esc(t("reg.scattered", { n: REG.routes.scattered.length }))}</span></button>`);
    }
    h += `<h4>${t("reg.routesTitle", { n: REG.routes.routes.length })}</h4>`
      + `<div class="reg-routes">${pills.join("")}</div>`
      + ctxJumpHtml(activeRegulonRouteRxns())
      + REG.routes.routes.slice(0, 6).map((rt, idx) => {
          const rPws = routePathways(rt);
          const openRow = rPws.length
            ? `<div class="rt-open-path"><button type="button" class="link" data-regpath="${rPws[0].ss}" title="${esc(t("reg.viewInPathTip", { tf: e.tf, name: rPws[0].name }))}">↗ ${esc(t("reg.openFullPath", { name: rPws[0].name }))}</button></div>`
            : "";
          return `<details class="rt-list" data-rtdetail="${idx}"><summary>${esc(routeName(rt) || t("reg.route", { i: idx + 1, n: rt.length }))}`
            + `<span class="rt-n">${rt.length}</span></summary>${openRow}<div class="reg-list">`
            + rt.slice(0, 40).map((j) => `<div class="reg-row flat" data-regrxn="${j}"><span class="nm">${esc(S.model.rxns[j].n || S.model.rxns[j].id)}</span>`
                + `<span class="val">${f?.v ? fmtFlux(f.v[j]) : ""}</span></div>`).join("")
            + (rt.length > 40 ? `<div class="hint">${t("reg.more", { n: rt.length - 40 })}</div>` : "")
            + `</div></details>`;
        }).join("")
      + `<p class="hint">${t("reg.routesHint")}</p>`;
  } else {
    h += ctxJumpHtml(activeRegulonRouteRxns());
  }

  // the flux axis, when one was supplied
  if (!stat && REG.result?.flux) {
    const fx = REG.result.flux;
    const tot = e.fluxAgree + e.fluxDisagree;
    h += `<div class="reg-flux"><b>${t("reg.fluxTitle")}</b>${small(t("reg.fluxSrc." + fx.source))}</div>`;
    if (tot) {
      h += `<div class="reg-counts"><span class="reg-up">${t("reg.fluxAgree", { n: e.fluxAgree })}</span>`
        + `<span class="reg-down">${t("reg.fluxDisagree", { n: e.fluxDisagree })}</span>`
        + (e.fluxIdle ? `<span class="reg-mixed">${t("reg.fluxIdle", { n: e.fluxIdle })}</span>` : "") + `</div>`;
      const jt = REG.joint?.get(e.tf);
      h += jt?.p !== null && jt
        ? `<p class="hint">${t("reg.jointP", { p: jt.p < 1e-3 ? jt.p.toExponential(1) : jt.p.toFixed(3), k: jt.observed, n: jt.n })}</p>`
        : `<p class="hint">${t("reg.jointNo." + (jt?.reason || "noFlux"))}</p>`;
    } else h += `<p class="hint">${t("reg.fluxNoneMoved")}</p>`;
  }

  if (!shown.length) return h + `<div class="note">${t("reg.noneCarry")}</div>`;
  h += `<div class="reg-list">` + shown.map((x) => {
    const r = model.rxns[x.j];
    const drivers = (e.rxnDrivers?.get(x.j) || []).slice(0, 3)
      .map((g) => `${esc(g.gene)}<span class="reg-sign">${g.regSign > 0 ? "+" : g.regSign < 0 ? "&minus;" : "&bull;"}</span>`).join(", ");
    const fcBadge = Number.isFinite(x.fc) ? `<span class="rna-badge">${fmtFc(x.fc)}</span>` : "";
    return `<div class="reg-row ${cls(x.d)}" data-regrxn="${x.j}" title="${esc(r.n || r.id)}">`
      + `<span class="reg-arrow">${arrow(x.d)}</span>`
      + `<span class="nm">${esc((r.n || r.id).slice(0, 44))}</span>`
      + `<span class="val">${Math.abs(x.v) > 1e-9 ? fmtFlux(x.v) : "0"}${fcBadge}</span>`
      + (drivers ? `<span class="reg-genes">${drivers}</span>` : "") + `</div>`;
  }).join("") + `</div>`;
  if (rows.length > shown.length) h += `<div class="hint">${t("reg.more", { n: rows.length - shown.length })}</div>`;
  const idle = dir.size - rows.filter((x) => Math.abs(x.v) > 1e-9).length;
  if (idle > 0) h += `<div class="hint">${t("reg.idle", { n: idle })}</div>`;
  return h;
}

/**
 * Multi-omic RNA-seq overview for the summary sidebar:
 *  - top transcriptionally shifted pathways,
 *  - OR-branch isoenzyme switches (e.g. LDHA ↑ / LDHB ↓),
 *  - multi-omic discrepancies & convergences (induced-idle enzymes, post-transcriptional bottlenecks, concordant steps).
 */
function rnaOverviewHtml(f) {
  const rs = REG.rnaSummary, { model } = S;
  if (!rs || !rs.nMeasuredRxns) return "";
  let h = `<h4>${t("rna.ovTitle")}${small(t("rna.ovMeta", { n: rs.nMeasuredRxns, p: rs.pathways.length }))}${layerBtnHtml("rna")}</h4>`
    + ctxConflictHtml();

  // 1. Transcriptionally shifted pathways
  if (rs.pathways.length) {
    const topP = rs.pathways.slice(0, 6);
    h += `<details class="rna-sec" open><summary>${t("rna.ovPaths")} (${rs.pathways.length})</summary><div class="reg-list">`
      + topP.map((p) => {
        const up = p.meanFc >= 0;
        return `<div class="reg-row ${up ? "reg-up" : "reg-down"}" data-go="sub:${p.ss}" title="${esc(p.name)}">`
          + `<span class="reg-arrow">${up ? "&uarr;" : "&darr;"}</span>`
          + `<span class="nm">${esc(p.name)}</span>`
          + `<span class="val">${fmtFc(p.meanFc)}<span class="rna-badge">&uarr;${p.nUp}/&darr;${p.nDown}</span></span></div>`;
      }).join("") + `</div></details>`;
  }

  // 2. OR-branch isoenzyme switches
  if (rs.isoSwitches.length) {
    h += `<details class="rna-sec" open><summary>${t("rna.ovIso")} (${rs.isoSwitches.length})</summary><div class="reg-list">`
      + rs.isoSwitches.slice(0, 6).map((sw) =>
        `<div class="reg-row reg-mixed" data-go="rxn:${sw.rxn}" title="${esc(sw.name)}">`
        + `<span class="reg-arrow">&#8644;</span>`
        + `<span class="nm">${esc(sw.name.slice(0, 38))}</span>`
        + `<span class="val">${esc(sw.up.gene)} ${fmtFc(sw.up.fc)} / ${esc(sw.down.gene)} ${fmtFc(sw.down.fc)}</span></div>`
      ).join("") + `</div></details>`;
  }

  // 3. Multi-omic discrepancies & convergences
  const disc = computeMultiOmicDiscrepancies(model, rs, { v: f?.v, vRef: f?.ref?.v, regResult: REG.result });
  const hasDisc = disc.inducedIdle.length || disc.postTx.length || disc.concordant.length;
  if (hasDisc) {
    h += `<details class="rna-sec" open><summary>${t("rna.ovDisc")}</summary>`;
    if (disc.inducedIdle.length) {
      h += `<div class="hint" style="margin:4px 0 2px"><b>${t("rna.ovIdle")} (${disc.inducedIdle.length})</b> — ${t("rna.ovIdleHint")}</div><div class="reg-list">`
        + disc.inducedIdle.slice(0, 6).map((it) =>
          `<div class="reg-row reg-up" data-go="rxn:${it.rxn}" title="${esc(it.name)}">`
          + `<span class="reg-arrow">&uarr;</span>`
          + `<span class="nm">${esc(it.name.slice(0, 40))}</span>`
          + `<span class="val">${esc(it.gene)} ${fmtFc(it.fc)}</span></div>`
        ).join("") + `</div>`;
    }
    if (disc.postTx.length) {
      h += `<div class="hint" style="margin:6px 0 2px"><b>${t("rna.ovPostTx")} (${disc.postTx.length})</b></div><div class="reg-list">`
        + disc.postTx.slice(0, 6).map((st) => {
          const r = model.rxns[st.rxn];
          const g0 = st.rnaGenes?.[0];
          return `<div class="reg-row reg-down" data-go="rxn:${st.rxn}" title="${esc(r?.n || st.name || "")}">`
            + `<span class="reg-arrow">&otimes;</span>`
            + `<span class="nm">${esc((r?.n || st.name || "").slice(0, 40))}</span>`
            + `<span class="val">${g0 ? `${esc(g0.gene)} ${fmtFc(g0.log2fc)}` : "—"}</span></div>`;
        }).join("") + `</div>`;
    }
    if (disc.concordant.length) {
      h += `<div class="hint" style="margin:6px 0 2px"><b>${t("rna.ovConc")} (${disc.concordant.length})</b></div><div class="reg-list">`
        + disc.concordant.slice(0, 6).map((it) => {
          const up = it.fc >= 0;
          const tags = [it.viaFlux ? "FBA" : "", it.viaMet ? "MTB" : ""].filter(Boolean).join("+");
          return `<div class="reg-row ${up ? "reg-up" : "reg-down"}" data-go="rxn:${it.rxn}" title="${esc(it.name)}">`
            + `<span class="reg-arrow">${up ? "&uarr;" : "&darr;"}</span>`
            + `<span class="nm">${esc(it.name.slice(0, 38))}</span>`
            + `<span class="val">${fmtFc(it.fc)}<span class="rna-badge">${tags}</span></span></div>`;
        }).join("") + `</div>`;
    }
    h += `</details>`;
  }

  // 4. Testable metabolites & product/substrate ratios — or RNA-seq vs. Metabolomics Scorecard when LC-MS is also loaded
  const pred = predictTestableMetabolites(model, S.index, rs, { v: f?.v, regResult: REG.result, exchanges: S.sim?.exchanges, limit: 16 });
  REG.lastTestable = pred;
  const sc = MTB.result && MTB.result.mode !== "abs" ? compareRnaMetabolitePredictions(pred, MTB.result.fcByBase, MTB.result.qByBase) : null;
  REG.scorecard = sc;
  if (sc && sc.rows.length) {
    const pctTxt = sc.concordancePct !== null ? ` · ${Math.round(sc.concordancePct)}% ${t("rna.scConc")}` : "";
    h += `<details class="rna-sec" open><summary>${t("rna.scTitle")} (${sc.nMeasured}/${sc.rows.length}${pctTxt})</summary>`
      + `<p class="hint" style="margin:3px 0 5px">${t("rna.scHint")} ${layerBtnHtml("multiomics")}</p>`
      + `<div class="scorecard-bar">`
        + `<span class="sc-pill ok">✓ ${sc.nConfirmed} ${esc(t("rna.sc.confirmed"))}</span>`
        + `<span class="sc-pill bad">✕ ${sc.nContradicted} ${esc(t("rna.sc.contradicted"))}</span>`
        + `<span class="sc-pill flat">≈ ${sc.nBuffered} ${esc(t("rna.sc.buffered"))}</span>`
        + `<span class="sc-pill unm">? ${sc.nUnmeasured} ${esc(t("rna.sc.unmeasured"))}</span>`
      + `</div>`
      + `<table class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">${t("rna.scThPred")}</th><th class="num">${t("rna.scThObs")}</th><th>${t("mtb.thStatus")}</th></tr></thead><tbody>`
      + sc.rows.slice(0, 12).map((it) => {
          const up = it.direction > 0;
          const obsTxt = Number.isFinite(it.obsFc) ? `${it.obsFc > 0 ? "+" : ""}${it.obsFc.toFixed(2)}${Number.isFinite(it.obsQ) && it.obsQ < 0.05 ? "*" : ""}` : "—";
          const tagCls = it.status === "confirmed" ? "ok" : it.status === "contradicted" ? "bad" : it.status === "buffered" ? "flat" : "unm";
          const drv = it.drivers.map((d) => `${d.gene} ${fmtFc(d.fc)}`).join(", ");
          return `<tr><td><span class="linkish" data-go="met:${it.met}" title="${esc(drv)}">${esc(it.name)}</span></td>`
            + `<td class="num">${up ? "&uarr;" : "&darr;"} ${it.push > 0 ? "+" : ""}${it.push.toFixed(1)}</td>`
            + `<td class="num">${obsTxt}</td>`
            + `<td><span class="mo-tag ${tagCls}">${esc(t("rna.sc." + it.status))}</span></td></tr>`;
        }).join("")
      + `</tbody></table>`
      + `<div class="actions" style="margin-top:6px"><button type="button" class="link" id="rnaExportTargets">⬇ ${esc(t("rna.testExport"))}</button></div>`
      + `</details>`;
  } else if (pred.metabolites.length || pred.ratios.length) {
    h += `<details class="rna-sec" open><summary>${t("rna.testTitle")} (${pred.metabolites.length})</summary>`
      + `<p class="hint" style="margin:3px 0 6px">${t("rna.testHint")} ${layerBtnHtml("rnaPools")}</p>`;
    if (pred.metabolites.length) {
      h += `<div class="reg-list">`
        + pred.metabolites.slice(0, 10).map((it) => {
          const up = it.direction > 0;
          const badges = [
            it.pinch ? `<span class="rna-badge pinch" title="${esc(t("rna.testPinchTip"))}">${esc(t("rna.testPinch"))}</span>` : "",
            it.inMedium ? `<span class="rna-badge" title="${esc(t("rna.testMedTip"))}">${esc(t("rna.testMed"))}</span>` : "",
          ].filter(Boolean).join("");
          const drv = it.drivers.map((d) => `${esc(d.gene)} ${fmtFc(d.fc)}`).join(", ");
          const tfTxt = it.tfs.length ? ` · TF: ${it.tfs.map(esc).join(", ")}` : "";
          const tip = `${it.name}${it.formula ? ` (${it.formula})` : ""} · ${t(up ? "rna.testUp" : "rna.testDown")} · prod ${fmtFc(it.prodFc)} / cons ${fmtFc(it.consFc)}`;
          return `<div class="reg-row ${up ? "reg-up" : "reg-down"}" data-go="met:${it.met}" title="${esc(tip)}">`
            + `<span class="reg-arrow">${up ? "&uarr;" : "&darr;"}</span>`
            + `<span class="nm"><b>${esc(it.name)}</b>${badges}</span>`
            + `<span class="val">${esc(t(up ? "rna.testUpShort" : "rna.testDownShort"))}</span>`
            + `<span class="reg-genes">${drv}${tfTxt}</span></div>`;
        }).join("") + `</div>`;
    }
    if (pred.ratios.length) {
      h += `<div class="hint" style="margin:7px 0 3px"><b>${t("rna.testRatios")}</b></div><div class="reg-list">`
        + pred.ratios.slice(0, 5).map((rt) => {
          const up = rt.direction > 0;
          return `<div class="reg-row ${up ? "reg-up" : "reg-down"}" data-go="rxn:${rt.rxn}" title="${esc(rt.rxnName)}">`
            + `<span class="reg-arrow">${up ? "&uarr;" : "&darr;"}</span>`
            + `<span class="nm">${esc(rt.numName)} / ${esc(rt.denName)}</span>`
            + `<span class="val">${esc(rt.gene)} ${fmtFc(rt.fc)}</span></div>`;
        }).join("") + `</div>`;
    }
    h += `<div class="actions" style="margin-top:6px"><button type="button" class="link" id="rnaExportTargets">⬇ ${esc(t("rna.testExport"))}</button></div>`
      + `</details>`;
  }
  return h;
}

let poolTimer = null;
function schedulePoolPred() {
  clearTimeout(poolTimer);
  if (S.poolMode === "none") return;
  poolTimer = setTimeout(runPoolPred, 180);
}

async function runPoolPred() {
  const mode = S.poolMode;
  const note = $("poolNote");
  if (!mode || mode === "none") {
    S.poolPred = null; S.poolBusy = false;
    if (note) note.textContent = "";
    applyFrame(); renderDetails();
    return;
  }
  const f = frame();
  if (!S.sim || !f || f.status !== "optimal") {
    S.poolPred = null; S.poolBusy = false;
    if (note) note.textContent = "";
    applyFrame();
    return;
  }
  const seq = ++S.poolSeq;
  S.poolBusy = true;
  if (note) note.textContent = t("pool.computing");
  renderDetails();
  try {
    const pinOn = MTB.result?.mode === "abs" ? $("mtbAbsPinMdf")?.checked : $("mtbMatrixPinMdf")?.checked;
    const pinnedMm = pinOn && MTB.result?.concMmByBase?.size ? [...MTB.result.concMmByBase.entries()] : null;
    const res = await S.sim.predictPools(runCfg(), S.supplies, {
      mode,
      v: f.v,
      vRef: f.ref?.v || null,
      thermo: S.base?.thermo?.rxns || null,
      currency: S.index?.currency || null,
      concOverride: f.conc || null,
      opts: { T: S.base?.thermo?.cond?.T, ...(pinnedMm ? { pinnedMm } : {}) },
    });
    if (seq !== S.poolSeq) return;
    const refLabel = f.ref ? (f.ref.scen ? `${compare.shownName()} vs ${f.ref.scen.name}` : t("pool.refPert")) : null;
    S.poolPred = { res, mode, result: S.result, frameIdx: S.frameIdx, compare: S.compare, refLabel };
    S.poolBusy = false;
    if (note) {
      if (mode === "moma" && !res?.hasRef) note.textContent = t("pool.needRef");
      else if ((mode === "mdf" || mode === "both") && !S.base?.thermo?.rxns) note.textContent = t("pool.noThermo");
      else note.textContent = t("pool.doneNote", { ms: Math.round(res?.ms || 0) });
    }
    applyFrame(); renderDetails();
  } catch (err) {
    if (seq !== S.poolSeq) return;
    S.poolBusy = false; S.poolPred = null;
    if (note) note.textContent = String(err?.message || err);
    applyFrame(); renderDetails();
  }
}

const poolDirBadge = (sgn, txt) => {
  const k = sgn > 0 ? "up" : "down";
  return `<span class="mo-tag" style="background:var(--delta-${k}-bg);color:var(--delta-${k})">${sgn > 0 ? "&uarr; " : "&darr; "}${esc(txt)}</span>`;
};

function poolSummaryHtml(f) {
  if (S.poolMode === "none") return "";
  if (S.poolBusy) return `<div id="poolSummary"><h4>${t("pool.ovTitle")}</h4><p class="hint">${t("pool.computing")}</p></div>`;
  const wrap = S.poolPred;
  if (!wrap || !wrap.res || wrap.result !== S.result || wrap.frameIdx !== S.frameIdx || wrap.compare !== S.compare) return "";
  const p = wrap.res;
  const fmtConc = (c) => (c >= 1 ? `${c.toFixed(2)} mM` : c >= 0.01 ? `${c.toFixed(3)} mM` : `${(c * 1000).toFixed(1)} µM`);
  const metCell = (r) => (r.met >= 0 ? `<span class="linkish" data-go="met:${r.met}">${esc(r.name)}</span>` : esc(r.name));
  const dirPill = (sgn, upKey, downKey) => poolDirBadge(sgn, t(sgn > 0 ? upKey : downKey));

  let h = `<div id="poolSummary"><h4>${t("pool.ovTitle")}${small(esc(t("pool.m" + p.mode[0].toUpperCase() + p.mode.slice(1))))}${layerBtnHtml("pools")}</h4>`;
  let hasData = false;

  // --- Differential A -> B section (Compare scenario or Knockout perturbation) ---
  if (p.hasRef) {
    const hdr = wrap.refLabel ? ` (${esc(wrap.refLabel)})` : "";
    if (p.mode === "both") {
      if (p.combined?.length) {
        hasData = true;
        h += `<details id="poolDiffBox" class="rna-sec" open><summary>${t("pool.diffBothTitle")}${hdr} (${p.combined.length})</summary>`
          + `<p class="hint" style="margin:2px 0 5px">${t("pool.diffBothHint")}</p>`
          + `<table id="poolDiffTbl" class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">&delta; MOMA</th><th class="num">&Delta;MDF</th><th>${t("pool.thSource")}</th></tr></thead><tbody>`
          + p.combined.slice(0, 12).map((r) => {
              const sCls = r.source === "consensus" ? "ok" : r.source === "mixed" ? "warn" : r.source === "moma" ? "unm" : "flat";
              const mTxt = Math.abs(r.delta) >= 1e-5 ? `${r.delta > 0 ? "+" : ""}${r.delta.toFixed(3)}` : "—";
              const tTxt = Math.abs(r.dMdf) >= 0.35 ? `${r.dMdf > 0 ? "+" : ""}${r.dMdf.toFixed(1)}` : "—";
              return `<tr><td>${metCell(r)}</td><td class="num">${mTxt}</td><td class="num">${tTxt}</td>`
                + `<td><span class="mo-tag ${sCls}">${esc(t("pool.src." + r.source))}</span></td></tr>`;
            }).join("")
          + `</tbody></table></details>`;
      } else if (p.moma?.noActiveShock) {
        h += `<div class="note">${t("pool.noShock")}</div>`;
      }
    } else if (p.mode === "moma") {
      if (p.moma?.noActiveShock) {
        h += `<div class="note">${t("pool.noShock")}</div>`;
      } else if (p.moma?.rows?.length) {
        hasData = true;
        h += `<details class="rna-sec" open><summary>${t("pool.diffMomaTitle")}${hdr} (${p.moma.rows.length})</summary>`
          + `<p class="hint" style="margin:2px 0 5px">${t("pool.diffMomaHint")}</p>`
          + `<table class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">&delta;</th><th>${t("pool.thPred")}</th></tr></thead><tbody>`
          + p.moma.rows.slice(0, 12).map((r) =>
              `<tr><td>${metCell(r)}</td><td class="num">${r.delta > 0 ? "+" : ""}${r.delta.toFixed(3)}</td><td>${dirPill(r.delta, "pool.accum", "pool.depl")}</td></tr>`
            ).join("")
          + `</tbody></table></details>`;
      }
    } else if (p.mode === "mdf" && p.mdfDiff?.length) {
      hasData = true;
      h += `<details class="rna-sec" open><summary>${t("pool.diffMdfTitle")}${hdr} (${p.mdfDiff.length})</summary>`
        + `<p class="hint" style="margin:2px 0 5px">${t("pool.diffMdfHint")}</p>`
        + `<table class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">&Delta;log2</th><th>${t("pool.thShift")}</th></tr></thead><tbody>`
        + p.mdfDiff.slice(0, 12).map((r) =>
            `<tr><td>${metCell(r)}</td><td class="num">${r.dLog2 > 0 ? "+" : ""}${r.dLog2.toFixed(1)}</td><td>${dirPill(r.dLog2, "pool.higher", "pool.lower")}</td></tr>`
          ).join("")
        + `</tbody></table></details>`;
    }
  } else if (p.mode === "moma") {
    h += `<div class="note">${t("pool.needRef")}</div>`;
  } else if (p.mode === "both") {
    if (S.layer === "pools") h += `<p class="hint" style="margin:2px 0 5px">${t("pool.bothNeedRefHint")}</p>`;
  }

  // --- Standard single-state MDF report (always shown in mdf / both) ---
  if (p.mdf?.ok && p.mdf.rows?.length) {
    hasData = true;
    const openAttr = !p.hasRef && (S.layer === "pools" || p.mode === "mdf") ? " open" : "";
    h += `<details class="rna-sec"${openAttr}><summary>${t("pool.mdfTitle")} (${p.mdf.rows.length} · B* = ${p.mdf.Bstar.toFixed(2)} kJ/mol)</summary>`
      + `<p class="hint" style="margin:2px 0 5px">${t("pool.mdfHint", { n: p.mdf.nRxns, out: p.mdf.nOutliers })}</p>`
      + `<table class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">${t("pool.thConc")}</th><th>${t("pool.thPressure")}</th></tr></thead><tbody>`
      + p.mdf.rows.slice(0, 12).map((r) =>
          `<tr><td>${metCell(r)}</td><td class="num">${fmtConc(r.cMm)}</td><td>${dirPill(r.log2Dev, "pool.high", "pool.low")}</td></tr>`
        ).join("")
      + `</tbody></table>`
      // the reactions that set B* (shadow prices, Noor et al. 2014): many sit at B* in one solution, few limit it
      + (p.mdf.limiting?.length ? `<p class="hint" style="margin:8px 0 4px">${t("pool.limHint")}</p>`
        + `<table class="mo-tbl"><thead><tr><th>${t("pool.thRxn")}</th><th class="num">${t("pool.thPrice")}</th></tr></thead><tbody>`
        + p.mdf.limiting.map(([j, price]) => `<tr><td><span class="linkish" data-go="rxn:${j}">${esc(S.model.rxns[j]?.id || "")}</span> ${esc(S.model.rxns[j]?.n || "")}</td><td class="num">${Math.round(100 * price)} %</td></tr>`).join("")
        + `</tbody></table>` : "")
      + `</details>`;
  } else if ((p.mode === "mdf" || p.mode === "both") && !S.base?.thermo?.rxns) {
    h += `<div class="note">${t("pool.noThermo")}</div>`;
  }

  if (hasData) {
    h += `<div class="actions" style="margin-top:6px"><button type="button" class="link" id="poolExportCsv">⬇ ${esc(t("pool.exportCsv"))}</button></div>`;
  }
  return h + `</div>`;
}

/** Explicit pool accumulation / depletion card shown inside a clicked metabolite's detail panel. */
function poolMetHtml(m) {
  if (S.poolMode === "none") return "";
  if (S.poolBusy) return `<div class="pool-met-card"><div class="pool-met-head"><b>${t("pool.ovTitle")}</b></div><p class="meta">${t("pool.computing")}</p></div>`;
  const wrap = S.poolPred;
  if (!wrap || !wrap.res || wrap.result !== S.result || wrap.frameIdx !== S.frameIdx || wrap.compare !== S.compare) return "";
  const p = wrap.res, met = S.model.mets[m], base = met.b;
  const fmtConc = (c) => (c >= 1 ? `${c.toFixed(2)} mM` : c >= 0.01 ? `${c.toFixed(3)} mM` : `${(c * 1000).toFixed(1)} µM`);

  // Look up compartment-specific and base-level MOMA-slack δ
  const momaMet = p.moma?.byMet?.find(([mi]) => mi === m)?.[1] ?? 0;
  const momaBase = p.moma?.byBase?.find(([b]) => b === base)?.[1] ?? (p.moma?.rows?.find((r) => r.base === base)?.delta ?? 0);
  const delta = Math.abs(momaMet) >= 1e-6 ? momaMet : momaBase;
  const otherCompMoma = Math.abs(momaMet) < 1e-6 && Math.abs(momaBase) >= 1e-5;

  // Look up MDF concentration in B (current) and A (ref)
  const mdfB = p.mdf?.byBase?.find(([b]) => b === base) || null;
  const mdfA = p.mdfRef?.byBase?.find(([b]) => b === base) || null;
  const dMdf = p.hasRef && (mdfB || mdfA) ? ((mdfB ? mdfB[2] : 0) - (mdfA ? mdfA[2] : 0)) : 0;

  const sM = p.hasRef && Math.abs(delta) >= 1e-5 ? Math.sign(delta) : 0;
  const sT = p.hasRef && Math.abs(dMdf) >= 0.35 ? Math.sign(dMdf) : 0;
  const sSingle = !p.hasRef && mdfB && Math.abs(mdfB[2]) >= 0.25 ? Math.sign(mdfB[2]) : 0;

  let badge = `<span class="mo-tag flat">${esc(t("pool.met.neutral"))}</span>`;
  if (p.hasRef && (sM || sT)) {
    const dir = sM || sT;
    if (sM && sT && sM !== sT) {
      badge = `<span class="mo-tag warn">${esc(t("pool.src.mixed"))}</span>`;
    } else {
      badge = poolDirBadge(dir, t(sM ? (dir > 0 ? "pool.accum" : "pool.depl") : (dir > 0 ? "pool.higher" : "pool.lower")));
    }
  } else if (sSingle) {
    badge = poolDirBadge(sSingle, t(sSingle > 0 ? "pool.high" : "pool.low"));
  }

  const lines = [];
  if (p.hasRef && (p.mode === "moma" || p.mode === "both")) {
    if (sM) {
      const sign = delta > 0 ? "+" : "";
      const key = otherCompMoma
        ? (delta > 0 ? "pool.met.momaOtherUp" : "pool.met.momaOtherDown")
        : (delta > 0 ? "pool.met.momaUp" : "pool.met.momaDown");
      lines.push(t(key, { d: `${sign}${delta.toFixed(3)}`, comp: esc(compName(met.c)) }));
    } else if (p.moma?.noActiveShock) {
      lines.push(t("pool.noShock"));
    } else {
      lines.push(t("pool.met.momaZero"));
    }
  }
  if (p.hasRef && (p.mode === "mdf" || p.mode === "both") && p.mdf?.ok && p.mdfRef?.ok) {
    if (sT) {
      const cA = fmtConc(mdfA ? mdfA[1] : 0.1), cB = fmtConc(mdfB ? mdfB[1] : 0.1);
      lines.push(t(dMdf > 0 ? "pool.met.dMdfUp" : "pool.met.dMdfDown", { d: `${dMdf > 0 ? "+" : ""}${dMdf.toFixed(1)}`, cB, cA }));
    } else {
      lines.push(t("pool.met.dMdfZero"));
    }
  }
  if ((p.mode === "mdf" || p.mode === "both") && p.mdf?.ok) {
    if (mdfB) {
      const cB = fmtConc(mdfB[1]), dev = mdfB[2];
      const key = dev >= 0.25 ? "pool.met.mdfHigh" : dev <= -0.25 ? "pool.met.mdfLow" : "pool.met.mdfNeutral";
      lines.push(t(key, { c: cB, d: `${dev > 0 ? "+" : ""}${dev.toFixed(1)}`, b: p.mdf.Bstar.toFixed(2) }));
    } else {
      lines.push(t("pool.met.mdfUnconstrained"));
    }
  }

  const ctx = wrap.refLabel ? ` · ${esc(wrap.refLabel)}` : "";
  return `<div class="pool-met-card"><div class="pool-met-head"><b>${t("pool.ovTitle")}${ctx}</b>${badge}</div>`
    + (lines.length ? `<ul class="pool-met-lines">${lines.map((l) => `<li>${l}</li>`).join("")}</ul>` : "")
    + `</div>`;
}

function downloadPoolPredCsv() {
  const p = S.poolPred?.res;
  if (!p) return;
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const lines = [];
  if (p.hasRef && p.mode === "both" && p.combined?.length) {
    lines.push(["metabolite", "moma_delta_mmol_gDW_h", "mdf_delta_log2", "direction", "source"].join(","));
    for (const r of p.combined) lines.push([q(r.name), r.delta.toFixed(5), r.dMdf.toFixed(3), r.direction > 0 ? "up" : "down", r.source].join(","));
  } else if (p.hasRef && p.mode === "moma" && p.moma?.rows?.length) {
    lines.push(["metabolite", "compartment", "moma_delta_mmol_gDW_h", "prediction"].join(","));
    for (const r of p.moma.rows) lines.push([q(r.name), q(r.comp), r.delta.toFixed(5), r.delta > 0 ? "accumulate" : "deplete"].join(","));
  } else if (p.hasRef && p.mode === "mdf" && p.mdfDiff?.length) {
    lines.push(["metabolite", "c_A_mM", "c_B_mM", "mdf_delta_log2", "direction"].join(","));
    for (const r of p.mdfDiff) lines.push([q(r.name), r.cMmA.toFixed(4), r.cMmB.toFixed(4), r.dLog2.toFixed(3), r.dLog2 > 0 ? "higher_in_B" : "lower_in_B"].join(","));
  } else if (p.mdf?.rows?.length) {
    lines.push(["metabolite", "predicted_conc_mM", "pressure_log2_vs_0.1mM", "direction"].join(","));
    for (const r of p.mdf.rows) lines.push([q(r.name), r.cMm.toFixed(4), r.log2Dev.toFixed(3), r.log2Dev > 0 ? "forced_high" : "forced_low"].join(","));
  }
  if (lines.length < 2) return;
  const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `metflux_pool_predictions_${S.slug || "model"}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

/** Compact intracellular metabolomics summary (physiological sensors + thermo-FBA coherence) in the right sidebar. */
function mtbOverviewHtml(f) {
  if (!MTB.result) return "";
  const isAbs = MTB.result.mode === "abs";
  const { sensors = [] } = MTB.result;
  // Recompute thermo coherence against the latest FBA flux frame so A->B edits update live
  const thermoCoh = currentThermoCoh(f);
  const mdfCmp = isAbs ? compareAbsoluteWithMdf(S.model, MTB.result.concMmByBase, S.poolPred?.res?.mdf) : null;
  if (!sensors.length && !thermoCoh?.rows?.length && !mdfCmp?.rows?.length) return "";
  let h = `<h4>${t(isAbs ? "mtb.absOvTitle" : "mtb.ovTitle")}${layerBtnHtml("mtb")}</h4>`;
  if (sensors.length) {
    h += `<details class="rna-sec" open><summary>${t(isAbs ? "mtb.absSensorsTitle" : "mtb.sensorsTitle")} (${sensors.length})</summary>`
      + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thSensor")}</th><th class="num">${isAbs ? t("mtb.absRatioVal") : "&Delta;log2"}</th><th>${t("mtb.thInterp")}</th></tr></thead><tbody>`
      + sensors.slice(0, 8).map((s) => {
          const cls = isAbs ? s.status : (Math.abs(s.dlog2) < 0.2 ? "flat" : (s.interpKey === "sens.energyDown" || s.interpKey === "sens.oxStress" || s.interpKey === "sens.methDown" || s.interpKey === "sens.sdhBlock" || s.interpKey === "sens.idhBlock") ? "bad" : "ok");
          const linkAttr = s.ss >= 0 ? ` class="linkish" data-go="sub:${s.ss}" title="${esc(s.ssName)}"` : "";
          const valCell = isAbs ? esc(s.fmtVal) : `${s.dlog2 > 0 ? "+" : ""}${s.dlog2.toFixed(2)}${s.sig ? "*" : ""}`;
          return `<tr><td><span${linkAttr}><b>${esc(s.label)}</b></span></td>`
            + `<td class="num">${valCell}</td>`
            + `<td><span class="mo-tag ${cls}">${esc(t(s.interpKey))}</span></td></tr>`;
        }).join("")
      + `</tbody></table></details>`;
  }
  if (!isAbs && MTB.result.absSensorsB?.length) {
    const aById = new Map((MTB.result.absSensorsA || []).map((x) => [x.id, x]));
    h += `<details class="rna-sec" open><summary>${t("mtb.absContrastTitle")} (${esc(MTB.result.absMeta?.unit || "mM")})</summary>`
      + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thSensor")}</th><th class="num">${t("mtb.absValA")}</th><th class="num">${t("mtb.absValB")}</th></tr></thead><tbody>`
      + MTB.result.absSensorsB.slice(0, 6).map((sb) => {
          const sa = aById.get(sb.id);
          return `<tr><td><b>${esc(sb.label)}</b></td><td class="num">${esc(sa?.fmtVal || "—")}</td><td class="num"><span class="mo-tag ${sb.status}">${esc(sb.fmtVal)}</span></td></tr>`;
        }).join("")
      + `</tbody></table></details>`;
  }
  if (thermoCoh?.rows?.length) {
    h += `<details class="rna-sec"${thermoCoh.nOpposes > 0 ? " open" : ""}><summary>${t(isAbs ? "mtb.absThermoTitle" : "mtb.thermoTitle")} (${thermoCoh.nOpposes} ${t("mtb.thermoOppShort")} / ${thermoCoh.rows.length})</summary>`
      + `<p class="hint" style="margin:2px 0 4px">${t(isAbs ? "mtb.absThermoHint" : "mtb.thermoHint")} ${layerBtnHtml("thermoCoh")}</p>`
      + `<table class="mo-tbl"><thead><tr><th>${t("mtb.thRxn")}</th><th class="num">${isAbs ? "&Delta;G&prime;" : "&Delta;(&Delta;G&prime;)"}</th><th>${t("mtb.thStatus")}</th></tr></thead><tbody>`
      + thermoCoh.rows.slice(0, 6).map((r) => {
          const cls = r.status === "reversalRisk" ? "bad" : r.status === "opposes" ? "warn" : "ok";
          return `<tr><td><span class="linkish" data-go="rxn:${r.rxn}" title="${esc(r.ss)}">${esc(r.name.slice(0, 30))}</span></td>`
            + `<td class="num">${r.ddg > 0 ? "+" : ""}${r.ddg.toFixed(1)}${r.partial ? "*" : ""}</td>`
            + `<td><span class="mo-tag ${cls}">${esc(t("mtb.thermo." + r.status))}</span></td></tr>`;
        }).join("")
      + `</tbody></table></details>`;
  }
  if (mdfCmp?.rows?.length) {
    h += `<details class="rna-sec" open><summary>${t("mtb.absMdfTitle")} (${mdfCmp.nMatched}${mdfCmp.spearman !== null ? ` · ρ = ${mdfCmp.spearman.toFixed(2)}` : ""})</summary>`
      + `<table class="mo-tbl"><thead><tr><th>${t("rna.scThMet")}</th><th class="num">${t("mtb.absMeas")}</th><th class="num">MDF</th></tr></thead><tbody>`
      + mdfCmp.rows.slice(0, 6).map((r) => `<tr><td><span class="linkish" data-go="met:${S.model.mets.findIndex((m) => m.b === r.base)}">${esc(r.name)}</span></td><td class="num">${fmtConcMm(r.measMm)}</td><td class="num">${fmtConcMm(r.predMm)}</td></tr>`).join("")
      + `</tbody></table></details>`;
  }
  return h;
}

function downloadTestableMetabolitesCsv() {
  const pred = REG.lastTestable;
  if (!pred?.metabolites?.length) return;
  const scMap = new Map((REG.scorecard?.rows || []).map((r) => [r.base, r]));
  const hasObs = scMap.size > 0;
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const head = ["metabolite", "formula", "hmdb", "kegg", "predicted_direction", "score", "prod_log2fc", "cons_log2fc", "pinch_bottleneck", "measurable_in_medium", "active_flux", ...(hasObs ? ["observed_log2fc", "observed_q", "scorecard_status"] : []), "driving_enzymes", "driving_tfs"];
  const lines = [
    head.join(","),
    ...pred.metabolites.map((it) => {
      const sc = scMap.get(it.base);
      return [
        q(it.name), q(it.formula), q(it.hmdb), q(it.kegg),
        it.direction > 0 ? "accumulate_up" : "deplete_down",
        it.score.toFixed(2), it.prodFc.toFixed(2), it.consFc.toFixed(2),
        it.pinch ? "yes" : "no", it.inMedium ? "yes" : "no", it.hasFlux ? "yes" : "no",
        ...(hasObs ? [Number.isFinite(sc?.obsFc) ? sc.obsFc.toFixed(3) : "", Number.isFinite(sc?.obsQ) ? sc.obsQ.toPrecision(3) : "", sc?.status || "unmeasured"] : []),
        q(it.drivers.map((d) => `${d.gene}(${d.role}:${fmtFc(d.fc)})`).join("; ")),
        q(it.tfs.join("; ")),
      ].join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `metflux_targeted_metabolites_${S.slug || "model"}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function plainSummaryHtml(f) {
  const { model } = S, out = [], obj = model.rxns[S.cfg.objective];
  const growth = isGrowthRxn(obj);
  const val = growth ? t("ps.growth", { x: fmtFlux(f.objective) }) : t("ps.objective", { n: esc(obj.n), x: fmtFlux(f.objective) });
  out.push(f.limits?.length ? val + " " + t("ps.limit", { l: esc(limitLabel(f.limits[0], f)) }) : val);
  const ex = (name) => { for (const [mi, e] of S.sim.exchanges) if (model.bases[model.mets[mi].b].n === name) return f.v[e.rxn] * e.dir; return 0; };
  const glc = ex("glucose"), lac = -ex("L-lactate");
  if (glc > 1e-6 && lac > 1e-6) out.push(t("ps.lactate", { p: Math.min(100, Math.round((100 * lac) / (2 * glc))) }));
  for (const key of ["ATP", "NADPH"]) {
    const b = cofactorBalance(f, key);
    if (!(b.made > 1e-9)) continue;
    const top = [...b.byPath].filter(([, o]) => o.made > 0).sort((a, c) => c[1].made - a[1].made).slice(0, 2);
    out.push(t(key === "ATP" ? "ps.atp" : "ps.nadph", { list: top.map(([ss, o]) => `${esc(model.subsystems[ss])} (${Math.round((100 * o.made) / b.made)} %)`).join(t("ps.and")) }));
  }
  const prods = [];
  for (const [mi, e] of S.sim.exchanges) { const x = -f.v[e.rxn] * e.dir; if (x > 1e-6 && !S.index.currency[model.mets[mi].b] && model.bases[model.mets[mi].b].n !== "biomass") prods.push([model.bases[model.mets[mi].b].n, x]); }
  prods.sort((a, b) => b[1] - a[1]);
  if (prods.length) out.push(t("ps.secretes", { list: prods.slice(0, 3).map(([n, x]) => `${esc(n)} (${fmtFlux(x)})`).join(", ") }));
  const ctx = currentContext();
  if (ctx && S.ctxBlock) out.push(t("ps.context", { ctx: esc(ctx.name), n: S.ctxBlock.length }));
  if (f.relaxed) out.push(t("ps.relaxed"));
  return `<div class="plain"><b>${t("ps.title")}</b> ${out.join(" ")}</div>`;
}

/** The configuration of a steady-state run with everything in the left panel (shared by FVA, scans, design). */
function runCfg() {
  return { ...S.cfg, perturb: [...perturbActivities()], fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
}
const design = createDesign({ S, frame: () => frame(), opsKey: () => opsKey(), runCfg, fmtFlux, setProgress: (x) => setProgress(x),
  applyLibraryTracer: (id) => applyLibraryTracer(id),
  applyCustomTracer: (tr) => applyCustomTracer(tr),
  applyDocsLinks: (root) => root.querySelectorAll("a[data-docs]").forEach((a) => { a.href = `docs.html?lang=${docsLang()}#${docsLang()}-${a.dataset.docs}`; }) });

/** The tracer library (data/tracers.json) as a menu in the medium section: one click labels that nutrient. */
async function renderTracerLib() {
  const lib = await loadTracers(), sel = $("trLib");
  sel.textContent = "";
  sel.add(new Option(t("trl.pick"), ""));
  const groups = new Map();
  for (const tr of lib?.tracers || []) { if (!groups.has(tr.use)) groups.set(tr.use, []); groups.get(tr.use).push(tr); }
  for (const [use, trs] of groups) {
    const g = document.createElement("optgroup"); g.label = t("trl.use." + use);
    for (const tr of trs) g.appendChild(new Option(`${tr.name} · ${tr.item}`, tr.id));
    sel.appendChild(g);
  }
}
async function applyLibraryTracer(id) {
  const lib = await loadTracers(), tr = lib?.tracers.find((x) => x.id === id);
  if (!tr) return;
  const base = S.model.bases.findIndex((b) => b.n === tr.met), lab = base >= 0 ? tracerLabel(tr, S.structures[S.model.bases[base].id]) : null;
  const met = base >= 0 ? S.index.metsOfBase[base].find((m) => S.sim.exchanges.has(m)) : undefined;
  if (!lab || met === undefined) { setStatus(() => t("trl.cannot", { n: tr.name }), true); return; }
  const it = S.supplies.find((x) => x.met === met) || addSupply(met);
  it.label = lab.label; it.fraction = it.fraction || 1;
  renderSupplies(); changed();
  setStatus(() => t("trl.applied", { n: tr.name, item: tr.item }));
}
function applyCustomTracer(tr) {
  if (!tr || tr.base < 0 || !tr.label) return;
  const met = S.index.metsOfBase[tr.base]?.find((m) => S.sim.exchanges.has(m));
  if (met === undefined) { setStatus(() => t("trl.cannot", { n: tr.name }), true); return; }
  const it = S.supplies.find((x) => x.met === met) || addSupply(met);
  it.label = new Float64Array(tr.label); it.fraction = it.fraction || 1;
  renderSupplies(); changed();
  setStatus(() => t("trl.applied", { n: tr.name, item: tr.item || t("des.customItem") }));
}

/** "What limits the objective": the bounds with the largest reduced cost in the FBA stage (js/core/fba.js). */
function limitsHtml(f) {
  if (!f.limits || Math.abs(f.objective) < 1e-12) return "";
  const { model } = S, exOf = new Map([...S.sim.exchanges].map(([met, e]) => [e.rxn, { met, dir: e.dir }]));
  const blocked = S.ctxBlock ? (S.ctxBlockSet ??= new Set(S.ctxBlock)) : null, pert = S.result?.pert;
  const rows = f.limits.slice(0, 6).map((L) => [limitLabel(L, f), L, L.j < 0 ? "" : `rxn:${L.j}`]);
  if (!rows.length) return "";
  const mx = rows[0][1].gain;
  return `<h4>${t("sum.limits")}${small(t("sum.limitsUnit"))}</h4>` + bars(rows.map(([n, L, k]) => [n, "+" + fmtFlux(L.gain), k, L.gain / mx]), "linear-gradient(90deg,#b48cff,#ff5d6c)") + `<p class="meta">${t("sum.limitsNote")}</p>`;
}

function quickStartHidden() {
  try { return localStorage.getItem("metflux.hideQuick") === "1"; } catch { return false; }
}

/** Compact onboarding intent cards shown on the initial global summary until dismissed or omics/compare are active. */
function quickStartHtml() {
  const busy = !!(frame()?.ref || compare.current() || REG.result || MTB.result || EXO.rates?.length || S.perturb.length);
  if (busy) return "";
  if (quickStartHidden()) {
    return `<div class="qs-restore"><button type="button" class="link" data-quick="show">${esc(t("quick.show"))}</button></div>`;
  }
  const card = (id, ico, titleKey, descKey) =>
    `<button type="button" class="qs-card" data-quick="${id}">`
    + `<span class="qs-ico" aria-hidden="true">${ico}</span>`
    + `<span class="qs-body"><span class="qs-t">${esc(t(titleKey))}</span><span class="qs-d">${esc(t(descKey))}</span></span>`
    + `<span class="qs-go" aria-hidden="true">›</span></button>`;
  return `<div class="qs-box" id="quickStart">`
    + `<div class="qs-head"><b>${esc(t("quick.title"))}</b><button type="button" class="qs-close" data-quick="hide" title="${esc(t("quick.hide"))}" aria-label="${esc(t("quick.hide"))}">×</button></div>`
    + `<div class="qs-cards">`
    + card("explore", "◎", "quick.explore.t", "quick.explore.d")
    + card("simulate", "⚡", "quick.simulate.t", "quick.simulate.d")
    + card("interpret", "◈", "quick.interpret.t", "quick.interpret.d")
    + `</div>`
    + `<div class="qs-foot">`
    + `<button type="button" class="link qs-demo" data-quick="demos">${esc(t("quick.demos"))}</button>`
    + `<button type="button" class="link" data-quick="tour">${esc(t("quick.tour"))}</button>`
    + `</div></div>`;
}

/** The growth reaction to trace as the biomass sink (never an exchange/secretion objective). */
function activeBiomassRxn() {
  const obj = S.cfg?.objective;
  if (obj >= 0 && isGrowthRxn(S.model.rxns[obj])) return obj;
  const sec = S.cfg?.secondary?.rxn;
  if (sec >= 0 && isGrowthRxn(S.model.rxns[sec])) return sec;
  const def = S.index?.biomassRxn;
  if (def >= 0 && S.model.rxns[def] && !S.model.rxns[def].removed) return def;
  return S.model.rxns.findIndex((r) => isGrowthRxn(r) && !r.removed);
}

/** The carbon or nitrogen budget of the shown frame (and its reference when comparing), cached per frame. */
function carbonNow() {
  const f = frame(), bio = activeBiomassRxn(), el = S.cbEl === "N" ? "N" : "C", ref = f?.ref || null;
  const c = S.carbonCache;
  if (c && c.model === S.model && c.result === S.result && c.frameIdx === S.frameIdx && c.bio === bio && c.el === el && c.ref === ref) return c.b;
  let b = null;
  if (f) {
    b = carbonBudget(S.model, f.v, { biomassRxn: bio, element: el });
    if (ref?.v) {
      const refObj = ref.scen?.cfg?.objective;
      const refBio = refObj >= 0 && isGrowthRxn(S.model.rxns[refObj]) ? refObj : bio;
      b.refBudget = carbonBudget(S.model, ref.v, { biomassRxn: refBio, element: el });
    }
  }
  S.carbonCache = { model: S.model, result: S.result, frameIdx: S.frameIdx, bio, el, ref, b };
  return b;
}

/**
 * Where the carbon (or nitrogen) taken up ends up. The uptake and secretion lists below say what
 * crosses the membrane; this says how the two relate, because most of what comes in leaves through
 * neither — it is drained by the biomass reaction, which emits no product that carries it.
 * When a reference solution is active (KO/KD or scenario comparison), each bar also shows its shift
 * in percentage points (pp) relative to the reference.
 */
function carbonBudgetHtml() {
  const b = carbonNow();
  if (!b) return "";
  const isN = b.element === "N", suf = isN ? "N" : "";
  const tabs = `<div class="tabs cof-tabs">${["C", "N"].map((k) => `<button type="button" data-cbel="${k}" class="${k === (isN ? "N" : "C") ? "on" : ""}">${esc(t("cb.el." + k))}</button>`).join("")}</div>`;
  const dl = docsLang();
  const docLink = `<a class="link" data-docs="carbon" href="docs.html?lang=${dl}#${dl}-carbon" target="_blank" rel="noopener">${esc(t("obj.help"))}</a>`;
  if (!(b.uptake > 1e-7)) {
    // Keep the C/N switcher reachable if the user flipped to N on a run with zero N uptake
    return isN
      ? `<h4>${t("cb.titleN")}${small(t("cb.unitN"))}</h4>${tabs}<div class="meta">${t("cb.noUptake", { el: "N" })} · ${docLink}</div>`
      : "";
  }
  const ref = b.refBudget && b.refBudget.uptake > 1e-7 ? b.refBudget : null;
  const name = (m) => S.model.bases[S.model.mets[m].b].n;
  const sh = (x, tot = b.uptake) => `${(100 * x / tot).toFixed(1)} %`;
  const dSpan = (curS, refS) => {
    if (!ref) return "";
    const d = 100 * (curS - refS);
    if (Math.abs(d) < 0.05) return "";
    const cls = d > 0 ? "up" : "down";
    return `<span class="cb-d ${cls}" title="${esc(`${(100 * refS).toFixed(1)} % → ${(100 * curS).toFixed(1)} %`)}">${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)} pp</span>`;
  };
  const row = (lbl, x, key, tip, refS = null) => {
    const curS = x / b.uptake;
    const tip2 = ref && refS !== null ? `${tip ? tip + " · " : ""}${(100 * refS).toFixed(1)} % → ${(100 * curS).toFixed(1)} %` : tip;
    return [lbl, `${fmtFlux(x)} · ${sh(x)}${ref && refS !== null ? dSpan(curS, refS) : ""}`, key, curS, tip2];
  };
  const bioRxn = b.sinkRoot >= 0 ? b.sinkRoot : (ref && ref.sinkRoot >= 0 ? ref.sinkRoot : S.cfg.objective);
  const showBio = b.biomass > 1e-7 || (ref && ref.biomass > 1e-7);
  const bio = showBio
    ? bars([row(t("cb.biomass"), b.biomass, `rxn:${bioRxn}`,
        t("cb.biomassTip" + suf, { n: b.sinkRxns || ref?.sinkRxns || 0 }), ref ? ref.biomass / ref.uptake : null)], "#5fd38d", !!ref)
    : "";
  // Merge current and reference products so newly appearing or disappearing secretions show their shift
  const curMap = new Map(b.products.map((q) => [q.met, q]));
  const refMap = ref ? new Map(ref.products.map((q) => [q.met, q])) : null;
  const prodMets = new Set();
  for (const q of b.products) if (q.flux / b.uptake > 0.002) prodMets.add(q.met);
  if (ref) for (const q of ref.products) if (q.flux / ref.uptake > 0.002) prodMets.add(q.met);
  const merged = [...prodMets].map((met) => {
    const c = curMap.get(met), r = refMap?.get(met);
    const flux = c ? c.flux : 0, curS = flux / b.uptake, refS = r ? r.flux / ref.uptake : 0;
    const external = c ? c.external : r.external;
    return { met, flux, curS, refS, external };
  }).sort((a, c) => Math.max(c.curS, c.refS) - Math.max(a.curS, a.refS)).slice(0, 8);
  const out = merged.map((q) => row(name(q.met) + (q.external ? "" : " · " + t("cb.drained")), q.flux, `met:${q.met}`, "", ref ? q.refS : null));
  // Human-GEM in serum takes carbon from 29 metabolites at once: naming them all turns the line
  // into a wall of text, so only the ones that carry the bulk of it are spelled out.
  const from = b.sources.filter((q) => q.flux / b.uptake > 0.002);
  const src = from.length === 1
    ? name(from[0].met)
    : from.slice(0, 3).map((q) => `${name(q.met)} ${sh(q.flux)}`).join(", ")
      + (from.length > 3 ? " " + t("cb.more", { n: from.length - 3 }) : "");
  let upDelta = "";
  if (ref) {
    const dUp = (b.uptake - ref.uptake) / ref.uptake;
    if (Math.abs(dUp) >= 0.005) {
      upDelta = ` <span class="cb-d ${dUp > 0 ? "up" : "down"}" title="${esc(`${fmtFlux(ref.uptake)} → ${fmtFlux(b.uptake)}`)}">(${dUp > 0 ? "+" : "−"}${Math.round(Math.abs(100 * dUp))} %)</span>`;
    }
  }
  let h = `<h4>${t("cb.title" + suf)}${small(t("cb.unit" + suf))}</h4>${tabs}`
    + `<div class="meta">${t("cb.total" + suf, { x: fmtFlux(b.uptake), src: esc(src) })}${upDelta} · ${docLink}</div>`
    + bio + bars(out, "#4cc9f0", !!ref);
  if (Math.abs(b.residual) / b.uptake > 0.005) {
    h += `<div class="note">${t("cb.gap" + suf, { x: fmtFlux(b.residual), p: sh(b.residual), n: b.offenders.length,
      list: b.offenders.slice(0, 3).map((o) => esc(S.model.rxns[o.rxn].id)).join(", ") })}</div>`;
  }
  if (Math.abs(b.unknown) / b.uptake > 0.005) h += `<div class="note">${t("cb.opaque" + suf, { x: fmtFlux(b.unknown), p: sh(b.unknown) })}</div>`;
  return h;
}

function summaryHtml() {
  const f = frame();
  if (!f) return `<div class="kind">${t("sum.title")}</div><h3>${esc(S.model.meta.name || S.model.meta.id)}</h3><p class="meta">${t("sum.computing")}</p>`;
  const { model } = S;
  const obj = model.rxns[S.cfg.objective];
  let active = 0;
  for (const x of f.v) if (x) active++;
  let vs = "";
  if (f.ref) {
    const r0 = f.ref.objective, pct = Math.abs(r0) > 1e-12 ? Math.round(100 * (f.objective / r0 - 1)) : 0;
    vs = `<div class="delta ${pct < 0 ? "down" : pct > 0 ? "up" : ""}">${pct > 0 ? "+" : ""}${pct} % ${f.ref.scen ? t("sum.vsScen", { name: esc(f.ref.scen.name), x: fmtFlux(r0) }) : t("sum.vsref", { x: fmtFlux(r0) })}</div>`;
  }
  const qs = quickStartHtml();
  const qsTop = qs.includes("qs-box") ? qs : "";
  const qsBot = qs.includes("qs-restore") ? qs : "";
  let h = `<div class="kind">${t("sum.title")}${S.result.frames.length > 1 ? " · t = " + fmtTime(f.t) : ""}</div><h3>${esc($("modelSelect").selectedOptions[0]?.text || model.meta.id || "")}</h3><div class="meta">${esc(model.meta.name || "")}</div>
    ${qsTop}
    <div id="sumCards" class="cards">
      <div class="card"><div class="lbl">${t(isGrowthRxn(obj) ? "sum.growth" : "sum.objective")}</div><div class="big">${fmtFlux(f.objective)}<small><a class="unitlink" target="_blank" href="docs.html?lang=${docsLang()}#${docsLang()}-units" title="${esc(t(isGrowthRxn(obj) ? "unit.growthTip" : "unit.fluxTip"))}">${isGrowthRxn(obj) ? "h⁻¹" : "mmol/gDW/h"}</a></small></div>${vs}</div>
      ${S.cfg.secondary && f.status === "optimal" ? `<div class="card"><div class="lbl">${t("sum.secondary")}</div><div class="big">${fmtFlux(f.v[S.cfg.secondary.rxn])}<small>${isGrowthRxn(model.rxns[S.cfg.secondary.rxn]) ? "h⁻¹" : "mmol/gDW/h"}</small></div><div class="delta">${esc(model.rxns[S.cfg.secondary.rxn].n)} · ${t("sum.secKeep", { p: Math.round(100 * S.cfg.secondary.frac) })}</div></div>` : ""}
      <div class="card"><div class="lbl">${t("sum.active")}</div><div class="big">${active}<small>${t("sum.of", { n: model.rxns.length })}</small></div></div>
      ${f.biomass ? `<div class="card"><div class="lbl">${t("sum.biomass")}</div><div class="big">${f.biomass.toFixed(2)}<small>gDW/L</small></div></div>` : ""}
    </div>`;
  // A marked regulon is its own view now, not an appendix to the model summary: see regulonHtml(). All the
  // summary says is that one is marked, with a way back into it.
  if (REG.markedTf) {
    h += `<h4>${t("reg.sumTitle")}</h4><p class="meta"><span class="linkish" data-openreg="1">`
      + `${esc(t("reg.openMarked", { tf: REG.markedTf, n: REG.markedRxns?.size || 0 }))}</span></p>`;
  }
  if (REG.rnaSummary) h += rnaOverviewHtml(f);
  if (MTB.result) h += mtbOverviewHtml(f);
  if (S.poolMode !== "none") h += poolSummaryHtml(f);
  if (S.result.evList?.length) {
    h += `<h4>${t("sum.events")}</h4><div class="evlist">${S.result.evList.map((ev) => `<div class="${f.t > ev.t ? "done" : ""}">${esc(ev.type === "medium" ? t("sum.evMedium", { t: fmtTime(ev.t), name: mediumName(ev.mediumId) }) : t("sum.evAdd", { t: fmtTime(ev.t), c: ev.conc, name: eventName(ev) }))}</div>`).join("")}</div>`;
  }
  if (f.status !== "optimal") return h + `<div class="note">${t("sum.nosol", { why: esc(statusWhy(f.status)) })}</div>`;
  h += plainSummaryHtml(f);
  if (f.relaxed) h += `<div class="note">${t("sum.relaxed")}</div>`;
  if (Math.abs(f.objective) < 1e-9) h += `<div class="note">${t("sum.zero")}</div>`;
  if (f.ref) h += changedHtml(f);
  h += compare.summaryHtml(f);
  const fate = labelFate(f);
  if (fate) {
    h += `<h4>${t("sum.fate")}${small(t("sum.fateUnit"))}</h4>` +
      bars(fate.rows.slice(0, 10).map(([n, v, k]) => [n, (100 * v / fate.total).toFixed(1) + " %", k, v / fate.total]), `linear-gradient(90deg,${enrichColor(0.15)},${enrichColor(1)})`);
    if (fate.rest > fate.total * 0.005) h += `<div class="bar-row"><span class="nm" style="color:var(--muted)">${t("sum.rest")}</span><span class="val">${(100 * fate.rest / fate.total).toFixed(1)} %</span></div>`;
  } else if (!S.supplies.some(isLabelled)) {
    if (!f.ref) h += `<div class="note">${t("sum.noTracer")}</div>`;
  } else if (!f.e) {
    h += `<div class="note">${t("sum.tracerIdle")}</div>`;
  }
  const up = [], out = [];
  for (const [met, ex] of S.sim.exchanges) {
    const x = f.v[ex.rxn] * ex.dir;
    if (Math.abs(x) < 1e-9 || S.index.currency[model.mets[met].b]) continue;
    (x > 0 ? up : out).push([model.bases[model.mets[met].b].n, Math.abs(x), `met:${met}`]);
  }
  f.srcItems?.forEach((it, i) => { if (f.sourceFlux[i] > 1e-9) up.push([t("sum.injection", { n: S.index.metName(it.met) }), f.sourceFlux[i], `met:${it.met}`]); });
  const top = (arr, color) => { arr.sort((a, b) => b[1] - a[1]); const mx = arr.length ? arr[0][1] : 1; return bars(arr.slice(0, 8).map(([n, v, k]) => [n, fmtFlux(v), k, v / mx]), color); };
  h += limitsHtml(f);
  h += metValueHtml(f);
  h += cofactorHtml(f);
  h += carbonBudgetHtml();
  h += `<h4>${t("sum.uptake")}${small("mmol/gDW/h")}</h4>${top(up, "#5fd38d") || '<p class="meta">—</p>'}`;
  h += `<h4>${t("sum.secretion")}</h4>${top(out, "#4cc9f0") || '<p class="meta">—</p>'}`;
  if (S.result.frames.length > 1) h += `<h4>${t("sum.medium")}${small(t("sum.mediumUnit"))}</h4>${concChart()}`;
  h += `<div class="sum-dl-hint"><span>${t("sum.downloadHint")}</span><button type="button" class="link" data-act="openExport">${esc(t("h.export"))}</button></div>`;
  return h + qsBot;
}

function concChart() {
  const frames = S.result.frames, n = frames.length;
  const added = new Set((S.result.evList || []).filter((ev) => ev.type === "add").map((ev) => ev.met));
  const pool = S.result.instant ? [...S.result.instant] : S.supplies.filter((it) => !it.unlimited && !it.hold).map((it) => it.met);
  // each component against its own maximum, so that additions and depletion read on one scale
  const items = pool.map((met) => {
    let mx = 0;
    for (const f of frames) mx = Math.max(mx, f.conc?.get(met) || 0);
    return { met, mx, end: mx ? (frames[n - 1].conc?.get(met) || 0) / mx : 1, added: added.has(met) ? 1 : 0 };
  }).filter((o) => o.mx > 0).sort((a, b) => b.added - a.added || a.end - b.end).slice(0, 6);
  const colors = ["#ffbe3c", "#4cc9f0", "#5fd38d", "#ff7eb6", "#b48cff", "#ff9f5a"];
  const W = 300, H = 120, px = (k) => 6 + (k / Math.max(1, n - 1)) * (W - 12), py = (y) => H - 8 - Math.min(1.05, y) * (H - 16);
  const lines = items.map((o, i) => `<polyline fill="none" stroke="${colors[i]}" stroke-width="1.6" points="${frames.map((f, k) => `${px(k).toFixed(1)},${py((f.conc?.get(o.met) || 0) / o.mx).toFixed(1)}`).join(" ")}"/>`).join("");
  const cur = `<line x1="${px(S.frameIdx)}" x2="${px(S.frameIdx)}" y1="4" y2="${H - 4}" class="chart-cursor" stroke="#fff" stroke-dasharray="3 3"/>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${eventMarks(px, H)}${lines}${cur}</svg>
    <div class="meta">${items.map((o, i) => `<span style="color:${colors[i]}">■</span> ${esc(S.model.bases[S.model.mets[o.met].b].n)}`).join(" &nbsp; ")}<br>${t(S.result.evList?.length ? "sum.logAxisEv" : "sum.logAxis", { a: fmtTime(frames[0].t), b: fmtTime(frames[n - 1].t) })}</div>`;
}

/** Collapsible section inside metabolite / reaction detail cards (remembers folded state across selections). */
const detSec = (id, titleKey, body, badge = "") => {
  if (!body) return "";
  const open = S.detFold.has(id) ? "" : " open";
  return `<details class="det-sec" data-detsec="${id}"${open}><summary><span>${esc(t(titleKey))}</span>${badge ? `<span class="det-sec-badge">${badge}</span>` : ""}</summary><div class="det-sec-body">${body}</div></details>`;
};

/** "Plot over time" on a reaction or metabolite card, only for a dynamic result (js/ui/timeplot.js). */
function plotAddBtn(kind, ref) {
  if (!tplot || !S.result || S.result.frames.length < 2) return "";
  const on = tplot.plotted(kind, ref);
  return `<button type="button" class="link tp-add${on ? " on" : ""}" data-plotadd="${kind}:${ref}">${esc(t(on ? "tp.onPlot" : "tp.add"))}</button>`;
}

function metHtml(m) {
  const { model, index } = S, met = model.mets[m], base = model.bases[met.b], f = frame();
  const st = S.structures[base.id];
  const ids = [["KEGG", base.kegg, "https://www.kegg.jp/entry/"], ["HMDB", base.hmdb, "https://hmdb.ca/metabolites/"], ["ChEBI", base.chebi, "https://www.ebi.ac.uk/chebi/searchId.do?chebiId="]]
    .filter((x) => x[1]).map(([k, v, url]) => `<a href="${url}${encodeURIComponent(v)}" target="_blank" rel="noopener">${k} ${esc(v)}</a>`).join(" · ");

  // ---- Header (always visible) ----
  let h = `<div class="kind">${t("met.kind")}</div><h3>${esc(base.n)}</h3>${plotAddBtn("met", m)}`;
  if (met.user || base.user) h += `<div class="note edtag">${t(base.user ? "ed.tagNewMet" : "ed.tagNewComp")}</div>`;
  h += `<div class="tabs">${index.metsOfBase[met.b].filter((x) => !model.mets[x].removed).map((x) => `<button class="${x === m ? "on" : ""}" data-go="met:${x}">${esc(compName(model.mets[x].c))}</button>`).join("")}</div>`;

  // ---- 1. Properties (inherent / descriptive) ----
  let props = `<div class="meta">${esc(base.f || t("met.noFormula"))} · ${esc(met.id)}${ids ? "<br>" + ids : ""}</div>`;
  if (st) {
    props += `<div class="molbox" id="detMol"></div>`;
    if (f?.uncertain?.[m]) props += `<div class="note">${t("met.uncertain")}</div>`;
  } else {
    props += `<div class="note">${t("met.noStruct")}${f?.metE ? t("met.noStructLabel", { x: (100 * f.metE[m]).toFixed(1) }) : ""}.</div>`;
  }
  const D = depths(), d = D.depth[m];
  props += `<div class="meta">${index.currency[met.b] ? t("met.depthCur") : d < 0 ? t("met.depthNone") : d === 0 ? t("met.depth0") : t("met.depth", { d, p: Math.round((100 * d) / Math.max(1, D.max)) })}</div>`;
  // Known regulators of enzymes touching this metabolite (curated network, inherent to the model)
  if (!(REG.result && f?.v) && REG.index) {
    const byTf = new Map();
    for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) {
      const j = index.rxnList[p];
      if (model.rxns[j].removed) continue;
      for (const x of regulatorsOfReaction(REG.index, model, j)) {
        if (!byTf.has(x.tf)) byTf.set(x.tf, { tf: x.tf, sign: x.sign, n: 0 });
        const e = byTf.get(x.tf);
        if (e.sign !== x.sign) e.sign = 0;
        e.n++;
      }
    }
    const items = [...byTf.values()].sort((a, b) => b.n - a.n).slice(0, 8);
    if (items.length) {
      props += `<h4>${t("reg.metKnownTitle")}</h4><div class="rna-chips">`
        + items.map((x) => `<span class="rna-chip known" data-marktf="${esc(x.tf)}" title="${esc(t("reg.metKnownTip", { n: x.n }) + " — " + t("reg.clickMarkTf"))}">${esc(x.tf)} ${x.sign > 0 ? "+" : x.sign < 0 ? "&minus;" : "&plusmn;"}</span>`).join("")
        + `</div>` + unlockHint("rna");
    }
  }
  // Natural-abundance isotopologues (when no tracer is active: an inherent property of the chemical formula)
  if (!f?.e) {
    const nat = naturalMid(base.f);
    if (nat) props += `<h4>${t("mid.title")}${small(t("mid.natural"))}</h4>${midBars(nat.dist, 1)}<div class="meta" style="margin-top:6px">${t("mid.naturalCaption", { f: esc(base.f) })}${nat.ignored.length ? " " + t("mid.naturalIgnored", { els: esc(nat.ignored.join(", ")) }) : ""}</div>`;
  }

  // ---- 2. Actions ----
  const ppMet = S.supplies.find((it) => S.model.mets[it.met].b === met.b && S.sim.exchanges.has(it.met))?.met; // its medium form
  const ppCached = ppMet !== undefined && S.phasePlaneCache?.result === S.result && S.phasePlaneCache.frameIdx === S.frameIdx ? (S.phasePlaneCache.map.get(ppMet) || "") : "";
  let acts = `<div class="actions"><button data-act="supply">${t("met.addSupply")}</button><button data-act="label">${t("met.label")}</button><button data-act="pathFrom" title="${esc(t("pq.btnTitle"))}">${t("pq.fromHere")}</button>${ppMet !== undefined ? `<button data-act="phase" title="${esc(t("pp.title"))}">${t("pp.button")}</button>` : ""}</div><div id="ppOut">${ppCached}</div>`;
  if (S.editMode) acts += `<div class="actions edit"><button data-act="newRxnMet">${t("ed.act.newRxnMet")}</button><button data-act="newComp">${t("ed.act.newComp")}</button><button data-act="removeMet" class="danger">${t("ed.act.removeMet")}</button></div>`;

  // ---- 3. Results (simulation & loaded omics) ----
  let res = "";
  if (f?.e) {
    if (st && f.metE) res += `<div class="meta">${t("met.meanEnrich", { x: `<b style="color:var(--hot)">${(100 * f.metE[m]).toFixed(1)} %</b>` })}</div>`;
    res += `<h4>${t("mid.title")}${small(t("mid.unit"))}</h4><div id="detMid"></div>`;
  }
  if (MTB.result?.fcByBase.has(met.b)) {
    const fc = MTB.result.fcByBase.get(met.b), q = MTB.result.qByBase.get(met.b) ?? 1;
    const qs = q < 1e-4 ? q.toExponential(0) : q.toFixed(3);
    res += `<div class="note">${t("mtb.metLine", { fc: `${fc > 0 ? "+" : ""}${fc.toFixed(2)}`, fold: `×${Math.pow(2, fc).toFixed(2)}`, q: qs })} <button type="button" class="link" data-act="mtbTraceMet">${esc(t("mtb.designTracerMet"))}</button></div>`;
  }
  res += poolMetHtml(m);
  if (f?.ref?.scen) res += `<div id="detCmp"></div>`;
  if (f?.metValue && f.status === "optimal") res += `<div class="meta" style="margin-top:6px" title="${esc(t("met.valueTitle"))}">${t("met.value", { x: `<b>${fmtFlux(f.metValue[m])}</b>` })}</div>`;
  if (REG.result && f?.v) {
    const mr = metaboliteRegulators(model, REG.result, REG.rnaSummary, f.v, m, regProcessOpts());
    if (mr.items.length) {
      const scopeTag = mr.scope === "base" ? t("reg.metAllComp") : compName(met.c);
      const spec = mr.scope === "base" ? { kind: "met", base: met.b } : { kind: "met", met: m };
      res += `<h4>${t("reg.metTitle")}${small(esc(scopeTag))}</h4><div class="reg-list">`
        + mr.items.map((it) => {
          const dirCls = it.netPush > 0.01 ? "reg-up" : it.netPush < -0.01 ? "reg-down" : "reg-mixed";
          const arrow = it.netPush > 0.01 ? "&uarr;" : it.netPush < -0.01 ? "&darr;" : "&middot;";
          const pPct = Math.round(100 * it.prodShare), cPct = Math.round(100 * it.consShare);
          const fbaTag = fbaBadgeHtml(it.tf, spec);
          const sub = [
            pPct ? `${t("reg.metProd")} ${pPct}%` : "",
            cPct ? `${t("reg.metCons")} ${cPct}%` : "",
          ].filter(Boolean).join(" · ");
          const drv = it.drivers[0] ? ` · ${esc(it.drivers[0].name.slice(0, 28))}` : "";
          const ov = it.sharedWith.length ? ` · ${t("reg.sharedShort", { tf: esc(it.sharedWith[0].tf), p: it.sharedWith[0].pct })}` : "";
          return `<div class="reg-row ${dirCls}" data-marktf="${esc(it.tf)}" title="${esc(t("reg.clickMarkTf"))}">`
            + `<span class="reg-arrow">${arrow}</span>`
            + `<span class="nm"><b>${esc(it.tf)}</b>${fbaTag}</span>`
            + `<span class="val">${Math.round(100 * it.totalShare)}%</span>`
            + `<span class="reg-genes">${sub}${drv}${ov}</span></div>`;
        }).join("") + `</div>`;
    }
  }
  const prod = [], cons = [];
  for (let p = index.rxnStart[m]; p < index.rxnStart[m + 1]; p++) {
    const j = index.rxnList[p], x = f ? f.v[j] * index.rxnCoef[p] : 0;
    if (model.rxns[j].removed) continue;
    if (x > 1e-9) prod.push([model.rxns[j].n, x, `rxn:${j}`]); else if (x < -1e-9) cons.push([model.rxns[j].n, -x, `rxn:${j}`]);
  }
  const top = (arr, color) => { arr.sort((a, b) => b[1] - a[1]); const mx = arr.length ? arr[0][1] : 1; return bars(arr.slice(0, 10).map(([n, v, k]) => [n, fmtFlux(v), k, v / mx]), color); };
  if (prod.length || cons.length) {
    res += `<h4>${t("met.producedBy")}</h4>${top(prod, "#5fd38d") || '<p class="meta">—</p>'}<h4>${t("met.consumedBy")}</h4>${top(cons, "#4cc9f0") || '<p class="meta">—</p>'}`;
  } else {
    const n = index.rxnStart[m + 1] - index.rxnStart[m];
    res += `<h4>${t("met.rxns", { n })}${small(t("met.noFlux"))}</h4>` +
      Array.from(index.rxnList.subarray(index.rxnStart[m], index.rxnStart[m + 1])).filter((j) => !model.rxns[j].removed).slice(0, 12).map((j) => `<div class="bar-row" data-go="rxn:${j}"><span class="nm">${esc(model.rxns[j].n)}</span><span class="val">${model.rxns[j].id}</span></div>`).join("");
  }

  return h
    + detSec("met.props", "det.properties", props)
    + detSec("met.actions", "det.actions", acts)
    + detSec("met.results", "det.results", res);
}

const sampler = (f) => f.sampler || (f.sampler = new IsotopologueSampler(S.sim.tracer, S.index, f.v, f.inputs, f.e, f.elements));

/** Bar chart of a mass distribution; trailing isotopologues below 0.2 % are cut. */
function midBars(full, dec) {
  let last = full.length - 1;
  while (last > 1 && full[last] < 0.002) last--;
  const dist = full.slice(0, last + 1), every = dist.length > 14 ? Math.ceil(dist.length / 10) : 1;
  return `<div class="mid">${dist.map((p, k) => `<div class="col" title="M+${k}: ${(100 * p).toFixed(dec + 1)} %">${p >= 0.03 && dist.length <= 14 ? `<span style="bottom:${(100 * p).toFixed(1)}%">${(100 * p).toFixed(p < 0.995 ? dec : 0)}</span>` : ""}<i style="height:${(100 * p).toFixed(1)}%"></i></div>`).join("")}</div>
    <div class="mid-axis">${dist.map((_, k) => `<span>${k % every ? "" : dist.length > 9 ? k : "M+" + k}</span>`).join("")}</div>`;
}

/** Bars of the mass isotopologue distribution of a metabolite (steady state with a tracer). */
function midHtml(f, m) {
  const cache = f.mids || (f.mids = new Map());
  let r = cache.get(m);
  if (r === undefined) cache.set(m, (r = sampler(f).mid(m, 2000, 220)));
  if (!r) return `<p class="meta">${t("mid.none")}</p>`;
  return `${natToggle()}${midBars(midShown(r.dist, m, f), 0)}
    <div class="meta" style="margin-top:6px">${t(S.natAb ? "mid.captionNat" : "mid.caption", { n: r.n })}</div>${r.approx > 0.1 ? `<div class="note">${t("mid.approx", { p: Math.round(100 * r.approx) })}</div>` : ""}`;
}

/** The isotopologue distribution as shown: with natural abundance added when the user asks for it. */
function midShown(dist, m, f) {
  if (!S.natAb) return dist;
  const els = f?.elements || S.result?.frames.find((x) => x.elements)?.elements || [];
  return withNaturalAbundance(dist, S.model.bases[S.model.mets[m].b].f, new Set(els)) || dist;
}
const natToggle = () => `<label class="nat-tg" title="${esc(t("mid.natTitle"))}"><input type="checkbox" data-natab${S.natAb ? " checked" : ""}> ${t("mid.natToggle")}</label>`;

/** Time-aware sampler of the finished dynamic run (null while it is still running or without label). */
function dynSampler() {
  const R = S.result;
  if (!R || !R.instant || R.frames.length < 2) return null;
  const els = R.frames.find((f) => f.e)?.elements;
  if (!els) return null;
  return R.dynS || (R.dynS = IsotopologueSampler.dynamic(S.sim.tracer, S.index, R.frames, els, R.dyn.pool, R.instant));
}

function midDynHtml(m) {
  const R = S.result, fi = Math.min(S.frameIdx, R.frames.length - 1), cache = R.midCache || (R.midCache = new Map()), key = fi + ":" + m;
  let r = cache.get(key);
  // 2000 molecules also while the animation plays: fewer made 2-3 % isotopologues flicker between frames
  if (r === undefined) cache.set(key, (r = dynSampler().mid(m, 2000, 220, fi)));
  if (!r) return `<p class="meta">${t("mid.none")}</p>`;
  return `${natToggle()}${midBars(midShown(r.dist, m, R.frames[fi]), 0)}
    <div class="meta" style="margin-top:6px">${t("mid.dynCaption", { n: r.n, t: fmtTime(R.frames[fi].t) })}</div>${r.approx > 0.1 ? `<div class="note">${t("mid.approx", { p: Math.round(100 * r.approx) })}</div>` : ""}
    <div class="midtime" id="midTime">${R.midTime?.has(m) ? midTimeSvg(R.midTime.get(m)) : `<button data-act="midTime">${t("mid.overTime")}</button>`}</div>`;
}

const MID_COLORS = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9", "#e66767", "#8fa3c8"];

/** Isotopologue fractions of one metabolite at up to 30 time points of the run. */
async function midTimeSeries(m) {
  const R = S.result, ds = dynSampler(), n = R.frames.length, step = Math.max(1, Math.ceil(n / 30)), idx = [];
  for (let i = 0; i < n; i += step) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  const dists = [];
  for (const i of idx) {
    const r = R.frames[i].e ? ds.mid(m, 600, 60, i) : null;
    dists.push(r ? r.dist : null);
    if (dists.length % 4 === 0) await new Promise((res) => setTimeout(res, 0));
  }
  const len = dists.reduce((a, d) => Math.max(a, d ? d.length : 0), 0);
  // before any label everything is M+0
  return { idx, dists: dists.map((d) => d || Array.from({ length: len }, (_, k) => (k ? 0 : 1))), len };
}

function midTimeSvg(ts) {
  const n = S.result.frames.length, W = 300, H = 130;
  const px = (k) => 6 + (k / Math.max(1, n - 1)) * (W - 12), py = (y) => H - 8 - y * (H - 16);
  const top = Array.from({ length: ts.len }, (_, k) => [k, Math.max(...ts.dists.map((d) => d[k] || 0))]).filter((x) => x[1] > 0.03).sort((a, b) => b[1] - a[1]).slice(0, 7).map((x) => x[0]).sort((a, b) => a - b);
  const lines = top.map((k, i) => `<polyline fill="none" stroke="${MID_COLORS[i]}" stroke-width="1.8" stroke-linejoin="round" points="${ts.idx.map((fi, q) => `${px(fi).toFixed(1)},${py(ts.dists[q][k] || 0).toFixed(1)}`).join(" ")}"/>`).join("");
  const cur = `<line x1="${px(S.frameIdx)}" x2="${px(S.frameIdx)}" y1="4" y2="${H - 4}" class="chart-cursor" stroke="#fff" stroke-dasharray="3 3"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${eventMarks(px, H)}${lines}${cur}</svg>
    <div class="meta" style="margin-top:4px">${top.map((k, i) => `<span style="color:${MID_COLORS[i]}">■</span> M+${k}`).join(" &nbsp; ")}<br>${t("mid.timeCaption")}</div>`;
}

/** Isotopologue distribution of the current result (cached; same sampling as the panel bars). */
function currentMid(f, m) {
  if (S.result.frames.length === 1) {
    const cache = f.mids || (f.mids = new Map());
    if (!cache.has(m)) cache.set(m, sampler(f).mid(m, 2000, 220));
    return cache.get(m);
  }
  const ds = dynSampler();
  if (!ds) return null;
  const R = S.result, fi = Math.min(S.frameIdx, R.frames.length - 1), cache = R.midCache || (R.midCache = new Map()), key = fi + ":" + m;
  if (!cache.has(key)) cache.set(key, ds.mid(m, 2000, 220, fi));
  return cache.get(key);
}

/** Fill the isotopologue box of the metabolite panel (sampling takes up to a few hundred ms). */
function fillMid(box, f, m) {
  if (S.result.frames.length === 1) { setTimeout(() => { if (box.isConnected) box.innerHTML = midHtml(f, m); }, f.mids?.has(m) ? 0 : 30); return; }
  if (!dynSampler()) { box.innerHTML = `<p class="meta">${t("mid.pending")}</p>`; return; }
  const paint = () => {
    if (!box.isConnected) return;
    box.innerHTML = midDynHtml(m);
    const btn = box.querySelector('[data-act="midTime"]');
    if (btn) btn.onclick = async () => {
      btn.disabled = true; btn.textContent = t("mid.computing");
      const R = S.result, ts = await midTimeSeries(m);
      if (R !== S.result) return;
      (R.midTime || (R.midTime = new Map())).set(m, ts);
      if (box.isConnected) paint();
    };
  };
  if (S.result.midCache?.has(Math.min(S.frameIdx, S.result.frames.length - 1) + ":" + m)) paint(); else setTimeout(paint, 30);
}

/** Inherent standard dG'm line of the reaction card (Properties). */
function dgPropHtml(j) {
  const D = S.flowData, r = S.model.rxns[j];
  if (!D.hasDG || r.m.length < 2) return "";
  const g = D.dG[j];
  if (!Number.isFinite(g)) return `<dt>ΔG′<sub>m</sub></dt><dd>${t(r.user ? "dg.noneUser" : "dg.none")}</dd>`;
  const sd = D.dGsd[j];
  let h = `${g > 0 ? "+" : ""}${g.toFixed(1)} ± ${sd.toFixed(1)} kJ/mol${small(t("dg.forward"))}`;
  if (sd > 20) h += `<br><span style="color:var(--muted)">${t("dg.uncertain")}</span>`;
  const only = r.lb >= 0 && r.ub > 0 ? 1 : r.ub <= 0 && r.lb < 0 ? -1 : 0, bad = (s) => s * g - 2 * sd > IMPOSSIBLE_DG;
  if (only && bad(only)) {
    const names = new Set(r.m.map((m) => S.model.bases[S.model.mets[m].b].n));
    h += `<br><span class="err">⚠ ${t(names.has("FAD") && names.has("FADH2") ? "dg.impossibleFad" : "dg.impossible", { x: "+" + (only * g).toFixed(0) })}</span>`;
  }
  return `<dt>ΔG′<sub>m</sub></dt><dd>${h}</dd>`;
}

/** Simulation-dependent thermodynamic driving force along the active flux v (Results). */
function dgRunHtml(j, v) {
  const D = S.flowData, r = S.model.rxns[j];
  if (!D.hasDG || r.m.length < 2 || !v) return "";
  const g = D.dG[j];
  if (!Number.isFinite(g)) return "";
  const sd = D.dGsd[j], run = Math.sign(v) * g;
  let h = t(run > 5 ? "dg.runUp" : run < -5 ? "dg.runDown" : "dg.runEq", { x: (run > 0 ? "+" : "") + run.toFixed(1), w: fmtFlux(-v * g) });
  const only = r.lb >= 0 && r.ub > 0 ? 1 : r.ub <= 0 && r.lb < 0 ? -1 : 0;
  if (!only && Math.sign(v) * g - 2 * sd > IMPOSSIBLE_DG) {
    h += `<br><span class="err">⚠ ${t("dg.runImpossible", { x: "+" + (Math.sign(v) * g).toFixed(0) })}</span>`;
  }
  return `<dt>${t("dg.activeLabel")}</dt><dd>${h}</dd>`;
}

function rxnHtml(j) {
  const { model, index } = S, r = model.rxns[j], f = frame(), v = f ? f.v[j] : 0;
  const am = S.atommaps[r.id];
  const side = (sign) => r.m.map((m, q) => (r.c[q] * sign > 0 ? `${Math.abs(r.c[q]) !== 1 ? +Math.abs(r.c[q]).toPrecision(3) + " " : ""}<span class="linkish" data-go="met:${m}">${esc(index.metName(m))}</span>` : null)).filter(Boolean).join(" + ");
  const rev = r.lb < 0 && r.ub > 0;
  const eqModel = `${side(-1)} ${rev ? "⇌" : "→"} ${side(1)}`;
  const eqRev = `${side(1)} → ${side(-1)}`;
  let mapTxt = t("rxn.mapNone");
  if (r.m.length < 2) mapTxt = t("rxn.mapExchange");
  else if (am) {
    const kind = { id: t("rxn.mapId"), map: "RXNMapper", mcs: t("rxn.mapMcs"), part: t("rxn.mapPart"), user: t("ed.map.k.user"), inherit: t("ed.map.k.inherit", { id: am.from || "" }) }[am.k] || am.k;
    mapTxt = am.cur ? t("rxn.mapCurated") : `${kind}${am.c != null && am.k === "map" ? t("rxn.mapConf", { x: (+am.c).toFixed(2) }) : ""}${am.p ? t("rxn.mapIncomplete") : ""}`;
  }
  const act = S.result?.pert?.get(j);
  let note = "";
  if (act !== undefined) {
    note = `<div class="note" style="border-left-color:var(--danger)">${t("pert.active", { x: Math.round(100 * act) })}</div>`;
    if (act > 0 && f?.ref && Math.abs(f.ref.v[j]) <= 1e-9) note += `<div class="note">${t("pert.kdNoRef")}</div>`;
  }
  if (S.ctxBlock && S.ctxBlock.includes(j)) {
    const ctx = currentContext(), genes = offGenesOf(r.g, offGenes(ctx, S.base.model.genes));
    note += `<div class="note ctxnote">${t(S.context.mode === "penalty" ? "ctx.rxnPenal" : "ctx.rxnBlocked", { ctx: esc(ctx.name), genes: esc(genes.join(", ")) })}</div>`;
  } else if (S.ctxBlock && S.context.mode === "complex" && r.g) {
    const ctx = currentContext(), genes = offGenesOf(r.g, offGenes(ctx, S.base.model.genes));
    if (genes.length) note += `<div class="note ctxnote">${t("ctx.rxnKept", { ctx: esc(ctx.name), genes: esc(genes.join(", ")) })}</div>`;
  }
  let mtbKv = "";
  if (!MTB.result) mtbKv = `<dt>${t("h.mtb")}</dt><dd>${unlockHint("mtb")}</dd>`;
  if (MTB.result) {
    const step = MTB.result.stepByRxn?.get(j);
    const dir = step ? step.direction : (v < -1e-9 ? -1 : 1);
    const ddg = deltaDeltaG(model, j, MTB.result.fcByBase, { direction: dir, T: S.base?.thermo?.cond?.T });
    const ddgTxt = ddg ? t(ddg.partial ? "mtb.ddgPartial" : "mtb.ddg", { x: (ddg.ddg > 0 ? "+" : "") + ddg.ddg.toFixed(1), m: ddg.measured, n: ddg.total }) : "";
    const obsTxt = MTB.result.obsRxns.has(j) ? t("mtb.rxnObs") : t("mtb.rxnUnobs");
    mtbKv = `<dt>${t("h.mtb")}</dt><dd>${obsTxt}${ddgTxt ? `<br>${ddgTxt}` : ""}</dd>`;
  }
  let rnaKv = "";
  const rnaInfo = REG.rnaSummary?.rxnInfo?.get(j);
  const active = REG.result ? activeTfsForReaction(REG.result, j) : [];
  const activeByTf = new Map(active.map((x) => [x.tf, x]));
  const known = regulatorsOfReaction(REG.index, S.model, j);
  const rxnTfs = known.map((k) => ({ ...k, live: activeByTf.get(k.tf) || null }))
    .sort((a, b) => (b.live ? Math.abs(b.live.zRna) + 1e6 : 0) - (a.live ? Math.abs(a.live.zRna) + 1e6 : 0)
      || b.genes.length - a.genes.length)
    .slice(0, 8);
  const idxSigned = REG.index?.signed !== false;
  const chipOf = (x) => {
    const d = x.live ? x.live.dir : 0;
    const c = x.live ? (d > 0 ? " up" : d < 0 ? " down" : "") : " known";
    const mark = x.live ? (d > 0 ? "&uarr;" : d < 0 ? "&darr;" : "&middot;") : (!idxSigned ? "&bull;" : (x.sign > 0 ? "+" : x.sign < 0 ? "&minus;" : "&plusmn;"));
    const via = x.genes.slice(0, 3).map((g) => `${g.gene}${g.sign > 0 ? "+" : g.sign < 0 ? "\u2212" : ""}`).join(", ");
    const tip = (x.live ? `${x.tf} \u00b7 ${t("reg.tipActive", { t: x.live.zRna.toFixed(2) })}` : `${x.tf} \u00b7 ${t("reg.tipKnown")}`)
      + (via ? ` \u00b7 ${via}` : "") + ` \u2014 ${t("reg.clickMarkTf")}`;
    return `<span class="rna-chip${c}" data-marktf="${esc(x.tf)}" title="${esc(tip)}">${esc(x.tf)} ${mark}</span>`;
  };
  const dirOf = (x) => (x.live ? x.live.dir : x.sign);
  const pos = rxnTfs.filter((x) => dirOf(x) > 0), neg = rxnTfs.filter((x) => dirOf(x) < 0);
  const other = rxnTfs.filter((x) => dirOf(x) === 0);
  const line = (label, arr) => (arr.length
    ? `<div class="tf-line"><span class="tf-lbl">${label}</span><span class="rna-chips">${arr.map(chipOf).join("")}</span></div>` : "");
  const tfChipsHtml = rxnTfs.length
    ? line(t("reg.lineUp"), pos) + line(t("reg.lineDown"), neg) + line(t(!idxSigned && !pos.length && !neg.length ? "reg.lineBound" : "reg.lineMixed"), other)
    : "";
  if (rnaInfo) {
    const qTxt = Number.isFinite(rnaInfo.q) ? ` · q = ${rnaInfo.q < 1e-4 ? rnaInfo.q.toExponential(1) : rnaInfo.q.toFixed(3)}` : "";
    const chips = rnaInfo.genes.map((g) => {
      const c = g.log2fc >= 0.5 ? " up" : g.log2fc <= -0.5 ? " down" : "";
      const tip = `${g.gene}: log2FC = ${fmtFc(g.log2fc)}${Number.isFinite(g.q) ? `, q = ${g.q < 1e-4 ? g.q.toExponential(1) : g.q.toFixed(3)}` : ""}`;
      return `<span class="rna-chip${c}" data-go="gene:${esc(g.gene)}" title="${esc(tip)}">${esc(g.gene)} <b>${fmtFc(g.log2fc)}</b></span>`;
    }).join("");
    const isoTag = rnaInfo.iso
      ? `<div class="rna-iso-tag">&#8644; ${t("rna.ovIsoNote", { up: esc(rnaInfo.iso.up.gene), upFc: fmtFc(rnaInfo.iso.up.fc), dn: esc(rnaInfo.iso.down.gene), dnFc: fmtFc(rnaInfo.iso.down.fc) })}</div>`
      : "";
    rnaKv = `<dt>${t("rna.rxnLabel")}</dt><dd><b>${fmtFc(rnaInfo.fc)}</b>${qTxt}<div class="rna-chips">${chips}</div>${isoTag}</dd>`;
  }
  const tfKv = tfChipsHtml ? `<dt>${t("rna.rxnTfs")}</dt><dd>${tfChipsHtml}</dd>` : "";
  const tag = r.user ? t("ed.tagNewRxn") : r.edited ? t("ed.tagEditedRxn") : "";
  const altNode = (map.scene?.membrane || map.scene?.pathQuery)
    ? map.scene.nodes.find((n) => n.type === 1 && n.altTrans?.length > 1 && n.altTrans.includes(j))
    : null;
  let altHtml = "";
  if (altNode) {
    const sorted = [...altNode.altTrans].sort((a, b) => Math.abs(f?.v?.[b] ?? 0) - Math.abs(f?.v?.[a] ?? 0) || model.rxns[a].m.length - model.rxns[b].m.length);
    const bName = altNode.bridgeBase != null ? model.bases[altNode.bridgeBase]?.n || "" : "";
    altHtml = `<h4>${t("rxn.altTrans", { n: sorted.length })}${bName ? small(bName) : ""}</h4>`
      + `<p class="hint">${t("rxn.altTransHint")}</p><div class="reg-list">`
      + sorted.map((k) => {
        const vk = f ? f.v[k] : 0;
        const eqK = S.index.equation(k, vk || 1);
        const cur = k === j;
        const dirCls = Math.abs(vk) > 1e-9 ? "reg-up" : "reg-mixed";
        return `<div class="reg-row ${dirCls}" data-selrxn="${k}" title="${esc(model.rxns[k].id + " — " + eqK)}">`
          + `<span class="reg-arrow">${cur ? "●" : Math.abs(vk) > 1e-9 ? "→" : "·"}</span>`
          + `<span class="nm">${cur ? `<b>${esc(model.rxns[k].id)}</b>` : esc(model.rxns[k].id)}${model.rxns[k].g ? ` <span class="reg-sign">${esc(model.rxns[k].g.slice(0, 26))}</span>` : ""}</span>`
          + `<span class="val">${fmtFlux(Math.abs(vk))}</span>`
          + `<span class="reg-genes">${esc(eqK)}</span></div>`;
      }).join("") + `</div>`;
  }
  // The GPR rule read through the loaded cell type: undetected genes struck through, and, when the reaction
  // lost its enzyme because of them, which alternative of the rule fails and which subunit is missing.
  const ctxNow = currentContext();
  const ctxRuleOff = ctxNow ? ctxOffForRules(ctxNow) : null;
  const ctxHitsRule = ctxNow && r.g ? gprGenes(r.g).some((g) => ctxRuleOff.has(g)) : false;
  const ctxBlockedHere = !!(ctxNow && S.ctxBlock && (S.ctxBlockSet ??= new Set(S.ctxBlock)).has(j));
  const ctxWhy = ctxBlockedHere ? ctxWhyHtml(j, ctxNow, ctxRuleOff) : "";
  const rTags = classifyReaction(model, j, v);
  const tagsHtml = rTags.length
    ? `<div class="rxn-tags">${rTags.map((id) => `<button type="button" class="rtag-chip g-${RTAG_GROUP.get(id) || "other"}" data-rxntag="${id}" title="${esc(t("rtag.findTip", { name: t("rtag." + id) }))}">${esc(t("rtag." + id))}</button>`).join("")}</div>`
    : "";

  // ---- Header (always visible) ----
  const head = `<div class="kind">${t("rxn.kind")}</div><h3>${esc(r.n)}</h3>${plotAddBtn("rxn", j)}${tag ? `<div class="note edtag">${tag}</div>` : ""}
    <div class="meta">${r.id} · <span class="linkish" data-go="sub:${r.ss}">${esc(model.subsystems[r.ss])}</span></div>${tagsHtml}`;

  // ---- 1. Properties (inherent to the model) ----
  const props = `<div class="eq">${eqModel}</div>
    <dl class="kv">
      <dt>${t("rxn.bounds")}</dt><dd>${fmtFlux(r.lb)} … ${fmtFlux(r.ub)} <span style="color:var(--muted)">(${t(rev ? "rxn.reversible" : "rxn.irreversible")})</span></dd>
      ${r.g ? `<dt>${t("rxn.genes")}</dt><dd>${formatGprHtml(r.g, esc, ctxHitsRule ? ctxRuleOff : null)}${S.editMode || ctxBlockedHere ? ` <button type="button" class="link" data-editgpr="${esc(r.id)}" title="${esc(t("ctt.editGprTitle"))}">${esc(t("ctt.editGpr"))}</button>` : ""}</dd>` : ""}
      ${ctxWhy ? `<dt>${t("rxn.ctxWhyH")}</dt><dd>${ctxWhy}</dd>` : ""}
      ${r.ec ? `<dt>EC</dt><dd>${esc(r.ec.join(", "))}</dd>` : ""}
      ${r.kegg ? `<dt>KEGG</dt><dd><a href="https://www.kegg.jp/entry/${encodeURIComponent(r.kegg)}" target="_blank" rel="noopener">${esc(r.kegg)}</a></dd>` : ""}
      ${r.rhea ? `<dt>Rhea</dt><dd>${esc(r.rhea)}</dd>` : ""}
      <dt>${t("rxn.atommap")}</dt><dd>${mapTxt}</dd>
      ${dgPropHtml(j)}
      ${!REG.result ? tfKv : ""}
      ${coregKvHtml(j)}${cxModKvHtml(j)}
    </dl>`;

  // ---- 2. Actions ----
  const rrBtn = f?.ref && Math.abs(v - f.ref.v[j]) > 1e-8
    ? (Math.abs(v) < Math.abs(f.ref.v[j]) - 1e-8
      ? `<button data-act="rerouteFwd" title="${esc(t("rr.compTip"))}">↳ ${esc(t("rr.compBtn"))}</button>`
      : `<button data-act="rerouteRev" title="${esc(t("rr.whyTip"))}">↳ ${esc(t("rr.whyBtn"))}</button>`)
    : "";
  const acts = `<div class="actions"><button data-act="perturb">${t("pert.button")}</button><button data-act="objective">${t("rxn.useObjective")}</button><button data-act="fva" title="${t("rxn.fvaTitle")}">${t("rxn.fva")}</button>${rrBtn}</div><div id="fvaOut">${renderRxnFvaHtml(rxnFvaFor(j))}</div>`
    + (S.editMode ? `<div class="actions edit"><button data-act="editRxn">${t(r.user ? "ed.act.editAdded" : "ed.act.editRxn")}</button><button data-act="copyRxn">${t("ed.act.copyRxn")}</button><button data-act="removeRxn" class="danger">${t(r.user ? "ed.act.dropRxn" : "ed.act.removeRxn")}</button></div>` : "");

  // ---- 3. Results (simulation & loaded omics) ----
  const dirTag = v > 1e-9
    ? `<span class="mo-tag ok" style="margin-left:6px">&rarr; ${esc(t("rxn.dirFwd"))}</span>`
    : v < -1e-9
      ? `<span class="mo-tag warn" style="margin-left:6px">&larr; ${esc(t("rxn.dirRev"))}</span>`
      : `<span class="mo-tag flat" style="margin-left:6px">&middot; ${esc(t("rxn.dirZero"))}</span>`;
  const revBox = v < -1e-9
    ? `<div class="rxn-dir-box">${t("rxn.dirRevExplain", { v: fmtFlux(v), mag: fmtFlux(Math.abs(v)) })}<div class="eq">${eqRev}</div></div>`
    : "";
  const dgRun = dgRunHtml(j, v);
  let protKv = "";
  const pDiff = PROT.diffProj?.byRxn?.get(j) || null;
  const pBasal = PROT.basalProj?.byRxn?.get(j) || null;
  const pPhos = PROT.phosphoAnn?.byRxn?.get(j) || null;
  if (pDiff || pBasal || pPhos) {
    const bits = [];
    if (pDiff) {
      if (pDiff.status === "ambiguousGroup") bits.push(`<span class="reg-tag unres">${esc(t("prot.ambigTag"))}</span>`);
      else {
        const plan = protCapsPlan(), fc = plan.mode === "scenario" ? plan.fluxCaps.find(([k]) => k === j) : null;
        const capTxt = plan.mode === "self" && PROT.caps.has(j) ? ` · <span class="reg-tag tr">${esc(t("prot.capTag", { p: Math.round(100 * PROT.caps.get(j)) }))}</span>`
          : fc ? ` · <span class="reg-tag tr" title="${esc(t("prot.capAbsTitle", { p: Math.round(100 * PROT.caps.get(j)), name: plan.name }))}">${esc(t("prot.capAbs", { v: fmtFlux(fc[1]) }))}</span>` : "";
        bits.push(`<b>${fmtFc(pDiff.log2fc)}</b>${capTxt}`);
      }
    }
    if (pBasal && pBasal.status === "ok" && Number.isFinite(pBasal.abundance)) {
      bits.push(`basal: ${pBasal.abundance.toPrecision(3)}`);
    }
    if (pPhos?.sites?.length) {
      bits.push(pPhos.sites.slice(0, 3).map((s) => {
        const eff = s.effect < 0 ? " ⊣" : s.effect > 0 ? " →" : (s.moved ? " •" : "");
        const tip = [s.kinase, s.note, s.source].filter(Boolean).join(" · ");
        return `<span class="phospho-badge" title="${esc(tip)}">${esc(s.gene)} ${esc(s.site)}${eff} (${fmtFc(s.log2fc)})</span>`;
      }).join(" "));
    }
    protKv = `<dt>${esc(t("prot.rxnLabel"))}</dt><dd>${bits.join(" · ")}</dd>`;
  }
  const resKv = `${dgRun}${mtbKv}${rnaKv}${cxPressureKvHtml(j)}${protKv}${REG.result ? tfKv : ""}`;
  const results = `<div class="cards"><div class="card"><div class="lbl">${t("rxn.flux")}${dirTag}</div><div class="big">${fmtFlux(v)}<small>mmol/gDW/h</small></div>${f?.ref ? `<div class="delta">${f.ref.scen ? esc(f.ref.scen.name) : t("rxn.ref")}: ${fmtFlux(f.ref.v[j])}</div>` : ""}</div></div>`
    + revBox
    + note
    + (resKv ? `<dl class="kv">${resKv}</dl>` : "")
    + altHtml;

  return head
    + detSec("rxn.props", "det.properties", props)
    + detSec("rxn.actions", "det.actions", acts)
    + detSec("rxn.results", "det.results", results);
}

/** Neighbouring pathways (or cell-view groups) exchanging the most flux with `targets` under the active quantity. */
function neighborsHtml(targets, useCell) {
  const f = frame();
  if (!f?.v) return "";
  const cell = useCell ? cellLayout() : null;
  const G = cell ? (cell.G || (cell.G = { key: "cell", n: cell.groups.length, groupOf: cell.groupOf, skip: null, perMet: true })) : S.index.pathwayGroups;
  const qKind = S.quantity === "dg" ? "carbon" : S.quantity;
  const curLoc = cell && typeof targets === "number" ? cell.groups[targets]?.loc : null;
  const renderList = (kind, rows, limit = 10) =>
    `<h4>${t("sub.neighbors")}${small(t("qty." + kind))}</h4><div class="reg-list">`
    + rows.slice(0, limit).map((nb) => {
      const both = nb.out > 0 && nb.in > 0 && Math.min(nb.out, nb.in) > nb.total * 0.05;
      const cls = both ? "reg-mixed" : nb.out >= nb.in ? "reg-up" : "reg-down";
      const arrow = both ? "&harr;" : nb.out >= nb.in ? "&rarr;" : "&larr;";
      const gInfo = cell ? cell.groups[nb.g] : null;
      const name = gInfo ? S.model.subsystems[gInfo.ss] : S.model.subsystems[nb.g];
      const locTag = gInfo && gInfo.loc !== curLoc ? ` · ${locName(gInfo.loc)}` : "";
      const topMet = nb.top != null ? S.model.bases[nb.top]?.n || "" : "";
      const subParts = [];
      if (topMet) subParts.push(t("sub.neighborsVia", { met: topMet }));
      if (both) subParts.push(`→ ${fmtFlux(nb.out)} · ← ${fmtFlux(nb.in)}`);
      const tip = t("sub.neighborsTip", { name: name + locTag, out: fmtFlux(nb.out), inc: fmtFlux(nb.in), met: topMet || "—" });
      const go = gInfo ? `grp:${nb.g}` : `sub:${nb.g}`;
      return `<div class="reg-row ${cls}" data-go="${go}" title="${esc(tip)}">`
        + `<span class="reg-arrow">${arrow}</span>`
        + `<span class="nm">${esc(name)}${locTag ? `<span class="reg-sign">${esc(locTag)}</span>` : ""}</span>`
        + `<span class="val">${fmtFlux(nb.total)}</span>`
        + (subParts.length ? `<span class="reg-genes">${esc(subParts.join(" · "))}</span>` : "")
        + `</div>`;
    }).join("") + `</div>`;

  let rows = S.index.groupNeighbors(f.v, G, targets, quantitySpec(f, qKind));
  if (!rows.length && !G.perMet) {
    // Pure cross-compartment shuttles can cancel out when compartments are merged: retry per-compartment
    rows = S.index.groupNeighbors(f.v, { ...G, perMet: true }, targets, quantitySpec(f, qKind));
  }
  if (rows.length) return renderList(qKind, rows);

  // Pathways like Oxidative phosphorylation exchange redox carriers and ATP rather than carbon:
  // fall back to whichever carried quantity actually flows through this pathway.
  const fallbacks = ["redox", "atp", "nitrogen", "carbon"].filter((k) => k !== qKind);
  const found = [];
  for (const k of fallbacks) {
    const r = S.index.groupNeighbors(f.v, G, targets, quantitySpec(f, k));
    if (r.length) found.push([k, r]);
  }
  if (!found.length) return `<h4>${t("sub.neighbors")}${small(t("qty." + qKind))}</h4><p class="meta">${t("sub.neighborsNone")}</p>`;
  if (qKind === "carbon") {
    const rx = found.find(([k]) => k === "redox"), ax = found.find(([k]) => k === "atp");
    if (rx && ax) return renderList(rx[0], rx[1], 6) + renderList(ax[0], ax[1], 6);
  }
  return renderList(found[0][0], found[0][1]);
}

/** External pathway database links (KEGG, Metabolic Atlas, Reactome / EcoCyc). */
function pathwayLinksHtml(name) {
  const links = pathwayExternalLinks(name, S.slug);
  if (!links.length) return "";
  return `<div class="meta">${t("sub.extLinks")}: `
    + links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}${l.exact ? "" : " ↗"}</a>`).join(" · ")
    + `</div>`;
}

/** Curated TF regulators of a pathway (inherent network property, shown in Properties when no RNA-seq overrides it). */
function pathwayKnownTfsHtml(rxns) {
  const { model } = S, f = frame();
  if ((REG.result && f?.v) || !REG.index) return "";
  const byTf = new Map();
  for (const j of rxns) for (const x of regulatorsOfReaction(REG.index, model, j)) {
    if (!byTf.has(x.tf)) byTf.set(x.tf, { tf: x.tf, sign: x.sign, n: 0 });
    const e = byTf.get(x.tf);
    if (e.sign !== x.sign) e.sign = 0;
    e.n++;
  }
  const items = [...byTf.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  if (!items.length) return "";
  return `<h4>${t("reg.subKnownTfs")}</h4><div class="rna-chips">`
    + items.map((x) => `<span class="rna-chip known" data-marktf="${esc(x.tf)}" title="${esc(t("reg.subKnownTip", { n: x.n, total: rxns.length }) + " — " + t("reg.clickMarkTf"))}">${esc(x.tf)} ${x.sign > 0 ? "+" : x.sign < 0 ? "&minus;" : "&plusmn;"}</span>`).join("")
    + `</div>` + unlockHint("rna");
}

/** Compact pathway-level pool shift summary shown inside pathway / cell-group / membrane-family detail cards. */
function poolPathwayHtml(rxns) {
  if (S.poolMode === "none") return "";
  const valid = poolPredValid();
  if (!valid) return "";
  const f = frame(), fv = f?.v || null, fvRef = f?.ref?.v || null, hasFlux = !!(fv || fvRef);
  const extC = S.model.mets.some((m) => m.c === "e") ? "e" : "s";
  const pLayer = S.layerData?.pools || buildPoolLayerData(S.model, groups(), valid, extC, fv, fvRef);
  const det = pLayer?.sub?.detailByMet;
  if (!det?.size) return "";
  const byBase = new Map();
  for (const j of rxns) {
    const r = S.model.rxns[j];
    if (!r || r.removed || r.m.length <= 1) continue;
    if (/\b(transport|exchange|sink|demand)\b/i.test(S.model.subsystems?.[r.ss] || "")) continue;
    if (hasFlux && Math.abs(fv?.[j] || 0) <= 1e-7 && Math.abs(fvRef?.[j] || 0) <= 1e-7) continue;
    for (const mi of r.m) {
      const met = S.model.mets[mi];
      if (!met || met.c === extC) continue;
      const info = det.get(mi);
      if (!info) continue;
      const prev = byBase.get(met.b);
      if (!prev || Math.abs(info.score) > Math.abs(prev.score)) byBase.set(met.b, { ...info, met: mi });
    }
  }
  if (!byBase.size) return "";
  const list = [...byBase.values()].sort((a, b) =>
    (Number(b.source === "consensus") - Number(a.source === "consensus"))
    || (Math.abs(b.score) - Math.abs(a.score))
  );
  const fmtConc = (c) => (c >= 1 ? `${c.toFixed(2)} mM` : c >= 0.01 ? `${c.toFixed(3)} mM` : `${(c * 1000).toFixed(1)} µM`);
  const hasRef = !!pLayer.hasRef;
  const rowsHtml = list.slice(0, 10).map((r) => {
    const nm = `<span class="linkish" data-go="met:${r.met}">${esc(r.name)}</span>`;
    if (hasRef) {
      const mTxt = Math.abs(r.delta || 0) >= 1e-5 ? `${r.delta > 0 ? "+" : ""}${r.delta.toFixed(3)}` : "—";
      const tTxt = Math.abs(r.dMdf || 0) >= 0.35 ? `${r.dMdf > 0 ? "+" : ""}${r.dMdf.toFixed(1)}` : "—";
      const badge = r.source === "mixed"
        ? `<span class="mo-tag warn">${esc(t("pool.src.mixed"))}</span>`
        : poolDirBadge(r.dir, t(Math.abs(r.delta || 0) >= 1e-5 ? (r.dir > 0 ? "pool.accum" : "pool.depl") : (r.dir > 0 ? "pool.higher" : "pool.lower")));
      return `<tr><td>${nm}</td><td class="num">${mTxt}</td><td class="num">${tTxt}</td><td>${badge}</td></tr>`;
    }
    const cTxt = Number.isFinite(r.cMm) ? fmtConc(r.cMm) : "—";
    const badge = poolDirBadge(r.dir, t(r.dir > 0 ? "pool.high" : "pool.low"));
    return `<tr><td>${nm}</td><td class="num">${cTxt}</td><td>${badge}</td></tr>`;
  }).join("");
  const head = hasRef
    ? `<tr><th>${t("rna.scThMet")}</th><th class="num">&delta;</th><th class="num">&Delta;MDF</th><th>${t("pool.thPred")}</th></tr>`
    : `<tr><th>${t("rna.scThMet")}</th><th class="num">${t("pool.thConc")}</th><th>${t("pool.thPressure")}</th></tr>`;
  return `<details class="rna-sec" open><summary>${t("pool.subTitle")} (${list.length})</summary>`
    + `<table class="mo-tbl"><thead>${head}</thead><tbody>${rowsHtml}</tbody></table></details>`;
}

/** Simulation & omics results for pathway, cell-group, and membrane-family cards: active TFs, RNA-seq, and top-flux reactions. */
function pathwayResultsHtml(rxns, ss = -1) {
  const { model } = S, f = frame();
  const rows = rxns.map((j) => [model.rxns[j].n, f ? Math.abs(f.v[j]) : 0, `rxn:${j}`]).sort((a, b) => b[1] - a[1]);
  const act = rows.filter((r) => r[1] > 0);
  const mx = act.length ? act[0][1] : 1;
  let rnaSub = "";
  if (REG.rnaSummary) {
    const measured = rxns.map((j) => ({ j, info: REG.rnaSummary.rxnInfo.get(j) })).filter((x) => x.info);
    if (measured.length) {
      const pInfo = ss >= 0 ? REG.rnaSummary.pathwayBySs.get(ss) : null;
      const meanFc = pInfo ? pInfo.meanFc : measured.reduce((s, x) => s + x.info.fc, 0) / measured.length;
      const nUp = pInfo ? pInfo.nUp : measured.filter((x) => x.info.fc >= 0.5).length;
      const nDown = pInfo ? pInfo.nDown : measured.filter((x) => x.info.fc <= -0.5).length;
      const topRna = measured.slice().sort((a, b) => Math.abs(b.info.fc) - Math.abs(a.info.fc)).slice(0, 6);
      rnaSub = `<h4>${t("rna.subTitle")}${small(t("rna.subMeta", { n: measured.length, fc: fmtFc(meanFc), up: nUp, dn: nDown }))}</h4>`
        + `<div class="reg-list">` + topRna.map(({ j, info }) => {
          const up = info.fc >= 0;
          const iso = info.iso ? `<span class="rna-badge">&#8644;</span>` : "";
          return `<div class="reg-row ${up ? "delta-up" : "delta-down"}" data-go="rxn:${j}" title="${esc(model.rxns[j].n)}">`
            + `<span class="reg-arrow">${up ? "&uarr;" : "&darr;"}</span>`
            + `<span class="nm">${esc(model.rxns[j].n.slice(0, 42))}</span>`
            + `<span class="val">${fmtFc(info.fc)}${iso}</span></div>`;
        }).join("") + `</div>`;
    }
  }
  let tfSub = "";
  if (REG.result && f?.v) {
    const pTfs = pathwayRegulators(model, REG.result, REG.rnaSummary, f.v, rxns);
    if (pTfs.length) {
      tfSub = `<h4>${t("reg.subTfs")}</h4><div class="reg-list">` + pTfs.map((it) => {
        const dirCls = it.push > 0.01 ? "delta-up" : it.push < -0.01 ? "delta-down" : "reg-mixed";
        const arrow = it.push > 0.01 ? "&uarr;" : it.push < -0.01 ? "&darr;" : "&middot;";
        return `<div class="reg-row ${dirCls}" data-marktf="${esc(it.tf)}" title="${esc(t("reg.clickMarkTf"))}">`
          + `<span class="reg-arrow">${arrow}</span>`
          + `<span class="nm"><b>${esc(it.tf)}</b></span>`
          + `<span class="val">${Math.round(100 * it.share)}%<span class="rna-badge">${it.nActiveRxns} rxns</span></span></div>`;
      }).join("") + `</div>`;
    }
  }
  let regBanner = "";
  if (REG.markedTf && REG.markedRxns?.size) {
    const nHit = rxns.filter((j) => REG.markedRxns.has(j)).length;
    if (nHit > 0) {
      regBanner = `<div class="reg-in-ctx">`
        + `<span><b>${esc(REG.markedTf)}</b> · ${t("reg.inPathBanner", { n: nHit, total: rxns.length })}</span>`
        + `<span class="reg-in-ctx-acts">`
        + `<button type="button" class="link" data-openreg="1">${esc(t("reg.backToReg", { tf: REG.markedTf }))}</button>`
        + `<button type="button" class="link" data-clearreg="1" title="${esc(t("reg.clearMark"))}">✕</button>`
        + `</span></div>`;
    }
  }
  const poolSub = poolPathwayHtml(rxns);
  return `${regBanner}${poolSub}${tfSub}${rnaSub}<h4>${t("sub.top")}</h4>${bars(act.slice(0, 14).map(([n, v, k]) => [n, fmtFlux(v), k, v / mx]), "#4cc9f0") || `<p class="meta">${t("sub.none")}</p>`}`;
}

/** Catabolic <-> Anabolic pathway orientation card + expandable 4-component breakdown. */
function metabAxisCardHtml(rxns, ss = -1) {
  if (!S.model || !rxns?.length) return "";
  const f = frame();
  let ma;
  if (ss >= 0 && rxns.length === (S.index.rxnsOfSub[ss]?.length || 0)) {
    ma = metabAxes().get(ss);
  } else {
    const objRxn = S.cfg?.objective;
    const biomassPrecursors = new Set();
    if (objRxn >= 0 && S.model.rxns[objRxn]) {
      const r = S.model.rxns[objRxn];
      for (let q = 0; q < r.m.length; q++) if (r.c[q] < 0) biomassPrecursors.add(r.m[q]);
    }
    const exchangedMets = new Set();
    for (let j = 0; j < S.model.rxns.length; j++) if (!S.model.rxns[j].removed && S.model.rxns[j].m.length === 1) exchangedMets.add(S.model.rxns[j].m[0]);
    ma = computePathwayMetabAxis(S.model, S.index, baseChem(), rxns, f?.v || null, { biomassPrecursors, exchangedMets, objRxn });
  }
  if (!ma) return "";
  const pct = Math.max(4, Math.min(96, 50 + 46 * ma.index));
  const fmtS = (x) => (x > 0.005 ? `+${x.toFixed(2)}` : x < -0.005 ? x.toFixed(2) : "0.00");
  const fmtW = (w) => `${Math.round(100 * w)} %`;
  const c = ma.components;
  const sizeVal = c.size.meanIn > 0 && c.size.meanOut > 0
    ? `${c.size.meanIn.toFixed(1)} → ${c.size.meanOut.toFixed(1)} C`
    : "—";
  const energyVal = Math.abs(c.energy.netAtp) > 1e-8
    ? `${c.energy.netAtp > 0 ? "+" : ""}${fmtFlux(c.energy.netAtp)} ATP/NTP`
    : "0";
  const rdxParts = [];
  if (Math.abs(c.redox.netNadph) > 1e-8) rdxParts.push(`NADPH ${c.redox.netNadph > 0 ? "+" : ""}${fmtFlux(c.redox.netNadph)}`);
  if (Math.abs(c.redox.netCatRedox) > 1e-8) rdxParts.push(`NADH/QH₂ ${c.redox.netCatRedox > 0 ? "+" : ""}${fmtFlux(c.redox.netCatRedox)}`);
  if (Math.abs(c.redox.dGamma) > 0.05) rdxParts.push(`Δγ ${c.redox.dGamma > 0 ? "+" : ""}${c.redox.dGamma.toFixed(2)}`);
  const rdxVal = rdxParts.length ? rdxParts.join(" · ") : "—";
  const fateVal = c.fate.isObjPathway
    ? t("ma.fateObj")
    : (c.fate.toBiomass + c.fate.toWaste > 1e-8)
      ? `${t("ma.fateBio")} ${fmtFlux(c.fate.toBiomass)} · ${t("ma.fateOut")} ${fmtFlux(c.fate.toWaste)}`
      : "—";

  return `<div class="ma-card">`
    + `<div class="ma-head"><span class="ma-head-l"><b>${esc(t("ma.title"))}</b><span class="ma-badge ${esc(ma.kind)}">${esc(t("ma.kind." + ma.kind))}</span><span class="ma-score">${fmtS(ma.index)}</span></span>`
    + `<span class="ma-mode">${esc(t(ma.dynamic ? "ma.modeDyn" : "ma.modeStruct"))}</span></div>`
    + `<div class="ma-bar-wrap"><span class="ma-bar-mid"></span><span class="ma-pip" style="left:${pct.toFixed(1)}%"></span></div>`
    + `<div class="ma-ends"><span>−1 ${esc(t("ma.kind.catabolic"))}</span><span>0 ${esc(t("ma.kind.amphibolic"))}</span><span>+1 ${esc(t("ma.kind.anabolic"))}</span></div>`
    + `<details class="ma-det"><summary>${esc(t("ma.breakdown"))}</summary>`
    + `<table class="ma-tbl"><thead><tr><th>${esc(t("ma.thComp"))}</th><th>${esc(t("ma.thMeas"))}</th><th class="num">${esc(t("ma.thScore"))}</th><th class="num">${esc(t("ma.thWeight"))}</th></tr></thead><tbody>`
    + `<tr><td>${esc(t("ma.cSize"))}</td><td>${esc(sizeVal)}</td><td class="num">${fmtS(c.size.score)}</td><td class="num">${fmtW(c.size.weight)}</td></tr>`
    + `<tr><td>${esc(t("ma.cEnergy"))}</td><td>${esc(energyVal)}</td><td class="num">${fmtS(c.energy.score)}</td><td class="num">${fmtW(c.energy.weight)}</td></tr>`
    + `<tr><td>${esc(t("ma.cRedox"))}</td><td>${esc(rdxVal)}</td><td class="num">${fmtS(c.redox.score)}</td><td class="num">${fmtW(c.redox.weight)}</td></tr>`
    + `<tr><td>${esc(t("ma.cFate"))}</td><td>${esc(fateVal)}</td><td class="num">${fmtS(c.fate.score)}</td><td class="num">${fmtW(c.fate.weight)}</td></tr>`
    + `</tbody></table>`
    + `<p class="ma-formula">${esc(t("ma.formula"))} <a class="link" data-docs="metabaxis" href="docs.html?lang=${docsLang()}#${docsLang()}-metabaxis" target="_blank" rel="noopener">${esc(t("obj.help"))}</a></p>`
    + `</details></div>`;
}

/** Shared body of the pathway and cell-group panels: Properties · Actions · Results. */
function rxnListHtml(kind, title, rxns, ss, canOpen, grpIdx = null) {
  const f = frame();
  const actCount = f ? rxns.filter((j) => Math.abs(f.v[j]) > 0).length : 0;
  const fam = ss >= 0 ? familyOf(ss) : null;
  const openBtns = canOpen
    ? `<div class="actions"><button data-act="open">${t("sub.open")}</button>${fam ? `<button data-act="openPlain">${t("memb.toPlainShort")}</button>` : ""}</div>`
    : (fam ? `<div class="actions"><button data-act="membrane">${fam.solo ? t("memb.openSolo") : t("memb.open", { n: fam.parts.length })}</button></div>` : "");
  const nbTarget = grpIdx !== null ? grpIdx : ss;

  const comps = ss >= 0 ? compsUsedBy(ss).all.map(compName).join(", ") : "";
  const props = `<div class="meta">${t("sub.meta", { n: rxns.length, a: actCount })}${drawable(ss) ? "" : t("sub.listOnly")}${comps ? `<br>${t("sub.comps")}: ${esc(comps)}` : ""}</div>`
    + pathwayLinksHtml(title)
    + pathwayKnownTfsHtml(rxns);

  const acts = `${openBtns}${ss >= 0 ? flexHtml(ss, rxns) : ""}`;

  const res = scopeCards(rxns, f)
    + metabAxisCardHtml(rxns, ss)
    + pathwayResultsHtml(rxns, ss)
    + (nbTarget >= 0 ? neighborsHtml(nbTarget, grpIdx !== null) : "");

  return `<div class="kind">${esc(kind)}</div><h3>${esc(title)}</h3>`
    + detSec("sub.props", "det.properties", props)
    + detSec("sub.actions", "det.actions", acts)
    + detSec("sub.results", "det.results", res);
}

// ------------------------------------------------------ flux flexibility (FVA per pathway) ----
/** Class of a flux range: fixed / zero / required (always used, amount varies) / optional / loop (reaches ±1000). */
function fvaClass(lo, hi) {
  if (Math.max(Math.abs(lo), Math.abs(hi)) >= 999) return "loop";
  if (Math.abs(hi - lo) <= 1e-6 * Math.max(1, Math.abs(hi), Math.abs(lo))) return Math.abs(lo) < 1e-9 ? "zero" : "fixed";
  return lo > 1e-9 || hi < -1e-9 ? "required" : "optional";
}
const FVA_ORDER = ["fixed", "required", "optional", "loop", "zero"];
const flexFor = (ss) => (S.flex && S.flex.result === S.result && S.flex.frameIdx === S.frameIdx && S.flex.ss === ss ? S.flex : null);

function flexHtml(ss, rxns) {
  const fx = flexFor(ss);
  const sel = `<select id="flexFrac" title="${esc(t("flex.fracTitle"))}">${[1, 0.99, 0.95].map((x) => `<option value="${x}"${(S.flexFrac || 1) === x ? " selected" : ""}>${Math.round(x * 100)} %</option>`).join("")}</select>`;
  const cyc = `<label class="fx-cyc" title="${esc(t("flex.cyclesTitle"))}"><input type="checkbox" id="flexCycles"${S.flexCycles === false ? "" : " checked"}> ${t("flex.cycles")}</label>`;
  let h = `<h4>${t("flex.title")}${fx ? layerBtnHtml("flex") : ""}</h4><div class="row">${sel}${cyc}<button data-flex="${ss}" class="link" title="${esc(t("flex.btnTitle"))}">${t(fx ? "flex.again" : "flex.button")}</button> <a class="link" data-docs="flex" target="_blank">${t("obj.help")}</a></div><div id="flexOut">`;
  if (fx) {
    const f = frame(), cnt = {};
    let tot = 0, fixed = 0;
    for (const j of rxns) { const c = fx.map.get(j)?.cls; if (!c) continue; cnt[c] = (cnt[c] || 0) + 1; const v = Math.abs(f.v[j]); tot += v; if (c === "fixed") fixed += v; }
    h += `<div class="meta">${t("flex.summary", { p: tot > 0 ? Math.round((100 * fixed) / tot) : 0, frac: Math.round(fx.frac * 100) })}${fx.cycles ? " " + t("flex.noCycles") : ""}<br>${FVA_ORDER.filter((c) => cnt[c]).map((c) => `<span class="fx-dot fx-${c}"></span>${t("flex.c." + c)}: ${cnt[c]}`).join(" · ")}</div>`;
    const rows = rxns.filter((j) => fx.map.has(j) && fx.map.get(j).cls !== "zero").sort((a, b) => FVA_ORDER.indexOf(fx.map.get(a).cls) - FVA_ORDER.indexOf(fx.map.get(b).cls) || Math.abs(f.v[b]) - Math.abs(f.v[a]));
    h += `<div class="scr-list">${rows.map((j) => { const r = fx.map.get(j); return `<div class="fx-row" data-go="rxn:${j}"><span class="fx-dot fx-${r.cls}" title="${esc(t("flex.c." + r.cls))}"></span><span class="nm">${esc(S.model.rxns[j].n)}</span><span class="val">${fmtFlux(r.lo)} … ${fmtFlux(r.hi)}</span></div>`; }).join("")}</div>`;
  }
  return h + "</div>";
}

/** FVA of every reaction of a pathway, in batches, then redraw the map with the classes. */
async function computeFlex(ss) {
  const out = $("flexOut"), f = frame();
  if (!out) return;
  if (S.mode !== "steady" || !f || f.status !== "optimal") { out.innerHTML = `<div class="note">${t("rxn.fvaSteady")}</div>`; return; }
  const frac = S.flexFrac || 1, rxns = S.index.rxnsOfSub[ss].filter((j) => !S.model.rxns[j].removed), result = S.result;
  const cfg = { ...S.cfg, perturb: [...perturbActivities()], fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  const map = new Map(), t0 = performance.now(), B = 20;
  for (let i = 0; i < rxns.length; i += B) {
    if ($("flexOut")) $("flexOut").innerHTML = `<p class="meta">${t("flex.progress", { i, n: rxns.length, s: Math.round((performance.now() - t0) / 1000) })}</p>`;
    setProgress(i / rxns.length);
    const part = rxns.slice(i, i + B), r = await S.sim.fluxRanges(cfg, S.supplies, part, f.ref?.v, { frac, cycles: S.flexCycles === false ? null : 0.05 });
    if (S.result !== result) { setProgress(null); return; } // a new simulation replaced the one being analysed
    if (!r.ranges) { if ($("flexOut")) $("flexOut").innerHTML = `<div class="note">${t("sum.nosol", { why: esc(statusWhy(r.status)) })}</div>`; setProgress(null); return; }
    part.forEach((j, k) => { const [lo, hi] = r.ranges[k]; map.set(j, { lo, hi, cls: fvaClass(lo, hi) }); });
  }
  S.flex = { ss, frac, map, result, frameIdx: S.frameIdx, cycles: S.flexCycles !== false };
  setProgress(null);
  applyFrame(); renderDetails();
}

/** Reactions that change most between the two ends of a flexible reaction's range: what can stand in for it. */
async function fvaAlternatives(j) {
  const box = $("fvaAlt");
  if (!box) return;
  box.innerHTML = `<p class="meta">${t("flex.altBusy")}</p>`; setProgress(true);
  const result = S.result, frameIdx = S.frameIdx;
  const f = frame(), cfg = { ...S.cfg, perturb: [...perturbActivities()], fluxCaps: protCapsPlan().fluxCaps, measured: { items: S.measured.items.map((x) => ({ met: x.met, rate: x.rate })), tol: S.measured.tol, ngam: S.measured.ngam, trace: S.measured.trace },
    context: S.ctxBlock ? { id: S.context.id, mode: S.context.mode, block: S.ctxBlock } : undefined };
  const r = await S.sim.fluxRanges(cfg, S.supplies, [j], f.ref?.v, { frac: S.flexFrac || 1, solutions: true, cycles: S.flexCycles === false ? null : 0.05 }).finally(() => setProgress(null));
  if (S.result !== result || S.frameIdx !== frameIdx) return;
  const [vmin, vmax] = r.solutions?.[0] || [];
  let alts;
  if (!vmin || !vmax) {
    alts = { diff: null, dj: 0 };
  } else {
    const diff = [];
    for (let k = 0; k < vmin.length; k++) if (k !== j && !S.sim.exchangeRxns?.has?.(k)) { const d = vmax[k] - vmin[k]; if (Math.abs(d) > 1e-6) diff.push([k, d]); }
    diff.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    alts = { diff: diff.slice(0, 8), dj: vmax[j] - vmin[j] };
  }
  rxnFvaStore(j, { alts });
  const out = $("fvaAlt");
  if (!out || S.sel?.rxn !== j) return;
  out.innerHTML = renderFvaAltHtml(alts);
  wireGo(out);
}

const subHtml = (ss) => rxnListHtml(t("sub.kind"), S.model.subsystems[ss], S.index.rxnsOfSub[ss], ss, S.view.ss !== ss);

function grpHtml(g) {
  const grp = cellLayout().groups[g];
  return rxnListHtml(locName(grp.loc), S.model.subsystems[grp.ss], grp.rxns, grp.ss, S.view.kind === "global", g);
}

/**
 * One line telling the reader what to load to see more here, and nothing at all once they have.
 * Every card that hides a section behind an upload should end that section with one of these, so the
 * absence of a panel is never silent.
 */
function unlockHint(kind) {
  const have = { rna: !!REG.result, mtb: !!MTB.result, exo: !!EXO.rates?.length, flux: !!frame()?.v };
  if (have[kind]) return "";
  return `<p class="hint unlock">${t("unlock." + kind)}</p>`;
}

function geneHtml(ref) {
  const { model } = S, f = frame();
  const g = model.genes.find((x) => x[1] === ref || x[0] === ref);
  const rx = S.search.geneRxns.get(ref) || [];
  const rows = rx.map((j) => [model.rxns[j].n, f ? Math.abs(f.v[j]) : 0, `rxn:${j}`]).sort((a, b) => b[1] - a[1]);
  const mx = rows.length && rows[0][1] ? rows[0][1] : 1;
  const ctx = currentContext();
  // What the loaded cell type does to THIS gene, and the switch to overrule it here rather than in the explorer.
  const gSym = g ? g[1] : ref;
  const ctxNote = (() => {
    if (!ctx) return "";
    const rawOff = offGenes(ctx, S.base.model.genes).has(gSym);
    const keptOn = !!S.ctxRescuedRna?.has(String(gSym).toLowerCase());
    const key = rawOff ? (keptOn ? "ctx.geneKeptOn" : "ctx.geneOff")
      : ctx.rescued.some(([k]) => S.base.model.genes[k][1] === gSym) ? "ctx.geneRescued" : "ctx.geneOn";
    const btn = rawOff
      ? `<button type="button" class="link" data-ctxkeep="${esc(gSym)}" data-on="${keptOn ? "0" : "1"}" title="${esc(t("ctt.keepOnTitle"))}">${esc(t(keptOn ? "ctx.geneUnkeepBtn" : "ctx.geneKeepBtn"))}</button>`
      : "";
    return `<div class="note ctxnote">${t(key, { ctx: esc(ctx.name) })}${btn ? ` ${btn}` : ""}</div>`;
  })();
  let rnaNote = "";
  if (REG.rnaMap) {
    const sym = (g ? g[1] : ref) || ref;
    const keys = [geneKey(sym), geneKey(ref), sym, ref];
    let info = null;
    for (const k of keys) { if (REG.rnaMap.has(k)) { info = REG.rnaMap.get(k); break; } }
    if (!info) {
      const low = geneKey(sym);
      for (const [k, v] of REG.rnaMap) if (geneKey(k) === low) { info = v; break; }
    }
    if (info && Number.isFinite(info.log2fc)) {
      const qTxt = Number.isFinite(info.q) ? `, q = ${info.q < 1e-4 ? info.q.toExponential(1) : info.q.toFixed(3)}` : "";
      const tfs = (REG.rnaSummary?.tfsByGene.get(geneKey(sym)) || []).slice(0, 5);
      const tfLine = tfs.length ? `<br>${t("rna.rxnTfs")}: ${tfs.map((x) => `${esc(x.tf)} (${x.expected > 0 ? "&uarr;" : x.expected < 0 ? "&darr;" : "&middot;"})`).join(", ")}` : "";
      rnaNote = `<div class="note"><b>${t("rna.rxnLabel")}:</b> ${fmtFc(info.log2fc)}${qTxt}${tfLine}</div>`;
    }
  }
  const sym = (g ? g[1] : ref) || ref;
  // Known regulators of this gene: the curated network, no RNA-seq needed. With RNA-seq the card above
  // already says which of them turned out active.
  const knownTfs = regulatorsOfGene(REG.index, sym).slice(0, 10);
  const tfBlock = knownTfs.length
    ? `<h4>${t("gene.regulators", { n: knownTfs.length })}</h4><div class="rna-chips">`
      // sign 0 in a signed network is a dual edge (RegulonDB "-+"); in an unsigned one, binding of unknown effect
      + knownTfs.map((x) => `<span class="rna-chip known" data-marktf="${esc(x.tf)}" title="${esc(`${x.tf} ${x.sign > 0 ? t("gene.activates") : x.sign < 0 ? t("gene.represses") : REG.index?.signed ? t("gene.dual") : t("gene.binds")} ${sym} — ${t("reg.clickMarkTf")}`)}">${esc(x.tf)} ${x.sign > 0 ? "+" : x.sign < 0 ? "&minus;" : REG.index?.signed ? "&plusmn;" : "&bull;"}</span>`).join("")
      + `</div>` + unlockHint("rna")
    : (REG.index ? "" : "");
  // How many of the bundled cell types have it switched off: a gene off nowhere is housekeeping, a gene off
  // in most of them is restricted, and neither fact needs anything uploaded.
  const oc = geneOffCounts(S.ctxData, S.base?.model?.genes);
  const gi = g ? S.base.model.genes.findIndex((x) => x[0] === g[0]) : -1;
  const breadth = oc && gi >= 0
    ? `<div class="meta">${t("gene.offIn", { n: oc.counts[gi], total: oc.total, pct: Math.round((100 * oc.counts[gi]) / oc.total) })}</div>`
    : "";

  // Offline bundled gene metadata (chromosomal locus, aliases, subcellular location, curated diseases)
  const gid = g ? g[0] : ref;
  const info = S.base?.geneInfo?.[gid] || null;
  const fullName = (g && g[2]) || info?.name || "";
  const extLinks = geneExternalLinks(gid, sym, S.slug, info);
  const locTxt = info?.loc ? (info.chr && !String(info.loc).toLowerCase().includes("chr") ? `${info.loc} (chr ${info.chr})` : info.loc) : (info?.chr ? `chr ${info.chr}` : "");
  const disHtml = info?.dis?.length
    ? `<ul class="gene-dis">${info.dis.map(([dn, mim]) => `<li>${esc(dn)}${mim ? ` <a href="https://www.omim.org/entry/${encodeURIComponent(mim)}" target="_blank" rel="noopener">OMIM:${esc(mim)}</a>` : ""}</li>`).join("")}</ul>`
    : "";
  const linksHtml = extLinks.length
    ? extLinks.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join(" · ")
    : "";

  // ---- 1. Properties (inherent / biological metadata) ----
  let props = `<div class="meta">${fullName ? `${esc(fullName)}<br>` : ""}${esc(gid)}${info?.al?.length ? ` · ${t("gene.aliases")}: ${esc(info.al.join(", "))}` : ""}</div>`;
  const kv = [
    locTxt ? `<dt>${t("gene.locus")}</dt><dd>${esc(locTxt)}</dd>` : "",
    info?.sub?.length ? `<dt>${t("gene.subcell")}</dt><dd>${esc(info.sub.join("; "))}</dd>` : "",
    disHtml ? `<dt>${t("gene.diseases")}</dt><dd>${disHtml}</dd>` : "",
    linksHtml ? `<dt>${t("sub.extLinks")}</dt><dd>${linksHtml}</dd>` : "",
  ].filter(Boolean).join("");
  if (kv) props += `<dl class="kv">${kv}</dl>`;
  props += breadth + tfBlock;

  // ---- 2. Actions ----
  const acts = `<div class="actions"><button data-act="perturb">${t("pert.button")}</button></div>`;

  // ---- 3. Results (simulation & loaded omics) ----
  let protNote = "";
  const gLow = String(sym || "").toLowerCase();
  const gpDiff = PROT.diff?.byGene?.get(gLow) || null;
  const gpBasal = PROT.basal?.byGene?.get(gLow) || null;
  const gpPhos = (PROT.phosphoAnn?.annotated || []).filter((p) => p.gene.toLowerCase() === gLow);
  if (gpDiff || gpBasal || gpPhos.length) {
    const bits = [];
    if (gpDiff) bits.push(`log2FC ${fmtFc(gpDiff.log2fc)}`);
    if (gpBasal && Number.isFinite(gpBasal.value)) bits.push(`basal ${gpBasal.value.toPrecision(3)}`);
    if (gpPhos.length) bits.push(gpPhos.slice(0, 3).map((p) => `<span class="phospho-badge">${esc(p.site)}${p.effect < 0 ? " ⊣" : p.effect > 0 ? " →" : ""}</span>`).join(" "));
    protNote = `<div class="note"><b>${esc(t("prot.rxnLabel"))}:</b> ${bits.join(" · ")}</div>`;
  }
  const res = `${ctxNote}${rnaNote}${protNote}<p class="meta" style="margin-top:0">${t("gene.mapHint")}</p>`
    + `<h4>${t("gene.rxns", { n: rows.length })}</h4>${bars(rows.slice(0, 40).map(([n, v, k]) => [n, fmtFlux(v), k, v / mx]), "#b48cff")}`;

  return `<div class="kind">${t("gene.kind")}</div><h3>${esc(geneSymbol(ref))}</h3>`
    + detSec("gene.props", "det.properties", props)
    + detSec("gene.actions", "det.actions", acts)
    + detSec("gene.results", "det.results", res);
}

function renderDetails() {
  const box = $("details"), sel = S.sel;
  if (!S.model) return;
  const geneSel = sel?.type === "gene";
  map.marks = geneSel ? new Set(S.search.geneRxns.get(sel.sym) || []) : (REG.markedRxns || null);
  // direction only for a regulon: a gene's own reactions have no up or down
  map.markDir = geneSel ? null : (REG.markedTf ? (REG.markedDir || REG.result?.tfs.find((x) => x.tf === REG.markedTf)?.metRxnDir || null) : null);
  // One panel must not be able to strand the reader. The markup is built first and assigned afterwards: if
  // building it throws, the old content would otherwise stay on screen and every link in it -- including
  // "back to summary" -- would look dead, because the handler had already thrown. A visible note and a
  // console trace are far better than a sidebar that silently stops responding.
  let html;
  try {
    html = !sel ? summaryHtml()
      : sel.type === "met" ? metHtml(sel.met)
      : sel.type === "rxn" ? rxnHtml(sel.rxn)
      : sel.type === "sub" ? subHtml(sel.ss)
      : sel.type === "grp" ? grpHtml(sel.g)
      : sel.type === "regulon" ? regulonHtml(sel.tf)
      : sel.type === "cxmod" ? cxModHtml(sel.set || "cx", sel.k)
      : sel.type === "membrane" ? membraneHtml(sel.base, sel.ss ?? -1)
      : sel.type === "pathquery" ? pathQueryHtml()
      : sel.type === "reroute" ? rerouteHtml()
      : sel.type === "rxntag" ? rxnTagHtml(sel.tag)
      : geneHtml(sel.sym);
  } catch (err) {
    console.error("renderDetails:", err);
    html = `<div class="note err">${t("det.failed", { msg: esc(err?.message || String(err)) })}</div>`;
  }
  box.innerHTML = html;
  // No trail bookkeeping here on purpose. gotoReaction() reaches the sidebar through openSubsystem(), which
  // renders too, so this function runs twice for one click; doing the bookkeeping here meant the second run
  // wiped what the first had just recorded. Descents record themselves, at the moment they happen.
  if (!sel) SEL_TRAIL = [];
  if (sel) {
    const trail = document.createElement("div");
    trail.className = "meta";
    trail.innerHTML = trailHtml();
    trail.querySelectorAll("[data-up]").forEach((el) => { el.onclick = () => selectUp(+el.dataset.up); });
    box.prepend(trail);
  }
  map.setExternalHover(null);
  wireGo(box);
  box.querySelectorAll("[data-rr-rxn]").forEach((b) => {
    b.onclick = (ev) => { ev.stopPropagation(); openReactionReroute(+b.dataset.rrRxn); };
  });
  box.querySelectorAll("[data-quick]").forEach((el) => {
    el.onclick = () => {
      const act = el.dataset.quick;
      if (act === "hide") {
        try { localStorage.setItem("metflux.hideQuick", "1"); } catch { /* ignore */ }
        renderDetails();
      } else if (act === "show") {
        try { localStorage.removeItem("metflux.hideQuick"); } catch { /* ignore */ }
        renderDetails();
      } else if (act === "explore") {
        if (cellLayout()) {
          S.grouping = "cell";
          $("groupSel").value = "cell";
          try { localStorage.setItem("metflux.view2", "cell"); } catch { /* ignore */ }
        }
        S.sel = null;
        openGlobal();
        map.fit(true, false);
        if (isMobile()) hideSheet();
      } else if (act === "simulate") {
        setTask("sim");
        setFold($("secMedium"), false);
        setFold($("secPerturb"), false);
        if (isMobile()) showSheet("left");
        $("secPerturb")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        setTimeout(() => $("addPerturb")?.focus(), 180);
      } else if (act === "interpret") {
        setTask("data");
        for (const id of ["secExo", "secMtb", "secRna"]) setFold($(id), false);
        if (isMobile()) showSheet("left");
        $("left")?.scrollTo({ top: 0, behavior: "smooth" });
      } else if (act === "demos") {
        openDemoDialog();
      } else if (act === "tour") {
        tour();
      }
    };
  });
  box.querySelectorAll("[data-openreg]").forEach((el) => {
    el.onclick = () => {
      if (!REG.markedTf) return;
      const idx = SEL_TRAIL.findIndex((e) => e.sel?.type === "regulon" && e.sel.tf === REG.markedTf);
      if (idx >= 0) { selectUp(idx); return; }
      descend({ type: "regulon", tf: REG.markedTf });
      regMarkTf(REG.markedTf, true);
    };
  });
  box.querySelectorAll("[data-clearreg]").forEach((el) => {
    el.onclick = () => {
      REG.markedTf = null; REG.markedRxns = null; REG.markedDir = null; REG.routes = null; REG.routeIdx = 0;
      map.marks = null; map.markDir = null;
      if ($("regMarkTxt")) $("regMarkTxt").textContent = "";
      if ($("regBar") && !REG.result) $("regBar").hidden = true;
      applyFrame(); renderDetails();
    };
  });
  box.querySelectorAll("[data-regpath]").forEach((el) => {
    el.onclick = () => openRegulonPathway(+el.dataset.regpath);
  });
  const expTargets = box.querySelector("#rnaExportTargets");
  if (expTargets) expTargets.onclick = downloadTestableMetabolitesCsv;
  const poolExp = box.querySelector("#poolExportCsv");
  if (poolExp) poolExp.onclick = downloadPoolPredCsv;
  box.querySelectorAll("details.det-sec[data-detsec]").forEach((el) => {
    el.addEventListener("toggle", () => {
      const id = el.dataset.detsec;
      if (el.open) S.detFold.delete(id); else S.detFold.add(id);
    });
  });
  box.querySelectorAll("[data-rxntag]").forEach((el) => {
    el.onclick = () => {
      const tag = el.dataset.rxntag;
      RTAG_UI.filter = "";
      selectDown({ type: "rxntag", tag });
    };
  });
  box.querySelectorAll("[data-selrxn]").forEach((el) => {
    el.onclick = () => {
      const k = +el.dataset.selrxn;
      if (S.sel?.type === "rxn" && S.sel.rxn === k) return;
      selectDown({ type: "rxn", rxn: k });
    };
  });
  box.querySelectorAll("[data-coreg]").forEach((el) => {
    el.onclick = async () => {
      const v = el.dataset.coreg;
      const seed = v.startsWith("tf:") ? { type: "tf", ref: v.slice(3) } : v.startsWith("mod:") ? { type: "mod", ref: v.slice(4) } : { type: "rxn", ref: +v };
      el.disabled = true;
      const ok = await openCoregView(seed);
      el.disabled = false;
      if (!ok) { el.textContent = t("cx.none"); return; }
      applyFrame(); renderDetails();
    };
  });
  box.querySelectorAll("[data-cxmod]").forEach((el) => {
    el.onclick = () => { map.setExternalHover(null); cxOpenModule(el.dataset.cxmod); };
  });
  box.querySelectorAll(".cx-net").forEach((d) => { d.ontoggle = () => { CX.netOpen = d.open; }; });
  box.querySelectorAll("[data-cxg]").forEach((el) => {
    const nd = CX.coreg?.gnet?.nodes[+el.dataset.cxg], svg = el.closest("svg");
    if (!nd || !svg) return;
    // hover: the gene's edges in the drawing, its reactions on the map; click: gene card, or the regulon of a regulator
    el.addEventListener("mouseenter", () => {
      svg.classList.add("hov");
      svg.querySelectorAll("[data-cxe]").forEach((ln) => ln.classList.toggle("hi", ln.dataset.cxe.split(" ").includes(el.dataset.cxg)));
      const rx = new Set(nd.sym ? S.search.geneRxns.get(nd.sym) || [] : []), idxs = new Set();
      map.scene.nodes.forEach((n, i) => { if (n.type === 1 && rx.has(n.ref)) idxs.add(i); });
      if (idxs.size) map.setExternalHover({ nodes: idxs });
    });
    el.addEventListener("mouseleave", () => {
      svg.classList.remove("hov");
      svg.querySelectorAll("[data-cxe].hi").forEach((ln) => ln.classList.remove("hi"));
      map.setExternalHover(null);
    });
    el.onclick = () => {
      map.setExternalHover(null);
      if (el.dataset.cxtf) { descend({ type: "regulon", tf: el.dataset.cxtf }); regMarkTf(el.dataset.cxtf, true); }
      else if (nd.sym) selectDown({ type: "gene", sym: nd.sym });
    };
  });
  box.querySelectorAll("[data-regrxn]").forEach((el) => {
    el.onclick = () => { map.setExternalHover(null); map.selected = map.findNode(1, +el.dataset.regrxn); selectDown({ type: "rxn", rxn: +el.dataset.regrxn }); };
    el.addEventListener("mouseenter", () => map.setExternalHover({ type: 1, ref: +el.dataset.regrxn }));
    el.addEventListener("mouseleave", () => map.setExternalHover(null));
  });
  box.querySelectorAll("[data-regroute]").forEach((el) => {
    el.onclick = () => {
      if (!REG.markedRxns?.size) return;
      const v = el.dataset.regroute;
      const idx = v === "scattered" ? "scattered" : +v;
      openRegulonView(REG.markedRxns, true, REG.markedTf, idx);
      applyFrame();
      renderDetails();
    };
  });
  box.querySelectorAll("[data-marktf]").forEach((el) => {
    el.onclick = () => {
      map.setExternalHover(null);
      descend({ type: "regulon", tf: el.dataset.marktf });
      regMarkTf(el.dataset.marktf, true);
    };
    el.addEventListener("mouseenter", () => {
      if (!REG.index || map.scene.kind !== "sub") return;
      const rxSet = regulonReactions(REG.index, el.dataset.marktf).rxns;
      const idxs = new Set();
      map.scene.nodes.forEach((n, i) => { if (n.type === 1 && rxSet.has(n.ref)) idxs.add(i); });
      if (idxs.size) map.setExternalHover({ nodes: idxs });
    });
    el.addEventListener("mouseleave", () => map.setExternalHover(null));
  });
  const on = (act, fn) => { const b = box.querySelector(`[data-act="${act}"]`); if (b) b.onclick = fn; };
  on("openExport", () => openExport());
  box.querySelectorAll("[data-rnaact]").forEach((b) => { b.onclick = () => handleRnaCtxAction(b.dataset.rnaact); });
  box.querySelectorAll("[data-editgpr]").forEach((b) => { b.onclick = () => openGprEditor(b.dataset.editgpr); });
  box.querySelectorAll("[data-plotadd]").forEach((b) => { b.onclick = () => { const [k, r] = b.dataset.plotadd.split(":"); tplot.addFrom(k, +r); }; });
  box.querySelectorAll("[data-ctxrescue]").forEach((b) => { b.onclick = () => setGeneRescued(b.dataset.ctxrescue.split(",").filter(Boolean), true); });
  box.querySelectorAll("[data-ctxkeep]").forEach((b) => { b.onclick = () => setGeneRescued(b.dataset.ctxkeep, b.dataset.on === "1"); });
  on("membrane", () => {
    const ss = S.sel?.type === "sub" ? S.sel.ss : S.sel?.type === "grp" ? cellLayout().groups[S.sel.g].ss : -1;
    if (ss >= 0) openMembraneView(ss);
  });
  if (sel?.type === "met") {
    const m = sel.met, st = S.structures[S.model.bases[S.model.mets[m].b].id], f = frame();
    const host = box.querySelector("#detMol");
    if (host && st) renderMolecule(host, st, { enrich: f?.e ? S.sim.tracer.atomsEnrichment({ e: f.e }, m) : null, height: 220 });
    on("supply", () => addSupply(m));
    on("label", () => addSupply(m, true));
    on("pathFrom", () => openPathPopover(S.model.mets[m].b, S.model.mets[m].c));
    on("phase", () => { const b = S.model.mets[m].b, mm = S.supplies.find((it) => S.model.mets[it.met].b === b && S.sim.exchanges.has(it.met))?.met; if (mm !== undefined) phasePlane(mm); });
    on("mtbTraceMet", () => mtbDesignTracerForMet(m));
    on("newRxnMet", () => editor.openRxnDialog({ seedMet: m }));
    on("newComp", () => editor.openMetDialog({ base: S.model.mets[m].b }));
    on("removeMet", () => editor.removeMet(m));
    const midBox = box.querySelector("#detMid");
    if (midBox && f?.e) fillMid(midBox, f, m);
    const cmpBox = box.querySelector("#detCmp");
    if (cmpBox) compare.fillMetCompare(cmpBox, f, m, () => (f.e ? currentMid(f, m) : null));
  } else if (sel?.type === "rxn") {
    on("objective", () => { S.cfg.objective = sel.rxn; renderObjective(); renderSecondary(); changed(); });
    on("perturb", () => addPerturb("rxn", sel.rxn));
    on("fva", () => fluxRange(sel.rxn));
    on("rerouteFwd", () => openReactionReroute(sel.rxn, "forward"));
    on("rerouteRev", () => openReactionReroute(sel.rxn, "reverse"));
    box.querySelector("#fvaAltBtn")?.addEventListener("click", () => fvaAlternatives(sel.rxn));
    on("editRxn", () => { const r = S.model.rxns[sel.rxn]; if (r.user) { const i = S.edits.findIndex((op) => op.op === "addRxn" && op.id === r.id); editor.openRxnDialog({ op: S.edits[i], index: i }); } else { const i = S.edits.findIndex((op) => op.op === "editRxn" && op.id === r.id); editor.openRxnDialog(i >= 0 ? { op: S.edits[i], index: i, j: sel.rxn } : { j: sel.rxn }); } });
    on("copyRxn", () => editor.openRxnDialog({ copyOf: sel.rxn }));
    on("removeRxn", () => editor.removeRxn(sel.rxn));
  } else if (sel?.type === "gene") on("perturb", () => addPerturb("gene", sel.sym));
  else if (sel?.type === "sub") {
    on("open", () => openSubsystem(sel.ss));
    on("openPlain", () => openSubsystem(sel.ss, false, null, true));
  } else if (sel?.type === "grp") {
    on("open", () => openGroup(sel.g));
    on("openPlain", () => openSubsystem(cellLayout().groups[sel.g].ss, false, sel.g, true));
  } else if (sel?.type === "pathquery") {
    const ch = (id, fn) => { const el = box.querySelector("#" + id); if (el) el.onchange = fn; };
    const clk = (id, fn) => { const el = box.querySelector("#" + id); if (el) el.onclick = fn; };
    ch("pqLiveMode", (ev) => { PQ.mode = ev.target.value; runPathQuery(true); });
    ch("pqLiveEl", (ev) => { PQ.element = ev.target.value; runPathQuery(true); });
    ch("pqLiveK", (ev) => { PQ.maxPaths = +ev.target.value; runPathQuery(true); });
    ch("pqLiveNoTrans", (ev) => { PQ.noTransport = ev.target.checked; runPathQuery(true); });
    ch("pqLiveCo", (ev) => { PQ.showCo = ev.target.checked; runPathQuery(true); });
    ch("pqLiveAllowCur", (ev) => { PQ.allowCurrency = ev.target.checked; runPathQuery(true); });
    ch("pqLiveAllowDeoxy", (ev) => { PQ.allowDeoxy = ev.target.checked; runPathQuery(true); });
    ch("pqLiveAllowMacro", (ev) => { PQ.allowMacro = ev.target.checked; runPathQuery(true); });
    clk("pqLiveFlip", () => {
      [PQ.fromBase, PQ.toBase] = [PQ.toBase, PQ.fromBase];
      [PQ.fromComp, PQ.toComp] = [PQ.toComp, PQ.fromComp];
      PQ.avoidBases = []; PQ.avoidRxns = [];
      runPathQuery(true);
    });
    clk("pqLiveEdit", () => openPathPopover());
    clk("pqClearAvoid", () => { PQ.avoidBases = []; PQ.avoidRxns = []; runPathQuery(true); });
    clk("pqTryAll", () => { PQ.mode = "all"; runPathQuery(true); });
    clk("pqTryStoich", () => { PQ.element = "stoich"; runPathQuery(true); });
    clk("pqTryAnyComp", () => { PQ.fromComp = null; PQ.toComp = null; runPathQuery(true); });
    box.querySelectorAll("[data-pq-unavoid-b]").forEach((b) => {
      b.onclick = () => { PQ.avoidBases = PQ.avoidBases.filter((x) => x !== +b.dataset.pqUnavoidB); runPathQuery(true); };
    });
    box.querySelectorAll("[data-pq-unavoid-r]").forEach((b) => {
      b.onclick = () => { PQ.avoidRxns = PQ.avoidRxns.filter((x) => x !== +b.dataset.pqUnavoidR); runPathQuery(true); };
    });
    box.querySelectorAll("[data-pq-avoid-b]").forEach((b) => {
      b.onclick = (ev) => { ev.stopPropagation(); const id = +b.dataset.pqAvoidB; if (!PQ.avoidBases.includes(id)) PQ.avoidBases.push(id); runPathQuery(true); };
    });
    box.querySelectorAll("[data-pq-avoid-r]").forEach((b) => {
      b.onclick = (ev) => { ev.stopPropagation(); const id = +b.dataset.pqAvoidR; if (!PQ.avoidRxns.includes(id)) PQ.avoidRxns.push(id); runPathQuery(true); };
    });
    box.querySelectorAll(".pq-route").forEach((det) => {
      const pi = +det.dataset.pqroute;
      det.addEventListener("toggle", () => { if (det.open) PQ.expanded.add(pi); else PQ.expanded.delete(pi); });
      const sum = det.querySelector("summary");
      if (sum) {
        sum.addEventListener("mouseenter", () => {
          const ns = PQ.pathNodeSets[pi];
          if (ns?.size) map.setExternalHover({ nodes: ns });
        });
        sum.addEventListener("mouseleave", () => map.setExternalHover(null));
      }
    });
  } else if (sel?.type === "reroute") {
    const hops = box.querySelector("#rrLiveHops");
    if (hops) hops.onchange = (ev) => { RR.maxHops = +ev.target.value; runReroute(true); };
    const cof = box.querySelector("#rrLiveCof");
    if (cof) cof.onchange = (ev) => { RR.includeCofactors = ev.target.checked; runReroute(true); };
    const det = box.querySelector("#rrTblDet");
    if (det) det.addEventListener("toggle", () => { RR.showTable = det.open; });
    const copyBtn = box.querySelector("#rrCopyTsv");
    if (copyBtn) {
      copyBtn.onclick = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const rows = RR.result?.rxns || [];
        const lines = [["reaction_id", "name", "role", "gpr", "v_ref", "v_cur", "dv", "subsystem"].join("\t")];
        for (const x of rows) lines.push([x.id, x.name, x.role, x.gpr, x.vRef, x.vCur, x.dv, x.sub].join("\t"));
        navigator.clipboard?.writeText(lines.join("\n")).then(() => {
          copyBtn.textContent = "✓";
          setTimeout(() => { copyBtn.textContent = t("rr.copyTsv"); }, 1200);
        }).catch(() => {});
      };
    }
    const fvaBtn = box.querySelector("#rrCheckFva");
    if (fvaBtn) {
      fvaBtn.onclick = () => {
        const j0 = RR.seedRxns[0];
        if (j0 === undefined) return;
        selectDown({ type: "rxn", rxn: j0 });
        fluxRange(j0);
      };
    }
    box.querySelectorAll("[data-rr-addgene]").forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.rrAddgene;
        if (!g || S.perturb.some((p) => p.type === "gene" && p.ref === g)) return;
        const refP = RR.perturbRef && S.perturb.includes(RR.perturbRef)
          ? RR.perturbRef
          : S.perturb.find((p) => p.type === "gene");
        const act = refP ? refP.a : 0;
        S.perturb.push({ type: "gene", ref: g, a: act });
        RR.perturbRef = null;
        renderPerturb();
        changed();
      };
    });
    box.querySelectorAll("[data-rr-hover]").forEach((el) => {
      const j = +el.dataset.rrHover;
      el.addEventListener("mouseenter", () => {
        const ni = RR.rxnNodeIdx.get(j);
        if (ni !== undefined) map.setExternalHover({ nodes: new Set([ni]) });
      });
      el.addEventListener("mouseleave", () => map.setExternalHover(null));
    });
  } else if (sel?.type === "rxntag") {
    const fi = box.querySelector("#rtagFilter");
    if (fi) {
      fi.oninput = (ev) => {
        RTAG_UI.filter = ev.target.value;
        const pos = fi.selectionStart ?? RTAG_UI.filter.length;
        renderDetails();
        const again = $("details")?.querySelector("#rtagFilter");
        if (again) { again.focus(); again.setSelectionRange(pos, pos); }
      };
    }
    const ao = box.querySelector("#rtagActiveOnly");
    if (ao) ao.onchange = (ev) => { RTAG_UI.activeOnly = ev.target.checked; renderDetails(); };
  }
}

// ----------------------------------------------------------------- export ----
/** Everything needed to reproduce this session elsewhere: model edits, settings and the saved scenarios. */
function sessionFile() {
  const meta = S.base.model.meta;
  const top = capture();
  // Several scenarios are usually four columns of ONE expression table. Writing it into each of them triples the
  // file for nothing, so only the top-level settings keep the text; the rest keep the name, and on import an
  // entry without a table keeps the one already loaded when it names the same file (applySettings).
  const thinBasal = (st) => {
    const rb = st?.omics?.rnaBasal;
    if (!rb?.table || rb.table !== top.omics?.rnaBasal?.table) return st;
    const { table, ...rest } = rb;
    return { ...st, omics: { ...st.omics, rnaBasal: rest } };
  };
  return {
    format: SESSION_FORMAT, version: 1, app: "MetfluxLive", created: new Date().toISOString(),
    model: { slug: S.slug, id: meta.id, version: meta.version },
    model_edits: editsFile(S.base.model, S.edits),
    settings: top,
    scenarios: S.scenarios.filter((sc) => sc.ctx.slug === S.slug).map((sc) => ({ name: sc.name, created: sc.created.toISOString(), summary: sc.summary, model_edits: sc.ops, settings: thinBasal(sc.settings) })),
    compare_with: compare.current()?.name ?? null,
  };
}

function exportContext() {
  const f = frame();
  const session = { session: sessionFile(), edits: S.edits, editedModel: S.edited, baseModel: S.base.model };
  const protExp = (PROT.diff || PROT.basal || PROT.phospho) ? {
    diff: PROT.diff, diffProj: PROT.diffProj,
    basal: PROT.basal, basalProj: PROT.basalProj,
    phospho: PROT.phosphoAnn,
    capsApplied: !!PROT.capsApplied, caps: PROT.caps,
  } : null;
  if (!f || f.status !== "optimal") {
    return { ...session, model: S.model, index: S.index, noResult: true,
      exo: EXO.rates?.length ? { condition: $("exoCond")?.value || "", rates: EXO.rates, fit: EXO.fit, growth: EXO.growth,
        gdwPerCell: +$("exoGdw")?.value || null, unmapped: EXO.rates.filter((r) => r.met === undefined).map((r) => r.name) } : null,
      mtb: MTB.result ? { ...MTB.result, unmapped: MTB.result.unresolved || [], manual: MTB.manual || null } : null,
      reg: REG.result ? { ...REG.result, signed: REG.result.signed !== false, markedTf: REG.markedTf, joint: REG.joint || null, regulons: REG.data?.meta || null, scorecard: REG.scorecard || null } : null,
      prot: protExp,
      metMap: { exo: EXO.manual ? [...EXO.manual] : [], mtb: MTB.manual ? [...MTB.manual] : [] } };
  }
  const steadyTracer = !!f.e && S.result.frames.length === 1;
  const ds = dynSampler(), fi = Math.min(S.frameIdx, S.result.frames.length - 1);
  const modelLabel = $("modelSelect").selectedOptions[0]?.text || S.slug;
  return {
    model: S.model, index: S.index, sim: S.sim, structures: S.structures, result: S.result, frame: f,
    supplies: S.supplies, cfg: S.cfg, mode: S.result.frames.length > 1 ? "dynamic" : "steady",
    dyn: { hours: +$("dynHours").value, biomass_gDW_L: +$("dynBiomass").value, pool_umol_gDW: +$("dynPool").value, time_resolution: $("dynRes").value },
    perturb: S.perturb.map((p) => ({ type: p.type, a: p.a, name: p.type === "gene" ? geneSymbol(p.ref) : S.model.rxns[p.ref].id })),
    pert: S.result.pert || new Map(), mediumName: mediumName(S.mediumId), depth: depths(),
    measured: { set: S.measured.set, edited: S.measured.edited, tolerance: S.measured.tol, atp_maintenance_mmol_gDW_h: S.measured.ngam, exchanges: S.measured.items.map((x) => ({ metabolite: S.index.metName(x.met), direction: x.rate > 0 ? "uptake" : "secretion", rate_mmol_gDW_h: Math.abs(x.rate), applied: !(x.rate > 0) || inMedium(x.met) })) },
    context: contextExport(),
    sampler: steadyTracer ? sampler(f) : f.e && ds ? { mid: (m, n, ms) => ds.mid(m, n, ms, fi) } : null, fate: labelFate(f),
    midSeries: f.e && ds ? midTimeSeries : null,
    events: (S.result.evList || []).map((ev) => (ev.type === "medium" ? { time_h: ev.t, type: "replace_medium", medium: mediumName(ev.mediumId) } : { time_h: ev.t, type: "add", metabolite: S.index.metName(ev.met), concentration_mM: ev.conc, labelled_atoms: ev.label ? Array.from(ev.label, (x, a) => (x > 0 ? a : -1)).filter((a) => a >= 0) : [], fraction: ev.fraction })), canvas: S.view.kind === "list" ? null : $("map"),
    mapSvg: S.view.kind === "list" ? null : () => exportMapSvg(map, {
      title: $("crumbs")?.textContent?.trim() || "",
      caption: `${modelLabel} · ${mediumName(S.mediumId)} · ${S.result.frames.length > 1 ? "dynamic, t = " + fmtTime(f.t) : "steady state"}${S.layer !== "flux" ? " · " + t("layer." + S.layer) : ""}`,
      light: document.documentElement.dataset.theme === "light",
    }),
    selectedMet: S.sel?.type === "met" ? S.sel.met : null,
    flowsFor: (kind) => frameFlows(f, kind, S.index.pathwayGroups), thermo: S.flowData.hasDG ? { dG: S.flowData.dG, sd: S.flowData.dGsd, cond: S.base.thermo.cond } : null,
    // What the Interpret tab holds. Each is null when that analysis has not been run, and every dataset
    // that uses it declares `when`, so nothing new appears in the dialog for a user who loaded no omics.
    exo: EXO.rates?.length ? { condition: $("exoCond")?.value || "", rates: EXO.rates, fit: EXO.fit, growth: EXO.growth,
      gdwPerCell: +$("exoGdw")?.value || null, unmapped: EXO.rates.filter((r) => r.met === undefined).map((r) => r.name) } : null,
    mtb: MTB.result ? { ...MTB.result, unmapped: MTB.result.unresolved || [], manual: MTB.manual || null } : null,
    reg: REG.result ? { ...REG.result, signed: REG.result.signed !== false, markedTf: REG.markedTf, joint: REG.joint || null, regulons: REG.data?.meta || null, scorecard: REG.scorecard || null } : null,
    prot: protExp,
    pools: S.poolPred?.res || null,
    metMap: { exo: EXO.manual ? [...EXO.manual] : [], mtb: MTB.manual ? [...MTB.manual] : [] },
    ...session, compare: compare.exportData(),
    caption: `${modelLabel} · ${mediumName(S.mediumId)} · ${S.result.frames.length > 1 ? "dynamic, t = " + fmtTime(f.t) : "steady state"}`,
  };
}

const EXP_NEEDS = { modelEdits: "edits", editLog: "edits", cmpExchanges: "compare", cmpPathways: "compare", cmpLabel: "compare", cmpMids: "compareLabel", changes: "ref", chartChanges: "ref", enrichment: "tracer", chartFate: "tracer", isotopologues: "tracer", chartMid: "tracer", midTimecourse: "metdyn", timecourse: "dynamic", timecourseLabel: "dynamic", chartTime: "dynamic",
  exoRates: "exo", exoFit: "exoFit", mtbContrast: "mtb", mtbSteps: "mtb", mtbRatios: "mtb", mtbSensors: "mtb", mtbThermo: "mtb",
  tfTable: "reg", tfTargets: "reg", tfRegulon: "regMark", rnaScorecard: "reg", protReactions: "prot", phosphoSites: "phospho", poolPredictions: "pools", metMap: "metMap" };

function openExport() {
  const list = $("expList"), go = $("expGo"), f = frame();
  list.textContent = "";
  const ok = !!f && f.status === "optimal";
  go.disabled = false;
  $("expStatus").textContent = ok ? "" : t("exp.noResult");
  {
    const c = exportContext();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("metflux.export") || "null"); } catch { /* storage unavailable */ }
    for (const kind of ["session", "table", "chart", "other"]) {
      const ds = DATASETS.filter((x) => x.kind === kind);
      if (!ds.length) continue;
      const h = document.createElement("h4"); h.textContent = t("exp.g." + kind); list.appendChild(h);
      if (kind === "session") { const p = document.createElement("p"); p.className = "hint"; p.innerHTML = t("exp.sessionHint"); list.appendChild(p); }
      for (const d of ds) {
        const on = (!c.noResult || d.anytime) && (!d.when || d.when(c));
        const lab = document.createElement("label"); lab.className = "check" + (on ? "" : " off");
        const box = document.createElement("input"); box.type = "checkbox"; box.value = d.id; box.disabled = !on;
        box.checked = on && (saved ? saved.includes(d.id) : true);
        const txt = document.createElement("span"); txt.textContent = t("exp." + d.id);
        if (!on) { const why = document.createElement("small"); why.textContent = t("exp.na." + (c.noResult && !d.anytime ? "result" : EXP_NEEDS[d.id] || "tracer")); txt.appendChild(why); }
        lab.append(box, txt); list.appendChild(lab);
      }
    }
  }
  $("exportDialog").showModal();
}

async function downloadResults() {
  const ids = [...$("expList").querySelectorAll("input:checked")].map((x) => x.value), st = $("expStatus"), go = $("expGo");
  if (!ids.length) { st.textContent = t("exp.pick"); return; }
  try { localStorage.setItem("metflux.export", JSON.stringify(ids)); } catch { /* ignore */ }
  go.disabled = true;
  try {
    const files = await buildResults(exportContext(), ids, (p) => { st.textContent = t("exp.working", { p: Math.round(100 * p) }); });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
    // a single JSON or SVG file is downloaded directly, without wrapping in a zip
    const single = files.filter((x) => x.name !== "README.txt");
    const one = single.length === 1 && (single[0].name.endsWith(".json") || single[0].name.endsWith(".svg"));
    const mime = single[0]?.name.endsWith(".svg") ? "image/svg+xml;charset=utf-8" : "application/json";
    const blob = one ? new Blob([single[0].data], { type: mime }) : makeZip(files);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = one ? `metfluxlive_${S.slug}_${stamp}_${single[0].name}` : `metfluxlive_${S.slug}_${stamp}.zip`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    st.textContent = t("exp.done", { n: files.length, kb: Math.round(blob.size / 1024) });
    S.lastExport = { files: files.map((x) => x.name), size: blob.size };
  } catch (err) {
    console.error(err);
    st.textContent = t("status.error", { msg: err.message });
  } finally { go.disabled = false; }
}

// ----------------------------------------------------------------- import ----
async function importFile(file) {
  let obj;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0x50 && buf[1] === 0x4b) { // one of our ZIP downloads: take its session.json (or model_edits.json)
      const ent = readStoredZip(buf), e = ent.find((x) => x.name === "session.json") || ent.find((x) => x.name === "model_edits.json");
      if (!e) throw new Error(t("imp.zipNoSession"));
      obj = JSON.parse(new TextDecoder().decode(e.data));
    } else obj = JSON.parse(new TextDecoder().decode(buf));
  } catch (err) { alert(t("imp.unreadable", { msg: err.message })); return; }
  try {
    if (obj?.format === SESSION_FORMAT) await importSession(obj, { fileName: file.name });
    else if (obj?.format === EDIT_FORMAT) importEdits(obj);
    else alert(t("imp.unknown"));
  } catch (err) {
    console.error(err);
    alert(t("imp.failed", { msg: t(err.message) }));
  }
}

function modelMismatch(m) {
  const meta = S.base.model.meta;
  return m && m.version && (m.id !== meta.id || m.version !== meta.version) ? t("imp.versionWarn", { file: `${m.id} ${m.version}`, here: `${meta.id} ${meta.version}` }) : "";
}

function importEdits(obj) {
  const { model, ops } = readEditsFile(obj);
  if (model.slug && model.slug !== S.slug && !confirm(t("imp.otherModel", { slug: model.slug, here: S.slug }))) return;
  const warn = modelMismatch(model);
  const replace = !S.edits.length || confirm(t("imp.editsReplace", { n: ops.length, m: S.edits.length }) + (warn ? "\n\n" + warn : ""));
  setEdits(replace ? ops : [...S.edits, ...ops]);
}

async function importSession(o, fileMeta = null) {
  const versionWarn = modelMismatch(o.model);
  const list = o.scenarios || [];
  const isDemo = !!fileMeta?.isDemo;
  if (!isDemo) RESULTS.clear(); // the stored results of an example serve that example only
  if (!isDemo && !confirm(t("imp.sessionConfirm", { n: list.length }) + (versionWarn ? "\n\n" + versionWarn : ""))) return;
  let clearScenarios = isDemo;
  if (!isDemo && S.scenarios.length) {
    const msg = list.length
      ? t("imp.clearScenarios", { n: S.scenarios.length, m: list.length })
      : t("imp.clearScenariosNone", { n: S.scenarios.length });
    clearScenarios = confirm(msg);
  }
  const ops = readEditsFile(o.model_edits).ops;
  const sel = $("modelSelect");
  // Clear prior omics & pool predictions so nothing bleeds across sessions.
  exoClear(false);
  mtbClear(false);
  regClear(false);
  protClear(false);
  S.poolMode = "both"; S.poolPred = null; S.ctxRescuedRna = new Set();
  if (o.model?.slug && o.model.slug !== S.slug) {
    if (![...sel.options].some((x) => x.value === o.model.slug)) throw new Error(t("imp.noModel", { slug: o.model.slug }));
    sel.value = o.model.slug;
    await loadModel(o.model.slug, { edits: ops, noRun: true });
  } else if (JSON.stringify(ops) !== opsKey()) { S.edits = ops; rebuildModel(); editor.render(); }
  storeEdits();
  if (clearScenarios) {
    S.scenarios = [];
  }
  S.compare = null; S.shown = null;
  const importedNameMap = new Map();
  const importedScenarioIds = [], dropped = [];
  for (let i = 0; i < list.length; i++) {
    const origName = (list[i].name || `Scenario ${i + 1}`).trim().slice(0, 40);
    let finalName = origName;
    if (S.scenarios.some((x) => x.name === finalName)) {
      let k = 2;
      while (S.scenarios.some((x) => x.name === `${origName} (${k})`)) k++;
      finalName = `${origName} (${k})`.slice(0, 40);
    }
    setStatus(() => t("imp.scenario", { i: i + 1, n: list.length, name: finalName }));
    await loadScenario({ name: finalName, ops: list[i].model_edits || [], settings: list[i].settings }, false);
    const saved = S.result ? compare.save(finalName, { quiet: true }) : null;
    importedNameMap.set(origName, finalName);
    if (saved) importedScenarioIds.push(saved.id); else dropped.push(finalName);
  }
  if (JSON.stringify(ops) !== opsKey()) { S.edits = ops; storeEdits(); rebuildModel(); editor.render(); openGlobal(); }
  const lost = applySettings(o.settings, { restoreView: true });
  const targetName = o.compare_with ? (importedNameMap.get(o.compare_with) || o.compare_with) : null;
  const target = targetName ? S.scenarios.find((x) => x.ctx.slug === S.slug && x.name === targetName) : null;
  S.compare = target ? target.id : null;
  S.sel = null; compare.render(); renderDetails();
  await run();
  // Recompute any omics tables & pool predictions carried by the session so collaborators see live results immediately.
  const om = o.settings?.omics;
  if (om?.exo?.table) {
    try {
      exoParse();
      if (om.exo.condition && [...$("exoCond").options].some((opt) => opt.value === om.exo.condition)) {
        $("exoCond").value = om.exo.condition;
        exoRender();
      }
      await exoCheck();
    } catch (err) { console.warn("Session exo restore:", err); }
  }
  if (om?.mtb?.table) {
    try {
      await mtbRun();
      if (om.mtb.overlay !== undefined) {
        MTB.overlay = !!om.mtb.overlay;
        if ($("mtbOverlay")) $("mtbOverlay").checked = MTB.overlay;
      }
    } catch (err) { console.warn("Session mtb restore:", err); }
  }
  if (om?.prot) {
    try {
      if (om.prot.diffTable) protRunMode("diff", om.prot.diffTable);
      if (om.prot.basalTable) protRunMode("basal", om.prot.basalTable);
      if (om.prot.phosphoTable) protRunMode("phospho", om.prot.phosphoTable);
      if (om.prot.capsApplied && PROT.caps?.size) { PROT.capsApplied = true; await run(); }
    } catch (err) { console.warn("Session prot restore:", err); }
  }
  if (om?.rna?.table && REG_MODELS.has(S.slug)) {
    try {
      await regRun();
      if (om.rna.overlay !== undefined) {
        REG.overlay = !!om.rna.overlay;
        if ($("regShowMap")) $("regShowMap").checked = REG.overlay;
      }
      if (om.rna.markedTf) regMarkTf(om.rna.markedTf);
    } catch (err) { console.warn("Session rna restore:", err); }
  }
  if (S.poolMode !== "none") {
    try { await runPoolPred(); } catch (err) { console.warn("Session pool restore:", err); }
  }
  if (o.settings?.view?.layer) {
    try { setLayer(o.settings.view.layer); } catch { /* layer unavailable */ }
  }
  applyFrame();
  renderDetails();
  refreshSidebarBadges();
  const prev = S.statusFn;
  // a scenario without any solution (a steady state that is infeasible, a run that fails from its first step) cannot be
  // kept; say which, rather than leaving it out without a word
  setStatus(() => prev() + " " + t("imp.done", { n: list.length - dropped.length }) + (lost ? " " + t("imp.lost", { n: lost }) : "") + (dropped.length ? " " + t("imp.dropped", { n: dropped.length, names: dropped.join(", ") }) : ""), !!dropped.length);
  openSessionSummary({
    isImport: true,
    fileName: fileMeta?.fileName || null,
    created: o.created || null,
    fileModel: o.model || null,
    versionWarn: modelMismatch(o.model),
    lost,
    importedScenarioIds,
    onClose: fileMeta?.onSummaryClose || null,
  });
}

// --------------------------------------------------- session inspector & UI ----
function modelDefaultSpec() {
  if (!S.base?.model || !S.index) return {};
  const d = modelDefaults();
  const mediumId = d.medium || "default";
  const measuredSet = d.measured || "nci60";
  const defBio = Math.max(0, S.index.biomassRxn);
  if (!S.base._defSpec || S.base._defSpec.mediumId !== mediumId || S.base._defSpec.measuredSet !== measuredSet) {
    const medRaw = presetMedium(S.base.model, mediumId);
    const mediumComponents = medRaw.map((it) => ({
      met: S.base.model.mets[it.met]?.id || "",
      conc: it.conc, conc0: it.conc0 ?? it.conc, vmax: it.vmax, km: it.km,
      unlimited: !!it.unlimited, hold: !!it.hold, forced: !!it.forced, label: null, fraction: 1,
    }));
    S.base._defSpec = {
      mediumId,
      mediumName: mediumName(mediumId),
      mediumComponents,
      measuredSet,
      measuredTol: DEFAULT_TOL,
      measuredNgam: measuredNgam(measuredSet),
      objectiveRxnId: S.base.model.rxns[defBio]?.id || "",
      grouping: cellLayout() ? "cell" : "pathway",
      filter: "all",
      quantity: "carbon",
      layer: "flux",
    };
  }
  return S.base._defSpec;
}

function buildSessionSummary(meta = null) {
  if (!S.model || !S.base?.model) return null;
  const ctx = currentContext();
  const exoRates = EXO.rates || [];
  const exoMapped = exoRates.filter((r) => r.met !== undefined).length;
  const omicsLive = {
    basalRna: ctx ? {
      name: ctx.name, info: ctx.info || null,
      nOff: ctx.nOff0 ?? null, nBlocked: S.ctxBlock?.size ?? ctx.nBlocked ?? null,
      nRescued: ctx.rescued?.length ?? 0,
    } : null,
    exo: exoRates.length ? {
      condition: $("exoCond")?.value || "",
      nRates: exoRates.length, nMapped: exoMapped, nUnmapped: exoRates.length - exoMapped,
      applied: S.measured.set === "user",
    } : null,
    mtb: MTB.result ? {
      mode: MTB.mode || "matrix",
      nMatched: MTB.result.nMatched ?? MTB.result.fcByBase?.size ?? 0,
      nUnmapped: MTB.result.unresolved?.length ?? 0,
      overlay: !!MTB.overlay,
    } : null,
    rna: REG.result ? {
      nGenes: REG.rnaMap?.size ?? 0,
      nTfs: REG.result.tfs?.filter((x) => Math.abs(x.score) >= 2).length ?? 0,
      overlay: !!REG.overlay,
      markedTf: REG.markedTf || null,
      condA: $("regCondA")?.value || "", condB: $("regCondB")?.value || "",
    } : null,
    prot: (PROT.diff || PROT.basal || PROT.phospho) ? (() => {
      const plan = protCapsPlan();
      return {
        nDiff: PROT.diff?.matchedGenes?.size ?? 0,
        nBasal: PROT.basal?.matchedGenes?.size ?? 0,
        nPhospho: PROT.phospho?.nRows ?? 0,
        nKnownSites: PROT.phosphoAnn?.nKnownSign ?? 0,
        capsApplied: !!PROT.capsApplied,
        nCapped: plan.mode === "scenario" ? plan.fluxCaps.length : plan.mode === "self" ? PROT.caps.size : 0,
        capsRef: PROT.capsApplied ? protRefName() : null,
        capsMissing: plan.mode === "missing",
      };
    })() : null,
  };
  const modelLabel = $("modelSelect")?.selectedOptions?.[0]?.text || S.slug;
  return summarizeSessionState({
    model: S.model,
    baseModel: S.base.model,
    slug: S.slug,
    modelLabel,
    captured: capture(),
    defaults: modelDefaultSpec(),
    edits: S.edits,
    scenarios: S.scenarios.filter((sc) => sc.ctx.slug === S.slug),
    compareWith: compare?.current()?.name ?? null,
    omicsLive,
    meta,
  });
}

function setSecBadge(secId, stId, active, text) {
  const sec = $(secId), st = $(stId);
  if (sec) sec.classList.toggle("has-data", !!active);
  if (st) { st.textContent = text || ""; st.title = text || ""; }
}

// --------------------------------------------- previews of the loaded tables ----
// One component (renderTablePreview) in three places, so a loaded file can be read, searched and sorted where it
// was loaded instead of only as a row count. Rendered lazily on <details> toggle: a differential table runs to
// ten thousand rows and nobody needs them parsed until the block is opened.
const TABLE_PREVIEWS = [
  { det: "rnaBasalPrev", box: "rnaBasalPrevBox", get: () => (RNA.kept?.text ? { text: RNA.kept.text, name: RNA.kept.file || t("prev.noName") } : null) },
  { det: "regPrev", box: "regPrevBox", get: () => ($("regText")?.value ? { text: $("regText").value, name: REG.fileName || t("prev.pasted") } : null) },
  { det: "protPrev", box: "protPrevBox", get: () => (PROT.texts[PROT.mode] ? { text: PROT.texts[PROT.mode], name: PROT.fileNames[PROT.mode] || t("prev.pasted") } : null) },
];
const previewShown = new Map();   // details id -> the table text currently rendered, so a refresh keeps the search

function renderTablePreviews() {
  for (const p of TABLE_PREVIEWS) {
    const det = $(p.det), box = $(p.box);
    if (!det || !box) continue;
    const src = p.get();
    det.hidden = !src;
    if (!src) { det.open = false; box.textContent = ""; previewShown.delete(p.det); continue; }
    det.querySelector("summary").textContent = t("prev.summary", { file: src.name, n: src.text.split("\n").filter((l) => l.trim()).length });
    if (!det.open) { box.textContent = ""; previewShown.delete(p.det); continue; }
    if (previewShown.get(p.det) === src.text && box.firstChild) continue;    // already on screen: leave the filter alone
    previewShown.set(p.det, src.text);
    renderTablePreview(box, src.text, { name: src.name });
  }
}

function refreshSidebarBadges() {
  if (!S.model || !S.base?.model) return;
  renderTablePreviews();
  const sum = buildSessionSummary();
  if (!sum) return;
  const byId = new Map(sum.items.map((x) => [x.id, x]));

  // Tab badges
  const simB = $("simTabBadge");
  if (simB) {
    simB.hidden = !sum.counts.simModified;
    simB.textContent = String(sum.counts.simModified);
  }
  const dataB = $("dataTabBadge");
  if (dataB) {
    dataB.hidden = !sum.counts.dataLoaded;
    dataB.textContent = String(sum.counts.dataLoaded);
    dataB.classList.toggle("active", sum.counts.dataLoaded > 0);
  }

  // Top session status bar
  const barTxt = $("sessionBarText");
  if (barTxt) {
    const parts = [];
    if (sum.counts.modified) parts.push(t("sess.barMod", { n: sum.counts.modified }));
    if (sum.counts.dataLoaded) parts.push(t("sess.barData", { n: sum.counts.dataLoaded }));
    barTxt.textContent = parts.length ? parts.join(" · ") : t("sess.barDefault");
    barTxt.classList.toggle("active", sum.counts.modified > 0);
  }

  // Per-section status pills
  const ed = byId.get("edits");
  setSecBadge("secEdits", "stEdits", ed.changed, ed.changed ? t("st.edits", { n: ed.diff.count }) : "");

  const cx = byId.get("context");
  setSecBadge("secContext", "stContext", cx.changed, cx.changed ? cx.diff.name : "");

  const md = byId.get("medium");
  const mdText = md.changed
    ? (md.diff.isUser ? `${md.diff.name} (${md.diff.total})` : (md.diff.tracers.length ? `${md.diff.name} · ⚛${md.diff.tracers.length}` : md.diff.name))
    : "";
  setSecBadge("secMedium", "stMedium", md.changed, mdText);

  const ms = byId.get("measured");
  const msText = ms.changed
    ? (ms.diff.set === "user" ? (ms.diff.userName || t("st.custom")) : `${ms.diff.set} (${ms.diff.count})`)
    : "";
  setSecBadge("secMeasured", "stMeasured", ms.changed, msText);

  const ob = byId.get("objective");
  setSecBadge("secObjective", "stObjective", ob.changed, ob.changed ? (ob.diff.rxnId + (ob.diff.secondary ? " +2" : "")) : "");

  const pt = byId.get("perturbations");
  setSecBadge("secPerturb", "stPerturb", pt.changed, pt.changed ? t("st.perturb", { n: pt.diff.count }) : "");

  const pl = byId.get("pools");
  setSecBadge("secPools", "stPools", pl.changed, pl.changed ? pl.diff.mode.toUpperCase() : "");

  const dy = byId.get("dynamic");
  setSecBadge("dynSection", "stDyn", dy.diff.mode === "dynamic", dy.diff.mode === "dynamic" ? `${dy.diff.hours} h` : "");
  setSecBadge("secEvents", "stEvents", dy.diff.eventsCount > 0, dy.diff.eventsCount > 0 ? t("st.events", { n: dy.diff.eventsCount }) : "");

  const sc = byId.get("scenarios");
  setSecBadge("secCompare", "stCompare", sc.changed, sc.diff.compareWith ? `vs ${sc.diff.compareWith}` : (sc.diff.count ? String(sc.diff.count) : ""));

  const ex = byId.get("exo");
  setSecBadge("secExo", "stExo", ex.changed, ex.changed ? (ex.diff.nRates ? `${ex.diff.nMapped}/${ex.diff.nRates}` : t("st.loaded")) : "");

  const mt = byId.get("mtb");
  setSecBadge("secMtb", "stMtb", mt.changed, mt.changed ? (mt.diff.nMatched ? t("st.matched", { n: mt.diff.nMatched }) : t("st.loaded")) : "");

  const rn = byId.get("rna");
  const rnTxt = rn.changed
    ? [rn.diff.hasBasal ? t("st.basal") : "", rn.diff.hasDiff ? (rn.diff.nGenes ? t("st.genes", { n: rn.diff.nGenes }) : t("st.loaded")) : ""].filter(Boolean).join(" + ")
    : "";
  setSecBadge("secRna", "stRna", rn.changed, rnTxt);

  const pr = byId.get("prot");
  const prTxt = pr?.changed
    ? [pr.diff.nDiff ? t("st.prot", { n: pr.diff.nDiff }) : "", pr.diff.nBasal ? t("st.basal") : "", pr.diff.nPhospho ? `P:${pr.diff.nPhospho}` : "", pr.diff.capsMissing ? "⚠" : ""].filter(Boolean).join(" · ") || t("st.loaded")
    : "";
  setSecBadge("secProt", "stProt", pr?.changed, prTxt);

  // Inline loaded-dataset review cards in Interpret tab
  const exoCard = $("exoLoadedCard");
  if (exoCard) {
    exoCard.hidden = !ex.changed;
    if (ex.changed) {
      const metaParts = [];
      if (ex.diff.condition) metaParts.push(ex.diff.condition);
      if (ex.diff.nRates) metaParts.push(t("sess.exoMeta", { m: ex.diff.nMapped, n: ex.diff.nRates }));
      if (ex.diff.applied) metaParts.push(t("sess.appliedFba"));
      exoCard.innerHTML = `<div class="lc-head"><span class="lc-dot"></span><span>${esc(t("data.exoTitle"))}</span></div>`
        + `<div class="lc-meta">${esc(metaParts.join(" · ") || t("st.loaded"))}</div>`
        + `<div class="lc-acts"><button type="button" class="link" data-lc="exoOpen">${esc(t("sess.reviewBtn"))}</button><button type="button" class="link" data-lc="exoClear">${esc(t("sess.clearBtn"))}</button></div>`;
      exoCard.querySelector('[data-lc="exoOpen"]').onclick = () => openExoDialog("table");
      exoCard.querySelector('[data-lc="exoClear"]').onclick = () => exoClear(true);
    }
  }

  const mtbCard = $("mtbLoadedCard");
  if (mtbCard) {
    mtbCard.hidden = !mt.changed;
    if (mt.changed) {
      const metaParts = [mt.diff.mode];
      if (mt.diff.nMatched) metaParts.push(t("st.matched", { n: mt.diff.nMatched }));
      if (mt.diff.nUnmapped) metaParts.push(t("sess.unmappedN", { n: mt.diff.nUnmapped }));
      mtbCard.innerHTML = `<div class="lc-head"><span class="lc-dot"></span><span>${esc(t("h.mtb"))}</span></div>`
        + `<div class="lc-meta">${esc(metaParts.join(" · "))}</div>`
        + `<div class="lc-acts"><button type="button" class="link" data-lc="mtbOpen">${esc(t("sess.reviewBtn"))}</button><button type="button" class="link" data-lc="mtbClear">${esc(t("sess.clearBtn"))}</button></div>`;
      mtbCard.querySelector('[data-lc="mtbOpen"]').onclick = () => openMtbDialog();
      mtbCard.querySelector('[data-lc="mtbClear"]').onclick = () => mtbClear(true);
    }
  }

  const rnaCard = $("rnaLoadedCard");
  if (rnaCard) {
    rnaCard.hidden = !rn.changed;
    if (rn.changed) {
      let html = "";
      if (rn.diff.hasBasal) {
        const bMeta = [rn.diff.basalName, rn.diff.basalMatched ? t("st.genes", { n: rn.diff.basalMatched }) : ""].filter(Boolean).join(" · ");
        html += `<div class="lc-head"><span class="lc-dot"></span><span>${esc(t("data.rnaBasalTitle"))}</span></div>`
          + `<div class="lc-meta">${esc(bMeta)}</div>`
          + `<div class="lc-acts"><button type="button" class="link" data-lc="jumpCtx">${esc(t("sess.gotoSection"))}</button></div>`;
      }
      if (rn.diff.hasDiff) {
        const dMeta = [];
        if (rn.diff.nGenes) dMeta.push(t("st.genes", { n: rn.diff.nGenes }));
        if (rn.diff.nTfs) dMeta.push(t("sess.tfsN", { n: rn.diff.nTfs }));
        if (rn.diff.markedTf) dMeta.push(`TF: ${rn.diff.markedTf}`);
        html += `<div class="${rn.diff.hasBasal ? "lc-sub" : ""}">`
          + `<div class="lc-head"><span class="lc-dot"></span><span>${esc(t("data.rnaDiffTitle"))}</span></div>`
          + `<div class="lc-meta">${esc(dMeta.join(" · ") || t("st.loaded"))}</div>`
          + `<div class="lc-acts"><button type="button" class="link" data-lc="regOpen">${esc(t("sess.reviewBtn"))}</button><button type="button" class="link" data-lc="regClear">${esc(t("sess.clearBtn"))}</button></div>`
          + `</div>`;
      }
      rnaCard.innerHTML = html;
      rnaCard.querySelector('[data-lc="jumpCtx"]')?.addEventListener("click", () => jumpToSection("sim", "secContext"));
      rnaCard.querySelector('[data-lc="regOpen"]')?.addEventListener("click", () => openRegDialog());
      rnaCard.querySelector('[data-lc="regClear"]')?.addEventListener("click", () => regClear(true));
    }
  }

  const protCard = $("protLoadedCard");
  if (protCard && pr) {
    protCard.hidden = !pr.changed;
    if (pr.changed) {
      const pMeta = [];
      if (pr.diff.nDiff) pMeta.push(`diff: ${pr.diff.nDiff}`);
      if (pr.diff.nBasal) pMeta.push(`basal: ${pr.diff.nBasal}`);
      if (pr.diff.nPhospho) pMeta.push(`phospho: ${pr.diff.nPhospho}`);
      if (pr.diff.capsApplied) {
        pMeta.push(pr.diff.capsMissing
          ? `⚠ ${t("prot.capsRefGone", { name: pr.diff.capsRef })}`
          : `caps: ${pr.diff.nCapped}${pr.diff.capsRef && pr.diff.capsRef !== PROT_SELF_REF ? ` (× ${pr.diff.capsRef})` : ""}`);
      }
      protCard.innerHTML = `<div class="lc-head"><span class="lc-dot"></span><span>${esc(t("data.protTitle"))}</span></div>`
        + `<div class="lc-meta">${esc(pMeta.join(" · ") || t("st.loaded"))}</div>`
        + `<div class="lc-acts"><button type="button" class="link" data-lc="protOpen">${esc(t("sess.reviewBtn"))}</button><button type="button" class="link" data-lc="protClear">${esc(t("sess.clearBtn"))}</button></div>`;
      protCard.querySelector('[data-lc="protOpen"]').onclick = () => openProtDialog();
      protCard.querySelector('[data-lc="protClear"]').onclick = () => protClear(true);
    }
  }
}

function jumpToSection(tab, secId) {
  if (tab) setTask(tab);
  const el = secId ? $(secId) : null;
  if (el) {
    setFold(el, false);
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el.classList.remove("pulse-hl");
    void el.offsetWidth;
    el.classList.add("pulse-hl");
  }
}

function renderSessionItemBody(it, opts = {}) {
  const d = it.diff;
  if (it.id === "medium") {
    const parts = [`<div class="sess-row"><span>${esc(t("sess.defaultLbl"))}: <b>${esc(d.defaultName)}</b></span><span>→</span><span><b>${esc(d.name)}</b> (${d.total})</span></div>`];
    const badges = [];
    if (d.added.length) badges.push(`<span class="diff-tag diff-add">+${d.added.length}</span>`);
    if (d.removed.length) badges.push(`<span class="diff-tag diff-del">−${d.removed.length}</span>`);
    if (d.modified.length) badges.push(`<span class="diff-tag diff-mod">~${d.modified.length}</span>`);
    if (d.tracers.length) badges.push(`<span class="sess-pill">⚛ ${d.tracers.length}</span>`);
    if (badges.length) parts.push(`<div class="sess-row">${badges.join(" ")}</div>`);
    const rows = [];
    const cc = (unlim, c) => (unlim ? "∞" : fmtConcMm(+c));
    for (const x of d.added) rows.push(`<tr><td><span class="diff-tag diff-add">+</span></td><td>${esc(x.name)}</td><td>${cc(x.unlimited, x.conc)} · Vmax ${fmtFlux(+x.vmax)}</td></tr>`);
    for (const x of d.modified) {
      const vmaxTxt = Math.abs(+x.vmax - +x.defaultVmax) > 1e-9 ? ` (Vmax ${fmtFlux(+x.defaultVmax)} → ${fmtFlux(+x.vmax)})` : "";
      rows.push(`<tr><td><span class="diff-tag diff-mod">~</span></td><td>${esc(x.name)}</td><td>${cc(x.defaultUnlimited, x.defaultConc)} → <b>${cc(x.unlimited, x.conc)}</b>${vmaxTxt}</td></tr>`);
    }
    for (const x of d.removed) rows.push(`<tr><td><span class="diff-tag diff-del">−</span></td><td>${esc(x.name)}</td><td>${esc(t("sess.removed"))}</td></tr>`);
    if (rows.length) {
      parts.push(`<div class="sess-tbl-wrap"><table class="sess-tbl"><thead><tr><th></th><th>${esc(t("sess.colItem"))}</th><th>${esc(t("sess.colDetail"))}</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`);
    }
    return parts.join("");
  }
  if (it.id === "objective") {
    const sense = d.maximize ? t("h.max") : t("h.min");
    let h = `<div class="sess-row"><span>${esc(t("sess.defaultLbl"))}: <code>${esc(d.defaultRxnId)}</code> (${esc(d.defaultRxnName)})</span></div>`
      + `<div class="sess-row"><span>${esc(t("sess.currentLbl"))}: <b>${esc(sense)}</b> <code>${esc(d.rxnId)}</code> (${esc(d.rxnName)}) · pFBA: ${d.parsimonious ? "✓" : "✕"}</span></div>`;
    if (d.secondary) {
      h += `<div class="sess-row"><span>${esc(t("sec.title"))}: <code>${esc(d.secondary.rxnId)}</code> (${esc(d.secondary.rxnName)}) · ${Math.round(d.secondary.keep * 100)} %</span></div>`;
    }
    return h;
  }
  if (it.id === "context") {
    const i = d.info || {};
    const nGenes = S.base?.model?.genes?.length || 0;
    const rows = [[t("sess.f.name"), `<b>${esc(d.name)}</b>`], [t("sess.f.mode"), `${esc(t("ctx.mode." + d.mode))}`]];
    if (d.nOff != null) rows.push([t("sess.f.genesOff"), nGenes ? t("sess.ctxOffOf", { n: d.nOff, total: nGenes }) : String(d.nOff)]);
    if (d.nBlocked != null) rows.push([t("sess.f.rxnsBlocked"), String(d.nBlocked)]);
    if (d.nRescued) rows.push([t("sess.f.rescuedTasks"), String(d.nRescued)]);
    if (d.rescuedRna?.length) rows.push([t("sess.f.keptOn"), `${d.rescuedRna.length} — <code>${esc(d.rescuedRna.slice(0, 12).join(", "))}${d.rescuedRna.length > 12 ? " …" : ""}</code>`]);
    if (i.file) rows.push([t("rna.file"), `<code>${esc(i.file)}</code>`]);
    if (i.column) rows.push([t("rna.valCol"), esc(i.column)]);
    if (i.thr != null) rows.push([t("rna.thr"), `${esc(String(i.thr))}${i.log ? ` · ${esc(t("sess.f.wasLog"))}` : ""}`]);
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows.map(([k, v]) => `<tr><td class="sess-f">${esc(k)}</td><td>${v}</td></tr>`).join("")}</tbody></table></div>`;
  }
  if (it.id === "edits") {
    const rows = d.ops.map((op) => `<tr><td><code>${esc(op.op)}</code></td><td>${esc(op.summary)}</td></tr>`).join("");
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>`;
  }
  if (it.id === "measured") {
    const rows = d.items.slice(0, 40).map((x) => `<tr><td>${esc(x.name)}</td><td>${fmtFlux(x.rate)}</td></tr>`).join("");
    return `<div class="sess-row"><span>Set: <b>${esc(d.userName || d.set)}</b> · ±${Math.round(d.tol * 100)} % · NGAM ${d.ngam} (${d.count})</span></div>`
      + (rows ? `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>` : "");
  }
  if (it.id === "perturbations") {
    const rows = d.items.map((p) => `<tr><td><code>${esc(p.type)}</code></td><td>${esc(p.label)}</td><td>${Math.round(p.activity * 100)} %</td></tr>`).join("");
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>`;
  }
  if (it.id === "pools") {
    return `<div class="sess-row"><span>${esc(t("pool.secTitle"))}: <b>${esc(d.mode.toUpperCase())}</b></span></div>`;
  }
  if (it.id === "dynamic") {
    const rows = d.events.map((ev) => `<tr><td>t=${ev.t} h</td><td>${esc(ev.type)}</td><td>${esc(ev.label)}${ev.conc != null ? ` (${ev.conc} mM)` : ""}</td></tr>`).join("");
    return `<div class="sess-row"><span>Mode: <b>${esc(d.mode)}</b> · ${d.hours} h · ${d.biomass} gDW/L · ${d.pool} µmol/gDW${d.res !== "std" ? " · " + esc(t("dynRes." + d.res)) : ""}</span></div>`
      + (rows ? `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>` : "");
  }
  if (it.id === "scenarios") {
    const rows = d.list.map((sc) => {
      const scObj = (opts.sameScens || []).find((x) => x.name === sc.name);
      const impTag = scObj && opts.importedIds?.has(scObj.id) ? `<span class="sess-imp-tag">${esc(t("sess.importedTag"))}</span>` : "";
      const btn = scObj ? `<td><button type="button" class="link" data-sinspect="${scObj.id}">${esc(t("sess.inspectBtn"))}</button></td>` : "<td></td>";
      return `<tr><td><b>${esc(sc.name)}</b>${impTag}</td><td>${esc(sc.summary)}</td>${btn}</tr>`;
    }).join("");
    return (d.compareWith ? `<div class="sess-row"><span>${esc(t("sess.compareActive"))}: <b>${esc(d.compareWith)}</b></span></div>` : "")
      + (rows ? `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>` : "");
  }
  if (it.id === "exo") {
    const cnt = d.nRates ? t("sess.exoMeta", { m: d.nMapped, n: d.nRates }) : (d.nRows ? `${d.nRows} rows` : t("st.loaded"));
    return `<div class="sess-row"><span>${esc([d.condition, cnt, d.applied ? t("sess.appliedFba") : ""].filter(Boolean).join(" · "))}</span></div>`;
  }
  if (it.id === "mtb") {
    const cnt = d.nMatched ? t("st.matched", { n: d.nMatched }) : (d.nRows ? `${d.nRows} rows` : t("st.loaded"));
    return `<div class="sess-row"><span>${esc([d.mode, cnt, d.nUnmapped ? t("sess.unmappedN", { n: d.nUnmapped }) : ""].filter(Boolean).join(" · "))}</span></div>`;
  }
  if (it.id === "rna") {
    const out = [];
    if (d.hasBasal) {
      const bits = [d.basalFile ? `<code>${esc(d.basalFile)}</code>` : esc(d.basalName), d.basalMatched ? esc(t("st.genes", { n: d.basalMatched })) : ""].filter(Boolean);
      out.push(`<div class="sess-row"><b>${esc(t("data.rnaBasalTitle"))}</b>: ${bits.join(" · ")}</div>`);
      if (!opts.isSavedScenario) {
        out.push(RNA.kept?.text ? `<div data-tprev="basal"></div>` : `<p class="hint">${esc(t("sess.noBasalTable"))}</p>`);
      }
    }
    if (d.hasDiff) {
      const bits = [d.nGenes ? esc(t("st.genes", { n: d.nGenes })) : (d.nRows ? `${d.nRows} rows` : esc(t("st.loaded")))];
      if (d.nTfs) bits.push(esc(t("sess.tfsN", { n: d.nTfs })));
      if (d.markedTf) bits.push(`TF <b>${esc(d.markedTf)}</b>`);
      if (d.condA && d.condB) bits.push(`${esc(d.condA)} → ${esc(d.condB)}`);
      out.push(`<div class="sess-row"><b>${esc(t("data.rnaDiffTitle"))}</b>: ${bits.join(" · ")}</div>`);
      if (!opts.isSavedScenario && $("regText")?.value) out.push(`<div data-tprev="diff"></div>`);
    }
    return out.join("");
  }
  if (it.id === "prot") {
    const parts = [];
    if (d.hasDiff) parts.push(`diff: ${d.nDiff || d.nDiffRows}`);
    if (d.hasBasal) parts.push(`basal: ${d.nBasal || d.nBasalRows}`);
    if (d.hasPhospho) parts.push(`phospho: ${d.nPhospho || d.nPhosphoRows}${d.nKnownSites ? ` (${d.nKnownSites} signed)` : ""}`);
    if (d.capsApplied) {
      parts.push(d.capsMissing
        ? `⚠ ${t("prot.capsRefGone", { name: d.capsRef })}`
        : `flux caps${d.nCapped ? `: ${d.nCapped}` : ""}${d.capsRef && d.capsRef !== PROT_SELF_REF ? ` (${t("prot.capsRefScen", { name: d.capsRef })})` : ""}`);
    }
    return `<div class="sess-row"><span>${esc(parts.join(" · ") || t("st.loaded"))}</span></div>`;
  }
  if (it.id === "view") {
    const rows = d.changes.map((c) => `<tr><td>${esc(c.key)}</td><td>${esc(String(c.def))} → <b>${esc(String(c.value))}</b></td></tr>`).join("");
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>`;
  }
  return "";
}

function buildScenarioSummary(sc, meta = null) {
  if (!sc || !S.model || !S.base?.model) return null;
  const modelLabel = $("modelSelect")?.selectedOptions?.[0]?.text || S.slug;
  return summarizeSessionState({
    model: sc.ctx?.model || S.model,
    baseModel: S.base.model,
    slug: S.slug,
    modelLabel,
    captured: sc.settings || {},
    defaults: modelDefaultSpec(),
    edits: sc.ops || [],
    scenarios: S.scenarios.filter((x) => x.ctx.slug === S.slug),
    compareWith: compare?.current()?.name ?? null,
    omicsLive: {},
    meta,
  });
}

function renderScenarioDiffBody(it) {
  const d = it.diff;
  const cc = (unlim, conc) => (unlim ? "∞" : `${fmtFlux(conc)} mM`);
  if (it.id === "medium") {
    const parts = [];
    if (d.idA !== d.idB || d.nameA !== d.nameB) {
      parts.push(`<div class="sess-row"><span>${esc(d.nameA)} → <b>${esc(d.nameB)}</b></span></div>`);
    }
    const rows = [];
    for (const x of d.added) rows.push(`<tr><td><span class="diff-tag diff-add">+</span></td><td>${esc(x.name)}</td><td>${cc(x.unlimited, x.conc)}</td></tr>`);
    for (const x of d.modified) {
      const vmaxTxt = Math.abs(+x.vmax - +x.defaultVmax) > 1e-9 ? ` (Vmax ${fmtFlux(+x.defaultVmax)} → ${fmtFlux(+x.vmax)})` : "";
      rows.push(`<tr><td><span class="diff-tag diff-mod">~</span></td><td>${esc(x.name)}</td><td>${cc(x.defaultUnlimited, x.defaultConc)} → <b>${cc(x.unlimited, x.conc)}</b>${vmaxTxt}</td></tr>`);
    }
    for (const x of d.removed) rows.push(`<tr><td><span class="diff-tag diff-del">−</span></td><td>${esc(x.name)}</td><td>${esc(t("sess.removed"))}</td></tr>`);
    if (rows.length) {
      parts.push(`<div class="sess-tbl-wrap"><table class="sess-tbl"><thead><tr><th></th><th>${esc(t("sess.colItem"))}</th><th>${esc(t("sess.colDetail"))}</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`);
    }
    return parts.join("");
  }
  if (it.id === "perturbations") {
    const rows = [];
    for (const x of d.added) rows.push(`<tr><td><span class="diff-tag diff-add">+</span></td><td><code>${esc(x.type)}</code> ${esc(x.label)}</td><td>${Math.round(x.activityB * 100)} %</td></tr>`);
    for (const x of d.modified) rows.push(`<tr><td><span class="diff-tag diff-mod">~</span></td><td><code>${esc(x.type)}</code> ${esc(x.label)}</td><td>${Math.round(x.activityA * 100)} % → <b>${Math.round(x.activityB * 100)} %</b></td></tr>`);
    for (const x of d.removed) rows.push(`<tr><td><span class="diff-tag diff-del">−</span></td><td><code>${esc(x.type)}</code> ${esc(x.label)}</td><td>${Math.round(x.activityA * 100)} % → ${esc(t("sess.removed"))}</td></tr>`);
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows.join("")}</tbody></table></div>`;
  }
  if (it.id === "edits") {
    const rows = [];
    for (const op of d.added) rows.push(`<tr><td><span class="diff-tag diff-add">+</span></td><td><code>${esc(op.op)}</code></td><td>${esc(op.summary)}</td></tr>`);
    for (const op of d.removed) rows.push(`<tr><td><span class="diff-tag diff-del">−</span></td><td><code>${esc(op.op)}</code></td><td>${esc(op.summary)}</td></tr>`);
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows.join("")}</tbody></table></div>`;
  }
  if (it.id === "objective") {
    const fmt = (id, nm, mx, pf, val) => `${mx ? t("h.max") : t("h.min")} <code>${esc(id)}</code> (${esc(nm)}) · pFBA: ${pf ? "✓" : "✕"}${Number.isFinite(val) ? ` · ${fmtFlux(val)}` : ""}`;
    return `<div class="sess-row"><span>A: ${fmt(d.rxnIdA, d.rxnNameA, d.maxA, d.pfbaA, d.valA)}</span></div>`
      + `<div class="sess-row"><span>B: <b>${fmt(d.rxnIdB, d.rxnNameB, d.maxB, d.pfbaB, d.valB)}</b></span></div>`;
  }
  if (it.id === "context") {
    const f = (nm, md, r) => `${esc(nm || t("sess.atDefault"))}${nm ? ` (${esc(t("ctx.mode." + md))}${r?.length ? `, +${r.length} kept` : ""})` : ""}`;
    return `<div class="sess-row"><span>${f(d.nameA, d.modeA, d.rescuedA)} → <b>${f(d.nameB, d.modeB, d.rescuedB)}</b></span></div>`;
  }
  if (it.id === "measured") {
    const parts = [`<div class="sess-row"><span>${esc(d.setA)} (±${Math.round(d.tolA * 100)} %, NGAM ${d.ngamA}) → <b>${esc(d.setB)}</b> (±${Math.round(d.tolB * 100)} %, NGAM ${d.ngamB})</span></div>`];
    const rows = [];
    for (const x of d.added) rows.push(`<tr><td><span class="diff-tag diff-add">+</span></td><td>${esc(x.name)}</td><td>${fmtFlux(x.rate)}</td></tr>`);
    for (const x of d.modified) rows.push(`<tr><td><span class="diff-tag diff-mod">~</span></td><td>${esc(x.name)}</td><td>${fmtFlux(x.rateA)} → <b>${fmtFlux(x.rateB)}</b></td></tr>`);
    for (const x of d.removed) rows.push(`<tr><td><span class="diff-tag diff-del">−</span></td><td>${esc(x.name)}</td><td>${esc(t("sess.removed"))}</td></tr>`);
    if (rows.length) parts.push(`<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows.join("")}</tbody></table></div>`);
    return parts.join("");
  }
  if (it.id === "pools") {
    return `<div class="sess-row"><span>${esc(d.modeA.toUpperCase())} → <b>${esc(d.modeB.toUpperCase())}</b></span></div>`;
  }
  if (it.id === "dynamic") {
    return `<div class="sess-row"><span>${esc(d.modeA)} (${d.hoursA} h, ${d.eventsCountA} ev) → <b>${esc(d.modeB)}</b> (${d.hoursB} h, ${d.eventsCountB} ev)${d.resA !== d.resB ? " · " + esc(t("dynRes." + d.resA)) + " → " + esc(t("dynRes." + d.resB)) : ""}</span></div>`;
  }
  if (it.id === "omics") {
    const tag = (st) => st === "added" ? `<span class="diff-tag diff-add">+</span>` : st === "removed" ? `<span class="diff-tag diff-del">−</span>` : `<span class="diff-tag diff-mod">~</span>`;
    const rows = d.entries.map((e) => `<tr><td>${tag(e.status)}</td><td><b>${esc(t("sess.cat." + e.key))}</b></td><td>${esc(e.detailA)} → <b>${esc(e.detailB)}</b></td></tr>`).join("");
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>`;
  }
  if (it.id === "view") {
    const rows = d.changes.map((c) => `<tr><td>${esc(c.key)}</td><td>${esc(String(c.valA))} → <b>${esc(String(c.valB))}</b></td></tr>`).join("");
    return `<div class="sess-tbl-wrap"><table class="sess-tbl"><tbody>${rows}</tbody></table></div>`;
  }
  return "";
}

let sessOnClose = null;
let sessCloseBound = false;

function openSessionSummary(meta = null) {
  const curSum = buildSessionSummary(meta);
  if (!curSum) return;
  const dlg = $("sessionSummaryDialog"), body = $("sessBody");
  $("sessTitle").textContent = meta?.isImport ? t("sess.titleImport") : t("sess.titleCurrent");
  sessOnClose = typeof meta?.onClose === "function" ? meta.onClose : null;
  if ($("sessDone")) $("sessDone").textContent = sessOnClose ? t("sess.startWalkthrough") : t("sess.close");
  if (!sessCloseBound && dlg) {
    sessCloseBound = true;
    dlg.addEventListener("close", () => {
      const fn = sessOnClose;
      sessOnClose = null;
      if (fn) fn();
    });
  }

  const sameScens = S.scenarios.filter((sc) => sc.ctx.slug === S.slug);
  const importedIds = new Set(meta?.importedScenarioIds || []);
  const defaultA = S.compare && sameScens.some((x) => x.id === S.compare)
    ? String(S.compare)
    : (sameScens[0] ? String(sameScens[0].id) : "__current__");
  const state = { tab: "inspect", selected: "__current__", diffA: defaultA, diffB: "__current__" };

  const resolveEntry = (key) => {
    if (key === "__current__") {
      const f = frame();
      return {
        label: t("sess.currentActive"),
        captured: capture(),
        edits: S.edits,
        objectiveVal: f?.status === "optimal" ? f.objective : null,
      };
    }
    const sc = sameScens.find((x) => String(x.id) === String(key));
    if (!sc) return resolveEntry("__current__");
    const f = sc.result?.frames?.[sc.result.frames.length - 1];
    return {
      label: sc.name,
      captured: sc.settings || {},
      edits: sc.ops || [],
      objectiveVal: f?.status === "optimal" ? f.objective : null,
    };
  };

  const renderBody = () => {
    const activeSc = state.selected === "__current__" ? null : sameScens.find((x) => String(x.id) === String(state.selected)) || null;
    const sum = activeSc ? buildScenarioSummary(activeSc, meta) : curSum;
    const diffRes = state.tab === "diff" && sameScens.length ? (() => {
      const a = resolveEntry(state.diffA), b = resolveEntry(state.diffB);
      return diffScenarios({
        model: S.model, baseModel: S.base.model,
        labelA: a.label, capturedA: a.captured, editsA: a.edits, objectiveValA: a.objectiveVal,
        labelB: b.label, capturedB: b.captured, editsB: b.edits, objectiveValB: b.objectiveVal,
      });
    })() : null;

    const metaBits = [`<span><b>${esc(curSum.model.label)}</b></span>`];
    if (meta?.fileName) metaBits.push(`<span>${esc(meta.fileName)}</span>`);
    if (meta?.created) metaBits.push(`<span>${esc(meta.created.slice(0, 16).replace("T", " "))}</span>`);

    const countPills = diffRes
      ? `<span class="sess-pill mod">${esc(t("sess.nDiff", { n: diffRes.counts.different }))}</span><span class="sess-pill">${esc(t("sess.nSame", { n: diffRes.counts.identical }))}</span>`
      : `<span class="sess-pill mod">${esc(t("sess.nMod", { n: sum.counts.modified }))}</span><span class="sess-pill">${esc(t("sess.nDef", { n: sum.counts.defaults }))}</span>`;

    let html = `<div class="sess-meta">${metaBits.join("")}<div class="sess-counts">${countPills}</div></div>`;
    if (meta?.versionWarn) html += `<div class="sess-warn">${esc(meta.versionWarn)}</div>`;
    if (meta?.lost) html += `<div class="sess-warn">${esc(t("imp.lost", { n: meta.lost }))}</div>`;

    if (sameScens.length) {
      const scenOpts = (selVal) => {
        let o = `<option value="__current__"${selVal === "__current__" ? " selected" : ""}>${esc(t("sess.currentActive"))}</option>`;
        for (const sc of sameScens) {
          const v = String(sc.id);
          const marks = [];
          if (S.compare === sc.id) marks.push("★");
          if (importedIds.has(sc.id)) marks.push(t("sess.importedTag"));
          const suffix = marks.length ? ` (${marks.join(" · ")})` : "";
          o += `<option value="${esc(v)}"${selVal === v ? " selected" : ""}>${esc(sc.name + suffix)}</option>`;
        }
        return o;
      };
      html += `<div class="sess-scen-bar"><div class="sess-tabs">`
        + `<button type="button" class="sess-tab${state.tab === "inspect" ? " on" : ""}" data-stab="inspect">${esc(t("sess.tabInspect"))}</button>`
        + `<button type="button" class="sess-tab${state.tab === "diff" ? " on" : ""}" data-stab="diff">${esc(t("sess.tabDiff"))}</button>`
        + `</div>`;
      if (state.tab === "inspect") {
        html += `<div class="sess-diff-pick"><label for="sessScenSel" class="hint">${esc(t("sess.scenLabel"))}</label>`
          + `<select id="sessScenSel">${scenOpts(state.selected)}</select>`
          + (activeSc ? `<button type="button" class="link" id="sessLoadScen">↺ ${esc(t("sess.loadScenBtn"))}</button>` : "")
          + `</div>`;
      } else {
        html += `<div class="sess-diff-pick">`
          + `<span class="hint">${esc(t("sess.diffFrom"))}</span><select id="sessDiffA">${scenOpts(state.diffA)}</select>`
          + `<button type="button" class="icon" id="sessDiffSwap" title="${esc(t("sess.diffSwap"))}">⇄</button>`
          + `<span class="hint">${esc(t("sess.diffTo"))}</span><select id="sessDiffB">${scenOpts(state.diffB)}</select>`
          + `</div>`;
      }
      html += `</div>`;
    }

    if (diffRes) {
      const diffs = diffRes.items.filter((x) => x.changed);
      const sames = diffRes.items.filter((x) => !x.changed);
      if (!diffs.length) {
        html += `<p class="hint">${esc(t("sess.diffIdenticalAll"))}</p>`;
      } else {
        diffs.forEach((it, i) => {
          html += `<details class="sess-sec"${i < 3 ? " open" : ""}><summary><span>${esc(t("sess.cat." + it.id))}</span><span class="sess-s-badge">${esc(t("sess.modifiedTag"))}</span></summary>`
            + `<div class="sess-sec-body">${renderScenarioDiffBody(it)}</div></details>`;
        });
      }
      if (sames.length) {
        const sameList = sames.map((it) => `<div><b>${esc(t("sess.cat." + it.id))}</b></div>`).join("");
        html += `<details class="sess-sec sess-defaults"><summary><span>${esc(t("sess.sameTitle", { n: sames.length }))}</span></summary>`
          + `<div class="sess-sec-body"><div class="sess-def-list">${sameList}</div></div></details>`;
      }
    } else {
      const changed = sum.items.filter((x) => x.changed);
      const untouched = sum.items.filter((x) => !x.changed);
      const renderOpts = { isSavedScenario: !!activeSc, sameScens, importedIds };
      if (!changed.length) {
        html += `<p class="hint">${esc(t("sess.allDefault"))}</p>`;
      } else {
        changed.forEach((it, i) => {
          const acts = [];
          if (!activeSc) {
            if (it.secId) acts.push(`<button type="button" class="link" data-sjump="${esc(it.tab || "")}|${esc(it.secId)}">${esc(t("sess.gotoSection"))}</button>`);
            if (it.dialog) acts.push(`<button type="button" class="link" data-sdlg="${esc(it.dialog)}">${esc(t("sess.reviewBtn"))}</button>`);
            if (it.id === "context" && it.diff?.id) acts.push(`<button type="button" class="link" data-sexpl="1">${esc(t("sess.exploreCtx"))}</button>`);
          }
          html += `<details class="sess-sec"${i === 0 ? " open" : ""}><summary><span>${esc(t("sess.cat." + it.id))}</span><span class="sess-s-badge">${esc(t("sess.modifiedTag"))}</span></summary>`
            + `<div class="sess-sec-body">${renderSessionItemBody(it, renderOpts)}${acts.length ? `<div class="sess-acts">${acts.join("")}</div>` : ""}</div></details>`;
        });
      }
      if (untouched.length) {
        const defList = untouched.map((it) => `<div><b>${esc(t("sess.cat." + it.id))}</b>: ${esc(t("sess.atDefault"))}</div>`).join("");
        html += `<details class="sess-sec sess-defaults"><summary><span>${esc(t("sess.defaultsTitle", { n: untouched.length }))}</span></summary>`
          + `<div class="sess-sec-body"><div class="sess-def-list">${defList}</div></div></details>`;
      }
    }

    body.innerHTML = html;
    body.querySelectorAll("[data-stab]").forEach((b) => {
      b.onclick = () => { state.tab = b.dataset.stab; renderBody(); };
    });
    const selEl = body.querySelector("#sessScenSel");
    if (selEl) selEl.onchange = () => { state.selected = selEl.value; renderBody(); };
    const loadBtn = body.querySelector("#sessLoadScen");
    if (loadBtn && activeSc) loadBtn.onclick = () => { dlg.close(); loadScenario(activeSc); };
    const diffAEl = body.querySelector("#sessDiffA"), diffBEl = body.querySelector("#sessDiffB"), swapBtn = body.querySelector("#sessDiffSwap");
    if (diffAEl) diffAEl.onchange = () => { state.diffA = diffAEl.value; renderBody(); };
    if (diffBEl) diffBEl.onchange = () => { state.diffB = diffBEl.value; renderBody(); };
    if (swapBtn) swapBtn.onclick = () => { const tmp = state.diffA; state.diffA = state.diffB; state.diffB = tmp; renderBody(); };
    body.querySelectorAll("[data-sinspect]").forEach((b) => {
      b.onclick = () => { state.tab = "inspect"; state.selected = b.dataset.sinspect; renderBody(); };
    });
    body.querySelectorAll("[data-sjump]").forEach((b) => {
      b.onclick = () => {
        const [tab, secId] = b.dataset.sjump.split("|");
        dlg.close();
        jumpToSection(tab, secId);
      };
    });
    body.querySelectorAll("[data-sdlg]").forEach((b) => {
      b.onclick = () => {
        dlg.close();
        if (b.dataset.sdlg === "exo") openExoDialog("table");
        else if (b.dataset.sdlg === "mtb") openMtbDialog();
        else if (b.dataset.sdlg === "reg") openRegDialog();
        else if (b.dataset.sdlg === "prot") openProtDialog();
      };
    });
    body.querySelectorAll("[data-sexpl]").forEach((b) => {
      b.onclick = () => { dlg.close(); jumpToSection("sim", "secContext"); openCtxExplore(); };
    });
    const mountPreviews = (sec) => {
      sec.querySelectorAll("[data-tprev]").forEach((host) => {
        if (host.firstChild) return;
        const src = host.dataset.tprev === "basal"
          ? { text: RNA.kept?.text || "", name: RNA.kept?.file || t("prev.noName") }
          : { text: $("regText")?.value || "", name: REG.fileName || t("prev.pasted") };
        if (src.text) renderTablePreview(host, src.text, { name: src.name });
      });
    };
    body.querySelectorAll("details.sess-sec").forEach((sec) => {
      sec.addEventListener("toggle", () => { if (sec.open) mountPreviews(sec); });
      if (sec.open) mountPreviews(sec);
    });
  };

  renderBody();
  dlg.showModal();
}

// ---------------------------------------------------------- panel widths ----
function bindResizers() {
  const main = document.querySelector("main"), DEF = { left: 318, right: 348 };
  let w = { ...DEF };
  try { const o = JSON.parse(localStorage.getItem("metflux.panels") || "null"); if (o && o.left > 0 && o.right > 0) w = { left: o.left, right: o.right }; } catch { /* storage unavailable */ }
  const apply = (save) => {
    // the map always keeps at least 320 px
    const room = Math.max(440, window.innerWidth - 320);
    w.left = Math.round(Math.min(Math.max(w.left, 220), 640)); w.right = Math.round(Math.min(Math.max(w.right, 240), 720));
    if (w.left + w.right > room) { const k = room / (w.left + w.right); w.left = Math.round(w.left * k); w.right = Math.round(w.right * k); }
    main.style.setProperty("--left-w", w.left + "px"); main.style.setProperty("--right-w", w.right + "px");
    if (save) try { localStorage.setItem("metflux.panels", JSON.stringify(w)); } catch { /* ignore */ }
  };
  apply(false);
  window.addEventListener("resize", () => apply(false));
  for (const [id, side, sign] of [["resLeft", "left", 1], ["resRight", "right", -1]]) {
    const h = $(id);
    h.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      h.setPointerCapture(ev.pointerId);
      const x0 = ev.clientX, w0 = w[side];
      h.classList.add("dragging"); document.body.classList.add("resizing");
      const move = (e) => { w[side] = w0 + sign * (e.clientX - x0); apply(false); };
      const up = () => { h.removeEventListener("pointermove", move); h.classList.remove("dragging"); document.body.classList.remove("resizing"); apply(true); };
      h.addEventListener("pointermove", move);
      h.addEventListener("pointerup", up, { once: true });
      h.addEventListener("pointercancel", up, { once: true });
    });
    h.addEventListener("dblclick", () => { w[side] = DEF[side]; apply(true); });
    h.addEventListener("keydown", (ev) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      ev.preventDefault();
      w[side] += sign * (ev.key === "ArrowRight" ? 16 : -16); apply(true);
    });
  }
}

// --------------------------------------------------------------------- ui ----
// ----------------------------------------------------------------- header ----
// When the three groups of the top bar do not fit (narrow window, or a language with long words), the
// right-hand buttons are reduced to their icon (full label kept as tooltip and accessible name), then the
// brand text is hidden.
const HEADER_ICONS = { tourBtn: "➜", docsBtn: "§", editBtn: "✎", importBtn: "⤒", exportBtn: "⤓" };
function fitHeader() {
  const tb = $("topbar");
  // a right-aligned row that does not fit spills to the left, where scrollWidth does not see it: add up the widths
  const need = (c) => { const k = [...c.children].filter((x) => x.offsetParent !== null); return k.reduce((w, x) => w + x.offsetWidth, 0) + (parseFloat(getComputedStyle(c).columnGap) || 0) * Math.max(0, k.length - 1); };
  const over = () => [...tb.children].some((c) => c.scrollWidth > c.clientWidth || need(c) > c.clientWidth + 1);
  tb.classList.remove("compact1", "compact2", "compact3", "compact4", "compact5", "compact6");
  for (const id of Object.keys(HEADER_ICONS)) {
    const b = $(id);
    if (b.dataset.full) { b.textContent = b.dataset.full; delete b.dataset.full; b.classList.remove("iconized"); b.removeAttribute("aria-label"); }
  }
  if (isMobile() || !over()) return; // phone layout: the buttons live in the More sheet
  tb.classList.add("compact1");
  for (const [id, icon] of Object.entries(HEADER_ICONS)) {
    const b = $(id);
    b.dataset.full = b.textContent; b.setAttribute("aria-label", b.textContent); b.textContent = icon; b.classList.add("iconized");
  }
  for (const c of ["compact2", "compact3", "compact4", "compact5", "compact6"]) { if (!over()) break; tb.classList.add(c); }
}

function changeLanguage(lang) {
  setLang(lang);
  applyDom();
  fitHeader();
  if (!S.model) return;
  if (S.base) S.base._defSpec = null;
  refreshSidebarBadges();
  S.rxnTags = null;
  S.search = new SearchIndex(S.model, S.index, rxnTagIndex());
  S.scenes = {}; // region and level labels are translated
  for (const k of [...S.subScenes.keys()]) if (String(k).startsWith("c")) S.subScenes.delete(k);
  $("docsBtn").href = "docs.html?lang=" + docsLang();
  document.querySelectorAll("a[data-docs]").forEach((a) => { a.href = `docs.html?lang=${docsLang()}#${docsLang()}-${a.dataset.docs}`; });
  if (S.view.kind === "global") map.setScene(globalScene(), true);
  else if (S.view.kind === "sub" && isCascade()) map.setScene(subScene(S.view.ss), true);
  if (S.ctxData) S.ctxIndex = new ContextIndex(S.ctxData, ctxLabels);
  tplot?.render();
  design.reset(); renderTracerLib();
  renderContext(); renderMediumSel(); renderSupplies(); renderMeasured(); renderPerturb(); renderEvents(); renderObjective(); renderSecondary(); renderCrumbs(); applyFrame(); renderDetails();
  editor.render(); compare.render(); renderEditBadge();
  updateRegButton();
  if (MTB.result) mtbRender();
  if (REG.result) regRender();
  if (REG.markedTf && $("regMarkTxt")) $("regMarkTxt").textContent = t("reg.marked", { tf: REG.markedTf, n: REG.markedRxns?.size || 0 });
  if (S.statusFn) setStatus(S.statusFn, S.statusErr, S.statusKind);
  if ($("runBtn").classList.contains("running")) $("runBtn").textContent = t("h.running");
}

function bindUi() {
  attachSearch($("search"), $("searchResults"), () => S.search, onSearchPick);
  // Ad-hoc path search popover ("From X to Z") next to the search bar
  const pqFrom = $("pqFrom"), pqTo = $("pqTo"), pqFromComp = $("pqFromComp"), pqToComp = $("pqToComp");
  attachSearch(pqFrom, $("pqFromRes"), () => S.search, (it) => {
    PQ.fromBase = it.ref; PQ.fromComp = null;
    pqFrom.value = it.title;
    pqPopulateComp(pqFromComp, it.ref, null);
    PQ.element = suggestElementForBase(S.model, it.ref);
    $("pqEl").value = PQ.element;
    $("pqErr").textContent = "";
    if (PQ.toBase < 0) pqTo.focus();
  }, { filter: (it) => it.type === "met", clear: false, limit: 60 });
  attachSearch(pqTo, $("pqToRes"), () => S.search, (it) => {
    PQ.toBase = it.ref; PQ.toComp = null;
    pqTo.value = it.title;
    pqPopulateComp(pqToComp, it.ref, null);
    $("pqErr").textContent = "";
  }, { filter: (it) => it.type === "met", clear: false, limit: 60 });
  pqFrom.addEventListener("input", () => { if (!pqFrom.value.trim()) { PQ.fromBase = -1; pqPopulateComp(pqFromComp, -1); } });
  pqTo.addEventListener("input", () => { if (!pqTo.value.trim()) { PQ.toBase = -1; pqPopulateComp(pqToComp, -1); } });
  pqFromComp.onchange = () => { PQ.fromComp = pqFromComp.value || null; };
  pqToComp.onchange = () => { PQ.toComp = pqToComp.value || null; };
  $("pqBtn").onclick = (ev) => {
    ev.stopPropagation();
    if ($("pqPop").hidden) openPathPopover(); else closePathPopover();
  };
  $("pqClose").onclick = closePathPopover;
  $("pqSwap").onclick = () => {
    [PQ.fromBase, PQ.toBase] = [PQ.toBase, PQ.fromBase];
    [PQ.fromComp, PQ.toComp] = [PQ.toComp, PQ.fromComp];
    pqFrom.value = PQ.fromBase >= 0 ? (S.model.bases[PQ.fromBase]?.n || "") : "";
    pqTo.value = PQ.toBase >= 0 ? (S.model.bases[PQ.toBase]?.n || "") : "";
    pqPopulateComp(pqFromComp, PQ.fromBase, PQ.fromComp);
    pqPopulateComp(pqToComp, PQ.toBase, PQ.toComp);
  };
  const pqSubmit = () => {
    // Allow submitting if the user typed an exact metabolite name without clicking the dropdown
    if (PQ.fromBase < 0 && pqFrom.value.trim()) {
      const m = S.search?.query(pqFrom.value, 10).find((x) => x.type === "met");
      if (m) { PQ.fromBase = m.ref; pqFrom.value = m.title; }
    }
    if (PQ.toBase < 0 && pqTo.value.trim()) {
      const m = S.search?.query(pqTo.value, 10).find((x) => x.type === "met");
      if (m) { PQ.toBase = m.ref; pqTo.value = m.title; }
    }
    if (PQ.fromBase < 0 || PQ.toBase < 0) { $("pqErr").textContent = t("pq.needBoth"); return; }
    PQ.mode = $("pqMode").value;
    PQ.element = $("pqEl").value;
    PQ.noTransport = $("pqNoTrans").checked;
    PQ.allowCurrency = !!$("pqAllowCur")?.checked;
    PQ.allowDeoxy = !!$("pqAllowDeoxy")?.checked;
    PQ.allowMacro = !!$("pqAllowMacro")?.checked;
    PQ.fromComp = pqFromComp.value || null;
    PQ.toComp = pqToComp.value || null;
    PQ.avoidBases = []; PQ.avoidRxns = [];
    closePathPopover();
    runPathQuery(false);
    if (isMobile()) showSheet("right");
  };
  $("pqGo").onclick = pqSubmit;
  document.addEventListener("pointerdown", (ev) => {
    const pop = $("pqPop"), wrap = $("pqWrap");
    if (pop && !pop.hidden && wrap && !wrap.contains(ev.target)) closePathPopover();
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closePathPopover(); });
  attachSearch($("addSupply"), $("addResults"), () => S.search, (it) => addSupply(pickSupplyMet(it.ref)), { filter: (it) => it.type === "met", limit: 80 });
  attachSearch($("addPerturb"), $("perturbResults"), () => S.search, (it) => addPerturb(it.type, it.ref), { filter: (it) => it.type === "gene" || it.type === "rxn", limit: 80 });
  attachSearch($("ctxInput"), $("ctxResults"), () => S.ctxIndex, (it) => setContext(it.ref, S.context.mode), { limit: 120 });
  $("demoBtn").onclick = openDemoDialog;
  if ($("openSessionSummary")) $("openSessionSummary").onclick = () => openSessionSummary();
  if ($("sessClose")) $("sessClose").onclick = () => $("sessionSummaryDialog").close();
  if ($("sessDone")) $("sessDone").onclick = () => $("sessionSummaryDialog").close();
  if ($("sessExport")) $("sessExport").onclick = () => { $("sessionSummaryDialog").close(); openExport(); };
  $("mtbOpen").onclick = openMtbDialog;
  $("mtbOverlay").onchange = (ev) => {
    const on = ev.target.checked;
    setLayer(on ? (REG.rnaSummary && S.layer === "rna" ? "multiomics" : "mtb") : (S.layer === "multiomics" ? "rna" : "flux"));
  };
  $("mtbClear").onclick = () => mtbClear(true);
  if ($("mtbTabMatrix")) $("mtbTabMatrix").onclick = () => setMtbTab("matrix");
  if ($("mtbTabDiff")) $("mtbTabDiff").onclick = () => setMtbTab("diff");
  if ($("mtbTabAbs")) $("mtbTabAbs").onclick = () => setMtbTab("abs");
  if ($("mtbMatrixUnit")) $("mtbMatrixUnit").onchange = (ev) => {
    if ($("mtbMatrixPinWrap")) $("mtbMatrixPinWrap").hidden = ev.target.value === "rel";
  };
  $("mtbFile").onchange = (ev) => {
    const f = ev.target.files[0];
    if (f) f.text().then((x) => {
      $("mtbText").value = x;
      const det = detectMetabolomicsFormat(x);
      setMtbTab(det.mode);
      if (det.mode === "abs" && $("mtbAbsUnit")) $("mtbAbsUnit").value = det.unit;
      mtbRun();
    });
  };
  $("mtbRun").onclick = mtbRun;
  $("regOpen").onclick = openRegDialog;
  $("regShowMap").onchange = (ev) => {
    const on = ev.target.checked;
    setLayer(on ? (MTB.result && S.layer === "mtb" ? "multiomics" : "rna") : (S.layer === "multiomics" ? "mtb" : "flux"));
  };
  $("regClear").onclick = () => regClear(true);
  $("regFile").onchange = (ev) => { const f = ev.target.files[0]; if (f) f.text().then((x) => { REG.fileName = f.name; $("regText").value = x; regRun(); }); };
  $("regRun").onclick = regRun;
  if ($("protOpen")) $("protOpen").onclick = () => openProtDialog("diff");
  if ($("phosphoOpen")) $("phosphoOpen").onclick = () => openProtDialog("phospho");
  if ($("protTabDiff")) $("protTabDiff").onclick = () => setProtTab("diff");
  if ($("protTabBasal")) $("protTabBasal").onclick = () => setProtTab("basal");
  if ($("protTabPhospho")) $("protTabPhospho").onclick = () => setProtTab("phospho");
  if ($("protFile")) $("protFile").onchange = (ev) => { const f = ev.target.files[0]; if (f) f.text().then((x) => { PROT.fileNames[PROT.mode] = f.name; $("protText").value = x; protRun(); }); };
  if ($("protPspFile")) $("protPspFile").onchange = async (ev) => {
    const f = ev.target.files[0];
    if (!f || !S.model) return;
    try {
      const isGz = /\.gz$/i.test(f.name) || f.type === "application/gzip";
      const txt = isGz && typeof DecompressionStream === "function"
        ? await new Response(f.stream().pipeThrough(new DecompressionStream("gzip"))).text()
        : await f.text();
      const res = parsePhosphoSitePlus(txt, S.model, S.base?.geneInfo || null, { slug: S.slug });
      PROT.psp = res.nMetabolicSigned ? res : null;
      if ($("protPspStatus")) $("protPspStatus").textContent = res.nMetabolicSigned
        ? t("prot.pspLoaded", { n: res.nMetabolicSigned, org: res.organism || S.slug })
        : t("prot.pspNone");
      if ($("protPspClear")) $("protPspClear").hidden = !PROT.psp;
      if (PROT.texts.phospho) { protRunMode("phospho", PROT.texts.phospho); protRender(); if (REG.rnaMap) regRun(); refreshSidebarBadges(); }
    } catch (err) {
      if ($("protPspStatus")) $("protPspStatus").textContent = err?.message || String(err);
    }
  };
  if ($("protPspClear")) $("protPspClear").onclick = () => {
    PROT.psp = null;
    if ($("protPspFile")) $("protPspFile").value = "";
    if ($("protPspStatus")) $("protPspStatus").textContent = "";
    if ($("protPspClear")) $("protPspClear").hidden = true;
    if (PROT.texts.phospho) { protRunMode("phospho", PROT.texts.phospho); protRender(); if (REG.rnaMap) regRun(); refreshSidebarBadges(); }
  };
  if ($("protRun")) $("protRun").onclick = protRun;
  if ($("protDlgClear")) $("protDlgClear").onclick = () => protClear(true);
  $("exoOpen").onclick = () => openExoDialog("table");
  $("measGotoExo").onclick = () => {
    setTask("data");
    setFold($("secExo"), false);
    $("secExo")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  $("ctxGotoRna").onclick = () => {
    setTask("data");
    setFold($("secRna"), false);
    $("secRna")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  if ($("shOpen")) $("shOpen").onclick = () => openExoDialog("seahorse");
  if ($("exoTabTable")) $("exoTabTable").onclick = () => setExoTab("table");
  if ($("exoTabSeahorse")) $("exoTabSeahorse").onclick = () => setExoTab("seahorse");
  if ($("shNormUnit")) $("shNormUnit").onchange = shSyncFields;
  if ($("shAcidMode")) $("shAcidMode").onchange = shSyncFields;
  if ($("shCalc")) $("shCalc").onclick = shCalc;
  if ($("shExample")) $("shExample").onclick = shLoadExample;
  if ($("shApply")) $("shApply").onclick = () => shApply(false);
  if ($("shMerge")) $("shMerge").onclick = () => shApply(true);
  $("exoFile").onchange = (ev) => { const f = ev.target.files[0]; if (f) f.text().then((x) => { $("exoText").value = x; exoParse(); }); };
  $("exoParse").onclick = exoParse;
  $("exoCond").onchange = () => { $("exoMu").value = ""; $("exoMuSd").value = ""; $("exoFit").textContent = ""; exoRender(); };
  $("exoApply").onclick = exoApply;
  $("exoCheck").onclick = exoCheck;
  $("rnaOpen").onclick = openRnaDialog;
  $("rnaFile").onchange = (ev) => readRnaFile(ev.target.files[0]);
  if ($("poolMode")) $("poolMode").onchange = (ev) => { S.poolMode = ev.target.value; refreshSidebarBadges(); runPoolPred(); };
  document.querySelectorAll("[data-switchmode]").forEach((b) => { b.onclick = () => setMode(b.dataset.switchmode, true); });
  ["rnaIdCol", "rnaValCol", "rnaLog", "rnaThr"].forEach((id) => { $(id).onchange = rnaPreview; });
  $("rnaBuild").onclick = buildRnaContext;
  $("ctxMode").onchange = (ev) => setContext(S.context.id, ev.target.value);
  $("clearContext").onclick = () => setContext(null, S.context.mode);
  attachSearch($("objInput"), $("objResults"), () => S.search, (it) => { S.cfg.objective = it.ref; renderObjective(); renderSecondary(); changed(); }, { filter: (it) => it.type === "rxn", limit: 120 });
  window.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") { ev.preventDefault(); $("search").focus(); $("search").select(); }
    else if (ev.key === "Escape" && S.view.kind !== "global" && document.activeElement === document.body && !document.querySelector("dialog[open]")) { S.sel = null; openGlobal(); renderDetails(); }
  });
  $("modelSelect").onchange = (ev) => loadModel(ev.target.value);
  $("langSel").onchange = (ev) => changeLanguage(ev.target.value);
  $("runBtn").onclick = run;
  $("tourBtn").onclick = () => tour();
  $("navBack").onclick = () => navGo(-1); $("navFwd").onclick = () => navGo(1);
  window.addEventListener("keydown", (ev) => {
    if (ev.altKey && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) { ev.preventDefault(); navGo(ev.key === "ArrowLeft" ? -1 : 1); }
    if (ev.key === "Escape") $("ctxMenu").hidden = true;
  });
  document.addEventListener("pointerdown", (ev) => { if (!ev.target.closest("#ctxMenu")) $("ctxMenu").hidden = true; });
  $("map").addEventListener("wheel", () => { $("ctxMenu").hidden = true; }, { passive: true });
  $("designBtn").onclick = () => design.open();
  $("trLib").onchange = (ev) => { applyLibraryTracer(ev.target.value); ev.target.value = ""; };
  renderTracerLib();
  $("details").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-cof]"); if (b) { S.cofTab = b.dataset.cof; renderDetails(); }
    const cb = ev.target.closest("[data-cbel]"); if (cb) { S.cbEl = cb.dataset.cbel; renderDetails(); }
    const fx = ev.target.closest("[data-flex]"); if (fx) computeFlex(+fx.dataset.flex);
    const ly = ev.target.closest("[data-setlayer]"); if (ly) { const id = ly.dataset.setlayer; setLayer(S.layer === id ? "flux" : id); }
  });
  $("details").addEventListener("change", (ev) => { if (ev.target.matches("[data-natab]")) { S.natAb = ev.target.checked; renderDetails(); return; } if (ev.target.id === "flexFrac") S.flexFrac = +ev.target.value; if (ev.target.id === "flexCycles") S.flexCycles = ev.target.checked; });
  $("autoBtn").onclick = toggleAuto;
  renderAuto();
  $("themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
  $("lookBtn").onclick = () => openLookDialog(() => {
    if (!S.model) return;
    S.scenes = {}; // the cell backdrop carries its compartment colours
    if (S.view.kind === "global") map.setScene(globalScene(), true);
    applyFrame(); renderDetails();
  });
  $("resetAppBtn").onclick = clearAppCache;
  $("objPreset").onchange = (ev) => pickObjective(ev.target.value);
  $("secPreset").onchange = (ev) => pickSecondary(ev.target.value);
  $("secFrac").oninput = (ev) => { $("secFracVal").textContent = ev.target.value + " %"; };
  $("secFrac").onchange = (ev) => { S.secFrac = ev.target.value / 100; if (S.cfg.secondary) { S.cfg.secondary.frac = S.secFrac; changed(); } };
  $("secCurveBtn").onclick = tradeoffCurve;
  $("saveObjective").onclick = saveObjective;
  $("deleteObjective").onclick = deleteObjective;
  $("methodsBtn").onclick = () => $("methodsDialog").showModal();
  $("modeToggle").querySelectorAll("button").forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
  $("resetMedium").onclick = () => loadMedium(S.mediumId);
  if ($("mcMetSel")) $("mcMetSel").onchange = medCalcSyncMet;
  for (const id of ["mcVal", "mcUnit", "mcMw", "mcVmax", "mcKm", "mcPgCell", "mcForced"]) {
    if ($(id)) $(id).oninput = medCalcRender;
  }
  if ($("mcApply")) $("mcApply").onclick = medCalcApply;
  $("mediumSel").onchange = (ev) => loadMedium(ev.target.value);
  $("saveMedium").onclick = saveMedium;
  $("deleteMedium").onclick = deleteMedium;
  { const st = document.createElement("style"); st.textContent = CTT_CSS; document.head.appendChild(st); }
  $("ctxExploreBtn").onclick = openCtxExplore;
  for (const p of TABLE_PREVIEWS) { const d = $(p.det); if (d) d.ontoggle = renderTablePreviews; }
  // all screens share S.screening (only one runs at a time): each button stops whichever is running
  $("taskTabs").querySelectorAll("button[data-task]").forEach((b) => { b.onclick = () => setTask(b.dataset.task); });
  $("compareBadge").onclick = () => setTask("cmp");
  $("geneScreen").onclick = () => (S.screening ? (S.screening.stop = true) : geneScreen());
  $("nutScreen").onclick = () => (S.screening ? (S.screening.stop = true) : nutrientScreen());
  $("cmpNutScreen").onclick = () => (S.screening ? (S.screening.stop = true) : compareNutrientScreen());
  $("cmpGeneScreen").onclick = () => (S.screening ? (S.screening.stop = true) : compareGeneScreen());
  $("clearPerturb").onclick = () => { S.perturb = []; renderPerturb(); renderMeasured(); changed(); };
  $("measuredSel").onchange = (ev) => { loadMeasured(ev.target.value); renderObjective(); renderSecondary(); renderContext(); };
  $("resetMeasured").onclick = () => loadMeasured(S.measured.set);
  $("measTol").onchange = (ev) => { S.measured.tol = Math.min(1, Math.max(0, (+ev.target.value || 0) / 100)); renderMeasured(); changed(); };
  attachSearch($("addMeasured"), $("measuredResults"), () => S.search, (it) => addMeasured(it.ref), { filter: (it) => it.type === "met" && S.index.metsOfBase[it.ref].some((m) => S.sim.exchanges.has(m)), limit: 80 });
  attachSearch($("addEvent"), $("eventResults"), () => S.search, (it) => addMetEvent(it.ref), { filter: (it) => it.type === "met" && S.index.metsOfBase[it.ref].some((m) => S.sim.exchanges.has(m)), limit: 80 });
  $("addMediumEvent").onclick = () => { S.events.push({ type: "medium", t: newEventTime(), mediumId: "default" }); renderEvents(); changed(); };
  $("clearEvents").onclick = () => { S.events = []; renderEvents(); changed(); };
  $("dynHours").addEventListener("change", renderEvents);
  $("objSense").onchange = (ev) => { S.cfg.maximize = ev.target.value === "max"; renderObjective(); renderSecondary(); changed(); };
  $("pfba").onchange = (ev) => { S.cfg.parsimonious = ev.target.checked; renderContext(); changed(); };
  for (const id of ["dynHours", "dynBiomass", "dynPool", "dynRes"]) $(id).onchange = changed;
  $("dynRes").addEventListener("change", renderDynRes);
  $("groupSel").onchange = (ev) => {
    S.grouping = ev.target.value;
    try { localStorage.setItem("metflux.view2", S.grouping); } catch { /* ignore */ }
    if (S.view.kind === "sub") openSubsystem(S.view.ss, true, null, !!S.view.part);
    // Membrane and regulon scenes are built around one centre and do not depend on the grouping, so the
    // view stays as it is; only the root crumb is repainted, because it now leads back to a different map.
    else if (S.view.kind === "focus") renderCrumbs();
    else { S.sel = null; openGlobal(); renderDetails(); }
  };
  $("qtySel").value = S.quantity;
  $("qtySel").onchange = (ev) => {
    S.quantity = ev.target.value;
    try { localStorage.setItem("metflux.quantity", S.quantity); } catch { /* ignore */ }
    applyFrame(); renderDetails();
  };
  if ($("layerSel")) {
    $("layerSel").value = S.layer;
    $("layerSel").onchange = (ev) => setLayer(ev.target.value);
  }
  $("exportBtn").onclick = openExport;
  $("importBtn").onclick = () => { $("importFile").value = ""; $("importFile").click(); };
  $("importFile").onchange = (ev) => { const file = ev.target.files[0]; if (file) importFile(file); };
  // a change not simulated yet (Auto waiting, a run in progress, or Auto off) is simulated first: otherwise the
  // scenario would keep the new settings with the previous result
  $("saveScenario").onclick = async () => {
    if (S.stale) { await run(); if (S.stale) return; } // a newer change superseded that run
    const sc = compare.save(); if (sc) { S.shown = sc.id; compare.render(); }
  };
  compare.bindPicker();
  $("stopCompare").onclick = () => compare.setCompare(null);
  $("compareBadge").onclick = () => { S.sel = null; renderDetails(); };
  $("expAll").onclick = () => $("expList").querySelectorAll("input:not(:disabled)").forEach((x) => { x.checked = true; });
  $("expNone").onclick = () => $("expList").querySelectorAll("input").forEach((x) => { x.checked = false; });
  $("expGo").onclick = downloadResults;
  $("filterSel").onchange = (ev) => {
    S.filter = ev.target.value;
    if ((S.filter === "delta" || S.filter === "rev") && frame()?.ref) S.cmpView = "ab";
    applyFrame(); if (S.view.kind !== "list") map.fit(true, true);
  };
  $("cmpViews").addEventListener("click", (ev) => { const b = ev.target.closest("button[data-v]"); if (b) setCmpView(b.dataset.v); });
  window.addEventListener("keydown", (ev) => { // 1 / 2 / 3: condition A, condition B, A → B
    if (ev.ctrlKey || ev.metaKey || ev.altKey || $("cmpViews").hidden || document.querySelector("dialog[open]")) return;
    if (ev.target.closest?.("input, select, textarea, [contenteditable]")) return;
    const v = { 1: "a", 2: "b", 3: "ab" }[ev.key];
    if (v) { ev.preventDefault(); setCmpView(v); }
  });
  $("optInactive").onchange = (ev) => { map.options.inactive = ev.target.checked; };
  $("optBlocked").onchange = (ev) => { map.options.blocked = ev.target.checked; };
  $("optParticles").onchange = (ev) => { map.options.particles = ev.target.checked; };
  try { S.adaptive = localStorage.getItem("metflux.adaptive") === "1"; } catch { /* ignore */ }
  $("optAdaptive").checked = !!S.adaptive;
  $("optAdaptive").onchange = (ev) => {
    S.adaptive = ev.target.checked;
    try { localStorage.setItem("metflux.adaptive", S.adaptive ? "1" : "0"); } catch { /* ignore */ }
    if (S.view?.kind === "focus" && S.view.center?.type === "reroute") { runReroute(true); map.fit(true, false); }
  };
  $("fitBtn").onclick = () => map.fit(true, false);
  $("timeSlider").oninput = (ev) => { stopPlay(); S.frameIdx = +ev.target.value; applyFrame(); renderDetails(); schedulePoolPred(); };
  $("playBtn").onclick = () => { if (S.playing) stopPlay(); else { if (S.frameIdx >= S.result.frames.length - 1) S.frameIdx = 0; startPlay(); } };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { map.options.particles = false; $("optParticles").checked = false; }
}

boot();

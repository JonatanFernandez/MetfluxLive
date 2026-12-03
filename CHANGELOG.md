# Changelog

All notable changes to **MetfluxLive** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses `vMAJOR.MINOR` versioning.

---

## [1.3] - 2026-12-03

### Added
- **Seventh worked example (paired multi-omics in anaerobic *E. coli*)** (`js/ui/demos.js`): whole-transcriptome RNA-seq (`GSE195954`) and intracellular metabolomics (`ST002076`) from the same cultures (`ΔarcA ΔihfA` vs. WT) with step-by-step walkthrough across all 7 languages.
- **Bidirectional membrane / plain pathway switcher** (`index.html`, `css/app.css`, `js/app.js`): prominent floating pill (`#membBtn`) directly below the top-left breadcrumb toggles at any time between compartment/membrane view and plain pathway view; for multi-part compartment-split families (e.g. *Carnitine shuttle*), switching to plain view opens a compact dropdown listing every compartment part with the entry part highlighted first.
- **«Flux to other pathways» neighbour panel** (`js/modelindex.js`, `js/app.js`): new `ModelIndex.groupNeighbors()` computes proportional pool-balanced exchange between a pathway (or cell-view group / membrane family) and all neighbouring pathways under the active map quantity (`Carbon`, `Nitrogen`, `ATP`, `NADH`…, falling back to `Carbon` in `ΔG′m` mode) without the global top-N truncation. Neighbours are ranked by total exchange (`out + in`), annotated with direction (`→`, `←`, `⇄`), primary bridging metabolite and detailed hover breakdown, and open on click; localised across all 7 languages.
- **Live sidebar-to-map hover highlighting** (`js/ui/mapview.js`, `js/app.js`): hovering over any reaction in *Reactions with most flux*, any metabolite link, any neighbour in *Flux to other pathways* (spotlighting the exact connecting flow arc and endpoints on the cell/pathway/cascade map), or any TF chip in *Known regulators of this pathway* (spotlighting its regulated reactions on the current pathway map) highlights the corresponding elements in real time without changing selection.
- **Publication-ready vector SVG map export (`map.svg`)** (`js/export/mapsvg.js`, `js/export/results.js`, `js/ui/mapview.js`): zero-dependency `Canvas2Svg` recorder captures `MapView.renderTo()` directly as crisp, static, editable vector SVG (with gradients, organelle drawings, curved arcs, clean theme background and metadata footer; downloads directly without zipping when selected alone; localised in all 7 languages).
- **Separate visibility toggles for feasible-idle vs. KO/blocked reactions** (`index.html`, `js/ui/mapview.js`, `js/ui/mobile.js`, `js/app.js`): distinguishes reactions that are biochemically feasible yet carry zero flux in the current optimal solution (`Idle`, `#optInactive`) from reactions rendered impossible by a knockout (`pert === 0`, including gene KOs via GPR) or absent enzyme in the cell type (`KO / blocked`, `#optBlocked`, drawn with dashed red/grey edges and automatically pruning orphaned dead-end metabolites when hidden).
- **Quick-start intent cards** (`css/app.css`, `js/app.js`): compact dismissible onboarding card at the top of the initial summary offering three clear entry paths (*Explore cellular metabolism*, *Simulate a knockout, medium or tracer*, *Interpret your omics data*) plus one-click access to the 7 worked examples and interactive tour (auto-hides once a perturbation, comparison or omics dataset is active, and can be restored anytime; translated across all 7 languages).
- **Automated layout, scene & export regression test suite** (`tools/test_layouts.mjs`): Node.js suite verifying cell-layout separation and organelle-crossing invariants across all 7 GEMs, membrane/OxPhos/focus/regulon scene builders, `groupNeighbors` numerical parity (`0.00e+0`), `Canvas2Svg` XML output, and 7-language i18n completeness.

### Changed
- **Modular scene architecture** (`js/scenes/membrane.js`, `js/scenes/regulon.js`, `js/app.js`): extracted pure, dependency-injected membrane/OxPhos (`buildMembraneFamilies`, `subsystemFamily`, `buildEtcScene`, `buildMembraneScene`) and focus/regulon (`buildRegulonScene`, `buildFocusScene`) scene builders out of `js/app.js` (~890 lines removed from the main shell), keeping the zero-build ES-module architecture while making every scene generator directly unit-testable in Node.js.
- **Membrane view as universal default for organelle pathways** (`js/app.js`): every drawable pathway occupying or spanning organelles — including *Oxidative phosphorylation*'s respiratory-chain diagram (`etcScene`) and compartment-split families — now opens in membrane view by default from all entry points (cell view, pathway view, cascade and search), while keeping the plain pathway view one click away via the top-left switcher or sidebar button.
- **Two-half-plane joint membrane pathway layout** (`js/scenes/membrane.js`): redesigned `buildMembraneScene()` to place cytosolic reactions and metabolites strictly in the left half-plane and organelles cleanly stacked on the right (keeping Nucleus + ER perinuclear), pinning transporters to cytosol-facing membrane arcs, ordering intra-organelle chains via BFS, and running compartment-clamped repulsion to eliminate cytosolic/organelle and node overlaps across all multi-compartment pathways.
- **Decluttered global cell layout & organelle-avoiding flow arcs** (`js/celllayout.js`, `js/ui/mapview.js`):
  - Repositioned organelles along the inner cell periphery so the central cytosol forms one open arena instead of being bisected by the ER.
  - Added topology-guided cytosolic packing and relaxation so pathways cluster near the organelles and cytosolic neighbours they exchange with while staying clear of organelle shadows (`0` overlaps across all 7 GEMs).
  - Oriented each organelle's membrane ring(s) so its primary `Transport reactions` hub faces the central cytosol (placing mitochondrial outer and inner `Transport reactions` on the left side of the mitochondrion).
  - Added cached organelle-avoiding quadratic flow curves (`_globalCurve`), cutting unrelated-organelle crossings on Human-GEM from 32.1 % down to 0.7 %.
- **Reordered pathway & cell-group summary card** (`js/app.js`): sections now flow top-to-bottom as **Open pathway map** (with secondary *Without membranes* shortcut when applicable) → **Known regulators of this pathway** (and RNA-seq summary) → **Reactions with most flux** → **Flux flexibility** → **Flux to other pathways**.

### Fixed
- **Cell-view group membrane action & history state** (`js/app.js`): fixed `[data-act="membrane"]` when a cell-view group (`S.sel.type === "grp"`) is selected, preserved explicit plain-view (`part`) navigation across Back/Forward history, excluded massive list-only transport/exchange subsystems from membrane-view rendering, and prevented mitochondrial inner-membrane (`mem:i`) flows from treating the host mitochondrion as an obstacle in `_globalCurve`.

---

## [1.2] - 2026-11-26

### Added
- **Three-tab analysis workspace (*Simulate · Compare · Interpret*)**: reorganised the left panel into three dedicated workspaces separating single-condition setup, two-condition comparison and experimental omics interpretation.
- **DepMap-calibrated default biomass & medium**:
  - New objective **Growth without the cofactor pool** (`MFL_biomass_nocof`, appended to all 6 animal models) removing artificial catalytic-cofactor synthesis essentiality while keeping the exact same growth rate.
  - New medium **Standard + serum lipids** (`defaultSerum`) supplying carnitine, cholesterol and serum fatty acids present in 10 % FBS.
  - Together, these raise single-gene essentiality precision on 730 DepMap 26Q3 cell lines from 53 % to 72.5 % (MCC 0.33 → 0.38–0.41).
- **Conditional vulnerability screens (*Compare*)**:
  - **Conditional nutrients (auxotrophy screen)**: removes every shared medium nutrient in Condition A and Condition B to uncover acquired auxotrophies specific to B.
  - **Conditional genes (synthetic lethality screen)**: knocks out every metabolic gene in A and B to identify synthetic lethal pairs (gene×gene, gene×context and gene×medium).
- **Spent-medium exometabolomics importer & LP consistency fitter (*Interpret*)** (`js/core/exodata.js`, `js/core/fitexchange.js`):
  - Parses long-format TSV/CSV concentration time courses with biomass columns (`cells`, `protein_ug`, `protein_mg` or `gdw`) and optional `blank` rows for abiotic decay correction.
  - Computes specific uptake/secretion rates (mmol/gDW/h) and growth rate, maps metabolites via a 4-layer matcher with persistent manual overrides, solves an L1 LP consistency check against the GEM, reports respiratory quotient (CO₂/O₂), carbon closure and charge-imbalance diagnostics, and applies fitted rates directly to the simulation.
- **Intracellular metabolomics contrast & live map overlay (*Interpret*)** (`js/core/metcontrast.js`):
  - Imports wide abundance matrices (metabolites × samples) with optional `group` row or pattern splitting, automatic sample-median normalisation check, Welch *t*-tests with Benjamini–Hochberg FDR, and diagnostic energy/redox ratios valid for relative data (`ATP/AMP`, `ATP/ADP`, `LAC/PYR`, `GSH/GSSG`, `NADPH/NADP+`, `GLU/AKG`).
  - Scores substrate↑/product↓ candidate bottleneck reactions with a whole-sample permutation null test and partial reaction Δ(ΔG′) shifts, projects a live log₂FC + observability + bottleneck overlay onto the network map, and provides one-click **Test block in model** perturbations.
- **Transcription-factor (TF) regulatory inference, multi-omic RNA-seq overlay & ad-hoc regulon pathways (*Interpret*)** (`js/core/reginfer.js`, `js/ui/mapview.js`):
  - Sparse exact Univariate Linear Model (ULM, equivalent to decoupleR) scoring differential RNA-seq (`gene`, `log2FC`, optional `stat`/`t`, `padj`) against bundled signed regulons for **Human-GEM** (917 TFs, CollecTRI via OmniPath, CC BY-SA 4.0), **Mouse-GEM** (838 TFs, CollecTRI orthology), **Rat-GEM** (837 TFs, CollecTRI orthology; thinner coverage, 425 metabolic target genes), and ***E. coli* iML1515** (239 TFs, RegulonDB v14.5.1, academic licence). CollecTRI serves no further organism, so *Drosophila*, *C. elegans*, zebrafish and yeast have no signed network yet; the reasons are recorded under Limitations in the README.
  - **Simultaneous enzymatic RNA-seq map overlay** (`#regShowMap`): colours reaction diamonds by GPR-weighted enzyme `log2FC` (with bright significance border at `q < 0.05` and dashed ring for opposite-sign OR-branch isoenzyme switches), and renders median enzyme `log2FC` as pathway bubble fill or outer transcriptional ring alongside intracellular metabolomics without visual collision.
  - **Directional ad-hoc regulon pathway view & route selector**: centres the map on contiguous metabolic stretches controlled by a marked TF laid out left-to-right by BFS depth (including strongly DE zero-flux reactions), with interactive route pills (`Route 1`, `Route 2`, `Scattered`) and full Back/Forward navigation support.
  - **Multi-omic RNA-seq sidebar overview & enriched detail cards**: ranks transcriptionally shifted pathways, flags OR-branch isoenzyme switches (e.g. `LDHA ↑ / LDHB ↓`), surfaces multi-omic convergences & discrepancies (*induced enzymes on zero-flux FBA reactions*, *post-transcriptional bottlenecks*, and *concordant mRNA + FBA/metabolomics steps*), and adds clickable GPR gene chips, TF badges and pathway RNA-seq summaries to reaction, gene and pathway cards.
  - **Flux-axis concordance & permutation test**: compares TF predictions against either the on-screen A/B comparison or two independently fitted spent-medium conditions (with a joint permutation *p*-value when fluxes are experimentally fitted).
- **Bidirectional process-level TF leverage & counterfactual FBA effect sizes** (`js/core/reginfer.js`, `js/sim.js`):
  - **Level 1 (instant, 0 LPs)**: ranks transcriptionally active TFs by physical turnover coverage (`%`) and concordant mRNA-weighted directional push across **ATP**, **NADPH**, **catabolic redox (NADH/FADH₂)**, **protein synthesis (20 amino acids)**, **current objective/biomass**, or **any specific metabolite**, with automatic co-regulation overlap warnings (`≥ 50 %` shared active reactions).
  - **Bidirectional exploration**: shows compact process-profile chips on every TF card and marked regulon (**TF → processes**), and lists influencing active TFs directly inside **metabolite**, **reaction**, and **pathway** cards (**network element → TFs**, one click to highlight the regulon on the map).
  - **Level 2 (on-demand counterfactual pFBA)**: runs GPR-respecting (`AND`/`OR`) pFBA perturbations in the Web Worker (`Simulator.screenRegulators`) for the top 12 TFs and caches the resulting flux vectors so real counterfactual `% Δ` effect sizes update immediately across all processes and metabolites without artificially penalising redundant isoenzymes.
- **Comprehensive validation benchmarks** (in companion repository [MetfluxTools](https://github.com/JonatanFernandez/MetfluxTools)): added end-to-end validation suites for human CollecTRI & *E. coli* RegulonDB TF inference, conditional auxotrophy & synthetic lethality screens, DepMap 26Q3 matched RNA-seq 50-line × 4-TPM-cutoff context building, *E. coli* iML1515 100 % COBRApy equivalence across 1,503 genes, optimal tracer experiment design, real experimental exometabolomics datasets (`ST003960`, `ST001609` and 5 multi-organism panels), and 8-GEM performance & mass-balance benchmarks.
  - **Hepatic endogenous protein-turnover dilution** against human liver-slice ¹³C tracing (Grankvist et al. 2024): modelled as a closed degradation/resynthesis cycle, a turnover rate taken from the literature with nothing fitted accounts for about two thirds of the dilution-limited error. The unconstrained optimum sits three to ten times above the physiological range, so the remainder is read as isotopic non-stationarity at 24 h rather than proteolysis. Glucose and citrate, whose error has the opposite sign, do not improve at any rate -- the control that shows the fit is not absorbing flux error.
- **Internal metabolite injection lower bounds (`min`)** (`js/core/fba.js`, `js/sim.js`): supports fixed minimum endogenous input fluxes (e.g. unlabelled hepatic protein-turnover dilution in ¹³C slice tracing).
- **Six worked examples with step-by-step walkthroughs (*Examples*)** (`js/ui/demos.js`):
  - Aligned one-to-one with every analysis workflow in the documentation (with direct links to the corresponding Docs section) and each equipped with a dedicated walkthrough covering where to enter data, the required table format, and how to read results inside dialogs and on the live map:
    1. `SDHB` knockout, A→B flux comparison & conditional vulnerabilities (Cardaci et al. 2015).
    2. `[U-13C6]glucose` isotope tracing: Normoxia vs. Hypoxia paired citrate MIDs & tracer designer.
    3. HEK293 spent-medium exometabolomics rates & LP consistency fit (Dietmair et al. 2012, Table 2).
    4. HEK293 producer vs. parent intracellular metabolomics contrast, Δ(ΔG′) & live map overlay (Dietmair et al. 2012, Table S3).
    5. Custom cell-type context from HCT116 RNA-seq TPM with 57-task rescue (DepMap 26Q3).
    6. *E. coli* `ΔarcA` vs. WT differential RNA-seq TF inference & regulon highlight (Pal et al. 2020, `GSE153906`).

### Changed
- **Redesigned general walkthrough** (`js/ui/tour.js`): covers all active sections in top-to-bottom order on both desktop (31 steps) and mobile (28 steps), starting with an overview of the three main analysis tabs and alternating each input workspace with its corresponding results view (`#map`, `#details`, comparison controls, and omics overlays).
- **Documentation & localisation across all 7 languages** (`en`, `es`, `de`, `el`, `fr`, `it`, `pt`): updated `docs.html`, `docs/{de,el,fr,it,pt}.html`, `js/i18n.js`, `js/i18n/{de,el,fr,it,pt}.js`, and `README.md` (EN/ES), including attribution and licences for CollecTRI and RegulonDB.

### Fixed
- **Walkthrough spotlight over `<dialog>` modals** (`js/ui/tour.js`): mounted `.tour-shade` dynamically inside the active top-layer `dialog[open]` so walkthrough highlights and popovers render cleanly above modal dialogs instead of behind them, and automatically expand collapsible sections and table-format guides (`.rna-how`).
- **Non-destructive modal navigation & multi-omic state sync** (`js/app.js`): stepping Back/Next through example walkthroughs preserves computed tables/results inside dialogs, and `Clear` cleanly synchronises intracellular metabolomics and TF regulatory highlights.
- **Model picker left out of step by a programmatic model switch** (`js/app.js`): `loadModel()` updated the data, the state and the stored preference but never `#modelSelect`, so a worked example that changes organism loaded the right model while the picker went on naming the previous one.
- **Worked examples could run on the wrong organism** (`js/ui/demos.js`): the picker asked whether to switch organism but nothing performed the switch, since only the *E. coli* example carried a `model` action of its own; after running it, every other example replayed on *E. coli*. The runner now honours each example's declared model.
- **Worked examples inherited the reader's setup** (`js/ui/demos.js`): none of them pinned the cell-type context, and several pinned neither medium nor measured exchange rates, so their results depended on settings they never declared -- and the context is remembered per model in `localStorage`, so it carried across sessions. Each example now pins model, context, medium, measured rates, objective and perturbations, and a test enforces it.
- **Flux-direction sign handling & regulon history restoration** (`js/core/reginfer.js`, `js/app.js`): fixed `reactionToGeneEvidence` flux unwrapping for reversed reactions (`v < 0`), preserved contiguous BFS route ordering in `regulonScene`, and restored `type: "regulon"` views cleanly on Back/Forward history navigation.


---

## [1.1] - 2026-11-21

### Fixed
- Fixed bugs in two-condition scenario comparisons (`b636b66`).

---

## [1.0] - 2026-11-19

### Added
- Initial public release of **MetfluxLive**: zero-build browser application running HiGHS and RDKit in WebAssembly with no backend required.
- Eight preprocessed genome-scale metabolic models: **Human-GEM 2.1.1**, **Mouse-GEM 1.8.0**, **Rat-GEM 1.8.0**, **Zebrafish-GEM 1.6.0**, **Fruitfly-GEM 1.7.0**, **Worm-GEM 1.8.0**, **yeast-GEM 9.1.1**, and ***E. coli* iML1515**.
- Steady-state FBA/pFBA, cycle-free FVA (reaction and pathway flexibility maps), reduced costs, shadow prices, cofactor balances, phase planes, secondary objectives (epsilon-constraint Pareto curves), and dynamic mode with scheduled pulse/chase events.
- Heavy-atom isotope tracing (¹³C, ¹⁵N, ¹⁸O, ³⁴S), 40 built-in commercial tracers, Monte-Carlo mass isotopologue distributions (with natural abundance option), and automated tracer experiment design.
- 1,794 prebuilt cell-type, tissue and strain expression contexts (Human Protein Atlas 26.0 + Cellosaurus 57.0, Bgee 15.2) and local custom RNA-seq context builder with 57-task metabolic rescue.
- Interactive global layouts (cascade, cell compartments, pathways), pathway sub-maps, ΔG′m thermodynamic overlay, right-click focus menu, appearance customiser, interactive model editor, session/CSV/SVG/PNG/ZIP export, mobile touch interface, and full UI + documentation in 7 languages (`en`, `es`, `de`, `el`, `fr`, `it`, `pt`).

[1.3]: https://github.com/JonatanFernandez/MetfluxLive/compare/v1.2...v1.3
[1.2]: https://github.com/JonatanFernandez/MetfluxLive/compare/v.1.1...v1.2
[1.1]: https://github.com/JonatanFernandez/MetfluxLive/compare/v1.0...v.1.1
[1.0]: https://github.com/JonatanFernandez/MetfluxLive/releases/tag/v1.0

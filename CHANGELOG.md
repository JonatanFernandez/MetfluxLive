# Changelog

All notable changes to **MetfluxLive** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses `vMAJOR.MINOR` versioning.

---

## [Unreleased] — All 20 guided examples rewritten against their source studies

All 20 guided examples have been rewritten so that each reproduces, as faithfully as the public data allow,
the study it is based on: the same organism, strain, medium, design and data, the paper's own question, and an honest
account of where the model agrees, where it does not, and why. Every number a text quotes is computed by a script kept
in the tools repository (MetfluxTools, `tools/validation/*_demo.mjs`) and checked by `tests/test_demos.mjs`; the
`cite` field of each example (`js/ui/demos.js`) names the paper, the data sets and that script. **Examples 1–20 are all complete.**
Data provenance and checksums: `tools/DATA_SOURCES.md` §6c and §7.

### Added
- **Editorial, didactic & UX overhaul across all 20 worked examples in all 7 languages** (`js/i18n.js`, `js/i18n/{fr,de,pt,it,el}.js`, `js/ui/tour.js`, `js/ui/demos.js`, `js/ui/compare.js`, `js/app.js`):
  - Rewrote all 20 guided examples into warm, accessible, full-sentence prose with explicit causal explanations, full enzyme/protein names alongside `(GENE)` symbols on first mention, **42 compact `.tc-diag` pathway/carbon-flow diagrams**, and `📘 Background` context cards introducing consortia, databases, and analytical methods (NCI-60, DepMap/Chronos, CCLE, CPTAC, HPA, Bgee, RegulonDB, CollecTRI, GECKO, Metabolomics Workbench, NCBI GEO, TMT/HPLC/LC-MS/MS/¹³C-MFA/KFP).
  - Expanded the shared `<dfn data-g="…">` glossary by **18 new plain-text entries** (`gl.{mu,flux,moma,dfba,infeasible,epistasis,gapfill,shunt,diauxic,mm,warburg,kfp,log2fc,fdr,phase12,pk,yield,rq}`, 43 terms total across all 7 languages).
  - Added **theme-aware dynamic palette color tokens** (`.tc-col` / `.tc-dot` in `js/ui/tour.js`, backed by `SCALES.delta[loadLook().delta]` and `col.*` i18n keys) so walkthrough prose and comparison arrows (`js/ui/compare.js`) always match the user's active delta color scale instead of hardcoding color names.
  - Added **`--accent-fg` WCAG AA button contrast** across all themes and accent palettes (`css/app.css`, `css/palettes.css`, `js/ui/tour.js`, `js/ui/director.js`): fixed the light-theme specificity clash where `:root[data-theme="light"] button.primary` applied a blue gradient behind `.tour-pop button.primary`'s accent text, tuned light-theme accents to ≥ 4.5:1 against both `--accent-fg` and all panel surfaces, and unified all filled primary/active buttons to use `--accent` + `--accent-fg`.
  - Added step-by-step on-screen result spotlighting (`#sumCards`, `#cmpExchanges`, `#details`, `#secEvents`, `#plotDock`) so every quoted number is directly highlighted in the interface.
  - Fixed scientific copy, metadata, and markup issues uncovered during the full editorial audit (Ex. 2 PDH/gas logic; Ex. 4 missing `valine` among the 8 `q < 0.05` metabolites; Ex. 7 `#3 ArcA` vs `#4 TorR` ranking and `puuE` role; Ex. 9 `cordero` register/limits; Ex. 13 `MAR03870` subsystem; Ex. 15/17 `data-g="pfba"` & `data-k="read"` across all 7 languages; Ex. 18 `BUTCT`/`ACACT1r`/frame time; Ex. 20 `MAR12387` Phase I/II).
- **Custom tracer builder in Tracer Design** (`js/ui/design.js`, `js/app.js` `applyCustomTracer`, `css/app.css`, `des.addCustom*`/`des.custom*` in all 7 languages): interactive **+ Add custom tracer** atom-by-atom builder inside the Tracer Design modal so non-commercial ¹³C tracers can be included in design sweeps and applied directly to the medium.
- **Walkthrough director** (`js/ui/director.js`, new; `js/app.js` `demoApi().onStep`): every change a step makes
  (tab, dialog, pathway, reaction, scenario, time frame…) is first acted out — a pointer travels to the control a user
  would use, a ring marks the click, a caption names it — and then made through the same function that control calls.
  The map camera glides into a pathway instead of jumping (`mapview.js` `zoomTowards`, `arrive`, `screenOf`), and
  long computations show the application's own progress. *Why:* steps used to swap one screen for another with no
  visible cause, and the texts described in the past tense configuration the reader never saw. The director only shows;
  it never decides: going back, or with the motion switch off or `prefers-reduced-motion`, it does nothing.
  A labelled switch («🎬 Animation on/off») replaced an icon (⏸) that read as "playing" when it meant "off".
  The pointer picks the largest node of a pathway drawn in several compartments (Human-GEM files the ER and
  peroxisomal pyrophosphatase under *Oxidative phosphorylation*, and the first node was the ER one).
  **3-phase Intention → Narrated Demonstration → Results flow** (`tour.js`, `director.js` `narrate()`, `app.js` `describeStep`):
  before moving the pointer on any step that changes the interface, a Pre-Action Intent card declares what we are about
  to inspect and lists the exact UI actions that will be configured (*Show me how ▶* or *Skip to result*); while the
  director executes them, a live top Narrator Banner stays visible and highlights each action; once finished, the Result
  card offers a **↺ Replay** button to re-watch the UI demonstration at any time (29 keys in all 7 languages).
- **Exact result cache for the worked examples** (`js/core/rescache.js`, new; `js/sim.js`): every solver message is
  keyed by a 64-bit hash of (network, message); a hit returns, bit for bit, what the solver returned when the cache was
  recorded, and anything else (another model, edit, medium or bound) is solved live. Each example ships
  `data/demos/cache/<id>.mfcache`, built by walking it in a browser (`tools/build_demo_cache.mjs`). `?cache=off` solves
  everything live; `?cache=record|extend` are for the builder. *Why:* several examples took 30–250 s to open on
  Human-GEM (measured in Firefox: xenoApapDyn 253 s, dynPulse 118 s, xenoApap 105 s), and a step of `ko` froze the
  screen for 22 s.
  - **Pure-Node `.mfcache` builder** (`tools/build_demo_cache_node.mjs`): verified 100 % hash parity (0 misses) against
    Playwright-recorded caches (`ecoliAce`, `yeastBasal`, `cptacCcrcc`, `pools`) and regenerated all 8 missing/stale caches
    (`dynPulse`, `dynYeast`, `editButyrate`, `xenoApap`, `xenoApapDyn`, `ccleKeap1`, `ko`, `cordero`), so all 20 examples
    ship fresh, verified `.mfcache` files.
- **Tutorial structure** (`js/ui/tour.js`): chapters (`tour.chap.{q,setup,data,run,read,mech,beyond,design,limits,verdict}`:
  question → setup → data → run → read → mechanism → beyond → limits → verdict), typed cards
  (`<div class="tc" data-k="ctx|dec|eq|trap|pred|lab|read">`: scientific context, decision, worked equation, model
  trap, prediction, how to test it in the lab, how to read it), predictions whose answer is revealed on demand
  (`<details class="tc" data-k="pred">`), in-card buttons that show an alternative scenario without leaving the step,
  "your turn" steps (`tryIt`) where the page stays clickable, and a shared glossary (`<dfn data-g="…">` → `gl.*`,
  25 terms: FBA, pFBA, FVA, MID, NGAM, OUR, gDW, AEC, TPM, GPR, Chronos, MCC, ULM, regulon, HIF, PDK1, Pasteur effect,
  reductive carboxylation, MDF, shadow price…). *Why:* the same concepts were explained differently in each example, decisions were not
  justified, and the reader was never asked to predict before seeing.
- **In-page confirmation** (`askConfirm`, `js/app.js`, `css/app.css`): replaces the native `confirm()` when an example
  needs another model (the native dialog looked like an error and blocked the page).
- **Time-course plot for dynamic simulations** (`js/ui/timeplot.js`, committed in e337685 without a changelog entry):
  reactions, genes (their reactions by GPR) and metabolites (medium concentration, turnover or ¹³C label) against time,
  one stacked panel per unit (never two scales on one axis), colours fixed per series and checked for colour-vision
  deficiency in both themes, hover read-out, click to jump to that time, log time axis, CSV export, saved scenarios
  drawn dashed, state saved in the session; a tutorial step can open it with `plot: {series, log}`.
- **Limiting steps of the MDF** (`js/core/poolpredict.js`, `js/app.js` pool card): `solveMdf` now returns, with
  `detail`, the duals of its first LP — the shadow price of each reaction (how much of B* its ΔG′° holds down; they
  add up to 1) and of each metabolite at a bound — plus each reaction's driving force, the single-reaction outliers
  (`skipped`) and those dropped as blocking. The MDF card lists the reactions that set B* under the concentrations
  ("Limiting steps", 7 languages). Without `detail` the result is unchanged. *Why:* in one MDF solution many
  reactions sit exactly at B* (60 of 286 in example 8) and only the shadow prices say which ones limit it — the
  quantity Noor *et al.* 2014 use to name bottlenecks; the card showed only the degenerate concentrations.

- **Co-expression network propagation, for all eight models** (`js/core/coexprop.js`, `js/core/coexpr.worker.js`,
  new; `data/<slug>/coexpression.bin` for the eight models, new; `tests/test_coexpression.mjs`, new, in
  `tests/run.mjs`; map layer and "moves with" view: see the next entry). Asks of a differential RNA-seq table whether a reaction moves as part of a coordinated programme
  ("regulatory pressure") and which regulators could be driving it. Sources, chosen after checking licences:
  COXPRESdb v8.1 for yeast (8,789 samples; Obayashi *et al.*, *NAR* 2023; CC BY 4.0) and PRECISE-1K for *E. coli*
  (1,035 RNA-seq profiles; Lamoureux *et al.*, *NAR* 2023; MIT). Not used: ARCHS4 (its data licence reads both CC BY
  and non-commercial), CoCoCoNet (no data licence stated). Method: random walk with restart on the network (Cowen
  *et al.*, *Nat Rev Genet* 2017) with the gene's own value removed; permutation null for hubs, then an empirical null
  (Efron 2004), because the permutation treats genes as independent and on real data passes half the genome (example 6:
  48 % past |z| 1.96, 9 % after the empirical null; shuffled tables 4–7 % on both). Per reaction: GPR-weighted
  pressure, a version without the reaction's own genes (subunits, operon mates), and candidate regulators = curated
  regulons concentrated around the reaction (enrichment of the propagated neighbourhood, hub-corrected) read with the
  regulator's activity in the same data, ranked by the weaker of the two. Why propagation rather than a fixed list of
  neighbours (the author's question): on held-out regulon targets it scores AUROC 0.78 (yeast) and 0.88 (*E. coli*)
  against 0.73 and 0.85 for direct-neighbour voting, at a quarter of the size of a 100-neighbour list
  (`tools/DATA_SOURCES.md` §6d). Tested on two contrasts with a known regulator (MetfluxTools
  `validation/coexpression_demo.mjs`): ΔarcA vs WT (example 6's table) — the TCA operons and cytochrome *bo₃* are
  under pressure and ArcA is the first joint candidate for all four (RyhB, whose small regulon sits inside the same
  operons, leads on association alone); Gcn4 induction in yeast (GSE295279) — of the 15 reactions under most pressure,
  11 are amino-acid biosynthesis (7 of them arginine: ARG1-8), one ornithine transport (ORT1), plus TMT1
  (methylates the leucine intermediate 3-isopropylmalate), riboflavin synthase and the mitochondrial GTP/GDP carrier
  (GGC1); all 15 are direct Gcn4 targets in YEASTRACT+; and the association layer finds Gcn4 with the pathway-specific regulators
  (Arg80/81, Lys14, Bas1). Gcn4's *activity* was invisible with the yeast regulons of the time (94th); that test
  exposed the sign rule fixed below (now 4th, t = +6.1, and third joint candidate for the ARG1, HIS4, ARG3 and LYS1
  reactions after Arg80/Arg81, whose negative activity reads as arginine-repression relieved).
  *Extended to the six animal models* with COXPRESdb's unified networks (same record and licence): human
  `Hsa-u.c4-0` (245,698 samples), mouse `Mmu-u.c4-0` (239,840), rat `Rno-u.c3-1` (21,139), zebrafish `Dre-u.c3-1`
  (11,358), fly `Dme-u.c3-1` (15,610), worm `Cel-u.c3-1` (7,142). Held-out regulon targets: AUROC 0.73–0.76 for the
  vertebrates and fly, 0.66 for worm, against 0.61–0.65 for direct-neighbour voting (`tools/DATA_SOURCES.md` §6d).
  85–95 % of each animal model's GPR genes are in its network; the rest are genes COXPRESdb leaves out (rat `Pkm`,
  human `NPC1L1`…), not mapping failures. Gene names are matched with Greek letters spelled out, because the fly model
  writes `Gycα99B` where NCBI and COXPRESdb write `Gycalpha99B` (+47 fly genes). **Size, and why a binary:** as
  JSON the eight networks took 33.6 MB (8.3 MB gzipped, about what they add to a git pack or a release zip). The app
  now ships `data/<slug>/coexpression.bin` (`decodeCoexpression` in `coexprop.js`): 10.9 MB, 5.8 MB gzipped, 0.19–1.14
  MB per model over the wire. The packing is lossless — weights (z to 0.01) and diag(K) (to 1e-5) were already
  rounded in the JSON and fit 16-bit integers exactly; edges stored as per-gene counts and steps in j; the 16-bit
  values as two byte planes, which gzip 15 % better and read without byte-order handling. `tests/test_coexpression.mjs`
  §1 checks that each `.bin` decodes to its JSON value for value. Reading it in Node: 22–26 ms instead of 53–121 ms of
  JSON.parse for the animal networks (load including the in-memory network: human 135 → 104 ms, zebrafish
  185 → 146 ms). The readable JSON moved, untouched, to MetfluxTools (`tools/coexpression/<slug>.json`), at the
  author's request: tracked there, out of the app's repository and release zip.
- **Co-expression in the interface: map layer "Co-expression neighbourhood", the "moves with" view, its gene network and the modules**
  (`js/app.js`, `js/ui/mapview.js`, `js/core/maplayers.js` `buildCoexprLayerData`, `js/scenes/regulon.js`,
  `index.html`, `js/i18n.js` en/es). Why: the propagation above answered its questions only in a console; the
  author asked for visual support of the results on each organism. Five pieces: the first two reuse the map the reader
  already knows rather than drawing the whole network (17,000 genes is no picture); the third draws only the genes of
  one neighbourhood; the fourth and fifth cut it into named programmes:
  1. *Layer* (needs a differential RNA-seq table): each reaction coloured by the z of its co-expression neighbourhood,
     halo at reaction-level q < 0.05 (BH over the reactions), dashed ring where the reaction's own genes moved
     against their neighbourhood; pathway nodes take the median. The permutation null runs in a worker right after the
     RNA-seq analysis (3 s for *E. coli*; for human 18 s with 200 permutations, so the animal networks use 100 — the
     empirical null rescales z anyway). The reaction card adds the neighbourhood z and up to four regulators that
     could explain it (regulon concentrated around the reaction *and* active in the data), each a link to its regulon.
  2. *"Reactions that move with this one"* (reaction card) and *"Reactions in this regulator's co-expression
     neighbourhood"* (regulon card): no data needed. The seed's genes are propagated and every reaction scored by
     how much more signal its genes receive than from a random seed (hub-corrected); at most two reactions per enzyme
     so that one gene with seven reactions does not fill the list; the best 16 drawn as a focused map. For a
     regulator the list is split: its co-expressed core (known targets) and what moves with the targets without being
     in the regulon file. Checked against programmes a textbook names (tests §4): *E. coli* SDH → TCA and respiration
     (the ArcA regulon); yeast ARG1 → the arginine pathway, ORT1, HIS3, LYS20/21 (Gcn4); human and zebrafish HMGCR →
     sterol synthesis (SREBP2); mouse Cps1 → urea cycle and liver enzymes (Otc, Tat, Pah, Hpd); rat Cyp7a1 → bile acids
     (Cyp8b1, Slc27a5); worm pck-1 → gluconeogenesis and the glyoxylate shunt (fbp-1, icl-1). From SREBF2, the three
     non-targets that move most with its regulon are LSS, ACAT2 and DHCR7 — known SREBP2 targets that CollecTRI lacks:
     the view finds gaps in the regulon files. Wording throughout says "moves with", never "regulated by":
     co-expression is association.
  3. *Gene network* (inside both "moves with" lists; `coexprop.js` `geneNeighbourhood`, `forceLayout`; `css/app.css`
     `.cx-net`): the map shows reactions only, so the genes that explain a neighbourhood without having a reaction —
     regulators, transporters, lncRNAs — were invisible. Up to 50 genes: the seed genes most central to their own
     module (at most 20), then the genes the propagation reaches most (≥ 2× a random seed), half of the places kept for
     genes with a model reaction so the drawing links back to the map. Edges are the file's co-expression links among
     them, thinned to each gene's three strongest (five left a hairball around HMGCR); force-directed layout
     (Fruchterman & Reingold, *Softw Pract Exper* 21:1129, 1991), deterministic, with a single-enzyme seed pulled to the
     centre. Colour = the gene's log2FC in the user's table when one is loaded; diamonds = regulators with a regulon
     (the regulon file is now also fetched for a reaction seed, 0.1–0.5 MB, worm 2.8 MB); hover shows the gene's links
     and its reactions on the map; click opens the gene card or the regulon. A regulon too large to enrich anything
     (yeast Gcn4: 1108 targets, no outside gene reaches 2×) is drawn as its co-expressed core plus what that core
     pulls in. What it shows (tests §5): around HMGCR the sterol enzymes *and* SREBF2, INSIG1 and PCSK9; around SDH
     in ΔarcA the nuo, TCA and cyo operons as three groups, with the regulators HcaR and LldR; around the Gcn4 core a
     serine/one-carbon group (SER2, SER3, GCV1, MTD1) outside the regulon file. Layout of 50 genes: 20–60 ms.
  4. *Co-expression modules* (`data/<slug>/coexmodules.json`, new, from MetfluxTools
     `build_coexpression_modules.mjs`; `coexprop.js` `moduleScores`; module card, reaction card, RNA-seq results).
     Why: everything above starts from a seed (a reaction, a regulator); the author asked for the programmes of the
     cell itself, and for a reading of a whole experiment at a glance. Each network is cut once, offline, into Louvain
     communities (Blondel 2008) split into connected parts (Traag 2019): 129–474 modules of ≥ 10 genes covering
     98–99 % of each network, resolution chosen as the finest that keeps ≥ 95 % of the genes in modules (16 for the
     microbes, 32 for the animals). Each module is named by the model pathways and curated regulons enriched in it,
     and its hub genes. Textbook programmes come out unprompted (tests §6): *E. coli* TCA + respiration (ArcA, Cra),
     enterobactin (Fur), arginine (ArgR), flagella (FlhDC); yeast sterols (Ecm22, Hap1) and ribosome (Ifh1, Sfp1);
     human cholesterol (SREBF1/2), β-oxidation (PPARA), and a hypoxia module where glycolysis sits with BNIP3,
     EGLN3, PDK1 and ADM (HIF1A). In the app: the reaction card names the module(s) of its genes; a module card
     gives its pathways, regulators, hubs and all its genes, and a map of its reactions with the gene network;
     with an RNA-seq table, the results list the programmes that moved. That test is competitive (the module's genes
     against random genes, on normal scores of the ranks), rescaled by the empirical null over modules like the
     per-gene one, BH over modules. Ranks, not the raw statistic: with raw t values a few genes with |t| > 40 decided
     small modules, and shuffled ΔarcA tables put 2–3 % of modules at q < 0.05; with ranks, 2 of 20 shuffles had one
     module, 4.8 % past |z| 1.96. ΔarcA: 6 of 129 modules, acetate/alternative carbon (acs, actP; ArcA, CRP, PdhR),
     TCA + respiration and β-oxidation/lactate (fadBA, lldPRD) up — all ArcA-repressed — and iron uptake down.
     Against *E. coli*'s iModulons (PRECISE-1K) a median 56 % of an iModulon's genes fall in one module; iModulons are
     smaller and may overlap, so few match one module closely (`DATA_SOURCES.md` §6d). 0.58 MB gzipped for the eight.
  5. *iModulons for E. coli* (`data/ecoli-gem/imodulons.json`, new; PRECISE-1K, Lamoureux *et al.* 2023, MIT): at the
     author's request, as a second module set next to the Louvain modules, because for *E. coli* a published, curated
     decomposition of the same compendium exists (independent components, each with the authors' regulator and
     function; Sastry *et al.* 2019 for the method). 162 iModulons (published size, genes of largest weight, signs
     kept). They appear in the same three places: the reaction card (an "iModulons" row; a gene may be in several),
     the module card (with the curated regulator linked to its regulon, function, category, variance explained, genes
     with the sign of their weight) and the RNA-seq results ("iModulons that changed activity"). Scoring: `moduleScores`
     now takes signed weights (a gene weighted against the rest counts against it) and reports the activity change
     fitted on the iModulon's own genes. ΔarcA: the ArcA iModulon is the only one at q < 0.05; shuffled tables, 1 in
     20 runs (tests §7).
  Checked in Firefox (Playwright): ΔarcA table on *E. coli* (154 reactions at q < 0.05, SDH z +6.0, ArcA first
  candidate) and a synthetic sterol table on Human-GEM (HMGCR z +19, SREBF2 first), both views and back-navigation,
  the gene network's hover (links and map reactions) and click (gene card, regulon), the module chip of a reaction,
  the module list in the RNA-seq results, the module card and its map (*E. coli* and human), the iModulon rows, card
  and map (*E. coli*), no page errors; the same test in French and Greek shows the translated texts (see below).

### Changed — the examples

**1 · `ko` — First steps & *Sdhb* knockout in mouse kidney cells (Cardaci 2015).** 19 steps (rewritten as a gentle interface introduction).
- Source: Cardaci S *et al.*, *Nat Cell Biol* 17:1317–1326 (2015), doi:10.1038/ncb3233 (*Sdhb*−/− vs WT immortalized mouse
  kidney epithelial cells). Numbers: `tools/validation/cardaci_sdhb_demo.mjs` (`tools/validation/cardaci_sdhb_demo.json`).
- Rebuilt with chapters, typed cards (`ctx/dec/read/trap/lab`), predictions (`pred`), glossary `<dfn>` terms, and an
  interactive `tryIt` step (`demo.ko.summary`), removing the old numbered titles (which had two "Step 5" entries and
  jumped from 9 to 11).
- Corrected numbers against live `Mouse-GEM` (`bgee:UBERON:0004134`): `400` silenced genes (was `403`), `356` blocked
  reactions; `MFL_biomass_nocof` `0.0370 h⁻¹` vs standard biomass `0.00016 h⁻¹`; MOMA-slack + MDF pools `succinate +0.169`
  (`Block`), `fumarate −0.122` (`Mixed`), `malate −0.047` (`Mixed`, becoming `Block` once `Clybl` is closed); glucose
  uptake `−0.038 → −0.110` (`−0.132` with `MAR20111 = 0`), glutamine `−0.096 → −0.021` (`−78 %`); auditing and closing
  the `Clybl` (`MAR20111`, `0 → +0.065`) shortcut reveals `Pcx` (`MAR04143`, `0 → +0.013`); honest note on conditional
  screens (`14` essential nutrients in WT, `0` unique to *Sdhb* KO in `defaultSerum`, and double *Sdhb*+*Pcx* KO still
  growing at `0.0370 h⁻¹` in unconstrained FBA). All 41 keys translated in the 7 languages.

**2 · `trace` — Hypoxic reductive carboxylation in A549 (Metallo 2012).** 16 → 21 steps, 8 precomputed scenarios.
- Source: Metallo CM *et al.*, *Nature* 481:380–384 (2012), doi:10.1038/nature10602 — A549 in DMEM at 21 % vs 1 % O₂,
  [U-¹³C₆]glucose and [U-¹³C₅]/[5-¹³C]glutamine, one tracer per culture. Exchange rates: NCI-60 median of Jain M
  *et al.*, *Science* 336:1040–1044 (2012), doi:10.1126/science.1218595. [1,2-¹³C₂]glucose for the oxidative PPP:
  Lee WN *et al.*, *Am J Physiol* 274:E843–E851 (1998).
- Medium: DMEM **without serum lipids**. *Why:* with serum palmitate available FBA imports it, lipogenic acetyl-CoA has
  no demand, and the paper's question (where does lipogenic carbon come from?) cannot be asked.
- Hypoxia as the paper's 1 % O₂ (≈10 µM dissolved), not the former 0.5 µM, and one scenario per tracer, as in the
  experiment. The example now shows that **oxygen alone does not reproduce the paper** (PDH only falls ×5, 0 % reductive
  carboxylation) and adds the one regulatory fact FBA cannot know, HIF → PDK1 → PDH off (Fig. 3e of the paper, relieved
  by DCA), imposed as PDH = 0: reductive carboxylation then reaches ~100 % of citrate and 69 % of lipogenic carbon
  comes from glutamine (paper ~80 %).
- Corrected: the former text credited **IDH2** with reductive carboxylation; the paper (and the model) use cytosolic
  **IDH1**. The former "matches Metallo" summary listed agreements the model did not reach; the verdict table now also
  lists the misses (normoxic glutamine contribution 55 % vs 10–25 %, lower citrate in hypoxia not predicted, 1 % O₂ gas
  insufficient on its own).
- Tracer design for G6PD rewritten with its real scores: [1,2-¹³C₂]glucose on ribose-5-phosphate 114σ,
  [1-¹³C]glucose 73σ, [U-¹³C₆]glucose 6σ; explained why citrate and palmitate score high for every tracer (NADPH
  rebalancing between the two FVA extremes) and why that is weak evidence. `data/demos/design_trace_g6pd.json` rebuilt.
- Pool predictions: pyruvate ↑ upstream of the blocked PDH is presented as the testable consensus; rows such as
  kynurenine or selenide are identified as alternative-optimum noise rather than biology (the former text presented
  CMP-Neu5Ac/PAPS shifts as findings).

**3 · `exo` — Spent-medium exometabolomics, HEK293 parent vs dAb-Fc producer (Dietmair 2012).** 12 → 20 steps, 7 scenarios.
- Source: Dietmair S *et al.*, *PLoS ONE* 7:e43394 (2012), doi:10.1371/journal.pone.0043394, CC BY 4.0 — Table 2
  (exchange rates, triplicate 1.5 L bioreactors per line), Table S1 (514 pg dry mass per cell).
- The paper publishes rates, not concentrations: the time course (`data/demos/exo_dietmair2012.tsv`, 30/43/51/67 h,
  three reactors per line) is reconstructed from Table 2 so that it reproduces the published means and SDs exactly
  (MetfluxTools `validation/dietmair2012_exo.mjs`). *Why:* the former example pasted a two-point 48 h course and
  claimed it "matched" Table 2.
- Both lines are modelled (the former example had only one) and the paper's actual finding is the question: same growth
  (0.028 h⁻¹) and O₂ uptake, ~20 % less glucose and lactate in the producer.
- The measured **O₂ uptake is held out** of the fit and used to test the model: 0.245 without maintenance vs 0.335
  measured; maintenance calibrated to 0.55 mmol ATP/gDW/h gives 0.356 / 0.334. The verdict lists what exchange rates
  cannot settle (pyruvate → lactate split, NADPH sources).
- DMEM/F12 stands in for the proprietary FreeStyle 293 medium, with linoleate raised to 0.05 mM: as formulated
  (0.15 µM) the essential fatty acids cap growth at 0.0004 h⁻¹; an "as sold" scenario keeps that trap visible.
- Corrected: the former text called the result a confirmed "Warburg split (~2/3 of glucose carbon to lactate)" from
  three metabolites, and gave no cross-check.

**4 · `mtb` — Intracellular metabolomics of the same cultures (Dietmair 2012).** 13 → 16 steps.
- Source: Dietmair *et al.* 2012, Table S3 (all 52 metabolites, producer and parent, means at ~30, 43, 51, 67 h) checked
  against their Table 3 and abstract.
- Same cells, medium, rates and calibrated maintenance as example 3, whose two flux scenarios come along so the
  concentration changes are read beside the flux changes.
- Reproduced: AMP up, ATP/GTP/CTP/ADP down, UDP-glucuronate ×0.4 (q < 0.05). **Conclusion reversed:** the former
  text said the producer "pays a clear energetic cost (ATP/AMP −54 %)"; the adenylate energy charge is 0.92 vs 0.93 and
  ATP/ADP is stable, which is what the paper says ("no indication that producer cultures compensated for the reduction in
  glycolytic energy"): a smaller nucleotide economy at the same charge. Automated readouts ("energy depletion",
  "higher glutaminolysis", bottleneck candidates) are each tested and, where another measurement or the permutation
  null turns them down, said so.
- Declared: time-point means are used as replicates, so F16DP and glutamine changes go in the paper's direction but are
  not significant here.

**5 · `rna` — A cell-type model from RNA-seq: HCT116 (after Opdam 2017).** 16 steps, 4 scenarios.
- Sources: DepMap Public 26Q3 (CC BY 4.0), HCT116 = ACH-000971, RNA-seq (2,848 of 2,870 Human-GEM genes) and its
  CRISPR screen (Chronos: Dempster JM *et al.*, *Genome Biol* 22:343, 2021). Question and benchmark: Opdam S *et al.*,
  *Cell Systems* 4:318–329 (2017), doi:10.1016/j.cels.2017.01.010.
- Replaced a hand-picked 43-gene table (`RNA_TABLE`, removed from `js/ui/demos.js`). *Why:* with 43 genes almost
  nothing is switched off, yet the text claimed liver gluconeogenesis was "cleanly silenced".
- Scenarios: DepMap at 1 TPM, at 5 TPM, the catalogue's HCT 116 (HPA) and the generic model, scored against CRISPR
  (≤ −0.5): MCC 0.386 vs 0.391 generic; 1 of 16 HCT116-specific dependencies. The negative result is the lesson, with
  why it does not contradict Opdam (other algorithms, a rank metric).
- Shown on the way: rescued genes that reveal Human-GEM rule errors (cytochrome c oxidase requiring testis COX7B2;
  Na⁺/K⁺-ATPase blocked through kidney FXYD2 while ATP1A1 is pan-essential; ATP5MGL); isoforms keeping G6Pase and PEPCK
  open (G6PC3, PCK2) so only FBPase is cut; the cutoff removing MTHFR (3 TPM) at 5 TPM, −13 % growth.

**6 · `reg` — Which regulator was deleted? ΔarcA from its transcriptome (Iyer 2021).** 15 steps.
- Source corrected: the study is Iyer MS, Pal A, Srinivasan S, Somvanshi PR, Venkatesh KV, *mSystems* 6:e00001-21
  (2021), doi:10.1128/mSystems.00001-21 (PMID 33785570), not "Pal 2020". *E. coli* K-12 MG1655 Δfnr/ΔarcA/Δihf vs WT,
  anaerobic glucose M9, n = 2. Data: NCBI GEO GSE153906 raw counts. Regulons: RegulonDB v14.5.1 (Salgado H *et al.*,
  *Nucleic Acids Res* 2024).
- The whole expressed transcriptome (4,186 genes, `data/demos/reg_arca_gse153906.tsv`) replaces a 1-in-10 subsample
  (`REG_TABLE`, 419 genes, removed). *Why:* across the ten possible 1-in-10 subsamples ArcA ranks first only in 6;
  the former table happened to be a lucky one. With all genes: ArcA #1, t = −14.46, 208 targets.
- New content: regulators that rank high only because their targets are ArcA's ("shadows": GlcC, PuuR, AppY, GatR);
  RyhB as a shadow through the sdh/suc operons, which RegulonDB marks as dual-sign ArcA targets and the app's regulon
  builder then dropped (now kept apart, unscored: see *Changed — other*) (−10.5 → −1.5 when they are counted); agreement with the paper on NtrC, ArgR and MalT, stronger once
  ArcA's targets are removed; the paper's PuuR reading discussed; empirical calibration by permutation (max |t| of the
  null p95 = 7.37).
- Flux side: the de-repressed TCA genes carry no flux in anaerobic FBA (AKGDH 0, SUCDi 0, while FRD2 runs), but 70 %
  of induced and 69 % of all expressed model genes carry none, so this does not show the induced genes are unneeded;
  the slower growth is outside FBA (no protein cost; ArcA has no reaction).
- Declared deviations: medium m9glcAnaer has 0.4 % glucose (paper 0.2 %); measured rates are Castaño-Cerezo S *et al.*,
  *Microb Cell Fact* 8:54 (2009) (BW25113, anaerobic) because the paper's Table S1 is behind a bot check.

**7 · `multi` — Two omics of the same cells: ΔarcA Δihf (Iyer 2023).** 14 steps, 2 scenarios.
- Source: Iyer MS, Pal A, Venkatesh KV, *Microbiol Spectr* 11:e02101-22 (2023), doi:10.1128/spectrum.02101-22
  (PMID 36749045, PMC10100776). RNA-seq: GEO GSE195954 (WT, FA, FI, AI; n = 2); metabolomics: Metabolomics Workbench
  ST002076 (21 metabolites, µmol/gDCW, 3 biological × 2 technical replicates).
- The RNA table (`data/demos/ecoli_arcA_ihf_rnaseq.tsv`, 4,137 genes) is rebuilt with exactly the pipeline of example 6
  so single and double mutants can be compared (MetfluxTools `validation/multi_ai_demo.mjs`).
- The design's own controls are now shown, not only told: the same inference on all three double mutants
  (FA: FNR #4, ArcA #3, IHF #114; FI: IHF #2, FNR #28, ArcA #43; AI: ArcA #3, IHF #8, FNR #112) — five of six
  deletions found, FNR in FI missed.
- FliZ, GadE and TorR rank ahead of ArcA in AI and survive removing every ArcA/IHF target (dual links included); they
  appear in FI and not in FA, so they go with the loss of IHF, through no link RegulonDB lists, and FA's slower growth
  without them rules out growth rate alone. RyhB, PuuR and (6 of 8 targets) AdiY are shadows.
- What metabolomics adds: GABA ×6 while the two routes to it move oppositely (puuD +4.5 log2, gadA/gadB ≈ −5.8); only
  the metabolites decide that the putrescine route won. PuuR's role (the paper's GABA–PuuR link) cannot be separated
  from ArcA with these data, as all seven measured PuuR targets are ArcA's.
- Growth: the double mutant's −13 % glucose uptake (from the paper's text) imposed as a 0.87 knockdown of
  `EX_glc__D_e` gives −13 % growth in FBA against −37 % measured; the rest is the 23 % yield loss FBA cannot produce.
- Declared: technical replicates inflate n (real n = 3); the paper's PEP, 2-oxoglutarate and citrate are not in the
  deposited table; the double mutant's rates are only a relative change.
- Fixed: steps 6 and 7 pointed at the same output; medium and rate steps carried no numbers.

**8 · `pools` — Max-min Driving Force in aerobic *E. coli* (Noor 2014, Bennett 2009).** 8 → 12 steps, 2 scenarios.
- Sources: Noor E *et al.*, *PLoS Comput Biol* 10:e1003483 (2014), doi:10.1371/journal.pcbi.1003483 (PMC3930492) —
  the method, its shadow prices, the distributed bottleneck of glycolysis ("any reaction from fructose bisphosphate
  aldolase to phosphoglycerate mutase") and malate dehydrogenase as the limit of the TCA cycle, lifted by
  oxaloacetate below 1 µM (their Fig. 2B), channelling or a quinone acceptor. Bennett BD *et al.*, *Nat Chem Biol*
  5:593–599 (2009), doi:10.1038/nchembio.186 (PMC2754216), Table 1: absolute concentrations in glucose-fed *E. coli*
  NCM3722 (glutamate 96 mM, FBP 15 mM; lower glycolysis near equilibrium). Reversed β-oxidation as an engineered
  route: Dellomonaco C *et al.*, *Nature* 476:355–359 (2011). Numbers: MetfluxTools `validation/pools_mdf_demo.mjs`.
- Old text: B* = 1.53 over 284 reactions with 3 outliers (now 3.30, 286, 2); and ρ = 0.633 "against Bennett /
  ST002076", which came from MetfluxTools `pool_predict_validate.mjs` comparing an **anaerobic** simulation with the
  amino acids of ST002076 (example 7's ΔarcA Δihf study, µmol/gDCW) — neither Bennett nor this condition. Removed;
  the tutorial says where it came from.
- Found while rewriting: two thirds of the whole-network B* (shadow prices 0.62) is set by **β-oxidation run
  backwards** (HACD7, ACACT7r, ECOAH7, CTECOAI7): pFBA makes acyl-CoAs through the fad cycle in reverse because it is
  a few reactions shorter than acetyl-CoA carboxylase + fab, and the MDF then forces acetyl-CoA to 10 mM and CoA to
  its floor (Bennett: 0.61 and 1.4 mM). On glucose FadR represses fadA/B/E/I/J, so a second scenario,
  **"FadR regulon off (glucose)"**, sets those five genes to 0: growth −2 % (0.708 → 0.694), acetyl-CoA carboxylase
  0.055 → 1.67, B* 3.30 → **5.34** over 252 reactions, limited by GAPD and PGK (40 %), FBA and TPI (20 %), PGCD
  (20 %) and CBMKr (20 %). The tutorial presents this as the thermodynamics auditing the flux solution; carbamate
  kinase (CBMKr, ybcF instead of CarAB) is named as a second, unfixed pFBA artefact.
- Noor's findings, reproduced and qualified: glycolysis alone 8.69 kJ/mol, limited by FBA, TPI, GAPD, PGK, PGM and
  ENO with FBP at its bound (✓). The TCA cycle alone is limited by **aconitase** (9.73) with the app's cofactor
  windows, which allow NAD⁺/NADH up to 600; with Noor's ratio (10) MDH and fumarase limit (6.68), with Bennett's
  measured ratio (31) 8.15, and OAA allowed to 10 nM lifts MDH (back to 9.73). New: in the whole network OAA at 10 nM
  **lowers** B* (5.34 → 4.23) because aspartate is made from OAA, which fits Noor's channelling/quinone alternatives
  (Mqo exists in iML1515 as MDH2, ΔG′° −59 kJ/mol).
- Against Bennett: the app's own name matcher resolves 86 of 100 metabolites, 55 non-cofactors take part. Spearman ρ
  0.50 (permutation p = 0.0005) for the concentrations the card shows (centred on 0.1 mM), −0.08 for the raw LP
  solution; 0.40 / −0.12 with FadR off. 11 of 12 metabolites "forced high" are measured above the median. Misses
  are listed (2-oxoglutarate 5–7 µM vs 0.44 mM; DHAP; serine and adenine with the corrected fluxes), and the text
  says why a correlation is a weak test of the MDF. "arginine" resolves to iML1515's base named `D-arginine`, which
  is in fact `arg__L` (BiGG id, KEGG C00062 among its xrefs): a naming problem of the model, harmless here.
- Declared: cofactor windows instead of Noor's fixed ratios; ΔG′° moved one SD (≤ 10 kJ/mol) in the favourable
  direction (without it B* is 3.88); AIRC3 (PurE, estimated ΔG′° +31 kJ/mol in the direction purine synthesis
  needs) and E4PD set aside as single-reaction outliers; measured values are whole-cell, another strain.

**9 · `cordero` — Fly gut regeneration under infection (Bellec 2026).** 14 steps, 8 scenarios (replaces the former split 9 + 10).
- Source: Bellec K *et al.*, *Cell Reports* 45:116895 (2026), doi:10.1016/j.celrep.2026.116895; RNA-seq: NCBI GEO GSE253624
  (2×2 design: control vs *aub-RNAi*, sucrose vs *Pseudomonas entomophila*, n = 2 per cell, 9,115 expressed genes).
  Numbers: MetfluxTools `validation/cordero_fly_demo.mjs` (`tools/validation/cordero_fly_demo.json`).
- Honest audit of thresholded FBA: all four cells give the exact same biomass growth (0.0355 h⁻¹), while the deoxycytidine
  production objective (`MAR09296`) appears to flip (+31.1 % in control, −22.9 % in *aub-RNAi*) solely because a single
  low-expression gene, `slgA` (proline dehydrogenase, `MAR08611`), crosses the 1 TPM cutoff on n = 2 replicates (0.5 TPM
  erases the flip; 5 TPM flattens all four cells; in the continuous 2×2 RNA-seq, `slgA` is log2FC +0.19, q = 0.83).
- Continuous 2×2 RNA-seq (968 genes at q < 0.05) and unsigned TFLink/JASPAR regulons (16/89 TFs at q < 0.05; `Su(H)` #1,
  `dl`/NF-κB, `Clk`) carry the real biological signal: nucleotide synthesis (`RnrL +2.58`, `Dhod +1.62`, `r`, `r-l`),
  pyrimidine breakdown down (`pyd3 −1.88`), PPP (`Pgd +1.26`), and the regenerative cytokine `upd3 (+1.44)`.
- Fixed: step order (`ctx` before `data`), scenario #8 name shortened to ≤ 40 chars (`Deoxycytidine · aub-RNAi · P. ent.`),
  and all 30 i18n keys written in the 7 languages with the 42 obsolete `cordero`/`corderoDntp` keys removed.

**10 · `ecoliAce` — What did *E. coli* build to live on acetate? (Schmidt 2016).** 9 → 14 steps, 7 scenarios.
- Source: Schmidt A *et al.*, *Nat Biotechnol* 34:104–110 (2016), doi:10.1038/nbt.3418 (PMC4888949) — absolute
  proteome (copies per cell) of BW25113 in 22 conditions, biological triplicates; growth 0.58 h⁻¹ on glucose and
  0.30 h⁻¹ on acetate; Online Methods medium: M9 + glucose 5 g/L or sodium acetate 3.5 g/L; Mdh ≈ 92,000 copies per
  cell on acetate (the most abundant of their 41 SRM-quantified proteins); 15–30 % of protein mass in energy
  production on respiratory substrates. Protein tables as compiled by the Phillips lab (`growth_limits`
  repository), unchanged in MetfluxTools `validation/proteomics_cases/01_schmidt2016_ecoli_acetate`. Acs/AckA
  affinities and CRP–cAMP control of `acs`: Wolfe AJ, *Microbiol Mol Biol Rev* 69:12–50 (2005). Numbers: MetfluxTools
  `validation/schmidt_acetate_demo.mjs` (new).
- The session (now built by `tools/build_demo_sessions.mjs --only ecoliAce`; before, by the proteomics-case script with
  one scenario) uses Schmidt's concentrations (27.8 mM glucose, 42.7 mM acetate; 25.7 mM, the trihydrate reading,
  gives the same growth) and seven scenarios: glucose, acetate, acetate with O₂ v<sub>max</sub> 20, acetate with PFOR
  left on, ΔaceA with and without PFOR, and Acs only (AckA-Pta blocked).
- Old claim corrected: "0.306 h⁻¹, remarkably close to the measured 0.30". On acetate the model takes 13.9 of the
  24.7 mmol/gDW/h of acetate allowed and oxygen sits at its default ceiling (14.9): the growth rate is the oxygen
  default. A sweep (O₂ v<sub>max</sub> 10/15/20/≥30 → acetate 0.18/0.30/0.42/0.55, glucose 0.54/0.71/0.84/0.92) shows
  no single value fits both conditions; the tutorial reports the ratio (0.42 vs 0.52 measured) as the only honest
  comparison. Glucose is overpredicted by 22 % (0.708 vs 0.58).
- Found while rewriting: **pyruvate:flavodoxin oxidoreductase** (PFOR, `pfo`/`ydbK`, POR5), O₂-sensitive and at
  40–60 copies per cell, runs backwards in the aerobic pFBA on acetate (acetyl-CoA + CO₂ → pyruvate, 0.90) and lets
  the model bypass the glyoxylate shunt: ΔaceA keeps 0.299 h⁻¹ (−2 %) with PFOR, 0 without (real aceA mutants do not
  grow on acetate). Every aerobic scenario now switches PFOR off (`pfo` activity 0), declared in the tutorial; growth
  on acetate 0.306 → 0.300. With PFOR off, ΔaceB ΔglcB still grows (0.277) through glyoxylate carboligase and the
  glycerate pathway — presented as a prediction, not as a known artefact.
- Found: pFBA activates acetate only through AckA-Pta run backwards (14.1); the proteome shows `acs` ×6.4 and `ackA`
  ×0.46. Forcing Acs costs 30 % of the growth (ATP → AMP, adenylate kinase 12.6) — stoichiometry against affinity and
  regulation. Isozymes (EutD, TdcD, PurT) keep acetate activation alive in silico when acs, ackA and pta are removed.
- Isozymes, explained in the Acs step (new "decision" block, 7 languages) and in the example's `cite`: iML1515's GPRs
  are ACKr "ackA or purT or tdcD", PTAr "pta or eutD", so in silico Δacs ΔackA Δpta still grows at 0.300 h⁻¹ with the
  same 14.1 of acetate activated. In the cell these stand-ins do not do the job on aerobic acetate: EutD is a genuine
  phosphotransacetylase (Brinsmade & Escalante-Semerena, *J Bacteriol* 186:1890, 2004, PMC355984; shown in
  *Salmonella*), but the *eut* operon is induced only by ethanolamine with adenosyl-B12 (Sheppard & Roth, *J Bacteriol*
  176:1287, 1994, PMC205191) and *E. coli* makes B12 only from supplied cobinamide (Lawrence & Roth, *J Bacteriol*
  177:6371, 1995, PMC177486); TdcD belongs to the anaerobic, strongly catabolite-repressed *tdc* threonine pathway
  (Hesslinger C *et al.*, *Mol Microbiol* 27:477, 1998); PurT is a purine enzyme whose acetate kinase reaction is a
  second activity (Marolewski A *et al.*, *Biochemistry* 33:2531, 1994). In Schmidt's data EutD and TdcD are not
  detected and PurT falls 3.4-fold on acetate (2,290 → 678 copies per cell). Hence the decision, now stated in the
  text: the "Acs only" scenario blocks the reactions ACKr and PTAr (all routes at once); the gene knockout ΔackA Δpta
  ΔeutD gives the same 0.21 h⁻¹. The text adds that a GPR says which proteins can catalyse a reaction, not when their
  genes are on, and that any rule can be examined in Edit model without changing the model permanently. Numbers:
  section 5b of `schmidt_acetate_demo.mjs`; checked in `tests/test_demos.mjs`.
- Found: isocitrate dehydrogenase flux ×7 (0.89 → 6.51) with its protein unchanged (−0.22) while AceK, which
  phosphorylates Icd, rises ×15 — shown as post-translational control.
- Found: protein ratios are per cell; the median protein changes −0.6 log2 (ribosomal −1.2) because cells on acetate are
  smaller. Flux and protein ratios over 331 reactions: Spearman ρ = 0.13 (p = 0.02); same direction in 85 % of large
  changes, 81 % expected from the two baselines alone.
- Found: **Apply flux caps (E<sub>B</sub>/E<sub>A</sub>)** in Interpret › Proteomics, used here, caps 241 active reactions and drops
  growth on acetate from 0.30 to 0.026 h⁻¹ (0.062 if capped against the glucose fluxes). The old text recommended
  it; the new step explains why not here (per-cell ratios, equal saturation assumed, caps on the cell's own
  optimum). Note: `buildProteomicsFluxCaps` documents E<sub>B</sub>/E<sub>A</sub> "relative to reference flux refV", but the app
  passed the current scenario's fluxes and the simulator scaled the scenario's own unperturbed optimum, not
  condition A's. *Resolved later* (see "Proteomics flux ceilings: which fluxes they scale" below): the reference is now
  condition A, by default the compared scenario, so in this example the caps follow the glucose fluxes (254 reactions,
  0.062 h⁻¹); the step was updated after the audit of 2026-12-14 to give both references (254 / 0.062 against glucose,
  241 / 0.026 against the condition's own fluxes).
- Also: the case's `pckA` resolves to iML1515's `pck` only through `gene_info.json` aliases (the app passes them; a
  script must pass `gene_info.genes`). The "30 differential pool shifts, B* = 2.45" claim and the pools step were
  dropped (example 8 covers the MDF).

**11 · `yeastBasal` — Absolute proteome of a glucose-limited yeast chemostat and the Crabtree effect (Lahtvee 2017, van Hoek 1998).** 9 → 14 steps, 4 scenarios.
- Sources: Lahtvee P-J *et al.*, *Cell Syst* 4:495–504 (2017), doi:10.1016/j.cels.2017.03.003 (abstract; not in PMC) — the
  reference condition (CEN.PK113-7D, glucose-limited chemostat, D = 0.1 h⁻¹); its proteome (mg/gDCW, three replicates),
  exchange rates and total protein (0.42 g/gDW) as redistributed by GECKO (`tutorials/full_ecModel/data/proteomics.tsv`,
  `fluxData.tsv`); van Hoek P *et al.*, *Appl Environ Microbiol* 64:4226 (1998) via GECKO `vanHoek1998.tsv`; Sánchez BJ
  *et al.*, *Mol Syst Biol* 13:935 (2017); Bar-Even A *et al.*, *Biochemistry* 50:4402 (2011). Numbers: MetfluxTools
  `validation/lahtvee_yeast_demo.mjs` (new).
- Old claims corrected: the example compared batch Verduyn glucose (0.664 h⁻¹) with YNB ethanol (0.134 h⁻¹), for which
  there are no proteomics data; the table was called nmol/gDW (GECKO documents mg/gDCW; it sums to 203 mg/gDW, 48 % of
  total protein); the strain was called S288c (cells are CEN.PK113-7D; only the UniProt accessions are S288c); the
  "28 pool shifts" step was dropped.
- Now: glucose uptake set to the measured 1.1 → growth 0.090 vs 0.100 (yield 0.453 vs 0.505 g/g), O₂/CO₂ held out
  (2.58/2.91 vs 2.5/2.7); pinning all eight measured rates ±20 % gives 0.106 because the optimiser takes the top of
  every window (±5 %: 0.092). Apparent turnover k<sub>app</sub> over 270 reactions: median 1.6 s⁻¹; glycolysis 4–14 s⁻¹;
  complexes IV/III/ATP synthase 3,500/2,100/1,170 s⁻¹ are artefacts of counting a complex by its scarcest listed
  subunit (ATP synthase by F1: ~220 s⁻¹). PDC1 (1.9 mg/gDW) and ALD4 (5.2) abundant without flux. ADH1, ADH2, ENO2
  are absent from the table. Van Hoek series: with O₂ free the model never ferments (D 0.35: 0.72 h⁻¹, O₂ 19.2);
  with the measured O₂ it makes ethanol (10.8 vs 9.5) — the switch is followed, not predicted (no protein pool).
- Found: scenario names are cut to 40 characters on import, so a step naming a longer one silently showed nothing.
  `tests/test_demos.mjs` now checks every `showScenario`/`compareWith` against the session (example 10's
  "PFOR left on" scenario renamed; example 9 still has one 41-character name).

**12 · `ecoliLb` — What E. coli stops making in LB (Schmidt 2016).** 9 → 13 steps, 1 → 3 scenarios (M9 glucose; LB
Miller; LB with every amino-acid ceiling ×2 and O₂ free), strain BW25113 and PFOR off as in example 10.
- Sources: Schmidt A *et al.*, *Nat Biotechnol* 34:104–110 (2016), doi:10.1038/nbt.3418, PMC4888949 — growth
  1.90 (LB Miller) and 0.58 h⁻¹ (M9 glucose), the LB recipe (yeast extract 5 g/L, tryptone 10 g/L, NaCl 10 g/L) and the
  authors' reading that amino-acid biosynthesis and energy metabolism "constrain the possible investments in
  ribosomes"; proteome from the Phillips-lab compilation already used for example 10; Sezonov G *et al.*, *J Bacteriol*
  189:8746 (2007), abstract — LB's carbon sources are amino acids, not sugars; Scott M *et al.*, *Science* 330:1099
  (2010) for the growth laws. Numbers: MetfluxTools `validation/schmidt_lb_demo.mjs` (new).
- Old claims dropped: "70 capped reactions" and "30 pool shifts" (the session no longer applies flux caps or pools).
- Now: the model grows *slower* in LB (0.662) than on glucose (0.708), measured 1.90 vs 0.58. Twelve amino acids,
  glucose and O₂ sit at the LB preset's ceilings, which nobody measured; a sweep shows growth is whatever they say
  (amino acids ×2 with O₂ free: 1.74; ×10: 7.85), so FBA's growth rate in LB is not a test of anything. What the model
  does predict is *which* pathways LB makes unnecessary: the 125 reactions it switches off have proteins −1.63 log2
  below the per-cell baseline (+1.66, LB cells are larger), the 208 it keeps +0.03 (permutation p = 0.0005); by pathway
  ρ = 0.69 (example 10, flux vs protein: 0.13). Histidine (*hisG* 3.6 below baseline, flux 0.07 → 0), lysine vs DAP
  (*lysA* off and down, *dapA* kept in both), and the amino-acid burning the model chooses (serine deaminase 1.37,
  aspartase 1.56, D-amino-acid dehydrogenase 0.58, tryptophanase 0.80) against +5.5 to +7.2 for those enzymes.
  Exceptions shown: *ilvN* rises while BCAA synthesis is off; glycolysis keeps its share at 1/20 of the flux. Ribosomal
  proteins +0.73 above baseline: the gain FBA cannot see (no protein budget).
- Checked and dropped from the texts: two statements attributed to Sezonov 2007 (sugars below 100 µM; serine
  exhausted first) that only the paywalled full text could confirm.
- The first answer drafted for "why isn't the model faster in LB" (carbon intake capped) was wrong: LB brings more
  carbon (73 vs 63 C-mmol/gDW/h); the same O₂ ceiling binds both media (O₂ 30: glucose 0.92, LB 0.95).

**14 · `cptacCcrcc` — Kidney cancer turns respiration down (Clark 2019, Hakimi 2016).** 10 → 15 steps, 1 → 3 scenarios
(kidney; kidney with respiration and PDH capped by the proteome; PDH capped only), Plasmax, HPA kidney context.
- Sources: Clark DJ *et al.*, *Cell* 179:964–983 (2019), doi:10.1016/j.cell.2019.10.007, **PMC7331093** (the old case
  README gave PMC6881642) — 110 tumours / 84 NAT; 820 proteins changed (565 down, 255 up); glycolysis up, TCA cycle and
  OXPHOS down at the protein level and "not observed at the mRNA level". Hakimi AA *et al.*, *Cancer Cell* 29:104–116
  (2016), doi:10.1016/j.ccell.2015.12.004, PMC4809063 — 138 pairs; G6P/F6P > 2-fold up with 6PG, 3 of 4 lower-glycolysis
  metabolites down; citrate, cis-aconitate, succinate up, fumarate and malate down; GSH > 4-fold; reductive
  carboxylation suggested. Numbers: MetfluxTools `validation/clark_ccrcc_demo.mjs` (new).
- Found: the old session's two scenarios were identical (same medium, context and model), so every flux comparison
  in the example compared a state with itself. The metabolomics table is a third-party reanalysis of Hakimi's data
  (GitHub `MultiOmics-Intelligence/lsma-lab-metabolomics-kidney-cancer`), not the paper's own supplement; it agrees
  except succinate (+0.79 log2 vs "> 2-fold").
- Now: respiratory complexes fall in the protein but not the mRNA (complex I −1.59 vs −0.28, NDUFS4 −2.18 vs +0.08),
  reproducing Clark's point. Capping complexes I/III/IV and PDH at 2^(median protein change) of the kidney's flux
  (0.33/0.40/0.37/0.44, app gene knockdowns; PDH through PDHB because PDHA2 is not off in the kidney context) makes the
  model take up 18× more glucose (0.024 → 0.45) and release lactate (0.81) at unchanged growth (0.0238); capping PDH
  alone does nothing (lysine feeds the TCA cycle). IDH1 stays oxidative: the model does not need the reductive
  carboxylation Hakimi suggests. Phosphosites are read against their protein: LDHA Y10, which the old text called a
  Warburg activator, rises only with LDHA (−0.26 relative); ACACB S222 (+1.13) is the clear site-level change. The
  kidney's gluconeogenic enzymes (PCK1, FBP1, ALDOB −2 to −2.6) remind that a growth objective is not kidney
  physiology.
- The proteome table (UMich reprocessing, Welch) gives 1,058 changed proteins, not the paper's 820; both are quoted.

**16 · `dynEcoli` — E. coli glucose batch: acetate overflow, switch to acetate, and what dFBA leaves out (Varma &
Palsson 1994, Enjalbert 2015).** 8 → 13 steps, 0 → 3 scenarios (batch with Varma's ceilings; glyoxylate shunt not
induced; O₂ ceiling doubled), iML1515, W3110 label, PFOR (*pfo*) off.
- Sources: Varma A, Palsson BØ, *Appl. Environ. Microbiol.* 60:3724–3731 (1994), doi:10.1128/aem.60.10.3724-3731.1994,
  PMC201879 — abstract only (scanned article; its batch curves were not digitised): maximal O₂ 15 and glucose
  10.5 mmol/gDW/h, maintenance 7.6 mmol ATP/gDW/h and 13 mmol ATP/g biomass for W3110; acetate "secretion, accumulation
  in the culture medium, and reutilization" in aerobic batch. Enjalbert B *et al.*, *J. Bacteriol.* 197:3173–3181
  (2015), doi:10.1128/JB.00128-15, PMC4560281 — abstract (full text not distributed by PMC): after glucose exhaustion
  cells consume acetate but do not grow; glyoxylate-shunt genes are induced only after prolonged exposure. The old
  `cite` gave "BMC Microbiol. 15:23, 2015", which is an unrelated *Ustilago maydis* paper (PMID 25652096). Millard P
  *et al.*, *eLife* 10:e63661 (2021), abstract: overflow "even when oxygen is abundant". Enjalbert *et al.*,
  *Sci. Rep.* 7:42135 (2017), cited by its title only (thermodynamic control of Pta–AckA). Crown SB *et al.*,
  *Metab. Eng.* 28:151 (2015), Table S4 (already in MetfluxTools for example 2): acetate 70.7 (62.3–79.4) and O₂ 142.8
  (136.2–149.8) per 100 glucose. Numbers: MetfluxTools `validation/varma_dfba_demo.mjs` (new).
- Found: the old text called the immediate growth on acetate with the shunt on a match to Enjalbert 2015, which reports
  the opposite. Without PFOR switched off, iML1515 grows on acetate (0.17 h⁻¹) even with isocitrate lyase knocked
  out, by fixing CO₂ onto acetyl-CoA (POR5 in reverse); it is switched off as in example 12. The frame the old step 4
  showed after the shift mixed glucose and acetate uptake because of a 0.6 h Euler step (see below).
- Now: acetate per glucose 0.80 against 0.71 (0.62–0.79) by ¹³C-MFA, O₂ inside the interval; doubling the O₂ ceiling
  removes all acetate (growth 0.90 h⁻¹), and in steady state acetate starts exactly where respiration reaches the
  ceiling (glucose 6.99 mmol/gDW/h) — the model's cause, which Millard 2021 contradicts. After glucose, Pta–AckA
  reverses, the glyoxylate shunt and PEP carboxykinase carry flux, growth 0.19 h⁻¹. With *aceA* off the model consumes
  acetate only for maintenance (1.10 mmol/gDW/h) and does not grow — Enjalbert's observation before induction. The
  batch is set to end at 3.2 h, its last feasible frame; run on to 3.5 h it becomes infeasible at 3.27 h (no
  stationary phase in dFBA). Model growth on glucose (0.70 h⁻¹) is 20 % above Schmidt 2016's 0.58 h⁻¹ (example 10).
- Each scenario ends at its last feasible frame (3.2, 3.5, 2.05 h) because `compare.save()` does not keep a run whose
  last frame is infeasible; on import such scenarios were silently dropped (see Known).

**13 · `ccleKeap1`** (Nusinow *et al.*, *Cell* 2020; Li *et al.*, *Nat. Med.* 2019; DepMap RNA-seq;
`tools/validation/ccle_keap1_demo.mjs` → `.json`): replaced the two identical scenarios with 3 distinct scenarios
(`NSCLC KEAP1-WT`, `KEAP1-mut · Proteome-capped` with `capsRef = KEAP1-WT` dropping μ `0.00831 → 0.00347 h⁻¹` across
140 active caps, and `KEAP1-mut · xCT + ROS stress` tripling `G6PD`/`PGD` `0.0017 → 0.0053` and flipping glutamate to net export);
highlights post-translational `NFE2L2` (`+1.58` prot vs `+0.22` mRNA) & `KEAP1` (`−1.05` prot vs `−0.07` mRNA), #1 ULM TF `NFE2L2`
(`z = +5.75`), #1 Co-Expression Module #97 (`NQO1/TXNRD1/SRXN1/GCLM`, `z = +15.33`), and honest cohort/FDR caveats. 12 steps in 7 languages.

**15 · `dynPulse`** (synthetic *in silico* KFP `[U-¹³C₆]glucose` pulse–chase benchmark in human A-549 cells;
methodology: Yuan, Bennett & Rabinowitz *Nat. Protoc.* 2008 & Buescher *et al.* *Curr. Opin. Biotechnol.* 2015;
NCI-60 exchange benchmark: Jain *et al.* *Science* 2012; `tools/validation/dyn_pulse_demo.mjs` → `.json`): removed the
old Munger *et al.* misattribution and built 3 optimal, unrelaxed 3 h scenarios (chase at `t = 1 h`) isolating both
terms of `t₁/₂ = ln(2)·[M]/v` (`NCI-60 pool 5` vs `Same flux pool 20` vs `Unconstrained pFBA pool 5`), showing
fast glycolytic saturation (`t₁/₂(G6P) = 0.3 min`), post-chase gradient inversion (`t = 1.04 h`), and TCA `malate[m]`
overshoot (`3.8 %` at `t = 1.60 h`). 11 chaptered steps with stacked Time-Course Plot in all 7 languages.

**17 · `dynYeast`** (van Hoek *et al.* *AEM* 1998; Zampar *et al.* *Mol. Syst. Biol.* 2013; De Deken 1966;
`tools/validation/dyn_yeast_demo.mjs` → `.json`): fixed the old `t = 9.35 h` infeasibility crash before the fed-batch
pulse by moving the `+10 mM` glucose pulse to `t = 7.5 h` over `9.5 h` (`allOptimal = true`), and added two comparison
scenarios: `Sub-critical glucose (pure respiration)` (`0.00 mM` ethanol, yield `0.463 g/g` vs `0.172 g/g` Crabtree) and
`ICL1 KO · no glyoxylate shunt` (`μ = 0.000 h⁻¹` on `20.38 mM` ethanol after glucose depletion). 12 chaptered steps with
stacked Time-Course Plot in all 7 languages.

**18 · `editButyrate`** (Katz, Grajeda-Iglesias, Agranovich *et al.*, *PLOS Genetics* 19:e1010812, 2023; PMID 37347785;
`tools/validation/katz_butyrate_demo.mjs` → `.json`): replaced foreign *Clostridium* genes with 3 native *E. coli* K-12
Model Editor edits (`FACOAE40` `tesB`, `FA40ACPHi` `acpH`, reversible `BUTCT` `atoA and atoD`), silenced `pfo = 0` in all
5 scenarios (removing the pending `PFOR_reverse` exception), verified double-mutation epistasis (`fadR⁻ + atoCᶜ` μ = 0.2574 h⁻¹
vs WT / single mutants infeasible), added 2.3 h diauxic glucose→butyrate dFBA (Adapted 0.844 gDW/L vs WT 0.647 and Δ`aceA` 0.663),
and highlighted 3 model-derived mechanistic clues beyond the paper (WT LB butyrate via `FA40ACPHi`, RegulonDB `FadR → iclR(+)`
relieving `IclR ⊣ aceABK`, and post-butyrate fitness cost via `FadR → acc/fab(+)` + `ACKr/PTAr` acetate recycling). 15 steps in all 7 languages.

**19 · `xenoApap`** & **20 · `xenoApapDyn`** (Ghrayeb *et al.*, *Cell Metabolism* 36:116–129, Jan 2024; PMID 38171331;
`tools/validation/ghrayeb_apap_demo.mjs` → `.json`): audited and fixed Human-GEM's unphysiological glycine-factory bypasses
(`MAR04788/04791` `AGXT`, `MAR03849/08432` `SARDH`) and futile `SHMT2 ↔ SHMT1` loop so `APAP_GST` is genuinely glycine-limited
(`1.000` Healthy → `0.205` MASLD −79.5 % → `0.355` `SHMT2` KO +73 % / `0.401` Glycine rescue +95 %; NAC-only `0.205` +0 %),
reproduced dual `[U-¹³C₂]glycine` tracing (`serine[m] M+2` `0 % → 94.6 % → 0 %`; `APAP-GSH[c] M+2` `33.9 % → 94.8 %`) and
MOMA-slack vs. ΔMDF `mixed` pools; in Example 20 added stacked Time-Course Plot comparing Overdose (5 mM) vs. Therapeutic (0.5 mM,
dashed, `CYP2E1 = 0`), verified ATP drop (`13.72 → 8.95`, −34.8 %), glycine exhaustion (`2.00 → 0.001 mM`), and dynamic
`[U-¹³C₆]glucose` → `Acetaminophen glucuronide[c]` (`42.5 %` mean, `99.1 % M+6`). 16 + 13 chaptered steps in all 7 languages.

### Changed — other
- **Documentation: the old step-by-step recipes replaced by the worked examples** (`docs.html` en/es,
  `docs/{fr,de,pt,it,el}.html`; at the author's request). Section 15, "In-silico experiments", held 14 recipes (A–N)
  and a list of "More ideas" written before the guided examples existed. Why they went:
  - they repeated what the examples now do with published data and a walkthrough: C and L (¹³C from glucose,
    normoxia against hypoxia) → example 2; E, J and K (medium running out, labelling pulse, pulse and chase) →
    examples 15–17; M and N (adding a pathway, removing an enzyme) → example 18; A, B and I (knockouts, no glutamine)
    → example 1;
  - their numbers (growth 0.0341 h⁻¹, glucose 0.742 mmol/gDW/h… with every default) were checked by no test and
    could drift with any change of model, medium or solver, while the examples' numbers are;
  - nothing in the documentation pointed to the examples.

  What replaced them, in the 7 languages:
  - Section 15 is now "Worked examples" (anchor `#<lang>-experiments` kept, so sections 16–20 keep their numbers and
    cross-references): how to open them, what each one walks through, what they cover, and the Walkthrough button for
    the interface itself. No list of titles, since the examples still being rewritten will change it.
  - Recipe O, the pipeline for gene–nutrient dependencies and gene pairs, is the only one no example covers and the
    app links it from both screens (`data-docs="screen-nutrients"`, and example 1): moved unchanged into section 11
    after "Screening essential genes", its anchor kept, "O." dropped from the title and "the screens of section 11"
    changed to "the two screens above"; the sentence in section 11 that pointed to "experiment O" now points below.
  - The four lessons that existed only in the recipes were moved where they apply: B (a generic model keeps every
    transporter: knocking out GLUT1 leaves glucose uptake unchanged) into Limitations, replacing the stale clause
    "the app does not yet build tissue-specific models"; G and I (without glutamine the model still grows; in low
    oxygen without measured fluxes it excretes succinate where cells secrete lactate) as a new item "Capability, not
    regulation" in "What FBA can and cannot tell you"; M (automatic common-substructure mapping of acetoin) rewritten
    in section 13 so that it no longer says "in the example below". F's pitfall (maximise the export, not the
    synthesis reaction) was already in "Choosing the objective".
  - The medium section's "as in HPLM (section 15)" now gives HPLM's pantothenate (1.05 µM) instead.
  - The lead line under the title says "the worked examples" instead of "in-silico experiments to try".

  Checked in Firefox for the 7 languages: table of contents, the moved anchor, no broken internal link, no page
  errors; `test_media_objectives` (every objective documented) and `test_layouts` pass.
- **Yeast regulons: majority sign instead of "every experiment agrees"** (MetfluxTools `build_yeast_regulons.py`;
  `data/yeast-gem/regulons.json` rebuilt; `tests/test_regulons.mjs` §5). The old rule kept a YEASTRACT+ edge with
  direct binding only if every signed expression experiment agreed, which drops the best-studied edges: the dropped
  ones had a median of 4 experiments, the kept ones 1. Gcn4 kept 106 of its 1,140 direct signed targets and lost ARG1
  (37 experiments say activates, 1 represses), ARG3, HIS4, HIS3, LYS1, ARG4, ILV2, CPA2, TRP4 and ARO3; the builder's
  own check "GCN4 → ARG1, HIS4, TRP2, LYS1" printed nothing. Now the sign is the majority when ≥ 80 % of the signed
  experiments agree (975 conflicting edges resolved), and the rest are kept with sign 0 as dual (4,422; listed, not
  scored, like RegulonDB's "-+" edges in *E. coli*). Every edge of the old file is still there with the same sign;
  146 TFs (+HAC1), 984 metabolic genes (was 929; 86.1 % of Yeast-GEM), 16,579 signed + 4,422 dual edges. Effect on a
  Gcn4 induction (GSE295279): Gcn4's activity 94th → 4th (MetfluxTools `validation/coexpression_demo.json`, `yeast`
  vs `yeastPreviousRule`). Ignoring the sign altogether ranks it 1st (`yeastUnsignedRegulons`; in those data the
  targets YEASTRACT+ calls repressed rise too) but would also turn real repressors (Arg80/81 on arginine synthesis)
  into activators, so the majority rule was chosen (author's decision, 2026-12-12). Independent check: the
  co-expression network recovers the new regulons better than the old (held-out AUROC 0.761 → 0.783, `tools/DATA_SOURCES.md` §6d). The dual-edge texts
  (`gene.dual`, `reg.dualStatic`, `reg.dualInferred`, 7 languages) now read "in some conditions or experiments",
  since a yeast dual edge means split evidence rather than a documented condition. `docs.html` (en/es) and
  `docs/{fr,de,pt,it,el}.html` ("Data sources and licences" of the regulatory section) and the README summary (en/es)
  now give the new counts (146 TFs, 984 metabolic targets, 86.1 %, 16,579 signed + 4,422 dual edges) and the rule.
- Dynamic mode time grid (`js/sim.js`, new exported `timeGrid` and `TIME_RES`) and a **Time resolution** selector in
  Dynamic parameters (`#dynRes`, `index.html`; 7 keys in the 7 languages). The logarithmic grid (dense after the start
  and after each event, where label moves fastest) left steps of ~1/5 of the run at its end, so with explicit Euler a
  nutrient running out there was spread over a whole step: example 16 showed glucose and acetate taken up together
  for ~0.6 h, and on that grid glucose uptake never quite reaches zero within its 3.2 h. Evenly spaced points are now
  added to the logarithmic ones; the selector chooses how many:
  | option | even points per log point | 3.2 h batch: points · longest step · time (example 16, Firefox) |
  |---|---|---|
  | Logarithmic only | 0 (identical to the 1.4.x grid) | 30 · 41 min · 10 s |
  | **Standard** (default) | 1 | 56 · 6.4 min · not timed (served from the example's cache) |
  | Fine | 2 | 86 · 3.2 min · 48 s |
  | Very fine | 4 | 146 · 1.6 min · 110 s |
  A note under the selector gives, for the current duration and events, the number of points, the factor over the
  logarithmic grid and the longest step. Saved in sessions (`dynamic.res`; older sessions load as Standard), shown in
  the session summary and comparison, in the report export (`time_resolution`) and in the key of the unperturbed
  reference run. `tests/test_dynamic.mjs` checks the four grids (ends, event times kept, nesting, longest step).
  Stored caches of the dynamic examples 15, 17, 18 and 20 were recorded on the old grid and must be rebuilt; their
  quoted frame times may shift slightly (example 16 is already on the new grid).
- **RegulonDB dual edges kept, labelled, not scored** (`data/ecoli-gem/regulons.json`, `js/core/reginfer.js`
  `ulm`/`inferRegulatorsMultiOmic`, `js/app.js` regulator and gene cards, `docs.html` and `docs/*.html` §5 regulators;
  MetfluxTools `build_regulons.mjs`). RegulonDB v14.5.1 marks 344 links as dual (`-+`: the factor activates or
  represses the gene depending on promoter or condition); the builder used to drop them, so ArcA's best-known targets
  (*sdhCDAB*, *sucABCD*, *focA*, *oppA*: 12 links) were invisible in the app. *Decision (agreed with the author):*
  keep them with a dual label rather than drop them or guess a sign. The 328 that belong to the 239 kept regulators
  (202 to metabolic genes) are now stored with sign 0 (`meta.nDualEdges`, `nDualMetEdges`). They take no part in the
  signed ULM score: edges of weight 0 are skipped, and a gene reached only by dual edges stays out of the regression
  universe, so every score is the one the signed network gives. The inference keeps them apart (`dualGenes`,
  `dualRxns`), never among the scored, drawn or process-attributed reactions. The regulator's card names them ("10
  more target genes are dual…" for ArcA), the static regulon view counts their reactions as "both ways", and a gene's
  card marks the regulator ± with "activates or represses (dual)". Checked: MetfluxTools `reg_arca_demo.json` and
  `multi_ai_demo.json` (examples 6 and 7) rebuilt byte-identical after counting ArcA's targets from signed edges
  only; `tests/test_regulons.mjs` §9 (new) compares ArcA's score and the top 10 with and without the dual edges on a
  planted signal. Example 6's network step and the limits steps of examples 6 and 7 now say the dual links are listed
  but not scored (7 languages); 3 new interface keys (`gene.dual`, `reg.dualStatic`, `reg.dualInferred`).
- **Known model artefacts: audited across the examples, documented, left in the model** (`docs.html` and
  `docs/*.html` §7, new subsection "Known model artefacts" in the 7 languages; `tests/test_demos.mjs`; MetfluxTools
  `validation/ecoli_artifact_audit.mjs`). The three pFBA artefacts the rewritten examples met in iML1515 were handled
  only inside those examples. MetfluxTools now replays every E. coli scenario of the examples (26, in 7 sessions; the
  dynamic ones frame by frame) and flags: **PFOR backwards** (POR5 < 0, CO₂ fixed onto acetyl-CoA; example 10),
  **reversed β-oxidation** (HACDn > 0 or ACOADnf < 0, the fad cycle making acyl-CoAs; example 8; the reversed cycle
  as an engineered route: Dellomonaco C *et al.*, *Nature* 476:355, 2011) and **carbamate kinase forward** (CBMKr > 0,
  `ybcF` making carbamoyl phosphate with one ATP; CarAB, two ATP, carries nothing in any scenario). Result: of the 25
  growing scenarios, reversed β-oxidation appears in 24 (not in example 8's FadR-off one) and CBMKr forward in 22 (in
  the three LB scenarios of example 12 it is idle or runs the other way) — about 0.25 mmol/gDW/h of HACD on glucose, growth −2 % without them. PFOR runs
  backwards only in the two example 10 scenarios that keep it on to show it, and in example 18's "Adapted" scenario (`editButyrate`).
  *Decision (agreed with the author):* the bundled model is not changed, since the artefacts belong to the published
  reconstruction and anyone can check or switch them off for one analysis with a perturbation or with **Edit
  model** (bounds or gene rule, current session only). The documentation explains the three once, so the examples
  need not repeat them, and adds that a gene rule says which proteins can catalyse a reaction, not when they are made
  (example 10's isozymes). `test_demos` fails if the audit is out of date with the sessions, if an artefact appears in
  a scenario that has not declared it (model-wide: reversed β-oxidation and CBMKr; declared: PFOR in example 10's
  two scenarios and, pending, example 18's), if a declared exception no longer occurs, or if example 8's FadR-off
  scenario or a PFOR-off scenario of examples 10, 12 and 16 shows its artefact again.
- **Proteomics flux ceilings: which fluxes they scale** (`js/app.js` `protCapsPlan`, `js/sim.js` `_capsOf`,
  `js/core/proteomics.js`). A protein that falls from E<sub>A</sub> to E<sub>B</sub> lowers its enzyme's
  v<sub>max</sub> by E<sub>B</sub>/E<sub>A</sub> (k<sub>cat</sub> cancels), so the ceiling is
  |v<sub>B</sub>| ≤ (E<sub>B</sub>/E<sub>A</sub>)·|v<sub>A</sub>| with v<sub>A</sub> the flux **of condition A**. The
  documentation said so, but the app multiplied the ratios by the run's own unperturbed optimum (they entered as
  knockdowns, scaled by the internal reference run of condition B): the ceiling then said "at most x % of what the
  model would do here", a different hypothesis, and its size came from the model rather than from the data. Now:
  - the proteomics panel asks which fluxes the ratios multiply: a saved steady scenario (condition A; matched by
    reaction ID if its model edits differ), or "this condition, without the ceilings" (the former behaviour, named as
    such). Before any choice it takes the compared scenario if it qualifies; the choice is fixed when the ceilings
    are applied and saved in sessions (`omics.prot.capsRef`; older sessions with ceilings on load as "this
    condition", so they reproduce);
  - with a scenario, the ceilings are absolute (`cfg.fluxCaps`, mmol/gDW/h), merged with any knockdown (the tighter
    wins) in every solver path: steady and dynamic runs, FVA, knockout/medium/regulator screens, MDF and the
    differential screens (whose unperturbed side drops them); they never reach the unperturbed reference run;
  - the panel counts the reactions that actually get a ceiling and those left without one because they carry no
    flux in the reference (nothing to scale), and states that v<sub>A</sub> is not v<sub>max</sub> (same enzyme
    saturation assumed); the reaction card shows the absolute ceiling and its percentage of A's flux; if the
    reference scenario disappears, no ceiling is applied and the panel says so;
  - `buildProteomicsFluxCaps` documentation rewritten to say what it returns (ratios) and what it does not decide.
  Found while testing on example 10 (acetate, Schmidt's proteome, PFOR off): without ceilings μ = 0.300 h⁻¹ (measured
  0.30); with ceilings × the glucose scenario's fluxes 254 of the 887 lowered reactions are capped and μ = 0.062;
  × acetate's own fluxes (the former behaviour) 242 and μ = 0.027. Both fall far below the measured rate, so the
  ceilings as they stand over-constrain growth on acetate; which of them bind has not been analysed yet. No example
  applies the ceilings (all sessions have them off), so no example's numbers change. `tests/test_proteomics.mjs`
  §10 checks the absolute ceilings in steady, knockdown + ceiling, FVA and dynamic runs. Docs (`docs.html` and the 5
  translations) describe the choice and its three limits. Texts in the 7 languages (11 keys).
- **Dynamic runs that stop before their horizon** (`js/ui/compare.js`, `js/ui/timeplot.js`, `js/app.js`). When a
  nutrient runs out, the model can have no feasible solution from some time on; the frames before stay valid. Such a
  run could not be saved as a scenario (`compare.save()` asked for an optimal last frame) and session import dropped it
  without a word. Now:
  - it is saved if at least one step after the start was solved; the scenario line says "stops at t" and its
    objective is that of its last solved frame;
  - comparing aligns frames by time only within each run's range: once the compared run has stopped (or was run for
    fewer hours) there is no reference, and the summary panel says so ("… has no solution from t on; its last solved
    state is at t′") instead of silently using its last frame;
  - the time-course plot marks where each run stops (solid line: the run shown; dashed: the compared one) and says so
    under the plot; the status bar says "The run stops at t … its frames up to t′ are valid" instead of "No solution";
  - the plot also draws the compared run when its model edits differ, looking its reactions and metabolites up by ID
    in its own model (before, it drew nothing); and it keeps its series when the scenario shown changes (it used to
    take the shown scenario's saved plot state, usually closed);
  - session import says which scenarios had no solution at all and were not kept (`imp.dropped`).
  Tested in Firefox with example 16's session plus a batch run to 3.5 h (stops at 3.27 h), both ways round and with
  a model edit on one side. New keys in the 7 languages: `cmp.stopsAt`, `cmp.endedStop`, `cmp.endedHorizon`,
  `tp.stops`, `imp.dropped`, `status.dynStop`; `tp.cmpDiffers` reworded.
- Manual "Step N ·" prefixes removed from the rewritten examples (the tour numbers steps itself; `ko` had two "Step 5"
  and jumped from 9 to 11 — still to fix there).
- All new texts in the 7 languages (`js/i18n.js`, `js/i18n/*.js`): 211 keys added for examples 2–7, 31 for example 8
  (28 tutorial and glossary — `gl.mdf`, `gl.shadow` — and 3 interface keys) 24 for example 10, 30 for 11, 28 for 12, 32 for 14 and 28 for 16; 134 obsolete example
  keys removed.
  `node tools/check_i18n.mjs` passes; no English placeholders.
- Interface translated in full in the 7 languages (`js/i18n/{fr,de,pt,it,el}.js`, block `@@begin:coexpr-and-catchup`):
  fr/de 153 keys, pt 257, it 259, el 258. Of these, 69 are the co-expression texts above (map layer, "moves with",
  gene network, Louvain modules, iModulons) plus their breadcrumbs and layer labels; the rest are interface texts
  that had stayed in English since before this work: known regulators and the static regulon legend, the
  "reactions here" summary, pathways across membranes and the respiratory-chain labels, and, in pt/it/el only, the
  proteomics and phosphoproteomics panel, the session inspector and the status chips. Terms follow what each file
  already used (régulon / Regulon / regulão / regulone / ρυθμόνιο; Brazilian Portuguese, as the existing pt file);
  pathway names, iModulon functions and categories stay in English, since they come from the model and PRECISE-1K.
  Placeholders and HTML tags checked against English key by key; `check_i18n` gives 100 % for all 7.
- `tests/test_demos.mjs`: checks the numbers the rewritten examples quote, against the data tables, the sessions and
  the validation JSON of MetfluxTools (examples 5–8, 10–12, 14 and 16), and accepts a scenario declared without cell type.

### Fixed — after the external audit of 2026-12-14

An outside review of the work in this section found the bugs below; each was checked against the code before it
was fixed, and each fix has a test (`tests/test_rescache.mjs` is new; sections added to `test_coexpression` §8 and
`test_layouts` §8). Points of the audit that did not hold on checking are listed at the end.

- **MDF metabolite shadow prices had the wrong sign** (`js/core/poolpredict.js`, `solveMdf`, `detail.boundMets`).
  Stage 1 minimises −B, so the column duals HiGHS returns are d(−B*)/dx; the price of a metabolite at a bound is
  their negative (Noor et al. 2014, PLoS Comput Biol 10:e1003483, define it as dB*/d ln c). Only
  `tools/validation/pools_mdf_demo.json` used them (regenerated; only signs changed); the app does not show them.
  The test checks the sign against the bound: at an upper bound the price is ≥ 0, at a lower bound ≤ 0.
- **MDF with every reaction an outlier** returned an empty "optimal" problem; it now returns
  `{ ok: false, reason: "all_outliers" }`.
- **Co-expression numerics** (`js/core/coexprop.js`): the propagation stops on a tolerance relative to the seed, not
  absolute (a table in small units stopped after one step); `neighbourhoodSupport` centres the measured values before
  the permutations, so a constant table gives z = 0 everywhere instead of noise divided by 1e-12, and takes the exact
  permutation mean (0) instead of an estimate; the module scores' empirical null may widen the scale but not narrow
  it (`max(1, MAD·1.4826)`), so with few modules a small MAD no longer inflates every z.
- **Gene names across sources** (`js/core/genekey.js`, new): one key for every lookup of a gene (lower case, Greek
  letters spelled out: fly GPR rules write `GCS2α`, tables and NCBI `GCS2alpha`), now used by the regulator analysis
  (`reginfer.js`: ULM, the RNA-on-model summary, regulon index, counterfactuals, context conflicts) as it already was
  by the co-expression network. Before, a fly table could not reach the 404 reactions whose rule has a Greek letter.
- **Yeast tables keyed by ORF** (`YOL058W`) matched almost no regulon gene (YEASTRACT+ and the GPR rules use
  symbols). `renameLociToSymbols` renames the keys through the co-expression network's locus ↔ symbol table when
  fewer than half of them are regulon genes (a locus whose symbol is also in the table is left alone). Test: an ORF
  table goes from < 5 % to > 95 % of its keys in the regulons, and ULM scores more regulators.
- **GPR weights on nested rules** (`reginfer.js`, `gprGeneWeights`): the rule was split only at top-level `or`, so
  `(A or B) and C` (206 mouse reactions, 392 worm, 153 fly, 257 zebrafish, 17 human) gave A, B and C one weight each
  as one complex. It is now read as a tree: alternatives share their node's weight, parts get it / √n. Flat rules
  get exactly the weights they had (checked over the eight models: no difference); nested ones get the weights of the
  rule expanded into its branches, without the expansion (which `parseGprDnf` caps at 64 branches). An alternative
  that cannot work with the context's genes off is dropped, as before, at any depth.
- **Stale reference solutions** (`js/sim.js`, `_key`): the key of the cached unperturbed run left out an internal
  source's minimum (`it.min`) and the content of a cell type's blocked reactions (only their number), so a change to
  either could silently reuse the reference of another problem, and with it every knockdown cap scaled from it. Both
  enter the key now; dynamic runs also key the added metabolite's vmax, Km and label.
- **Dynamic depletion could overshoot** (`sim.js`, `_dynamic`): the solver was re-run only when an uptake exceeded its
  capacity by 8 %, also when the capacity was what is physically left in the medium; the concentration was then
  clipped at 0 and up to 8 % of a step's uptake came from nowhere. Uptake above what is left now always re-solves.
- **Result cache** (`js/core/rescache.js`): −0 and +0 hashed differently (`Math.max(lb, -0)` gives −0), so the same
  knockout could miss its stored result; both now hash alike. The stored results of examples 2, 4–8, 10–12 and 16
  were recorded again (`tools/build_demo_cache.mjs`; examples 3 and 14 had no −0 key and are unchanged). A
  truncated or corrupt `.mfcache` no longer leaves a half-loaded cache (decoded into a new map, installed at the end).
  Opening a session that is not an example clears the stored results of the last example.
- **Races when switching organism** (`js/app.js`): `loadRegulons` fixes the organism before its first await and
  installs nothing if the model changed meanwhile (the previous organism's regulons could be installed for the new
  one); `loadCoexpr` clears its in-flight promise only if it is still its own; `cxStart` has a sequence number, so a
  second start while the first waits for the network no longer leaves two workers.
- **Screens with proteomic ceilings** (`geneScreen`, `nutrientScreen`): the "unperturbed cell" column kept the
  ceilings while dividing by a reference objective computed without them; it now drops them, as the differential
  view already did.
- **Module card** drew the co-expression network twice (`coregListHtml` ignored `withNet` for modules and
  regulators). The **Apply flux caps** button is disabled when the chosen reference caps nothing.
- **Example texts**: example 10's step on flux caps gave the old default (241 reactions, 0.026 h⁻¹) — the default
  reference is now the glucose scenario (254, 0.062); the step gives both. Example 6's opening said the regulator
  analysis works for three organisms: it covers the eight (signed for *E. coli* and yeast, CollecTRI for the
  vertebrates, unsigned for fly and worm). Example 6's RyhB step said the network "dropped" ArcA's dual links; they
  are kept apart and out of the score (as the previous step says). Example 12's PFOR note now points to example 10
  too. `quick.demos` ("Try 7 worked examples"), `tour.demos.b` ("six analyses") and `tour.model.b` (no yeast, no
  *E. coli*) were out of date. All in the seven languages.
- **Chapters**: example 16 used bare chapter keys (`"q"`, `"setup"`…) that `t()` printed as such; `tour.chap.read`
  ("Reading the labels") named most "read" chapters wrongly: it is now "Reading the results", and the isotope-tracing
  steps use a new `tour.chap.labels`.
- **Time-course plot X-axis ticks** (`js/ui/timeplot.js`): `timeTicks()` now uses `geo.T` (the maximum of the shown and
  compared runs) instead of `F[F.length - 1].t`, so ticks span the full compared horizon when the shown run ends earlier.
- **UI & walkthrough polish** (`js/ui/tour.js`, `js/ui/director.js`, `js/app.js`, `index.html`, `js/ui/demos.js`):
  - `tour.js`: single active tour teardown (`activeClose`), cancellation guards on `[data-act]` / `tryIt` / motion replay
    (no zombie shade on `Escape`), `Enter` no longer hijacked from focused buttons/summaries/glossary terms, `aria-checked`
    on the `role="switch"` motion toggle, `flex-wrap` on `.tour-nav`, `<dfn>` glossary deduplication + valid `<li>`
    placement + `aria-expanded` + popover re-placement on toggle, and `visibility: hidden` awareness + inferred mobile
    sheet opening.
  - `director.js`: monotonic generation token with instant waiter cancellation so `Escape` never leaves captions or loops
    running after `moveTo`; topmost `:modal` host; ref-counted `busy()` observer; `visibility: hidden` check.
  - `app.js` & `index.html`: `data-ptab` attributes on proteomics dialog tabs for director cues; mobile `sheet` callback
    passed to worked-example tours; `askConfirm` focus restoration, backdrop close, `Escape`/key isolation, and ARIA;
    synchronous `openCoregViewSync` in `restoreView`, full `viewCardSel` for reaction/TF co-expression maps, deduplicated
    `cxOpenModule` history, and `CX` cache invalidation in `rebuildModel()`.
  - Interactive `tryIt` enabled on the 3 rewritten steps that invite user interaction (`demo.trace.idh1`,
    `demo.trace.designRes`, `demo.exo.gdw`, with prompts in all 7 languages).
- **Proteomics flux-ceiling edge cases** (`js/core/session.js`, `js/ui/compare.js`, `js/app.js`, `tests/test_session.mjs`):
  - Replaced the `"self"` sentinel with `PROT_SELF_REF` (`"__self__"`) and prefixed scenario values in `#protCapsRef`
    (`scen:<name>`), so a scenario literally named `"self"` no longer collides with self-scaling mode (legacy sessions
    with `capsRef: "self"` still load as self when no scenario is named `"self"`).
  - Deleting a scenario (`compare.remove`) now notifies `app.js` to refresh the proteomics dialog and sidebar badges,
    trigger `changed()`, and surface a `⚠` missing-reference warning in the Interpret card and status bar when the
    deleted scenario was the active ceiling reference.
  - `diffScenarios()` now includes `capsRef` in its proteomics comparison signature and summary labels.
  - `rebuildModel()` now re-projects loaded proteomics tables and rebuilds `PROT.caps` after model edits so reaction
    indices never go stale.
- **Ad-hoc `A → B` pathfinder atom conservation & ghost-node UX** (`js/core/pathfind.js`, `js/app.js`, 7-language i18n,
  `tests/test_layouts.mjs`):
  - `findMetabolicPaths()` now tracks `BigInt` element-specific atom bitmasks end-to-end across `atommaps.json` and forbids
    reusing the same reaction twice in a path, eliminating false reversible-reaction bounces (e.g. `MAR05418`/`MAR03919`
    jumping between methionine and acetyl moieties in `betaine → fumarate`).
  - Clicking a dashed ghost reaction around a selected metabolite now opens its details card in place without leaving
    the current view (e.g. `A → B` path query); double-clicking (or right-click → *Go to its pathway*) jumps to its pathway.
- **Co-expression, modules & *E. coli* iModulons documentation** (`docs.html` en/es, `docs/{de,el,fr,it,pt}.html`,
  `tests/test_demos.mjs`): added `<h3 id="<lang>-coexpression">` in all 7 languages covering the five UI views, exact
  per-organism counts and licences (COXPRESdb v8.1 & PRECISE-1K), held-out AUROC validation and limits, plus the 6
  primary references (Obayashi 2023, Lamoureux 2023, Sastry 2019, Cowen 2017, Efron 2004, Blondel 2008 / Traag 2019).
- This changelog: the glossary has 25 terms, not 22; `editButyrate` is example 18, not 19; the docs line in Known
  now says what is still missing.

Not changed after checking (reported back to the auditor): the `.bin` header needs no `DataView` (the u32 is read
little-endian byte by byte); the `deg > 0` guard is moot (a node without edges never enters a division); the
reaction card's network is already collapsed; the time plot already skips non-optimal frames for fluxes, turnover and
label, its axis already spans the compared run, and μ is read from each frame's objective (the index only names the
panel); the worker's second fetch of the network is served from the HTTP cache.

### Known, not yet addressed
- New example to write (author's request, 2026-12-13): the gene–nutrient dependency and gene-pair pipeline
  (documentation section 11, `#<lang>-screen-nutrients`) as an additional guided example, with a published synthetic
  lethal or auxotrophy to check it against.
- The i18n of example 3 to be reviewed by the author.
- "labelling not converged" status on loading example 2 (not investigated).
- iML1515 artefacts are now audited and documented (see *Changed — other*), not fixed: reversed β-oxidation and
  carbamate kinase forward run in most E. coli scenarios; `PFOR_reverse` now occurs only in the two example 10 scenarios
  that leave PFOR on intentionally.
- iML1515's base table names `arg__L` "D-arginine".
- `CHANGELOG.md` has no entries for 1.4.1 and 1.4.2 (commits 8bdad60 and 5616b5e).


## [1.4] - 2026-12-07

### Added
- **Regulatory networks (TF regulons) across all 8 bundled organisms** (`data/*/regulons.json`, `js/core/reginfer.js`, `js/app.js`, `tests/test_regulons.mjs`):
  - ***Saccharomyces cerevisiae*** (`data/yeast-gem/regulons.json`): **145 TFs**, **929/1,143 metabolic genes (81.3 %)**, **15,601 signed edges** (`Direct` physical DNA-binding + unambiguous `Positive`/`Negative` expression) from **YEASTRACT+ S288c** (Coutinho et al. 2026).
  - ***Drosophila melanogaster*** (`data/fruitfly-gem/regulons.json`): **89 TFs**, **1,155 metabolic genes (66.5 %)**, **35,279 unsigned edges** from **TFLink v1.0** restricted to **JASPAR 2024** sequence-specific TFs with p99 HOT-promoter filtering (`maxTFsPerTarget = 18`).
  - ***Caenorhabditis elegans*** (`data/worm-gem/regulons.json`): **463 TFs**, **1,254/1,604 metabolic genes (78.2 %)**, **370,688 unsigned weighted edges** (`{1, 2, 3}` supporting-source weights, scale-invariant in ULM) from **CelEsT v1.1** (Perez 2025).
  - ***Danio rerio*** (`data/zebrafish-gem/regulons.json`): **393 TFs**, **1,153 metabolic genes (42.1 %)**, **45,008 signed edges** projected from human CollecTRI via curated **ZFIN** orthology (Bradford et al. 2022), with identical-target ohnologs merged (`a/b`) and AP-1/NF-κB complexes compacted.
  - ***Rattus norvegicus*** (`data/rat-gem/regulons.json`): upgraded from OmniPath orthology (15.2 %) to curated **RGD** orthology (Vedi et al. 2025), tripling metabolic coverage to **45.4 %** (**407 TFs**, **1,291 metabolic genes**, **39,688 signed edges**).
  - Added exact `sumX2` variance in `ulm()` for signed, unsigned, and weighted `{1, 2, 3}` networks, automatic unsigned gating (`meta.signed === false`: neutral binding `•`, disabled 3-step chains & FBA knockdown, broad-regulon `≥10 %` badge), and a collapsible **`meta.limitations`** panel in the Regulators dialog.
- **Proteomics & Phosphoproteomics multi-omics layer across all 8 GEMs** (`js/core/proteomics.js`, `js/core/reginfer.js`, `js/app.js`, `js/export/results.js`, `tests/test_proteomics.mjs`):
  - Resolves UniProt accessions, FASTA headers, isoform suffixes (6- and 10-char), and gene symbols across all 8 GEMs (`93–99.8 %` UniProt coverage), with protein-group GPR disambiguation (`OR` intra-reaction resolved as sum; `AND`/cross-reaction flagged).
  - Supports basal context rescue (asymmetric: switches enzymes on, never off), differential relative flux ceilings ($E_B/E_A$), RNA-vs-Proteomics concordance & post-transcriptional discordances, and a 4-layer bottleneck classifier (`transcriptional`, `post-transcriptional`, `covalent/phospho`, `allosteric/kinetic`).
  - Organism-scoped curated metabolic phosphosites (`METABOLIC_PHOSPHOSITES`) plus a 100 % local **BYOD PhosphoSitePlus** (`.gz`/`.txt`) loader with 3-level priority (`user sign > local PSP > curated`) and step-by-step documentation across all 7 languages.
- **33 Organism-Grouped Culture Media across 6 sections** (`js/core/medium.js`, `js/app.js`, `tests/test_media_objectives.mjs`):
  - Organized `#mediumSel` and dynamic medium-change events into organism `<optgroup>` sections: **Mammals** (11, adding DMEM/F-12, Neurobasal + B27, IMDM, Fasting/Ketogenic plasma), **Zebrafish** (Leibovitz's L-15, Zebrafish plasma), **Drosophila** (Schneider, Holidic Diet, Hemolymph), ***C. elegans*** (CeMM axenic, NGM + OP50), ***S. cerevisiae*** (7, adding YPD, YNB galactose, YNB ethanol), and ***E. coli*** (8, adding M9 D-xylose, M9 pyruvate, LB broth).
  - Added trace inorganic `iodide` to animal media (zero effect on biomass), unlocking endogenous thyroid T3/T4 synthesis.
- **94 Tissue-Diverse Cellular Objectives verified by HiGHS FBA** (`js/core/objectives.js`, `docs.html`, `tests/test_media_objectives.mjs`):
  - Expanded from 42 to **94 objectives** across **11 physiological groups** covering liver, kidney (incl. calcitriol, betaine, taurine), endocrine glands (adrenal cortex & medulla, thyroid T3/T4, pineal melatonin, pituitary cAMP), gonads, skeletal/cardiac/smooth muscle & endothelium (carnosine, PGI₂, cGMP, adenosine), neurons/glia (serotonin, acetylcholine, kynurenine, L-serine, homocarnosine), thymus & immune cells (deoxycytidine/dNTP, PGD₂), white/brown adipose (glycerol, UCP1 proton leak `MAR13080`), gut/skin/ECM (citrulline, sialic acid, eumelanin, squalene, hydroxyproline), invertebrates, and microbes.
  - Scoped clade-specific objectives with `orgs` (eliminating all zero-flux objectives across all 8 GEMs) and documented every single offered reaction with bibliographic citations in `docs.html` (EN & ES) and the 5 translated docs.
- **Complete Session State Tracking & Import Summary Modal** (`js/core/session.js`, `js/app.js`, `tests/test_session.mjs`):
  - Tracks all 14 session categories, shows a structured summary modal on import/inspect, adds sidebar status pills and inline loaded-data cards, and auto-recomputes active omics overlays on import.
- **Carbon budget: where the carbon taken up actually ends up** (`js/core/carbonbudget.js`, `js/app.js`, `js/i18n*`, `tests/test_carbonbudget.mjs`):
  - Added a whole-model mass-balance accounting that splits every atom of carbon entering the cell into **biomass**, **secreted products**, **internal demand**, and an honest **residual**, from the per-reaction imbalance $\sum_q nC_q\,c_q\,v_j$. Shown in the model summary as a bar breakdown with each product clickable, and generalised to any element (nitrogen closes too).
  - The sink is **traced from the objective** through pool metabolites whose formula carries no countable atom count, with no hardcoded reaction names: iML1515 drains its precursors in the biomass reaction itself, while yeast-GEM drains them in the `protein` / `carbohydrate` / `RNA` / `lipid` pseudo-reactions, where attributing only the objective leaves biomass at 0 % and 20.9 % of the uptake unexplained.
  - R, X and Y in a formula are read as **placeholders rather than elements**. Counting Human-GEM's `X` pool as carbon-free had made a single reaction (`MAR00022`, which draws every cofactor into "cofactors and vitamins") appear to destroy 73–77 % of the carbon taken up, closing the budget at 22–26 % instead of 100 % in Mouse-GEM, Rat-GEM, Zebrafish-GEM, Worm-GEM and Fruitfly-GEM. Human-GEM escaped only because `MAR00022` carries no flux in its default medium — the defect was latent there too.
  - Quantified the carbon closure reported by the **exometabolome fit**, which until now showed only the boundary ratio (40 % for *E. coli* on glucose) — a figure that reads as a defect and is not one, since the rest is in biomass.
  - Documented in `docs.html` and the five translated versions as a new subsection of section 7 (*Where the carbon goes: the carbon budget*), with the measured partition of iML1515, yeast-GEM and Human-GEM, the three adjustments the accounting needed, and what it does not tell you. The exometabolome subsection now says that its boundary closure is not meant to reach 100 %.
  - Verified across all 8 bundled GEMs: the budget closes to 100 % on every one except yeast-GEM, whose remaining 1.1 % is its own lipid curation (10 reactions, reported by name rather than hidden).

## [1.3] - 2026-12-03

### Added
- **Catabolic ↔ Anabolic pathway index & dynamic «Bowtie» and «Double-axis» global views** (`js/core/metabaxis.js`, `js/ui/mapview.js`, `js/app.js`, `index.html`, `css/app.css`):
  - Added a 4-component quantitative **Metabolic orientation index** ($I \in [-1, +1]$) computed from net pathway-boundary stoichiometry ($\Delta n = \Sigma S\cdot v$, with structural fallback for inactive pathways): **Molecular size** (mean carbons in vs. out, subtracting the constant $C_{21}$ CoA handle), **Energy balance** (net ATP/NTP production vs. consumption), **Redox & carbon oxidation** (`NADPH` vs. `NADH/QH₂`/respiratory $\text{O}_2$ and $\Delta\gamma_C$), and **Biomass vs. excretion fate**.
  - Displayed a bipolar **Catabolic ↔ Amphibolic ↔ Anabolic** gauge card with an expandable 4-component breakdown table inside every Pathway, Cell-group and Membrane-family detail card.
  - Expanded the global map view selector (`#groupSel`) to **5 views** by adding dynamic **Bowtie / Pajarita** (X: Catabolism ↔ Amphibolism ↔ Anabolism with a pinched central waist) and **Double-axis / Doble eje** (X: Catabolism ↔ Anabolism, Y: Cascade steps from the medium), both updating pathway positions dynamically as active fluxes change across conditions and fully translated in all 7 languages.
- **Flux compensation & change explanation («How did the cell compensate?» / «Why did this reaction change?»)** (`js/core/reroute.js`, `js/scenes/reroute.js`, `js/app.js`, `js/ui/mapview.js`, `css/app.css`):
  - Added deterministic `S·Δv = 0` mass-balance hand-off tracing (excluding global ubiquitous hubs while preserving private low-degree cofactors of degree ≤ 12, such as `ferro/ferricytochrome B5`) accessible from **three entry points**: each perturbation row in *Knockout & knockdown* (`↳`), every row in *Reactions with biggest flux change* (`↳`), and the *Actions* bar of any changed reaction card.
  - Builds a clean left-to-right ad-hoc compensation DAG on the canvas (with dashed edges for private cofactor shuttles) paired with automated plain-language mechanism cards (**Isoenzyme bypass** with 1-click *+ Also knock down {gene}*, **Parallel bypass**, **Coupled cofactor recycler**, **Alternative route**, or an honest **No direct bridge — check FVA** warning for LP alternative optima) and a collapsible **View detail in table** panel with 1-click TSV copy across all 7 languages.
  - Extended worked example 1 (`ko`, Cardaci et al. 2015 `SDHB` KO) with 3 interactive walkthrough steps (Steps 10–12 across all 7 languages) that open the live compensation map & table to illustrate TCA truncation, the validated `succinyl-CoA → heme` escape valve (`ALAS1/2`, Frezza et al. 2011), and critical model auditing of generic GEM shortcuts (`CLYBL`).
- **Appearance: logarithmic node size sliders (÷10 to ×10), marker shapes & expanded publication colour scales (Green–Red default)** (`js/ui/mapview.js`, `js/ui/look.js`, `js/app.js`, `css/app.css`):
  - Added independent **logarithmic sliders** spanning **10 % (`÷10`) to 1000 % (`×10`)** (centred at `100 %` / `1×`, double-click to reset) and **6 geometric marker shapes** (*Circle*, *Diamond*, *Square*, *Triangle*, *Hexagon*, *Star*) for both metabolites and reactions — automatically scaling hit-testing, arrow landings, rings, legend swatches and vector `map.svg` export.
  - Set **Green (negative `log2FC`) → Red (positive `log2FC`)** as the default differential change scale (`delta.default`) and expanded the colour scale library to **8 differential scales** (*Green–Red*, *Red–Green*, *Blue–Orange CVD-safe*, *Blue–Red*, *Purple–Green*, *Teal–Amber*, *Cyan–Magenta*, *Brown–Teal BrBG*), **8 enrichment ramps** (adding *Inferno*, *Cividis*, *Magma*, *Yellow–Green–Blue*), **5 free-energy ramps** (adding *Teal–Coral*, *Viridis*, *Blue–Crimson*) and **8 flux line colours** (adding *Rose*, *Gold*, *Teal*).
  - Updated the default theme & surfaces (`index.html`, `contexts.html`, `docs.html`, `js/ui/look.js`, `manifest.webmanifest`): opens in **Light mode** with **Paper (warm)** surface by default, and uses **Black** as the default surface in **Dark mode**.
- **One-click «Clear browser app data & reload» button paired with Appearance** (`index.html`, `css/app.css`, `js/app.js`, `js/ui/mobile.js`): joined `#lookBtn` (palette) and `#resetAppBtn` (trash) inside a compact `#lookBox` pill with a vertical divider `|` (also grouped in the mobile *More* sheet); prompts with stored item count and KB, clears all `metflux.*` local/session storage keys and browser caches, and reloads cleanly with factory defaults across all 7 languages.
- **Left sidebar sections collapsed by default & Simulate → Interpret shortcuts** (`index.html`, `js/app.js`, `js/ui/tour.js`, `js/i18n*`): all 14 collapsible sections across *Simulate*, *Compare* and *Interpret* now start folded for a cleaner initial layout (remembering user-opened sections in `metflux.openFolds` while quick-start, tours and demos auto-unfold on demand); renamed *Measured exchange fluxes* to **Exchange fluxes** and *Cell type (gene expression)* to **Cell type** (framing *Interpret* flexibly as *Expression profiles (RNA-seq)* for future proteomics/scRNA-seq support) across all 7 languages, with direct shortcut links (`#measGotoExo`, `#ctxGotoRna`) jumping straight to *Interpret → Exometabolomics* and *Interpret → Expression profiles*.
- **Precomputed differential (`log2FC / FDR`) & single-condition absolute molar (`mM / µM`) intracellular metabolomics** (`js/core/metcontrast.js`, `js/core/poolpredict.js`, `index.html`, `js/app.js`):
  - Upgraded the Intracellular metabolomics dialog (`#mtbDialog`) to a 3-tab interface (**Sample matrix (A vs B)** · **Differential (`log2FC / FDR`)** · **1 condition (`mM / µM`)**) with automatic format and unit detection on paste or file upload (`detectMetabolomicsFormat()`).
  - **Sample matrix (A vs B) with optional calibrated molar units** (`#mtbMatrixUnit`: Relative / `mM` / `µM` / `M`, `concMapsFromSplit()`): when calibrated molar units are selected on a 2-condition replicate matrix, MetfluxLive runs BOTH the full A vs B hypothesis test (Welch *t*-test, FDR, bottlenecks, permutation null) AND true molar biochemistry (paired `AEC` & molar ratios `A → B`, *in-vivo* `ΔG′` in Condition B, molar concentrations in hover tooltips, and optional MDF anchoring).
  - **Precomputed differential mode** (`parseDiffMetTable()`): accepts tables directly from MetaboAnalyst, limma, MS-DIAL, Compound Discoverer or published papers (`log2FC` or linear `FC → log2`, `padj`/`FDR`/`q` or raw `p → BH FDR`), running the full network pipeline (bottlenecks, physiological Δratio sensors, Thermo vs FBA coherence, RNA-seq Scorecard, and all map layers) while transparently noting that the sample-label permutation null requires per-sample replicates.
  - **1-condition absolute molar mode** (`parseAbsoluteMetTable()`, `absoluteSensors()`, `absoluteThermoCoherence()`, `compareAbsoluteWithMdf()`): strictly guarded against uncalibrated relative peak areas (`looksLikeRelative`) AND against accidentally pasting a 2-group replicate matrix (detects `group` rows or 2-group sample prefixes and offers a 1-click switch to *Sample matrix (A vs B, absolute)*); computes true *in-vivo* reaction free energies (`ΔG′ = ΔG′m + RT ln Q`), Adenylate Energy Charge (`AEC`), dimensionless molar ratios, Spearman validation against Thermodynamic MDF, and optional MDF anchoring (`pinnedMm` in `solveMdf()`).
- **Unified Map Visualization Layers (`View:` selector), prominent top-right `Lines` + `View` control bar & collision-free HUD** (`js/core/maplayers.js`, `js/ui/mapview.js`, `js/app.js`, `index.html`, `css/app.css`, `css/mobile.css`, `js/ui/mobile.js`, `js/ui/tour.js`):
  - Added a dedicated **View** (`#layerSel`) selector paired with **Lines** (`#qtySel`) in a highlighted `#mapFocusBar` bar directly beneath `#viewOpts` in the top-right corner of the map, keeping `#legendBox` in the bottom-left exclusively for a crisp, single-layer legend.
  - Moved **Thermodynamics (`ΔG′m`)** from *Lines* into *View* (leaving *Lines* strictly for flowing mass/cofactors: Carbon, Nitrogen, Redox, NADH, NADPH, QH₂, ATP) and added 9 switchable map lenses across both Global/Cell and Pathway/Membrane views: **Fluxes** (always default), **Pool shifts** (MOMA-slack / MDF / Consensus), **Thermodynamics (`ΔG′m`)**, **Flux flexibility (FVA)**, **Metabolomics (measured)**, **RNA-seq (enzymes)**, **RNA-seq → pools** (transcriptional pinch/medium targets), **RNA + Metabolomics** (dual concordance / post-transcriptional discrepancy halos), and **Thermo vs FBA** (supporting / opposing / reversal-risk steps).
  - Non-flux layers keep a muted theme-aware flux skeleton underneath so metabolic directionality is never lost; all layer fills, halos, rings and legend swatches adapt dynamically to Dark/Light **Theme** and **Appearance** colour palettes (`layerColors()`, `deltaColor()`, `energyColor()`), update hover tooltips and `map.svg` captions, and are reachable in one click via **View on map** buttons inside the right-hand Results panels.
  - Refactored top-left map overlays (`#navBar`, `#membWrap`, `#badges`) and top-right controls (`#viewOpts`, `#mapFocusBar`, `#cmpViews`) into responsive `#stageTop` flex stacks, eliminating the overlap between *"View without membranes"* and status/comparison badges on long pathway names (e.g. *Glycerophospholipid metabolism (with membranes)*).
- **Collapsible *Properties · Actions · Results* detail cards, explicit reaction direction, clickable GPR genes & offline gene metadata** (`js/app.js`, `js/core/pathwaylinks.js`, `js/core/genelinks.js`, `css/app.css`, `data/*/gene_info.json`):
  - Reorganised Metabolite, Reaction, Pathway (including cell-group and membrane views) and Gene detail panels into collapsible **Properties**, **Actions** and **Results** sections (remembering folded state across selections during the session), separating inherent model properties (canonical equation, bounds, standard `ΔG′m`, natural isotopologues, curated TFs, external links) from actions and live simulation/omics outputs.
  - Added explicit reaction flux direction badges (**→ Forward** / **← Reversed** / **· Inactive**) and, whenever `v < 0`, a highlighted reversed-direction equation box explaining the negative sign in plain language.
  - Made every gene symbol inside reaction GPR rules clickable (`formatGprHtml`), added curated organism-specific external links for pathways (`pathwayExternalLinks`: KEGG direct maps across all 8 GEMs, Metabolic Atlas, Reactome, EcoCyc) and genes (`geneExternalLinks`: direct record links to Ensembl, Protein Atlas, OMIM, GeneCards, MGI, RGD, ZFIN, FlyBase, WormBase, SGD, EcoCyc, RegulonDB, UniProt, NCBI Gene).
  - Bundled 100 % offline, precomputed `gene_info.json` metadata (chromosomal/genomic location, aliases, subcellular location, protein names, organism-database IDs, and curated human Swiss-Prot/OMIM genetic diseases) across **all 8 bundled GEMs** (`human-gem`, `mouse-gem`, `rat-gem`, `zebrafish-gem`, `fruitfly-gem`, `worm-gem`, `yeast-gem`, `ecoli-gem`) — zero external network requests from the browser.
- **Optional intracellular pool accumulation & depletion predictor (MOMA-slack, Thermodynamic MDF & Combined) + worked examples** (`js/core/poolpredict.js`, `js/core/solver.worker.js`, `js/sim.js`, `index.html`, `js/app.js`, `js/ui/demos.js`, `js/export/results.js`): new optional selector under *Simulate* (`None` default / `MOMA-slack` / `Thermodynamic MDF` / `Combined (MOMA + MDF)`). Solves L1 transient mass-imbalance (`S·v = δ`, excluding cofactors, extracellular pools and biomass/macromolecule pseudo-pools) and/or two-pass Max-Min Driving Force concentration pressures (Noor et al. 2014, outlier-pruned `B*` + L1 centering near `0.1 mM`) in the Web Worker. Displays a standard single-state MDF report in single-condition runs and a full differential **B vs A** report (`δ`, `ΔMDF = log2(c_B/c_A)`, *Consensus / Block / Thermo / Mixed*) whenever a *Compare* scenario or knockout/knockdown reference is active, plus an explicit per-metabolite pool prediction card in metabolite details and one-click CSV download (`pool_predictions.csv`); validated on *E. coli* iML1515 (5/5 canonical central-KO hits, Spearman ρ = 0.633 vs. `ST002076`) and Human-GEM (`SDHB`/`FH`/`DHODH`/`ASS1`-KO top-3 hits). Upgraded worked example 1 (`ko`: `SDHB KO vs WT`) with `Combined (MOMA + MDF)` + 2 walkthrough steps and added worked example 8 (`pools`: aerobic *E. coli* M9 glucose with single-condition `Thermodynamic MDF` + 4-step walkthrough) across all 7 languages.
- **Seventh worked example (paired multi-omics in anaerobic *E. coli*)** (`js/ui/demos.js`): whole-transcriptome RNA-seq (`GSE195954`) and intracellular metabolomics (`ST002076`) from the same cultures (`ΔarcA ΔihfA` vs. WT) with step-by-step walkthrough across all 7 languages.
- **Bidirectional membrane / plain pathway switcher** (`index.html`, `css/app.css`, `js/app.js`): prominent floating pill (`#membBtn`) directly below the top-left breadcrumb toggles at any time between compartment/membrane view and plain pathway view; for multi-part compartment-split families (e.g. *Carnitine shuttle*), switching to plain view opens a compact dropdown listing every compartment part with the entry part highlighted first.
- **«Flux to other pathways» neighbour panel** (`js/modelindex.js`, `js/app.js`): new `ModelIndex.groupNeighbors()` computes proportional pool-balanced exchange between a pathway (or cell-view group / membrane family) and all neighbouring pathways under the active map quantity (`Carbon`, `Nitrogen`, `ATP`, `NADH`…, falling back to `Carbon` in `ΔG′m` mode) without the global top-N truncation. Neighbours are ranked by total exchange (`out + in`), annotated with direction (`→`, `←`, `⇄`), primary bridging metabolite and detailed hover breakdown, and open on click; localised across all 7 languages.
- **Live sidebar-to-map hover highlighting** (`js/ui/mapview.js`, `js/app.js`): hovering over any reaction in *Reactions with most flux*, any metabolite link, any neighbour in *Flux to other pathways* (spotlighting the exact connecting flow arc and endpoints on the cell/pathway/cascade map), or any TF chip in *Known regulators of this pathway* (spotlighting its regulated reactions on the current pathway map) highlights the corresponding elements in real time without changing selection.
- **Publication-ready vector SVG map export (`map.svg`)** (`js/export/mapsvg.js`, `js/export/results.js`, `js/ui/mapview.js`): zero-dependency `Canvas2Svg` recorder captures `MapView.renderTo()` directly as crisp, static, editable vector SVG (with gradients, organelle drawings, curved arcs, clean theme background and metadata footer; downloads directly without zipping when selected alone; localised in all 7 languages).
- **Separate visibility toggles for feasible-idle vs. KO/blocked reactions** (`index.html`, `js/ui/mapview.js`, `js/ui/mobile.js`, `js/app.js`): distinguishes reactions that are biochemically feasible yet carry zero flux in the current optimal solution (`Idle`, `#optInactive`) from reactions rendered impossible by a knockout (`pert === 0`, including gene KOs via GPR) or absent enzyme in the cell type (`KO / blocked`, `#optBlocked`, drawn with dashed red/grey edges and automatically pruning orphaned dead-end metabolites when hidden).
- **Quick-start intent cards** (`css/app.css`, `js/app.js`): compact dismissible onboarding card at the top of the initial summary offering three clear entry paths (*Explore cellular metabolism*, *Simulate a knockout, medium or tracer*, *Interpret your omics data*) plus one-click access to the 7 worked examples and interactive tour (auto-hides once a perturbation, comparison or omics dataset is active, and can be restored anytime; translated across all 7 languages).
- **Ad-hoc metabolic path search («From A to B»)** (`js/core/pathfind.js`, `js/scenes/pathquery.js`, `index.html`, `js/app.js`, `js/ui/mapview.js`): new `A→B` popover next to the search bar (plus *"Paths from here…"* on metabolite cards and context menus) extracts up to *K* (3/6/10) diverse loopless routes via Yen's *K*-shortest-paths algorithm over **all model reactions** (or **active fluxes**) using atom-map conservation (**Any heavy atom** by default, **Carbon**, **Nitrogen**, **Phosphorus/Phosphate**, **Sulfur/Thiol**, or **stoichiometric**), and lays them out as a clean left-to-right Sugiyama-style DAG. Live controls let users **ignore transport reactions** (collapsing compartments to chemistry-only steps), toggle **co-reactants**, reveal **advanced intermediate filters** (currency/cofactors, deoxynucleotides, macromolecules/proteins/tRNA — all unchecked by default to prevent non-physiological shortcuts), highlight individual routes on hover, exclude any intermediate metabolite or reaction (`⊘`) on the fly, and jump to crossed general pathways (localised across all 7 languages and included in the guided walkthrough).
- **Enzymatic reaction & moiety tagging (`js/core/rxntags.js`)**: automatically classifies >95 % of model reactions into 17 biochemical and moiety-transfer categories (*Carboxylation*, *Decarboxylation*, *Phosphorylation*, *Dephosphorylation*, *Transamination*, *Deamination*, *Methylation / C1 transfer*, *Acylation / CoA transfer*, *Glycosylation*, *Sulfation*, *Hydroxylation*, *Redox*, *Isomerization*, *Hydrolysis*, *Ligation*, *Transport*, *Exchange*) combining EC numbers and stoichiometric signatures; displays clickable tag chips on every reaction card and indexes all reaction types in the global search (`Ctrl+K`) to browse and filter similar reactions across the model.
- **Regulon subroute → full pathway context jump** (`js/app.js`, `js/ui/mapview.js`): when viewing a TF regulon (or any of its contiguous subroutes, e.g. *Purine metabolism* in *PPARD*), both the top-left pill button and the sidebar offer a one-click jump into the full containing pathway(s) with the regulon's reactions kept visible, softly glowing, double-ringed by direction (for both curated and RNA-seq regulons) and label-prioritised, paired with a contextual banner (*Regulon TF* / clear highlight) and `←` return to the exact subroute.
- **Bridging membrane transporters & clickable equivalent variants** (`js/scenes/membrane.js`, `js/app.js`): organelle membrane views automatically borrow bridging reactions from `Transport reactions` when a pathway's own metabolites cross a membrane, drawing the dominant active transporter on the membrane rim (with `(+N)` badge) and listing all equivalent transporters ordered by active flux on the reaction card.
- **Multi-omics Interpret guide, separated RNA-seq modes, universe-completeness warning & catalogue cell-type conflict rescue** (`index.html`, `css/app.css`, `js/core/reginfer.js`, `js/app.js`): added a collapsible multi-omics capabilities table at the top of *Interpret*, clearly separated *Basal expression (TPM → Cell type)* from *Differential expression (log2FC → Regulators)* with proper section-header spacing, added full-transcriptome universe guidance and automatic DEG-filter detection linked to Docs, and added `detectContextRnaConflicts()` alerting users whenever differential RNA-seq strongly induces genes switched off in the active catalogue cell type (with one-click *Rescue induced genes in FBA* or *Switch context to penalty mode*), plus a download reminder footer in the summary panel.
- **RNA-seq vs. Metabolomics scorecard, Physiological sensors, Thermodynamic vs. FBA coherence & metabolomics-driven Tracer design** (`js/core/reginfer.js`, `js/core/metcontrast.js`, `js/ui/design.js`, `js/export/results.js`, `js/app.js`):
  - `compareRnaMetabolitePredictions()`: automatically upgrades the RNA-seq testable-metabolite list into a structured *Confirmed / Contradicted / Buffered / Not measured* scorecard table (and `rna_vs_metabolomics_scorecard.csv` export) whenever intracellular metabolomics is also loaded.
  - `physiologicalSensors()`: categorized Δratio readout table across energy charge, cytosolic/mitochondrial redox, GSH/GSSG oxidative stress, SAM/SAH methylation, and TCA anaplerosis (with pathway links and `physiological_sensors.csv` export).
  - `thermoFluxCoherence()`: orients reaction `Δ(ΔG′)` along active FBA fluxes to flag opposing mass-action / reversal-risk steps vs. strengthened forward drive (`thermo_fba_coherence.csv`).
  - `design.openFor()` & one-click *Design tracer…* buttons on every metabolomics bottleneck and changed metabolite card (plus *Load this tracer in simulation* on the winning tracer).
- **RNA-seq testable metabolites & diagnostic ratios for targeted LC-MS/MS** (`js/core/reginfer.js`, `js/app.js`, `css/app.css`): new `predictTestableMetabolites()` ranks non-cofactor metabolites directly from differential RNA-seq by production-versus-consumption transcriptional imbalance (`↑` accumulation vs. `↓` depletion), highlighting opposing-shift *Pinch* bottlenecks, extracellularly measurable *Medium* metabolites, driving enzymes and active upstream TFs, recommending 1-step product/substrate diagnostic ratios, and exporting the prioritised panel as CSV (`Download targeted panel (CSV)`).
- **Seahorse XF (OCR / ECAR / PER) converter & FBA integration** (`js/core/seahorse.js`, `index.html`, `js/app.js`, `css/app.css`): dedicated **Seahorse XF…** entry point and tab inside the Exometabolomics dialog supporting `XFe96`, `XFe24` and `XFp` presets, biomass normalisation (cells/well, per 10,000 cells, µg protein/well), non-mitochondrial Rot/AA subtraction, ECAR → PER → glycoPER conversion with respiratory CO₂ subtraction (`CCF = 0.61`; Mookerjee et al. 2015, 2017), bioenergetic summary cards (coupling %, proton leak %, spare respiratory capacity %, % glycolytic ATP), and one-click *Apply as measured rates* or *Merge with current rates* with spent-medium fluxes.
- **Automated layout, scene, pathfinder & export regression test suite** (`tools/test_layouts.mjs`): Node.js suite verifying cell-layout separation and organelle-crossing invariants across all 7 GEMs, membrane/OxPhos/focus/regulon/pathquery scene builders, atom-conserving `findMetabolicPaths` (C, N, `noTransport`, `avoidBases`), `predictTestableMetabolites`, `detectContextRnaConflicts`, `compareRnaMetabolitePredictions`, `physiologicalSensors`, `thermoFluxCoherence`, `convertSeahorse`, `runPoolPrediction` (MOMA-slack, MDF & Combined), `groupNeighbors` numerical parity (`0.00e+0`), `Canvas2Svg` XML output, 7-language `#<lang>-pools` docs anchors, and 7-language i18n completeness (299 keys).

### Changed
- **Consistent `B vs A` comparison notation across all 7 languages** (`js/app.js`, `js/ui/compare.js`, `js/i18n.js`, `js/i18n/*.js`): standardised all condition comparisons (map toggle `B vs A`, metabolite headers `«current» vs «WT»`, conditional vulnerabilities `B vs A`, pool shifts `B vs A`, turnover clarification *steady-state throughput flux, not pool concentration*) while reserving `A → B` exclusively for directed metabolic path search.
- **Always-visible mode-specific left-panel sections with grey-out notice & one-click switch** (`index.html`, `css/app.css`, `js/app.js`): Steady-state-only (*Screens*, *Conditional screens*, *Experiment design*) and Dynamic-only (*Dynamic*, *Scheduled events*) sections are no longer hidden when switching simulation modes; instead they stay visible in place, greyed out (`.mode-disabled`), with a clear banner and one-click button to switch to the required mode.
- **Cell view (`Group: cell`) as initial default** (`index.html`, `js/app.js`, `docs.html`, `docs/*.html`, `README.md`): opening MetfluxLive for the first time now launches in the compartment-aware **Cell** view instead of Cascade (still selectable and persisted per user).
- **Modular scene architecture** (`js/scenes/membrane.js`, `js/scenes/regulon.js`, `js/app.js`): extracted pure, dependency-injected membrane/OxPhos (`buildMembraneFamilies`, `subsystemFamily`, `buildEtcScene`, `buildMembraneScene`) and focus/regulon (`buildRegulonScene`, `buildFocusScene`) scene builders out of `js/app.js` (~890 lines removed from the main shell), keeping the zero-build ES-module architecture while making every scene generator directly unit-testable in Node.js.
- **Membrane view as universal default for organelle pathways** (`js/app.js`): every drawable pathway occupying or spanning organelles — including *Oxidative phosphorylation*'s respiratory-chain diagram (`etcScene`) and compartment-split families — now opens in membrane view by default from all entry points (cell view, pathway view, cascade and search), while keeping the plain pathway view one click away via the top-left switcher or sidebar button.
- **Two-half-plane joint membrane pathway layout** (`js/scenes/membrane.js`): redesigned `buildMembraneScene()` to place cytosolic reactions and metabolites strictly in the left half-plane and organelles cleanly stacked on the right (keeping Nucleus + ER perinuclear), pinning transporters to cytosol-facing membrane arcs, ordering intra-organelle chains via BFS, and running compartment-clamped repulsion to eliminate cytosolic/organelle and node overlaps across all multi-compartment pathways.
- **Decluttered global cell layout & organelle-avoiding flow arcs** (`js/celllayout.js`, `js/ui/mapview.js`):
  - Repositioned organelles along the inner cell periphery so the central cytosol forms one open arena instead of being bisected by the ER.
  - Added topology-guided cytosolic packing and relaxation so pathways cluster near the organelles and cytosolic neighbours they exchange with while staying clear of organelle shadows (`0` overlaps across all 7 GEMs).
  - Oriented each organelle's membrane ring(s) so its primary `Transport reactions` hub faces the central cytosol (placing mitochondrial outer and inner `Transport reactions` on the left side of the mitochondrion).
  - Added cached organelle-avoiding quadratic flow curves (`_globalCurve`), cutting unrelated-organelle crossings on Human-GEM from 32.1 % down to 0.7 %.
- **2D bipartite force-directed regulon layouts & adaptive-view guard** (`js/scenes/regulon.js`, `js/app.js`): replaced tall vertical hub stacks in regulon views with 2D crescent seeding and bipartite force refinement (`0` overlaps across hub TFs such as `NFYA`, `CEBPA`, `E2F1`, `HIF1A`, `MYC`); re-enabled `#optAdaptive` in regulon views while disabling and explaining it (`h.adaptiveFixed`) only in fixed-compartment membrane views.
- **Reordered pathway & cell-group summary card & smart neighbour fallback** (`js/app.js`): sections flow top-to-bottom as **Open pathway map** (with secondary *Without membranes* shortcut when applicable) → **Known regulators of this pathway** (and RNA-seq summary) → **Reactions with most flux** → **Flux flexibility** → **Flux to other pathways** (automatically falling back to Redox/ATP/Nitrogen on non-carbon pathways such as Oxidative phosphorylation, and matching full cards in membrane views).

### Fixed
- **Right-panel back navigation (`←`), trail preservation & FVA / phase-plane caching** (`js/app.js`, `css/app.css`): fixed `openMembraneView()` wiping `SEL_TRAIL` when descending from FVA or any sidebar card, wired `[data-go]` clicks in asynchronous `fvaAlternatives()`, cached single-reaction FVA (range + alternatives) and metabolite phase-plane charts so returning via `←` restores them instantaneously, restored map view + camera in `selectUp()`, preserved `SEL_TRAIL` across pathway/transporter/TF/map/list clicks (and empty-canvas deselect in membrane views), fixed raw numeric `grp` labels in breadcrumbs, preserved curated `map.markDir` rings on regulons, and added a dedicated `←` back button in `.sel-trail`.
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

[1.4]: https://github.com/JonatanFernandez/MetfluxLive/compare/v1.3...v1.4
[1.3]: https://github.com/JonatanFernandez/MetfluxLive/compare/v1.2...v1.3
[1.2]: https://github.com/JonatanFernandez/MetfluxLive/compare/v.1.1...v1.2
[1.1]: https://github.com/JonatanFernandez/MetfluxLive/compare/v1.0...v.1.1
[1.0]: https://github.com/JonatanFernandez/MetfluxLive/releases/tag/v1.0

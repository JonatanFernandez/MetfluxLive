// Worked examples that the application replays through its own controls (no separate code path, no hidden
// shortcuts). Each demo is a list of actions and a step-by-step walkthrough explaining:
//   1. Where to open/paste the data or configure the perturbation,
//   2. What input format is expected (expanding the built-in format guide where applicable), and
//   3. How to inspect the resulting outputs both inside the analysis dialog and on the map / results panel.
//
// The 8 examples mirror the core analysis types documented in docs.html:
//   ko    — Knockout, scenario comparison, MOMA-slack + ΔMDF pools & conditional screens (Cardaci et al. 2015; Docs §8, §11–12, §15.O)
//   pools — Single-condition thermodynamic MDF pool pressures in E. coli M9 glucose (Noor et al. 2014; Bennett et al. 2009; Docs §8)
//   trace — 13C isotope tracing & Normoxia vs. Hypoxia MID comparison (Docs §10, §15.L)
//   exo   — Spent-medium exometabolomics rate estimation & LP fit (Dietmair et al. 2012, Table 2; Docs §5)
//   mtb   — Intracellular metabolomics contrast, Δ(ΔG′) & map overlay (Dietmair et al. 2012, Table S3; Docs §5)
//   rna   — Custom cell-type context from your own RNA-seq TPM table (DepMap 26Q3 HCT116; Docs §6)
//   reg   — Transcription-factor inference (ULM) from differential RNA-seq (Pal et al. 2020, GSE153906; Docs §5)
//   multi — Paired multi-omics (RNA-seq + metabolomics) in anaerobic E. coli (GSE195954 + ST002076; Docs §5)

// Allowed actions. test_demos.mjs checks that every demo uses only actions listed here.
export const ACTIONS = [
  "model", "medium", "measured", "context", "objective", "perturb", "clearPerturb",
  "tracer", "setConc", "selectMet", "run", "saveScenario", "compare", "poolMode",
  "task", "open", "closeDialogs", "fill", "fillFrom", "click", "loadRnaText", "setOverlay", "markTopTf",
];

// All 52 metabolites of the intracellular panel of Dietmair et al. 2012, Table S3 (CC BY 4.0): the producer
// line against its non-producing parent, the means of the four sampling times (30, 43, 51, 67 h) as the four columns. Relative
// concentrations, which is all this comparison needs. Generated from
// tools/validation/dietmair2012_intracellular.json, never transcribed by hand.
export const MTB_TABLE = `metabolite\tprod_1\tprod_2\tprod_3\tprod_4\tpar_1\tpar_2\tpar_3\tpar_4
group\tproducer\tproducer\tproducer\tproducer\tparent\tparent\tparent\tparent
NAD+\t0.6868\t0.69019\t0.72062\t0.79426\t0.70164\t0.7403\t0.77258\t0.85817
AMP\t0.096447\t0.076582\t0.07737\t0.082844\t0.056758\t0.040292\t0.051835\t0.038755
GDP\t0.16436\t0.15209\t0.14961\t0.1555\t0.14119\t0.12926\t0.14253\t0.14224
NADP+\t0.087344\t0.0811\t0.074047\t0.073669\t0.092252\t0.085667\t0.088394\t0.088914
CTP\t0.76248\t0.75126\t0.75704\t0.74557\t0.87618\t0.88547\t0.90235\t0.91547
UDP-glucuronate\t0.039851\t0.04041\t0.037078\t0.033517\t0.089863\t0.093999\t0.089417\t0.086496
ADP\t0.83756\t0.75572\t0.77579\t0.8128\t0.87175\t0.89408\t0.96329\t0.97539
UTP\t1.7868\t1.7105\t1.6851\t1.52\t1.9129\t1.9037\t1.9424\t1.9161
GTP\t1.2885\t1.2985\t1.3476\t1.3974\t1.5026\t1.5925\t1.5693\t1.6188
ATP\t5.1411\t5.1399\t5.254\t5.5141\t5.9296\t6.3729\t6.4717\t6.7516
aspartate\t1.9282\t1.8324\t1.8079\t2.0908\t1.7287\t1.733\t1.8889\t2.1315
glutamate\t30.006\t28.143\t29.126\t31.876\t31.993\t31.586\t35.202\t36.655
asparagine\t1.1226\t0.73578\t0.62702\t0.41276\t1.2316\t0.84348\t0.67071\t0.44418
serine\t28.757\t24.95\t23.104\t19.711\t26.987\t23.639\t23.385\t20.934
glutamine\t8.0001\t8.1516\t8.7591\t10.729\t10.178\t11.734\t13.721\t18.677
histidine\t0.83164\t0.73859\t0.67649\t0.52439\t0.77741\t0.70216\t0.67337\t0.49475
glycine\t14.462\t12.69\t11.977\t12.036\t14.163\t12.185\t12.468\t14.887
threonine\t7.8587\t7.0029\t6.6328\t6.0625\t7.4556\t6.7283\t6.8603\t6.7128
arginine\t2.2335\t2.0038\t1.9713\t1.9528\t2.3619\t2.2299\t2.308\t2.3478
alanine\t9.9602\t13.187\t16.379\t27.063\t11.277\t16.004\t21.442\t37.884
tyrosine\t1.3162\t1.1498\t1.0553\t0.79899\t1.4956\t1.305\t1.2366\t0.86784
valine\t4.3273\t4.1561\t4.0998\t3.9595\t4.6229\t4.5445\t4.755\t4.5257
methionine\t3.6455\t3.3868\t3.265\t3.0258\t3.7787\t3.5265\t3.5868\t3.2733
tryptophan\t0.71978\t0.68558\t0.68047\t0.62637\t0.7979\t0.77909\t0.79708\t0.68719
phenylalanine\t2.2799\t2.0991\t1.9951\t1.7709\t2.415\t2.2371\t2.2328\t1.8429
isoleucine\t4.4907\t4.3149\t4.2564\t4.1377\t4.7779\t4.6403\t4.8174\t4.4845
ornithine\t0.126\t0.28221\t0.30152\t0.36936\t0.10979\t0.28763\t0.32986\t0.41763
leucine\t7.2846\t6.814\t6.6073\t6.2222\t7.6997\t7.2852\t7.4578\t6.7536
lysine\t1.2016\t1.1072\t1.0892\t1.0486\t1.2317\t1.1831\t1.2159\t1.2203
proline\t5.5826\t5.9314\t6.7273\t8.258\t6.1262\t8.8143\t8.6621\t9.8791
L-lactate\t0.96328\t0.91507\t0.87186\t0.87642\t1.0839\t1.0052\t1.0146\t1.1238
cis-aconitate\t1.3199\t0.70024\t0.34699\t0.96815\t1.3653\t0.70028\t0.53304\t0.98746
isocitrate\t0.65826\t0.8062\t0.36566\t2.0552\t0.99623\t0.8009\t0.7359\t2.4037
citrate\t0.78673\t0.99048\t0.68349\t2.4849\t1.2042\t1.1008\t1.4146\t2.7783
fumarate\t1.1664\t0.95911\t0.80509\t0.87438\t1.2948\t1.0784\t1.0213\t0.91618
succinate\t1.736\t1.0895\t0.80422\t0.83747\t1.8313\t1.0628\t0.87031\t0.86833
OAA\t0.85589\t1.2099\t1.3491\t0.82185\t0.75162\t1.3413\t1.5188\t0.75115
malate\t1.2205\t0.99135\t0.8387\t0.82764\t1.3539\t1.0614\t1.0112\t0.87856
AKG\t1.5642\t1.0062\t0.75777\t0.89326\t1.691\t1.1357\t0.96607\t0.88133
pyruvate\t1.1035\t0.95976\t0.77402\t1.3793\t1.0564\t0.87299\t0.87605\t1.1779
PEP\t1.0808\t0.91\t0.80614\t1.1869\t1.0408\t0.90874\t1.0019\t1.1702
glyceraldehyde-3-phosphate\t1.3662\t1.193\t0.99554\t0.41153\t1.5444\t0.86135\t0.63558\t0.42503
DHAP\t1.7478\t1.1224\t0.76621\t0.85463\t1.92\t1.2057\t0.98116\t0.86323
3-phospho-D-glycerate|2-phospho-D-glycerate\t0.27679\t0.85712\t1.2808\t1.1823\t0.25987\t1.1414\t1.7069\t1.3652
glucose-1-phosphate\t1.158\t1.1612\t1.0412\t0.6764\t1.2643\t0.91471\t0.826\t0.65758
glucose-6-phosphate\t1.3402\t1.018\t0.98942\t1.0507\t1.3509\t0.9231\t1.0262\t0.83132
fructose-6-phosphate\t3.4083\t1.6747\t0.6887\t1.5577\t3.335\t1.5211\t0.81269\t0.78151
fructose-1,6-bisphosphate\t0.30469\t0.65271\t0.821\t0.9479\t0.71063\t2.0152\t2.7914\t1.6176
ribose-5-phosphate\t1.3889\t1.306\t1.0593\t0.30569\t1.3013\t0.91346\t0.60768\t0.37489
ribulose-5-phosphate\t1.1496\t0.74232\t0.45355\t1.4351\t1.3598\t0.98788\t1.0264\t1.3169
D-xylulose-5-phosphate\t1.712\t1.0517\t0.73826\t1.4807\t1.5489\t1.0668\t0.85661\t1.524
UDP-glucose\t1.2768\t0.95825\t0.78328\t0.89813\t1.3496\t1.0305\t0.97595\t0.95826`;


export const DEMO_CATEGORIES = ["core", "dynamic", "metab", "rnaseq", "proteomics"];

export const DEMOS = [
  {
    id: "ko",
    category: "core",
    tags: ["knockout", "pools", "compare"],
    docs: "screen-nutrients",
    needs: { model: "mouse-gem" },
    sessionFile: "data/demos/session_ko.json",
    cite: "Cardaci et al., Nature Cell Biology 17:1317–1326 (2015), doi 10.1038/ncb3233: immortalized mouse kidney epithelial cells without succinate dehydrogenase (Sdhb−/− vs. WT). Numbers from tools/validation/cardaci_sdhb_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.ko.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global" },
      { id: "demo.ko.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.ko.map", chapter: "tour.chap.setup", sel: "#map", task: "sim", open: "", view: "global" },
      { id: "demo.ko.obj", chapter: "tour.chap.setup", sel: "#secObjective", task: "sim", open: "", view: "global" },
      { id: "demo.ko.med", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.ko.save", chapter: "tour.chap.setup", sel: "#secCompare", task: "cmp", open: "", view: "global" },
      { id: "demo.ko.pert", chapter: "tour.chap.run", sel: "#secPerturb", task: "sim", open: "", view: "global", dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.views", chapter: "tour.chap.read", sel: "#cmpViews", task: "cmp", open: "" },
      { id: "demo.ko.summary", chapter: "tour.chap.read", sel: "#details", task: "cmp", open: "", tryIt: { sel: "#map, #details button, #details .linkish", event: "click" } },
      { id: "demo.ko.screens", chapter: "tour.chap.beyond", sel: "#secDiffScreens", task: "cmp", open: "" },
      { id: "demo.ko.pools", chapter: "tour.chap.read", sel: "#secPools", task: "sim", open: "", view: "global" },
      { id: "demo.ko.consensus", chapter: "tour.chap.read", sel: "#poolDiffBox, #poolSummary, #details", task: "cmp", open: "", view: "global" },
      { id: "demo.ko.whybtn", chapter: "tour.chap.mech", sel: "#perturbList .pert-why, #secPerturb", task: "sim", open: "", view: "global", dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.rerouteCof", chapter: "tour.chap.mech", sel: "#stage, #details", task: "sim", open: "", view: "reroute", showTable: false, inactive: true, blocked: true, adaptive: true, includeCofactors: true, dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.rerouteTbl", chapter: "tour.chap.mech", sel: "#rrTblDet, #details", task: "sim", open: "", view: "reroute", showTable: true, inactive: true, blocked: true, adaptive: true, includeCofactors: true, dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.clybl", chapter: "tour.chap.limits", sel: "#rrTblDet, #details", task: "sim", open: "", view: "reroute", showTable: true, inactive: true, blocked: true, adaptive: true, includeCofactors: false, dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.fix", chapter: "tour.chap.mech", sel: "#perturbList, #secPerturb", task: "sim", open: "", view: "reroute", showTable: true, inactive: true, blocked: true, adaptive: true, includeCofactors: false, ensurePerturb: { type: "rxn", id: "MAR20111", a: 0 } },
      { id: "demo.ko.tca", chapter: "tour.chap.read", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", layer: "pools", selectMet: "succinate", inactive: true, blocked: true, ensurePerturb: { type: "rxn", id: "MAR20111", a: 0 } },
      { id: "demo.ko.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "cmp", open: "", view: "global", layer: "pools", ensurePerturb: { type: "rxn", id: "MAR20111", a: 0 } },
    ],
  },
  {
    // Metallo et al. 2012 asked where lipogenic carbon comes from when O2 is scarce; their answer (reductive
    // carboxylation of glutamine by IDH1, made necessary by HIF -> PDK1 shutting PDH) is reproduced here only
    // once the brake on PDH is put in by hand. The walkthrough shows the model failing first, on purpose:
    // lowering O2 alone sends glucose into the TCA cycle, the opposite of what was measured.
    id: "trace",
    category: "core",
    tags: ["13c", "tracerDesign", "pools", "compare"],
    docs: "tracing",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_trace.json",
    cite: "Metallo et al., Nature 481:380–384 (2012), doi 10.1038/nature10602: A549 lung carcinoma cells in DMEM at 21 % vs 1 % O2, [U-13C6]glucose and [U-13C5]/[5-13C]glutamine. Exchange rates: NCI-60 median of Jain et al., Science 336:1040 (2012).",
    actions: [],
    steps: [
      { id: "demo.trace.intro", intro: true, chapter: "tour.chap.q", open: "", view: "global", showScenario: "Normoxia · Glc", compareWith: "" },
      { id: "demo.trace.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.trace.meas", chapter: "tour.chap.setup", sel: "#secMeasured", task: "sim", open: "", view: "global" },
      { id: "demo.trace.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.trace.1", chapter: "tour.chap.setup", sel: "#trLib", task: "sim", open: "", view: "global" },
      { id: "demo.trace.2", chapter: "tour.chap.setup", sel: "#mcOut", open: "medcalc", calcMet: "O2", calcPrefill: { val: 10, unit: "uM" } },
      { id: "demo.trace.gas", chapter: "tour.chap.run", sel: "#details", task: "cmp", open: "", view: "global", showScenario: "1% O2 gas · Glc", compareWith: "Normoxia · Glc", cmpView: "ab", layer: "flux" },
      { id: "demo.trace.3", chapter: "tour.chap.run", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", showScenario: "Hypoxia · Glc", compareWith: "Normoxia · Glc", cmpView: "ab", layer: "flux", scrollDetails: "#sumCards" },
      { id: "demo.trace.exch", chapter: "tour.chap.run", sel: "#cmpExchanges, #details", task: "cmp", open: "", view: "global", showScenario: "Hypoxia · Glc", compareWith: "Normoxia · Glc", cmpView: "ab", layer: "flux", scrollDetails: "#cmpExchanges" },
      { id: "demo.trace.pdh", chapter: "tour.chap.run", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Thiamine metabolism", showScenario: "Hypoxia · Glc", compareWith: "Normoxia · Glc", cmpView: "ab", layer: "flux", selectRxn: "MAR08746" },
      { id: "demo.trace.fluxGly", chapter: "tour.chap.run", sel: "#map", task: "cmp", showScenario: "Hypoxia · Glc", compareWith: "Normoxia · Glc", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", cmpView: "ab", layer: "flux", selectRxn: "MAR04379" },
      { id: "demo.trace.fluxTca", chapter: "tour.chap.run", sel: "#map", task: "cmp", showScenario: "Hypoxia · Glc", compareWith: "Normoxia · Glc", open: "", view: "sub", pathway: "Oxidative phosphorylation", cmpView: "ab", layer: "flux", selectRxn: "MAR06916" },
      { id: "demo.trace.7", chapter: "tour.chap.labels", sel: "#details", task: "cmp", showScenario: "Hypoxia · Glc", compareWith: "Normoxia · Glc", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", cmpView: "ab", selectMet: "citrate", scrollDetails: "#detCmp" },
      { id: "demo.trace.gln", chapter: "tour.chap.labels", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", showScenario: "Hypoxia · Gln", compareWith: "Normoxia · Gln", cmpView: "ab", selectMet: "citrate", scrollDetails: "#detCmp" },
      { id: "demo.trace.pdk1", chapter: "tour.chap.mech", sel: "#perturbList, #secPerturb", task: "sim", open: "", view: "global", showScenario: "Hypoxia+PDK1 · Gln", compareWith: "Hypoxia · Gln" },
      { id: "demo.trace.idh1", chapter: "tour.chap.mech", sel: "#details", task: "cmp", showScenario: "Hypoxia+PDK1 · Gln", compareWith: "Hypoxia · Gln", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR00710", tryIt: { sel: "#map, #details button, #details .linkish", event: "click" } },
      { id: "demo.trace.citPdk", chapter: "tour.chap.mech", sel: "#details", task: "cmp", showScenario: "Hypoxia+PDK1 · Gln", compareWith: "Hypoxia · Gln", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", cmpView: "ab", selectMet: "citrate", scrollDetails: "#detCmp" },
      { id: "demo.trace.lipo", chapter: "tour.chap.mech", sel: "#details", task: "cmp", showScenario: "Hypoxia+PDK1 · Gln", compareWith: "Normoxia · Gln", open: "", view: "sub", pathway: "Fatty acid biosynthesis", cmpView: "ab", selectMet: "palmitate", scrollDetails: "#detCmp" },
      { id: "demo.trace.vhl", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", showScenario: "Normoxia+PDK1 · Gln", compareWith: "Normoxia · Gln", cmpView: "ab", selectMet: "citrate", scrollDetails: "#detCmp" },
      { id: "demo.trace.pools", chapter: "tour.chap.beyond", sel: "#poolDiffBox, #poolSummary, #details", task: "cmp", open: "", view: "global", showScenario: "Hypoxia+PDK1 · Glc", compareWith: "Normoxia · Glc", layer: "pools" },
      { id: "demo.trace.6", chapter: "tour.chap.design", sel: "#secDesign", task: "cmp", open: "", view: "global", showScenario: "Normoxia · Glc", compareWith: "", layer: "flux" },
      { id: "demo.trace.designSetup", chapter: "tour.chap.design", sel: "#desCfg, #designBtn", task: "cmp", open: "design", designMode: "B", designRxn: "MAR08971", designAutoRun: false },
      { id: "demo.trace.designRes", chapter: "tour.chap.design", sel: "#desHeatWrap, #designBtn", task: "cmp", open: "design", designMode: "B", designRxn: "MAR08971", designAutoRun: true, designPreset: "data/demos/design_trace_g6pd.json", scrollBlock: "end", tryIt: { sel: ".des-heat td[data-cell], [data-applytr]", event: "click" } },
      { id: "demo.trace.8", chapter: "tour.chap.verdict", sel: "#details", task: "cmp", open: "", view: "global" },
    ],
  },
  {
    id: "exo",
    category: "metab",
    tags: ["exometab", "flux", "compare"],
    docs: "exometabolomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_exo.json",
    cite: "Dietmair et al., PLoS ONE 7:e43394 (2012), CC BY 4.0: Table 2 (exchange rates of a Hek293F parent and its dAb-Fc producer, three bioreactors each) and Table S1 (514 pg dry mass per cell). The spent-medium time course is rebuilt from those rates (tools/validation/dietmair2012_exo.mjs); the paper publishes rates, not concentrations.",
    actions: [],
    steps: [
      { id: "demo.exo.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "", compareWith: "" },
      { id: "demo.exo.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.exo.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "" },
      { id: "demo.exo.open", chapter: "tour.chap.setup", sel: "#exoOpen", task: "data", open: "" },
      { id: "demo.exo.how", chapter: "tour.chap.setup", sel: "#exoDialog .rna-how", open: "exo", expand: "#exoDialog .rna-how" },
      { id: "demo.exo.table", chapter: "tour.chap.setup", sel: "#exoText", open: "exo" },
      { id: "demo.exo.gdw", chapter: "tour.chap.setup", sel: "#exoGdw", open: "exo", tryIt: { sel: "#exoGdw", event: "input" } },
      { id: "demo.exo.rates", chapter: "tour.chap.data", sel: "#exoRates", open: "exo", exoCond: "parent" },
      { id: "demo.exo.mu", chapter: "tour.chap.data", sel: "#exoMu", open: "exo" },
      { id: "demo.exo.fit", chapter: "tour.chap.data", sel: "#exoFit", open: "exo", exoCheck: true },
      { id: "demo.exo.prod", chapter: "tour.chap.data", sel: "#exoRates", open: "exo", exoCond: "producer" },
      { id: "demo.exo.prodFit", chapter: "tour.chap.data", sel: "#exoFit", open: "exo", exoCheck: true },
      { id: "demo.exo.apply", chapter: "tour.chap.run", sel: "#exoApply", open: "exo" },
      { id: "demo.exo.our", chapter: "tour.chap.run", sel: "#details", task: "sim", open: "", view: "global", showScenario: "Parent (Table 2)", compareWith: "" },
      { id: "demo.exo.ngam", chapter: "tour.chap.run", sel: "#details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Parent · maintenance 0.55", compareWith: "Parent (Table 2)" },
      { id: "demo.exo.lines", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "flux", cmpView: "ab", showScenario: "Producer · maintenance 0.55", compareWith: "Parent · maintenance 0.55", selectRxn: "MAR04368" },
      { id: "demo.exo.limit", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "global", showScenario: "Parent (Table 2)", compareWith: "" },
      { id: "demo.exo.gln", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Producer · glutamine unpinned", compareWith: "Producer (Table 2)" },
      { id: "demo.exo.nadph", chapter: "tour.chap.limits", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Pentose phosphate pathway", layer: "flux", cmpView: "ab", showScenario: "Producer · maintenance 0.55", compareWith: "Parent · maintenance 0.55", selectRxn: "MAR08971" },
      { id: "demo.exo.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "mtb",
    category: "metab",
    tags: ["metabolomics", "thermo", "compare"],
    docs: "metabolomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_mtb.json",
    cite: "Dietmair et al., PLoS ONE 7:e43394 (2012), CC BY 4.0: all 52 intracellular metabolites of Table S3 (producer and parent HEK293, means at 30, 43, 51 and 67 h), compared with their Table 3; the flux scenarios come from example 3 (their Table 2).",
    actions: [],
    steps: [
      { id: "demo.mtb.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", compareWith: "" },
      { id: "demo.mtb.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.mtb.open", chapter: "tour.chap.setup", sel: "#mtbOpen", task: "data", open: "" },
      { id: "demo.mtb.how", chapter: "tour.chap.setup", sel: "#mtbDialog .rna-how", open: "mtb", expand: "#mtbDialog .rna-how" },
      { id: "demo.mtb.table", chapter: "tour.chap.setup", sel: "#mtbText", open: "mtb" },
      { id: "demo.mtb.pattern", chapter: "tour.chap.setup", sel: "#mtbPatA", open: "mtb" },
      { id: "demo.mtb.stats", chapter: "tour.chap.data", sel: "#mtbOut", open: "mtb" },
      { id: "demo.mtb.unmapped", chapter: "tour.chap.data", sel: "#mtbUnmappedBox", open: "mtb", expand: "#mtbUnmappedBox" },
      { id: "demo.mtb.charge", chapter: "tour.chap.read", sel: "#mtbOut", open: "mtb" },
      { id: "demo.mtb.overlay", chapter: "tour.chap.read", sel: "#map", task: "data", open: "", view: "sub", pathway: "Purine metabolism", layer: "mtb", selectMet: "AMP" },
      { id: "demo.mtb.kinase", chapter: "tour.chap.mech", sel: "#mtbOut", open: "mtb" },
      { id: "demo.mtb.gln", chapter: "tour.chap.mech", sel: "#map", task: "data", open: "", view: "sub", pathway: "Arginine and proline metabolism", layer: "mtb", selectMet: "glutamine" },
      { id: "demo.mtb.udp", chapter: "tour.chap.limits", sel: "#map", task: "data", open: "", view: "sub", pathway: "Starch and sucrose metabolism", layer: "mtb", selectMet: "UDP-glucuronate" },
      { id: "demo.mtb.glyc", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "flux", cmpView: "ab", showScenario: "Producer fluxes (example 3)", compareWith: "Parent fluxes (example 3)", selectRxn: "MAR04379" },
      { id: "demo.mtb.omics", chapter: "tour.chap.beyond", sel: "#details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Producer fluxes (example 3)", compareWith: "Parent fluxes (example 3)" },
      { id: "demo.mtb.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "cmp", open: "", view: "global" },
    ],
  },
  {
    id: "rna",
    category: "rnaseq",
    tags: ["rnaseq", "celltype", "knockout"],
    docs: "userdata",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_rna.json",
    cite: "DepMap Public 26Q3 (CC BY 4.0): RNA-seq of HCT116 (ACH-000971), 2,848 Human-GEM genes, and its CRISPR screen (Chronos). Question and benchmark after Opdam et al., Cell Systems 4:318 (2017). Numbers from tools/validation/rnaseq_hct116_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.rna.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "", compareWith: "" },
      { id: "demo.rna.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.rna.open", chapter: "tour.chap.data", sel: "#rnaOpen", task: "data", open: "" },
      { id: "demo.rna.how", chapter: "tour.chap.data", sel: "#rnaDialog .rna-how", open: "rna", expand: "#rnaDialog .rna-how" },
      { id: "demo.rna.table", chapter: "tour.chap.data", sel: "#rnaParsed", open: "rna" },
      { id: "demo.rna.cutoff", chapter: "tour.chap.run", sel: "#rnaInfo", open: "rna" },
      { id: "demo.rna.build", chapter: "tour.chap.run", sel: "#rnaBuild", open: "rna" },
      { id: "demo.rna.rescued", chapter: "tour.chap.read", sel: "#secContext", task: "sim", open: "", expand: "#secContext .ctx-rescued" },
      { id: "demo.rna.glyc", chapter: "tour.chap.read", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "flux", selectRxn: "MAR04379" },
      { id: "demo.rna.pump", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Transport reactions", layer: "flux", selectRxn: "MAR05429" },
      { id: "demo.rna.thr", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Folate metabolism", layer: "flux", cmpView: "ab", showScenario: "HCT116 · DepMap RNA, 5 TPM", compareWith: "HCT116 · DepMap RNA, 1 TPM", selectRxn: "MAR04448" },
      { id: "demo.rna.hpa", chapter: "tour.chap.mech", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "HCT 116 · HPA catalogue", compareWith: "" },
      { id: "demo.rna.screen", chapter: "tour.chap.beyond", sel: "#simScreens", task: "sim", open: "", view: "global", showScenario: "HCT116 · DepMap RNA, 1 TPM", compareWith: "", expand: "#simScreens" },
      { id: "demo.rna.misses", chapter: "tour.chap.beyond", sel: "#simScreens", task: "sim", open: "", expand: "#simScreens" },
      { id: "demo.rna.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.rna.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global" },
    ],
  },
  {
    id: "reg",
    category: "rnaseq",
    tags: ["rnaseq", "regulators"],
    docs: "regulators",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_reg.json",
    cite: "Iyer, Pal et al., mSystems 6:e00001-21 (2021): E. coli K-12 MG1655 ΔarcA vs wild type, anaerobic M9 glucose, n = 2 (NCBI GEO GSE153906 raw counts; all 4,186 expressed genes). Regulators from RegulonDB v14.5.1. Numbers from tools/validation/reg_arca_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.reg.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global" },
      { id: "demo.reg.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.reg.open", chapter: "tour.chap.data", sel: "#regOpen", task: "data", open: "" },
      { id: "demo.reg.how", chapter: "tour.chap.data", sel: "#regDialog .rna-how", open: "reg", expand: "#regDialog .rna-how" },
      { id: "demo.reg.table", chapter: "tour.chap.data", sel: "#regText", open: "reg" },
      { id: "demo.reg.net", chapter: "tour.chap.data", sel: "#regMeta", open: "reg" },
      { id: "demo.reg.run", chapter: "tour.chap.run", sel: "#regOut", open: "reg" },
      { id: "demo.reg.shadow", chapter: "tour.chap.read", sel: "#regOut", open: "reg" },
      { id: "demo.reg.paper", chapter: "tour.chap.read", sel: "#regOut", open: "reg" },
      { id: "demo.reg.bar", chapter: "tour.chap.read", sel: "#secRna", task: "data", open: "" },
      { id: "demo.reg.tca", chapter: "tour.chap.mech", sel: "#details", task: "data", open: "", view: "sub", pathway: "Citric Acid Cycle", layer: "rna", selectRxn: "AKGDH" },
      { id: "demo.reg.unused", chapter: "tour.chap.mech", sel: "#details", task: "data", open: "", view: "sub", pathway: "Citric Acid Cycle", layer: "rna", selectRxn: "FRD2" },
      { id: "demo.reg.growth", chapter: "tour.chap.beyond", intro: true, open: "", view: "global" },
      { id: "demo.reg.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.reg.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global" },
    ],
  },
  {
    // The only fully paired multi-omic experiment we could find where both halves are public, from the same
    // laboratory, on the same strains, under the same conditions -- and where the sample names even match.
    // Its value as a worked example is the control built into the design: each double mutant lacks two of
    // the three global anaerobic regulators, so the right answer differs in each contrast and is falsifiable.
    id: "multi",
    category: "rnaseq",
    tags: ["multiomics", "regulators", "metabolomics"],
    needs: { model: "ecoli-gem" },
    docs: "regulators",
    sessionFile: "data/demos/session_multi.json",
    cite: "Iyer, Pal & Venkatesh, Microbiol Spectr 11:e02101-22 (2023): E. coli K-12 MG1655 ΔarcA Δihf vs wild type, anaerobic glucose minimal medium; RNA-seq (NCBI GEO GSE195954, all 4,137 expressed genes) and intracellular metabolomics (Metabolomics Workbench ST002076) of the same strains. Numbers from tools/validation/multi_ai_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.multi.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "", compareWith: "" },
      { id: "demo.multi.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.multi.open", chapter: "tour.chap.data", sel: "#mtbOpen", task: "data", open: "" },
      { id: "demo.multi.panel", chapter: "tour.chap.data", sel: "#mtbText", open: "mtb" },
      { id: "demo.multi.mtb", chapter: "tour.chap.data", sel: "#mtbOut", open: "mtb" },
      { id: "demo.multi.rna", chapter: "tour.chap.data", sel: "#regText", open: "reg" },
      { id: "demo.multi.run", chapter: "tour.chap.run", sel: "#regOut", open: "reg" },
      { id: "demo.multi.controls", chapter: "tour.chap.read", sel: "#regOut", open: "reg" },
      { id: "demo.multi.ihf", chapter: "tour.chap.read", sel: "#regOut", open: "reg" },
      { id: "demo.multi.puu", chapter: "tour.chap.mech", sel: "#details", task: "data", open: "", view: "sub", pathway: "Alternate Carbon Metabolism", layer: "multiomics", selectRxn: "GGGABAH" },
      { id: "demo.multi.gad", chapter: "tour.chap.mech", sel: "#details", task: "data", open: "", view: "sub", pathway: "Glutamate Metabolism", layer: "multiomics", selectRxn: "GLUDC" },
      { id: "demo.multi.growth", chapter: "tour.chap.beyond", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", layer: "flux", cmpView: "ab", showScenario: "ΔarcA Δihf: glucose uptake −13 %", compareWith: "Wild type" },
      { id: "demo.multi.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global", showScenario: "Wild type", compareWith: "" },
      { id: "demo.multi.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global" },
    ],
  },
  {
    id: "pools",
    category: "core",
    tags: ["thermo", "pools"],
    docs: "pools",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_pools.json",
    cite: "Max-min Driving Force: Noor et al., PLoS Comput Biol 10:e1003483 (2014), doi 10.1371/journal.pcbi.1003483. Measured concentrations: Bennett et al., Nat Chem Biol 5:593–599 (2009), doi 10.1038/nchembio.186, Table 1 (aerobic glucose-fed E. coli). E. coli iML1515, aerobic M9 glucose. Numbers from tools/validation/pools_mdf_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.pools.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "", compareWith: "" },
      { id: "demo.pools.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.pools.method", chapter: "tour.chap.setup", sel: "#secPools", task: "sim", open: "" },
      { id: "demo.pools.run", chapter: "tour.chap.run", sel: "#poolSummary, #details", task: "sim", open: "", view: "global", layer: "pools" },
      { id: "demo.pools.limiting", chapter: "tour.chap.read", sel: "#poolSummary, #details", task: "sim", open: "" },
      { id: "demo.pools.lipid", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Membrane Lipid Metabolism", layer: "pools", selectRxn: "ACACT7r" },
      { id: "demo.pools.fadoff", chapter: "tour.chap.mech", sel: "#poolSummary, #details", task: "sim", open: "", view: "global", layer: "pools", showScenario: "FadR regulon off (glucose)" },
      { id: "demo.pools.glyc", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis/Gluconeogenesis", layer: "pools", selectRxn: "GAPD" },
      { id: "demo.pools.tca", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Citric Acid Cycle", layer: "pools", selectRxn: "MDH" },
      { id: "demo.pools.bennett", chapter: "tour.chap.beyond", intro: true, open: "", view: "global" },
      { id: "demo.pools.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.pools.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global" },
    ],
  },
  {
    id: "cordero",
    category: "rnaseq",
    tags: ["rnaseq", "celltype", "objectives", "compare"],
    docs: "userdata",
    needs: { model: "fruitfly-gem" },
    sessionFile: "data/demos/session_cordero_fly.json",
    cite: "Bellec K et al., Cell Reports 45:117186 (2026), doi 10.1016/j.celrep.2026.117186 (PMC13201213). RNA-seq: GEO GSE253624 (FACS-sorted esg+ ISC/EB, control vs aub-RNAi x 5 % sucrose vs P. entomophila 16 h, n = 2), salmon TPM. Fruitfly-GEM 1.7.0, Drosophila hemolymph medium. Tables and cell types: MetfluxTools cordero_fly/; numbers: tools/validation/cordero_fly_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.cordero.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "Biomass · control · P. entomophila", compareWith: "Biomass · control · sucrose 5 %" },
      { id: "demo.cordero.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.cordero.data", chapter: "tour.chap.data", sel: "#secRna", task: "data", open: "", view: "global" },
      { id: "demo.cordero.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.cordero.run", chapter: "tour.chap.run", sel: "#secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Biomass · control · P. entomophila", compareWith: "Biomass · control · sucrose 5 %" },
      { id: "demo.cordero.proline", chapter: "tour.chap.read", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Arginine and proline metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR08611", showScenario: "Biomass · control · P. entomophila", compareWith: "Biomass · control · sucrose 5 %" },
      { id: "demo.cordero.slga", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Arginine and proline metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR08611" },
      { id: "demo.cordero.rna", chapter: "tour.chap.read", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Pyrimidine metabolism", cmpView: "ab", layer: "rna", selectRxn: "MAR04575", showScenario: "Biomass · control · P. entomophila", compareWith: "Biomass · control · sucrose 5 %" },
      { id: "demo.cordero.reg", chapter: "tour.chap.read", sel: "#regOut", open: "reg" },
      { id: "demo.cordero.dcyt", chapter: "tour.chap.beyond", sel: "#secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Deoxycytidine · control · P. entomophila", compareWith: "Deoxycytidine · control · sucrose 5 %" },
      { id: "demo.cordero.aub", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Arginine and proline metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR08611", showScenario: "Deoxycytidine · aub-RNAi · P. ent.", compareWith: "Deoxycytidine · aub-RNAi · sucrose 5 %" },
      { id: "demo.cordero.robust", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.cordero.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.cordero.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global", showScenario: "Biomass · control · P. entomophila", compareWith: "Biomass · control · sucrose 5 %" },
    ],
  },
  {
    id: "ecoliAce",
    category: "proteomics",
    tags: ["proteomics", "compare", "knockout"],
    docs: "proteomics",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_schmidt2016_acetate.json",
    cite: "Schmidt et al. (2016), Nat Biotechnol 34:104–110 (doi 10.1038/nbt.3418, PMC4888949): absolute proteome of E. coli BW25113 in 22 conditions; here M9 glucose (0.58 h⁻¹) vs M9 acetate (0.30 h⁻¹). AckA/Pta isozymes: Brinsmade & Escalante-Semerena (2004), J Bacteriol 186:1890 (PMC355984, EutD); Sheppard & Roth (1994), J Bacteriol 176:1287 (PMC205191, eut induction needs ethanolamine and B12); Lawrence & Roth (1995), J Bacteriol 177:6371 (PMC177486, E. coli makes B12 only from cobinamide); Hesslinger et al. (1998), Mol Microbiol 27:477 (TdcD, anaerobic threonine pathway); Marolewski et al. (1994), Biochemistry 33:2531 (PurT acetate kinase reaction). Numbers: MetfluxTools validation/schmidt_acetate_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.ecoliAce.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.prot", chapter: "tour.chap.data", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ecoliAce.run", chapter: "tour.chap.run", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.o2", chapter: "tour.chap.read", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Acetate · O2 uptake up to 20", compareWith: "Acetate · Schmidt medium" },
      { id: "demo.ecoliAce.tca", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Citric Acid Cycle", cmpView: "ab", layer: "flux", selectRxn: "ICDHyr", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.shunt", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Anaplerotic Reactions", cmpView: "ab", layer: "flux", selectRxn: "ICL", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.aceA", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Pyruvate Metabolism", cmpView: "ab", layer: "flux", selectRxn: "POR5", showScenario: "Acetate · aceA knocked out, PFOR left on", compareWith: "Acetate · aceA knocked out" },
      { id: "demo.ecoliAce.acs", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Pyruvate Metabolism", cmpView: "ab", layer: "flux", selectRxn: "ACS", showScenario: "Acetate · Acs only (AckA-Pta blocked)", compareWith: "Acetate · Schmidt medium" },
      { id: "demo.ecoliAce.agree", chapter: "tour.chap.read", intro: true, open: "", view: "global", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
      { id: "demo.ecoliAce.caps", chapter: "tour.chap.limits", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ecoliAce.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.ecoliAce.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global", showScenario: "Acetate · Schmidt medium", compareWith: "Glucose · Schmidt medium" },
    ],
  },
  {
    id: "yeastBasal",
    category: "proteomics",
    tags: ["proteomics", "compare", "flux"],
    docs: "proteomics",
    needs: { model: "yeast-gem" },
    sessionFile: "data/demos/session_gecko_yeast.json",
    cite: "Lahtvee et al. (2017), Cell Syst 4:495–504 (doi 10.1016/j.cels.2017.03.003): absolute proteome (mg/gDW) and exchange rates of S. cerevisiae CEN.PK113-7D in a glucose-limited chemostat at D = 0.1 h⁻¹, as redistributed by the GECKO toolbox (SysBioChalmers/GECKO); chemostat series of van Hoek et al. (1998), Appl Environ Microbiol 64:4226. Numbers: MetfluxTools validation/lahtvee_yeast_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.yeastBasal.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.run", chapter: "tour.chap.run", sel: "#details", task: "sim", open: "", view: "global", layer: "flux", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.pinned", chapter: "tour.chap.read", sel: "#secMeasured, #secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Chemostat 0.10 · all rates ±20 %", compareWith: "Chemostat 0.10 · glucose 1.1" },
      { id: "demo.yeastBasal.prot", chapter: "tour.chap.data", sel: "#protOut", open: "prot", protTab: "basal" },
      { id: "demo.yeastBasal.glyc", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", layer: "flux", selectRxn: "r_0486", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.ferment", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", layer: "flux", selectRxn: "r_0959", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.kapp", chapter: "tour.chap.read", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Oxidative phosphorylation", layer: "flux", selectRxn: "r_0438", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
      { id: "demo.yeastBasal.crabtree", chapter: "tour.chap.beyond", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "Chemostat 0.35 · O2 free", compareWith: "Chemostat 0.10 · glucose 1.1" },
      { id: "demo.yeastBasal.o2cap", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", cmpView: "ab", layer: "flux", selectRxn: "r_0959", showScenario: "Chemostat 0.35 · O2 5.1 (measured)", compareWith: "Chemostat 0.35 · O2 free" },
      { id: "demo.yeastBasal.why", chapter: "tour.chap.beyond", intro: true, open: "", view: "global", showScenario: "Chemostat 0.35 · O2 5.1 (measured)", compareWith: "Chemostat 0.10 · glucose 1.1" },
      { id: "demo.yeastBasal.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.yeastBasal.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global", showScenario: "Chemostat 0.10 · glucose 1.1", compareWith: "" },
    ],
  },
  {
    id: "ecoliLb",
    category: "proteomics",
    tags: ["proteomics", "compare", "flux"],
    docs: "proteomics",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_schmidt2016_lb.json",
    cite: "Schmidt et al. (2016), Nat Biotechnol 34:104–110 (doi 10.1038/nbt.3418, PMC4888949): absolute proteome of E. coli BW25113 in 22 conditions; here M9 glucose (0.58 h⁻¹) vs LB Miller (1.90 h⁻¹). Numbers: MetfluxTools validation/schmidt_lb_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.ecoliLb.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.run", chapter: "tour.chap.run", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.ceil", chapter: "tour.chap.read", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "LB · amino acids ×2, O2 free", compareWith: "LB Miller" },
      { id: "demo.ecoliLb.prot", chapter: "tour.chap.data", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ecoliLb.his", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Histidine Metabolism", cmpView: "ab", layer: "flux", selectRxn: "ATPPRT", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.dap", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Threonine and Lysine Metabolism", cmpView: "ab", layer: "flux", selectRxn: "DHDPS", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.agree", chapter: "tour.chap.read", intro: true, open: "", view: "global", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.catab", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycine and Serine Metabolism", cmpView: "ab", layer: "flux", selectRxn: "SERD_L", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.ribo", chapter: "tour.chap.beyond", intro: true, open: "", view: "global", showScenario: "LB Miller", compareWith: "M9 glucose" },
      { id: "demo.ecoliLb.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.ecoliLb.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global", showScenario: "LB Miller", compareWith: "M9 glucose" },
    ],
  },
  {
    id: "ccleKeap1",
    category: "proteomics",
    tags: ["proteomics", "multiomics", "metabolomics", "rnaseq", "compare"],
    docs: "proteomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_ccle_keap1.json",
    cite: "Nusinow et al. (Cell 180:387–402, 2020) CCLE proteomics + Li et al. (Nat. Med. 25:850–860, 2019) CCLE metabolomics + DepMap RNA-seq: 5 KEAP1-mutant vs. 5 KEAP1-WT NSCLC lines on RPMI-1640. Numbers from tools/validation/ccle_keap1_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.ccleKeap1.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global" },
      { id: "demo.ccleKeap1.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.ccleKeap1.med", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.ccleKeap1.prot", chapter: "tour.chap.read", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ccleKeap1.reg", chapter: "tour.chap.read", sel: "#regOut", open: "reg" },
      { id: "demo.ccleKeap1.coex", chapter: "tour.chap.beyond", sel: "#rnaParsed", open: "rna" },
      { id: "demo.ccleKeap1.mtb", chapter: "tour.chap.read", sel: "#mtbOut", open: "mtb" },
      { id: "demo.ccleKeap1.caps", chapter: "tour.chap.mech", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", scrollDetails: "#sumCards" },
      { id: "demo.ccleKeap1.gsh", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Alanine, aspartate and glutamate metabolism", showScenario: "NSCLC KEAP1-mut · xCT + ROS stress", compareWith: "NSCLC KEAP1-WT (RPMI-1640)", cmpView: "ab", layer: "flux", selectRxn: "MAR03870" },
      { id: "demo.ccleKeap1.ppp", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Pentose phosphate pathway", cmpView: "ab", layer: "flux", selectRxn: "MAR08971" },
      { id: "demo.ccleKeap1.multi", chapter: "tour.chap.beyond", sel: "#details", task: "data", open: "", view: "global", layer: "multiomics" },
      { id: "demo.ccleKeap1.verdict", chapter: "tour.chap.verdict", sel: "#secCompare", task: "cmp", open: "", view: "global" },
    ],
  },
  {
    id: "cptacCcrcc",
    category: "proteomics",
    tags: ["proteomics", "phospho", "multiomics", "metabolomics", "compare"],
    docs: "proteomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_cptac_ccrcc.json",
    cite: "Clark et al. (2019), Cell 179:964 (doi 10.1016/j.cell.2019.10.007, PMC7331093): CPTAC proteome, phosphoproteome and RNA-seq of 110 ccRCC tumours and 84 normal adjacent tissues (UMich/WashU tables, Zenodo 8034305). Hakimi et al. (2016), Cancer Cell 29:104 (PMC4809063): metabolomics of 138 tumour/normal pairs. Numbers: MetfluxTools validation/clark_ccrcc_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.cptacCcrcc.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "ccRCC · respiration + PDH capped", compareWith: "Kidney NAT (Plasmax)" },
      { id: "demo.cptacCcrcc.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "Kidney NAT (Plasmax)", compareWith: "" },
      { id: "demo.cptacCcrcc.medium", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global", showScenario: "Kidney NAT (Plasmax)", compareWith: "" },
      { id: "demo.cptacCcrcc.prot", chapter: "tour.chap.data", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.cptacCcrcc.rna", chapter: "tour.chap.data", intro: true, open: "", view: "global" },
      { id: "demo.cptacCcrcc.design", chapter: "tour.chap.design", sel: "#secPerturb", task: "sim", open: "", view: "global", showScenario: "ccRCC · respiration + PDH capped", compareWith: "Kidney NAT (Plasmax)" },
      { id: "demo.cptacCcrcc.run", chapter: "tour.chap.run", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "ccRCC · respiration + PDH capped", compareWith: "Kidney NAT (Plasmax)" },
      { id: "demo.cptacCcrcc.oxphos", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Oxidative phosphorylation", cmpView: "ab", layer: "flux", selectRxn: "MAR06921", showScenario: "ccRCC · respiration + PDH capped", compareWith: "Kidney NAT (Plasmax)" },
      { id: "demo.cptacCcrcc.ldh", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", cmpView: "ab", layer: "flux", selectRxn: "MAR04388", showScenario: "ccRCC · respiration + PDH capped", compareWith: "Kidney NAT (Plasmax)" },
      { id: "demo.cptacCcrcc.pdh", chapter: "tour.chap.read", sel: "#cmpExchanges, #details", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux", showScenario: "ccRCC · PDH capped only", compareWith: "Kidney NAT (Plasmax)" },
      { id: "demo.cptacCcrcc.mtb", chapter: "tour.chap.data", sel: "#mtbOut", open: "mtb" },
      { id: "demo.cptacCcrcc.phospho", chapter: "tour.chap.data", sel: "#protOut", open: "prot", protTab: "phospho" },
      { id: "demo.cptacCcrcc.kidney", chapter: "tour.chap.beyond", intro: true, open: "", view: "global" },
      { id: "demo.cptacCcrcc.limits", chapter: "tour.chap.limits", intro: true, open: "", view: "global" },
      { id: "demo.cptacCcrcc.verdict", chapter: "tour.chap.verdict", intro: true, open: "", view: "global", showScenario: "ccRCC · respiration + PDH capped", compareWith: "Kidney NAT (Plasmax)" },
    ],
  },
  {
    id: "dynPulse",
    category: "dynamic",
    tags: ["dynamic", "13c", "events", "compare"],
    docs: "modes",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_dyn_pulse.json",
    cite: "Yuan, Bennett & Rabinowitz (Nat. Protoc. 3:1328–1340, 2008, doi 10.1038/nprot.2008.131) & Buescher et al. (Curr. Opin. Biotechnol. 34:189–201, 2015) for Kinetic Flux Profiling (KFP) methodology; Jain et al. (Science 336:1040, 2012) for NCI-60 exchange rates. Synthetic in silico KFP [U-13C6]glucose pulse–chase benchmark in human A-549 cells (Human-GEM). Numbers: tools/validation/dyn_pulse_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.dynPulse.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "A-549 · NCI-60, pool 5 µmol/gDW", compareWith: "Same flux · pool 20 µmol/gDW" },
      { id: "demo.dynPulse.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "A-549 · NCI-60, pool 5 µmol/gDW", compareWith: "Same flux · pool 20 µmol/gDW" },
      { id: "demo.dynPulse.dyn", chapter: "tour.chap.setup", sel: "#dynSection", task: "sim", open: "", view: "global" },
      { id: "demo.dynPulse.events", chapter: "tour.chap.setup", sel: "#secEvents", task: "sim", open: "", view: "global" },
      { id: "demo.dynPulse.early", chapter: "tour.chap.run", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "label", frameTime: 0.08, selectMet: "glucose-6-phosphate" },
      { id: "demo.dynPulse.endpulse", chapter: "tour.chap.labels", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", layer: "label", frameTime: 1.0, selectMet: "citrate" },
      { id: "demo.dynPulse.invert", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "label", frameTime: 1.04, selectMet: "pyruvate" },
      { id: "demo.dynPulse.overshoot", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", layer: "label", frameTime: 1.60, selectMet: "malate" },
      { id: "demo.dynPulse.timeplot", chapter: "tour.chap.beyond", sel: "#plotDock", task: "cmp", open: "", view: "global", frameTime: 1.04, showScenario: "A-549 · NCI-60, pool 5 µmol/gDW", compareWith: "Same flux · pool 20 µmol/gDW", plot: { series: [{ k: "met", id: "MAM01968c", q: "label" }, { k: "met", id: "MAM02819c", q: "label" }, { k: "met", id: "MAM01307c", q: "label" }, { k: "met", id: "MAM01587m", q: "label" }] } },
      { id: "demo.dynPulse.fluxcmp", chapter: "tour.chap.beyond", sel: "#plotDock", task: "cmp", open: "", view: "global", frameTime: 1.0, showScenario: "A-549 · NCI-60, pool 5 µmol/gDW", compareWith: "Unconstrained pFBA · pool 5 µmol/gDW", plot: { series: [{ k: "met", id: "MAM01968c", q: "label" }, { k: "met", id: "MAM02819c", q: "label" }, { k: "met", id: "MAM01587m", q: "label" }, { k: "met", id: "MAM02439m", q: "label" }] } },
      { id: "demo.dynPulse.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "cmp", open: "", view: "global", plot: false, frameTime: 1.0, showScenario: "A-549 · NCI-60, pool 5 µmol/gDW", compareWith: "Same flux · pool 20 µmol/gDW" },
    ],
  },
  {
    id: "dynEcoli",
    category: "dynamic",
    tags: ["dynamic", "diauxic", "flux", "compare"],
    docs: "modes",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_dyn_ecoli.json",
    cite: "Varma & Palsson (Appl. Environ. Microbiol. 60:3724–3731, 1994, doi 10.1128/aem.60.10.3724-3731.1994, PMC201879): measured uptake ceilings of E. coli W3110 and acetate secretion and re-use in aerobic batch; Enjalbert et al. (J. Bacteriol. 197:3173–3181, 2015, doi 10.1128/JB.00128-15, PMC4560281): after glucose runs out acetate is consumed without growth until the glyoxylate shunt is induced; Crown et al. (Metab. Eng. 28:151, 2015): acetate and O2 per glucose by 13C-MFA; Millard et al. (eLife 10:e63661, 2021): overflow with oxygen in excess. Numbers: tools/validation/varma_dfba_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.dynEcoli.intro", intro: true, open: "", view: "global", chapter: "tour.chap.q" },
      { id: "demo.dynEcoli.ctx", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "Batch · O2 cap 15 (Varma)", compareWith: "", chapter: "tour.chap.setup" },
      { id: "demo.dynEcoli.medium", sel: "#secMedium", task: "sim", open: "", view: "global", chapter: "tour.chap.setup" },
      { id: "demo.dynEcoli.dyn", sel: "#dynSection", task: "sim", open: "", view: "global", chapter: "tour.chap.setup" },
      { id: "demo.dynEcoli.overflow", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Pyruvate Metabolism", frameTime: 1.07, selectRxn: "PTAr", chapter: "tour.chap.run" },
      { id: "demo.dynEcoli.oxygen", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Pyruvate Metabolism", cmpView: "ab", layer: "flux", frameTime: 1.07, selectRxn: "PTAr", showScenario: "O2 cap doubled (30)", compareWith: "Batch · O2 cap 15 (Varma)", chapter: "tour.chap.mech" },
      { id: "demo.dynEcoli.shift", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Pyruvate Metabolism", frameTime: 2.35, selectRxn: "PTAr", showScenario: "Batch · O2 cap 15 (Varma)", compareWith: "", chapter: "tour.chap.read" },
      { id: "demo.dynEcoli.acetate", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Pyruvate Metabolism", frameTime: 2.56, selectRxn: "PTAr", chapter: "tour.chap.read" },
      { id: "demo.dynEcoli.shunt", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Anaplerotic Reactions", frameTime: 2.56, selectRxn: "ICL", chapter: "tour.chap.mech" },
      { id: "demo.dynEcoli.enjalbert", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Anaplerotic Reactions", cmpView: "ab", layer: "flux", frameTime: 2.56, selectRxn: "ICL", showScenario: "Shunt not induced (aceA off)", compareWith: "Batch · O2 cap 15 (Varma)", chapter: "tour.chap.beyond" },
      { id: "demo.dynEcoli.end", sel: "#timeline", task: "sim", open: "", view: "global", frameTime: 3.2, showScenario: "Batch · O2 cap 15 (Varma)", compareWith: "", chapter: "tour.chap.limits" },
      { id: "demo.dynEcoli.limits", sel: "#details", task: "sim", open: "", view: "global", chapter: "tour.chap.limits" },
      { id: "demo.dynEcoli.verdict", sel: "#details", task: "sim", open: "", view: "global", chapter: "tour.chap.verdict" },
    ],
  },
  {
    id: "dynYeast",
    category: "dynamic",
    tags: ["dynamic", "diauxic", "events", "compare"],
    docs: "modes",
    needs: { model: "yeast-gem" },
    sessionFile: "data/demos/session_dyn_yeast.json",
    cite: "van Hoek, van Dijken & Pronk (Appl. Environ. Microbiol. 64:4226–4233, 1998, doi 10.1128/aem.64.11.4226-4233.1998), Zampar et al. (Mol. Syst. Biol. 9:651, 2013) & De Deken (J. Gen. Microbiol. 44:149, 1966): S. cerevisiae CEN.PK113-7D Crabtree overflow, diauxic ethanol respiration, ICL1 glyoxylate-shunt requirement, sub-critical respiration and fed-batch glucose pulse at t = 7.5 h. Numbers: tools/validation/dyn_yeast_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.dynYeast.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "Sub-critical glucose (pure respiration)" },
      { id: "demo.dynYeast.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "Sub-critical glucose (pure respiration)" },
      { id: "demo.dynYeast.med", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.dynYeast.events", chapter: "tour.chap.setup", sel: "#secEvents", task: "sim", open: "", view: "global" },
      { id: "demo.dynYeast.phase1", chapter: "tour.chap.run", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", layer: "flux", frameTime: 1.88, selectRxn: "r_0959", showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "" },
      { id: "demo.dynYeast.resp", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", cmpView: "ab", layer: "flux", frameTime: 1.88, selectRxn: "r_0959", showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "Sub-critical glucose (pure respiration)" },
      { id: "demo.dynYeast.shift", chapter: "tour.chap.read", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", layer: "flux", frameTime: 4.95, selectRxn: "r_0163", showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "" },
      { id: "demo.dynYeast.shunt", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glyoxylate and dicarboxylate metabolism", layer: "flux", frameTime: 4.95, selectRxn: "r_0662" },
      { id: "demo.dynYeast.iclko", chapter: "tour.chap.beyond", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glyoxylate and dicarboxylate metabolism", cmpView: "ab", layer: "flux", frameTime: 4.95, selectRxn: "r_0662", showScenario: "ICL1 KO · no glyoxylate shunt", compareWith: "Crabtree batch + pulse (7.5 h)" },
      { id: "demo.dynYeast.pulse", chapter: "tour.chap.run", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", layer: "flux", frameTime: 7.70, selectRxn: "r_0959", showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "" },
      { id: "demo.dynYeast.timeplot", chapter: "tour.chap.read", sel: "#plotDock", task: "cmp", open: "", view: "global", frameTime: 7.70, showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "Sub-critical glucose (pure respiration)", plot: { series: [{ k: "met", id: "s_0565", q: "conc" }, { k: "met", id: "s_0681", q: "conc" }, { k: "rxn", id: "r_0959" }, { k: "rxn", id: "r_0662" }, { k: "mu" }] } },
      { id: "demo.dynYeast.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "cmp", open: "", view: "global", plot: false, frameTime: 9.5, showScenario: "Crabtree batch + pulse (7.5 h)", compareWith: "Sub-critical glucose (pure respiration)" },
    ],
  },
  {
    id: "editButyrate",
    category: "dynamic",
    tags: ["editing", "dynamic", "diauxic", "events", "compare"],
    docs: "editing",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_edit_butyrate.json",
    cite: "Katz, Grajeda-Iglesias, Agranovich et al. (PLOS Genetics 19:e1010812, 2023, doi 10.1371/journal.pgen.1010812): E. coli K-12 MG1655 butyrate secretion in LB and convergent fadR + atoC/atoS adaptation to consume butyrate under starvation. Numbers from tools/validation/katz_butyrate_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.editButyrate.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", editMode: false },
      { id: "demo.editButyrate.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", showScenario: "Adapted fadR+atoC (dFBA)", compareWith: "Ancestral WT · fad+ato off (dFBA)", editMode: false },
      { id: "demo.editButyrate.edits", chapter: "tour.chap.setup", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.editButyrate.facoae", chapter: "tour.chap.setup", sel: "#rxEqBox", open: "editRxn", editId: "FACOAE40", editMode: true },
      { id: "demo.editButyrate.fa40", chapter: "tour.chap.setup", sel: "#rxIssues", open: "editRxn", editId: "FA40ACPHi", editMode: true },
      { id: "demo.editButyrate.butct", chapter: "tour.chap.setup", sel: "#rxLb", open: "editRxn", editId: "BUTCT", editMode: true },
      { id: "demo.editButyrate.synth", chapter: "tour.chap.beyond", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", showScenario: "WT butyrate synthesis (LB, edited)", compareWith: "", scrollDetails: "#sumCards", editMode: false },
      { id: "demo.editButyrate.epistasis", chapter: "tour.chap.mech", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", showScenario: "Adapted fadR+atoC (M9 + Butyrate)", compareWith: "", scrollDetails: "#sumCards", editMode: false },
      { id: "demo.editButyrate.med", chapter: "tour.chap.setup", sel: "#secMedium", task: "sim", open: "", view: "global", showScenario: "Adapted fadR+atoC (dFBA)", compareWith: "Ancestral WT · fad+ato off (dFBA)", editMode: false },
      { id: "demo.editButyrate.events", chapter: "tour.chap.setup", sel: "#secEvents", task: "sim", open: "", view: "global", showScenario: "Adapted fadR+atoC (dFBA)", compareWith: "Ancestral WT · fad+ato off (dFBA)", editMode: false },
      { id: "demo.editButyrate.phase1", chapter: "tour.chap.run", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", frameTime: 0.60, scrollDetails: "#sumCards", editMode: false },
      { id: "demo.editButyrate.timeplot", chapter: "tour.chap.read", sel: "#plotDock", task: "cmp", open: "", view: "global", frameTime: 1.43, showScenario: "Adapted fadR+atoC (dFBA)", compareWith: "Ancestral WT · fad+ato off (dFBA)", plot: { series: [{ k: "met", id: "glc__D_e", q: "conc" }, { k: "met", id: "but_e", q: "conc" }, { k: "met", id: "ac_e", q: "conc" }, { k: "biomass" }, { k: "mu" }] }, editMode: false },
      { id: "demo.editButyrate.phase2", chapter: "tour.chap.read", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Alternate Carbon Metabolism", plot: false, frameTime: 1.43, selectRxn: "BUTCT", editMode: false },
      { id: "demo.editButyrate.betaox", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Membrane Lipid Metabolism", frameTime: 1.43, selectRxn: "ACOAD1f", editMode: false },
      { id: "demo.editButyrate.shunt", chapter: "tour.chap.beyond", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Anaplerotic Reactions", showScenario: "Adapted + aceA KO · no shunt (dFBA)", compareWith: "Adapted fadR+atoC (dFBA)", frameTime: 1.43, selectRxn: "ICL", editMode: false },
      { id: "demo.editButyrate.cost", chapter: "tour.chap.beyond", sel: "#sumCards, #details", task: "cmp", open: "", view: "global", showScenario: "Adapted fadR+atoC (dFBA)", compareWith: "Ancestral WT · fad+ato off (dFBA)", frameTime: 2.20, scrollDetails: "#sumCards", editMode: false },
      { id: "demo.editButyrate.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "cmp", open: "", view: "global", frameTime: 2.20, editMode: false },
    ],
  },
  {
    id: "xenoApap",
    category: "core",
    tags: ["xenobiotics", "editing", "13c", "objectives", "compare", "pools"],
    docs: "editing",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_xeno_apap.json",
    cite: "Ghrayeb et al. (Cell Metabolism 36:116–129, Jan 2024, PMID 38171331, PMC10777734): Serine synthesis via reversed SHMT2 drives glycine depletion and acetaminophen (APAP) hepatotoxicity in MASLD — Approach A (steady-state Model Editing, custom APAP-GSH objective, MOMA/MDF pools & [U-13C2]glycine tracing). Numbers from tools/validation/ghrayeb_apap_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.xenoApap.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.edits", chapter: "tour.chap.setup", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.xenoApap.gst", chapter: "tour.chap.setup", sel: "#rxEqBox", open: "editRxn", editId: "APAP_GST", editMode: true },
      { id: "demo.xenoApap.sfxn", chapter: "tour.chap.setup", sel: "#rxLb", open: "editRxn", editId: "MAR05114", editMode: true },
      { id: "demo.xenoApap.bypass", chapter: "tour.chap.setup", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.xenoApap.obj", chapter: "tour.chap.setup", sel: "#secObjective", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.healthy", chapter: "tour.chap.setup", sel: "#secCompare", task: "cmp", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.masld", chapter: "tour.chap.setup", sel: "#secPerturb", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.drug", chapter: "tour.chap.read", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Drug metabolism", cmpView: "ab", layer: "flux", selectRxn: "APAP_GST", editMode: false },
      { id: "demo.xenoApap.shmt2", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycine, serine and threonine metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR04792", editMode: false },
      { id: "demo.xenoApap.gss", chapter: "tour.chap.mech", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glutathione metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR04326", editMode: false },
      { id: "demo.xenoApap.pools", chapter: "tour.chap.beyond", sel: "#poolSummary, #details", task: "cmp", open: "", view: "global", layer: "pools", editMode: false },
      { id: "demo.xenoApap.atommap", chapter: "tour.chap.labels", sel: "#rxMapBox", open: "editRxn", editId: "APAP_GST", editMode: true },
      { id: "demo.xenoApap.tracing", chapter: "tour.chap.labels", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Drug metabolism", cmpView: "ab", layer: "flux", selectMet: "acetaminophen-glutathione-conjugate", scrollDetails: "#detMid", editMode: false },
      { id: "demo.xenoApap.verdict", chapter: "tour.chap.verdict", sel: "#secCompare", task: "cmp", open: "", view: "global", editMode: false },
    ],
  },
  {
    id: "xenoApapDyn",
    category: "dynamic",
    tags: ["xenobiotics", "editing", "dynamic", "13c", "events", "compare"],
    docs: "modes",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_xeno_apap_dyn.json",
    cite: "Ghrayeb et al. (Cell Metabolism 36:116–129, Jan 2024, PMID 38171331, PMC10777734): Approach B (PK-dFBA) — Forced/passive acetaminophen bolus kinetics, Phase II (SULT1A1/UGT) saturation, CYP2E1 → NAPQI → GSH spillover, stacked Time-Course Plot, [U-13C6]glucose glucuronidation tracing, and therapeutic vs. overdose comparison in human liver. Numbers from tools/validation/ghrayeb_apap_demo.mjs.",
    actions: [],
    steps: [
      { id: "demo.xenoApapDyn.intro", chapter: "tour.chap.q", intro: true, open: "", view: "global", editMode: false },
      { id: "demo.xenoApapDyn.ctx", chapter: "tour.chap.setup", sel: "#secContext", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApapDyn.edits", chapter: "tour.chap.setup", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.xenoApapDyn.pk", chapter: "tour.chap.setup", sel: "#mcForcedWrap", open: "medcalc", calcMet: "acetaminophen/paracetamol", editMode: false },
      { id: "demo.xenoApapDyn.events", chapter: "tour.chap.setup", sel: "#secEvents", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApapDyn.baseline", chapter: "tour.chap.run", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 1.5, selectRxn: "MAR12468", editMode: false },
      { id: "demo.xenoApapDyn.peak", chapter: "tour.chap.read", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 2.5, selectRxn: "APAP_GST", editMode: false },
      { id: "demo.xenoApapDyn.gsh", chapter: "tour.chap.mech", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glutathione metabolism", frameTime: 2.5, selectRxn: "MAR04326", editMode: false },
      { id: "demo.xenoApapDyn.timeplot", chapter: "tour.chap.read", sel: "#plotDock", task: "cmp", open: "", view: "global", frameTime: 2.5, plot: { series: [{ k: "met", id: "MAM03402e", q: "conc" }, { k: "met", id: "MAM01986e", q: "conc" }, { k: "rxn", id: "MAR12468" }, { k: "rxn", id: "MAR12462" }, { k: "rxn", id: "APAP_GST" }, { k: "mu" }] }, editMode: false },
      { id: "demo.xenoApapDyn.recovery", chapter: "tour.chap.read", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 12.0, selectRxn: "APAP_GST", plot: false, editMode: false },
      { id: "demo.xenoApapDyn.compare", chapter: "tour.chap.beyond", sel: "#secCompare", task: "cmp", open: "", view: "global", frameTime: 2.5, editMode: false },
      { id: "demo.xenoApapDyn.tracing", chapter: "tour.chap.labels", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 5.0, cmpView: "b", layer: "flux", selectMet: "Acetaminophen glucuronide", scrollDetails: "#detMid", editMode: false },
      { id: "demo.xenoApapDyn.verdict", chapter: "tour.chap.verdict", sel: "#details", task: "sim", open: "", view: "global", frameTime: 2.5, editMode: false },
    ],
  },
];

export const demoById = (id) => DEMOS.find((d) => d.id === id);

/**
 * Replay a demo's actions (or import its sessionFile), show the Import Summary modal,
 * and launch the step-by-step walkthrough once the user closes the modal.
 */
export async function runDemo(demo, api) {
  await api.loadCache?.(demo); // stored results of the slow steps (data/demos/cache/<id>.mfcache), exact or not used
  if (demo.sessionFile && api.importSessionFile) {
    await api.importSessionFile(demo.sessionFile, () => api.tour(demo.steps));
    return;
  }
  if (demo.needs?.model) await api.model(demo.needs.model);
  if (api.compare) await api.compare(null);
  if (api.poolMode) await api.poolMode("both");
  for (const [what, ...args] of demo.actions) {
    const fn = api[what];
    if (!fn) { api.note?.(`demo ${demo.id}: no handler for "${what}"`); continue; }
    await fn(...args);
  }
  if (api.showSummaryThenTour) api.showSummaryThenTour(demo);
  else api.tour(demo.steps);
}

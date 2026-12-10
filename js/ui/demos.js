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

// A 48 h course of HEK293 in a 20 mL flask, built from the rates Dietmair et al. published in their
// Table 2 (glucose 528 and lactate 695 µmol/gDW/h) with their own dry mass of 514 pg/cell (Table S1) and
// growth of 0.028 1/h. Feeding it back through the importer has to return those rates: it is the same
// arithmetic the application does, run in reverse.
export const EXO_TABLE = `condition\treplicate\ttime_h\tmetabolite\tconc_mM\tvolume_mL\tcells
hek293\t1\t0\tglucose\t25\t20\t10000000
hek293\t1\t48\tglucose\t11.26\t20\t38133000
hek293\t1\t0\tL-lactate\t0\t20\t10000000
hek293\t1\t48\tL-lactate\t18.09\t20\t38133000
hek293\t1\t0\tglutamine\t4\t20\t10000000
hek293\t1\t48\tglutamine\t3.24\t20\t38133000`;

// Ten metabolites of the intracellular panel of Dietmair et al. 2012, Table S3 (CC BY 4.0): the producer
// line against its non-producing parent, the four time points of each as the four columns. Relative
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

// Real DepMap Public 26Q3 RNA-seq TPM values for HCT116 colon carcinoma (ACH-000971; CC BY 4.0):
// 30 core expressed Human-GEM enzymes (>= 1 TPM) + 10 tissue-specific enzymes silenced (< 1 TPM) in HCT116.
export const RNA_TABLE = `gene\tHCT116_TPM
HK1\t33.45
HK2\t30.33
GPI\t500.00
PFKM\t119.67
ALDOA\t1314.63
GAPDH\t5381.70
PGK1\t323.73
ENO1\t2205.68
ENO2\t36.38
PKM\t2249.05
LDHA\t1450.99
LDHB\t2101.62
G6PD\t96.48
PGD\t186.81
TKT\t386.47
CS\t228.22
ACO2\t66.01
IDH1\t101.66
IDH2\t15.06
OGDH\t35.66
SDHA\t108.57
SDHB\t200.43
FH\t90.99
MDH2\t242.68
GLS\t104.30
GLUD1\t162.35
ASNS\t77.97
ASS1\t26.16
PHGDH\t63.56
ACLY\t133.79
FASN\t243.88
GCLC\t71.44
PC\t5.34
GLS2\t0.00
GCK\t0.26
PCK1\t0.00
FBP1\t0.12
OTC\t0.00
ARG1\t0.18
MAT1A\t0.48
G6PC1\t0.00
ALDOB\t0.00
ADH1B\t0.00`;

// Unbiased 1-in-10 genomic stride of expressed genes in E. coli ΔarcA vs WT (GSE153906, Pal et al. 2020):
// CPM log2FC and empirical-Bayes moderated t-stat; ULM on RegulonDB ranks ArcA #1 (t = -5.03, q = 2.5e-5).
export const REG_TABLE = "gene\tlog2FC\tstat\n" + "thrL\t-1.08\t-1.23\nyaaW\t0.02\t0.05\nyaaY\t0.33\t0.94\ncaiF\t0.49\t1.63\nyaaU\t-0.46\t-0.70\ndjlA\t-0.24\t-0.93\nyabI\t1.28\t3.76\nleuA\t0.16\t0.63\nftsI\t-0.28\t-0.34\nftsA\t-0.11\t-0.37\nguaC\t-0.59\t-1.23\naceF\t-1.29\t-3.27\nhpt\t0.12\t0.34\nyadC\t0.71\t1.45\nsfsA\t-0.17\t-0.68\nerpA\t-0.82\t-2.46\nglnD\t0.15\t0.54\nbamA\t0.11\t0.45\nyaeR\t-0.21\t-0.39\nrcsF\t-0.27\t-0.58\ngloB\t-0.05\t-0.16\nivy\t-0.24\t-0.60\nlafU\t-0.32\t-0.94\ninsB9\t0.07\t0.13\ninsN-1\t0.36\t0.94\ninsX\t0.46\t0.88\nyagJ\t0.47\t1.68\npaoA\t0.52\t1.69\nykgO\t0.52\t1.31\nykgE\t1.84\t2.25\nyahB\t0.43\t0.80\nyahN\t0.29\t1.09\ncynT\t-0.79\t-1.66\nmhpC\t1.23\t2.99\nyaiX_1\t0.66\t2.18\nampH\t0.81\t1.18\nproC\t-0.03\t-0.11\nsbcC\t-0.09\t-0.23\nyajC\t-0.32\t-1.21\nthiL\t0.28\t0.75\nyajR\t-0.52\t-1.88\nclpP\t-0.19\t-0.58\ndecR\t-0.03\t-0.09\nylaC\t0.92\t2.23\nybaN\t0.01\t0.02\nybaL\t-0.05\t-0.18\nybbJ\t-0.10\t-0.35\nybbC\t0.57\t1.28\nhyi\t0.63\t1.32\nylbE\t-0.48\t-0.77\nfolD\t-0.35\t-1.40\nybcK\t0.91\t2.80\nybcW\t0.42\t1.20\nnfrA\t-0.23\t-0.88\nnfsB\t-0.54\t-1.30\nentF\t-1.33\t-2.76\nentA\t-0.77\t-1.76\nahpC\t-0.40\t-1.41\ndpiB\t0.04\t0.09\nybeF\t0.18\t0.45\nnadD\t0.50\t1.92\ndjlC\t0.28\t0.73\nybeY\t-0.38\t-1.21\nglnS\t-0.40\t-1.58\nybfP\t0.27\t0.96\nrhsC\t-1.16\t-2.69\nybgI\t-0.43\t-1.35\ngltA\t2.23\t6.92\nmngR\t-0.52\t-2.08\ntolA\t-0.04\t-0.14\ngalM\t0.09\t0.20\nybhA\t-0.77\t-2.33\nbioC\t0.69\t1.00\nybhL\t-0.25\t-0.88\ncecR\t0.09\t0.17\nmcbA\t-0.52\t-1.52\nyliL\t-0.39\t-0.51\nmoeB\t-0.35\t-1.27\nbssR\t0.65\t2.15\nrcdA\t0.24\t0.65\npotH\t0.69\t2.21\nybjQ\t-0.23\t-0.79\nybjD\t0.11\t0.42\ncydD\t-1.32\t-3.71\nycaC\t-0.45\t-0.85\nserC\t-0.62\t-2.41\nycaR\t0.37\t1.20\ngloC\t0.19\t0.57\nssuE\t0.47\t1.20\nycbX\t-0.14\t-0.36\nompA\t-0.24\t-0.90\nrlmI\t-0.57\t-1.46\nappC\t-2.67\t-9.32\ngfcA\t-0.32\t-1.26\ntorC\t-0.60\t-1.85\nymdF\t-0.18\t-0.56\nefeB\t-0.02\t-0.05\nycdY\t0.07\t0.22\nclsC\t0.43\t1.60\nyceJ\t0.82\t2.23\nyceM\t0.09\t0.29\nflgJ\t0.10\t0.37\nfabH\t0.20\t0.71\nptsG\t0.47\t1.87\ncomR\t-0.17\t-0.52\nycfZ\t-0.70\t-1.75\npurB\t-0.47\t-0.98\nintE\t0.76\t2.32\nymfQ\t-0.29\t-0.64\nbluR\t0.29\t0.82\nymgD\t-0.44\t-1.09\nycgL\t-0.14\t-0.33\ndadA\t1.43\t2.41\ndhaL\t1.69\t3.00\nlolB\t-0.41\t-1.60\nchaA\t-0.01\t-0.05\nnarJ\t1.05\t4.09\nychG_2\t-0.26\t-0.85\nyciU\t0.10\t0.41\nyciE\t1.13\t1.42\nyciO\t-0.01\t-0.04\nyciX\t1.57\t1.60\nyciZ\t-0.13\t-0.36\nsapA\t-0.15\t-0.43\npspA\t-1.80\t-2.04\nycjR\t0.01\t0.03\nycjG\t0.33\t0.85\nfnr\t0.27\t0.95\ndbpA\t0.12\t0.44\nracR\t0.76\t1.78\ninsH-5\t-0.28\t-0.72\nydbJ\t0.44\t0.73\npaaA\t0.34\t0.78\npaaY\t0.27\t0.89\nhrpA\t0.05\t0.19\nydcJ\t2.50\t3.22\nydcO\t0.12\t0.32\nydcV\t0.69\t2.78\nyncE\t-2.36\t-5.78\nyddH\t0.98\t1.77\nfdnH\t0.35\t0.93\nddpD\t1.07\t4.15\npqqL\t-1.37\t-2.38\nydeT\t0.21\t0.59\nlsrB\t-0.09\t-0.20\nyneJ\t-0.10\t-0.21\nydeI\t0.66\t2.59\ntfaQ\t0.31\t0.94\nydfR\t0.95\t2.73\nydfV\t-0.32\t-0.74\nydfE\t1.05\t2.46\nynfE\t0.85\t2.48\nasr\t0.55\t1.29\nydgC\t0.98\t2.91\nuidA\t0.03\t0.04\nydgK\t-0.64\t-1.73\npdxY\t-0.26\t-0.97\nsodC\t0.17\t0.54\nsodB\t2.57\t9.61\nydhR\t-0.06\t-0.10\nlpp\t-0.54\t-1.51\nydiJ\t0.88\t2.54\nydiQ\t0.54\t1.40\nnlpC\t-0.36\t-0.83\ninfC\t-0.31\t-0.98\nydjM\t0.37\t1.03\nchbB\t0.03\t0.12\nastC\t4.28\t6.31\nynjF\t0.18\t0.54\npncA\t-0.70\t-2.82\nmsrB\t1.94\t6.55\nyoaI\t0.26\t0.96\nyoaG\t-0.52\t-1.65\nyeaY\t0.72\t2.25\nyoaE\t0.23\t0.59\nmgrB\t0.99\t3.96\nrsmF\t-0.35\t-0.99\nptrB\t-0.03\t-0.11\nlpxM\t-0.22\t-0.60\nyebC\t-0.17\t-0.52\ncutC\t0.56\t1.49\ncheR\t0.13\t0.25\notsA\t0.63\t2.31\nftnA\t0.10\t0.15\ntcyL\t0.93\t2.89\nyedF\t0.33\t0.93\nrcsA\t0.81\t2.71\nyedJ\t-0.38\t-1.26\nmsrQ\t0.13\t0.35\nyeeO\t0.46\t1.71\nyoeA_1\t0.42\t0.88\nyeeA\t0.58\t1.39\nyoeB\t0.17\t0.64\nhisI\t-0.23\t-0.88\nwbbH\t1.22\t1.96\nwcaK\t0.21\t0.70\nwcaC\t0.49\t1.97\nyegI\t-0.05\t-0.16\nbaeR\t0.15\t0.42\ngatC\t2.13\t6.60\nyegX\t-0.17\t-0.67\nyehE\t1.05\t2.09\nyehR\t0.39\t1.44\nbglX\t-0.75\t-2.97\nyohK\t-0.79\t-2.79\nyeiB\t0.23\t0.60\nrihB\t-0.69\t-1.98\nyeiP\t-0.34\t-0.91\nyejG\t2.20\t3.88\nnarP\t0.22\t0.68\nnapB\t0.17\t0.38\nada\t0.11\t0.35\natoE\t0.66\t1.65\nypaB\t0.62\t1.41\nglpC\t0.21\t0.38\nais\t0.54\t0.89\nmenC\t0.08\t0.24\nyfbM\t-0.20\t-0.55\nnuoH\t2.10\t5.73\nyfbS\t0.52\t1.35\nyfcG\t-0.30\t-0.85\npurF\t-0.73\t-1.20\nyfcJ\t-0.22\t-0.50\nyfcO\t-0.25\t-0.97\nfadL\t2.16\t3.98\nyfdL\t0.03\t0.10\nevgA\t0.77\t2.60\ntpke70\t1.25\t1.67\nglk\t0.46\t1.12\nxapR\t0.39\t0.97\ncysK\t0.78\t1.00\ncysU\t1.81\t1.58\nypeA\t-0.38\t-0.86\nyffM\t0.17\t0.37\neutJ\t-0.60\t-1.54\ntktB\t0.25\t0.92\nypfH\t-0.19\t-0.66\nhyfE\t-0.17\t-0.59\nyfgD\t-0.02\t-0.07\nyfgH\t0.45\t1.34\nispG\t0.11\t0.40\npepB\t-0.41\t-1.05\nsuhB\t-1.05\t-3.05\nyphA\t-0.06\t-0.19\nglnB\t-0.71\t-2.38\nryfB\t0.25\t0.48\nrseA\t1.17\t3.07\nyfiF\t-0.77\t-1.95\nbamD\t-0.35\t-1.38\nrplS\t-0.43\t-1.65\nbamE\t0.30\t0.64\nabpA\t0.39\t1.14\nypjM_2\t0.33\t0.61\nlhgO\t0.26\t0.70\nalaE\t0.15\t0.22\nygaY_1\t-0.03\t-0.04\nyqaB\t-0.37\t-1.00\nsrlR\t0.27\t0.81\nhycI\t0.51\t0.93\nhypB\t0.98\t1.97\nygbK\t-0.00\t-0.01\nispD\t0.43\t1.68\ncasD\t-0.39\t-1.59\nygcP\t0.01\t0.03\neno\t-0.16\t-0.53\ngudP\t-0.26\t-0.53\nfucO\t0.63\t1.48\nygdI\t0.59\t1.40\nrecC\t0.21\t0.73\nmutH\t0.48\t1.03\naraE\t0.17\t0.39\nygeH\t1.08\t2.57\nxdhB\t-0.28\t-0.86\nmocA\t1.94\t4.94\nuacT\t-0.81\t-1.08\nygfZ\t-0.09\t-0.19\npepP\t0.09\t0.34\nargK\t0.07\t0.22\nyggC\t0.43\t1.61\nyqgD\t0.36\t1.28\nyggS\t0.00\t0.01\nmutY\t-0.19\t-0.50\nyghJ\t-0.34\t-0.87\ninsH-9\t0.63\t1.68\nhybE\t0.04\t0.13\nyqhA\t-0.14\t-0.46\nyqhG\t-0.27\t-0.60\nygiW\t-0.28\t-0.45\nnudF\t0.07\t0.24\nygiL\t0.56\t1.88\nygiF\t-0.01\t-0.04\ntsaD\t-0.52\t-1.17\nebgR\t-0.33\t-1.02\nygjP\t0.14\t0.32\nexuR\t0.12\t0.46\nyhaI\t0.66\t2.11\ntdcC\t-0.29\t-0.75\nprlF\t-0.12\t-0.35\nyraH\t0.41\t1.38\nyhbO\t-0.13\t-0.39\nyrbN\t-0.36\t-0.82\nyhbX\t-0.25\t-0.79\nyhbE\t0.20\t0.59\nmlaE\t0.13\t0.50\nptsN\t0.52\t1.84\ngltF\t0.95\t2.61\nnanE\t-0.06\t-0.18\nyhcB\t-0.04\t-0.11\naaeR\t0.03\t0.12\nyrdF\t0.18\t0.52\nyhdJ\t-0.04\t-0.07\nyrdA\t-0.26\t-0.79\ntrkA\t-0.06\t-0.19\nrpmJ\t-0.21\t-0.76\nrplX\t0.07\t0.29\nrplD\t0.27\t0.98\ngspH\t0.36\t1.07\nfusA\t-0.05\t-0.18\nyheV\t0.57\t2.06\nargD\t-1.82\t-2.35\nyhfL\t0.09\t0.29\nyhfY\t0.03\t0.03\nhofP\t-0.15\t-0.24\nenvZ\t-0.21\t-0.73\nnfuA\t-1.18\t-2.79\nglpE\t0.57\t1.18\ngntU\t-0.27\t-0.77\nggt\t-0.35\t-1.26\nlivH\t-0.22\t-0.57\nyhhM\t-0.70\t-1.50\nnikB\t0.50\t1.25\nrbbA\t-0.22\t-0.37\ndtpB\t0.33\t0.91\ninsH-11\t0.43\t1.29\nmdtF\t-1.22\t-3.66\nyhjG\t-0.15\t-0.45\nbcsQ\t0.91\t3.04\ndppB\t1.14\t3.17\nyiaF\t-0.33\t-1.24\nxylA\t-0.32\t-0.81\nyiaK\t0.62\t1.34\nyiaV\t-0.27\t-0.63\nyibG\t0.09\t0.35\nyibL\t-0.45\t-1.48\ngpmM\t0.04\t0.11\nwaaL\t1.08\t1.29\nwaaQ\t0.24\t0.94\npyrE\t-0.21\t-0.58\nrecG\t-0.49\t-1.15\nnepI\t0.19\t0.36\nivbL\t0.14\t0.11\nysdC\t-0.07\t-0.24\ndgoT\t-0.03\t-0.07\ndnaN\t-0.14\t-0.46\nmdtL\t-0.08\t-0.26\nbglH\t-0.07\t-0.21\nglmU\t-0.00\t-0.00\nrsmG\t0.01\t0.02\nrbsC\t1.08\t2.66\nilvX\t0.87\t2.42\nyifO\t0.76\t2.51\nwecB\t0.26\t0.99\nyifK\t0.17\t0.67\nyifL\t0.31\t0.77\nyigI\t1.60\t4.43\nysgA\t0.46\t1.60\nrfaH\t0.97\t3.12\nmobA\t-0.04\t-0.15\nyshB\t-0.24\t-0.69\nyihP\t0.25\t0.55\ndtd\t0.08\t0.28\nfrvX\t-0.58\t-1.44\ncpxA\t0.02\t0.06\nyiiS\t0.26\t0.69\nhslV\t-0.45\t-0.84\nkatG\t1.35\t4.75\nfrwD\t0.34\t0.63\nfabR\t0.28\t0.80\nnusG\t-0.02\t-0.06\nthiS\t0.35\t1.19\nyjaH\t0.30\t0.57\naceA\t0.30\t1.00\npgi\t-0.10\t-0.30\nlamB\t2.81\t6.70\nzur\t0.41\t1.45\nyjbR\t-0.23\t-0.85\nactP\t2.59\t8.51\ngltP\t-1.18\t-3.42\nalsB\t-0.16\t-0.22\nyjdM\t-0.47\t-1.54\nadiA\t-0.76\t-1.22\nyjdJ\t0.10\t0.33\ncutA\t0.02\t0.06\nefp\t-0.78\t-2.08\nepmA\t-0.10\t-0.30\nyjeF\t0.12\t0.32\npurA\t-0.41\t-1.05\nyjfN\t1.68\t2.15\nyjfY\t-0.58\t-1.11\nytfE\t-0.56\t-1.94\nmsrA\t-0.24\t-0.66\nytfT\t0.41\t1.45\ntreB\t1.22\t1.18\nbdcA\t0.23\t0.56\npepA\t-0.29\t-0.96\nintB\t0.08\t0.23\ninsN-2\t0.45\t1.36\ninsA-7\t-0.35\t-0.85\nsgcA\t0.30\t1.22\nnanS\t0.33\t0.85\nfimG\t0.16\t0.26\nhypT\t0.32\t0.86\nyjiN\t0.16\t0.47\nsymE\t0.09\t0.28\nlgoR\t1.32\t4.41\nfhuF\t-0.38\t-1.04\nyjjV\t-0.95\t-2.71\nserB\t-0.25\t-0.67\ncreB\t-0.07\t-0.26";

export const DEMO_CATEGORIES = ["core", "dynamic", "metab", "rnaseq", "proteomics"];

export const DEMOS = [
  {
    id: "ko",
    category: "core",
    tags: ["knockout", "pools", "compare"],
    docs: "screen-nutrients",
    needs: { model: "mouse-gem" },
    sessionFile: "data/demos/session_ko.json",
    cite: "Cardaci et al., Nature Cell Biology 17:1317–1326 (2015), doi 10.1038/ncb3233: immortalized mouse kidney epithelial cells without succinate dehydrogenase (Sdhb−/− vs. WT).",
    actions: [],
    steps: [
      { id: "demo.ko.intro", intro: true, open: "", view: "global" },
      { id: "demo.ko.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.ko.1", sel: "#secObjective", task: "sim", open: "", view: "global" },
      { id: "demo.ko.2", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.ko.4", sel: "#secCompare", task: "cmp", open: "", view: "global" },
      { id: "demo.ko.3", sel: "#secPerturb", task: "sim", open: "", view: "global" },
      { id: "demo.ko.5", sel: "#cmpViews", task: "cmp", open: "" },
      { id: "demo.ko.6", sel: "#details", task: "cmp", open: "" },
      { id: "demo.ko.7", sel: "#secDiffScreens", task: "cmp", open: "" },
      { id: "demo.ko.8", sel: "#secPools", task: "sim", open: "", view: "global" },
      { id: "demo.ko.9", sel: "#poolDiffBox, #poolSummary, #details", task: "cmp", open: "", view: "global" },
      { id: "demo.ko.9b", sel: "#perturbList .pert-why, #secPerturb", task: "sim", open: "", view: "global", dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.10", sel: "#stage, #details", task: "sim", open: "", view: "reroute", showTable: false, inactive: true, blocked: true, adaptive: true, includeCofactors: true, dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.11", sel: "#rrTblDet, #details", task: "sim", open: "", view: "reroute", showTable: true, inactive: true, blocked: true, adaptive: true, includeCofactors: true, dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.12", sel: "#rrTblDet, #details", task: "sim", open: "", view: "reroute", showTable: true, inactive: true, blocked: true, adaptive: true, includeCofactors: false, dropPerturb: { type: "rxn", id: "MAR20111" } },
      { id: "demo.ko.12b", sel: "#perturbList, #secPerturb", task: "sim", open: "", view: "reroute", showTable: true, inactive: true, blocked: true, adaptive: true, includeCofactors: false, ensurePerturb: { type: "rxn", id: "MAR20111", a: 0 } },
      { id: "demo.ko.13", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", layer: "pools", selectMet: "succinate", inactive: true, blocked: true, ensurePerturb: { type: "rxn", id: "MAR20111", a: 0 } },
      { id: "demo.ko.14", sel: "#details", task: "cmp", open: "", view: "global", layer: "pools", ensurePerturb: { type: "rxn", id: "MAR20111", a: 0 } },
    ],
  },
  {
    id: "trace",
    category: "core",
    tags: ["13c", "tracerDesign", "pools", "compare"],
    docs: "tracing",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_trace.json",
    cite: "Metallo et al. (Nature 481:380–384, 2012) & Jain et al. (Science 336:1040, 2012): human A-549 lung adenocarcinoma (NCI-60 median exchanges) fed [U-13C6]glucose in Hypoxia (0.5 µM O2) vs. Normoxia (0.20 mM O2).",
    actions: [],
    steps: [
      { id: "demo.trace.intro", intro: true, open: "", view: "global" },
      { id: "demo.trace.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.trace.meas", sel: "#secMeasured", task: "sim", open: "", view: "global" },
      { id: "demo.trace.1", sel: "#trLib", task: "sim", open: "", view: "global" },
      { id: "demo.trace.save", sel: "#secCompare", task: "cmp", open: "", view: "global" },
      { id: "demo.trace.2", sel: "#mcOut", open: "medcalc", calcMet: "O2", calcPrefill: { val: 0.5, unit: "uM" } },
      { id: "demo.trace.3", sel: "#cmpViews", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux" },
      { id: "demo.trace.fluxGly", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", cmpView: "ab", layer: "flux" },
      { id: "demo.trace.fluxTca", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Oxidative phosphorylation", cmpView: "ab", layer: "flux" },
      { id: "demo.trace.pools", sel: "#poolDiffBox, #poolSummary, #details", task: "cmp", open: "", view: "global", layer: "pools" },
      { id: "demo.trace.4", sel: "#map", task: "cmp", open: "", view: "global", cmpView: "b", layer: "flux" },
      { id: "demo.trace.midLac", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", cmpView: "ab", selectMet: "L-lactate" },
      { id: "demo.trace.7", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Tricarboxylic acid cycle and glyoxylate/dicarboxylate metabolism", cmpView: "ab", selectMet: "citrate" },
      { id: "demo.trace.6", sel: "#secDesign", task: "cmp", open: "", view: "global" },
      { id: "demo.trace.designRes", sel: "#desHeatWrap, #designBtn", task: "cmp", open: "design", designMode: "B", designRxn: "MAR08971", designAutoRun: true, designPreset: "data/demos/design_trace_g6pd.json", scrollBlock: "end" },
      { id: "demo.trace.8", sel: "#details", task: "cmp", open: "", view: "global" },
    ],
  },
  {
    id: "exo",
    category: "metab",
    tags: ["exometab", "flux"],
    docs: "exometabolomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_exo.json",
    cite: "Built from the exchange rates of Dietmair et al., PLoS ONE 7:e43394 (2012), Table 2, with their own dry mass per cell (514 pg/cell).",
    actions: [],
    steps: [
      { id: "demo.exo.intro", intro: true, open: "", view: "global" },
      { id: "demo.exo.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.exo.0", sel: "#exoOpen", task: "data", open: "" },
      { id: "demo.exo.1", sel: "#exoDialog .rna-how", open: "exo", expand: "#exoDialog .rna-how" },
      { id: "demo.exo.2", sel: "#exoText", open: "exo" },
      { id: "demo.exo.3", sel: "#exoGdw", open: "exo" },
      { id: "demo.exo.4", sel: "#exoRates", open: "exo" },
      { id: "demo.exo.5", sel: "#exoMu", open: "exo" },
      { id: "demo.exo.6", sel: "#exoFit", open: "exo" },
      { id: "demo.exo.7", sel: "#exoApply", open: "exo" },
      { id: "demo.exo.8", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "flux" },
      { id: "demo.exo.9", sel: "#details", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "mtb",
    category: "metab",
    tags: ["metabolomics", "thermo"],
    docs: "metabolomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_mtb.json",
    cite: "All 52 intracellular metabolites of Table S3 of Dietmair et al., PLoS ONE 7:e43394 (2012), CC BY 4.0: the recombinant-protein producer HEK293 line against its parent.",
    actions: [],
    steps: [
      { id: "demo.mtb.intro", intro: true, open: "", view: "global" },
      { id: "demo.mtb.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.mtb.0", sel: "#mtbOpen", task: "data", open: "" },
      { id: "demo.mtb.1", sel: "#mtbDialog .rna-how", open: "mtb", expand: "#mtbDialog .rna-how" },
      { id: "demo.mtb.2", sel: "#mtbText", open: "mtb" },
      { id: "demo.mtb.3", sel: "#mtbPatA", open: "mtb" },
      { id: "demo.mtb.4", sel: "#mtbOut", open: "mtb" },
      { id: "demo.mtb.5", sel: "#mtbUnmappedBox", open: "mtb", expand: "#mtbUnmappedBox" },
      { id: "demo.mtb.6", sel: "#map", task: "data", open: "" },
      { id: "demo.mtb.7", sel: "#secMtb", task: "data", open: "" },
      { id: "demo.mtb.8", sel: "#map", task: "data", open: "", view: "sub", pathway: "Purine metabolism", layer: "mtb", selectMet: "AMP" },
      { id: "demo.mtb.8b", sel: "#map", task: "data", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "mtb", selectMet: "L-lactate" },
      { id: "demo.mtb.9", sel: "#details", task: "data", open: "", view: "global", layer: "mtb" },
    ],
  },
  {
    id: "rna",
    category: "rnaseq",
    tags: ["rnaseq", "celltype"],
    docs: "userdata",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_rna.json",
    cite: "DepMap Public 26Q3 RNA-seq TPM (CC BY 4.0) for HCT116 colon carcinoma (ACH-000971): 33 expressed core enzymes and 10 silenced tissue-specific genes.",
    actions: [],
    steps: [
      { id: "demo.rna.intro", intro: true, open: "", view: "global" },
      { id: "demo.rna.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.rna.0", sel: "#rnaOpen", task: "data", open: "" },
      { id: "demo.rna.1", sel: "#rnaDialog .rna-how", open: "rna", expand: "#rnaDialog .rna-how" },
      { id: "demo.rna.2", sel: "#rnaParsed", open: "rna" },
      { id: "demo.rna.3", sel: "#rnaInfo", open: "rna" },
      { id: "demo.rna.4", sel: "#rnaBuild", open: "rna" },
      { id: "demo.rna.5", sel: "#secContext", task: "sim", open: "" },
      { id: "demo.rna.6", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "flux" },
      { id: "demo.rna.7", sel: "#details", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "reg",
    category: "rnaseq",
    tags: ["rnaseq", "regulators"],
    docs: "regulators",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_reg.json",
    cite: "Unbiased 1-in-10 genomic stride of ΔarcA vs WT RNA-seq in E. coli K-12 MG1655 (Pal et al., NCBI GEO GSE153906) scored against RegulonDB v14.5.1.",
    actions: [],
    steps: [
      { id: "demo.reg.intro", intro: true, open: "", view: "global" },
      { id: "demo.reg.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.reg.0", sel: "#regOpen", task: "data", open: "" },
      { id: "demo.reg.1", sel: "#regDialog .rna-how", open: "reg", expand: "#regDialog .rna-how" },
      { id: "demo.reg.2", sel: "#regText", open: "reg" },
      { id: "demo.reg.3", sel: "#regMeta", open: "reg" },
      { id: "demo.reg.4", sel: "#regOut", open: "reg" },
      { id: "demo.reg.5", sel: "#map", task: "data", open: "" },
      { id: "demo.reg.6", sel: "#secRna", task: "data", open: "" },
      { id: "demo.reg.7", sel: "#map", task: "data", open: "", view: "sub", pathway: "Citric Acid Cycle", layer: "rna" },
      { id: "demo.reg.8", sel: "#details", task: "data", open: "", view: "global", layer: "rna" },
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
    cite: "Anaerobic double mutants of E. coli K-12 MG1655 from the Systems Biology and Metabolic Engineering Laboratory, IIT Bombay: RNA-seq (NCBI GEO GSE195954) and intracellular metabolomics (Metabolomics Workbench ST002076) of the same strains, grown together in glucose minimal medium under anaerobic fermentation. Shown here as ΔarcA ΔihfA against the wild type.",
    actions: [],
    steps: [
      { id: "demo.multi.intro", intro: true, open: "", view: "global" },
      { id: "demo.multi.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.multi.0", sel: "#secMedium", task: "sim" },
      { id: "demo.multi.1", sel: "#secMeasured", task: "sim" },
      { id: "demo.multi.2", sel: "#mtbOpen", task: "data", open: "" },
      { id: "demo.multi.3", sel: "#mtbText", open: "mtb" },
      { id: "demo.multi.4", sel: "#mtbOut", open: "mtb" },
      { id: "demo.multi.5", sel: "#regText", open: "reg" },
      { id: "demo.multi.6", sel: "#regOut", open: "reg" },
      { id: "demo.multi.7", sel: "#regOut", open: "reg" },
      { id: "demo.multi.8", sel: "#map", task: "data", open: "" },
      { id: "demo.multi.9", sel: "#details", task: "data", open: "" },
      { id: "demo.multi.10", sel: "#map", task: "data", open: "", view: "sub", pathway: "Citric Acid Cycle", layer: "multiomics" },
      { id: "demo.multi.11", sel: "#details", task: "data", open: "", view: "global", layer: "multiomics" },
    ],
  },
  {
    id: "pools",
    category: "core",
    tags: ["thermo", "pools"],
    docs: "pools",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_pools.json",
    cite: "Two-pass Max-Min Driving Force (Noor et al., PLoS Comput. Biol. 2014, doi 10.1371/journal.pcbi.1003483) on E. coli iML1515 in aerobic M9 glucose; benchmarked against absolute intracellular pools (Bennett et al., Nat. Chem. Biol. 2009; Metabolomics Workbench ST002076, Spearman ρ = 0.633).",
    actions: [],
    steps: [
      { id: "demo.pools.intro", intro: true, open: "", view: "global" },
      { id: "demo.pools.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.pools.1", sel: "#secMedium", task: "sim", open: "" },
      { id: "demo.pools.2", sel: "#secPools", task: "sim", open: "" },
      { id: "demo.pools.3", sel: "#poolSummary, #details", task: "sim", open: "" },
      { id: "demo.pools.4", sel: "#poolSummary, #details", task: "sim", open: "" },
      { id: "demo.pools.5", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glycolysis/Gluconeogenesis", layer: "pools" },
      { id: "demo.pools.6", sel: "#details", task: "sim", open: "", view: "global", layer: "pools" },
    ],
  },
  {
    id: "cordero",
    category: "rnaseq",
    tags: ["rnaseq", "celltype", "compare"],
    docs: "userdata",
    needs: { model: "fruitfly-gem" },
    sessionFile: "data/demos/session_cordero_fly.json",
    cite: "Bellec et al. (2026), Cell Reports (GEO GSE253624, PMC13201213): adult Drosophila intestinal stem cells (control vs. aub-RNAi × sucrose vs. P. entomophila infection) on adult hemolymph.",
    actions: [],
    steps: [
      { id: "demo.cordero.intro", intro: true, open: "", view: "global" },
      { id: "demo.cordero.3", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.cordero.1", sel: "#secCompare", task: "cmp", open: "", view: "global" },
      { id: "demo.cordero.2", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.cordero.4", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", cmpView: "ab", layer: "flux" },
      { id: "demo.cordero.5", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Pyrimidine metabolism", cmpView: "ab", layer: "flux" },
      { id: "demo.cordero.6", sel: "#regOut", open: "reg" },
      { id: "demo.cordero.7", sel: "#details", task: "cmp", open: "", view: "global", layer: "pools" },
    ],
  },
  {
    id: "corderoDntp",
    category: "rnaseq",
    tags: ["objectives", "rnaseq", "compare"],
    docs: "objectives",
    needs: { model: "fruitfly-gem" },
    sessionFile: "data/demos/session_cordero_dntp.json",
    cite: "Bellec et al. (2026), Cell Reports (GEO GSE253624, PMC13201213): adult Drosophila intestinal stem cells with dNTP synthesis (MAR09296) as the objective across control vs. aub-RNAi × sucrose vs. P. entomophila infection.",
    actions: [],
    steps: [
      { id: "demo.corderoDntp.intro", intro: true, open: "", view: "global" },
      { id: "demo.corderoDntp.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.corderoDntp.1", sel: "#secObjective", task: "sim", open: "", view: "global" },
      { id: "demo.corderoDntp.2", sel: "#secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux" },
      { id: "demo.corderoDntp.3", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.corderoDntp.4", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Purine metabolism", cmpView: "ab", layer: "flux" },
      { id: "demo.corderoDntp.5", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Pyrimidine metabolism", cmpView: "ab", layer: "flux" },
      { id: "demo.corderoDntp.6", sel: "#regOut", open: "reg" },
      { id: "demo.corderoDntp.7", sel: "#details", task: "cmp", open: "", view: "global", layer: "pools" },
    ],
  },
  {
    id: "ecoliAce",
    category: "proteomics",
    tags: ["proteomics", "compare", "pools"],
    docs: "proteomics",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_schmidt2016_acetate.json",
    cite: "Schmidt et al. (2016), Nature Biotechnology 34:104–110 (doi 10.1038/nbt.3418): E. coli BW25113 quantitative proteomics on M9 Glucose vs. M9 Acetate.",
    actions: [],
    steps: [
      { id: "demo.ecoliAce.intro", intro: true, open: "", view: "global" },
      { id: "demo.ecoliAce.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.ecoliAce.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.ecoliAce.2", sel: "#secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux" },
      { id: "demo.ecoliAce.3", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ecoliAce.4", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Citric Acid Cycle", cmpView: "ab", layer: "flux" },
      { id: "demo.ecoliAce.5", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Glycolysis/Gluconeogenesis", cmpView: "ab", layer: "flux" },
      { id: "demo.ecoliAce.6", sel: "#poolSummary, #details", task: "cmp", open: "", view: "global", layer: "pools" },
      { id: "demo.ecoliAce.7", sel: "#details", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "yeastBasal",
    category: "proteomics",
    tags: ["proteomics", "compare", "pools"],
    docs: "proteomics",
    needs: { model: "yeast-gem" },
    sessionFile: "data/demos/session_gecko_yeast.json",
    cite: "Lahtvee et al. (2017), Cell Systems 4:495–504 (SysBioChalmers/GECKO): S. cerevisiae S288c basal absolute proteome (nmol/gDW) with Verduyn Glucose vs. YNB Ethanol.",
    actions: [],
    steps: [
      { id: "demo.yeastBasal.intro", intro: true, open: "", view: "global" },
      { id: "demo.yeastBasal.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.yeastBasal.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.yeastBasal.2", sel: "#protOut", open: "prot", protTab: "basal" },
      { id: "demo.yeastBasal.3", sel: "#secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux" },
      { id: "demo.yeastBasal.4", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", cmpView: "ab", layer: "flux" },
      { id: "demo.yeastBasal.5", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Citrate cycle (TCA cycle)", cmpView: "ab", layer: "flux" },
      { id: "demo.yeastBasal.6", sel: "#poolSummary, #details", task: "cmp", open: "", view: "global", layer: "pools" },
      { id: "demo.yeastBasal.7", sel: "#details", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "ecoliLb",
    category: "proteomics",
    tags: ["proteomics", "compare", "pools"],
    docs: "proteomics",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_schmidt2016_lb.json",
    cite: "Schmidt et al. (2016), Nature Biotechnology 34:104–110 (doi 10.1038/nbt.3418): E. coli BW25113 minimal M9 Glucose vs. rich LB Miller broth.",
    actions: [],
    steps: [
      { id: "demo.ecoliLb.intro", intro: true, open: "", view: "global" },
      { id: "demo.ecoliLb.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.ecoliLb.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.ecoliLb.2", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ecoliLb.3", sel: "#secCompare", task: "cmp", open: "", view: "global", cmpView: "ab", layer: "flux" },
      { id: "demo.ecoliLb.4", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Valine, Leucine, and Isoleucine Metabolism", cmpView: "ab", layer: "flux" },
      { id: "demo.ecoliLb.5", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Histidine Metabolism", cmpView: "ab", layer: "flux" },
      { id: "demo.ecoliLb.6", sel: "#poolSummary, #details", task: "cmp", open: "", view: "global", layer: "pools" },
      { id: "demo.ecoliLb.7", sel: "#details", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "ccleKeap1",
    category: "proteomics",
    tags: ["proteomics", "multiomics", "metabolomics", "rnaseq"],
    docs: "proteomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_ccle_keap1.json",
    cite: "Nusinow et al. (2020, Cell) CCLE proteomics + Li et al. (2019, Nat. Med.) CCLE metabolomics + DepMap RNA-seq: 5 KEAP1-mutant vs. 5 KEAP1-WT NSCLC cell lines on RPMI-1640.",
    actions: [],
    steps: [
      { id: "demo.ccleKeap1.intro", intro: true, open: "", view: "global" },
      { id: "demo.ccleKeap1.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.ccleKeap1.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.ccleKeap1.2", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.ccleKeap1.3", sel: "#mtbOut", open: "mtb" },
      { id: "demo.ccleKeap1.4", sel: "#regOut", open: "reg" },
      { id: "demo.ccleKeap1.5", sel: "#map", task: "data", open: "", view: "sub", pathway: "Glutathione metabolism", layer: "mtb" },
      { id: "demo.ccleKeap1.6", sel: "#map", task: "data", open: "", view: "sub", pathway: "Pentose phosphate pathway", layer: "mtb" },
      { id: "demo.ccleKeap1.7", sel: "#details", task: "data", open: "", view: "global", layer: "multiomics" },
      { id: "demo.ccleKeap1.8", sel: "#secPerturb", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "cptacCcrcc",
    category: "proteomics",
    tags: ["proteomics", "phospho", "multiomics", "metabolomics"],
    docs: "proteomics",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_cptac_ccrcc.json",
    cite: "Clark et al. (2019, Cell; CPTAC-3 Zenodo 8034305) proteomics, phosphoproteomics & RNA-seq (110 ccRCC tumors vs. 84 NAT) + Hakimi et al. (2016, Cancer Cell) metabolomics (138 matched pairs) on Plasmax.",
    actions: [],
    steps: [
      { id: "demo.cptacCcrcc.intro", intro: true, open: "", view: "global" },
      { id: "demo.cptacCcrcc.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.cptacCcrcc.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.cptacCcrcc.2", sel: "#protOut", open: "prot", protTab: "diff" },
      { id: "demo.cptacCcrcc.3", sel: "#protOut", open: "prot", protTab: "phospho" },
      { id: "demo.cptacCcrcc.4", sel: "#mtbOut", open: "mtb" },
      { id: "demo.cptacCcrcc.5", sel: "#map", task: "data", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", layer: "mtb" },
      { id: "demo.cptacCcrcc.6", sel: "#map", task: "data", open: "", view: "sub", pathway: "Oxidative phosphorylation", layer: "rna" },
      { id: "demo.cptacCcrcc.7", sel: "#details", task: "data", open: "", view: "global", layer: "multiomics" },
      { id: "demo.cptacCcrcc.8", sel: "#secPerturb", task: "sim", open: "", view: "global" },
    ],
  },
  {
    id: "dynPulse",
    category: "dynamic",
    tags: ["dynamic", "13c", "events"],
    docs: "modes",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_dyn_pulse.json",
    cite: "Yuan, Bennett & Rabinowitz (Nature Protocols 3:1328–1340, 2008, doi 10.1038/nprot.2008.131) & Munger et al. (Nature Biotechnology 26:1179–1186, 2008): kinetic [U-13C6]glucose pulse–chase in human A-549 cells (16 h dynamic run, unlabeled chase at t = 6 h).",
    actions: [],
    steps: [
      { id: "demo.dynPulse.intro", intro: true, open: "", view: "global" },
      { id: "demo.dynPulse.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.dynPulse.1", sel: "#dynSection", task: "sim", open: "", view: "global" },
      { id: "demo.dynPulse.2", sel: "#secEvents", task: "sim", open: "", view: "global" },
      { id: "demo.dynPulse.3", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", frameTime: 0.35, selectMet: "glucose-6-phosphate" },
      { id: "demo.dynPulse.4", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", frameTime: 6.0, selectMet: "pyruvate" },
      { id: "demo.dynPulse.5", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glycolysis / Gluconeogenesis", frameTime: 16.0, selectMet: "pyruvate" },
      { id: "demo.dynPulse.6", sel: "#details", task: "sim", open: "", view: "global", frameTime: 6.0 },
    ],
  },
  {
    id: "dynEcoli",
    category: "dynamic",
    tags: ["dynamic", "diauxic", "flux"],
    docs: "modes",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_dyn_ecoli.json",
    cite: "Varma & Palsson (Appl. Environ. Microbiol. 60:3724–3731, 1994, doi 10.1128/aem.60.10.3724-3731.1994) & Enjalbert et al. (BMC Microbiol. 15:23, 2015): E. coli W3110 aerobic glucose overflow to acetate and automatic diauxic shift to acetate consumption (3.3 h dFBA).",
    actions: [],
    steps: [
      { id: "demo.dynEcoli.intro", intro: true, open: "", view: "global" },
      { id: "demo.dynEcoli.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.dynEcoli.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.dynEcoli.2", sel: "#dynSection", task: "sim", open: "", view: "global" },
      { id: "demo.dynEcoli.3", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Pyruvate Metabolism", frameTime: 2.03, selectRxn: "PTAr" },
      { id: "demo.dynEcoli.4", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Pyruvate Metabolism", frameTime: 3.30, selectRxn: "PTAr" },
      { id: "demo.dynEcoli.4b", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Anaplerotic Reactions", frameTime: 3.30, selectRxn: "ICL" },
      { id: "demo.dynEcoli.5", sel: "#details", task: "sim", open: "", view: "global", frameTime: 3.30 },
    ],
  },
  {
    id: "dynYeast",
    category: "dynamic",
    tags: ["dynamic", "diauxic", "events"],
    docs: "modes",
    needs: { model: "yeast-gem" },
    sessionFile: "data/demos/session_dyn_yeast.json",
    cite: "van Hoek, van Dijken & Pronk (Appl. Environ. Microbiol. 64:4226–4233, 1998, doi 10.1128/aem.64.11.4226-4233.1998) & Zampar et al. (Mol. Syst. Biol. 9:651, 2013): S. cerevisiae CEN.PK113-7D Crabtree fermentation, diauxic ethanol respiration and fed-batch glucose pulse at t = 11 h.",
    actions: [],
    steps: [
      { id: "demo.dynYeast.intro", intro: true, open: "", view: "global" },
      { id: "demo.dynYeast.ctx", sel: "#secContext", task: "sim", open: "", view: "global" },
      { id: "demo.dynYeast.1", sel: "#secMedium", task: "sim", open: "", view: "global" },
      { id: "demo.dynYeast.2", sel: "#secEvents", task: "sim", open: "", view: "global" },
      { id: "demo.dynYeast.3", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Pyruvate metabolism", frameTime: 2.0 },
      { id: "demo.dynYeast.4", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Citrate cycle (TCA cycle)", frameTime: 7.1 },
      { id: "demo.dynYeast.5", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glycolysis / gluconeogenesis", frameTime: 11.1 },
      { id: "demo.dynYeast.6", sel: "#details", task: "sim", open: "", view: "global", frameTime: 13.0 },
    ],
  },
  {
    id: "editButyrate",
    category: "dynamic",
    tags: ["editing", "dynamic", "diauxic", "events", "compare"],
    docs: "editing",
    needs: { model: "ecoli-gem" },
    sessionFile: "data/demos/session_edit_butyrate.json",
    cite: "Katz, Grajeda-Iglesias, Agranovich et al. (PLOS Genetics 19:e1010812, 2023, doi 10.1371/journal.pgen.1010812): E. coli K-12 MG1655 butyrate production & diauxic shift to butyrate consumption — gap-filling missing butyrate synthesis reactions with the Model Editor and simulating the emergent glucose → butyrate shift (3.4 h dFBA).",
    actions: [],
    steps: [
      { id: "demo.editButyrate.intro", intro: true, open: "", view: "global", editMode: false },
      { id: "demo.editButyrate.ctx", sel: "#secContext", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.editButyrate.1", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.editButyrate.2", sel: "#mtNewBox", open: "editMet", editId: "4hbcoa_c", editMode: true },
      { id: "demo.editButyrate.3", sel: "#rxEqBox", open: "editRxn", editId: "HBCT4", editMode: true },
      { id: "demo.editButyrate.4", sel: "#rxIssues", open: "editRxn", editId: "BTE", editMode: true },
      { id: "demo.editButyrate.5", sel: "#rxLb", open: "editRxn", editId: "BUTCT", editMode: true },
      { id: "demo.editButyrate.6", sel: "#secMedium", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.editButyrate.7", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Alternate Carbon Metabolism", frameTime: 1.75, selectRxn: "BUTCT", editMode: false },
      { id: "demo.editButyrate.8", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Alternate Carbon Metabolism", frameTime: 3.40, selectRxn: "BUTCT", editMode: false },
      { id: "demo.editButyrate.9", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Membrane Lipid Metabolism", frameTime: 3.40, selectRxn: "ACOAD1f", editMode: false },
      { id: "demo.editButyrate.10", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Anaplerotic Reactions", frameTime: 3.40, selectRxn: "ICL", editMode: false },
      { id: "demo.editButyrate.11", sel: "#secCompare", task: "cmp", open: "", view: "global", frameTime: 3.40, editMode: false },
    ],
  },
  {
    id: "xenoApap",
    category: "core",
    tags: ["xenobiotics", "editing", "13c", "objectives", "compare", "pools"],
    docs: "editing",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_xeno_apap.json",
    cite: "Ghrayeb et al. (Cell Metabolism 36:116–129, Jan 2024, PMC10777734): Serine synthesis via reversed SHMT2 drives glycine depletion and acetaminophen (APAP) hepatotoxicity in MASLD — Approach A (steady-state Model Editing + max APAP-GSH detoxification capacity + [U-13C2]glycine tracing).",
    actions: [],
    steps: [
      { id: "demo.xenoApap.intro", intro: true, open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.ctx", sel: "#secContext", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.1", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.xenoApap.2", sel: "#rxEqBox", open: "editRxn", editId: "APAP_GST", editMode: true },
      { id: "demo.xenoApap.3", sel: "#rxLb", open: "editRxn", editId: "MAR05114", editMode: true },
      { id: "demo.xenoApap.4", sel: "#secObjective", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.4b", sel: "#secCompare", task: "cmp", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.4c", sel: "#secMedium", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.4d", sel: "#secPerturb", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApap.4e", sel: "#rxLb", open: "editRxn", editId: "MAR04792", editMode: true },
      { id: "demo.xenoApap.5", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Drug metabolism", cmpView: "ab", layer: "flux", selectRxn: "APAP_GST", editMode: false },
      { id: "demo.xenoApap.6", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Glycine, serine and threonine metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR04792", editMode: false },
      { id: "demo.xenoApap.7", sel: "#map", task: "cmp", open: "", view: "sub", pathway: "Glutathione metabolism", cmpView: "ab", layer: "flux", selectRxn: "MAR04326", editMode: false },
      { id: "demo.xenoApap.8", sel: "#poolSummary, #details", task: "cmp", open: "", view: "global", layer: "pools", editMode: false },
      { id: "demo.xenoApap.8b", sel: "#rxMapBox", open: "editRxn", editId: "APAP_GST", editMode: true },
      { id: "demo.xenoApap.8c", sel: "#details", task: "cmp", open: "", view: "sub", pathway: "Drug metabolism", cmpView: "ab", layer: "flux", selectMet: "acetaminophen-glutathione-conjugate", scrollDetails: "#detMid", editMode: false },
      { id: "demo.xenoApap.9", sel: "#secCompare", task: "cmp", open: "", view: "global", editMode: false },
    ],
  },
  {
    id: "xenoApapDyn",
    category: "dynamic",
    tags: ["xenobiotics", "editing", "dynamic", "13c", "events", "compare"],
    docs: "modes",
    needs: { model: "human-gem" },
    sessionFile: "data/demos/session_xeno_apap_dyn.json",
    cite: "Ghrayeb et al. (Cell Metabolism 36:116–129, Jan 2024, PMC10777734): Approach B (PK-dFBA) — Forced/passive acetaminophen bolus kinetics, Phase II (SULT1A1/UGT) saturation, CYP2E1 → NAPQI → GSH spillover, [U-13C6]glucose glucuronidation tracing, and therapeutic vs. overdose comparison in human hepatocytes.",
    actions: [],
    steps: [
      { id: "demo.xenoApapDyn.intro", intro: true, open: "", view: "global", editMode: false },
      { id: "demo.xenoApapDyn.ctx", sel: "#secContext", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApapDyn.1", sel: "#secEdits", task: "sim", open: "", view: "global", editMode: true },
      { id: "demo.xenoApapDyn.2", sel: "#mcForcedWrap", open: "medcalc", calcMet: "acetaminophen/paracetamol", editMode: false },
      { id: "demo.xenoApapDyn.3", sel: "#secEvents", task: "sim", open: "", view: "global", editMode: false },
      { id: "demo.xenoApapDyn.4", sel: "#timeline", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 1.5, selectRxn: "MAR12468", editMode: false },
      { id: "demo.xenoApapDyn.5", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 2.5, selectRxn: "APAP_GST", editMode: false },
      { id: "demo.xenoApapDyn.6", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Glutathione metabolism", frameTime: 2.5, selectRxn: "MAR04326", editMode: false },
      { id: "demo.xenoApapDyn.7", sel: "#map", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 12.0, selectRxn: "APAP_GST", editMode: false },
      { id: "demo.xenoApapDyn.8", sel: "#secCompare", task: "cmp", open: "", view: "global", frameTime: 2.5, editMode: false },
      { id: "demo.xenoApapDyn.8b", sel: "#details", task: "sim", open: "", view: "sub", pathway: "Drug metabolism", frameTime: 5.0, cmpView: "b", layer: "flux", selectMet: "Acetaminophen glucuronide", scrollDetails: "#detMid", editMode: false },
      { id: "demo.xenoApapDyn.9", sel: "#details", task: "sim", open: "", view: "global", frameTime: 2.5, editMode: false },
    ],
  },
];

export const demoById = (id) => DEMOS.find((d) => d.id === id);

/**
 * Replay a demo's actions (or import its sessionFile), show the Import Summary modal,
 * and launch the step-by-step walkthrough once the user closes the modal.
 */
export async function runDemo(demo, api) {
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

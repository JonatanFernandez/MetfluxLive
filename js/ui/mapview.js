// Canvas renderer for the global (subsystem) map and the per-pathway maps.
// Flux is encoded as edge width, particle speed and node size; isotope enrichment as colour.

import { fluxChange } from "../core/change.js";

const UNIT = 64; // px per layout unit at zoom 1
const COMP_DARK = {
  c: "#8fa3c8", m: "#ff9f5a", e: "#5fd38d", s: "#5fd38d", r: "#b48cff", x: "#3fd0c9",
  l: "#ff7eb6", g: "#f2d45c", n: "#6aa9ff", i: "#ff6b6b",
};
const COMP_LIGHT = {
  c: "#6f82aa", m: "#e07f3c", e: "#3c9e64", s: "#3c9e64", r: "#8d68d6", x: "#2a9e98",
  l: "#d65c94", g: "#b8981e", n: "#4a82d6", i: "#d65656",
};
/** Compartment colours of the current theme (mutated in place by setMapTheme). */
export const COMP_COLORS = { ...COMP_DARK };
// neutral colours of the map; the data ramps (enrichment, change, free energy) are shared by both themes
const THEMES = {
  dark: {
    flux: [76, 201, 240], particle: "rgba(190,240,255,0.85)", blend: "lighter", halo: "rgba(8,12,24,0.92)",
    inactiveEdge: "rgba(125,145,190,0.13)", structEdge: "rgba(125,145,190,0.10)", guide: "rgba(125,145,190,0.25)", guideText: "rgba(147,162,198,0.9)",
    metOn: "#1d3350", metOff: "#141c30", rxnOn: "#e8eefc", rxnTransport: "#9fb4d8", rxnOff: "#2a3552",
    labelOn: "#eef3ff", labelOff: "rgba(170,185,215,0.6)", rxnLabelOn: "#b8c6e6", rxnLabelOff: "rgba(140,155,190,0.5)", groupLabelOff: "rgba(165,180,212,0.62)",
    hover: "rgba(255,255,255,0.55)", extHi: "#ffbe3c", extHiGlow: "rgba(255,190,60,0.44)", selected: "#ffffff", pulse: [255, 255, 255], gene: "#b48cff", regUp: "#3ddc97", regDown: "#ffa03c", ko: "#ff5d6c", blocked: "#6b768f", flexFix: "#5fd38d", flexReq: "#4cc9f0", flexOpt: "#ffbe3c", rev: "#e15bd8", skelEdge: [135, 152, 190],
    groupOff: "#151d33", groupRing: "rgba(235,242,255,0.9)", groupRingOff: "rgba(130,148,190,0.45)", groupListOnly: "rgba(160,175,210,0.45)",
    groupFill: (s) => `rgb(${28 + 30 * s},${60 + 90 * s},${92 + 110 * s})`, unknown: [70, 80, 108],
  },
  light: {
    flux: [43, 124, 170], particle: "rgba(30,96,140,0.75)", blend: "source-over", halo: "rgba(247,248,251,0.92)",
    inactiveEdge: "rgba(90,105,140,0.18)", structEdge: "rgba(90,105,140,0.13)", guide: "rgba(90,105,140,0.3)", guideText: "rgba(95,108,135,0.95)",
    metOn: "#d3e3f0", metOff: "#eef1f6", rxnOn: "#3a4560", rxnTransport: "#7f8fb2", rxnOff: "#c9d0dd",
    labelOn: "#263046", labelOff: "rgba(90,102,128,0.65)", rxnLabelOn: "#4a5672", rxnLabelOff: "rgba(110,122,148,0.55)", groupLabelOff: "rgba(95,108,135,0.7)",
    hover: "rgba(40,50,70,0.45)", extHi: "#d97706", extHiGlow: "rgba(217,119,6,0.34)", selected: "#283044", pulse: [40, 60, 90], gene: "#8d68d6", regUp: "#0e8f63", regDown: "#b55309", ko: "#d04452", blocked: "#9aa3b4", flexFix: "#2f8a52", flexReq: "#2b7caa", flexOpt: "#b26f0e", rev: "#b0309f", skelEdge: [110, 124, 154],
    groupOff: "#e6eaf1", groupRing: "rgba(45,62,92,0.75)", groupRingOff: "rgba(120,134,165,0.45)", groupListOnly: "rgba(120,134,165,0.45)",
    groupFill: (s) => `rgb(${222 - 150 * s},${234 - 100 * s},${244 - 60 * s})`, unknown: [196, 202, 214],
  },
};
let TH = THEMES.dark, themeName = "dark";

/**
 * Colour scales the user can choose (Appearance dialog). Every ramp starts and ends at mid lightness, so that both
 * ends stay visible on the dark and the light background.
 */
export const NODE_SHAPES = ["circle", "diamond", "square", "triangle", "hexagon", "star"];
export const NODE_SIZE_RANGE = { min: 10, max: 1000, def: 100 }; // % (0.1x to 10x on a log10 slider)

export const SCALES = {
  // enrichment, from unlabelled to fully labelled
  enrich: {
    default: [[118, 136, 176], [255, 190, 60], [255, 120, 50], [255, 45, 120]], // slate -> amber -> magenta
    viridis: [[72, 40, 120], [49, 104, 142], [33, 145, 140], [94, 201, 98], [222, 205, 30]],
    plasma: [[106, 0, 168], [177, 42, 144], [225, 100, 98], [252, 166, 54], [230, 210, 40]],
    inferno: [[55, 22, 92], [136, 34, 106], [204, 71, 80], [248, 148, 45], [246, 226, 118]],
    cividis: [[54, 78, 118], [94, 110, 124], [142, 144, 124], [192, 178, 108], [238, 214, 76]],
    magma: [[58, 24, 102], [132, 42, 130], [205, 76, 118], [248, 142, 106], [248, 222, 168]],
    coolwarm: [[118, 136, 176], [80, 160, 230], [235, 140, 80], [210, 40, 50]],
    ylgnbu: [[118, 136, 176], [190, 222, 140], [82, 188, 162], [44, 132, 186], [38, 66, 146]],
  },
  // change against the reference: down (negative log2FC) / up (positive log2FC); midpoint is neutral slate
  delta: {
    default: { down: [52, 190, 108], up: [235, 72, 72] },      // green (down) - red (up), classic publication default
    redgreen: { down: [235, 72, 72], up: [52, 190, 108] },     // red (down) - green (up)
    blueorange: { down: [90, 150, 255], up: [255, 159, 90] },  // blue - orange (colour-blind safe)
    redblue: { down: [70, 130, 235], up: [230, 75, 70] },      // blue - red
    greenpurple: { down: [165, 105, 230], up: [60, 180, 105] },// purple - green (colour-blind safe)
    tealamber: { down: [42, 188, 195], up: [245, 175, 52] },   // teal - amber (colour-blind safe)
    cyanmagenta: { down: [60, 195, 240], up: [232, 78, 188] }, // cyan - magenta
    brownteal: { down: [198, 134, 68], up: [42, 178, 158] },   // brown - teal (BrBG, colour-blind safe)
  },
  // free energy: uphill colour, and the downhill ramp
  energy: {
    default: { up: [176, 120, 255], down: [[124, 138, 170], [255, 196, 70], [255, 80, 60]] },
    cb: { up: [70, 150, 240], down: [[124, 138, 170], [235, 195, 60], [225, 110, 20]] },
    tealcoral: { up: [52, 192, 186], down: [[124, 138, 170], [240, 156, 98], [228, 76, 92]] },
    viridis: { up: [120, 86, 196], down: [[110, 126, 158], [46, 168, 146], [224, 206, 48]] },
    crimson: { up: [88, 144, 232], down: [[124, 138, 170], [220, 112, 124], [196, 36, 68]] },
  },
  // compartments: a set chosen by search so that every pair stays apart under protanopia and deuteranopia
  // (OKLab ΔE ≥ 11 on the dark background, ≥ 7.6 on the light one, where the [c]/[m] labels and the legend also name them)
  comp: {
    default: null,
    cvd: {
      dark: { c: "#ffffff", m: "#e69f00", i: "#e69f00", e: "#009e73", s: "#009e73", r: "#b48cff", x: "#8a5a00", l: "#ffb3d1", g: "#f0e442", n: "#0072b2" },
      light: { c: "#000000", m: "#8a5a00", i: "#8a5a00", e: "#2f8a52", s: "#2f8a52", r: "#5e3c99", x: "#56b4e9", l: "#cc79a7", g: "#b8a800", n: "#0072b2" },
    },
  },
  // colour of flux lines (null = the theme's own)
  flux: {
    default: null,
    green: { dark: [95, 211, 141], light: [47, 138, 82] },
    orange: { dark: [255, 159, 90], light: [196, 100, 30] },
    violet: { dark: [180, 140, 255], light: [118, 80, 196] },
    rose: { dark: [244, 114, 168], light: [188, 58, 114] },
    gold: { dark: [242, 208, 84], light: [176, 132, 16] },
    teal: { dark: [64, 212, 198], light: [26, 140, 132] },
    grey: { dark: [205, 214, 235], light: [70, 80, 100] },
  },
};
let LOOK = { enrich: "default", delta: "default", energy: "default", comp: "default", flux: "default", metSize: "100", rxnSize: "100", metShape: "circle", rxnShape: "diamond" };
let RAMP = SCALES.enrich.default;
let D_UP = SCALES.delta.default.up, D_DOWN = SCALES.delta.default.down;
const D_SAME = [124, 138, 170];
let G_DOWN = SCALES.energy.default.down, G_UP = SCALES.energy.default.up;
let MET_SCALE = 1, RXN_SCALE = 1, MET_SHAPE = "circle", RXN_SHAPE = "diamond";

function applyLook() {
  const pick = (k) => SCALES[k][LOOK[k]] ?? SCALES[k].default;
  RAMP = pick("enrich");
  ({ up: D_UP, down: D_DOWN } = pick("delta"));
  ({ up: G_UP, down: G_DOWN } = pick("energy"));
  MET_SCALE = Math.max(0.1, Math.min(10, (+LOOK.metSize || 100) / 100));
  RXN_SCALE = Math.max(0.1, Math.min(10, (+LOOK.rxnSize || 100) / 100));
  MET_SHAPE = NODE_SHAPES.includes(LOOK.metShape) ? LOOK.metShape : "circle";
  RXN_SHAPE = NODE_SHAPES.includes(LOOK.rxnShape) ? LOOK.rxnShape : "diamond";
  const base = THEMES[themeName] || THEMES.dark, fl = pick("flux")?.[themeName === "light" ? "light" : "dark"];
  if (fl) {
    const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
    const lightT = themeName === "light", off = lightT ? [230, 234, 241] : [21, 29, 51];
    TH = { ...base, flux: fl, particle: `rgba(${mix(fl, lightT ? [0, 0, 0] : [255, 255, 255], lightT ? 0.3 : 0.55).join(",")},0.85)`,
      groupFill: (x) => `rgb(${mix(off, fl, 0.3 + 0.7 * x).join(",")})` };
  } else TH = base;
  const comp = pick("comp")?.[themeName === "light" ? "light" : "dark"];
  Object.assign(COMP_COLORS, comp || (themeName === "light" ? COMP_LIGHT : COMP_DARK));
  if (typeof document !== "undefined" && document.documentElement?.style) {
    const lightT = themeName === "light";
    const adj = (rgb) => (lightT ? rgb.map((x) => Math.round(x * 0.78)) : rgb);
    const st = document.documentElement.style;
    st.setProperty("--delta-up", `rgb(${adj(D_UP).join(",")})`);
    st.setProperty("--delta-down", `rgb(${adj(D_DOWN).join(",")})`);
    st.setProperty("--delta-up-bg", `rgba(${D_UP.join(",")},${lightT ? 0.14 : 0.16})`);
    st.setProperty("--delta-down-bg", `rgba(${D_DOWN.join(",")},${lightT ? 0.14 : 0.16})`);
  }
}

/** Current node marker size multipliers & shapes (for legends, previews & tests). */
export const nodeStyle = () => ({ metScale: MET_SCALE, rxnScale: RXN_SCALE, metShape: MET_SHAPE, rxnShape: RXN_SHAPE });

/** Trace a closed geometric marker path onto a 2D Canvas or Canvas2Svg context. */
export function nodeShapePath(ctx, shape, cx, cy, r) {
  ctx.beginPath();
  if (shape === "diamond") {
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath();
  } else if (shape === "square") {
    const h = r * 0.86;
    ctx.rect(cx - h, cy - h, 2 * h, 2 * h);
  } else if (shape === "triangle") {
    const rr = r * 1.18;
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr + r * 0.14;
      if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else if (shape === "hexagon") {
    const rr = r * 1.06;
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 6 + (k * Math.PI) / 3;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else if (shape === "star") {
    const rOut = r * 1.24, rIn = r * 0.52;
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? rIn : rOut;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr + r * 0.06;
      if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, r, 0, 6.2832);
  }
}

/** Tiny inline SVG icon of a node marker shape (for Appearance previews & legends). */
export function nodeShapeSvg(shape, fill = "currentColor", stroke = "none", size = 14) {
  const c = size / 2, r = size * 0.36;
  const st = stroke && stroke !== "none" ? ` stroke="${stroke}" stroke-width="1.3"` : "";
  if (shape === "diamond") return `<svg width="${size}" height="${size}" aria-hidden="true"><polygon points="${c},${c - r} ${c + r},${c} ${c},${c + r} ${c - r},${c}" fill="${fill}"${st}/></svg>`;
  if (shape === "square") { const h = r * 0.86; return `<svg width="${size}" height="${size}" aria-hidden="true"><rect x="${c - h}" y="${c - h}" width="${2 * h}" height="${2 * h}" fill="${fill}"${st}/></svg>`; }
  if (shape === "triangle") {
    const pts = [0, 1, 2].map((k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3; return `${(c + Math.cos(a) * r * 1.15).toFixed(1)},${(c + Math.sin(a) * r * 1.15 + r * 0.14).toFixed(1)}`; }).join(" ");
    return `<svg width="${size}" height="${size}" aria-hidden="true"><polygon points="${pts}" fill="${fill}"${st}/></svg>`;
  }
  if (shape === "hexagon") {
    const pts = [0, 1, 2, 3, 4, 5].map((k) => { const a = -Math.PI / 6 + (k * Math.PI) / 3; return `${(c + Math.cos(a) * r * 1.06).toFixed(1)},${(c + Math.sin(a) * r * 1.06).toFixed(1)}`; }).join(" ");
    return `<svg width="${size}" height="${size}" aria-hidden="true"><polygon points="${pts}" fill="${fill}"${st}/></svg>`;
  }
  if (shape === "star") {
    const pts = Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.52 : r * 1.22; return `${(c + Math.cos(a) * rr).toFixed(1)},${(c + Math.sin(a) * rr + r * 0.06).toFixed(1)}`; }).join(" ");
    return `<svg width="${size}" height="${size}" aria-hidden="true"><polygon points="${pts}" fill="${fill}"${st}/></svg>`;
  }
  return `<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="${fill}"${st}/></svg>`;
}

/** Switch the neutral colours of every map (and COMP_COLORS) to "dark" or "light". */
// Compartment colours are keyed by Human-GEM's compartment letters; other models map theirs by role
// (yeast-GEM "p" is the peroxisome, iML1515 "p" the periplasm…), set with setCompAliases().
let COMP_ALIAS = {};
const ROLE_KEY = { cyt: "c", ext: "e", mito: "m", inner: "i", nuc: "n", er: "r", golgi: "g", lyso: "l", perox: "x", vac: "l", peri: "s", lipid: "g" };
export function setCompAliases(compRole, membraneOf = {}) {
  COMP_ALIAS = {};
  for (const [c, role] of Object.entries(compRole)) if (ROLE_KEY[role]) COMP_ALIAS[c] = ROLE_KEY[role];
  for (const [c, parent] of Object.entries(membraneOf)) COMP_ALIAS[c] = COMP_ALIAS[parent] || parent;
}
export const compColor = (c) => COMP_COLORS[COMP_ALIAS[c] ?? c] || COMP_COLORS.c;

export function setMapTheme(name) {
  themeName = THEMES[name] ? name : "dark";
  applyLook();
}

/** Choose colour scales: { enrich, delta, energy, comp, flux } (names from SCALES; unknown names = default). */
export function setMapLook(look) {
  LOOK = { ...LOOK, ...look };
  applyLook();
}

export function enrichColor(e, alpha = 1) {
  const t = Math.pow(Math.min(1, Math.max(0, e)), 0.55) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
  const c = RAMP[i].map((x, k) => Math.round(x + (RAMP[i + 1][k] - x) * f));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

/** Colour that marks a reaction running the other way in B ("B vs A" view). */
export const revColor = () => TH.rev;
/** The two regulon ring colours, for the legend. */
export const regColors = () => ({ up: TH.regUp, down: TH.regDown, mixed: TH.gene });
/** Theme-adapted semantic colours for all map layers & legends. */
export const layerColors = () => ({
  ok: TH.regUp, warn: TH.flexOpt, bad: TH.ko, rev: TH.rev, muted: TH.blocked, gene: TH.gene,
  flexFix: TH.flexFix, flexReq: TH.flexReq, flexOpt: TH.flexOpt, flexLoop: TH.ko,
  flux: `rgb(${TH.flux.join(",")})`, skel: `rgb(${TH.skelEdge.join(",")})`,
  down: `rgb(${D_DOWN.join(",")})`, up: `rgb(${D_UP.join(",")})`,
});

// flux change against the reference: blue (down) - slate (same) - orange (up) by default
export function deltaColor(d, alpha = 1) {
  const k = d ? Math.min(1, 0.3 + Math.abs(d) * 1.2) : 0, to = d > 0 ? D_UP : D_DOWN;
  const c = D_SAME.map((x, i) => Math.round(x + (to[i] - x) * k));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}
// free energy: violet (uphill at 1 mM) - slate (near equilibrium) - amber - red (strongly dissipating); NaN = unknown
export function energyColor(g, alpha = 1) {
  if (!Number.isFinite(g)) return `rgba(${TH.unknown[0]},${TH.unknown[1]},${TH.unknown[2]},${alpha})`;
  let c;
  if (g >= 0) {
    const t = Math.min(1, g) * 2, i = Math.min(1, Math.floor(t)), f = t - i;
    c = G_DOWN[i].map((x, k) => Math.round(x + (G_DOWN[i + 1][k] - x) * f));
  } else {
    const k = Math.min(1, -g);
    c = G_DOWN[0].map((x, i) => Math.round(x + (G_UP[i] - x) * k));
  }
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}
const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

export class MapView {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.hooks = hooks; // { onSelect(node), onOpen(node), onHover(node, x, y) }
    this.cam = { x: 0, y: 0, z: 1 };
    this.camTarget = null;
    this.scene = { kind: "empty", nodes: [], edges: [] };
    this.hover = -1;
    this.extHover = null; // { nodes: Set<idx>, edge: [a, b] | null } driven by sidebar hover
    this.selected = -1;
    this.pulse = null;
    this.options = { particles: true, inactive: true, blocked: true };
    this.tracerOn = false;
    this.mode = "flux"; // flux | tracer | delta
    this.layer = "flux"; // flux | pools | dg | flex | mtb | rna | rnaPools | multiomics | thermoCoh | coexpr
    this.isLens = false;
    this.masked = false;
    this.time = 0;
    this._bind();
    this._resize();
    new ResizeObserver(() => this._resize()).observe(canvas.parentElement);
    const loop = (t) => { this._frame(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ scene ----
  setScene(scene, keepCamera = false) {
    this.scene = scene;
    this.hover = -1;
    this.extHover = null;
    this.selected = -1;
    scene.nodes.forEach((n) => { n.s = 0; n.e = 0; n.flux = 0; n._rxns = null; });
    scene.edges.forEach((e, i) => {
      e.s = 0; e.flux = 0; e.phase = (i * 0.618) % 1;
      if (scene.kind === "sub") {
        const mn = scene.nodes[e.m], rn = scene.nodes[e.r];
        if (mn && rn) (mn._rxns || (mn._rxns = [])).push(rn);
      }
    });
    if (!keepCamera) this.fit(false);
  }

  /** Highlight a node, node set, or global flow edge from the sidebar without stealing selection. */
  setExternalHover(spec) {
    if (!spec) { this.extHover = null; return; }
    const nodes = new Set();
    let edge = null;
    if (Array.isArray(spec.edge) && spec.edge[0] >= 0 && spec.edge[1] >= 0) {
      edge = spec.edge;
      nodes.add(edge[0]);
      nodes.add(edge[1]);
    }
    if (typeof spec.node === "number" && spec.node >= 0) nodes.add(spec.node);
    if (spec.type !== undefined && spec.ref !== undefined) {
      const i = this.findNode(spec.type, spec.ref);
      if (i >= 0) nodes.add(i);
    }
    if (spec.nodes) for (const i of spec.nodes) if (i >= 0) nodes.add(i);
    this.extHover = nodes.size || edge ? { nodes, edge } : null;
  }

  /** Bottom y (in canvas px) of the floating top HUD bar, so guides and fit() stay clear of it. */
  _hudTop() {
    const bar = this.canvas?.parentElement?.querySelector("#stageTop");
    if (!bar) return 76;
    const h = bar.offsetHeight || 0;
    return h > 0 ? Math.min(bar.offsetTop + h, Math.floor(this.h * 0.35)) : 76;
  }

  /** Frame the scene; with activeOnly, frame just the nodes carrying flux (if any). */
  fit(animate = true, activeOnly = false) {
    let ns = this.scene.nodes;
    if (!ns.length) return;
    if (this.masked) { const vis = ns.filter((n) => !n.hidden); if (vis.length) ns = vis; }
    if (activeOnly) { const act = ns.filter((n) => n.s > 0 || (this.masked && !n.hidden)); if (act.length >= 2) ns = act; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of ns) { const r = n.type === 2 ? n.r : 0; x0 = Math.min(x0, n.x - r); y0 = Math.min(y0, n.y - r); x1 = Math.max(x1, n.x + r); y1 = Math.max(y1, n.y + r); }
    // the cell backdrop is always framed whole, so that the organelles keep their context
    for (const r of this.scene.regions || []) { x0 = Math.min(x0, r.x - r.rx); y0 = Math.min(y0, r.y - r.ry, r.ly ?? r.y); x1 = Math.max(x1, r.x + r.rx); y1 = Math.max(y1, r.y + r.ry); }
    // include top cascade/axis guides so "medium (extracellular)" and Catabolism/Anabolism stay clear of #stageTop
    for (const g of this.scene.guides || []) y0 = Math.min(y0, g.y);
    if (this.scene.axisTopY !== undefined) y0 = Math.min(y0, this.scene.axisTopY);
    const hasGuides = !!(this.scene.guides?.length || this.scene.vGuides?.length);
    const w = this.w, h = this.h, padX = 80, padBot = 74;
    const padTop = Math.max(96, this._hudTop() + (hasGuides ? 42 : 20));
    const availH = Math.max(120, h - padTop - padBot);
    const z = Math.max(0.04, Math.min((w - 2 * padX) / Math.max(1e-6, (x1 - x0) * UNIT), availH / Math.max(1e-6, (y1 - y0) * UNIT), 2.2));
    const yShift = (padTop - padBot) / (2 * UNIT * z);
    const target = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - yShift, z };
    this.homeZoom = target.z;
    if (animate) this.camTarget = target; else { this.cam = target; this.camTarget = null; }
  }

  focusNode(i, zoom) {
    const n = this.scene.nodes[i];
    if (!n) return;
    this.camTarget = { x: n.x, y: n.y, z: zoom ?? Math.min(1.5, Math.max(this.cam.z, 1.0, (this.homeZoom || 1) * 1.6)) };
    this.selected = i;
    this.pulse = { node: i, t0: performance.now() };
  }

  /** Where node i is drawn, in client (viewport) pixels; null when off the canvas. */
  screenOf(i) {
    const n = this.scene.nodes[i];
    if (!n) return null;
    const r = this.canvas.getBoundingClientRect(), x = r.left + this._sx(n.x), y = r.top + this._sy(n.y);
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? { x, y } : null;
  }

  /** Camera aimed at node i, closer (used to show a pathway being opened). */
  zoomTowards(i, factor = 2.4) {
    const n = this.scene.nodes[i];
    if (n) this.camTarget = { x: n.x, y: n.y, z: this.cam.z * factor };
  }

  /** Start from further out and glide to the framed scene (fit) — how a newly opened map arrives. */
  arrive(activeOnly = false, from = 0.45) {
    this.fit(false, activeOnly);
    const g = { ...this.cam };
    this.cam = { x: g.x, y: g.y, z: g.z * from };
    this.camTarget = g;
  }

  findNode(type, ref) { return this.scene.nodes.findIndex((n) => n.type === type && n.ref === ref); }

  /**
   * Push per-frame values.
   * sub scenes: { v, turnover, metE, uncertain, ref, refE (label of the compared scenario), mask: { rxn, met }, perturb: Map }
   * global:     { gFlux, gE, gD, gHas, flows, minE }
   * both:       { mode: "flux" | "tracer" | "delta" | "dlabel" }
   */
  setData(d) {
    const sc = this.scene;
    this.layer = d.layer || (d.dG || d.energy ? "dg" : "flux");
    this.isLens = this.layer !== "flux" && this.layer !== "dg";
    // "dlabel" (label difference against a compared scenario) is drawn with the delta colours
    this.dlabel = !this.isLens && d.mode === "dlabel";
    // free energy (dG'm per reaction, or per group) is drawn with the delta machinery and its own palette
    this.energy = this.layer === "dg" || !!(d.dG || d.energy);
    // "change" (B vs A view): colour = change of size, width = |B − A|, reversals / on / off marked apart (core/change.js)
    this.change = !this.isLens && d.mode === "change" && !this.energy && !this.dlabel;
    this.mtbOn = (this.layer === "mtb" || this.layer === "multiomics") && !!(d.mtb || d.mtbGlobal);
    this.rnaOn = (this.layer === "rna" || this.layer === "multiomics") && !!(d.rna || d.rnaGlobal);
    this.poolsOn = this.layer === "pools" && !!(d.poolsSub || d.poolsGlobal);
    this.rnaPoolsOn = this.layer === "rnaPools" && !!(d.rnaPoolsSub || d.rnaPoolsGlobal);
    this.multiOn = this.layer === "multiomics" && !!(d.multiSub || d.multiGlobal);
    this.thermoOn = this.layer === "thermoCoh" && !!(d.thermoSub || d.thermoGlobal);
    this.flexOn = this.layer === "flex" && !!(d.flex || d.flexGlobal);
    this.coexOn = this.layer === "coexpr" && !!(d.coexSub || d.coexGlobal);
    this.mode = this.isLens ? "flux" : (this.dlabel || this.energy || this.change ? "delta" : d.mode || "flux");
    this.tracerOn = !this.isLens && this.mode === "tracer";
    this.masked = !!(d.mask || d.gHas);
    const logScale = (x, max, dec = 4, floor = 0.04) => (x > 0 && max > 0 ? Math.min(1, Math.max(floor, 1 + Math.log10(x / max) / dec)) : 0);
    const rel = (a, b) => { const m = Math.max(a, b); return m > 0 ? (a - b) / m : 0; };
    if (sc.kind === "sub") {
      const mask = d.mask, ref = d.ref;
      let max = 0;
      // with a cofactor chosen, a reaction's edges carry how much of it the reaction makes or uses (d.qflux)
      const fl = (e) => { const j = sc.nodes[e.r].ref, x = d.v ? d.v[j] * e.coef : 0; return d.qflux ? Math.sign(x) * d.qflux[j] : x; };
      const chg = this.change && ref;
      let dmax = 0;
      for (const e of sc.edges) {
        const f = fl(e); e.f = f; if (Math.abs(f) > max) max = Math.abs(f);
        if (chg) {
          const a = ref[sc.nodes[e.r].ref] * e.coef;
          e.fa = a; e.dflux = Math.abs(f - a);
          if (Math.abs(a) > max) max = Math.abs(a);
          if (e.dflux > dmax) dmax = e.dflux;
        }
      }
      let tmax = 0;
      for (const n of sc.nodes) if (n.type === 0 && d.turnover) tmax = Math.max(tmax, d.turnover[n.ref], chg && d.refTurnover ? d.refTurnover[n.ref] : 0);
      const mtb = this.mtbOn ? (d.mtb || null) : null;
      const rna = this.rnaOn ? (d.rna || null) : null;
      const ps = this.poolsOn ? (d.poolsSub || null) : null;
      const rps = this.rnaPoolsOn ? (d.rnaPoolsSub || null) : null;
      const ms = this.multiOn ? (d.multiSub || null) : null;
      const ths = this.thermoOn ? (d.thermoSub || null) : null;
      const cxs = this.coexOn ? (d.coexSub || null) : null;
      for (const n of sc.nodes) {
        if (n.type === 0) {
          n.flux = d.turnover ? d.turnover[n.ref] : 0; n.s = logScale(n.flux, tmax);
          n.e = d.metE ? d.metE[n.ref] : 0; n.unc = d.uncertain ? d.uncertain[n.ref] : 0;
          n.de = this.dlabel ? Math.max(-1, Math.min(1, 3 * (n.e - (d.refE ? d.refE[n.ref] : 0)))) : 0;
          if (chg && d.refTurnover) { // size from the larger of A and B, colour from the change of turnover
            const t0 = d.refTurnover[n.ref];
            n.s = logScale(Math.max(n.flux, t0), tmax); n.de = fluxChange(t0, n.flux).size;
          }
          n.hidden = !!mask && !mask.met[n.ref];
          n.sup = !!(d.supplied && d.supplied.has(n.ref)); // present in the culture medium or injected source
          const fc = mtb ? mtb.fcByMet.get(n.ref) : undefined;
          n.mtbFc = fc !== undefined ? fc : NaN;
          n.mtbSig = !!(mtb && mtb.sigMets.has(n.ref));
          const psc = ps ? ps.scoreByMet.get(n.ref) : undefined;
          n.poolScore = psc !== undefined ? psc : NaN;
          n.poolSrc = ps ? ps.srcByMet.get(n.ref) || null : null;
          n.poolTop = !!(ps && ps.topMets.has(n.ref));
          const rpsc = rps ? rps.scoreByMet.get(n.ref) : undefined;
          n.rpScore = rpsc !== undefined ? rpsc : NaN;
          n.rpPinch = !!(rps && rps.pinchMets.has(n.ref));
          n.rpMed = !!(rps && rps.mediumMets.has(n.ref));
          n.rpTop = !!(rps && rps.topMets.has(n.ref));
          n.moStatus = ms ? ms.statusByMet.get(n.ref) || null : null;
          n.moTop = !!(ms && ms.topMets.has(n.ref));
        } else {
          n.flux = d.qflux ? d.qflux[n.ref] : d.v ? Math.abs(d.v[n.ref]) : 0; n.s = logScale(n.flux, max); n.dir = d.v ? Math.sign(d.v[n.ref]) : 0;
          const f0 = ref ? Math.abs(ref[n.ref]) : n.flux;
          n.d = rel(n.flux, f0); n.lost = !n.flux && f0 > 0; n.ck = null;
          if (chg) {
            const c = fluxChange(ref[n.ref], d.v ? d.v[n.ref] : 0);
            n.d = c.size; n.ck = c.kind; n.lost = false;
            n.s = logScale(Math.max(Math.abs(ref[n.ref]), n.flux), max);
          }
          n.hidden = !!mask && !mask.rxn[n.ref];
          n.pert = d.perturb ? d.perturb.get(n.ref) : undefined;
          n.ko = n.pert === 0; // impossible due to a direct or GPR gene knockout
          n.blk = !!(d.blocked && d.blocked.has(n.ref)); // no detected enzyme in the chosen cell type
          n.impossible = n.ko || n.blk;
          n.fx = d.flex ? d.flex.get(n.ref)?.cls : undefined; // flux variability class (FVA of the pathway)
          n.mtbObs = !!(mtb && mtb.obsRxns.has(n.ref));
          n.mtbTop = !!(mtb && mtb.topSteps.has(n.ref));
          const rfc = rna ? rna.fcByRxn.get(n.ref) : undefined;
          n.rnaFc = rfc !== undefined ? rfc : NaN;
          n.rnaSig = !!(rna && rna.sigRxns.has(n.ref));
          n.rnaIso = !!(rna && rna.isoRxns.has(n.ref));
          n.thStatus = ths ? ths.statusByRxn.get(n.ref) || null : null;
          const cz = cxs ? cxs.zByRxn.get(n.ref) : undefined;
          n.cxZ = cz !== undefined ? cz : NaN;
          n.cxSig = !!(cxs && cxs.sigRxns.has(n.ref));
          n.cxDisc = !!(cxs && cxs.discRxns.has(n.ref));
        }
      }
      if (this.energy && d.dG) { // reactions coloured by dG'm in the direction they run: -40 kJ/mol and below is full red
        for (const n of sc.nodes) {
          if (n.type !== 1) continue;
          const g = d.dG[n.ref], run = d.v && d.v[n.ref] ? Math.sign(d.v[n.ref]) * g : g;
          n.d = Number.isFinite(g) ? Math.max(-1, Math.min(1, -run / 40)) : NaN; n.lost = false;
        }
      }
      if (this.dlabel) { // a reaction takes the mean label change of the metabolites it touches
        const sum = new Map();
        for (const e of sc.edges) { const o = sum.get(e.r) || [0, 0]; o[0] += sc.nodes[e.m].de; o[1]++; sum.set(e.r, o); }
        for (const [i, o] of sum) { sc.nodes[i].d = o[0] / o[1]; sc.nodes[i].lost = false; }
      }
      for (const e of sc.edges) {
        const r = sc.nodes[e.r], m = sc.nodes[e.m];
        e.flux = Math.abs(e.f);
        e.s = logScale(e.flux, max);
        e.out = e.f > 0; // reaction -> metabolite
        e.e = m.e; e.d = this.dlabel ? m.de : r.d; e.lost = r.lost; e.ck = r.ck;
        if (chg) { // width = how much flux moved on this edge; unchanged flux stays as a thin grey line
          const moved = r.ck !== "same" && r.ck !== "zero";
          e.s = moved ? Math.max(0.08, logScale(e.dflux, dmax)) : e.f || e.fa ? 0.02 : 0;
          if (!e.f) e.out = e.fa > 0; // gone in B: drawn in the direction it ran in A
        }
        e.hidden = r.hidden || m.hidden;
      }
      if (mask) { // a metabolite touched only by affected reactions outside this map would float alone
        const linked = new Set();
        for (const e of sc.edges) if (!e.hidden) linked.add(e.m);
        sc.nodes.forEach((n, i) => { if (n.type === 0 && !linked.has(i)) n.hidden = true; });
      }
      sc.max = max;
    } else if (sc.kind === "global") {
      let max = 0;
      for (const n of sc.nodes) { n.flux = d.gFlux ? d.gFlux[n.ref] : 0; if (n.flux > max) max = n.flux; }
      const mg = this.mtbOn ? (d.mtbGlobal || null) : null;
      const rg = this.rnaOn ? (d.rnaGlobal || null) : null;
      const pg = this.poolsOn ? (d.poolsGlobal || null) : null;
      const rpg = this.rnaPoolsOn ? (d.rnaPoolsGlobal || null) : null;
      const mog = this.multiOn ? (d.multiGlobal || null) : null;
      const thg = this.thermoOn ? (d.thermoGlobal || null) : null;
      const fxg = this.flexOn ? (d.flexGlobal || null) : null;
      const cxg = this.coexOn ? (d.coexGlobal || null) : null;
      for (const n of sc.nodes) {
        n.s = logScale(n.flux, max); n.e = d.gE ? d.gE[n.ref] : 0; n.d = this.energy && d.energy ? d.energy[n.ref] : d.gD ? d.gD[n.ref] : 0;
        n.hidden = !!d.gHas && !d.gHas[n.ref];
        n.mtbFc = mg ? mg.medFc[n.ref] : NaN;
        n.mtbObs = !!(mg && mg.hasObs[n.ref]);
        n.mtbTop = !!(mg && mg.hasTop[n.ref]);
        n.rnaFc = rg ? rg.medFc[n.ref] : NaN;
        n.rnaN = rg ? rg.count[n.ref] : 0;
        n.poolScore = pg ? pg.scoreByG[n.ref] : NaN;
        n.poolSrc = pg ? pg.srcByG[n.ref] : null;
        n.rpScore = rpg ? rpg.scoreByG[n.ref] : NaN;
        n.rpPinch = !!(rpg && rpg.pinchByG[n.ref]);
        n.moContra = !!(mog && mog.hasContra[n.ref]);
        n.moConfirm = !!(mog && mog.hasConfirm[n.ref]);
        n.thStatus = thg ? thg.statusByG[n.ref] : null;
        n.flexHit = !!(fxg && fxg.ss === n.ss);
        n.cxZ = cxg && cxg.count[n.ref] ? cxg.medZ[n.ref] : NaN;
        n.cxN = cxg ? cxg.count[n.ref] : 0;
        n.cxSig = !!(cxg && cxg.nSig[n.ref]);
        n.cxDisc = !!(cxg && cxg.nDisc[n.ref]);
      }
      const byRef = new Map(sc.nodes.map((n, i) => [n.ref, i]));
      const fmax = d.flows && d.flows.length ? d.flows[0].flow : 0;
      sc.flows = (d.flows || []).filter((f) => byRef.has(f.a) && byRef.has(f.b) && !(d.minE && f.e < d.minE)).map((f, i) => {
        const a = byRef.get(f.a), b = byRef.get(f.b);
        return { a, b, flux: f.flow, s: logScale(f.flow, fmax, 2.6, 0), e: f.e, d: (sc.nodes[a].d + sc.nodes[b].d) / 2, phase: (i * 0.618) % 1, top: f.top };
      }).filter((f) => f.s > 0.02 && !sc.nodes[f.a].hidden && !sc.nodes[f.b].hidden);
    }
  }

  /** Whether a reaction node is visible under the active/idle/KO-blocked toggles. */
  _rxnVis(n) {
    if (n.hidden) return false;
    if (n.s > 0 || this.masked || this.scene.kind !== "sub" || this.scene.pathQuery || this.scene.reroute) return true;
    if (this.marks && this.marks.has(n.ref)) return true;
    if (this.mtbOn && (n.mtbObs || n.mtbTop)) return true;
    if (this.rnaOn && Number.isFinite(n.rnaFc) && Math.abs(n.rnaFc) >= 0.35) return true;
    if (this.thermoOn && n.thStatus) return true;
    if (this.flexOn && n.fx && n.fx !== "zero") return true;
    if (this.coexOn && Number.isFinite(n.cxZ) && (n.cxSig || n.cxDisc || Math.abs(n.cxZ) >= 1.5)) return true;
    return n.impossible ? this.options.blocked : this.options.inactive;
  }

  /** A node is drawn when it passes the filter and is active, feasible-idle (if shown), or KO/blocked (if shown). */
  _vis(n) {
    if (n.hidden) return false;
    if (this.scene.kind === "global") {
      return this.options.inactive || n.s > 0 || this.masked
        || (this.mtbOn && Number.isFinite(n.mtbFc))
        || (this.rnaOn && Number.isFinite(n.rnaFc))
        || (this.poolsOn && Number.isFinite(n.poolScore))
        || (this.rnaPoolsOn && Number.isFinite(n.rpScore))
        || (this.thermoOn && !!n.thStatus)
        || (this.flexOn && n.flexHit)
        || (this.coexOn && Number.isFinite(n.cxZ));
    }
    if (this.scene.kind !== "sub" || this.masked || n.s > 0) return true;
    if (n.type === 1) return this._rxnVis(n);
    if (n.sup) return true; // nutrients present in the medium / injected sources stay visible even if unconsumed
    if (this.mtbOn && (Number.isFinite(n.mtbFc) || n.mtbObs || n.mtbTop)) return true;
    if (this.poolsOn && Number.isFinite(n.poolScore)) return true;
    if (this.rnaPoolsOn && Number.isFinite(n.rpScore)) return true;
    if (n._rxns && n._rxns.length) return n._rxns.some((r) => this._rxnVis(r));
    return this.options.inactive;
  }

  visibleCount() { let k = 0; for (const n of this.scene.nodes) if (this._vis(n)) k++; return k; }

  // ------------------------------------------------------- interaction ----
  _bind() {
    const c = this.canvas;
    let drag = null;
    c.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const r = c.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
      const before = this.toWorld(mx, my);
      const cam = this.camTarget ? { ...this.camTarget } : { ...this.cam };
      cam.z = Math.min(8, Math.max(0.03, cam.z * Math.exp(-ev.deltaY * 0.0015)));
      this.cam.z = cam.z; this.camTarget = null;
      const after = this.toWorld(mx, my);
      this.cam.x += before.x - after.x; this.cam.y += before.y - after.y;
    }, { passive: false });
    // pointers: mouse, pen and touch. One finger pans, two fingers pinch-zoom, a long press opens the context menu,
    // a double tap opens (as a double click does)
    const pts = new Map();
    let pinch = null, press = null, lastTap = null, touchUp = 0;
    const local = (ev) => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    const cancelPress = () => { if (press) { clearTimeout(press); press = null; } };
    c.addEventListener("pointerdown", (ev) => {
      c.setPointerCapture(ev.pointerId);
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, touch: ev.pointerType !== "mouse" });
      this.camTarget = null;
      if (pts.size === 2) { // second finger: pinch from here on
        cancelPress(); drag = null;
        const [p, q] = [...pts.values()], r = c.getBoundingClientRect();
        const mx = (p.x + q.x) / 2 - r.left, my = (p.y + q.y) / 2 - r.top;
        pinch = { d: Math.hypot(p.x - q.x, p.y - q.y) || 1, z: this.cam.z, w: this.toWorld(mx, my) };
        return;
      }
      if (pts.size > 2) return;
      drag = { x: ev.clientX, y: ev.clientY, cx: this.cam.x, cy: this.cam.y, moved: false, touch: ev.pointerType !== "mouse" };
      if (drag.touch && this.hooks.onContext) {
        const [mx, my] = local(ev), cx = ev.clientX, cy = ev.clientY;
        press = setTimeout(() => {
          press = null;
          if (!drag || drag.moved) return;
          const h = this._hit(mx, my, true);
          if (h < 0) return;
          drag.used = true; this.selected = h;
          navigator.vibrate?.(15);
          this.hooks.onContext(this.scene.nodes[h], cx, cy);
        }, 520);
      }
    });
    c.addEventListener("pointermove", (ev) => {
      const [mx, my] = local(ev);
      const pt = pts.get(ev.pointerId);
      if (pt) { pt.x = ev.clientX; pt.y = ev.clientY; }
      if (pinch && pts.size >= 2) {
        const [p, q] = [...pts.values()], r = c.getBoundingClientRect();
        const cx = (p.x + q.x) / 2 - r.left, cy = (p.y + q.y) / 2 - r.top;
        this.cam.z = Math.min(8, Math.max(0.03, pinch.z * Math.hypot(p.x - q.x, p.y - q.y) / pinch.d));
        // keep the world point that was under the fingers' midpoint under it
        this.cam.x = pinch.w.x - (cx - this.w / 2) / (UNIT * this.cam.z);
        this.cam.y = pinch.w.y - (cy - this.h / 2) / (UNIT * this.cam.z);
        return;
      }
      if (drag) {
        const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > (drag.touch ? 8 : 3)) { drag.moved = true; cancelPress(); }
        if (drag.moved) { this.cam.x = drag.cx - dx / (UNIT * this.cam.z); this.cam.y = drag.cy - dy / (UNIT * this.cam.z); c.style.cursor = "grabbing"; return; }
      }
      if (ev.pointerType !== "mouse") return; // no hover on touch screens
      const h = this._hit(mx, my);
      if (h !== this.hover) { this.hover = h; c.style.cursor = h >= 0 ? "pointer" : "grab"; }
      this.hooks.onHover?.(h >= 0 ? this.scene.nodes[h] : null, ev.clientX, ev.clientY);
    });
    const up = (ev) => {
      pts.delete(ev.pointerId);
      if (ev.pointerType !== "mouse") touchUp = performance.now();
      if (pinch) { if (pts.size < 2) pinch = null; drag = null; return; }
      cancelPress();
      // a click that started elsewhere (e.g. on a search result lying over the map) is not a click on the map
      if (!drag || ev.type === "pointercancel") { drag = null; return; }
      const { moved, used, touch } = drag;
      drag = null; c.style.cursor = this.hover >= 0 ? "pointer" : "grab";
      if (moved || used) return;
      const [mx, my] = local(ev);
      const h = this._hit(mx, my, touch);
      if (touch) { // double tap = double click
        const now = performance.now();
        if (lastTap && now - lastTap.t < 320 && Math.hypot(mx - lastTap.x, my - lastTap.y) < 30) {
          lastTap = null;
          if (h >= 0) this.hooks.onOpen?.(this.scene.nodes[h]); else this.fit();
          return;
        }
        lastTap = { t: now, x: mx, y: my };
      }
      this.selected = h;
      this.hooks.onSelect?.(h >= 0 ? this.scene.nodes[h] : null);
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("dblclick", (ev) => {
      if (performance.now() - touchUp < 700) return; // the double tap was already handled
      const r = c.getBoundingClientRect();
      const h = this._hit(ev.clientX - r.left, ev.clientY - r.top);
      if (h >= 0) this.hooks.onOpen?.(this.scene.nodes[h]); else this.fit();
    });
    c.addEventListener("pointerleave", () => { this.hover = -1; this.hooks.onHover?.(null); });
    // right click on a node: context menu (the app decides what is in it)
    c.addEventListener("contextmenu", (ev) => {
      // contextmenu fires between pointerdown and pointerup, so the mouse's own pointer is still in pts and
      // pts.size was never 0 here -- it swallowed every right click. Only a touch gesture should suppress it.
      if (ev.pointerType === "touch" || [...pts.values()].some((p) => p.touch)) { ev.preventDefault(); return; }
      const r = c.getBoundingClientRect();
      const h = this._hit(ev.clientX - r.left, ev.clientY - r.top);
      if (h < 0 || !this.hooks.onContext) return;
      ev.preventDefault();
      this.selected = h;
      this.hooks.onContext(this.scene.nodes[h], ev.clientX, ev.clientY);
    });
    // mouse back / forward buttons
    c.addEventListener("mouseup", (ev) => { if (ev.button === 3 || ev.button === 4) { ev.preventDefault(); this.hooks.onNav?.(ev.button === 3 ? -1 : 1); } });
  }

  toWorld(px, py) { return { x: this.cam.x + (px - this.w / 2) / (UNIT * this.cam.z), y: this.cam.y + (py - this.h / 2) / (UNIT * this.cam.z) }; }
  _sx(x) { return (x - this.cam.x) * UNIT * this.cam.z + this.w / 2; }
  _sy(y) { return (y - this.cam.y) * UNIT * this.cam.z + this.h / 2; }

  _radius(n) {
    const z = this.cam.z, k = Math.min(1.9, Math.max(0.45, Math.sqrt(z)));
    if (n.type === 2) return Math.max(3.5, n.r * UNIT * z);
    if (n.type === 0) return (n.s > 0 ? 4.5 + 8 * n.s : 3.4) * k * MET_SCALE;
    return (n.s > 0 ? 3.2 + 3 * n.s : 2.4) * k * RXN_SCALE;
  }

  _hit(mx, my, touch = false) {
    const ns = this.scene.nodes;
    let best = -1, bd = 1e9;
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i];
      if (!this._vis(n)) continue;
      const dx = this._sx(n.x) - mx, dy = this._sy(n.y) - my, r = this._radius(n) + (touch ? 14 : 5);
      const d = dx * dx + dy * dy;
      if (d < r * r && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  _resize() {
    const p = this.canvas.parentElement, dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = p.clientWidth; this.h = p.clientHeight; this.dpr = dpr;
    this.canvas.width = Math.round(this.w * dpr); this.canvas.height = Math.round(this.h * dpr);
    this.canvas.style.width = this.w + "px"; this.canvas.style.height = this.h + "px";
  }

  // ------------------------------------------------------------ render ----
  _frame(t) {
    const dt = Math.min(0.05, (t - (this.last || t)) / 1000);
    this.last = t;
    this.time += dt;
    if (this.camTarget) {
      const k = 1 - Math.pow(0.002, dt), c = this.cam, g = this.camTarget;
      c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k; c.z *= Math.pow(g.z / c.z, k);
      if (Math.abs(g.x - c.x) < 1e-3 && Math.abs(g.y - c.y) < 1e-3 && Math.abs(g.z / c.z - 1) < 1e-3) this.camTarget = null;
    }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (this.scene.guides || this.scene.vGuides || this.scene.bowtieShape) this._drawGuides(ctx);
    if (this.scene.kind === "sub") this._drawSub(ctx);
    else if (this.scene.kind === "global") this._drawGlobal(ctx);
  }

  /** Render the current scene into any Canvas2D-compatible context (used for vector SVG figure export). */
  renderTo(ctx, { staticFigure = true } = {}) {
    const prevParts = this.options.particles, prevHover = this.hover, prevExt = this.extHover, prevPulse = this.pulse;
    if (staticFigure) { this.options.particles = false; this.hover = -1; this.extHover = null; this.pulse = null; }
    try {
      if (this.scene.guides || this.scene.vGuides || this.scene.bowtieShape) this._drawGuides(ctx);
      if (this.scene.kind === "sub") this._drawSub(ctx);
      else if (this.scene.kind === "global") this._drawGlobal(ctx);
    } finally {
      this.options.particles = prevParts; this.hover = prevHover; this.extHover = prevExt; this.pulse = prevPulse;
    }
  }

  /** Background guides: horizontal cascade levels, vertical Catabolic<->Anabolic zones, and Bowtie funnel silhouette. */
  _drawGuides(ctx) {
    // Optional subtle bow-tie hourglass silhouette behind pathways
    const bt = this.scene.bowtieShape;
    if (bt) {
      const hw = bt.halfW * 1.06, wh = bt.wingH * 1.08, wa = bt.waistH * 1.06;
      const sxL = this._sx(-hw), sx0 = this._sx(0), sxR = this._sx(hw);
      const syTopW = this._sy(-wh), syBotW = this._sy(wh);
      const syTopC = this._sy(-wa), syBotC = this._sy(wa);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sxL, syTopW);
      ctx.quadraticCurveTo(sx0, syTopC, sxR, syTopW);
      ctx.lineTo(sxR, syBotW);
      ctx.quadraticCurveTo(sx0, syBotC, sxL, syBotW);
      ctx.closePath();
      ctx.fillStyle = this.theme === "light" ? "rgba(120,110,95,0.045)" : "rgba(140,165,220,0.045)";
      ctx.fill();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = TH.guide;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    const hudTop = this._hudTop();
    // Horizontal guides (Cascade & Double-axis depth steps)
    if (this.scene.guides?.length) {
      ctx.font = "11px Inter, system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      for (const g of this.scene.guides) {
        const y = Math.round(this._sy(g.y)) + 0.5;
        if (y < hudTop + 8 || y > this.h - 8) continue;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.w, y);
        ctx.setLineDash([2, 6]); ctx.strokeStyle = TH.guide; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = TH.guideText; ctx.fillText(g.label, 12, y - 3);
      }
    }
    // Vertical axis dividers & zone headers (Catabolism <-> Amphibolism <-> Anabolism)
    if (this.scene.vGuides?.length) {
      ctx.save();
      const minHdrY = hudTop + 12;
      const topY = this.scene.axisTopY !== undefined ? this._sy(this.scene.axisTopY) : minHdrY + 24;
      const halfW = this.scene.axisHalfW || 20;
      for (const divX of [-0.18 * halfW, 0.18 * halfW]) {
        const x = Math.round(this._sx(divX)) + 0.5;
        if (x < 10 || x > this.w - 10) continue;
        ctx.beginPath(); ctx.moveTo(x, hudTop + 8); ctx.lineTo(x, this.h - 8);
        ctx.setLineDash([3, 6]); ctx.strokeStyle = TH.guide; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.font = "600 11.5px Inter, system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      const labelY = Math.min(Math.max(minHdrY, topY - 22), this.h - 26);
      for (const vg of this.scene.vGuides) {
        const x = this._sx(vg.x);
        if (x < 40 || x > this.w - 40) continue;
        ctx.fillStyle = TH.guideText;
        ctx.fillText(vg.label, x, labelY);
      }
      ctx.restore();
    }
  }

  _dc(d, alpha) { return this.energy ? energyColor(d, alpha) : deltaColor(d, alpha); }

  _edgeColor(e, alpha) {
    if (this.isLens) return `rgba(${TH.skelEdge[0]},${TH.skelEdge[1]},${TH.skelEdge[2]},${alpha * 0.55})`;
    if (this.mode === "delta") return this._dc(e.d, alpha);
    if (this.tracerOn) return enrichColor(e.e, alpha);
    return `rgba(${TH.flux[0]},${TH.flux[1]},${TH.flux[2]},${alpha})`;
  }

  _curve(ax, ay, bx, by, bend) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay;
    return [mx - dy * bend, my + dx * bend];
  }

  _drawParticles(ctx, list) {
    // list: [ax, ay, cx, cy, bx, by, s, phase, color]
    ctx.globalCompositeOperation = TH.blend;
    for (const p of list) {
      const [ax, ay, cx, cy, bx, by, s, phase, color] = p;
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 14) continue;
      const count = Math.max(1, Math.min(7, Math.round(len / 55)));
      const speed = (18 + 75 * s) / len;
      const r = 1.2 + 1.9 * s;
      ctx.fillStyle = color;
      for (let k = 0; k < count; k++) {
        const u = (phase + k / count + this.time * speed) % 1, w = 1 - u;
        const x = w * w * ax + 2 * w * u * cx + u * u * bx, y = w * w * ay + 2 * w * u * cy + u * u * by;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  _label(ctx, text, x, y, size, color, boxes, align = "center") {
    ctx.font = `${size}px Inter, system-ui, sans-serif`;
    const w = ctx.measureText(text).width, h = size + 2;
    const bx = align === "center" ? x - w / 2 : x, by = y - h / 2;
    for (const b of boxes) if (bx < b[0] + b[2] && bx + w > b[0] && by < b[1] + b[3] && by + h > b[1]) return false;
    boxes.push([bx - 3, by - 1, w + 6, h + 2]);
    ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.lineWidth = 3; ctx.strokeStyle = TH.halo; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    return true;
  }

  _drawSub(ctx) {
    const sc = this.scene, ns = sc.nodes, z = this.cam.z;
    const sx = new Float32Array(ns.length), sy = new Float32Array(ns.length);
    for (let i = 0; i < ns.length; i++) { sx[i] = this._sx(ns[i].x); sy[i] = this._sy(ns[i].y); }
    // Compartment outlines belong to the scene, not to one kind of view: a pathway drawn across a membrane
    // needs them as much as the cell view does, and they go underneath everything else.
    if (sc.regions) this._drawRegions(ctx);
    const sel = this.selected >= 0 ? this.selected : this.hover;
    const ext = this.extHover?.nodes?.size ? this.extHover.nodes : null;
    const near = new Set();
    if (sel >= 0) { near.add(sel); for (const e of sc.edges) { if (e.r === sel) near.add(e.m); if (e.m === sel) near.add(e.r); } }
    if (ext) for (const i of ext) near.add(i);
    const dim = (i) => ((sel >= 0 || ext) && !near.has(i) ? 0.28 : 1);
    const onScreen = (i) => sx[i] > -60 && sx[i] < this.w + 60 && sy[i] > -60 && sy[i] < this.h + 60;
    // an edge is drawn when the box around its two ends (plus the curve's bulge) meets the view: with both ends off
    // screen a long edge can still cross it when zoomed into a pathway
    const segOn = (i, k) => {
      const m = 80 + 0.12 * Math.max(Math.abs(sx[i] - sx[k]), Math.abs(sy[i] - sy[k]));
      return Math.max(sx[i], sx[k]) > -m && Math.min(sx[i], sx[k]) < this.w + m && Math.max(sy[i], sy[k]) > -m && Math.min(sy[i], sy[k]) < this.h + m;
    };

    // feasible-but-idle edges (possible in the model, zero flux in the current optimal solution)
    if (this.options.inactive) {
      ctx.beginPath(); let any = false;
      for (const e of sc.edges) {
        if (e.s > 0 || e.hidden || sc.nodes[e.r]?.impossible || !segOn(e.r, e.m)) continue;
        ctx.moveTo(sx[e.r], sy[e.r]); ctx.lineTo(sx[e.m], sy[e.m]); any = true;
      }
      if (any) { ctx.strokeStyle = TH.inactiveEdge; ctx.lineWidth = 1; ctx.stroke(); }
    }
    // impossible edges: blocked by cell-type expression (grey dashed) or knocked out (red dashed)
    if (this.options.blocked) {
      ctx.beginPath(); let anyBlk = false;
      for (const e of sc.edges) {
        const rn = sc.nodes[e.r];
        if (e.s > 0 || !rn?.blk || rn.ko || e.hidden || !segOn(e.r, e.m)) continue;
        ctx.moveTo(sx[e.r], sy[e.r]); ctx.lineTo(sx[e.m], sy[e.m]); anyBlk = true;
      }
      if (anyBlk) { ctx.setLineDash([4, 4]); ctx.strokeStyle = TH.blocked; ctx.lineWidth = 1.3; ctx.stroke(); ctx.setLineDash([]); }
      ctx.beginPath(); let anyKo = false;
      for (const e of sc.edges) {
        if (e.s > 0 || !sc.nodes[e.r]?.ko || e.hidden || !segOn(e.r, e.m)) continue;
        ctx.moveTo(sx[e.r], sy[e.r]); ctx.lineTo(sx[e.m], sy[e.m]); anyKo = true;
      }
      if (anyKo) { ctx.setLineDash([4, 3]); ctx.strokeStyle = TH.ko; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]); }
    }
    // flux that existed in the reference and is gone now
    if (this.mode === "delta") {
      ctx.beginPath();
      for (const e of sc.edges) {
        if (e.s > 0 || !e.lost || e.hidden || !segOn(e.r, e.m)) continue;
        ctx.moveTo(sx[e.r], sy[e.r]); ctx.lineTo(sx[e.m], sy[e.m]);
      }
      ctx.setLineDash([5, 4]); ctx.strokeStyle = this._dc(-1, 0.75); ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
    }
    // active edges
    const parts = [];
    const wk = Math.min(1.8, Math.max(0.5, Math.sqrt(z)));
    for (const e of sc.edges) {
      if (!e.s || e.hidden || !segOn(e.r, e.m)) continue;
      const a = e.out ? e.r : e.m, b = e.out ? e.m : e.r;
      const d = sel >= 0 && !(e.r === sel || e.m === sel) ? 0.22 : 1;
      const [cx, cy] = this._curve(sx[a], sy[a], sx[b], sy[b], 0.1);
      ctx.beginPath(); ctx.moveTo(sx[a], sy[a]); ctx.quadraticCurveTo(cx, cy, sx[b], sy[b]);
      ctx.strokeStyle = this._edgeColor(e, (0.3 + 0.6 * e.s) * d);
      ctx.lineWidth = (0.8 + 5.2 * e.s) * wk; ctx.lineCap = "round";
      if (this.change && e.ck === "rev") { ctx.lineCap = "butt"; ctx.setLineDash([7 * wk, 4 * wk]); }
      else if (e.cofactor) { ctx.lineCap = "round"; ctx.setLineDash([1.5 * wk, 4 * wk]); }
      ctx.stroke(); ctx.setLineDash([]);
      // arrow head near the target
      const rb = this._radius(ns[b]) + 2, ang = Math.atan2(sy[b] - cy, sx[b] - cx), ah = (3.5 + 4.5 * e.s) * wk;
      const tx = sx[b] - Math.cos(ang) * rb, ty = sy[b] - Math.sin(ang) * rb;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.lineTo(tx - Math.cos(ang - 0.45) * ah, ty - Math.sin(ang - 0.45) * ah);
      ctx.lineTo(tx - Math.cos(ang + 0.45) * ah, ty - Math.sin(ang + 0.45) * ah);
      ctx.closePath(); ctx.fillStyle = this._edgeColor(e, (0.55 + 0.45 * e.s) * d); ctx.fill();
      if (this.options.particles && d === 1 && !(this.change && (e.ck === "same" || e.ck === "zero")) && (!this.isLens || e.s > 0.25)) {
        const pcol = this.isLens ? `rgba(${TH.skelEdge.join(",")},0.48)` : this.mode === "delta" ? this._dc(e.d, 0.9) : this.tracerOn ? enrichColor(Math.max(e.e, 0.02), 0.9) : TH.particle;
        parts.push([sx[a], sy[a], cx, cy, sx[b], sy[b], e.s, e.phase, pcol]);
      }
    }
    this._drawParticles(ctx, parts);

    // nodes
    const glowStop1 = TH.blend === "lighter" ? "rgba(0,0,0,0)" : "rgba(255,255,255,0)";
    const flexColor = (cls) => (cls === "fixed" ? TH.flexFix : cls === "required" ? TH.flexReq : cls === "optional" ? TH.flexOpt : cls === "loop" ? TH.ko : TH.rxnOff);
    const thColor = (st) => (st === "reversalRisk" ? TH.ko : st === "opposes" ? TH.flexOpt : st === "supports" ? TH.regUp : TH.rxnOff);
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i];
      if (!onScreen(i) || !this._vis(n)) continue;
      const r = this._radius(n), a = dim(i);
      ctx.globalAlpha = a;
      if (n.type === 0) {
        if (this.poolsOn) {
          const hit = Number.isFinite(n.poolScore);
          const col = hit ? deltaColor(n.poolScore) : TH.metOff;
          if (hit && Math.abs(n.poolScore) >= 0.32) {
            const gr = r * (1.8 + Math.abs(n.poolScore) * 0.9);
            const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.35, sx[i], sy[i], gr);
            g.addColorStop(0, deltaColor(n.poolScore, 0.45)); g.addColorStop(1, glowStop1);
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], gr, 0, 6.283); ctx.fill();
          }
          nodeShapePath(ctx, MET_SHAPE, sx[i], sy[i], hit ? r + 1.2 : r);
          ctx.globalAlpha = a * (hit ? 1 : 0.38);
          ctx.fillStyle = col; ctx.fill();
          ctx.lineWidth = hit ? 2.2 : 1;
          ctx.strokeStyle = compColor(n.comp);
          ctx.globalAlpha = a * (hit ? 0.95 : 0.32); ctx.stroke();
          if (hit && n.poolSrc === "consensus") {
            ctx.globalAlpha = a;
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4.4, 0, 6.283);
            ctx.strokeStyle = deltaColor(n.poolScore, 0.95); ctx.lineWidth = 2.0; ctx.stroke();
          } else if (hit && n.poolSrc === "mixed") {
            ctx.globalAlpha = a;
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4.0, 0, 6.283);
            ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 1.8; ctx.setLineDash([3, 2.5]); ctx.stroke(); ctx.setLineDash([]);
          }
        } else if (this.rnaPoolsOn) {
          const hit = Number.isFinite(n.rpScore);
          const col = hit ? deltaColor(n.rpScore) : TH.metOff;
          if (hit && Math.abs(n.rpScore) >= 0.25) {
            const gr = r * (1.7 + Math.abs(n.rpScore) * 0.85);
            const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.35, sx[i], sy[i], gr);
            g.addColorStop(0, deltaColor(n.rpScore, 0.42)); g.addColorStop(1, glowStop1);
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], gr, 0, 6.283); ctx.fill();
          }
          nodeShapePath(ctx, MET_SHAPE, sx[i], sy[i], hit ? r + 1.1 : r);
          ctx.globalAlpha = a * (hit ? 1 : 0.38);
          ctx.fillStyle = col; ctx.fill();
          ctx.lineWidth = hit ? 2.1 : 1;
          ctx.strokeStyle = compColor(n.comp);
          ctx.globalAlpha = a * (hit ? 0.95 : 0.32); ctx.stroke();
          if (hit && n.rpPinch) {
            ctx.globalAlpha = a;
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4.4, 0, 6.283);
            ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 2.3; ctx.stroke();
          }
          if (hit && n.rpMed) {
            ctx.globalAlpha = a * 0.9;
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r + (n.rpPinch ? 7.4 : 4.2), 0, 6.283);
            ctx.strokeStyle = TH.regUp; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2.5]); ctx.stroke(); ctx.setLineDash([]);
          }
        } else if (this.mtbOn) {
          const meas = Number.isFinite(n.mtbFc);
          const col = meas ? deltaColor(Math.max(-1, Math.min(1, n.mtbFc / 2))) : TH.metOff;
          nodeShapePath(ctx, MET_SHAPE, sx[i], sy[i], r);
          ctx.globalAlpha = a * (meas ? 1 : 0.42);
          ctx.fillStyle = col; ctx.fill();
          ctx.lineWidth = meas ? 2.2 : 1;
          ctx.strokeStyle = compColor(n.comp);
          if (n.unc) ctx.setLineDash([3, 2.5]);
          ctx.globalAlpha = a * (meas ? 1 : 0.35); ctx.stroke(); ctx.setLineDash([]);
          if (this.multiOn && n.moStatus && n.moStatus !== "unmeasured") {
            // Scorecard concordance halo: confirmed (green), contradicted (magenta/red), buffered (amber dashed)
            ctx.globalAlpha = a;
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4.2, 0, 6.283);
            if (n.moStatus === "confirmed") {
              ctx.strokeStyle = TH.regUp; ctx.lineWidth = 2.4; ctx.stroke();
            } else if (n.moStatus === "contradicted") {
              ctx.strokeStyle = TH.rev; ctx.lineWidth = 2.8; ctx.stroke();
              ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 7.2, 0, 6.283);
              ctx.strokeStyle = TH.ko; ctx.lineWidth = 1.4; ctx.stroke();
            } else if (n.moStatus === "buffered") {
              ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 1.8; ctx.setLineDash([3, 2.5]); ctx.stroke(); ctx.setLineDash([]);
            }
          } else if (meas && n.mtbSig) { // statistically significant metabolite change (q < 0.05)
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 3.2, 0, 6.283);
            ctx.globalAlpha = a;
            ctx.strokeStyle = deltaColor(Math.max(-1, Math.min(1, n.mtbFc / 2)), 0.92);
            ctx.lineWidth = 1.8; ctx.stroke();
          }
        } else if (this.isLens) {
          // Reaction-focused lenses (RNA-seq enzymes, Thermo coherence, FVA): keep metabolites calm & neutral
          nodeShapePath(ctx, MET_SHAPE, sx[i], sy[i], r);
          ctx.globalAlpha = a * (n.s ? 0.58 : 0.36);
          ctx.fillStyle = TH.metOff; ctx.fill();
          ctx.lineWidth = 1.2; ctx.strokeStyle = compColor(n.comp); ctx.stroke();
        } else {
          nodeShapePath(ctx, MET_SHAPE, sx[i], sy[i], r);
          ctx.fillStyle = n.s ? (this.dlabel || this.change ? this._dc(n.de) : this.tracerOn ? enrichColor(n.e) : TH.metOn) : TH.metOff;
          ctx.fill();
          ctx.lineWidth = n.s ? 2 : 1.2;
          ctx.strokeStyle = compColor(n.comp);
          if (n.unc) ctx.setLineDash([3, 2.5]);
          ctx.globalAlpha = a * (n.s ? 1 : 0.5); ctx.stroke(); ctx.setLineDash([]);
        }
        if (n.endpoint) {
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4.5, 0, 6.283);
          ctx.strokeStyle = n.endpoint === "from" ? TH.regUp : TH.extHi;
          ctx.lineWidth = 2.4; ctx.globalAlpha = a; ctx.stroke();
        }
      } else {
        const rr = r * 1.42;
        const hasRna = this.rnaOn && Number.isFinite(n.rnaFc);
        const rnaCol = hasRna ? deltaColor(Math.max(-1, Math.min(1, n.rnaFc / 2))) : null;
        if (this.thermoOn) {
          const hit = !!n.thStatus;
          ctx.globalAlpha = a * (hit ? 1 : 0.32);
          ctx.fillStyle = hit ? thColor(n.thStatus) : TH.rxnOff;
          nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr); ctx.fill();
        } else if (this.flexOn) {
          const hit = !!(n.fx && n.fx !== "zero");
          ctx.globalAlpha = a * (hit ? 1 : 0.32);
          ctx.fillStyle = hit ? flexColor(n.fx) : TH.rxnOff;
          nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr); ctx.fill();
        } else if (this.coexOn) {
          // co-expression neighbourhood: colour = zEmp of the reaction's genes (+-4 saturates); faint = no network gene
          const hit = Number.isFinite(n.cxZ);
          ctx.globalAlpha = a * (hit ? (n.cxSig || Math.abs(n.cxZ) >= 1.5 ? 1 : 0.6) : 0.28);
          ctx.fillStyle = hit ? deltaColor(Math.max(-1, Math.min(1, n.cxZ / 4))) : TH.rxnOff;
          nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr); ctx.fill();
          if (n.cxSig) { ctx.strokeStyle = TH.selected; ctx.lineWidth = 1.3; ctx.stroke(); }
        } else if (this.poolsOn || this.rnaPoolsOn) {
          // Metabolite-focused lenses: reactions stay quiet neutral markers (KOs still highlighted via ring below)
          ctx.globalAlpha = a * (n.s ? 0.55 : 0.3);
          ctx.fillStyle = n.s ? TH.rxnTransport : TH.rxnOff;
          nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr); ctx.fill();
        } else {
          ctx.fillStyle = this.mode === "delta" ? this._dc(n.lost ? -1 : n.d, n.s ? 1 : 0.7) : hasRna ? rnaCol : n.s ? (n.transport ? TH.rxnTransport : TH.rxnOn) : TH.rxnOff;
          if (n.blk && !n.s && !hasRna) ctx.fillStyle = TH.blocked;
          if (this.change && n.ck === "off") { // active only in A: hollow
            nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr);
            ctx.fillStyle = TH.halo; ctx.fill();
            ctx.strokeStyle = this._dc(-1); ctx.lineWidth = 1.8; ctx.stroke();
          } else if (this.mtbOn && !n.mtbObs) { // not observable on both sides by the metabolomics panel
            ctx.globalAlpha = a * (hasRna ? 0.88 : 0.55);
            nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr);
            ctx.fillStyle = hasRna ? rnaCol : TH.halo; ctx.fill();
            ctx.strokeStyle = hasRna && n.rnaSig ? TH.selected : TH.rxnOff; ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 2]);
            ctx.stroke(); ctx.setLineDash([]);
          } else {
            nodeShapePath(ctx, RXN_SHAPE, sx[i], sy[i], rr); ctx.fill();
            if (hasRna && n.rnaSig && this.mode !== "delta") {
              ctx.strokeStyle = TH.selected; ctx.lineWidth = 1.3; ctx.stroke();
            }
          }
        }
        if (this.thermoOn && (n.thStatus === "reversalRisk" || n.thStatus === "opposes")) {
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3.5, 0, 6.283);
          ctx.strokeStyle = thColor(n.thStatus); ctx.lineWidth = n.thStatus === "reversalRisk" ? 2.5 : 1.9; ctx.stroke();
          if (n.thStatus === "reversalRisk") {
            const fs = Math.round(Math.max(11, r * 2.1));
            ctx.font = `700 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
            ctx.lineWidth = 3; ctx.strokeStyle = TH.halo; ctx.strokeText("⇄", sx[i] + r * 1.5 + 5, sy[i] - r * 1.1);
            ctx.fillStyle = TH.ko; ctx.fillText("⇄", sx[i] + r * 1.5 + 5, sy[i] - r * 1.1);
          }
        }
        if (this.coexOn && n.cxDisc) { // the reaction's own genes moved against their co-expression neighbourhood
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3.5, 0, 6.283);
          ctx.strokeStyle = TH.rev; ctx.lineWidth = 1.9; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
        }
        if (this.rnaOn && n.rnaIso) { // divergent OR-branch isoenzyme switch
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3.5, 0, 6.283);
          ctx.strokeStyle = TH.rev; ctx.lineWidth = 1.8; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
        }
        if (this.mtbOn && n.mtbTop) { // candidate bottleneck step from metabolomics
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 4, 0, 6.283);
          ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 2.6; ctx.stroke();
        }
        if (this.change && n.ck === "on") { // active only in B: halo
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3, 0, 6.283);
          ctx.strokeStyle = this._dc(1, 0.85); ctx.lineWidth = 2; ctx.stroke();
        }
        if (this.change && n.ck === "rev") { // runs the other way in B: magenta ring and ⇄
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3, 0, 6.283);
          ctx.strokeStyle = TH.rev; ctx.lineWidth = 2.2; ctx.stroke();
          const fs = Math.round(Math.max(11, r * 2.2));
          ctx.font = `700 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.lineWidth = 3; ctx.strokeStyle = TH.halo; ctx.strokeText("⇄", sx[i] + r * 1.5 + 5, sy[i] - r * 1.2);
          ctx.fillStyle = TH.rev; ctx.fillText("⇄", sx[i] + r * 1.5 + 5, sy[i] - r * 1.2);
        }
        if (n.ghost) { // a reaction of another pathway shown around the selected metabolite
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 5, 0, 6.283);
          ctx.strokeStyle = TH.gene; ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        }
        if (!this.isLens && n.fx && n.fx !== "zero") { // FVA ring overlay in flux view when FVA is active
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 6, 0, 6.283);
          ctx.strokeStyle = flexColor(n.fx);
          ctx.lineWidth = n.fx === "fixed" ? 2.4 : 1.6;
          if (n.fx === "optional" || n.fx === "loop") ctx.setLineDash([2, 3]);
          ctx.stroke(); ctx.setLineDash([]);
        }
        if (n.blk && !this.isLens) { // not detected in the cell type: grey dashed ring
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3, 0, 6.283);
          ctx.strokeStyle = TH.blocked; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
        }
        if (this.marks && this.marks.has(n.ref)) {
          // Reactions of the selected gene, or of a marked regulon. With markDir the ring also says which
          // way the regulator pushes the step, which is the whole point of marking a regulon: a double ring
          // in green for up, amber for down, and the plain violet ring when the targets disagree.
          const d = this.markDir ? this.markDir.get(n.ref) : undefined;
          const col = d > 0 ? TH.regUp : d < 0 ? TH.regDown : TH.gene;
          const prevA = ctx.globalAlpha;
          ctx.globalAlpha = 0.16;
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 9.5, 0, 6.283); ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = col;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 6, 0, 6.283);
          ctx.lineWidth = d === undefined ? 2 : 2.6; ctx.stroke();
          if (d > 0 || d < 0) { // second, tighter ring: visible at a glance among the other rings
            ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 2.6, 0, 6.283);
            ctx.lineWidth = 1.4; ctx.stroke();
          }
          ctx.globalAlpha = prevA;
        }
        if (n.pert !== undefined) { // knocked out / knocked down — always visible so causal perturbations stand out
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 1.5 + 3, 0, 6.283);
          ctx.strokeStyle = TH.ko; ctx.lineWidth = 2; if (n.pert > 0) ctx.setLineDash([4, 3]);
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      ctx.globalAlpha = 1;
    }
    this._rings(ctx, sx, sy);

    // labels: selection first, then active-layer highlights, then by flux
    const boxes = [];
    if (sc.regions) this._regionLabels(ctx, boxes);   // compartment names first, so nodes yield to them
    const order = sc.labelOrder || (sc.labelOrder = ns.map((_, i) => i));
    order.sort((p, q) => ns[q].flux - ns[p].flux);
    const maxLabels = Math.round((this.w * this.h) / 9000);
    let drawn = 0;
    const isLensHit = (n) =>
      (this.poolsOn && Number.isFinite(n.poolScore))
      || (this.rnaPoolsOn && Number.isFinite(n.rpScore))
      || (this.mtbOn && (Number.isFinite(n.mtbFc) || n.mtbTop))
      || (this.multiOn && !!n.moStatus)
      || (this.thermoOn && (n.thStatus === "reversalRisk" || n.thStatus === "opposes"))
      || (this.rnaOn && Number.isFinite(n.rnaFc) && n.rnaSig)
      || (this.coexOn && (n.cxSig || n.cxDisc));
    const want = (i) => {
      const n = ns[i];
      if (!onScreen(i) || !this._vis(n)) return false;
      if (near.has(i) || n.ghost || (this.mtbOn && n.mtbTop)) return true;
      if (n.type === 0) return z > 0.75 || (isLensHit(n) && z > 0.48) || (n.s > 0 && drawn < 28);
      return z > 1.7 || (this.thermoOn && (n.thStatus === "reversalRisk" || n.thStatus === "opposes") && z > 0.7);
    };
    const drawLabel = (i) => {
      const n = ns[i], r = this._radius(n);
      const active = n.s > 0 || isLensHit(n), hl = near.has(i);
      const size = n.type === 0 ? (hl ? 12.5 : 11) : 9.5;
      const col = n.type === 0 ? (active || hl ? TH.labelOn : TH.labelOff) : (active || hl ? TH.rxnLabelOn : TH.rxnLabelOff);
      if (this._label(ctx, n.label, sx[i], sy[i] + r + size * 0.75, size, col, boxes)) drawn++;
    };
    // When only a subset of reactions on the map is marked (e.g. a regulon highlighted inside a full pathway),
    // prioritize their labels so the regulated steps stand out immediately in context.
    let rxnCount = 0, markedInScene = 0;
    if (this.marks?.size) {
      for (const n of ns) if (n.type === 1) { rxnCount++; if (this.marks.has(n.ref)) markedInScene++; }
    }
    const partialMarks = markedInScene > 0 && markedInScene < rxnCount;
    for (const i of near) if (this._vis(ns[i])) drawLabel(i);
    ns.forEach((n, i) => {
      const prio = n.ghost || n.endpoint
        || (this.mtbOn && n.mtbTop)
        || (this.poolsOn && n.poolTop)
        || (this.rnaPoolsOn && (n.rpPinch || n.rpTop))
        || (this.multiOn && n.moTop)
        || (this.thermoOn && (n.thStatus === "reversalRisk" || n.thStatus === "opposes"))
        || (this.coexOn && n.type === 1 && n.cxDisc)
        || (partialMarks && n.type === 1 && this.marks.has(n.ref));
      if (prio && !near.has(i) && this._vis(n) && onScreen(i)) drawLabel(i);
    });
    for (const i of order) { if (drawn >= maxLabels) break; if (!near.has(i) && want(i)) drawLabel(i); }
  }

  _rings(ctx, sx, sy) {
    const ns = this.scene.nodes;
    const ring = (i, color, extra) => {
      if (i < 0 || !ns[i]) return;
      ctx.beginPath(); ctx.arc(sx[i], sy[i], this._radius(ns[i]) + extra, 0, 6.283);
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    };
    ring(this.hover, TH.hover, 4);
    if (this.extHover?.nodes) {
      for (const i of this.extHover.nodes) {
        if (i < 0 || !ns[i]) continue;
        const r = this._radius(ns[i]), glowR = Math.max(22, r * 2.3 + 14);
        const g = ctx.createRadialGradient(sx[i], sy[i], Math.max(2, r * 0.4), sx[i], sy[i], glowR);
        g.addColorStop(0, TH.extHiGlow);
        g.addColorStop(1, "rgba(255,190,60,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx[i], sy[i], glowR, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 6.5, 0, 6.283);
        ctx.strokeStyle = TH.extHi; ctx.lineWidth = 3; ctx.stroke();
        if (i !== this.selected) {
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 2.5, 0, 6.283);
          ctx.strokeStyle = TH.selected; ctx.lineWidth = 1.6; ctx.stroke();
        }
      }
    }
    ring(this.selected, TH.selected, 5);
    if (this.pulse) {
      const u = (performance.now() - this.pulse.t0) / 1600;
      if (u > 3) this.pulse = null;
      else { const f = u % 1; ring(this.pulse.node, `rgba(${TH.pulse.join(",")},${0.8 * (1 - f)})`, 6 + 26 * f); }
    }
  }

  /** Cell view backdrop: compartments as membrane-bounded shapes. */
/** Compartment names over their outlines. Shared by the cell view and any scene that carries regions. */
  _regionLabels(ctx, boxes) {
    for (const r of this.scene.regions || []) {
      if (r.noLabel) continue;
      ctx.save();
      try { ctx.letterSpacing = "1px"; } catch { /* older browsers */ }
      this._label(ctx, r.label.toUpperCase(), this._sx(r.lx), this._sy(r.ly), r.cell || r.labelOnly ? 12 : 10.5, hexA(r.color, 0.95), boxes);
      ctx.restore();
    }
  }

  /** The conceptual shapes of the respiratory complexes, drawn in the plane of a flat membrane. */
  _drawShape(ctx, r, cx, cy, k) {
    const P = (x, y) => [cx + x * k, cy + y * k];
    const poly = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(...P(x, y)) : ctx.moveTo(...P(x, y))));
      ctx.closePath();
    };
    // y runs from the intermembrane space (negative) through the membrane to the matrix (positive)
    switch (r.shape) {
      case "band":
        ctx.beginPath();
        ctx.rect(cx - r.rx * k, cy - r.ry * k, 2 * r.rx * k, 2 * r.ry * k);
        break;
      case "cI":                       // L-shaped: membrane arm plus the long arm into the matrix
        poly([[-1, -1.05], [0.95, -1.05], [0.95, 1.05], [0.3, 1.05], [0.3, 3], [-1, 3]]);
        break;
      case "cII":                      // does not span the membrane and pumps nothing: it sits on the matrix face
        poly([[-0.95, -0.15], [0.95, -0.15], [0.8, 2.1], [-0.8, 2.1]]);
        break;
      case "cIII":                     // dimeric, bulging into both spaces
        poly([[-1.15, -1.5], [1.15, -1.5], [1.15, 1.7], [-1.15, 1.7]]);
        break;
      case "cIV":                      // tapering towards the matrix
        poly([[-1.25, -1.35], [1.25, -1.35], [0.72, 1.6], [-0.72, 1.6]]);
        break;
      case "cV":                       // F0 in the membrane, a stalk, and the F1 head out in the matrix
        poly([[-0.78, -1.05], [0.78, -1.05], [0.78, 1.05], [-0.78, 1.05]]);
        ctx.fillStyle = hexA(r.color, 0.16); ctx.fill();
        ctx.lineWidth = 1.4; ctx.strokeStyle = hexA(r.color, 0.75); ctx.stroke();
        poly([[-0.24, 1.05], [0.24, 1.05], [0.24, 2], [-0.24, 2]]);
        ctx.fillStyle = hexA(r.color, 0.16); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(...P(0, 2.85), 1.2 * k, 0.98 * k, 0, 0, 6.2832);
        break;
      default:
        return;
    }
    // the bilayer stays faint so the complexes embedded in it read as objects, not as more membrane
    ctx.fillStyle = hexA(r.color, r.faint ? 0.07 : 0.2); ctx.fill();
    ctx.lineWidth = r.faint ? 1 : 1.5; ctx.strokeStyle = hexA(r.color, r.faint ? 0.3 : 0.85); ctx.stroke();
  }

  _drawRegions(ctx) {
    const k = this.cam.z * UNIT;
    for (const r of this.scene.regions) {
      if (r.labelOnly) continue;
      const cx = this._sx(r.x), cy = this._sy(r.y), rx = r.rx * k, ry = r.ry * k;
      if (r.shape) { this._drawShape(ctx, r, cx, cy, k); continue; }
      ctx.beginPath();
      if (r.wavy) { // cristae-like inner membrane
        for (let i = 0; i <= 240; i++) {
          const a = (i / 240) * 6.2832, w = 1 + 0.03 * Math.sin(a * r.wavy);
          const x = cx + Math.cos(a) * rx * w, y = cy + Math.sin(a) * ry * w;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.closePath();
      } else if (r.stack) {
        // The Golgi is a stack of flattened cisternae, not a vesicle. Drawing it as one more ellipse said
        // it was an organelle like the others; the stack says what it is at a glance.
        const n = r.stack, gap = (2 * ry) / n;
        for (let i = 0; i < n; i++) {
          const yy = cy - ry + gap * (i + 0.5);
          const w2 = rx * (0.72 + 0.28 * Math.sin((Math.PI * (i + 0.5)) / n));
          ctx.moveTo(cx - w2, yy);
          ctx.ellipse(cx, yy, w2, gap * 0.34, 0, 0, 6.2832);
        }
      } else {
        ctx.ellipse(cx, cy, rx, ry, 0, 0, 6.2832);
        // The ER does not pass through the nucleus, it wraps around it, so the nucleus is a hole punched in
        // the ER's lumen. Winding the inner ellipse the other way leaves that hole under a nonzero fill.
        if (r.hole) {
          const hx = this._sx(r.hole.x), hy = this._sy(r.hole.y);
          ctx.moveTo(hx + r.hole.rx * k, hy);
          ctx.ellipse(hx, hy, r.hole.rx * k, r.hole.ry * k, 0, 0, 6.2832, true);
        }
      }
      ctx.fillStyle = hexA(r.color, r.cell ? 0.045 : 0.07); ctx.fill();
      const w = Math.max(2.5, 0.22 * k); // lipid bilayer: soft band + crisp line
      ctx.lineWidth = w; ctx.strokeStyle = hexA(r.color, 0.2);
      if (r.dash) ctx.setLineDash([w * 2.2, w * 0.7]);
      ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 1.2; ctx.strokeStyle = hexA(r.color, 0.65); ctx.stroke();
      if (r.double) {  // nuclear envelope: two bilayers with the perinuclear space between them
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.88, ry * 0.85, 0, 0, 6.2832);
        ctx.lineWidth = Math.max(1.8, 0.16 * k); ctx.strokeStyle = hexA(r.color, 0.18); ctx.stroke();
        ctx.lineWidth = 1.1; ctx.strokeStyle = hexA(r.color, 0.5); ctx.stroke();
      }
      if (r.ribo) {
        // Rough ER is not evenly studded: the ribosome-bearing sheets crowd the perinuclear region and give
        // way to smooth, ribosome-free tubules towards the periphery. So the dots are dense next to the
        // nucleus and thin out distally, rather than ringing the whole outline. (The sheet/tubule split is a
        // gradient, and some tubular ER does carry ribosomes, so this is the usual picture, not a rule.)
        ctx.fillStyle = hexA(r.color, 0.5);
        const N = 72, dot = Math.max(1.1, 0.045 * k);
        for (let i = 0; i < N; i++) {
          const a = (i / N) * 6.2832, px = Math.cos(a);
          if (r.perinuclear) {
            const u = r.riboFlip ? (1 - px) / 2 : (px + 1) / 2;   // 0 at the nuclear end, 1 at the distal tip
            if (u > 0.72) continue;                 // the far end is smooth ER
            if (u > 0.4 && i % 2) continue;         // thinning out
            if (u > 0.55 && i % 3) continue;
          } else if (i % 3) continue;
          ctx.beginPath();
          ctx.arc(cx + px * rx, cy + Math.sin(a) * ry, dot, 0, 6.2832);
          ctx.fill();
        }
      }
    }
  }

  /**
   * Quadratic control point (in screen pixels) for a global flow edge `f`. In cell view, tries a small set
   * of gentle bends so flows curve around unrelated organelles rather than flying straight across them;
   * cached in world coordinates on `f._cp` so 60 FPS animation pays zero extra cost.
   */
  _globalCurve(sc, f, sx, sy) {
    if (!sc.regions) return this._curve(sx[f.a], sy[f.a], sx[f.b], sy[f.b], 0.16);
    if (!f._cp) {
      const orgs = sc._orgRegs || (sc._orgRegs = sc.regions.filter((r) => !r.cell && !r.labelOnly && !r.noLabel));
      const na = sc.nodes[f.a], nb = sc.nodes[f.b];
      const locA = (na.loc || "").replace(/^mem:/, ""), locB = (nb.loc || "").replace(/^mem:/, "");
      const dx = nb.x - na.x, dy = nb.y - na.y;
      const mx = (na.x + nb.x) / 2, my = (na.y + nb.y) / 2;
      const inside = (n, r) => ((n.x - r.x) / (r.rx * 1.15)) ** 2 + ((n.y - r.y) / (r.ry * 1.15)) ** 2 < 1;
      const avoid = orgs.filter((r) => r.comp !== locA && r.comp !== locB && !inside(na, r) && !inside(nb, r));
      let bestCp = [mx - dy * 0.16, my + dx * 0.16];
      if (avoid.length && dx * dx + dy * dy > 1) {
        const bends = [0.16, -0.16, 0.32, -0.32, 0.50, -0.50, 0.72, -0.72];
        let bestHits = Infinity;
        for (const bend of bends) {
          const cpx = mx - dy * bend, cpy = my + dx * bend;
          let hits = 0;
          for (let s = 1; s <= 5; s++) {
            const t = s / 6, u = 1 - t;
            const px = u * u * na.x + 2 * u * t * cpx + t * t * nb.x;
            const py = u * u * na.y + 2 * u * t * cpy + t * t * nb.y;
            for (const r of avoid) {
              const ux = (px - r.x) / (r.rx * 0.94), uy = (py - r.y) / (r.ry * 0.94);
              if (ux * ux + uy * uy < 1) { hits++; break; }
            }
          }
          if (hits < bestHits) { bestHits = hits; bestCp = [cpx, cpy]; if (hits === 0) break; }
        }
      }
      f._cp = bestCp;
    }
    return [this._sx(f._cp[0]), this._sy(f._cp[1])];
  }

  _drawGlobal(ctx) {
    const sc = this.scene, ns = sc.nodes, z = this.cam.z;
    const sx = new Float32Array(ns.length), sy = new Float32Array(ns.length);
    for (let i = 0; i < ns.length; i++) { sx[i] = this._sx(ns[i].x); sy[i] = this._sy(ns[i].y); }
    const sel = this.selected >= 0 ? this.selected : this.hover;
    const extEdge = this.extHover?.edge || null;
    const extNodes = this.extHover?.nodes?.size ? this.extHover.nodes : null;
    if (sc.regions) this._drawRegions(ctx);
    // structural edges
    ctx.beginPath();
    for (const e of sc.edges) { if (!this._vis(ns[e.a]) || !this._vis(ns[e.b])) continue; ctx.moveTo(sx[e.a], sy[e.a]); ctx.lineTo(sx[e.b], sy[e.b]); }
    ctx.strokeStyle = TH.structEdge; ctx.lineWidth = 1; ctx.stroke();
    // carbon flows
    const parts = [], near = new Set();
    if (sel >= 0) near.add(sel);
    if (extNodes) for (const i of extNodes) near.add(i);
    const flows = sc.flows || [];
    let drewExtEdge = false;
    for (let k = flows.length - 1; k >= 0; k--) {
      const f = flows[k];
      const isExtEdge = extEdge && ((f.a === extEdge[0] && f.b === extEdge[1]) || (f.a === extEdge[1] && f.b === extEdge[0]));
      if (isExtEdge) drewExtEdge = true;
      const touch = extEdge ? isExtEdge : (sel < 0 || f.a === sel || f.b === sel);
      if (sel >= 0 && !extEdge && touch) { near.add(f.a); near.add(f.b); }
      const d = touch ? 1 : 0.12;
      const [cx, cy] = this._globalCurve(sc, f, sx, sy);
      const baseW = 0.7 + 6 * f.s * f.s;
      if (isExtEdge) {
        ctx.beginPath(); ctx.moveTo(sx[f.a], sy[f.a]); ctx.quadraticCurveTo(cx, cy, sx[f.b], sy[f.b]);
        ctx.strokeStyle = TH.extHiGlow; ctx.lineWidth = baseW + 9; ctx.lineCap = "round"; ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(sx[f.a], sy[f.a]); ctx.quadraticCurveTo(cx, cy, sx[f.b], sy[f.b]);
      ctx.strokeStyle = isExtEdge ? TH.extHi : this._edgeColor(f, (0.16 + 0.6 * f.s) * d);
      ctx.lineWidth = baseW + (isExtEdge ? 2.4 : 0); ctx.lineCap = "round"; ctx.stroke();
      if (this.options.particles && d === 1 && (f.s > 0.25 || isExtEdge) && (!this.isLens || isExtEdge)) {
        parts.push([sx[f.a], sy[f.a], cx, cy, sx[f.b], sy[f.b], f.s, f.phase, isExtEdge ? TH.extHi : this.mode === "delta" ? this._dc(f.d, 0.9) : this.tracerOn ? enrichColor(Math.max(f.e, 0.02), 0.9) : TH.particle]);
      }
    }
    if (extEdge && !drewExtEdge && ns[extEdge[0]] && ns[extEdge[1]]) {
      const stub = { a: extEdge[0], b: extEdge[1] };
      const [cx, cy] = this._globalCurve(sc, stub, sx, sy);
      ctx.beginPath(); ctx.moveTo(sx[stub.a], sy[stub.a]); ctx.quadraticCurveTo(cx, cy, sx[stub.b], sy[stub.b]);
      ctx.strokeStyle = TH.extHiGlow; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx[stub.a], sy[stub.a]); ctx.quadraticCurveTo(cx, cy, sx[stub.b], sy[stub.b]);
      ctx.strokeStyle = TH.extHi; ctx.lineWidth = 2.6; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
    }
    this._drawParticles(ctx, parts);
    const hasFocus = sel >= 0 || !!extNodes;
    const glowStop1 = TH.blend === "lighter" ? "rgba(0,0,0,0)" : "rgba(255,255,255,0)";
    const thColor = (st) => (st === "reversalRisk" ? TH.ko : st === "opposes" ? TH.flexOpt : st === "supports" ? TH.regUp : TH.groupOff);
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i], r = this._radius(n), a = hasFocus && !near.has(i) ? 0.3 : 1;
      if (!this._vis(n) && !(hasFocus && near.has(i))) continue;
      const delta = this.mode === "delta";
      ctx.globalAlpha = a;
      if (this.poolsOn) {
        const hit = Number.isFinite(n.poolScore);
        if (hit && Math.abs(n.poolScore) > 0.12) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * (1.5 + Math.abs(n.poolScore)));
          g.addColorStop(0, deltaColor(n.poolScore, 0.48)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * (1.5 + Math.abs(n.poolScore)), 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (hit ? 1 : 0.42);
        ctx.fillStyle = hit ? deltaColor(n.poolScore) : TH.groupOff;
        ctx.fill();
        ctx.lineWidth = hit ? 2 : 1.2;
        ctx.strokeStyle = hit ? TH.groupRing : TH.groupRingOff;
        if (!hit) ctx.setLineDash([4, 3]);
        ctx.stroke(); ctx.setLineDash([]);
        if (hit && n.poolSrc === "consensus") {
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 3.8, 0, 6.283);
          ctx.strokeStyle = deltaColor(n.poolScore, 0.95); ctx.lineWidth = 2.4; ctx.stroke();
        } else if (hit && n.poolSrc === "mixed") {
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 3.6, 0, 6.283);
          ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 2.0; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        }
      } else if (this.rnaPoolsOn) {
        const hit = Number.isFinite(n.rpScore);
        if (hit && Math.abs(n.rpScore) > 0.12) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * (1.5 + Math.abs(n.rpScore)));
          g.addColorStop(0, deltaColor(n.rpScore, 0.45)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * (1.5 + Math.abs(n.rpScore)), 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (hit ? 1 : 0.42);
        ctx.fillStyle = hit ? deltaColor(n.rpScore) : TH.groupOff;
        ctx.fill();
        ctx.lineWidth = hit ? 1.9 : 1.2;
        ctx.strokeStyle = hit ? TH.groupRing : TH.groupRingOff;
        if (!hit) ctx.setLineDash([4, 3]);
        ctx.stroke(); ctx.setLineDash([]);
        if (hit && n.rpPinch) {
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4, 0, 6.283);
          ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 2.6; ctx.stroke();
        }
      } else if (this.thermoOn) {
        const hit = !!n.thStatus;
        const col = thColor(n.thStatus);
        if (hit && n.thStatus !== "supports") {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * 2.1);
          g.addColorStop(0, hexA(col, 0.45)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 2.1, 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (hit ? 1 : 0.42);
        ctx.fillStyle = col; ctx.fill();
        ctx.lineWidth = hit ? 2 : 1.2;
        ctx.strokeStyle = hit ? TH.groupRing : TH.groupRingOff;
        if (!hit) ctx.setLineDash([4, 3]);
        ctx.stroke(); ctx.setLineDash([]);
      } else if (this.flexOn) {
        const hit = !!n.flexHit;
        if (hit) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * 2.2);
          g.addColorStop(0, hexA(TH.flexFix, 0.48)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * 2.2, 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (hit ? 1 : 0.42);
        ctx.fillStyle = hit ? TH.flexFix : TH.groupOff; ctx.fill();
        ctx.lineWidth = hit ? 2.2 : 1.2;
        ctx.strokeStyle = hit ? TH.groupRing : TH.groupRingOff;
        ctx.stroke();
      } else if (this.mtbOn) {
        const meas = Number.isFinite(n.mtbFc);
        const dc = meas ? Math.max(-1, Math.min(1, n.mtbFc / 2)) : 0;
        if (meas && Math.abs(dc) > 0.08) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * (1.5 + Math.abs(dc)));
          g.addColorStop(0, deltaColor(dc, 0.45)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * (1.5 + Math.abs(dc)), 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (meas ? 1 : 0.48);
        ctx.fillStyle = meas ? deltaColor(dc) : TH.groupOff;
        ctx.fill();
        ctx.lineWidth = n.mtbObs ? 2 : 1.4;
        ctx.strokeStyle = n.mtbObs ? TH.groupRing : TH.groupRingOff;
        if (!meas) ctx.setLineDash([4, 3]);
        ctx.stroke(); ctx.setLineDash([]);
        if (this.rnaOn && Number.isFinite(n.rnaFc)) { // outer transcriptional ring paired with metabolomics fill
          const rdc = Math.max(-1, Math.min(1, n.rnaFc / 1.5));
          ctx.globalAlpha = a * 0.92;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 3.2, 0, 6.283);
          ctx.strokeStyle = deltaColor(rdc); ctx.lineWidth = 2.4; ctx.stroke();
        }
        if (this.multiOn && (n.moContra || n.moConfirm)) { // post-transcriptional discrepancy or confirmed scorecard hit
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + (this.rnaOn && Number.isFinite(n.rnaFc) ? 6.5 : 4), 0, 6.283);
          ctx.strokeStyle = n.moContra ? TH.rev : TH.regUp; ctx.lineWidth = 2.6; ctx.stroke();
        } else if (n.mtbTop) { // pathway contains a candidate bottleneck step
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + (this.rnaOn && Number.isFinite(n.rnaFc) ? 6.5 : 4), 0, 6.283);
          ctx.strokeStyle = TH.flexOpt; ctx.lineWidth = 2.6; ctx.stroke();
        }
      } else if (this.coexOn) {
        const meas = Number.isFinite(n.cxZ);
        const cdc = meas ? Math.max(-1, Math.min(1, n.cxZ / 4)) : 0;
        if (meas && Math.abs(cdc) > 0.1) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * (1.45 + Math.abs(cdc)));
          g.addColorStop(0, deltaColor(cdc, 0.42)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * (1.45 + Math.abs(cdc)), 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (meas ? 1 : 0.45);
        ctx.fillStyle = meas ? deltaColor(cdc) : TH.groupOff;
        ctx.fill();
        ctx.lineWidth = n.cxSig ? 2 : 1.2;
        ctx.strokeStyle = n.cxSig ? TH.groupRing : TH.groupRingOff;
        if (!meas) ctx.setLineDash([4, 3]);
        ctx.stroke(); ctx.setLineDash([]);
        if (n.cxDisc) {
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(sx[i], sy[i], r + 4, 0, 6.283);
          ctx.strokeStyle = TH.rev; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
        }
      } else if (this.rnaOn && !delta) {
        const meas = Number.isFinite(n.rnaFc);
        const rdc = meas ? Math.max(-1, Math.min(1, n.rnaFc / 1.5)) : 0;
        if (meas && Math.abs(rdc) > 0.1) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * (1.45 + Math.abs(rdc)));
          g.addColorStop(0, deltaColor(rdc, 0.42)); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * (1.45 + Math.abs(rdc)), 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.globalAlpha = a * (meas ? 1 : 0.45);
        ctx.fillStyle = meas ? deltaColor(rdc) : TH.groupOff;
        ctx.fill();
        ctx.lineWidth = n.s > 0 ? 1.8 : 1.2;
        ctx.strokeStyle = n.s > 0 ? TH.groupRing : TH.groupRingOff;
        if (!meas) ctx.setLineDash([4, 3]);
        ctx.stroke(); ctx.setLineDash([]);
      } else {
        if (n.s > 0) {
          const g = ctx.createRadialGradient(sx[i], sy[i], r * 0.4, sx[i], sy[i], r * (1.5 + n.s));
          const col = delta ? this._dc(n.d, 0.45 * n.s) : this.tracerOn ? enrichColor(n.e, 0.5 * n.s) : `rgba(${TH.flux.join(",")},${0.42 * n.s})`;
          g.addColorStop(0, col); g.addColorStop(1, glowStop1);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx[i], sy[i], r * (1.5 + n.s), 0, 6.283); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(sx[i], sy[i], r, 0, 6.283);
        ctx.fillStyle = delta ? this._dc(n.d, n.s > 0 ? 1 : 0.55) : n.s > 0 ? (this.tracerOn ? enrichColor(n.e) : TH.groupFill(n.s)) : TH.groupOff;
        ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = n.listOnly ? TH.groupListOnly : n.s > 0 ? TH.groupRing : TH.groupRingOff;
        if (n.listOnly) ctx.setLineDash([3, 3]);
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }
    this._rings(ctx, sx, sy);
    const boxes = [];
    if (sc.regions) this._regionLabels(ctx, boxes);
    const order = sc.labelOrder || (sc.labelOrder = ns.map((_, i) => i));
    order.sort((p, q) => (ns[q].flux - ns[p].flux) || (ns[q].size - ns[p].size));
    const rel = z / (this.homeZoom || 1);
    const draw = (i) => {
      const n = ns[i], r = this._radius(n), hl = near.has(i) && hasFocus, isExt = !!(extNodes && extNodes.has(i));
      const col = isExt ? TH.extHi : (n.s > 0 || hl ? TH.labelOn : TH.groupLabelOff);
      this._label(ctx, n.label, sx[i], sy[i] + r + 9, isExt ? 13 : hl ? 12.5 : 11, col, boxes);
    };
    if (extNodes) for (const i of extNodes) if (ns[i] && !ns[i].hidden) draw(i);
    if (hasFocus) for (const i of near) if (!(extNodes && extNodes.has(i)) && !ns[i].hidden) draw(i);
    let k = 0;
    for (const i of order) {
      const n = ns[i];
      if (!this._vis(n) || (near.has(i) && hasFocus)) continue;
      if (rel < 1.6 && !(n.s > 0) && !(this.masked) && (sc.regions || k > 30)) continue;
      draw(i); k++;
    }
  }
}

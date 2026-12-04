// Appearance: surfaces, accent colour and the colour scales of the map, chosen in a dialog and kept in the browser
// (localStorage "metflux.look"). The surfaces and the accent are CSS (css/palettes.css); the scales live in mapview.js.

import { t } from "../i18n.js";
import { SCALES, NODE_SHAPES, NODE_SIZE_RANGE, setMapLook, nodeShapeSvg } from "./mapview.js";

export const LOOK_DEFAULT = {
  surfaceDark: "default", surfaceLight: "default", accent: "default",
  flux: "default", enrich: "default", delta: "default", energy: "default", comp: "default",
  metSize: "100", rxnSize: "100", metShape: "circle", rxnShape: "diamond",
};
const OPTIONS = {
  surfaceDark: ["default", "black", "slate"],
  surfaceLight: ["default", "white", "paper"],
  accent: ["default", "teal", "violet", "orange", "green", "pink"],
  flux: Object.keys(SCALES.flux),
  enrich: Object.keys(SCALES.enrich),
  delta: Object.keys(SCALES.delta),
  energy: Object.keys(SCALES.energy),
  comp: Object.keys(SCALES.comp),
  metShape: NODE_SHAPES,
  rxnShape: NODE_SHAPES,
};
const SIZE_KEYS = ["metSize", "rxnSize"];
const clampPct = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return NODE_SIZE_RANGE.def;
  return Math.round(Math.max(NODE_SIZE_RANGE.min, Math.min(NODE_SIZE_RANGE.max, n)));
};
const pctToLog = (pct) => Math.log10(clampPct(pct) / 100);
const logToPct = (x) => {
  const p = 100 * Math.pow(10, Number(x) || 0);
  // Snap cleanly to 100 % near the midpoint, round cleanly across the decade range
  if (Math.abs(p - 100) < 2.5) return 100;
  return clampPct(p >= 200 ? Math.round(p / 10) * 10 : p >= 50 ? Math.round(p / 5) * 5 : Math.round(p));
};

export function loadLook() {
  let look = {};
  try { look = JSON.parse(localStorage.getItem("metflux.look") || "{}") || {}; } catch { /* storage unavailable */ }
  const out = { ...LOOK_DEFAULT };
  for (const k of Object.keys(OPTIONS)) if (OPTIONS[k].includes(look[k])) out[k] = look[k];
  for (const k of SIZE_KEYS) if (look[k] !== undefined) out[k] = String(clampPct(look[k]));
  return out;
}
function saveLook(look) { try { localStorage.setItem("metflux.look", JSON.stringify(look)); } catch { /* ignore */ } }

/** Apply a look to the page (CSS attributes on <html>) and to the map scales. */
export function applyLook(look) {
  const root = document.documentElement, light = root.dataset.theme === "light";
  const surf = light ? look.surfaceLight : look.surfaceDark;
  if (surf && surf !== "default") root.dataset.palette = surf; else delete root.dataset.palette;
  if (look.accent && look.accent !== "default") root.dataset.accent = look.accent; else delete root.dataset.accent;
  setMapLook({
    flux: look.flux, enrich: look.enrich, delta: look.delta, energy: look.energy, comp: look.comp,
    metSize: look.metSize, rxnSize: look.rxnSize, metShape: look.metShape, rxnShape: look.rxnShape,
  });
}

const rgb = (c) => `rgb(${c.join(",")})`;
/** A small preview of each option (a gradient, swatches or marker shape). */
function preview(k, v, look = LOOK_DEFAULT) {
  const grad = (cols) => `<span class="lk-ramp" style="background:linear-gradient(90deg,${cols.join(",")})"></span>`;
  if (k === "enrich") return grad((SCALES.enrich[v]).map(rgb));
  if (k === "delta") { const d = SCALES.delta[v]; return grad([rgb(d.down), "rgb(124,138,170)", rgb(d.up)]); }
  if (k === "energy") { const e = SCALES.energy[v]; return grad([rgb(e.up), ...e.down.map(rgb)]); }
  if (k === "flux") { const f = SCALES.flux[v]; const light = document.documentElement.dataset.theme === "light"; return f ? grad([rgb(f[light ? "light" : "dark"]), rgb(f[light ? "light" : "dark"])]) : ""; }
  if (k === "comp") { const c = SCALES.comp[v]; if (!c) return ""; const p = c[document.documentElement.dataset.theme === "light" ? "light" : "dark"]; return `<span class="lk-sw">${["c", "m", "e", "r", "x", "l", "g", "n"].map((x) => `<i style="background:${p[x]}"></i>`).join("")}</span>`; }
  if (k === "metShape") return nodeShapeSvg(v, "var(--accent)", "var(--text)", 18);
  if (k === "rxnShape") return nodeShapeSvg(v, "var(--text)", "none", 18);
  if (k === "metSize" || k === "rxnSize") {
    const pct = clampPct(v);
    const u = (Math.log10(pct / 100) + 1) / 2; // 0 at 10 %, 0.5 at 100 %, 1 at 1000 %
    const px = Math.round(7 + 15 * Math.max(0, Math.min(1, u)));
    const shape = k === "metSize" ? (look.metShape || "circle") : (look.rxnShape || "diamond");
    const fill = k === "metSize" ? "var(--accent)" : "var(--text)";
    const stroke = k === "metSize" ? "var(--text)" : "none";
    const factor = pct === 100 ? "1×" : pct < 100 ? `÷${(100 / pct).toFixed(pct <= 20 ? 0 : 1).replace(/\.0$/, "")}` : `×${(pct / 100).toFixed(pct >= 300 ? 0 : 1).replace(/\.0$/, "")}`;
    return `<span class="lk-size-prev"><span class="lk-val" title="${factor}">${pct} %</span>${nodeShapeSvg(shape, fill, stroke, px)}</span>`;
  }
  return "";
}

/**
 * The Appearance dialog. onChange(look) is called after every change (the app redraws the map).
 */
export function openLookDialog(onChange) {
  let dlg = document.getElementById("lookDialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "lookDialog"; dlg.className = "editor look";
    document.body.appendChild(dlg);
  }
  const look = loadLook();
  const optLabel = (k, v) => (k === "metShape" || k === "rxnShape") ? t(`look.shape.${v}`) : t(`look.${k}.${v}`);
  const row = (k) => `<label class="lk-row"><span>${t("look." + k)}</span><select data-k="${k}">${OPTIONS[k].map((v) => `<option value="${v}"${look[k] === v ? " selected" : ""}>${optLabel(k, v)}</option>`).join("")}</select><span class="lk-prev" data-p="${k}">${preview(k, look[k], look)}</span></label>`;
  const sliderRow = (k) => `<label class="lk-row"><span>${t("look." + k)}</span><span class="lk-rng-wrap"><input type="range" class="lk-slider" data-k="${k}" min="-1" max="1" step="0.02" list="lkSizeTicks" value="${pctToLog(look[k]).toFixed(3)}"><span class="lk-ticks"><span>÷10</span><span>1×</span><span>×10</span></span></span><span class="lk-prev" data-p="${k}">${preview(k, look[k], look)}</span></label>`;
  dlg.innerHTML = `<form method="dialog"><header><h3>${t("look.title")}</h3><button class="icon" value="cancel" aria-label="${t("h.close")}">✕</button></header>
    <p class="hint">${t("look.intro")}</p>
    <h4>${t("look.hSurface")}</h4>${row("surfaceDark")}${row("surfaceLight")}${row("accent")}
    <h4>${t("look.hMap")}</h4>${row("flux")}${row("enrich")}${row("delta")}${row("energy")}${row("comp")}
    <h4>${t("look.hNodes")}</h4>${sliderRow("metSize")}${row("metShape")}${sliderRow("rxnSize")}${row("rxnShape")}
    <datalist id="lkSizeTicks"><option value="-1"></option><option value="-0.602"></option><option value="-0.301"></option><option value="0"></option><option value="0.301"></option><option value="0.602"></option><option value="1"></option></datalist>
    <p class="hint">${t("look.cbNote")}</p>
    <footer><button type="button" data-reset>${t("look.reset")}</button><span style="flex:1"></span><button value="ok" class="primary">${t("look.done")}</button></footer></form>`;
  const update = () => {
    const now = loadLook();
    dlg.querySelectorAll("select[data-k]").forEach((s) => { now[s.dataset.k] = s.value; });
    dlg.querySelectorAll("input.lk-slider[data-k]").forEach((r) => { now[r.dataset.k] = String(logToPct(r.value)); });
    saveLook(now); applyLook(now);
    dlg.querySelectorAll("[data-p]").forEach((el) => { el.innerHTML = preview(el.dataset.p, now[el.dataset.p], now); });
    onChange?.(now);
  };
  dlg.querySelectorAll("select[data-k]").forEach((s) => { s.onchange = update; });
  dlg.querySelectorAll("input.lk-slider[data-k]").forEach((r) => {
    r.oninput = update;
    r.ondblclick = () => { r.value = "0"; update(); };
  });
  dlg.querySelector("[data-reset]").onclick = () => {
    dlg.querySelectorAll("select[data-k]").forEach((s) => { s.value = LOOK_DEFAULT[s.dataset.k]; });
    dlg.querySelectorAll("input.lk-slider[data-k]").forEach((r) => { r.value = "0"; });
    update();
  };
  dlg.showModal();
}


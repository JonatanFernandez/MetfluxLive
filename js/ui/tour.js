// Walkthrough: a step-by-step tour of the interface and of each worked example.
// Each step highlights one element and explains it. Texts live in js/i18n.js (and js/i18n/<code>.js)
// under tour.<step>.t (title) and tour.<step>.b (body).

import { t } from "../i18n.js";
import { SCALES } from "./mapview.js";
import { loadLook } from "./look.js";

const DELTA_COL_NAMES = {
  default:     { down: "green",  up: "red" },
  redgreen:    { down: "red",    up: "green" },
  blueorange:  { down: "blue",   up: "orange" },
  redblue:     { down: "blue",   up: "red" },
  greenpurple: { down: "purple", up: "green" },
  tealamber:   { down: "teal",   up: "amber" },
  cyanmagenta: { down: "cyan",   up: "magenta" },
  brownteal:   { down: "brown",  up: "teal" },
};

// Main desktop walkthrough: top bar -> overview of the 3 analysis tabs -> each tab top-to-bottom
// paired with where its results appear -> editing, export, examples & docs.
export const TOUR_STEPS = [
  { id: "welcome" },
  { id: "model", sel: "#modelSelect" },
  { id: "search", sel: "#topbar .search, #search" },
  { id: "pathquery", sel: "#pqBtn" },
  { id: "mode", sel: "#modeToggle" },
  { id: "run", sel: "#runBtn" },
  // 3 main analysis tabs overview
  { id: "taskTabs", sel: "#taskTabs", task: "sim" },
  // Tab 1: Simulate (inputs top-to-bottom)
  { id: "context", sel: "#secContext", task: "sim" },
  { id: "medium", sel: "#secMedium", task: "sim" },
  { id: "tracers", sel: "#trLib", task: "sim" },
  { id: "measured", sel: "#secMeasured", task: "sim" },
  { id: "objective", sel: "#secObjective", task: "sim" },
  { id: "perturb", sel: "#secPerturb", task: "sim" },
  { id: "pools", sel: "#secPools", task: "sim" },
  // Results of Simulate (map, controls, right-hand results panel)
  { id: "map", sel: "#map", task: "sim" },
  { id: "nav", sel: "#navBar", task: "sim" },
  { id: "view", sel: "#viewOpts", task: "sim" },
  { id: "lines", sel: "#mapFocusBar", task: "sim" },
  { id: "details", sel: "#details", task: "sim" },
  // Tab 2: Compare (inputs alternating with results)
  { id: "compare", sel: "#secCompare", task: "cmp" },
  { id: "cmpResult", sel: "#details", task: "cmp" },
  { id: "diffScreens", sel: "#secDiffScreens", task: "cmp" },
  { id: "design", sel: "#secDesign", task: "cmp" },
  // Tab 3: Interpret (experimental omics inputs alternating with network results)
  { id: "dataExo", sel: "#secExo", task: "data" },
  { id: "dataMtb", sel: "#secMtb", task: "data" },
  { id: "dataRna", sel: "#secRna", task: "data" },
  { id: "dataResult", sel: "#map", task: "data" },
  // Tools, guided examples & help
  { id: "edit", sel: "#editBtn" },
  { id: "files", sel: "#exportBtn" },
  { id: "demos", sel: "#demoBtn" },
  { id: "docs", sel: "#docsBtn" },
  { id: "again", sel: "#tourBtn" },
  { id: "end" },
];

// The same logical walkthrough on a phone (js/ui/mobile.js): `sheet` opens the matching drawer ("" closes them).
export const TOUR_STEPS_MOBILE = [
  { id: "welcome", sheet: "" },
  { id: "tabs", sel: "#mTabs", sheet: "" },
  { id: "model", sel: "#modelSelect", sheet: "" },
  { id: "search", sel: "#topbar .search", sheet: "" },
  { id: "pathquery", sel: "#pqBtn", sheet: "" },
  { id: "run", sel: "#runBtn", sheet: "" },
  { id: "taskTabs", sel: "#taskTabs", sheet: "left", task: "sim" },
  { id: "context", sel: "#secContext", sheet: "left", task: "sim" },
  { id: "medium", sel: "#secMedium", sheet: "left", task: "sim" },
  { id: "measured", sel: "#secMeasured", sheet: "left", task: "sim" },
  { id: "objective", sel: "#secObjective", sheet: "left", task: "sim" },
  { id: "perturb", sel: "#secPerturb", sheet: "left", task: "sim" },
  { id: "pools", sel: "#secPools", sheet: "left", task: "sim" },
  { id: "gestures", sel: "#map", sheet: "" },
  { id: "nav", sel: "#navBar", sheet: "" },
  { id: "view", sel: "#viewOpts", sheet: "" },
  { id: "lines", sel: "#mapFocusBar", sheet: "" },
  { id: "details", sel: "#details", sheet: "right" },
  { id: "compare", sel: "#secCompare", sheet: "left", task: "cmp" },
  { id: "diffScreens", sel: "#secDiffScreens", sheet: "left", task: "cmp" },
  { id: "design", sel: "#secDesign", sheet: "left", task: "cmp" },
  { id: "dataExo", sel: "#secExo", sheet: "left", task: "data" },
  { id: "dataMtb", sel: "#secMtb", sheet: "left", task: "data" },
  { id: "dataRna", sel: "#secRna", sheet: "left", task: "data" },
  { id: "more", sel: "#mMore", sheet: "mMore" },
  { id: "mode", sel: "#modeToggle", sheet: "mMore" },
  { id: "demos", sel: "#demoBtn", sheet: "mMore" },
  { id: "files", sel: "#exportBtn", sheet: "mMore" },
  { id: "again", sel: "#tourBtn", sheet: "mMore" },
  { id: "end", sheet: "" },
];

const CSS = `
.tour-shade { position: fixed; inset: 0; z-index: 1000; pointer-events: auto; }
.tour-hole { position: fixed; z-index: 1001; border: 2px solid var(--accent); border-radius: 8px; box-shadow: 0 0 0 9999px rgba(4, 8, 18, .62); pointer-events: none; transition: all .2s; }
:root[data-theme="light"] .tour-hole { box-shadow: 0 0 0 9999px rgba(40, 48, 68, .45); }
.tour-pop { position: fixed; z-index: 1002; width: min(390px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow-y: auto; background: var(--panel); color: var(--text); border: 1px solid var(--accent); border-radius: 10px; padding: 14px 16px 12px; box-shadow: 0 10px 30px rgba(0,0,0,.35); font-size: 13.5px; line-height: 1.5; }
.tour-pop.tour-intro { width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 48px); overflow-y: auto; padding: 18px 20px 14px; }
.tour-pop.tour-intent { width: min(460px, calc(100vw - 32px)); border-width: 1.5px; }
.tour-intent-badge { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); padding: 2px 8px; border-radius: 999px; margin-bottom: 6px; }
.tour-intent-lead { color: var(--muted); font-size: 12.5px; margin: 0 0 6px !important; }
.tour-plan { margin: 0 0 12px 18px; padding: 0; font-size: 13px; }
.tour-plan li { margin: 4px 0; }
.tour-pop .tour-replay { font-size: 12px; padding: 3px 8px; }
.tour-pop ul { margin: 6px 0 10px 18px; padding: 0; }
.tour-pop li { margin: 4px 0; }
.tour-pop h3 { margin: 0 0 6px; font-size: 15px; color: var(--accent); }
.tour-pop p { margin: 0 0 10px; }
.tour-pop .tour-body { margin: 0 0 10px; }
.tour-pop .tour-body p { margin: 0 0 8px; }
.tour-pop .tour-body > :last-child { margin-bottom: 0; }
.tour-pop .tour-nav { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; }
.tour-pop .tour-nav span { flex: 1 0 auto; min-width: 72px; color: var(--muted); font-size: 12px; }
.tour-pop button { background: var(--panel2); border: 1px solid var(--line); border-radius: 6px; color: var(--text); padding: 4px 10px; cursor: pointer; font: inherit; font-size: 12.5px; }
.tour-pop button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); font-weight: 600; }
.tour-pop button.primary:hover { filter: brightness(1.08); }
.tour-pop { transition: opacity .22s, transform .22s; pointer-events: auto; }
.tour-shade.acting .tour-pop { opacity: 0; transform: translateY(6px); pointer-events: none; }
.tour-shade.acting .tour-hole { box-shadow: 0 0 0 9999px rgba(4, 8, 18, .18); border-color: transparent; }
:root[data-theme="light"] .tour-shade.acting .tour-hole { box-shadow: 0 0 0 9999px rgba(40, 48, 68, .12); }
.tour-shade.acting { cursor: progress; }
.tour-shade.tryit { pointer-events: none; }
.tour-shade.tryit .tour-hole { pointer-events: none; animation: tour-try 1.6s ease-in-out infinite; }
@keyframes tour-try { 50% { border-color: var(--good, #3bb273); } }
.tour-pop .tour-nav .tour-motion { margin-right: auto; display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px 2px 4px; border-radius: 999px; white-space: nowrap; }
.tour-pop .tour-nav .tour-motion .sw { position: relative; width: 26px; height: 14px; border-radius: 7px; background: var(--line); transition: background .2s; flex: none; }
.tour-pop .tour-nav .tour-motion .sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%; background: var(--panel); transition: transform .2s; }
.tour-pop .tour-nav .tour-motion[aria-checked="true"] { border-color: var(--accent); color: var(--accent); }
.tour-pop .tour-nav .tour-motion[aria-checked="true"] .sw { background: var(--accent); }
.tour-pop .tour-nav .tour-motion[aria-checked="true"] .sw::after { transform: translateX(12px); background: var(--accent-fg); }
.tour-pop .tour-nav .tour-motion[aria-checked="false"] { color: var(--muted); }
.tour-pop .tour-chap { font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin: -2px 0 4px; }
.tour-pop .tour-try { margin: 8px 0 10px; padding: 7px 10px; border-radius: 8px; border: 1px dashed var(--accent); font-size: 12.5px; }
.tour-pop .tour-try.done { border-style: solid; border-color: var(--good, #3bb273); }
@media (prefers-reduced-motion: reduce) { .tour-pop { transition: none; } .tour-shade.tryit .tour-hole { animation: none; } }
.tour-pop.tour-rich { width: min(440px, calc(100vw - 24px)); }
.tour-pop .tc { margin: 8px 0; padding: 7px 10px; border-left: 3px solid var(--tc, var(--accent)); border-radius: 0 6px 6px 0; background: color-mix(in srgb, var(--tc, var(--accent)) 9%, transparent); font-size: 13px; }
.tour-pop .tc-h { display: block; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--tc, var(--accent)); margin-bottom: 2px; }
.tour-pop .tc[data-k="ctx"] { --tc: #3d8bd9; }
.tour-pop .tc[data-k="dec"] { --tc: #8c6be0; }
.tour-pop .tc[data-k="eq"] { --tc: #0aa58a; }
.tour-pop .tc[data-k="trap"] { --tc: #d98a0b; }
.tour-pop .tc[data-k="pred"] { --tc: #e0559a; }
.tour-pop .tc[data-k="lab"] { --tc: #2f9e44; }
.tour-pop .tc[data-k="read"] { --tc: #6b7a90; }
.tour-pop details.tc summary { cursor: pointer; list-style: none; }
.tour-pop details.tc summary::-webkit-details-marker { display: none; }
.tour-pop details.tc summary::after { content: " ▸ " attr(data-reveal); color: var(--tc); font-size: 12px; white-space: nowrap; }
.tour-pop details.tc[open] summary::after { content: ""; }
.tour-pop details.tc[open] summary { margin-bottom: 4px; }
.tour-pop .tc ul, .tour-pop .tc ol { margin: 4px 0 2px 18px; }
.tour-pop .tc table { border-collapse: collapse; font-size: 12px; margin: 4px 0; }
.tour-pop .tc td, .tour-pop .tc th { padding: 1px 8px 1px 0; text-align: left; vertical-align: top; }
.tour-pop .tc th { color: var(--muted); font-weight: 600; }
.tour-pop code, .tour-pop .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.tour-pop .tc-diag { margin: 6px 0; padding: 6px 9px; border-radius: 6px; background: var(--panel2); border: 1px solid var(--line); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.8px; line-height: 1.55; white-space: pre-wrap; }
.tour-pop .tc-diag b { color: var(--accent); }
.tour-pop .tc-col { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; vertical-align: baseline; }
.tour-pop .tc-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; flex: none; border: 1px solid rgba(128,128,128,.35); }
.tour-pop .tc-btns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.tour-pop .tc-btn { font-size: 12px !important; padding: 3px 9px !important; border-color: var(--tc, var(--accent)) !important; }
.tour-pop .tc-btn.on { background: var(--accent) !important; border-color: var(--accent) !important; color: var(--accent-fg) !important; }
.tour-pop dfn { font-style: normal; border-bottom: 1px dotted var(--accent); cursor: help; }
.tour-pop .gl-box { margin: 6px 0; padding: 6px 9px; border-radius: 6px; background: var(--panel2); border: 1px solid var(--line); font-size: 12.5px; }
.tour-pop .gl-box b { color: var(--accent); }
`;

let styled = false;

function taskOf(sel) {
  if (!sel) return null;
  const el = document.querySelector(sel);
  return el?.closest("section[data-task]")?.dataset.task || null;
}

function sheetOf(sel) {
  if (!sel) return null;
  const el = document.querySelector(sel);
  return el?.closest("#left, #right, #mMore")?.id || null;
}

let activeClose = null;

/**
 * Start the walkthrough.
 * opts.sheet(name) opens a phone drawer before a step with `sheet`.
 * opts.task(name) switches the left-panel tab (sim | cmp | data).
 * opts.onStep(step, { forwards, task }) makes the step's changes (dialogs, views, selections…); entered
 *                   forwards it may act them out (js/ui/director.js) while the popover steps aside.
 * opts.director     the director, for the motion switch in the popover.
 *
 * Step fields read here: sel (spotlight), intro (wide centred popover), chapter (i18n key shown above the
 * title), tryIt { sel, event, key } (the reader does it: the page is left clickable and the step notes when it
 * has been done), expand, sheet, task, scrollBlock.
 */
export function startTour(customSteps, opts = {}) {
  if (!styled) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); styled = true; }
  activeClose?.();
  document.querySelectorAll(".tour-shade").forEach((n) => n.remove());
  const initialTask = document.getElementById("left")?.dataset.task || null;
  const shade = document.createElement("div"); shade.className = "tour-shade";
  const hole = document.createElement("div"); hole.className = "tour-hole";
  const pop = document.createElement("div"); pop.className = "tour-pop"; pop.setAttribute("role", "dialog");
  shade.append(hole, pop);
  document.body.appendChild(shade);

  // Keep steps whose target is currently visible, inside another task tab, inside a phone sheet,
  // or inside a modal dialog that `step.open` will display.
  const steps = (Array.isArray(customSteps) ? customSteps : TOUR_STEPS).filter((s) => {
    if (!s.sel) return true;
    if (s.open !== undefined) return !!document.querySelector(s.sel);
    if (s.sheet) return !!document.querySelector(s.sel);
    if (opts.sheet && (s.sheet !== undefined || sheetOf(s.sel))) {
      const el = document.querySelector(s.sel);
      return !!el && !el.closest("[hidden]");
    }
    if (visibleEl(s.sel)) return true;
    if (opts.task && (s.task || taskOf(s.sel))) {
      const el = document.querySelector(s.sel);
      return !!el && !el.closest("[hidden]");
    }
    return false;
  });

  let i = 0, seq = 0, timer = null, tryTimer = null, busy = false, phase = "result", lastActions = [];
  const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const close = () => {
    seq++;
    clearTimeout(timer); timer = null;
    clearTimeout(tryTimer); tryTimer = null;
    tryOff?.(); tryOff = null;
    opts.director?.end();
    if (opts.sheet) opts.sheet("");
    if (opts.task && initialTask && !Array.isArray(customSteps)) opts.task(initialTask);
    shade.remove();
    window.removeEventListener("keydown", key);
    window.removeEventListener("resize", place);
    window.removeEventListener("scroll", place, true);
    if (activeClose === close) activeClose = null;
  };
  activeClose = close;
  if (!steps.length) { close(); return; }
  const key = (ev) => {
    if (busy && ev.key !== "Escape") { ev.preventDefault(); return; }
    // keys typed into the page during a "your turn" step belong to the page
    if (shade.classList.contains("tryit") && ev.target instanceof Element && ev.target.closest("input, textarea, select") && ev.key !== "Escape") return;
    if (ev.key === "Enter" && ev.target instanceof Element && ev.target.closest("button, summary, a, dfn, input, textarea, select")) return;
    if (ev.key === "Escape") close();
    else if (ev.key === "ArrowRight" || ev.key === "Enter") {
      if (phase === "intent") show({ skipIntent: true, forceMotion: true });
      else go(1);
    } else if (ev.key === "ArrowLeft") go(-1);
    else return;
    ev.preventDefault();
  };
  let forwards = true;
  const go = (d) => { if (busy) return; const k = i + d; if (k < 0) return; if (k >= steps.length) { close(); return; } forwards = d > 0; i = k; show(); };

  function mountShade(el) {
    // A modal <dialog> opened with showModal() sits in the browser top layer above document.body.
    // Mounting the overlay inside the active open <dialog> paints the spotlight and popover cleanly above it.
    const dlg = el?.closest("dialog[open]") || document.querySelector("dialog[open]");
    const host = dlg || document.body;
    if (shade.parentElement !== host) host.appendChild(shade);
  }

  function place() {
    if (busy) return;
    const s = steps[i], el = s?.sel ? visibleEl(s.sel) : null;
    mountShade(el);
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!el) {
      hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0;border-width:0`;
      pop.style.left = `${(vw - pop.offsetWidth) / 2}px`; pop.style.top = `${(vh - pop.offsetHeight) / 2}px`;
      return;
    }
    const raw = el.getBoundingClientRect();
    let left = raw.left, top = raw.top, right = raw.right, bottom = raw.bottom;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) {
        const pr = p.getBoundingClientRect();
        if (pr.width > 0 && pr.height > 0) {
          left = Math.max(left, pr.left);
          top = Math.max(top, pr.top);
          right = Math.min(right, pr.right);
          bottom = Math.min(bottom, pr.bottom);
        }
      }
    }
    const r = (right > left + 4 && bottom > top + 4) ? { left, top, width: right - left, height: bottom - top } : raw;
    const pad = 4;
    const box = { l: Math.max(2, r.left - pad), t: Math.max(2, r.top - pad), w: Math.min(r.width + 2 * pad, vw - 4), h: Math.min(r.height + 2 * pad, vh - 4) };
    hole.style.cssText = `left:${box.l}px;top:${box.t}px;width:${box.w}px;height:${box.h}px`;
    const pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 12;
    const spaceBelow = vh - (box.t + box.h + gap);
    const spaceAbove = box.t - gap;
    let x, y;
    if (box.l + box.w + gap + pw < vw) { x = box.l + box.w + gap; y = box.t; }
    else if (box.l - gap - pw > 0) { x = box.l - gap - pw; y = box.t; }
    else if (spaceBelow >= ph && spaceBelow >= spaceAbove) { x = box.l + (box.w - pw) / 2; y = box.t + box.h + gap; }
    else if (spaceAbove >= ph) { x = box.l + (box.w - pw) / 2; y = box.t - gap - ph; }
    else if (spaceBelow >= ph) { x = box.l + (box.w - pw) / 2; y = box.t + box.h + gap; }
    else { x = box.l + (box.w - pw) / 2; y = (box.t + box.h / 2 > vh / 2) ? 8 : vh - ph - 8; }
    pop.style.left = `${Math.max(8, Math.min(x, vw - pw - 8))}px`;
    pop.style.top = `${Math.max(8, Math.min(y, vh - ph - 8))}px`;
  }

  let tryOff = null;
  async function show(optsRun = {}) {
    const { skipIntent = false, forceMotion = null } = optsRun;
    const my = ++seq;
    const s = steps[i];
    clearTimeout(tryTimer); tryTimer = null;
    tryOff?.(); tryOff = null;
    shade.classList.remove("tryit");
    const tk0 = s.task || taskOf(s.sel);
    const motionLabel = () => `<span class="sw" aria-hidden="true"></span>${t(opts.director.on ? "tour.motionOn" : "tour.motionOff")}`;
    const motion = opts.director ? `<button type="button" class="tour-motion" data-a="motion" role="switch" aria-checked="${opts.director.on}" title="${t("tour.motion")}">${motionLabel()}</button>` : "";
    const chapKey = s.chapter ? (s.chapter.includes(".") ? s.chapter : `tour.chap.${s.chapter}`) : "";
    const chapTxt = chapKey ? t(chapKey) : "";
    const chap = chapTxt && chapTxt !== chapKey ? `<div class="tour-chap">${chapTxt}</div>` : "";
    const stepTitle = t(`tour.${s.id}.t`);

    // Phase 1: Pre-action Intent card (Option A) before the pointer moves
    const planned = typeof opts.describeStep === "function" ? (opts.describeStep(s, { task: tk0 }) || []) : [];
    if (!skipIntent && forwards && my > 1 && opts.director?.on && !reducedMotion() && !s.intro && planned.length > 0) {
      phase = "intent";
      lastActions = planned;
      mountShade(null);
      pop.classList.remove("tour-intro", "tour-rich");
      pop.classList.add("tour-intent");
      const goalKey = `tour.${s.id}.goal`;
      const goalTxt = t(goalKey);
      const goalHtml = goalTxt && goalTxt !== goalKey ? `<p>${goalTxt}</p>` : "";
      const listHtml = `<ol class="tour-plan">${planned.map((a) => `<li>${escHtml(a)}</li>`).join("")}</ol>`;
      pop.innerHTML = `<div class="tour-intent-badge">${t("tour.intent.badge")}</div>${chap}<h3>${stepTitle}</h3><div class="tour-body">${goalHtml}<p class="tour-intent-lead">${t("tour.intent.lead")}</p>${listHtml}</div><div class="tour-nav">${motion}<span>${t("tour.count", { i: i + 1, n: steps.length })}</span>
        <button data-a="close">${t("tour.close")}</button>${i ? `<button data-a="back">${t("tour.back")}</button>` : ""}<button data-a="skip">${t("tour.intent.skip")}</button><button class="primary" data-a="next">${t("tour.intent.do")}</button></div>`;
      pop.querySelector('[data-a="next"]').onclick = () => show({ skipIntent: true, forceMotion: true });
      pop.querySelector('[data-a="skip"]').onclick = () => show({ skipIntent: true, forceMotion: false });
      pop.querySelector('[data-a="close"]').onclick = close;
      const bBack = pop.querySelector('[data-a="back"]'); if (bBack) bBack.onclick = () => go(-1);
      const mb0 = pop.querySelector('[data-a="motion"]');
      if (mb0) mb0.onclick = () => {
        opts.director.on = !opts.director.on;
        mb0.setAttribute("aria-checked", String(opts.director.on)); mb0.innerHTML = motionLabel();
        if (!opts.director.on) show({ skipIntent: true, forceMotion: false });
      };
      pop.style.visibility = "";
      hole.style.cssText = `left:${window.innerWidth / 2}px;top:${window.innerHeight / 2}px;width:0;height:0;border-width:0`;
      requestAnimationFrame(() => {
        if (my !== seq) return;
        pop.style.left = `${Math.max(8, (window.innerWidth - pop.offsetWidth) / 2)}px`;
        pop.style.top = `${Math.max(8, (window.innerHeight - pop.offsetHeight) / 2)}px`;
      });
      pop.querySelector('[data-a="next"]').focus();
      return;
    }

    // Phase 2: Narrated demonstration
    phase = "result";
    const actActions = skipIntent ? lastActions : planned;
    const runMotion = forceMotion !== null ? forceMotion : (forwards && my > 1);
    busy = true;
    shade.classList.add("acting");
    opts.director?.begin(runMotion);
    if (runMotion && actActions.length > 0) opts.director?.narrate?.(stepTitle, actActions);
    try {
      if (opts.onStep) await opts.onStep(s, { forwards: runMotion, task: tk0, cancelled: () => my !== seq });
    } finally {
      if (my === seq) {
        busy = false;
        opts.director?.end();
        shade.classList.remove("acting");
        pop.style.visibility = "";
      }
    }
    if (my !== seq) return;
    const tk = s.task || taskOf(s.sel);
    if (tk && opts.task) opts.task(tk);
    if (opts.sheet) {
      const sh = s.sheet !== undefined ? s.sheet : (s.open ? "" : (sheetOf(s.sel) || ""));
      opts.sheet(sh);
    }
    if (s.expand) {
      const det = document.querySelector(s.expand);
      if (det && det.tagName === "DETAILS") det.open = true;
    }
    const el = s.sel ? visibleEl(s.sel) : null;
    const scrollBlock = s.scrollBlock || "nearest";
    if (el) {
      const sec = el.closest("section.fold"); if (sec?.classList.contains("folded")) { sec.classList.remove("folded"); sec.querySelector("h2")?.setAttribute("aria-expanded", "true"); }
      const det = el.closest("details"); if (det && !det.open) det.open = true;
      el.scrollIntoView({ block: scrollBlock, inline: "nearest" });
    }
    mountShade(el);
    pop.classList.remove("tour-intent");
    pop.classList.toggle("tour-intro", !!s.intro);
    const last = i === steps.length - 1;
    const tryHtml = s.tryIt ? `<div class="tour-try">${t(s.tryIt.key || `tour.${s.id}.try`)}</div>` : "";
    const replayBtn = opts.director && i > 0 && actActions.length > 0
      ? `<button type="button" class="tour-replay" data-a="replay" title="${t("tour.replayTip")}">${t("tour.replay")}</button>`
      : "";
    pop.innerHTML = `${chap}<h3>${stepTitle}</h3><div class="tour-body">${t(`tour.${s.id}.b`)}</div>${tryHtml}<div class="tour-nav">${motion}${replayBtn}<span>${t("tour.count", { i: i + 1, n: steps.length })}</span>
      <button data-a="close">${t("tour.close")}</button>${i ? `<button data-a="back">${t("tour.back")}</button>` : ""}<button class="primary" data-a="next">${t(last ? "tour.finish" : "tour.next")}</button></div>`;
    enrich(pop, place);
    pop.classList.toggle("tour-rich", !s.intro && !!pop.querySelector(".tc"));
    // buttons inside a card that try an alternative without leaving the step:
    // <button class="tc-btn" data-act='{"showScenario":"…","compareWith":"…"}'>…</button> (same fields as a step)
    pop.querySelectorAll("[data-act]").forEach((b) => {
      b.type = "button";
      b.onclick = async () => {
        if (busy) return;
        let act; try { act = JSON.parse(b.dataset.act); } catch { return; }
        const actMy = seq;
        pop.querySelectorAll("[data-act]").forEach((x) => x.classList.toggle("on", x === b));
        busy = true; shade.classList.add("acting");
        opts.director?.begin(true);
        try { await opts.onStep?.(act, { forwards: true, cancelled: () => actMy !== seq }); } finally {
          if (actMy === seq) { busy = false; opts.director?.end(); shade.classList.remove("acting"); }
        }
        if (actMy !== seq) return;
        place();
      };
    });
    const replayCurrent = async () => {
      if (busy || i === 0 || !opts.onStep) return;
      const myR = seq, prev = steps[i - 1];
      busy = true; shade.classList.add("acting");
      try {
        await opts.onStep(prev, { forwards: false, task: prev.task || taskOf(prev.sel), cancelled: () => myR !== seq });
        if (myR !== seq) return;
        const tkPrev = prev.task || taskOf(prev.sel);
        if (tkPrev && opts.task) opts.task(tkPrev);
      } finally {
        if (myR === seq) { busy = false; shade.classList.remove("acting"); }
      }
      if (myR !== seq) return;
      forwards = true;
      lastActions = actActions;
      show({ skipIntent: true, forceMotion: true });
    };
    const rb = pop.querySelector('[data-a="replay"]');
    if (rb) rb.onclick = replayCurrent;
    const mb = pop.querySelector('[data-a="motion"]');
    // turning the motion back on replays this step: the previous step's screen is restored without motion, then
    // this one is entered forwards again, acted out
    if (mb) mb.onclick = async () => {
      if (busy) return;
      opts.director.on = !opts.director.on;
      mb.setAttribute("aria-checked", String(opts.director.on)); mb.innerHTML = motionLabel();
      if (!opts.director.on) return;
      await replayCurrent();
    };
    // "your turn": the page stays clickable and the step says when the reader has done it
    if (s.tryIt) {
      shade.classList.add("tryit");
      const box = pop.querySelector(".tour-try");
      const ev = s.tryIt.event || "click";
      const onDo = (e) => {
        if (e.target instanceof Node && pop.contains(e.target)) return;
        if (s.tryIt.sel && !(e.target instanceof Element && e.target.closest(s.tryIt.sel))) return;
        box.classList.add("done");
        box.insertAdjacentHTML("beforeend", ` <b>✓ ${t("tour.tryDone")}</b>`);
        tryOff?.(); tryOff = null;
        tryTimer = setTimeout(() => { tryTimer = null; if (my === seq) place(); }, 50);
      };
      document.addEventListener(ev, onDo, true);
      tryOff = () => document.removeEventListener(ev, onDo, true);
    }
    pop.querySelector('[data-a="next"]').onclick = () => go(1);
    pop.querySelector('[data-a="close"]').onclick = close;
    const b = pop.querySelector('[data-a="back"]'); if (b) b.onclick = () => go(-1);
    pop.style.visibility = "";
    requestAnimationFrame(place);
    clearTimeout(timer);
    if (s.sheet !== undefined || opts.sheet || s.open !== undefined) {
      timer = setTimeout(() => { if (my !== seq) return; const e = s.sel ? visibleEl(s.sel) : null; e?.scrollIntoView({ block: scrollBlock, inline: "nearest" }); place(); }, 260);
    }
    pop.querySelector('[data-a="next"]').focus();
  }

  window.addEventListener("keydown", key);
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, true);
  show();
}

/**
 * Didactic cards and glossary in a step's text (js/i18n.js keeps them as plain markup):
 *   <div class="tc" data-k="ctx|dec|eq|trap|pred|lab|read">…</div>   a card, its heading added here (tc.<k>)
 *   <details class="tc" data-k="pred"><summary>question</summary>answer</details>   a prediction to reveal
 *   <dfn data-g="pfba">pFBA</dfn>   a glossary term (gl.<g>): its definition opens below on click
 */
function enrich(root, onResize) {
  root.querySelectorAll(".tc[data-k]").forEach((c) => {
    if (c.querySelector(":scope > .tc-h, :scope > summary > .tc-h")) return;
    const h = document.createElement("span"); h.className = "tc-h"; h.textContent = t(`tc.${c.dataset.k}`);
    const sum = c.tagName === "DETAILS" ? c.querySelector("summary") : null;
    if (sum) { sum.prepend(h); sum.dataset.reveal = t("tc.reveal"); c.addEventListener("toggle", () => onResize?.()); } else c.prepend(h);
  });
  root.querySelectorAll(".tc-col[data-col]").forEach((el) => {
    const dir = el.dataset.col === "down" ? "down" : "up";
    const pal = loadLook().delta || "default";
    const rgb = (SCALES.delta[pal] || SCALES.delta.default)[dir];
    const nm = (DELTA_COL_NAMES[pal] || DELTA_COL_NAMES.default)[dir];
    el.textContent = "";
    const dot = document.createElement("i");
    dot.className = "tc-dot";
    dot.style.background = `rgb(${rgb.join(",")})`;
    el.append(dot, document.createTextNode(t("col." + nm)));
  });
  root.querySelectorAll("dfn[data-g]").forEach((d) => {
    const g = d.dataset.g, key = `gl.${g}`, txt = t(key);
    if (txt === key) return;
    d.tabIndex = 0; d.setAttribute("role", "button"); d.setAttribute("aria-expanded", "false"); d.title = t("gl.hint");
    const toggle = () => {
      const block = d.closest("p, li, .tc, div") || d.parentElement;
      const inLi = block.tagName === "LI";
      let open = null, tail = null;
      if (inLi) {
        open = [...block.children].find((x) => x.classList.contains("gl-box") && x.dataset.g === g) || null;
      } else {
        for (let n = block.nextElementSibling; n?.classList.contains("gl-box"); n = n.nextElementSibling) {
          tail = n;
          if (n.dataset.g === g) open = n;
        }
      }
      const setExp = (v) => block.querySelectorAll(`dfn[data-g="${CSS.escape(g)}"]`).forEach((x) => x.setAttribute("aria-expanded", String(v)));
      if (open) { open.remove(); setExp(false); onResize?.(); return; }
      const box = document.createElement("div"); box.className = "gl-box"; box.dataset.g = g;
      const b = document.createElement("b"); b.textContent = d.textContent + ": ";
      box.append(b, document.createTextNode(txt));
      if (inLi) block.appendChild(box);
      else (tail || block).after(box);
      setExp(true);
      onResize?.();
    };
    d.onclick = toggle;
    d.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); toggle(); } };
  });
}

function visibleEl(sel) {
  for (const part of String(sel).split(",")) {
    const q = part.trim();
    if (!q) continue;
    for (const el of document.querySelectorAll(q)) {
      const cs = getComputedStyle(el);
      if (!el.hidden && cs.visibility !== "hidden" && cs.visibility !== "collapse" && el.getClientRects().length && (el.offsetParent !== null || cs.position === "fixed")) return el;
    }
  }
  return null;
}

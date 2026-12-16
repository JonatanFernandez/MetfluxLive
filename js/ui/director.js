// The walkthrough's hand on the mouse.
//
// A worked example changes the screen between two steps: it switches a tab, opens a pathway, picks a reaction,
// moves the time slider… Done instantly, the reader sees one screen replaced by another and cannot tell what
// was done or where. The director shows it being done: a pointer travels to the control a user would use,
// clicks it (a ring where it clicks, a caption saying what), and only then does the change happen. The map's
// camera glides into a pathway instead of jumping, the time slider is dragged frame by frame, and while
// something computes the reader is told so, with the application's own progress.
//
// It only shows; it never decides. The step handler (app.js, demoApi().onStep) makes every change through the
// application's own functions, and calls cue() before each one. Going back through the steps, or with the
// animations turned off (or prefers-reduced-motion), cue() returns at once and nothing else changes.

const CSS = `
.dir-cursor { position: fixed; left: 0; top: 0; z-index: 2147483000; pointer-events: none; width: 32px; height: 32px;
  transform: translate(-100px, -100px); opacity: 0; transition: opacity .2s; filter: drop-shadow(0 2px 4px rgba(0,0,0,.55)); }
.dir-cursor.on { opacity: 1; }
.dir-cursor svg { position: relative; display: block; }
.dir-cursor::before { content: ""; position: absolute; left: -15px; top: -15px; width: 34px; height: 34px; border-radius: 50%;
  background: var(--accent); opacity: .35; animation: dir-halo 1.1s ease-in-out infinite; }
@keyframes dir-halo { 0%, 100% { transform: scale(.75); opacity: .4; } 50% { transform: scale(1.15); opacity: .18; } }
.dir-cap { position: fixed; z-index: 2147483000; pointer-events: none; max-width: 260px; padding: 3px 8px; border-radius: 6px;
  background: var(--accent); color: var(--accent-fg, #080d1a); font: 600 13px/1.35 system-ui, sans-serif; opacity: 0;
  transition: opacity .18s; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dir-cap.on { opacity: .96; }
.dir-ring { position: fixed; z-index: 2147482999; pointer-events: none; width: 46px; height: 46px; margin: -23px 0 0 -23px;
  border: 3px solid var(--accent); border-radius: 50%; animation: dir-ring .7s ease-out forwards; }
@keyframes dir-ring { from { transform: scale(.2); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
.dir-busy { position: fixed; z-index: 2147482998; left: 50%; top: 18px; transform: translateX(-50%); display: flex; gap: 10px; align-items: center;
  max-width: min(560px, calc(100vw - 24px)); padding: 8px 14px; border-radius: 999px; background: var(--panel); color: var(--text);
  border: 1px solid var(--accent); box-shadow: 0 8px 24px rgba(0,0,0,.35); font-size: 13px; pointer-events: none; transition: top .2s; }
.dir-busy.under-narr { top: 88px; }
.dir-narr { position: fixed; z-index: 2147482997; left: 50%; top: 12px; transform: translateX(-50%);
  max-width: min(760px, calc(100vw - 24px)); padding: 8px 14px; border-radius: 10px; background: var(--panel); color: var(--text);
  border: 1px solid var(--accent); box-shadow: 0 8px 24px rgba(0,0,0,.35); font-size: 12.5px; pointer-events: none; }
.dir-narr-t { font-weight: 600; color: var(--accent); margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dir-narr-list { display: flex; flex-wrap: wrap; gap: 4px 8px; list-style: none; margin: 0; padding: 0; }
.dir-narr-list li { padding: 1px 7px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); font-size: 11.5px; transition: all .18s; }
.dir-narr-list li.active { border-color: var(--accent); color: var(--text); background: color-mix(in srgb, var(--accent) 16%, transparent); font-weight: 600; }
.dir-narr-list li.done { border-color: var(--good, #3bb273); color: var(--good, #3bb273); }
.dir-busy .spin { width: 14px; height: 14px; flex: none; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--accent); animation: dir-spin .8s linear infinite; }
.dir-busy .txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@keyframes dir-spin { to { transform: rotate(360deg); } }
.dir-hl { outline: 2px solid var(--accent) !important; outline-offset: 2px; transition: outline-color .3s; }
@media (prefers-reduced-motion: reduce) { .dir-ring, .dir-busy .spin, .dir-cursor::before { animation: none; } }
`;

const ARROW = `<svg width="32" height="32" viewBox="0 0 22 22" aria-hidden="true"><path d="M3 2 L3 18 L7.4 13.9 L10.3 20.2 L13 19 L10.2 12.8 L16.2 12.6 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

const frameWait = () => new Promise((r) => requestAnimationFrame(() => r()));

export function createDirector() {
  let styled = false, cur = null, cap = null, busyEl = null, narrEl = null, narrItems = [], narrIdx = -1, pos = null, busyObs = null, busyDepth = 0;
  let live = false; // true only while a step is being entered forwards
  let gen = 0;
  const waiters = new Set();
  const flushWaiters = () => { for (const fn of waiters) fn(); waiters.clear(); };
  const wait = (ms) => new Promise((r) => {
    let done = false;
    const fin = () => { if (done) return; done = true; clearTimeout(id); waiters.delete(fin); r(); };
    const id = setTimeout(fin, ms);
    waiters.add(fin);
  });
  const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let on = true;
  // tourMotion2: the old key held "off" for readers who took the old ⏸ icon for "playing"; everyone starts on again
  try { on = localStorage.getItem("metflux.tourMotion2") !== "off"; } catch { /* storage unavailable */ }

  function style() {
    if (styled) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); styled = true;
  }
  function ensure() {
    style();
    if (!cur) { cur = document.createElement("div"); cur.className = "dir-cursor"; cur.innerHTML = ARROW; document.body.appendChild(cur); }
    if (!cap) { cap = document.createElement("div"); cap.className = "dir-cap"; document.body.appendChild(cap); }
    // a modal dialog lives in the top layer: anything outside it is drawn underneath
    const host = modalHost();
    if (cur.parentElement !== host) host.appendChild(cur);
    if (cap.parentElement !== host) host.appendChild(cap);
    if (narrEl && narrEl.parentElement !== host) host.appendChild(narrEl);
  }

  function advanceNarr() {
    if (!narrEl || !narrItems.length) return;
    if (narrIdx >= 0 && narrItems[narrIdx]) {
      narrItems[narrIdx].classList.remove("active");
      narrItems[narrIdx].classList.add("done");
    }
    if (narrIdx + 1 < narrItems.length) {
      narrIdx++;
      narrItems[narrIdx].classList.add("active");
    }
  }

  const active = () => live && on && !reduced();
  const ok = (g) => g === gen && active();
  // what the director did or skipped, newest last: type __metfluxDirector.log in the console to read it
  const log = [];
  const note = (what, detail = "") => {
    log.push(`${new Date().toISOString().slice(11, 23)} ${what}${detail ? " · " + detail : ""}`);
    if (log.length > 80) log.shift();
  };
  const inactive = (what) => { note(what, `skipped: live=${live} on=${on} reducedMotion=${reduced()}`); return false; };

  /** Centre of a target: selector, element, map node {x,y} or a function returning one of them. */
  function pointOf(target) {
    if (typeof target === "function") target = target();
    if (!target) return null;
    if (typeof target.x === "number" && typeof target.y === "number" && !(target instanceof Element)) return target;
    const el = typeof target === "string" ? visible(target) : target;
    if (!el) return null;
    const scroller = el.closest("#left, #details, .dlg-body, dialog, .rr-tbl");
    if (scroller) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    return { x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2, el };
  }

  async function moveTo(p, g) {
    if (!ok(g)) return false;
    ensure();
    const start = pos || { x: window.innerWidth / 2, y: window.innerHeight - 40 };
    const d = Math.hypot(p.x - start.x, p.y - start.y), ms = Math.round(Math.min(1100, Math.max(450, d * 1.1)));
    cur.style.transition = "none";
    cur.style.transform = `translate(${start.x - 3}px, ${start.y - 2}px)`;
    cur.classList.add("on");
    void cur.getBoundingClientRect(); // commit the start position, or the browser may jump straight to the end
    await frameWait();
    if (!ok(g)) return false;
    cur.style.transition = `transform ${ms}ms cubic-bezier(.45,.05,.25,1), opacity .2s`;
    cur.style.transform = `translate(${p.x - 3}px, ${p.y - 2}px)`;
    pos = { x: p.x, y: p.y };
    await wait(ms + 30);
    return ok(g);
  }

  function ring(p, delay = 0) {
    ensure();
    const r = document.createElement("div"); r.className = "dir-ring";
    r.style.left = `${p.x}px`; r.style.top = `${p.y}px`; r.style.animationDelay = `${delay}ms`;
    cur.parentElement.appendChild(r);
    setTimeout(() => r.remove(), 700 + delay);
  }

  function caption(text, p) {
    ensure();
    if (!text) { cap.classList.remove("on"); return; }
    cap.textContent = text;
    const w = Math.min(260, cap.offsetWidth || 160);
    const x = Math.min(window.innerWidth - w - 8, p.x + 18), y = Math.min(window.innerHeight - 30, p.y + 18);
    cap.style.left = `${Math.max(8, x)}px`; cap.style.top = `${Math.max(8, y)}px`;
    cap.classList.add("on");
  }

  return {
    get on() { return on; },
    set on(v) { on = !!v; try { localStorage.setItem("metflux.tourMotion2", on ? "on" : "off"); } catch { /* ignore */ } },
    /** Steps entered forwards are acted out; going back (or jumping) just shows the result. */
    begin(forwards) { gen++; flushWaiters(); live = !!forwards; note(forwards ? "step entered forwards" : "step entered without motion"); },
    log,
    end() {
      gen++; flushWaiters(); live = false; caption(""); cur?.classList.remove("on");
      narrEl?.remove(); narrEl = null; narrItems = []; narrIdx = -1;
    },
    get active() { return active(); },

    /** Floating top banner showing the declared goal and live step-by-step UI actions while the director acts. */
    narrate(title, actions = []) {
      narrEl?.remove(); narrEl = null; narrItems = []; narrIdx = -1;
      if (!active() || (!title && !actions.length)) return;
      style();
      narrEl = document.createElement("div");
      narrEl.className = "dir-narr";
      if (title) {
        const hd = document.createElement("div");
        hd.className = "dir-narr-t";
        hd.textContent = title;
        narrEl.appendChild(hd);
      }
      if (actions.length) {
        const ol = document.createElement("ol");
        ol.className = "dir-narr-list";
        actions.forEach((txt, idx) => {
          const li = document.createElement("li");
          li.textContent = `${idx + 1}. ${txt}`;
          ol.appendChild(li);
          narrItems.push(li);
        });
        narrEl.appendChild(ol);
      }
      modalHost().appendChild(narrEl);
    },

    /**
     * Point at a control and click it before the change it stands for.
     * @param target selector | element | {x,y} | () => one of them
     * @param opts.label caption next to the pointer   opts.double double click   opts.hold ms to linger after
     */
    async cue(target, { label = "", double = false, hold = 450 } = {}) {
      if (!active()) return inactive(`cue ${label}`);
      advanceNarr();
      const g = gen;
      const p = pointOf(target);
      if (!p) { note(`cue ${label}`, `no visible target: ${typeof target === "string" ? target : typeof target}`); return false; }
      note(`cue ${label}`, `at ${Math.round(p.x)},${Math.round(p.y)} in ${cur?.parentElement?.id || cur?.parentElement?.tagName || "(new)"}`);
      if (!(await moveTo(p, g))) return false;
      caption(label, p);
      if (p.el) p.el.classList.add("dir-hl");
      ring(p); if (double) ring(p, 200);
      await wait(double ? 520 : 380);
      if (!ok(g)) { p.el?.classList.remove("dir-hl"); return false; }
      if (p.el) setTimeout(() => p.el.classList.remove("dir-hl"), 450);
      await wait(hold);
      return ok(g);
    },

    /** Point without clicking (e.g. "look here"). */
    async point(target, { label = "", hold = 700 } = {}) {
      if (!active()) return inactive(`point ${label}`);
      const g = gen;
      const p = pointOf(target);
      if (!p) { note(`point ${label}`, "no visible target"); return false; }
      if (!(await moveTo(p, g))) return false;
      caption(label, p);
      await wait(hold);
      return ok(g);
    },

    /** Drag a range input from its value to `to`, calling onValue(v) on the way (the app follows each frame). */
    async drag(input, to, onValue, { label = "", ms = 900 } = {}) {
      const el = typeof input === "string" ? visible(input) : input;
      if (!el) { onValue(to); return; }
      const min = el.min !== "" && Number.isFinite(+el.min) ? +el.min : 0;
      const max = el.max !== "" && Number.isFinite(+el.max) ? +el.max : 100;
      const from = +el.value;
      if (!active() || from === to) { onValue(to); return; }
      advanceNarr();
      const g = gen;
      const r = el.getBoundingClientRect();
      const xOf = (v) => r.left + 8 + (r.width - 16) * ((v - min) / Math.max(1e-9, max - min));
      const y = r.top + r.height / 2;
      if (!(await moveTo({ x: xOf(from), y }, g))) return;
      caption(label, { x: xOf(from), y });
      ring({ x: xOf(from), y });
      await wait(160);
      if (!ok(g)) return;
      const n = Math.abs(to - from), step = Math.sign(to - from);
      const per = Math.max(25, Math.min(120, ms / Math.max(1, n)));
      cur.style.transition = `transform ${per}ms linear, opacity .2s`;
      let lastApplied = from;
      for (let v = from + step; step > 0 ? v <= to : v >= to; v += step) {
        if (!ok(g)) return;
        cur.style.transform = `translate(${xOf(v) - 3}px, ${y - 2}px)`;
        pos = { x: xOf(v), y };
        onValue(v);
        lastApplied = v;
        await wait(per);
      }
      if (!ok(g)) return;
      if (lastApplied !== to) onValue(to);
      await wait(200);
    },

    /** Type text into an input, letter by letter (the input event fires at the end). */
    async type(input, text, { label = "" } = {}) {
      const el = typeof input === "string" ? visible(input) : input;
      if (!el) return;
      if (!active()) { el.value = text; el.dispatchEvent(new Event("input", { bubbles: true })); return; }
      advanceNarr();
      const g = gen;
      const p = pointOf(el);
      if (p) { if (!(await moveTo(p, g))) return; caption(label, p); ring(p); }
      el.focus(); el.value = "";
      for (const ch of text) {
        if (!ok(g)) return;
        el.value += ch; el.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(45);
      }
      if (ok(g)) await wait(250);
    },

    async pause(ms) { const g = gen; if (ok(g)) await wait(ms); },

    /** "Computing…" with the application's own status line, for as long as `work` runs (after a short grace). */
    async busy(work, text = "") {
      style();
      busyDepth++;
      let shown = false;
      const show = () => {
        shown = true;
        busyEl = busyEl || Object.assign(document.createElement("div"), { className: "dir-busy tour-busy" });
        busyEl.innerHTML = `<span class="spin"></span><span class="txt"></span>`;
        const host = modalHost();
        if (busyEl.parentElement !== host) host.appendChild(busyEl);
        const st = document.getElementById("status");
        const upd = () => {
          const h = modalHost();
          if (busyEl.parentElement !== h) h.appendChild(busyEl);
          busyEl.classList.toggle("under-narr", !!narrEl?.isConnected);
          const tEl = busyEl.querySelector(".txt");
          if (tEl) tEl.textContent = text || st?.textContent || "…";
        };
        upd();
        busyObs?.disconnect(); busyObs = null;
        if (st && !text) { busyObs = new MutationObserver(upd); busyObs.observe(st, { childList: true, characterData: true, subtree: true }); }
      };
      const timer = setTimeout(show, 350);
      try { return await work(); } finally {
        clearTimeout(timer);
        busyDepth = Math.max(0, busyDepth - 1);
        if (busyDepth === 0) { busyObs?.disconnect(); busyObs = null; if (shown || busyEl?.parentElement) busyEl?.remove(); }
      }
    },
  };
}

/** The open modal dialog (top layer), or the page. A dialog opened with show() is not in the top layer. */
function modalHost() {
  let top = null;
  for (const d of document.querySelectorAll("dialog[open]")) {
    try { if (d.matches(":modal")) top = d; } catch { top = d; }
  }
  return top || document.body;
}

function visible(sel) {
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

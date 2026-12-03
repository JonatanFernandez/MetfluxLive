// Zero-dependency Canvas2D -> publication-ready vector SVG recorder for MapView.
// Captures every path, organelle outline, curved flow arc, radial glow and text label
// directly from MapView.renderTo(ctx) so exported SVG figures stay 100 % faithful to
// every view (cell, cascade, pathway, membrane, OxPhos, regulon) and remain editable
// in Illustrator, Inkscape, Affinity or PowerPoint.

const N = (x) => (Number.isFinite(x) ? +x.toFixed(2) : 0);
const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

class SvgRadialGradient {
  constructor(id, x0, y0, r0, x1, y1, r1) {
    this.id = id;
    this.x0 = x0; this.y0 = y0; this.r0 = r0;
    this.x1 = x1; this.y1 = y1; this.r1 = r1;
    this.stops = [];
  }
  addColorStop(offset, color) { this.stops.push([offset, color]); }
  toDef() {
    const stops = this.stops.map(([o, c]) => `<stop offset="${N(o * 100)}%" stop-color="${xmlEsc(c)}"/>`).join("");
    return `<radialGradient id="${this.id}" gradientUnits="userSpaceOnUse" cx="${N(this.x1)}" cy="${N(this.y1)}" r="${N(Math.max(0.01, this.r1))}" fx="${N(this.x0)}" fy="${N(this.y0)}">${stops}</radialGradient>`;
  }
}

/** Minimal CanvasRenderingContext2D implementation that records crisp vector SVG elements. */
export class Canvas2Svg {
  constructor(width, height, { measureCtx = null } = {}) {
    this.width = width;
    this.height = height;
    this._measureCtx = measureCtx;
    this._defs = [];
    this._els = [];
    this._path = [];
    this._gradSeq = 0;
    this._stack = [];
    this._state = {
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      lineCap: "butt",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      font: "12px Inter, system-ui, sans-serif",
      textAlign: "left",
      textBaseline: "alphabetic",
      letterSpacing: "",
      dash: [],
      transforms: [],
    };
  }

  get fillStyle() { return this._state.fillStyle; }
  set fillStyle(v) { this._state.fillStyle = v; }
  get strokeStyle() { return this._state.strokeStyle; }
  set strokeStyle(v) { this._state.strokeStyle = v; }
  get lineWidth() { return this._state.lineWidth; }
  set lineWidth(v) { this._state.lineWidth = v; }
  get lineCap() { return this._state.lineCap; }
  set lineCap(v) { this._state.lineCap = v; }
  get globalAlpha() { return this._state.globalAlpha; }
  set globalAlpha(v) { this._state.globalAlpha = v; }
  get globalCompositeOperation() { return this._state.globalCompositeOperation; }
  set globalCompositeOperation(v) { this._state.globalCompositeOperation = v; }
  get font() { return this._state.font; }
  set font(v) { this._state.font = v; }
  get textAlign() { return this._state.textAlign; }
  set textAlign(v) { this._state.textAlign = v; }
  get textBaseline() { return this._state.textBaseline; }
  set textBaseline(v) { this._state.textBaseline = v; }
  get letterSpacing() { return this._state.letterSpacing; }
  set letterSpacing(v) { this._state.letterSpacing = v; }

  save() {
    this._stack.push({
      ...this._state,
      dash: this._state.dash.slice(),
      transforms: this._state.transforms.slice(),
    });
  }
  restore() {
    if (this._stack.length) this._state = this._stack.pop();
  }
  setTransform() { /* root viewport already matches CSS pixels */ }
  clearRect() { /* handled by SVG background */ }
  translate(x, y) { this._state.transforms.push(`translate(${N(x)},${N(y)})`); }
  rotate(a) { this._state.transforms.push(`rotate(${N((a * 180) / Math.PI)})`); }
  scale(x, y = x) { this._state.transforms.push(`scale(${N(x)},${N(y)})`); }
  setLineDash(arr) { this._state.dash = Array.isArray(arr) ? arr.slice() : []; }

  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    const g = new SvgRadialGradient(`mfl_g${++this._gradSeq}`, x0, y0, r0, x1, y1, r1);
    this._defs.push(g);
    return g;
  }

  measureText(txt) {
    if (this._measureCtx) {
      this._measureCtx.font = this._state.font;
      return this._measureCtx.measureText(txt);
    }
    const m = /(\d+(?:\.\d+)?)px/.exec(this._state.font);
    const sz = m ? parseFloat(m[1]) : 12;
    return { width: String(txt).length * sz * 0.56 };
  }

  beginPath() { this._path = []; }
  moveTo(x, y) { this._path.push(`M${N(x)} ${N(y)}`); }
  lineTo(x, y) { this._path.push(`L${N(x)} ${N(y)}`); }
  quadraticCurveTo(cx, cy, x, y) { this._path.push(`Q${N(cx)} ${N(cy)} ${N(x)} ${N(y)}`); }
  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) { this._path.push(`C${N(c1x)} ${N(c1y)} ${N(c2x)} ${N(c2y)} ${N(x)} ${N(y)}`); }
  closePath() { this._path.push("Z"); }
  rect(x, y, w, h) {
    this._path.push(`M${N(x)} ${N(y)}h${N(w)}v${N(h)}h${N(-w)}Z`);
  }
  arc(cx, cy, r, a0, a1, ccw = false) {
    this.ellipse(cx, cy, r, r, 0, a0, a1, ccw);
  }
  ellipse(cx, cy, rx, ry, rot = 0, a0 = 0, a1 = 2 * Math.PI, ccw = false) {
    if (rx <= 0 || ry <= 0) return;
    const sweep = ccw ? (a0 - a1) : (a1 - a0);
    const rotDeg = (rot * 180) / Math.PI;
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    const pt = (a) => {
      const lx = rx * Math.cos(a), ly = ry * Math.sin(a);
      return [cx + lx * cosR - ly * sinR, cy + lx * sinR + ly * cosR];
    };
    if (Math.abs(sweep) >= 2 * Math.PI - 0.01) {
      const [x0, y0] = pt(a0), [x1, y1] = pt(a0 + Math.PI);
      this._path.push(`M${N(x0)} ${N(y0)}A${N(rx)} ${N(ry)} ${N(rotDeg)} 1 ${ccw ? 0 : 1} ${N(x1)} ${N(y1)}A${N(rx)} ${N(ry)} ${N(rotDeg)} 1 ${ccw ? 0 : 1} ${N(x0)} ${N(y0)}Z`);
    } else {
      const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
      const large = Math.abs(sweep) > Math.PI ? 1 : 0;
      const prefix = this._path.length ? "L" : "M";
      this._path.push(`${prefix}${N(x0)} ${N(y0)}A${N(rx)} ${N(ry)} ${N(rotDeg)} ${large} ${ccw ? 0 : 1} ${N(x1)} ${N(y1)}`);
    }
  }

  _paint(v) {
    if (v instanceof SvgRadialGradient) return `url(#${v.id})`;
    return xmlEsc(v || "none");
  }
  _xform() {
    return this._state.transforms.length ? ` transform="${this._state.transforms.join(" ")}"` : "";
  }
  _alpha() {
    return this._state.globalAlpha < 0.999 ? ` opacity="${N(this._state.globalAlpha)}"` : "";
  }

  fill(rule) {
    if (!this._path.length) return;
    const fr = rule === "evenodd" ? ` fill-rule="evenodd"` : "";
    this._els.push(`<path d="${this._path.join(" ")}" fill="${this._paint(this._state.fillStyle)}" stroke="none"${fr}${this._alpha()}${this._xform()}/>`);
  }
  stroke() {
    if (!this._path.length) return;
    const dash = this._state.dash.length ? ` stroke-dasharray="${this._state.dash.map(N).join(",")}"` : "";
    const cap = this._state.lineCap && this._state.lineCap !== "butt" ? ` stroke-linecap="${this._state.lineCap}"` : "";
    this._els.push(`<path d="${this._path.join(" ")}" fill="none" stroke="${this._paint(this._state.strokeStyle)}" stroke-width="${N(this._state.lineWidth)}"${cap}${dash}${this._alpha()}${this._xform()}/>`);
  }
  fillRect(x, y, w, h) {
    this._els.push(`<rect x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}" fill="${this._paint(this._state.fillStyle)}"${this._alpha()}${this._xform()}/>`);
  }
  strokeRect(x, y, w, h) {
    this._els.push(`<rect x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}" fill="none" stroke="${this._paint(this._state.strokeStyle)}" stroke-width="${N(this._state.lineWidth)}"${this._alpha()}${this._xform()}/>`);
  }

  _textAttrs(x, y) {
    const f = this._state.font || "12px Inter, system-ui, sans-serif";
    const bold = /\bbold\b|\b[6-9]00\b/i.test(f) ? ` font-weight="600"` : "";
    const szM = /(\d+(?:\.\d+)?)px/.exec(f);
    const sz = szM ? parseFloat(szM[1]) : 12;
    const anchor = this._state.textAlign === "center" ? "middle" : this._state.textAlign === "right" ? "end" : "start";
    const dy = this._state.textBaseline === "middle" ? sz * 0.35 : this._state.textBaseline === "top" ? sz * 0.85 : this._state.textBaseline === "bottom" ? -sz * 0.15 : 0;
    const ls = this._state.letterSpacing ? ` letter-spacing="${xmlEsc(this._state.letterSpacing)}"` : "";
    return `x="${N(x)}" y="${N(y + dy)}" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="${N(sz)}"${bold} text-anchor="${anchor}"${ls}${this._alpha()}${this._xform()}`;
  }
  fillText(txt, x, y) {
    if (!txt) return;
    this._els.push(`<text ${this._textAttrs(x, y)} fill="${this._paint(this._state.fillStyle)}">${xmlEsc(txt)}</text>`);
  }
  strokeText(txt, x, y) {
    if (!txt) return;
    this._els.push(`<text ${this._textAttrs(x, y)} fill="none" stroke="${this._paint(this._state.strokeStyle)}" stroke-width="${N(this._state.lineWidth)}" stroke-linejoin="round">${xmlEsc(txt)}</text>`);
  }

  toSvg({ background = "#0b1020", title = "", caption = "", textColor = "#e6edf7", mutedColor = "#8b9bb4" } = {}) {
    const padFooter = caption || title ? 36 : 0;
    const H = this.height + padFooter;
    const defs = this._defs.length ? `<defs>${this._defs.map((g) => g.toDef()).join("")}</defs>` : "";
    const bg = `<rect width="${N(this.width)}" height="${N(H)}" fill="${xmlEsc(background)}"/>`;
    let footer = "";
    if (padFooter) {
      const y = this.height + 22;
      const line = title && caption ? `${title} — ${caption}` : (title || caption);
      footer = `<line x1="16" y1="${N(this.height + 2)}" x2="${N(this.width - 16)}" y2="${N(this.height + 2)}" stroke="${xmlEsc(mutedColor)}" stroke-opacity="0.25" stroke-width="1"/>`
        + `<text x="16" y="${N(y)}" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="11.5" fill="${xmlEsc(mutedColor)}">${xmlEsc(line)}</text>`
        + `<text x="${N(this.width - 16)}" y="${N(y)}" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="10.5" text-anchor="end" fill="${xmlEsc(mutedColor)}" opacity="0.8">MetfluxLive</text>`;
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N(this.width)} ${N(H)}" width="${N(this.width)}" height="${N(H)}">${defs}${bg}<g>${this._els.join("")}</g>${footer}</svg>\n`;
  }
}

/** Export the current MapView frame as a clean, publication-ready vector SVG string. */
export function exportMapSvg(map, { title = "", caption = "", light = false } = {}) {
  const w = Math.max(320, map.w || 1000), h = Math.max(240, map.h || 700);
  const svg = new Canvas2Svg(w, h, { measureCtx: map.ctx || null });
  map.renderTo(svg, { staticFigure: true });
  return svg.toSvg({
    background: light ? "#f8fafc" : "#0b1020",
    textColor: light ? "#0f172a" : "#e6edf7",
    mutedColor: light ? "#475569" : "#8b9bb4",
    title,
    caption,
  });
}

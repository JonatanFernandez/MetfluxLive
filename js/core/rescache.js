// Result cache for the solver worker.
//
// Every heavy computation of the application (FBA/pFBA solves, dynamic re-solves, pool predictions, exchange
// fits) is one message to js/core/solver.worker.js, and that message carries the whole problem: bounds,
// objective, sources, penalties… Given the network the worker was initialised with, the answer depends on
// nothing else. So a result can be stored under a hash of (network, message) and served again without
// solving, and it is exact: a different model, a different edit, a different medium or a different bound
// gives a different key and is solved live, as always.
//
// The worked examples ship such a cache (data/demos/cache/<demo>.mfcache, built by tools/build_demo_cache.mjs
// by walking each example in a browser), so that a tutorial whose live computation takes minutes on a
// genome-scale human model opens in seconds. Nothing here changes a number: a hit returns, bit for bit, what
// the solver returned when the cache was recorded.
//
// The cache only ever holds what was loaded from such a file, or what is solved while recording: live results
// are not kept, so memory does not grow with use.

// ------------------------------------------------------------------ hashing ----
// Two independent 32-bit lanes (murmur3 mixing), 64 bits in all: thousands of entries, no realistic collision.
const C1 = 0xcc9e2d51, C2 = 0x1b873593;
class Hasher {
  constructor() { this.a = 0x9747b28c; this.b = 0x2f1b3c4d; this.n = 0; }
  word(k) {
    k = Math.imul(k, C1); k = (k << 15) | (k >>> 17); k = Math.imul(k, C2);
    let a = this.a ^ k; a = (a << 13) | (a >>> 19); this.a = (Math.imul(a, 5) + 0xe6546b64) | 0;
    let b = this.b ^ Math.imul(k, 0x85ebca6b); b = (b << 17) | (b >>> 15); this.b = (Math.imul(b, 9) + 0x7a3d4f21) | 0;
    this.n++;
  }
  digest() {
    const fin = (h, n) => { h ^= n; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0).toString(16).padStart(8, "0"); };
    return fin(this.a, this.n) + fin(this.b ^ this.a, this.n * 31);
  }
}

const f64 = new Float64Array(1), f64w = new Uint32Array(f64.buffer);
const memo = new WeakMap();
// Large objects that never change once built (the network, the thermodynamic table, the pool metadata): hashed
// once per object, by identity.
const MEMO_KEYS = new Set(["net", "meta", "thermo"]);

function feed(h, v, memoize = false) {
  if (v === undefined) { h.word(1); return; }
  if (v === null) { h.word(2); return; }
  switch (typeof v) {
    case "boolean": h.word(v ? 3 : 4); return;
    case "number": h.word(5); f64[0] = v === 0 ? 0 : v; h.word(f64w[0]); h.word(f64w[1]); return; // -0 hashes as +0
    case "string": h.word(6); h.word(v.length); for (let i = 0; i < v.length; i++) h.word(v.charCodeAt(i)); return;
    case "bigint": feed(h, String(v)); return;
    case "object": break;
    default: h.word(7); return;
  }
  if (memoize) {
    let d = memo.get(v);
    if (!d) { const sub = new Hasher(); feed(sub, v); d = sub.digest(); memo.set(v, d); }
    h.word(8); feed(h, d); return;
  }
  if (ArrayBuffer.isView(v)) {
    // -0 and +0 are the same bound (Math.max(lb, -0) gives -0): float arrays with a -0 are hashed as with +0
    if ((v instanceof Float64Array || v instanceof Float32Array) && v.some((x) => x === 0 && 1 / x < 0)) v = v.map((x) => (x === 0 ? 0 : x));
    h.word(9); feed(h, v.constructor.name); h.word(v.length ?? v.byteLength);
    const { buffer, byteOffset, byteLength } = v;
    const nw = byteLength >>> 2;
    if ((byteOffset & 3) === 0) { const w = new Uint32Array(buffer, byteOffset, nw); for (let i = 0; i < nw; i++) h.word(w[i]); }
    else { const u = new Uint8Array(buffer, byteOffset, nw * 4); for (let i = 0; i < u.length; i += 4) h.word(u[i] | (u[i + 1] << 8) | (u[i + 2] << 16) | (u[i + 3] << 24)); }
    const tail = new Uint8Array(buffer, byteOffset + nw * 4, byteLength - nw * 4);
    for (let i = 0; i < tail.length; i++) h.word(tail[i]);
    return;
  }
  if (Array.isArray(v)) { h.word(10); h.word(v.length); for (const x of v) feed(h, x); return; }
  if (v instanceof Map) { h.word(11); h.word(v.size); for (const [k, x] of v) { feed(h, k); feed(h, x); } return; }
  if (v instanceof Set) { h.word(12); h.word(v.size); for (const x of v) feed(h, x); return; }
  h.word(13);
  const keys = Object.keys(v).filter((k) => v[k] !== undefined && typeof v[k] !== "function").sort();
  h.word(keys.length);
  for (const k of keys) { feed(h, k); feed(h, v[k], MEMO_KEYS.has(k)); }
}

/** 64-bit hex hash of any structured value (typed arrays by content, object keys in sorted order). */
export function hashValue(v) { const h = new Hasher(); feed(h, v); return h.digest(); }

/** Hash of a network once per object (the Simulator keeps it to key its messages). */
export function hashNetwork(net) { const h = new Hasher(); feed(h, net, true); return h.digest(); }

// ------------------------------------------------------------------- codec ----
// JSON with typed arrays as base64 (dense, or index+value when mostly zero), Maps and Sets tagged, and
// non-finite numbers kept: JSON alone would turn Infinity into null and change a bound.
const TA = { Float64Array, Float32Array, Int32Array, Uint32Array, Int16Array, Uint16Array, Int8Array, Uint8Array, Uint8ClampedArray };

function b64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s) {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
const bytesOf = (ta) => new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength);

function enc(v) {
  if (v === null || v === undefined) return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : { $n: String(v) };
  if (typeof v !== "object") return v;
  if (ArrayBuffer.isView(v)) {
    const C = v.constructor.name;
    let nz = 0;
    for (let i = 0; i < v.length; i++) if (v[i] !== 0 || Object.is(v[i], -0)) nz++;
    if (nz * 3 < v.length) {
      const idx = new Uint32Array(nz), val = new TA[C](nz);
      for (let i = 0, k = 0; i < v.length; i++) if (v[i] !== 0 || Object.is(v[i], -0)) { idx[k] = i; val[k++] = v[i]; }
      return { $t: C, n: v.length, i: b64(bytesOf(idx)), x: b64(bytesOf(val)) };
    }
    return { $t: C, d: b64(bytesOf(v)) };
  }
  if (Array.isArray(v)) return v.map(enc);
  if (v instanceof Map) return { $m: [...v].map(([k, x]) => [enc(k), enc(x)]) };
  if (v instanceof Set) return { $s: [...v].map(enc) };
  const o = {};
  for (const k of Object.keys(v)) if (v[k] !== undefined && typeof v[k] !== "function") o[k] = enc(v[k]);
  return o;
}

function dec(v) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(dec);
  if (v.$n !== undefined) return Number(v.$n);
  if (v.$t) {
    const C = TA[v.$t];
    const copy = (u) => { const buf = new ArrayBuffer(u.length); new Uint8Array(buf).set(u); return buf; };
    if (v.d !== undefined) return new C(copy(unb64(v.d)));
    const out = new C(v.n), idx = new Uint32Array(copy(unb64(v.i))), val = new C(copy(unb64(v.x)));
    for (let k = 0; k < idx.length; k++) out[idx[k]] = val[k];
    return out;
  }
  if (v.$m) return new Map(v.$m.map(([k, x]) => [dec(k), dec(x)]));
  if (v.$s) return new Set(v.$s.map(dec));
  const o = {};
  for (const k of Object.keys(v)) o[k] = dec(v[k]);
  return o;
}

// ------------------------------------------------------------------- store ----
export const CACHE_FORMAT = "metfluxlive-result-cache";
export const CACHE_VERSION = 1;

const clone = (x) => (typeof structuredClone === "function" ? structuredClone(x) : dec(enc(x)));

export const RESULTS = {
  entries: new Map(),   // key -> decoded result (never handed out: callers get a copy and may change it)
  recording: false,
  stats: { hits: 0, misses: 0 },
  source: null,

  key(netKey, msg) { return hashValue([CACHE_VERSION, netKey, msg.type, msg.params]); },

  log: null,             // an array to see every lookup (diagnostics: tools/build_demo_cache.mjs --why)

  get(key, msg) {
    const v = this.entries.get(key);
    this.log?.push({ key, type: msg?.type, hit: v !== undefined, at: performance.now() });
    if (v === undefined) { this.stats.misses++; return undefined; }
    this.stats.hits++;
    return clone(v);
  },

  put(key, res) { if (this.recording) this.entries.set(key, clone(res)); },

  clear() { this.entries.clear(); this.stats = { hits: 0, misses: 0 }; this.source = null; },

  /** Start recording: what is solved from now on is kept, to be written out by dump(). */
  record() { this.clear(); this.recording = true; },

  dump(meta = {}) {
    return JSON.stringify({ format: CACHE_FORMAT, version: CACHE_VERSION, ...meta, entries: [...this.entries].map(([k, v]) => [k, enc(v)]) });
  },

  /**
   * Replace the cache with the content of a file (gzip or plain JSON). Returns the number of entries, 0 if none.
   * A missing, truncated or corrupt file leaves the cache empty and returns 0 (the example is then solved live):
   * entries are decoded into a new map and installed only once all of them decoded.
   */
  async load(url) {
    this.clear();
    try {
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) return 0;
      let bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
        if (typeof DecompressionStream !== "function") return 0;
        bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
      }
      const o = JSON.parse(new TextDecoder().decode(bytes));
      if (o?.format !== CACHE_FORMAT || o.version !== CACHE_VERSION || !Array.isArray(o.entries)) return 0;
      const entries = new Map();
      for (const [k, v] of o.entries) entries.set(k, dec(v));
      this.entries = entries;
      this.source = url;
      return entries.size;
    } catch {
      this.clear();
      return 0;
    }
  },
};

export const _codec = { enc, dec }; // for the tests

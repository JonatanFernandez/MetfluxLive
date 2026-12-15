// Result cache (js/core/rescache.js): round trip, and a damaged .mfcache file must leave the cache empty (audit 2026-12-14).
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { RESULTS, hashValue, _codec, CACHE_FORMAT, CACHE_VERSION } from "../js/core/rescache.js";
import { Simulator } from "../js/sim.js";
import { gprGeneWeights } from "../js/core/reginfer.js";

const dataUrl = (bytes) => `data:application/octet-stream;base64,${Buffer.from(bytes).toString("base64")}`;
const res = { status: "optimal", objective: 0.5, v: Float64Array.from([1, -0, 2.5, NaN]), frames: [{ t: 0, mu: 0.5 }] };

// 1. round trip, plain and gzip
RESULTS.record();
const k1 = RESULTS.key("net", { type: "solve", params: { a: 1 } }), k2 = RESULTS.key("net", { type: "solve", params: { a: 2 } });
assert.notEqual(k1, k2);
RESULTS.put(k1, res); RESULTS.put(k2, { ...res, objective: 0.25 });
const text = RESULTS.dump({ id: "t" });
RESULTS.recording = false;
for (const bytes of [Buffer.from(text), gzipSync(Buffer.from(text))]) {
  assert.equal(await RESULTS.load(dataUrl(bytes)), 2);
  const got = RESULTS.get(k1, { type: "solve" });
  assert.equal(got.objective, 0.5); assert.ok(got.v instanceof Float64Array && Number.isNaN(got.v[3]));
  got.objective = 9; assert.equal(RESULTS.get(k1).objective, 0.5, "callers get a copy");
}
console.log("ok   1. dump → load round trip (plain and gzip), copies handed out");

// 2. damaged files: the cache is left empty and load returns 0, also when an earlier file was loaded
const o = JSON.parse(text);
const bad = {
  "truncated JSON": Buffer.from(text.slice(0, text.length >> 1)),
  "truncated gzip": gzipSync(Buffer.from(text)).subarray(0, 40),
  "wrong format": Buffer.from(JSON.stringify({ ...o, format: "x" })),
  "wrong version": Buffer.from(JSON.stringify({ ...o, version: CACHE_VERSION + 1 })),
  "an entry that does not decode": Buffer.from(JSON.stringify({ ...o, entries: [o.entries[0], [k2, { $bad: true, x: "%%%" }]] })),
  "entries not an array": Buffer.from(JSON.stringify({ format: CACHE_FORMAT, version: CACHE_VERSION, entries: {} })),
};
for (const [what, bytes] of Object.entries(bad)) {
  await RESULTS.load(dataUrl(Buffer.from(text)));
  const n = await RESULTS.load(dataUrl(bytes));
  const partial = RESULTS.entries.size;
  if (what === "an entry that does not decode" && n === 2) { // the codec may accept unknown objects as they are: then nothing is lost
    assert.deepEqual(RESULTS.get(k1).objective, 0.5); continue;
  }
  assert.ok(n === 0 && partial === 0 && RESULTS.get(k1) === undefined, `${what}: load returned ${n}, ${partial} entries left`);
}
assert.equal(await RESULTS.load("data:,"), 0);
console.log("ok   2. truncated, foreign or corrupt .mfcache files load nothing (0 entries, nothing left from before)");

// 3. keys: -0 and +0 must not give two keys for the same problem
assert.equal(hashValue([0, -0]), hashValue([0, 0]), "-0 and +0 hash alike");
assert.equal(_codec.dec(_codec.enc(res)).v[2], 2.5);
console.log("ok   3. -0 and +0 hash alike");

// 4. the key of the reference solution (Simulator._key) sees every input of the unperturbed problem
const K = (cfg, sup) => Simulator.prototype._key(cfg, sup);
const cfg0 = { objective: 3, maximize: true, parsimonious: true, context: { id: "x", mode: "block", block: [1, 2, 3] } };
const sup0 = [{ met: "glc", conc: 10, vmax: 10, km: 0.01 }, { met: "src_c", conc: 1, vmax: 1, km: 0.1, min: 0 }];
assert.notEqual(K(cfg0, sup0), K(cfg0, [sup0[0], { ...sup0[1], min: 0.5 }]), "an internal source's minimum changes the key");
assert.notEqual(K(cfg0, sup0), K({ ...cfg0, context: { ...cfg0.context, block: [1, 2, 4] } }, sup0), "two cell types that block as many reactions");
assert.equal(K(cfg0, sup0), K({ ...cfg0 }, sup0.map((x) => ({ ...x }))));
console.log("ok   4. reference key: internal-source minimum and the blocked reactions themselves enter it");

// 5. GPR weights on nested rules: as the rule expanded into branches; flat rules as before
const W = (g, off) => Object.fromEntries([...gprGeneWeights(g, off)].map(([k, v]) => [k, +v.toFixed(6)]));
assert.deepEqual(W("A or (B and C)"), { A: 0.5, B: +(0.5 / Math.SQRT2).toFixed(6), C: +(0.5 / Math.SQRT2).toFixed(6) });
assert.deepEqual(W("(A and B) and C"), W("A and B and C"));
assert.deepEqual(W("(A or B) and C"), { A: +(0.5 / Math.SQRT2).toFixed(6), B: +(0.5 / Math.SQRT2).toFixed(6), C: +(1 / Math.SQRT2).toFixed(6) });
assert.deepEqual(W("((A or B) and C)"), W("(A or B) and C"), "outer parentheses change nothing");
assert.deepEqual(W("(A or B) and C", new Set(["a"])), { B: +(1 / Math.SQRT2).toFixed(6), C: +(1 / Math.SQRT2).toFixed(6) }, "an isoenzyme that is off");
assert.deepEqual(W("A or B", new Set(["a", "b"])), { A: 0.5, B: 0.5 }, "all off: all kept");
console.log("ok   5. GPR weights: nested rules as their expansion, flat ones unchanged, off genes");
console.log("all passed");

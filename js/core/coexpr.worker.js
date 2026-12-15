// Module worker: neighbourhood support of every co-expression network gene for the user's differential table
// (js/core/coexprop.js, neighbourhoodSupport).  The permutation null takes 5-15 s on the larger animal networks, so it
// runs off the page.  The page keeps its own copy of the network (needed for the reaction scores and the
// "co-regulated with" view); only the per-gene results come back.
// in:  { url, entries: [[gene, value]], nPerm }
// out: { type: "progress", i, n } ... then { type: "done", sup } or { type: "error", message }
import { decodeCoexpression, loadCoexpression, neighbourhoodSupport } from "./coexprop.js";

self.onmessage = async (ev) => {
  const { url, entries, nPerm = 200 } = ev.data;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    const net = loadCoexpression(decodeCoexpression(await r.arrayBuffer()));
    const sup = neighbourhoodSupport(net, new Map(entries), { nPerm, keepPerm: false, onProgress: (i, n) => self.postMessage({ type: "progress", i, n }) });
    const out = { z: sup.z, zEmp: sup.zEmp, q: sup.q, own: sup.own, support: sup.support, measured: sup.measured,
      nullCentre: sup.nullCentre, nullScale: sup.nullScale, nPerm: sup.nPerm, alpha: sup.alpha };
    self.postMessage({ type: "done", sup: out }, [out.z.buffer, out.zEmp.buffer, out.q.buffer, out.own.buffer, out.support.buffer, out.measured.buffer]);
  } catch (err) {
    self.postMessage({ type: "error", message: String(err?.message || err) });
  }
};

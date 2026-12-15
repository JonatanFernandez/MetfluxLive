// Run the MetfluxLive Node test suite (zero external dependencies, Node >= 18).
//   npm test
//   node tests/run.mjs [--verbose] [filter...]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const SUITES = [
  "test_demos.mjs",
  "test_layouts.mjs",
  "test_exofit.mjs",
  "test_carbonbudget.mjs",
  "test_edits.mjs",
  "test_dynamic.mjs",
  "test_isotopologues.mjs",
  "test_contexts.mjs",
  "test_session.mjs",
  "test_regulons.mjs",
  "test_rescache.mjs",
  "test_coexpression.mjs",
  "test_proteomics.mjs",
  "test_media_objectives.mjs",
];

const argv = process.argv.slice(2);
const verbose = argv.includes("--verbose") || argv.includes("-v");
const filters = argv.filter((a) => !a.startsWith("-"));
const picked = filters.length
  ? SUITES.filter((s) => filters.some((f) => s.includes(f)))
  : SUITES;

if (!picked.length) {
  console.error(`No test suite matched: ${filters.join(", ")}`);
  process.exit(1);
}

// 1. Syntax-check every ES module under js/
function collectJs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) collectJs(p, out);
    else if (ent.isFile() && ent.name.endsWith(".js")) out.push(p);
  }
  return out;
}

const t0 = Date.now();
let failed = 0;

if (!filters.length) {
  const jsFiles = collectJs(path.join(ROOT, "js")).sort();
  let synBad = 0;
  for (const f of jsFiles) {
    const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
    if (r.status !== 0) {
      synBad++;
      console.error(`FAIL syntax: ${path.relative(ROOT, f)}\n${r.stderr}`);
    }
  }
  if (synBad) {
    failed += synBad;
  } else {
    console.log(`ok   syntax check (${jsFiles.length} JS modules)`);
  }
}

// 2. Run each assertion suite
for (const suite of picked) {
  const s0 = Date.now();
  const full = path.join(HERE, suite);
  const r = spawnSync(process.execPath, [full], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: verbose ? "inherit" : "pipe",
  });
  const sec = ((Date.now() - s0) / 1000).toFixed(1);
  if (r.status === 0) {
    console.log(`ok   ${suite.padEnd(24)} (${sec} s)`);
  } else {
    failed++;
    console.error(`FAIL ${suite.padEnd(24)} (${sec} s, exit ${r.status})`);
    if (!verbose) {
      if (r.stdout) process.stderr.write(r.stdout);
      if (r.stderr) process.stderr.write(r.stderr);
    }
  }
}

const totalSec = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n${failed ? `${failed} suite(s) FAILED` : `all ${picked.length} suites passed`} in ${totalSec} s`);
process.exit(failed ? 1 : 0);

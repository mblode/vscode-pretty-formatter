"use strict";
// Mutation fuzzer: mutates the fixture corpus (inserted delimiters, deleted and
// duplicated spans, CR/LF/CRLF swaps, BOM and zero-width characters) and checks
// every input in a child process. Reports, and saves to test/fuzz/findings:
//   unexpected-throw  an error other than the documented rejections
//   guard             the preservation guard refused the formatter's own output
//   not-idempotent    a second format changed the result
//   second-throw      the formatted output no longer formats
//   hang / crash / slow (over LIMIT ms)
// Exits 1 on any finding except slow.
// Usage: N=10000 SEED=7 npm run fuzz; then node test/fuzz/minimize.cjs <finding.json>
const { fork } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "../fixtures/");
const seeds = [...require(ROOT + "regressions.json"), ...require(ROOT + "history.json")].map((f) => f.source);
const DICT = ["{%", "%}", "{{", "}}", "{#", "#}", "{%-", "-%}", "{%~", "~%}", "{% if x %}", "{% endif %}", "{% else %}", "{% for a in b %}", "{% endfor %}",
  "{% verbatim %}", "{% endverbatim %}", "{% raw %}", "{% endraw %}", "{%- liquid\n  assign x = 1\n-%}", "{% comment %}", "{% endcomment %}",
  "<div>", "</div>", "<p class=\"a\">", "</p>", "<br>", "<br/>", "<!--", "-->", "<![CDATA[", "]]>", "<?php", "?>", "<script>", "</script>", "<style>", "</style>",
  "<pre>", "</pre>", "<textarea>", "</textarea>", "\"", "'", "`", "=", ">", "<", "/", "\r\n", "\n", "\r", "\t", "  ", "\uFEFF", "\u200B", "\u00A0", "\u2028",
  "---\ntitle: x\n---\n", "# prettier-ignore", "<!-- prettier-ignore -->", "{# prettier-ignore-start #}", "{# prettier-ignore-end #}", "😀", "é", "\\", "${", "}", "{", "(", ")", "[", "]", "|", "~", "?:", "#{", "{{ 'a\" }}"];
let seed = Number(process.env.SEED || 1);
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 1e9) / 1e9; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
function mutate(s) {
  const n = 1 + Math.floor(rnd() * 4);
  for (let k = 0; k < n; k++) {
    const i = Math.floor(rnd() * (s.length + 1));
    const op = Math.floor(rnd() * 7);
    if (op === 0) s = s.slice(0, i) + pick(DICT) + s.slice(i);
    else if (op === 1) { const j = i + Math.floor(rnd() * 8); s = s.slice(0, i) + s.slice(j); }
    else if (op === 2) { const j = Math.min(s.length, i + Math.floor(rnd() * 40)); s = s.slice(0, i) + s.slice(i, j) + s.slice(i); }
    else if (op === 3) { const o = pick(seeds); const a = Math.floor(rnd() * o.length); s = s.slice(0, i) + o.slice(a, a + Math.floor(rnd() * 60)) + s.slice(i); }
    else if (op === 4) s = s.replace(/\n/g, pick(["\r\n", "\r", "\n\n", " \n"]));
    else if (op === 5) s = pick(DICT) + s;
    else s = s + pick(DICT);
  }
  return s;
}
const OPTS = [{ tabSize: 2 }, { tabSize: 4, insertSpaces: false, eol: "\r\n" }, { tabSize: 2, embeddedFormatting: false }, { tabSize: 2, forceAttribute: true, wrap: 40 }];
const N = Number(process.env.N || 2000), LIMIT = Number(process.env.LIMIT || 2000);
const outDir = process.env.OUT || path.join(__dirname, "findings");
fs.mkdirSync(outDir, { recursive: true });
let child, pending, timer, done = 0; const counts = {};
const spawn = () => { child = fork(path.join(__dirname, "worker.cjs"), { execArgv: ["--max-old-space-size=1500"] }); child.on("message", onMsg); child.on("exit", onExit); };
function record(kind, src, opts, extra) {
  counts[kind] = (counts[kind] || 0) + 1;
  if (counts[kind] <= 30) fs.writeFileSync(path.join(outDir, `${kind}-${counts[kind]}.json`), JSON.stringify({ src, opts, ...extra }, null, 1));
}
function onMsg(r) {
  clearTimeout(timer);
  const { src, opts } = pending;
  if (r.kind) record(r.kind, src, opts, r);
  if (r.res) counts["res:" + r.res] = (counts["res:" + r.res] || 0) + 1;
  if (r.ms > LIMIT || r.ms2 > LIMIT) record("slow", src, opts, { ms: r.ms, ms2: r.ms2, len: src.length });
  next();
}
function onExit(code) { if (pending) { clearTimeout(timer); record("crash", pending.src, pending.opts, { code }); pending = null; spawn(); next(); } }
function next() {
  if (done >= N) {
    pending = null; child.kill(); console.log(JSON.stringify(counts));
    // "slow" depends on the machine, so it is reported but does not fail the run.
    const failures = Object.keys(counts).filter((k) => !k.startsWith("res:") && k !== "slow");
    if (failures.length) {
      console.error(`Fuzz findings: ${failures.join(", ")}. Inputs are in ${outDir}; shrink one with node test/fuzz/minimize.cjs <file>, fix the formatter and add the input to test/fixtures/regressions.json.`);
      process.exitCode = 1;
    }
    return;
  }
  done++;
  let src = pick(seeds); const rounds = 1 + Math.floor(rnd() * 3);
  for (let r = 0; r < rounds; r++) src = mutate(src);
  if (rnd() < 0.02) src = src.repeat(1 + Math.floor(rnd() * 200)); // big inputs
  pending = { src, opts: pick(OPTS) };
  timer = setTimeout(() => { record("hang", pending.src, pending.opts, { limitMs: LIMIT * 5 }); const p = pending; pending = null; child.removeAllListeners("exit"); child.kill("SIGKILL"); spawn(); next(); }, LIMIT * 5);
  child.send({ id: done, ...pending });
}
spawn(); next();

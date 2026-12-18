"use strict";
// Formats one input per message and reports how it went. run.cjs enforces the time limit.
const { format, formatEdits } = require("../../src/formatter/format");
const EXPECTED = /^(Unclosed|Unbalanced|Twig nesting exceeds|HTML nesting exceeds|Twig formatting is limited)/;
process.on("message", async ({ id, src, opts }) => {
  const t0 = Date.now();
  let r = { id };
  try {
    const edits = await formatEdits(src, opts);
    r.res = edits.length ? "edited" : "noop";
    const out = await format(src, opts);
    r.ms = Date.now() - t0;
    const t1 = Date.now();
    let twice;
    try { twice = await format(out, opts); } catch (e) { r.kind = "second-throw"; r.err = `${e.name}: ${e.message}`; r.out = out; }
    r.ms2 = Date.now() - t1;
    if (twice !== undefined && twice !== out) { r.kind = "not-idempotent"; r.out = out; r.twice = twice; }
  } catch (e) {
    r.ms = Date.now() - t0;
    const msg = `${e.name}: ${e.message}`;
    if (e.message.startsWith("Formatting would change a source token")) r.kind = "guard";
    else if (!(EXPECTED.test(e.message))) { r.kind = "unexpected-throw"; r.stack = (e.stack || "").split("\n").slice(0, 6).join("\n"); }
    r.err = msg; if (!r.kind) r.res = "reject";
  }
  process.send(r);
});

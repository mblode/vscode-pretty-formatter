"use strict";
// Shrinks a fuzz finding to the smallest input with the same kind of failure.
const { format } = require("../../src/formatter/format");
const [file] = process.argv.slice(2);
const f = require(require("path").resolve(file));
const classify = async (src) => {
  try { const out = await format(src, f.opts); const t = await format(out, f.opts).catch((e) => "THROW2"); return t === out ? "ok" : t === "THROW2" ? "second-throw" : "not-idempotent"; }
  catch (e) { return e.message.startsWith("Formatting would change") ? "guard" : /^(Unclosed|Unbalanced|Twig nesting|HTML nesting|Twig formatting)/.test(e.message) ? "reject" : "unexpected-throw"; }
};
(async () => {
  const want = await classify(f.src);
  let s = f.src;
  for (let size = Math.ceil(s.length / 2); size >= 1; size = Math.floor(size / 2)) {
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < s.length; i += size) {
        const t = s.slice(0, i) + s.slice(i + size);
        if (t.length && (await classify(t)) === want) { s = t; changed = true; }
      }
    }
    if (size === 1) break;
  }
  console.log(want, JSON.stringify(s), JSON.stringify(f.opts));
  try { console.log("OUT", JSON.stringify(await format(s, f.opts))); } catch (e) { console.log("ERR", e.message); }
})();

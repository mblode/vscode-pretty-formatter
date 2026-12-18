"use strict";
// Property tests over generated well-formed templates. PROPERTY_RUNS raises
// the number of cases for a long local run.
const test = require("node:test");
const assert = require("node:assert/strict");
const fc = require("fast-check");
const { format } = require("../src/formatter/format");
const { nonSpace, optionSets, template, templateTokens } = require("./support/arbitraries");

const numRuns = Number(process.env.PROPERTY_RUNS || 200);

test("formats every well-formed template without throwing", async () => {
  await fc.assert(
    fc.asyncProperty(template, optionSets, async (source, options) => {
      await format(source, options);
    }),
    { numRuns },
  );
});

test("keeps every template token, in order", async () => {
  await fc.assert(
    fc.asyncProperty(template, optionSets, async (source, options) => {
      const out = await format(source, options);
      assert.deepEqual(templateTokens(out), templateTokens(source));
    }),
    { numRuns },
  );
});

test("changes only whitespace when embedded formatting is off", async () => {
  await fc.assert(
    fc.asyncProperty(template, async (source) => {
      const out = await format(source, { embeddedFormatting: false, tabSize: 2 });
      assert.equal(nonSpace(out), nonSpace(source));
    }),
    { numRuns },
  );
});

test("a second format changes nothing", async () => {
  await fc.assert(
    fc.asyncProperty(template, optionSets, async (source, options) => {
      const once = await format(source, options);
      assert.equal(await format(once, options), once);
    }),
    { numRuns },
  );
});

test("the token reader handles braces and quotes inside expressions", () => {
  assert.deepEqual(templateTokens("{{{a: 1}}} {{ '}}' ~ x }}{# } #}"), [
    "{{{a:1}}}",
    "{{'}}'~x}}",
    "{#}#}",
  ]);
});

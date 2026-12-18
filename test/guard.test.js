"use strict";
// The preservation guard is the last line of defence: formatEdits refuses to
// return edits when it reports a change. These tests plant the kind of bug a
// formatter change could introduce and check the guard notices.
const test = require("node:test");
const assert = require("node:assert/strict");
const fc = require("fast-check");
const { format } = require("../src/formatter/format");
const { preservationKey } = require("../src/formatter/preservation");
const { template } = require("./support/arbitraries");

const numRuns = Number(process.env.PROPERTY_RUNS || 200);
const key = (source) => {
  try {
    return JSON.stringify(preservationKey(source));
  } catch {
    return "unreadable"; // A lexical error also stops the edits.
  }
};

// With embedded formatting off the guard covers every character. With it on,
// <script> and <style> bodies are checked by their own parser instead.
test("dropping any non-space character from formatted output is caught", async () => {
  await fc.assert(
    fc.asyncProperty(template, fc.nat(), async (source, pick) => {
      const out = await format(source, { embeddedFormatting: false, tabSize: 2 });
      // String offsets, not code points: an emoji is two UTF-16 units.
      const positions = [];
      for (let i = 0; i < out.length; i++) if (!/\s/.test(out[i])) positions.push(i);
      fc.pre(positions.length > 0);
      const at = positions[pick % positions.length];
      const broken = out.slice(0, at) + out.slice(at + 1);
      assert.notEqual(key(broken), key(out), `dropping ${JSON.stringify(out[at])} at ${at}`);
    }),
    { numRuns },
  );
});

test("joining two words of text is caught", async () => {
  assert.notEqual(key("<p>Hello world</p>"), key("<p>Helloworld</p>"));
});

test("whitespace inside a Twig string is caught", async () => {
  assert.notEqual(key("{{ 'a b' }}"), key("{{ 'a  b' }}"));
});

test("whitespace inside a quoted attribute value is caught", async () => {
  assert.notEqual(key('<p class="a b"></p>'), key('<p class="a  b"></p>'));
});

test("indentation and spacing around Twig delimiters are not changes", async () => {
  assert.equal(key("<div>\n<p>{{x}}</p>\n</div>"), key("<div>\n  <p>{{ x }}</p>\n</div>"));
});

test("whitespace inside a single-quoted attribute value is caught", async () => {
  assert.notEqual(key("<p class='a b'></p>"), key("<p class='a  b'></p>"));
});

test("the space between Twig output and the following text is caught", async () => {
  assert.notEqual(key("<p>{{ a }} b</p>"), key("<p>{{ a }}b</p>"));
  assert.notEqual(key("<p>a {{ b }}</p>"), key("<p>a{{ b }}</p>"));
});

test("with embedded formatting on, script and style tags are still guarded", async () => {
  const embedded = (source) => JSON.stringify(preservationKey(source, true));
  const script = '<script type="module">a()</script>';
  assert.notEqual(embedded(script), embedded('<script type="text">a()</script>'));
  assert.notEqual(embedded(script), embedded('<script type="module">a()</SCRIPT>'));
  assert.notEqual(embedded("<style>a{}</style>"), embedded("<style media=x>a{}</style>"));
  // The body itself is left to the language parser.
  assert.equal(embedded(script), embedded('<script type="module">a( )</script>'));
});

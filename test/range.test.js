"use strict";
// Integration: range formatting as the extension runs it. Offsets become VS
// Code positions through a TextDocument stand-in and back, the way
// src/extension.js applies them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fc = require("fast-check");
const { format, formatEdits, applyEdits } = require("../src/formatter/format");
const { optionSets, template } = require("./support/arbitraries");

const numRuns = Number(process.env.PROPERTY_RUNS || 200);

// The parts of vscode.TextDocument the provider uses. Lines break at CRLF, LF
// or CR; a position inside a CRLF pair clamps to the end of its line.
function textDocument(text) {
  const starts = [0],
    ends = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\r" || text[i] === "\n") {
      ends.push(i);
      if (text[i] === "\r" && text[i + 1] === "\n") i++;
      starts.push(i + 1);
    }
  }
  ends.push(text.length);
  return {
    lineCount: starts.length,
    lineEnd: (line) => ends[line],
    offsetAt: ({ line, character }) =>
      Math.min(starts[line] + character, ends[line]),
    positionAt(offset) {
      let line = starts.length - 1;
      while (starts[line] > offset) line--;
      return { character: Math.min(offset, ends[line]) - starts[line], line };
    },
  };
}

// A selection of whole lines, converted as provideEdits converts it.
const withLines = fc
  .tuple(template, optionSets)
  .map(([source, options]) => [
    options.eol ? source.replace(/\n/g, options.eol) : source,
    options,
  ])
  .chain(([source, options]) => {
    const lines = textDocument(source).lineCount;
    return fc
      .tuple(fc.nat(lines - 1), fc.nat(lines - 1))
      .map(([a, b]) => [source, options, Math.min(a, b), Math.max(a, b)]);
  });

test("range edits stay in the selection and survive the position round trip", async () => {
  await fc.assert(
    fc.asyncProperty(withLines, async ([source, options, first, last]) => {
      const doc = textDocument(source);
      const range = {
        end: doc.lineEnd(last),
        start: doc.offsetAt({ character: 0, line: first }),
      };
      const edits = await formatEdits(source, options, range);
      for (const edit of edits) {
        assert(edit.start >= range.start && edit.end <= range.end, "edit outside the selection");
      }
      const viaPositions = edits.map((edit) => ({
        end: doc.offsetAt(doc.positionAt(edit.end)),
        start: doc.offsetAt(doc.positionAt(edit.start)),
        text: edit.text,
      }));
      assert.deepEqual(viaPositions, edits, "an edit boundary splits a line break");
      const out = applyEdits(source, edits);
      assert.equal(out.slice(0, range.start), source.slice(0, range.start));
      assert.equal(
        out.slice(out.length - (source.length - range.end)),
        source.slice(range.end),
      );
    }),
    { numRuns },
  );
});

test("formatting a selection then the document equals formatting the document", async () => {
  await fc.assert(
    fc.asyncProperty(withLines, async ([source, options, first, last]) => {
      const doc = textDocument(source);
      const range = {
        end: doc.lineEnd(last),
        start: doc.offsetAt({ character: 0, line: first }),
      };
      const partial = applyEdits(source, await formatEdits(source, options, range));
      assert.equal(await format(partial, options), await format(source, options));
    }),
    { numRuns },
  );
});

test("a selection of every line formats like the whole document", async () => {
  await fc.assert(
    fc.asyncProperty(template, optionSets, async (source, options) => {
      const whole = { end: source.length, start: 0 };
      const ranged = applyEdits(source, await formatEdits(source, options, whole));
      const full = await format(source, options);
      // Only the whole-document request adds a final newline.
      assert.equal(ranged.replace(/\r?\n$/, ""), full.replace(/\r?\n$/, ""));
    }),
    { numRuns },
  );
});

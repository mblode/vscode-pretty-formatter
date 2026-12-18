"use strict";
// fast-check generators for well-formed Twig and HTML templates, and a
// template-token reader that is independent of the formatter's own lexer.
const fc = require("fast-check");

const space = fc.constantFrom("", " ", "  ", "\n", "\n  ", "\t");
const name = fc.constantFrom("x", "item", "user", "items", "loop", "a", "b");
const expression = fc.oneof(
  name,
  fc.tuple(name, name).map(([a, b]) => `${a}.${b}`),
  fc
    .tuple(name, fc.constantFrom("upper", "escape", "json_encode", "length", "default('n')"))
    .map(([a, f]) => `${a}|${f}`),
  fc
    .tuple(name, fc.constantFrom("+", "-", "~", "==", "and", "or"), name)
    .map(([a, o, b]) => `${a} ${o} ${b}`),
  fc.constantFrom(
    "'str'",
    '"dq"',
    "[1, 2]",
    "{a: 1}",
    "{ 'k': v }",
    "x ? y : z",
    "not x",
    "x is defined",
    "range(1, 3)",
    "'}}' ~ x",
    '"%}"',
  ),
);
const word = fc.constantFrom("Hello", "world", "😀", "café", "a&amp;b", "—", "x&lt;y", "price:", "$5");
const text = fc.array(word, { maxLength: 4, minLength: 1 }).map((w) => w.join(" "));
const output = fc
  .tuple(space, expression, space, fc.constantFrom("", "-"))
  .map(([a, e, b, trim]) => `{{${trim}${a}${e}${b}}}`);
const attribute = fc.oneof(
  fc.constantFrom('class="a"', "disabled", 'id="main"', "data-x='1'"),
  output.map((o) => `class="btn ${o}"`),
  expression.map((e) => `{% if ${e} %}checked{% endif %}`),
  output.map((o) => `href="/p/${o}"`),
);
const attributes = fc
  .array(attribute, { maxLength: 3 })
  .map((a) => (a.length ? ` ${a.join(" ")}` : ""));

const { nodes: template } = fc.letrec((tie) => ({
  node: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    text,
    output,
    text.map((t) => `{# ${t} #}`),
    fc.tuple(name, expression).map(([n, e]) => `{% set ${n} = ${e} %}`),
    fc
      .tuple(fc.constantFrom("div", "p", "span", "li", "section"), attributes, tie("nodes"))
      .map(([t, a, c]) => `<${t}${a}>${c}</${t}>`),
    fc
      .tuple(fc.constantFrom("input", "br", "img", "hr"), attributes)
      .map(([t, a]) => `<${t}${a}>`),
    fc
      .tuple(expression, tie("nodes"), tie("nodes"))
      .map(([e, a, b]) => `{% if ${e} %}${a}{% else %}${b}{% endif %}`),
    fc
      .tuple(name, name, tie("nodes"))
      .map(([v, s, b]) => `{% for ${v} in ${s} %}${b}{% endfor %}`),
    fc.tuple(name, tie("nodes")).map(([n, b]) => `{% block ${n} %}${b}{% endblock %}`),
    output.map((o) => `<script>var a = ${o};\nif (a) { console.log("hi") }</script>`),
    fc.constant("<style>.a{color:red}\n.b { margin:0 }</style>"),
    tie("nodes").map((b) => `{%- if x -%}${b}{%~ endif ~%}`),
    fc.constantFrom(
      "{% verbatim %}  {{ raw }}\n   {% if %}{% endverbatim %}",
      "<pre>  a\n    {{ x }}\n b</pre>",
      "<textarea>  {{ v }}\n x</textarea>",
      "<!--  note {{ x }} -->",
    ),
    fc
      .tuple(fc.constantFrom("div", "a"), expression, tie("nodes"))
      .map(([t, e, c]) => `<${t} {% if ${e} %}class="on"{% endif %}>${c}</${t}>`),
    fc.tuple(name, tie("nodes")).map(([n, b]) => `{% macro ${n}(a, b) %}${b}{% endmacro %}`),
    text.map((t) => `{% apply upper %}${t}{% endapply %}`),
  ),
  nodes: fc
    .array(fc.tuple(space, tie("node")).map(([s, n]) => s + n), { maxLength: 4 })
    .map((a) => a.join("")),
}));

const optionSets = fc.constantFrom(
  { tabSize: 2 },
  { eol: "\r\n", insertSpaces: false, tabSize: 4 },
  { embeddedFormatting: false, tabSize: 2 },
  { forceAttribute: true, tabSize: 2, wrap: 40 },
);

// Removes whitespace outside quotes.
const squash = (s) => s.replace(/("[^"]*"|'[^']*')|\s+/g, (m, quoted) => quoted ?? "");

// Template tokens in order, whitespace-insensitive. Reads quotes and nested
// braces, so "{{{a: 1}}}" is one token and "{{ '}}' }}" ends at the right "}}".
function templateSpans(source) {
  const spans = [];
  for (let i = 0; i < source.length; i++) {
    const open = source.slice(i, i + 2);
    if (!["{{", "{%", "{#"].includes(open)) continue;
    const close = { "{#": "#}", "{%": "%}", "{{": "}}" }[open];
    let j = i + 2,
      depth = 0,
      quote = null;
    for (; j < source.length; j++) {
      const c = source[j];
      if (open === "{#") {
        if (source.startsWith(close, j)) break;
      } else if (quote) {
        if (c === "\\") j++;
        else if (c === quote) quote = null;
      } else if (c === '"' || c === "'") quote = c;
      else if (depth === 0 && source.startsWith(close, j)) break;
      else if ("{[(".includes(c)) depth++;
      else if ("}])".includes(c)) depth--;
    }
    spans.push([i, Math.min(j + 2, source.length)]);
    i = j + 1;
  }
  return spans;
}

const templateTokens = (source) =>
  templateSpans(source).map(([a, b]) => squash(source.slice(a, b)));

// The source with whitespace removed everywhere it is not content: outside
// quotes, and inside template tokens even when they sit in a quoted value.
function nonSpace(source) {
  const spans = new Map(templateSpans(source));
  let out = "",
    quote = null;
  for (let i = 0; i < source.length; i++) {
    if (spans.has(i)) {
      out += squash(source.slice(i, spans.get(i)));
      i = spans.get(i) - 1;
      continue;
    }
    const c = source[i];
    if (quote) {
      out += c;
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
      out += c;
    } else if (!/\s/.test(c)) out += c;
  }
  return out;
}

module.exports = { nonSpace, optionSets, template, templateTokens };

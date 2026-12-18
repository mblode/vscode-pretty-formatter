## Unreleased

- Twig: format long single-line templates in linear time; 40,000 `{{ a }}` outputs on one line went past the formatting timeout and now take under 1 s.
- Twig: keep a nameless attribute such as `<k ="">` apart from the tag name, instead of leaving the whole document unformatted.
- Twig: keep a `<script>` or `<style>` body unchanged when Prettier would not format it the same way twice (invalid CSS such as `t{r:()}@m(`, or a byte order mark).
- Twig: keep intentional indentation beneath Twig calls that render HTML containers, such as `{{ form_start(form) }}`, when it is deeper than the formatter's own indent (mblode/vscode-twig-language-2#128). Formatting a selection and then the whole document gives the same result as formatting the document once.

## 0.3.3

- CFML: treat tags with no end tag (`<cfset>`, `<cfparam>`, `<cfreturn>`, `<cfinclude>` and others) as void, place `<cfelse>`/`<cfelseif>` at the `<cfif>` level, and keep every byte inside `<cf...>` tags, so `<cfset x = 1>` is no longer rewritten to `<cfset x=1>` (#14).
- EEX, ERB and EJS: indent the bodies of `do ... end`, `fn ... -> ... end`, `if`/`unless`/`case ... end` and `{ ... }` blocks, with `else`, `elsif`, `when` and `->` clauses at block level.
- FreeMarker: indent the bodies of paired directives (`<#list>`, `<#if>`, `<#macro>`, `<#switch>`, `<@macro>...</@macro>` and others), with `<#else>`, `<#elseif>`, `<#sep>` and `<#case>` at directive level. `<#noparse>` bodies are preserved.
- Template dialects: keep the space in `value=x />` so `/` does not join an unquoted value, and leave `{{ }}`/`{% %}` text (Vue, Angular, Handlebars) untouched. Unbalanced blocks leave the document unchanged.

## 0.3.2

- Twig: keep the author's padding inside hash braces, so `with { "content": "x" }` is no longer tightened to `{"content": "x"}` (mblode/vscode-twig-language-2#124).

## 0.3.1

- Parse Twig block structure before formatting; mismatched or incomplete blocks now leave the document unchanged.
- Preserve unknown custom tags and paired bodies, including indentation, while formatting supported surrounding syntax.
- Keep conditional HTML wrappers working across separate Twig blocks; add shared parser regression coverage.

## 0.3.0

- Fix missing activation events, formatter registration leaks and live per-document disable/ignore settings.
- Replace PrettyDiff with the shared Twig formatter and pinned Prettier parsers for code, styles, JSON, XML and Liquid.
- Fix reported TypeScript generic corruption, XML formatting, CSS media queries, tabs and indentation width.
- Preserve template frontmatter, Freemarker includes and interpolation, EEX delimiters, CFScript content and QML colon spacing.
- Add worker cancellation, time/input limits, minimal edits, stale-document checks and packaged VS Code regression tests.
- Document exact supported dialects and deprecate obsolete PrettyDiff options. Unsupported dialects no longer receive guessed formatting.
- Require VS Code 1.85+, bundle runtime dependencies, and declare untrusted/virtual workspace support.

# Change Log

All notable changes to the "pretty-formatter" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [Unreleased]

- Initial release

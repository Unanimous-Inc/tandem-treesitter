# Changelog

All notable changes to the Tandem tree-sitter grammar are recorded here.

## Unreleased

- Require numeric separators to sit between digits in decimal, hex, binary and
  octal literals, matching `compiler/lexer.c`'s `lex_separator`.
- Validate string and template escape sequences against `lex_escape`: `\x`
  takes two hex digits, `\u` takes four hex digits or one to six in braces,
  surrogate pairs are accepted as a pair, and lone surrogate halves or code
  points past U+10FFFF are rejected.
- Add corpus tests for numeric separators and valid and invalid escapes. The
  corpus now parses 1299 of 1339 files, with 40 expected failures (35 invalid
  fixtures and 5 package manifests).

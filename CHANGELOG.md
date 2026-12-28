# Changelog

All notable changes to the Tandem tree-sitter grammar are recorded here.

## Unreleased

- Add `queries/indents.scm`: blocks, switch, class and interface bodies,
  object and array literals and patterns, argument, parameter and type lists,
  the statement bodies and a block comment open an indent, and a closing
  brace, bracket or paren ends one. `scripts/check-queries.fish` compiles it
  and requires an indent capture.
- Audit the queries against every node type. `docs/queries.md` lists the 33 of
  119 named node types that no query names, grouped as statements whose
  keywords and punctuation are token rules, expressions coloured through their
  children, and type forms whose parts are captured.
- Reject a bare `yield` before a template substitution's closing brace.
  `compiler/lexer.c` reads that brace as `TOK_TPL_EXPR_END`, not the
  `TOK_PUNC` `}` that `is_yield_stop` accepts, so `${yield}` reports
  `Unexpected '}'`; the grammar accepted it. `${` and the substitution's `}`
  are now the scanner's tokens and the scanner counts open substitutions, so a
  `}` seen while one is open is not a yield stop. `yield;`, `yield* x;`,
  `g(yield)`, `[yield]`, `a + yield` and nested substitutions still parse,
  and a template or an object literal inside a substitution does not disturb
  the count.
- Add corpus tests for the rejected `${yield}` and a block over template
  substitutions with nested braces and objects. Corpus tests 531 (was 529).
- Report a parse that only succeeds with an inserted missing token.
  `scripts/verify-corpus.fish` counted a file as parsed when the CLI's summary
  said so, but that summary says nothing about a token the parser inserted to
  recover: `import a from ;` parses without a line there while the root carries
  an error in the CST pass. The script now prints `marked` (roots the CST pass
  marks) and `recovered` (marked minus failed) and exits non-zero when a file
  was only recovered. Measured on the Tandem corpus at `c2ffc81`: 1439 files,
  1395 parsed, 44 failed, 44 marked, 0 recovered.
- Read a named `fn` at a statement start as a declaration only. `compiler/parser.c`
  takes `fn` followed by a name there as `parse_function_decl`, so
  `fn inner(): void {}()` and `fn inner(): void {}.call;` report `Unexpected
  ')'` and `Unexpected '.'`; the grammar let the same form be a function
  expression and then called it. The scanner now emits the declaration's `fn`
  token only when a name (or `*` and a name) follows it at a statement start,
  so anonymous `fn(): void {}()`, `let g = fn inner(): void {}();` and labels
  after the word still parse. The declaration/expression conflict is gone.
- Add corpus tests for the rejected shapes, a stray `();` after a declaration,
  and a block over the accepted ones. Corpus tests 529 (was 524).
- Read `--` and `++` as one token wherever the two characters are adjacent.
  `compiler/lexer.c` matches its operators longest-first, so `0 --1` lexes
  `0--` and reports `Invalid assignment target`, while this grammar read it as
  `0 - (-1)`; `a - -b`, `0 - -1`, `a--`, `--a` and `-1` still parse, and `a - -
  b` is how a negative operand is subtracted. The binary and unary `-` are the
  scanner's token so a doubled `-` is never two operators.
- Read a regular expression the way the lexer does. `regex_allowed` in
  `compiler/lexer.c` has no `TOK_REGEX` case, so a `/` after a literal starts
  another pattern and runs to the end of the line: `/abc//i.test("x")` and
  `/a/ / 2` are errors there while this grammar read the second slash as
  division. The regular expression is now the scanner's token, read before a
  `//` or `/*` comment and refused when a `/` follows it; `/a/.test("x")`,
  `(/a/) === /a/`, `/[a/b]/`, `/a/ /* c */ ;` and `6 / 2` still parse.
- Add corpus tests for the doubled minus, the slash after a regular expression
  and the accepted shapes of both. Corpus tests 524 (was 519).
- Reject a mutable borrow with no operand. `compiler/parser.c`'s `parse_unary`
  reads the `&`, takes a name `mut` after it as the modifier and then requires
  an operand, so `&mut ;`, `&mut.x` and `let mut = 1; let z = &mut;` are
  errors; the grammar's `optional('mut')` let the same word be read as the
  operand, so a borrow of a variable named `mut` parsed where the compiler
  refuses one. There is no such variable to borrow without parentheses: the
  scanner withholds the ampersand token when `mut` is followed by nothing that
  can start an expression, and `&(mut)`, `&mut a`, `& mut a`, `&mut (a)`,
  `&mut /*c*/ a`, `&mut &a`, `&mut [1]` and `&mutant` still parse.
- Add corpus tests for the rejected borrow shapes (a bare `&mut ;`, `&mut.x`,
  a borrow of a variable named `mut` and an argument list's `&mut ,`) and
  blocks over the accepted ones, including a comment between the ampersand and
  the operand. Corpus tests 519 (was 513).
- Reject an awaited member as an assignment target. `compiler/parser.c` reads
  `await`'s operand as a postfix chain, so `await a.b` is `await (a.b)` and
  `await a.b = 1` reports `Invalid assignment target`; the grammar took the
  await expression as a postfix base, so `await a.b = 1`, `await a[0] = 1` and
  `await a.b.c = 1` parsed as assignments to `(await a).b`. `await` is no
  longer a postfix base, while `(await a).b = 1` and `let z = await a.b;` still
  parse.
- Keep only primary expressions as postfix bases. A binary, logical, ternary,
  `as`, `is`, `in` or comparison expression now needs parentheses before a
  member, index, optional or call step, so `a < x[0] = 10`, `a + b.c = 10` and
  `a + b[0] = 10` are errors the way the compiler reports them. Postfix `++`
  and `--` stay bases, because `a++.b` parses in Tandem.
- Add corpus tests for both shapes: three rejected await targets, a positive
  block over `await a.b` and `(await a).b`, three rejected postfix steps over a
  binary expression, and a positive block over parenthesized bases. Corpus
  tests 513 (was 505).
- Allow a bare `yield` only before a stop token. `compiler/parser.c` checks
  `is_yield_stop` — `;`, `)`, `}`, `]`, `,`, `:` or the end of input — and only
  then takes the no-operand reading; the grammar left the operand optional
  anywhere, so `yield.foo`, `yield + 1`, `yield ? 1 : 2` and `yield = 1` parsed
  as `(yield).foo` and `(yield) + 1` where the compiler reports `Unexpected '.'`
  and `Unexpected '+'`. A zero-width scanner token (`_yield_stop`) confirms the
  stop token past whitespace and comments before the grammar takes the
  no-argument branch.
- Add corpus tests for the rejected shapes and the accepted bare-yield
  contexts. Corpus tests 505 (was 496).
- Reject a keyword where the scanner reads a name: an enum name (`enum if { A }`),
  an enum member (`enum E { try }`, `enum E { A, if, B }`) and a type alias
  (`type return = f64;`) are errors now, because `compiler/parser.c` expects a
  name token there and a keyword is not one. Contextual words still name them
  (`type default = f64;`, `enum E { default, get, defer }` parse).
- Add corpus tests for the keyword enum, enum member and type alias names and
  two blocks for the contextual names. Corpus tests 496 (was 487).
- Require a comma before an array rest element. The comma-separated list of
  array pattern slots was letting a rest element follow a slot with no comma
  between them: `const [x ...r] = xs;` parsed where `compiler/parser.c` reports
  `Expected ']' but found '...'`.
- Read a prefix update over the member or index it targets. `compiler/parser.c`
  takes a prefix `++`/`--` operand from `parse_unary`, so `++a.b` is `++(a.b)`
  and `(++a).b` needs its parentheses; the grammar read `++a.b` as `(++a).b`,
  which also let `++(++b.x)` pass as an update of a parenthesized target. The
  prefix update is now its own rule kept out of the postfix bases, and the
  `update_expression` rule is the choice of its prefix and postfix forms.
- Add corpus tests for a rest element with no comma before it, a parenthesized
  prefix update as a target, and a prefix update binding a member and an index.
  Corpus tests 487 (was 482).
- Read a statement's opening brace as a block. `compiler/parser.c` never
  starts an expression statement with an object literal, so `{ a: 1 }` is a
  block whose `a:` label has a non-loop body and is an error, while `({ a: 1
  });` parses. The grammar accepted `{ a: 1 }` as an object literal expression
  statement at the top of a file, inside a block and as an `if` body. The block
  brace is now the scanner's own token (`_block_open`), which no expression can
  reach, and the dead `block`/`object` conflict is gone.
- Read `&` as a borrow only when another `&` does not follow: `compiler/lexer.c`
  lexes `&&` as one token, so `&&c` and `&&mut c` are errors while `& &c`,
  `&mut &c` and `a && b` parse. The grammar parsed `&&c` as two borrows; the
  borrow ampersand is now the scanner's token (`_borrow_amp`).
- Add corpus tests for the block statement, the rejected object literal in three
  positions, the two rejected `&&` prefixes and a borrow of a borrow beside a
  logical and. Corpus tests 482 (was 473).
- Require a comma between array pattern slots. The pattern loop in
  `compiler/parser.c` only advances on a comma, so `const [a b] = xs;` is a
  syntax error there while the grammar read the two names as separate slots.
  `array_pattern` now separates its slots by commas, which keeps elided slots
  (`const [, second] = xs;`, `const [a, , c] = xs;`), a trailing comma after an
  item and a rest element last (`const [head, , ...tail] = xs;`) and rejects
  `const [a b] = xs;` in a declaration, a parameter and a `for-of` pattern.
  Corpus tests 473 (was 462).
- Keep a loop label's name in the tree. The label scan read the `:` and the loop
  word that follow the name with a skipping advance, which moved the token's
  start past the mark and collapsed the label to a zero-width node:
  `outer: while (true) {}` parsed with a `labelled_statement` whose text began
  at the `:` and a `label: (identifier)` with no text, so no capture could
  colour it. The label identifier now spans its name.
- Highlight every `identifier` as `@variable`, so a name no more specific rule
  claims (`@function`, `@function.call`, `@property`, `@type`,
  `@variable.parameter`, `@label`) is coloured at all, and colour the `super` of
  a `super()` call with `(super_call "super" @variable.builtin)` — the grammar
  spells that word as a bare token, not a `super` node, so the existing rule
  never reached it. `tree-sitter.json` now lists `queries/highlights.scm`,
  `queries/folds.scm` and `queries/injections.scm`, so the CLI finds the
  queries without warning.
- Add `scripts/check-queries.fish`: it compiles the three query files against a
  sample file, fails on a capture with no text, and fails when an expected
  capture stops appearing.
- Read an assignment only at the top of an expression, matching `parser.c`'s
  `parse_assign`, which wraps `parse_ternary`: the operands of binary, logical,
  `is`, `in`, unary (`!`, `-`, `~`), `await` and borrow (`&`, `&mut`) operators
  and a ternary's condition no longer take an unparenthesized assignment, so
  `a + b = 1`, `a && b = 1`, `a is B = 1`, `!a = 1`, `&a = 1` and
  `await a = 1` are rejected, while `a + (b = 1)`, `a ? b = 1 : c`,
  `f(a = 1)`, `[a = 1]`, `{ k: a = 1 }`, `\`v${a = 1}\``, `return a = 1;`,
  `yield a = 1;` and `a = b = 1` still parse.
- Add corpus tests for assignments in operand and value positions.
- Raise the external scanner's state caps inside tree-sitter's 1024-byte
  serialization buffer: names are now kept as 32-bit FNV-1a hashes under three
  one-byte counts, so the scanner remembers 120 type alias names (was 48), 96
  enum member names per enum (was 40) and 32 nested loop labels (was 16). The
  Tandem corpus has at most 5 type aliases in a file and 14 members in an enum.
- Add corpus tests for fifty type aliases, a forty-five-member enum and twenty
  nested loop labels, plus duplicates past the old caps. The corpus measurement
  stays 1395 of 1439 files clean at Tandem main `c2ffc81`.
- Read template text the way `compiler/lexer.c`'s `lex_template` does: a `$`
  that does not open `${` is literal text, including a `$` right before the
  closing backtick. `` `$` ``, `` `a$` ``, `` `$x` ``, `` `${x}$` `` and
  `` `$${x}` `` now parse, and `$${x}` is a dollar beside a substitution
  rather than template text.
- Reject a keyword where a loop label is declared: `compiler/parser.c` needs a
  name token before the `:`, so `for: while (true) {}`,
  `while: while (true) {}`, `let: for (;;) {}`, `class: while (true) {}`,
  `do:`, `of:`, `true:` and `async:` labels are errors, while contextual names
  such as `defer:` and `default:` still label a loop.
- Add corpus tests for template dollars and keyword labels. The corpus
  measurement at Tandem main `c2ffc81` stays 1395 of 1439 files clean with the
  same 44 expected failures.
- Require a list to hold an item before its trailing comma. A lone comma is no
  longer a list with no items: `f(,)`, `x?.(,)`, `f(1,, 2)`, `fn f(,)`,
  `class C { m(,): void {} }`, `(,) => 1`, `[,]`, `{,}`, `type T = [,]`,
  `type T = (,) => void`, `type T = fn(,): void`,
  `extern "m" fn f(,): void`, `interface I { m(,): void; }`,
  `import { , } from "./m.tdm"` and `export { , }` are now rejected, while empty
  lists (`[]`, `{}`, `f()`, `fn f()`, `() => 1`) and trailing commas after an
  item (`f(1,)`, `[1,]`, `{ a: 1, }`, `fn f(x,): void {}`, `(x,) => x`,
  `type T = [i32,]`, `import { a, }`) still parse.
- Add corpus tests for the comma-only lists and for empty and trailing-comma
  lists, and re-measure at Tandem main `c2ffc81`: 1395 of 1439 files parse
  cleanly, with 44 expected failures (22 `tests/negative/`, 17 `tests/cases/`
  and 5 `package.tdm` manifests).
- Restrict `delete` to the shape `compiler/parser.c` parses: the operator starts
  only when a name follows it and its operand is a chain that ends in a member
  or index. `delete obj.key`, `delete obj[0]`, `delete obj.foo.bar`,
  `delete f().x`, `delete x++.y`, `delete this.foo` and `(delete obj.foo).bar`
  parse, while `delete true.x`, `delete 1 .x`, `delete "s".x`, `delete {}.x`,
  `delete new C().x`, `delete !x.y`, `delete class.x`, `delete super.foo`,
  `delete x?.y`, `delete x` and `delete f()` are rejected; `delete(x).y` is a
  call to a name called `delete` and `delete [1].x` is an index over it, and
  `delete` is no longer a postfix base, so `delete obj.foo.bar` is one delete of
  the whole chain.
- Add corpus tests for delete over named chains, delete used as a name and the
  rejected operands, and re-measure at Tandem main `454d487`: 1392 of 1436
  files parse cleanly, with 44 expected failures (22 `tests/negative/`, 17
  `tests/cases/` and 5 `package.tdm` manifests).
- Reject duplicate type alias names and duplicate enum member names, as
  `compiler/parser.c` does: `type A = f64; type A = f64;` and
  `enum E { A, A }` are errors while `enum E { A } enum F { A }` still parses.
  The scanner remembers 48 type alias names and 40 member names per enum and
  stops recording past those.
- Check `break` and `continue` labels against the enclosing loops: a label names
  a loop declared with `while`, `for` or `do`, so `break inner` inside `outer`
  and `break outer` after the loop are errors while nested labels resolve to
  their own loop. `default:` in a switch is unaffected.
- Restrict the operand of `kind x++` to an assignment target: names, members,
  optional members, indexes and chains ending in one parse, while calls,
  literals, `new`, optional calls, parenthesised names and object literals are
  rejected the way `check_target` rejects them.
- Add corpus tests for distinct and duplicate type alias and enum member names,
  labelled loops, unknown break and continue labels, and `kind` update over
  targets and non-targets. The corpus now parses 1382 of 1426 files, with 44
  expected failures (39 invalid fixtures including `280-labeled-unknown.tdm`
  and 5 package manifests).
- Require numeric separators to sit between digits in decimal, hex, binary and
  octal literals, matching `compiler/lexer.c`'s `lex_separator`.
- Validate string and template escape sequences against `lex_escape`: `\x`
  takes two hex digits, `\u` takes four hex digits or one to six in braces,
  surrogate pairs are accepted as a pair, and lone surrogate halves or code
  points past U+10FFFF are rejected.
- Add corpus tests for numeric separators and valid and invalid escapes. The
  corpus now parses 1299 of 1339 files, with 40 expected failures (35 invalid
  fixtures and 5 package manifests).
- Restrict parenthesized assignment and update targets to names, members,
  indexes and nested targets, matching `check_target`: `(a) = 1`, `((a)) = 1`,
  `(a.b) = 1` and `(a[0]) = 1` parse, while `(1) = 2`, `(a?.b) = 1`, `(1)++`
  and `(a?.b)++` are rejected.
- Add corpus tests for parenthesized assignment and update targets and their
  invalid forms.
- Restrict generic call callees to names, members, optional members and
  parenthesized names/members, matching parser.c's name/member check for
  unparenthesized callees: literals, calls and optional calls/indexes before
  `<T>(...)` now stay comparisons. A parenthesized member containing an
  optional chain such as `(a?.b.c)<T>(...)` was not yet restricted.
- Add corpus tests for generic call callee shapes and restrictions; the
  highlight query captures the new direct callee shapes.
- Reserve `constructor` as a class-member name while keeping it usable as an
  identifier and property name.
- Reject abstract and generator constructors unless they are static, matching
  parser.c's `is_ctor` check: `abstract constructor();`,
  `abstract *constructor();` and `*constructor() {}` are rejected while
  `static *constructor() {}`, `abstract static constructor();` and
  `abstract *static constructor();` parse.
- Add corpus tests for constructor methods and names and for invalid abstract
  and generator constructors.
- Allow at most one constructor per class, matching parser.c's duplicate
  constructor check: `class C { constructor() {} constructor() {} }` is
  rejected, while static constructors, accessors and fields named `constructor`
  do not count.
- Add corpus tests for one constructor per class and duplicate constructor
  errors.
- Restrict parenthesized generic callees to plain members: a parenthesized
  member is a generic callee only when its own postfix chain has no optional
  step, matching parser.c's `N_OPT_CHAIN` wrapping. `(a?.b).c<T>(...)`,
  `((a?.b).c)<T>(...)`, `(a.b.c)<T>(...)`, `(a[0].b)<T>(...)`,
  `(f().x)<T>(...)` and `(new Box().x)<T>(...)` parse, while
  `(a?.b.c)<T>(...)`, `(a?.b().c)<T>(...)`, `(a?.b[0].c)<T>(...)`,
  `(a.b?.c)<T>(...)` and `(a?.b.c.d)<T>(...)` stay comparisons. Plain member
  objects keep postfix updates (`(a++.b)<T>(...)`) and reject prefix updates
  (`(++a.b)<T>(...)`), matching parser.c's postfix chain.
- Add corpus tests for parenthesized optional-chain generic callees, plain
  member objects, optional-chain comparisons and prefix update comparisons.
- Validate enum member values with an external scanner matching parser.c's
  `strtod` check: values must be integer literals in 32-bit range, so
  `enum E { A = 1, B = -2, C = 1.0, D = 0x10, E = 1e2 }` parse while `1.5`,
  `1e-2`, `2147483648`, `-2147483648`, `0x80000000`, `1e999999` and malformed
  separators are rejected. Duplicate enum member names remain a parser.c
  semantic check the grammar does not enforce.
- Add corpus tests for valid enum values, signs and comments, range errors and
  literal syntax errors.
- Allow calls on postfix update expressions (`a++()`, `a++(1)`, `a++().x`),
  matching parser.c's postfix chain, while prefix updates of calls (`++a()`)
  stay rejected.
- Add corpus tests for calls on postfix update expressions and their invalid
  prefix forms.
- Restrict abstract method parameters to name parameters, matching parser.c's
  `bind_param_patterns` check that needs a body to bind a pattern in:
  `abstract m(x: any, y?: any, ...z: any, w: any = 1);` parses while
  `abstract m({x}: any);`, `abstract m([x]: any);`,
  `abstract m(x: any, {y}: any);`, `abstract m({x}: any = {});`,
  `abstract set x({y}: any);` and `abstract static constructor({x}: any);` are
  rejected. Concrete methods keep pattern parameters.
- Add corpus tests for abstract method name parameters, concrete method pattern
  parameters and abstract pattern parameter errors.
- Restrict accessor names to identifiers and drop type parameters from
  accessors, matching parser.c's accessor detection that requires a name token
  followed immediately by `(`: `get default() {}`, `set constructor(v: T) {}`,
  `get this() {}` and `abstract get default(): f64;` parse while
  `get class() {}`, `get async() {}`, `get x<T>() {}`,
  `abstract get class(): f64;` and `abstract get x<T>(): f64;` are rejected.
- Add corpus tests for contextual accessor names, keyword accessor names,
  generic accessors and their abstract forms.
- Allow `defer` as a loop label, matching parser.c's label check that runs
  before its `defer` statement check: `defer: while (true) { break defer; }`,
  `defer: for (;;) { continue defer; }`,
  `defer: for (const x of xs) { break defer; }`,
  `defer: for (const k in o) { continue defer; }`,
  `defer: for await (const x of xs) { break defer; }` and
  `defer: do { break defer; } while (true);` parse while `defer: switch (x) {}`,
  `defer: { }`, `defer: x;`, `defer;`, `defer = 1;`, `defer.foo;` and
  `defer?.foo;` are rejected.
- Add corpus tests for `defer` labels on while, do, for, for-of, for-in and
  for-await loops, invalid `defer` label targets and bare `defer` statement
  errors.
- Allow nested `kind` and `delete` operands, matching parser.c's unary
  operand: `kind kind x`, `kind kind 1`, `kind kind { a: 1 }`,
  `kind kind new Box()`, `kind kind x.y`, `kind kind f()`,
  `kind kind x as T`, `kind kind x as T as U`, `kind kind x.y as T`,
  `kind kind x++`, `kind kind x?.y`, `kind kind delete x.y`,
  `kind delete x.y`, `kind delete x[0]`, `kind delete f().x`,
  `kind delete f()[0]`, `kind delete x.y.z`, `kind delete x.y[0]`,
  `kind delete x++.y`, `kind delete x++[0]`, `kind delete f<T>().x`,
  `kind delete x.y<T>().z`, `kind delete (x).y`, `kind delete(x) as T` and
  `kind delete(x).y as T` parse. `kind` is not a postfix base, so
  `kind delete x.y as T`, `kind delete x.y?.z`, `kind delete x.y++`,
  `kind delete x.y()`, `kind delete true.x`, `kind delete class.x`,
  `kind delete kind x.y` and `kind delete is x` are rejected.
- Add corpus tests for nested `kind` operands, `kind` with `as`, update and
  optional operands, `kind delete` operands, `kind delete` postfix chains and
  invalid `kind delete` operands and chains.
- Restrict a modified class member's name to non-keyword identifiers, matching
  parser.c's `member_follows` that accepts only a name, `async` or `*` after a
  modifier: `static default() {}`, `public default() {}`, `static static() {}`,
  `static get: f64;`, `static get() {}`, `static set() {}`,
  `static *default() {}`, `*default() {}`, `static constructor() {}`,
  `static async: f64;` and `abstract default(): void;` parse while
  `static class() {}`, `static if() {}`, `static true() {}`,
  `public class() {}`, `private if() {}`, `protected true() {}`,
  `abstract class();`, `abstract class: f64;`, `abstract if();`,
  `abstract true();`, `async class() {}`, `public async class() {}`,
  `async if() {}`, `static async class() {}`, `static async if() {}`,
  `static async *class() {}`, `*if() {}`, `*class() {}`, `static *class() {}`,
  `private *if() {}`, `private static class() {}`, `public static class() {}`,
  `static class: f64;`, `static class = 1;`, `static class?;`,
  `static if: f64;`, `static true: f64;`, `static class(): void {}`,
  `static get class() {}`, `private get class() {}`,
  `static set true(v: f64) {}`, `static abstract class();` and
  `abstract static class();` are rejected. Unmodified members keep keyword
  names: `class() {}`, `if() {}`, `true() {}`, `new: f64;` and
  `class: i32 = 1;` still parse.
- Add corpus tests for modified members with contextual names, modifiers before
  keyword method names, abstract before keyword member names, async before
  keyword member names, generator before keyword member names, modified fields
  with keyword names and modifier chains before keyword member names.
- Parse a module's leading runtime-tier attributes, matching
  compiler/modules.c's `scan_tier_attributes`: `#![no_std]`,
  `#![tier = "core"]`, `#![tier = "alloc"]`, `#![tier = "std"]`,
  `#![tier="core"]`, `#![ tier = "alloc" ]`, attributes after comments and
  blank lines and several attributes in one file parse; `#![other]`,
  `#![tier = "bogus"]`, `#![tier = core]`, `#![tier = 'alloc']`,
  `#![TIER = "alloc"]`, `#![tier]`, `#![tier "alloc"]`,
  `#![tier == "alloc"]`, `#![tier = "alloc" extra]`, `#![no_std extra]`,
  `#![no_std`, `#! [no_std]`, `#![no_std]]`, an attribute after a declaration
  and an attribute inside a block are rejected. The tier attributes are new in
  Tandem main after `e2f5bd4`, where 37 real sources (`std/web`, `std/net`,
  `lib/collections`, `lib/sql`, `lib/opentui`, `lib/ui` and the wasm fixtures)
  failed to parse.
- Add `test/corpus/attributes.txt` with the valid tier attribute forms, the
  valid forms with imports, exports and comments, and the malformed attribute
  value and placement errors, plus highlight captures for the attribute.
- Move the documented Tandem checkout to `b15da85`: 1383 of 1426 files parse
  cleanly, with 43 expected failures (22 `tests/negative/`, 16 `tests/cases/`
  and 5 `package.tdm` manifests).

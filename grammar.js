// Tree-sitter grammar for Tandem (.tdm).
//
// Written against compiler/lexer.c, compiler/parser.c and compiler/ast.h in
// Unanimous-Inc/tandem, not against the JavaScript grammar it looks like. The
// places where Tandem differs from JavaScript and the shape below follows
// Tandem:
//
//   * `fn` declares a function; there are no `function` or `var` keywords.
//   * Every statement ends with `;` -- a line break never terminates anything.
//   * `<<` and `>>` are not lexer tokens: the lexer emits two adjacent '<' or
//     '>' and the parser folds them into a shift. `>>>` is a single token.
//     Two adjacent '<' in a type therefore close two argument lists, which is
//     why this grammar spells shifts as characters rather than as tokens.
//   * `as` binds tighter than any binary or prefix operator and looser than a
//     postfix one: `!x as T` is `!(x as T)` and `x.y as T` is `(x.y) as T`.
//   * `abstract`, `interface`, `enum`, `type`, `defer`, `delete`, `mut`, `as`,
//     `from`, `default`, `static`, `get`, `set`, `private`, `public`,
//     `protected`, `extends`, `implements`, `kind`, `is`, `extern`, `load` and
//     `unsafe` are contextual: the lexer calls them names, so they can also be
//     identifiers.
//   * `kind` and `is` are the two operator words. `kind` is a prefix operator
//     only when what follows can be nothing but its operand; `is` is a binary
//     operator at relational precedence. Neither is a keyword.
//   * `extern "lib" fn name(...): T;` and `extern load "lib" fn ...;` declare C
//     functions; `unsafe { ... }` is the only place they may be called.
//   * A type name may be qualified: `flex.LayoutNode`, `web.Request`.
//   * A parameter may be a destructuring pattern, with a default on either a
//     parameter or a pattern slot.
//   * `switch` has no fallthrough, so each clause body is a statement list.
//   * Calls take named arguments: f(rows: 10).

const PREC = {
  assignment: 1,
  ternary: 2,
  nullish: 3,
  logical_or: 3,
  logical_and: 4,
  bitwise_or: 5,
  bitwise_xor: 6,
  bitwise_and: 7,
  equality: 8,
  relational: 9,
  shift: 10,
  additive: 11,
  multiplicative: 12,
  unary: 13,
  as: 14,
  update: 15,
  call: 16,
  member: 17,
  primary: 18,
  kind_call: 20,
  kind_member: 21,
};

// compiler/lexer.c's KEYWORDS table: these are tokens, not names. Contextual
// words (abstract, interface, enum, type, defer, delete, mut, as, from,
// default, static, get, set, private, public, protected, extends, implements,
// kind, is, extern, load, unsafe) are not here and still parse as identifiers.
const KEYWORDS = [
  'let', 'const', 'fn', 'return', 'if', 'else', 'while', 'do', 'for', 'of',
  'in', 'switch', 'case', 'break', 'continue', 'true', 'false', 'null',
  'undefined', 'async', 'await', 'yield', 'class', 'new', 'super', 'import',
  'export', 'throw', 'try', 'catch', 'finally',
];

// compiler/lexer.c's lex_escape: \x takes two hex digits, \u takes four hex
// digits or one to six in braces, and a \u escape may not name a surrogate
// half or a code point past U+10FFFF. A surrogate pair written as two \u
// escapes is one character. Every other escaped character is itself.
const HEX = '[0-9a-fA-F]';
const NON_SURROGATE_4 = `(?:[0-9a-cA-Ce-fE-F]${HEX}{3}|[dD][0-7]${HEX}{2})`;
const BRACED_CODEPOINT = `(?:${HEX}{1,3}|${NON_SURROGATE_4}|(?:0${NON_SURROGATE_4}|[1-9a-fA-F]${HEX}{4})|(?:0(?:0${NON_SURROGATE_4}|[1-9a-fA-F]${HEX}{4})|10${HEX}{4}))`;
const ESCAPE_SEQUENCE = new RegExp(
  [
    String.raw`\\[nrtbfv0e]`,
    String.raw`\\x[0-9a-fA-F]{2}`,
    String.raw`\\u\{${BRACED_CODEPOINT}\}`,
    String.raw`\\u(?:${NON_SURROGATE_4}|[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2})`,
    String.raw`\\[^xu]`,
  ].join('|')
);

function commaSep1(rule) {
  return seq(rule, repeat(seq(',', rule)));
}

// A parenthesised or bracketed list may be empty, but a lone comma is not a
// list with no items: parser.c rejects `f(,)`, `[,]` and `{,}`.
function commaList(rule) {
  return optional(seq(commaSep1(rule), optional(',')));
}

module.exports = grammar({
  name: 'tandem',

  extras: ($) => [/\s/, $.line_comment, $.block_comment],

  externals: ($) => [$._enum_value, $._type_alias_name, $._enum_name, $._enum_member_name, $._label_name, $._label_end, $._jump_label, $._block_open, $._borrow_amp, $._yield_stop],

  word: ($) => $.identifier,

  reserved: { global: ($) => [...KEYWORDS, 'constructor'] },

  conflicts: ($) => [
    [$.interface_declaration, $._reserved_identifier],
    [$._default_class_declaration, $._reserved_identifier],
    [$._default_function_declaration, $.function_expression],
    [$.generic_type, $.qualified_type],
    [$.shorthand_property_identifier_pattern, $.property_identifier],
    [$._pattern, $.primary_expression],
    [$.rest_pattern, $.primary_expression],
    [$.type_parameter, $.primary_expression],
    [$.primary_expression, $._name_parameter],
    [$.variable_declaration, $._pattern],
    [$.qualified_name],
    [$._pattern_key, $.property_identifier],
    [$._property_name, $.property_identifier],
    [$.for_in_statement, $._pattern],
    [$.function_type],
    [$._type, $.qualified_name],
    [$.object_pattern, $.object],
    [$._pattern_key, $._property_name, $.property_identifier],
    [$._pattern_key, $._property_name],
    [$._pattern_key, $._object_key],
    [$.variable_declaration_no_semi, $._pattern],
    [$.array_pattern, $.array],
    [$.function_declaration, $.function_expression],
    [$.enum_declaration],
    [$.function_type_parameters, $.parenthesized_type],
    [$.if_statement],
    [$.switch_body],
    [$.member_modifier, $._field_modifier],
    [$.member_modifier, $._accessor_modifier],
    [$.member_modifier, $._accessor_modifier, $._field_modifier],
    [$._static_modifier, $._field_modifier],
    [$._static_modifier, $._accessor_modifier, $._field_modifier],
    [$.class_member],
    [$._constructor_class_member, $._non_constructor_class_member],
    [$._non_constructor_class_member],
    [$.class_body],
    [$.primary_expression, $._parenthesized_target],
    [$.primary_expression, $._generic_callee],
    [$.primary_expression, $._parenthesized_generic_callee, $._name_parameter, $._parenthesized_target],
    [$._parenthesized_generic_callee, $._parenthesized_target],
    [$.primary_expression, $._plain_primary_expression],
    [$.call_expression, $._plain_call_expression],
    [$.member_expression, $._plain_member_expression],
    [$._generic_callee, $._plain_generic_callee],
    [$.primary_expression, $._generic_callee, $._plain_generic_callee],
    [$.expression, $._expression_without_kind],
    [$._expression_without_kind, $.update_expression],
    [$._postfix_update_expression, $._plain_postfix_update_expression],
    [$.expression, $._expression_without_assignment, $._expression_without_kind],
    [$._expression_without_assignment, $._expression_without_kind],
    [$.expression, $._expression_without_assignment],
    [$._expression_without_kind, $._plain_expression],
  ],

  rules: {
    // A leading `#![no_std]` or `#![tier = "core|alloc|std"]` line declares a
    // module's runtime tier. compiler/modules.c scans these before lexing and
    // blanks them, so they are only valid at the top of a file.
    source_file: ($) => seq(repeat($.attribute_item), repeat($._top_level)),

    attribute_item: ($) =>
      seq(
        '#![',
        choice(
          'no_std',
          seq('tier', '=', choice('"core"', '"alloc"', '"std"'))
        ),
        ']'
      ),

    _top_level: ($) =>
      choice($.import_statement, $.export_statement, $._statement),

    // ---- statements ------------------------------------------------------

    _statement: ($) =>
      choice(
        $.block,
        $.empty_statement,
        $.variable_declaration,
        $.if_statement,
        $.while_statement,
        $.do_statement,
        $.for_statement,
        $.for_in_statement,
        $.switch_statement,
        $.return_statement,
        $.throw_statement,
        $.try_statement,
        $.defer_statement,
        $.extern_declaration,
        $.unsafe_block,
        $.break_statement,
        $.continue_statement,
        $.function_declaration,
        $.class_declaration,
        $.interface_declaration,
        $.enum_declaration,
        $.type_alias_declaration,
        $.labelled_statement,
        $.expression_statement
      ),

    // A statement that starts with `{` is a block in parser.c, never an
    // object literal, so the brace is the scanner's own token: the shared `{`
    // token would let the parser read `{ a: 1 }` as an object expression
    // statement instead of a block whose label takes no non-loop body.
    block: ($) => seq($._block_open, repeat($._statement), '}'),

    empty_statement: ($) => ';',

    // let / const, either a name with an optional annotation and initialiser,
    // or a destructuring pattern that must have one.
    variable_declaration: ($) =>
      seq(
        field('kind', choice('let', 'const')),
        choice(
          seq(
            field('name', $._identifier),
            optional(seq(':', field('type', $._type))),
            optional(seq('=', field('value', $.expression)))
          ),
          seq(
            field('pattern', $._pattern),
            '=',
            field('value', $.expression)
          )
        ),
        ';'
      ),

    if_statement: ($) =>
      seq(
        'if',
        '(',
        field('condition', $.expression),
        ')',
        field('consequence', $._statement),
        optional(seq('else', field('alternative', $._statement)))
      ),

    while_statement: ($) =>
      seq('while', '(', field('condition', $.expression), ')', field('body', $._statement)),

    do_statement: ($) =>
      seq(
        'do',
        field('body', $._statement),
        'while',
        '(',
        field('condition', $.expression),
        ')',
        ';'
      ),

    for_statement: ($) =>
      seq(
        'for',
        '(',
        choice(
          ';',
          seq(field('initializer', $.variable_declaration_no_semi), ';'),
          seq(field('initializer', $.expression), ';')
        ),
        optional(field('condition', $.expression)),
        ';',
        optional(field('update', $.expression)),
        ')',
        field('body', $._statement)
      ),

    variable_declaration_no_semi: ($) =>
      seq(
        field('kind', choice('let', 'const')),
        choice(
          seq(
            field('name', $._identifier),
            optional(seq(':', field('type', $._type))),
            optional(seq('=', field('value', $.expression)))
          ),
          seq(field('pattern', $._pattern), '=', field('value', $.expression))
        )
      ),

    // for (const x of xs), for (const k in o), for await (const x of xs).
    // parser.c requires let/const and only allows a destructuring pattern
    // with `of`, not `in`.
    for_in_statement: ($) =>
      seq(
        'for',
        optional('await'),
        '(',
        choice('let', 'const'),
        choice(
          seq(
            field('left', $._identifier),
            optional(seq(':', field('type', $._type))),
            field('operator', choice('of', 'in'))
          ),
          seq(
            field('left', $._pattern),
            field('operator', 'of')
          )
        ),
        field('right', $.expression),
        ')',
        field('body', $._statement)
      ),

    switch_statement: ($) =>
      seq(
        'switch',
        '(',
        field('value', $.expression),
        ')',
        field('body', $.switch_body)
      ),

    // parser.c allows at most one default clause, anywhere in the switch.
    switch_body: ($) =>
      seq('{', repeat($.switch_case), optional($.switch_default), repeat($.switch_case), '}'),

    switch_case: ($) =>
      seq('case', field('value', $.expression), ':', repeat($._statement)),

    switch_default: ($) => seq('default', ':', repeat($._statement)),

    return_statement: ($) =>
      seq('return', optional(field('value', $.expression)), ';'),

    throw_statement: ($) => seq('throw', field('value', $.expression), ';'),

    // parser.c requires at least one of catch or finally: a bare `try {}` is
    // a parse error.
    try_statement: ($) =>
      seq(
        'try',
        field('body', $.block),
        choice(
          seq(
            'catch',
            optional(seq('(', field('parameter', $._identifier), ')')),
            field('handler', $.block),
            optional(seq('finally', field('finalizer', $.block)))
          ),
          seq('finally', field('finalizer', $.block))
        )
      ),

    // `defer` is the one contextual word the compiler treats as a statement
    // keyword unconditionally: at statement start it always begins a defer,
    // while inside an expression it is still an ordinary name.
    defer_statement: ($) =>
      seq('defer', choice(field('body', $.block), seq(field('body', $.expression), ';'))),

    // `extern "m" fn cos(x: f64): f64;` declares a C function; `extern load
    // "libz.so.1" fn ...` binds it through dlopen on first call. The signature
    // is written in C types, not Tandem ones.
    extern_declaration: ($) =>
      seq(
        'extern',
        optional('load'),
        field('library', $.string),
        'fn',
        field('name', $._identifier),
        field('parameters', $.extern_parameters),
        optional(seq(':', field('return_type', $.c_type))),
        ';'
      ),

    extern_parameters: ($) =>
      seq('(', commaList($.extern_parameter), ')'),

    // parser.c rejects 'void' as an extern parameter type: leave the
    // parameter off instead. It is still a valid return type.
    extern_parameter: ($) =>
      seq(field('name', $._identifier), ':', field('type', alias($._c_param_type, $.c_type))),

    c_type: ($) =>
      choice(
        'void',
        $._c_param_type
      ),

    _c_param_type: ($) =>
      choice(
        'bool',
        'i8',
        'u8',
        'i16',
        'u16',
        'i32',
        'u32',
        'i64',
        'u64',
        'f32',
        'f64',
        'cstring',
        'ptr'
      ),

    // `unsafe { ... }` is the only place a C function may be called.
    unsafe_block: ($) => seq('unsafe', field('body', $.block)),

    break_statement: ($) =>
      seq('break', optional(field('label', alias($._jump_label, $.identifier))), ';'),

    continue_statement: ($) =>
      seq('continue', optional(field('label', alias($._jump_label, $.identifier))), ';'),

    // parser.c checks for a label before it checks for `defer`, so `defer:` is
    // a loop label while a bare `defer;` is still a defer statement error.
    labelled_statement: ($) =>
      seq(
        field('label', alias($._label_name, $.identifier)),
        ':',
        field('body', choice($.for_statement, $.for_in_statement, $.while_statement, $.do_statement)),
        $._label_end
      ),

    expression_statement: ($) => seq($.expression, ';'),

    // async fn [*] name<T>(params): Ret { body }
    function_declaration: ($) =>
      seq(
        optional('async'),
        'fn',
        optional('*'),
        field('name', $._identifier),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    // `export default fn () {}` and `export default class {}` may omit the
    // name; parser.c allows that only for a default export.
    _default_function_declaration: ($) =>
      seq(
        optional('async'),
        'fn',
        optional('*'),
        optional(field('name', $._identifier)),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    // ---- classes ---------------------------------------------------------

    class_declaration: ($) =>
      seq(
        optional('abstract'),
        'class',
        field('name', $._identifier),
        optional(field('type_parameters', $.type_parameters)),
        optional(seq('extends', field('superclass', $.qualified_name), optional(field('type_arguments', $.type_arguments)))),
        optional(seq('implements', commaSep1(seq($.qualified_name, optional($.type_arguments))))),
        field('body', $.class_body)
      ),

    _default_class_declaration: ($) =>
      seq(
        optional('abstract'),
        'class',
        optional(field('name', $._identifier)),
        optional(field('type_parameters', $.type_parameters)),
        optional(seq('extends', field('superclass', $.qualified_name), optional(field('type_arguments', $.type_arguments)))),
        optional(seq('implements', commaSep1(seq($.qualified_name, optional($.type_arguments))))),
        field('body', $.class_body)
      ),

    // The `implements` half takes type arguments per interface in the parser;
    // they are written here on the qualified name so `implements Box<f64>`
    // parses too.
    class_body: ($) =>
      seq(
        '{',
        repeat(alias($._non_constructor_class_member, $.class_member)),
        optional(alias($._constructor_class_member, $.class_member)),
        repeat(alias($._non_constructor_class_member, $.class_member)),
        '}'
      ),

    // parser.c ties the member shape to its modifiers: an abstract method has
    // no body, an ordinary method has a block, and a field cannot be abstract,
    // async or a generator. A class has at most one constructor.
    class_member: ($) =>
      choice($._constructor_class_member, $._non_constructor_class_member),

    _constructor_class_member: ($) =>
      seq(repeat($.member_modifier), alias($._constructor_method_definition, $.method_definition)),

    _non_constructor_class_member: ($) =>
      choice(
        alias($._non_constructor_method_definition, $.method_definition),
        seq(
          repeat1(choice($.member_modifier, $._static_modifier)),
          alias($._modified_non_constructor_method_definition, $.method_definition)
        ),
        seq(
          repeat($.member_modifier),
          $._static_modifier,
          repeat(choice($.member_modifier, $._static_modifier)),
          alias($._constructor_method_definition, $.method_definition)
        ),
        seq(
          repeat(choice($.member_modifier, $._static_modifier)),
          $._generator_modifier,
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier)),
          alias($._generator_method_definition, $.method_definition)
        ),
        seq(
          $._generator_modifier,
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier)),
          alias($._generator_method_definition, $.method_definition)
        ),
        seq(
          repeat($.member_modifier),
          $._static_modifier,
          repeat(choice($.member_modifier, $._static_modifier)),
          $._generator_modifier,
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier)),
          alias($._constructor_generator_method_definition, $.method_definition)
        ),
        seq(
          repeat($.member_modifier),
          $._generator_modifier,
          repeat(choice($.member_modifier, $._generator_modifier)),
          $._static_modifier,
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier)),
          alias($._constructor_generator_method_definition, $.method_definition)
        ),
        seq(
          repeat(alias($._accessor_modifier, $.member_modifier)),
          alias($._accessor_definition, $.method_definition)
        ),
        $.field_definition,
        seq(
          repeat1(alias($._field_modifier, $.member_modifier)),
          alias($._modified_field_definition, $.field_definition)
        ),
        seq(
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier)),
          'abstract',
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier, 'abstract')),
          alias($._abstract_method_definition, $.method_definition)
        ),
        seq(
          repeat(choice($.member_modifier, $._generator_modifier)),
          $._static_modifier,
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier)),
          'abstract',
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier, 'abstract')),
          alias($._constructor_abstract_method_definition, $.method_definition)
        ),
        seq(
          repeat(choice($.member_modifier, $._generator_modifier)),
          'abstract',
          repeat(choice($.member_modifier, $._generator_modifier, 'abstract')),
          $._static_modifier,
          repeat(choice($.member_modifier, $._static_modifier, $._generator_modifier, 'abstract')),
          alias($._constructor_abstract_method_definition, $.method_definition)
        ),
        seq(
          repeat(choice($.member_modifier, $._static_modifier)),
          'abstract',
          repeat(choice($.member_modifier, $._static_modifier, 'abstract')),
          alias($._abstract_accessor_definition, $.method_definition)
        )
      ),

    member_modifier: ($) =>
      choice('async', 'private', 'public', 'protected'),

    _static_modifier: ($) => alias('static', $.member_modifier),

    _generator_modifier: ($) => alias('*', $.member_modifier),

    // parser.c only reads get/set as an accessor when the member is not a
    // generator, so `*get x()` is a field error rather than a getter.
    _accessor_modifier: ($) =>
      choice('static', 'async', 'private', 'public', 'protected'),

    _field_modifier: ($) =>
      choice('static', 'private', 'public', 'protected'),

    method_definition: ($) =>
      seq(
        field('name', $._property_name),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    _constructor_method_definition: ($) =>
      seq(
        field('name', alias('constructor', $.identifier)),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    _non_constructor_method_definition: ($) =>
      seq(
        field('name', $._non_constructor_property_name),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    // parser.c's member_follows accepts only a name, `async` or `*` after a
    // modifier, so a modified member's name cannot be a keyword: `static
    // class() {}` reads `static` as the member name and then fails on `class`.
    _modified_non_constructor_method_definition: ($) =>
      seq(
        field('name', $._modified_member_name),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    _accessor_definition: ($) =>
      seq(
        choice('get', 'set'),
        field('name', $._identifier),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    _generator_method_definition: ($) =>
      seq(
        field('name', $._modified_member_name),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    _constructor_generator_method_definition: ($) =>
      seq(
        field('name', alias('constructor', $.identifier)),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    // An abstract method has no body, and parser.c's bind_param_patterns
    // rejects a pattern parameter when there is no body to bind it in.
    _abstract_method_definition: ($) =>
      seq(
        field('name', $._modified_member_name),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', alias($._abstract_parameters, $.parameters)),
        optional(seq(':', field('return_type', $._type))),
        ';'
      ),

    _constructor_abstract_method_definition: ($) =>
      seq(
        field('name', alias('constructor', $.identifier)),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', alias($._abstract_parameters, $.parameters)),
        optional(seq(':', field('return_type', $._type))),
        ';'
      ),

    _abstract_accessor_definition: ($) =>
      seq(
        choice('get', 'set'),
        field('name', $._identifier),
        field('parameters', alias($._abstract_parameters, $.parameters)),
        optional(seq(':', field('return_type', $._type))),
        ';'
      ),

    _abstract_parameters: ($) =>
      seq('(', commaList(alias($._name_parameter, $.parameter)), ')'),

    field_definition: ($) =>
      seq(
        field('name', $._property_name),
        optional('?'),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $.expression))),
        ';'
      ),

    _modified_field_definition: ($) =>
      seq(
        field('name', $._modified_member_name),
        optional('?'),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $.expression))),
        ';'
      ),

    // ---- interfaces, enums, type aliases ---------------------------------

    interface_declaration: ($) =>
      seq(
        'interface',
        field('name', $._identifier),
        optional(field('type_parameters', $.type_parameters)),
        field('body', $.interface_body)
      ),

    interface_body: ($) => seq('{', repeat($.interface_member), '}'),

    interface_member: ($) =>
      choice(
        seq(
          field('name', $._property_name),
          optional('?'),
          field('parameters', $.interface_parameters),
          optional(seq(':', field('return_type', $._type))),
          ';'
        ),
        seq(
          field('name', $._property_name),
          optional('?'),
          optional(seq(':', field('type', $._type))),
          ';'
        )
      ),

    // Interface parameter lists may omit the name: (f64, string) => void.
    // parser.c also takes a rest marker, an optional `?` before the name, and
    // a trailing comma.
    interface_parameters: ($) =>
      seq(
        '(',
        commaList(
          seq(
            optional('...'),
            optional('?'),
            optional(seq(field('name', $._identifier), ':')),
            field('type', $._type)
          )
        ),
        ')'
      ),

    // parser.c accepts an empty enum body as well as a trailing comma.
    enum_declaration: ($) =>
      seq(
        'enum',
        field('name', alias($._enum_name, $.identifier)),
        '{',
        optional(seq(commaSep1($.enum_member), optional(','))),
        '}',
        optional(';')
      ),

    // parser.c accepts an enum value only when its numeric literal is an
    // integer in 32-bit range; the external scanner evaluates the literal and
    // aliases the accepted token back to `number`.
    enum_member: ($) =>
      seq(
        field('name', alias($._enum_member_name, $.identifier)),
        optional(seq('=', optional('-'), field('value', alias($._enum_value, $.number))))
      ),

    type_alias_declaration: ($) =>
      seq(
        'type',
        field('name', alias($._type_alias_name, $.identifier)),
        optional(field('type_parameters', $.type_parameters)),
        '=',
        field('value', $._type),
        ';'
      ),

    // ---- types -----------------------------------------------------------

    _type: ($) =>
      choice(
        $.union_type,
        $.array_type,
        $.tuple_type,
        $.function_type,
        $.primitive_type,
        $.generic_type,
        $.qualified_type,
        alias($._identifier, $.type_identifier),
        $.parenthesized_type
      ),

    union_type: ($) => prec.left(1, seq($._type, '|', $._type)),

    // An array type outranks the index-postfix reading of the same `[`, so
    // `y as f64[]` is a cast to an array rather than an index into a cast.
    array_type: ($) => prec.left(PREC.member, seq($._type, '[', ']')),

    tuple_type: ($) => seq('[', commaList($._type), ']'),

    // Concrete syntax only: `fn(f64, string): void` or `(a: f64) => void`.
    function_type: ($) =>
      choice(
        seq('fn', optional(field('parameters', $.function_type_parameters)), optional(seq(':', field('return_type', $._type)))),
        prec(2, seq(field('parameters', $.function_type_parameters), '=>', field('return_type', $._type)))
      ),

    // parser.c's parse_fn_type and parse_type_params both take a trailing
    // comma in a function type's parameter list.
    function_type_parameters: ($) =>
      seq('(', commaList(seq(optional(seq(field('name', $._identifier), ':')), field('type', $._type))), ')'),

    // The compiler's PRIMITIVE_TYPES table (compiler/parser.c). `number` and
    // `never` are not in it: the numeric types are the integer widths, f64 and
    // char, and the checker answers Unknown type for anything else.
    primitive_type: ($) =>
      choice(
        'i8',
        'u8',
        'i16',
        'u16',
        'i32',
        'u32',
        'i64',
        'u64',
        'f64',
        'char',
        'string',
        'boolean',
        'bool',
        'any',
        'void',
        'null',
        'undefined',
        'unknown',
        'cstring',
        'ptr'
      ),

    generic_type: ($) =>
      seq(field('name', $.qualified_name), field('type_arguments', $.type_arguments)),

    // A class or interface named through a namespace: `flex.LayoutNode`.
    qualified_type: ($) => seq(field('name', $.qualified_name)),

    qualified_name: ($) => seq($._identifier, repeat(seq('.', $._identifier))),

    type_arguments: ($) => seq('<', commaSep1($._type), '>'),

    type_parameters: ($) => seq('<', commaSep1($.type_parameter), '>'),

    type_parameter: ($) =>
      seq(
        field('name', $._identifier),
        optional(seq('extends', field('constraint', $._type)))
      ),

    parenthesized_type: ($) => seq('(', $._type, ')'),

    // ---- patterns --------------------------------------------------------

    _pattern: ($) => choice($.object_pattern, $.array_pattern, $._identifier),

    _binding_pattern: ($) => choice($.object_pattern, $.array_pattern),

    // parser.c requires a rest element to be last, with no comma after it;
    // a trailing comma is allowed only after an ordinary entry.
    object_pattern: ($) =>
      seq(
        '{',
        repeat(
          seq(
            choice(
              $.pair_pattern,
              $.object_assignment_pattern,
              $.shorthand_property_identifier_pattern
            ),
            ','
          )
        ),
        optional(
          choice(
            $.pair_pattern,
            $.object_assignment_pattern,
            $.shorthand_property_identifier_pattern,
            $.rest_pattern
          )
        ),
        '}'
      ),

    pair_pattern: ($) =>
      seq(field('key', $._pattern_key), ':', field('value', $._pattern), optional(seq('=', field('default', $.expression)))),

    object_assignment_pattern: ($) =>
      seq(field('key', $._identifier), '=', field('default', $.expression)),

    shorthand_property_identifier_pattern: ($) => $._identifier,

    rest_pattern: ($) => seq('...', field('value', $._identifier)),

    // A comma on its own is an elided slot: `const [, second] = pair`.
    // parser.c requires a rest element to be last and forbids a default on it.
    // Slots are separated by commas; two adjacent elements (`[p q]`) are not a
    // list, because the compiler's pattern loop only advances on a comma.
    array_pattern: ($) =>
      seq(
        '[',
        repeat(','),
        optional(
          choice(
            $.rest_pattern,
            seq(
              $.pattern_element,
              repeat(seq(repeat1(','), $.pattern_element)),
              choice(
                seq(repeat1(','), $.rest_pattern),
                repeat(',')
              )
            )
          )
        ),
        ']'
      ),

    pattern_element: ($) =>
      seq(
        $._pattern,
        optional(seq('=', field('default', $.expression)))
      ),

    _pattern_key: ($) =>
      choice($._identifier, $.string, $.number, $.property_identifier, $._keyword_name),

    // ---- expressions -----------------------------------------------------

    // Two levels, the way JavaScript's grammar does it, and for one concrete
    // reason: a declaration reads a bare `identifier` before its `: Type`, and
    // so would an expression, so a single flat rule makes the parser merge
    // those states and reject `a ? b : 3` while accepting `a ? 1 : 3`. Sending
    // every name-like and literal expression through primary_expression keeps
    // the two apart.
    expression: ($) =>
      choice(
        $.primary_expression,
        $.assignment_expression,
        $.ternary_expression,
        $.binary_expression,
        $.logical_expression,
        $.is_expression,
        $.in_expression,
        $.as_expression,
        $.kind_expression,
        $.unary_expression,
        $.update_expression,
        $.await_expression,
        $.yield_expression,
        $.borrow_expression,
        $.delete_expression,
        $.new_expression,
        $.function_expression,
        $.arrow_function
      ),

    // parser.c reads an assignment only at the top of an expression: a binary,
    // logical or prefix operator takes its operand from parse_unary, so
    // `a + b = 1` is an assignment whose target is `a + b` (rejected by
    // check_target) rather than `a + (b = 1)`. Parentheses, call arguments,
    // array and object entries, return and yield take a full assignment.
    _expression_without_assignment: ($) =>
      choice(
        $.primary_expression,
        $.ternary_expression,
        $.binary_expression,
        $.logical_expression,
        $.is_expression,
        $.in_expression,
        $.as_expression,
        $.kind_expression,
        $.unary_expression,
        $.update_expression,
        $.await_expression,
        $.yield_expression,
        $.borrow_expression,
        $.delete_expression,
        $.new_expression,
        $.function_expression,
        $.arrow_function
      ),

    // parser.c's `kind` is a unary expression, not a postfix base: `kind x.y`
    // is `kind (x.y)` and `kind x as T` is `kind (x as T)`. Parentheses are
    // what make a kind expression a member, index, optional or call object.
    _expression_without_kind: ($) =>
      choice(
        $.primary_expression,
        $.assignment_expression,
        $.ternary_expression,
        $.binary_expression,
        $.logical_expression,
        $.is_expression,
        $.in_expression,
        $.as_expression,
        $.unary_expression,
        alias($._postfix_update_expression, $.update_expression),
        $.await_expression,
        $.yield_expression,
        $.borrow_expression,
        $.new_expression,
        $.function_expression,
        $.arrow_function
      ),

    primary_expression: ($) =>
      choice(
        $.call_expression,
        $.member_expression,
        $.index_expression,
        $.optional_expression,
        $.parenthesized_expression,
        $._identifier,
        $.super_call,
        $.number,
        $.string,
        $.template_string,
        $.regex,
        $.true,
        $.false,
        $.null,
        $.undefined,
        $.array,
        $.object,
        $.import_expression
      ),

    // parser.c's check_target accepts only a name, a member or an index;
    // optional chains and every other expression are invalid targets.
    assignment_expression: ($) =>
      prec.right(
        PREC.assignment,
        seq(
          field('left', choice($._identifier, $.member_expression, $.index_expression, alias($._parenthesized_target, $.parenthesized_expression))),
          field('operator', choice('=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=')),
          field('right', $.expression)
        )
      ),

    ternary_expression: ($) =>
      prec.right(
        PREC.ternary,
        seq(
          field('condition', alias($._expression_without_assignment, $.expression)),
          // A token of its own, aliased to '?', the way the JavaScript grammar
          // does it: the ternary's question mark then cannot be confused with
          // the optional marker in `x?: T`, and `a ? b : 3` parses.
          alias($._ternary_qmark, '?'),
          // The consequence carries a precedence of its own so that a bare
          // identifier followed by ':' reduces to an expression here instead of
          // shifting into a declaration's `name: Type`. Without it,
          // `a ? b : 3` fails while `a ? 1 : 3` parses.
          field('consequence', $.expression),
          ':',
          field('alternative', $.expression)
        )
      ),

    logical_expression: ($) =>
      choice(
        prec.left(PREC.logical_or, seq(field('left', alias($._expression_without_assignment, $.expression)), field('operator', choice('||', '??')), field('right', alias($._expression_without_assignment, $.expression)))),
        prec.left(PREC.logical_and, seq(field('left', alias($._expression_without_assignment, $.expression)), field('operator', '&&'), field('right', alias($._expression_without_assignment, $.expression))))
      ),

    binary_expression: ($) => {
      const levels = [
        [['|'], PREC.bitwise_or],
        [['^'], PREC.bitwise_xor],
        [['&'], PREC.bitwise_and],
        [['==', '!=', '===', '!=='], PREC.equality],
        [['>', '<=', '>='], PREC.relational],
        [['+', '-'], PREC.additive],
        [['*', '/', '%'], PREC.multiplicative],
      ];
      return choice(
        // `<` also starts type arguments, so a primary left operand lets the
        // parser shift it without first reducing to expression; dynamic
        // precedence still prefers a generic call when both parses succeed.
        prec.left(
          PREC.relational,
          seq(field('left', choice(alias($._expression_without_assignment, $.expression), $.primary_expression)), field('operator', '<'), field('right', alias($._expression_without_assignment, $.expression)))
        ),
        ...levels.map(([ops, p]) =>
          choice(
            ...ops.map((op) =>
              prec.left(
                p,
                seq(field('left', alias($._expression_without_assignment, $.expression)), field('operator', op), field('right', alias($._expression_without_assignment, $.expression)))
              )
            )
          )
        ),
        // A shift is two adjacent '<' or '>' tokens, or one '>>>' token; the
        // lexer never produces '<<' or '>>' (compiler/lexer.c has no such
        // operator), so these are spelled as characters on purpose.
        prec.left(
          PREC.shift,
          seq(
            field('left', choice(alias($._expression_without_assignment, $.expression), $.primary_expression)),
            field('operator', seq('<', '<')),
            field('right', alias($._expression_without_assignment, $.expression))
          )
        ),
        prec.left(
          PREC.shift,
          seq(
            field('left', alias($._expression_without_assignment, $.expression)),
            field('operator', choice(seq('>', '>'), seq('>', '>', '>'))),
            field('right', alias($._expression_without_assignment, $.expression))
          )
        )
      );
    },

    // `is` is a binary operator word at relational precedence, the same slot
    // `instanceof` would take in JavaScript. It is not a keyword: `Object.is`
    // and `const is = false` still read as names.
    is_expression: ($) =>
      prec.left(
        PREC.relational,
        seq(field('left', alias($._expression_without_assignment, $.expression)), field('operator', $._is_word), field('right', alias($._expression_without_assignment, $.expression)))
      ),

    _is_word: ($) => 'is',

    in_expression: ($) =>
      prec.left(PREC.relational, seq(field('left', alias($._expression_without_assignment, $.expression)), 'in', field('right', alias($._expression_without_assignment, $.expression)))),

    // `expr as Type` asserts a type; it chains and binds tighter than any
    // binary or prefix operator, looser than postfix. parser.c's parse_unary
    // wraps parse_as around parse_unary_inner, and every prefix operator calls
    // parse_unary for its operand, so `!x as T` is `!(x as T)`. The value is a
    // postfix/primary expression, never a prefix or delete one: a prefix
    // operator's operand is where the `as` belongs, and `delete x.y as T` is
    // not a property or an index.
    as_expression: ($) =>
      prec.left(
        PREC.as,
        seq(
          field(
            'value',
            choice(
              $.primary_expression,
              $.new_expression,
              $.function_expression,
              $.update_expression,
              $.as_expression
            )
          ),
          prec(PREC.as, 'as'),
          field('type', $._type)
        )
      ),

    unary_expression: ($) =>
      prec(PREC.unary, seq(field('operator', choice('!', '-', '~')), field('argument', alias($._expression_without_assignment, $.expression)))),

    // `kind expr` is the prefix operator word (the compiler's replacement for
    // `typeof`). It is only the operator when what follows can be nothing but
    // its operand: a name, a literal, a keyword that cannot end a value, or
    // `{`. `kind(x)`, `kind[0]` and `kind - 1` are the program's own name, so
    // the operand starts at an atom and takes its postfix chain from there.
    kind_expression: ($) =>
      prec(
        PREC.unary,
        seq('kind', field('argument', choice($._kind_operand, alias($._kind_as, $.as_expression))))
      ),

    _kind_operand: ($) =>
      choice(
        $._kind_operand_plain,
        $.kind_expression,
        alias($._kind_delete, $.delete_expression)
      ),

    _kind_operand_plain: ($) =>
      choice(
        $._kind_atom,
        alias($._kind_call, $.call_expression),
        alias($._kind_member, $.member_expression),
        alias($._kind_index, $.index_expression),
        alias($._kind_optional, $.optional_expression),
        alias($._kind_update, $.update_expression)
      ),

    // `kind x as T` is `kind (x as T)`: the compiler's `kind` operand is a
    // full unary, so `as` wraps the operand before `kind` sees it. Nested
    // `kind` and `delete` operands are not bases for `as`: parser.c reads
    // `kind delete x.y as T` as `delete (x.y as T)` and rejects it.
    _kind_as: ($) =>
      prec.left(
        PREC.as,
        seq(
          field('value', choice($._kind_operand_plain, alias($._kind_as, $.as_expression))),
          prec(PREC.as, 'as'),
          field('type', $._type)
        )
      ),

    _kind_atom: ($) =>
      choice(
        $._identifier,
        $.number,
        $.string,
        $.regex,
        $.template_string,
        $.true,
        $.false,
        $.null,
        $.undefined,
        $.super_call,
        $.new_expression,
        $.function_expression,
        alias($._kind_arrow, $.arrow_function),
        $.await_expression,
        $.yield_expression,
        $.import_expression,
        $.object
      ),

    // The arrow forms `kind` may take as its operand: a single-name arrow, or
    // an `async` arrow (whose parameter list may be parenthesised). A bare
    // `(x) => ...` after `kind` is not the operator: the compiler reads `kind`
    // as a name and `(x)` as a call.
    _kind_arrow: ($) =>
      prec.right(
        2,
        choice(
          seq(
            field('parameter', alias($._identifier, $.arrow_parameter)),
            '=>',
            field('body', choice($.block, $.expression))
          ),
          seq(
            'async',
            choice(
              field('parameter', alias($._identifier, $.arrow_parameter)),
              seq(
                optional(field('type_parameters', $.type_parameters)),
                field('parameters', $.parameters),
                optional(seq(':', field('return_type', $._type)))
              )
            ),
            '=>',
            field('body', choice($.block, $.expression))
          )
        )
      ),

    _kind_call: ($) =>
      prec(
        PREC.kind_call,
        seq(
          field('function', $._kind_operand_plain),
          optional(field('type_arguments', $.type_arguments)),
          field('arguments', $.arguments)
        )
      ),

    _kind_member: ($) =>
      prec(
        PREC.kind_member,
        seq(field('object', choice($._kind_operand_plain, $.super)), '.', field('property', $._property_name))
      ),

    _kind_index: ($) =>
      prec(
        PREC.kind_member,
        seq(field('object', $._kind_operand_plain), '[', field('index', $.expression), ']')
      ),

    _kind_optional: ($) =>
      prec(
        PREC.kind_member,
        seq(
          field('object', $._kind_operand_plain),
          '?.',
          field('rest', choice($._property_name, seq('[', $.expression, ']'), $.arguments))
        )
      ),

    // `kind x++` is an update over a target: parser.c's parse_postfix calls
    // check_target on the operand, so a name, member or index — including an
    // optional member or index — is valid while a call, literal, `new` or
    // optional call is not.
    _kind_target: ($) =>
      choice(
        $._identifier,
        alias($._kind_member, $.member_expression),
        alias($._kind_index, $.index_expression),
        alias($._kind_optional_target, $.optional_expression)
      ),

    _kind_optional_target: ($) =>
      prec(
        PREC.kind_member,
        seq(
          field('object', $._kind_operand_plain),
          '?.',
          field('rest', choice($._property_name, seq('[', $.expression, ']')))
        )
      ),

    _kind_update: ($) =>
      prec.left(
        PREC.kind_member,
        seq(field('argument', $._kind_target), field('operator', choice('++', '--')))
      ),

    // `kind delete x.y`: parser.c starts the delete operator only when a name
    // follows it, and accepts only a member or index as the operand. The
    // chain may contain calls, indexes, members and postfix updates, but no
    // optional step or `as`, which would make the delete operand invalid.
    _kind_delete: ($) =>
      prec(
        PREC.kind_member,
        seq(
          'delete',
          field(
            'argument',
            choice(
              alias($._delete_member, $.member_expression),
              alias($._delete_index, $.index_expression)
            )
          )
        )
      ),

    _delete_primary: ($) =>
      choice(
        $._identifier,
        alias($._delete_call, $.call_expression),
        alias($._delete_member, $.member_expression),
        alias($._delete_index, $.index_expression),
        alias($._delete_update, $.update_expression)
      ),

    _delete_call: ($) =>
      choice(
        prec.dynamic(
          2,
          prec(
            PREC.kind_member + 1,
            seq(
              field(
                'function',
                choice($._identifier, alias($._delete_member, $.member_expression))
              ),
              field('type_arguments', $.type_arguments),
              field('arguments', $.arguments)
            )
          )
        ),
        prec(
          PREC.kind_member + 1,
          seq(
            field('function', $._delete_primary),
            field('arguments', $.arguments)
          )
        )
      ),

    _delete_member: ($) =>
      prec(
        PREC.kind_member + 1,
        seq(
          field('object', $._delete_primary),
          '.',
          field('property', $._property_name)
        )
      ),

    _delete_index: ($) =>
      prec(
        PREC.kind_member + 1,
        seq(
          field('object', $._delete_primary),
          '[',
          field('index', $.expression),
          ']'
        )
      ),

    _delete_update: ($) =>
      prec.left(
        PREC.kind_member + 1,
        seq(
          field(
            'argument',
            choice(
              $._identifier,
              alias($._delete_member, $.member_expression),
              alias($._delete_index, $.index_expression)
            )
          ),
          field('operator', choice('++', '--'))
        )
      ),

    update_expression: ($) =>
      choice($._postfix_update_expression, $._prefix_update_expression),

    // parser.c reads a prefix update with parse_unary, so `++a.b` is `++(a.b)`
    // and `(++a).b` needs its parentheses. The postfix form is a postfix base
    // (`a++.b` parses), the prefix one is not, so the prefix rule stays out of
    // `_expression_without_kind`.
    _postfix_update_expression: ($) =>
      prec.left(
        PREC.update,
        seq(
          field('argument', choice($._identifier, $.member_expression, $.index_expression, alias($._parenthesized_target, $.parenthesized_expression))),
          field('operator', choice('++', '--'))
        )
      ),

    _prefix_update_expression: ($) =>
      prec.right(
        PREC.unary,
        seq(
          field('operator', choice('++', '--')),
          field('argument', choice($._identifier, $.member_expression, $.index_expression, alias($._parenthesized_target, $.parenthesized_expression)))
        )
      ),

    await_expression: ($) => prec(PREC.unary, seq('await', field('argument', alias($._expression_without_assignment, $.expression)))),

    yield_expression: ($) =>
      prec.right(
        PREC.unary,
        // parser.c's is_yield_stop: a bare `yield` is only allowed before
        // `;`, `)`, `}`, `]`, `,`, `:` or the end of input, so the scanner
        // confirms that before the grammar takes the no-argument reading.
        seq(
          'yield',
          optional('*'),
          choice(field('argument', $.expression), $._yield_stop)
        )
      ),

    borrow_expression: ($) =>
      // The ampersand is the scanner's token so that `&&` -- one token in
      // compiler/lexer.c -- cannot be read as two borrows.
      prec(PREC.unary, seq($._borrow_amp, optional('mut'), field('argument', alias($._expression_without_assignment, $.expression)))),

    // `delete` is the operator only when a name follows it and the chain ends
    // in a member or index (parser.c's `cur(p, 1)->type == TOK_NAME` check),
    // so `delete true.x` and `delete class.x` are not delete expressions and
    // `delete(x).y` is a call to a function named `delete`. `delete x` is not
    // a property or an index, and an optional step makes the operand invalid.
    delete_expression: ($) =>
      prec(
        PREC.kind_member,
        seq(
          'delete',
          field(
            'argument',
            choice(
              alias($._delete_member, $.member_expression),
              alias($._delete_index, $.index_expression)
            )
          )
        )
      ),

    // parser.c only reads call type arguments when the callee is a name or a
    // member expression, so `new ns.Box<f64>()` is not a generic call. The
    // callee is primary_expression rather than a narrower choice because the
    // parser must reduce a name to expression before `<` can be read as a
    // comparison; a narrower rule makes `a < b` shift `<` as type arguments.
    call_expression: ($) =>
      choice(
        prec.dynamic(
          2,
          prec(
            PREC.call,
            seq(
              field('function', $._generic_callee),
              field('type_arguments', $.type_arguments),
              field('arguments', $.arguments)
            )
          )
        ),
        prec(
          PREC.call,
          seq(
            field(
              'function',
              choice(
                $.primary_expression,
                $.new_expression,
                $.function_expression,
                alias($._plain_postfix_update_expression, $.update_expression)
              )
            ),
            field('arguments', $.arguments)
          )
        )
      ),

    _generic_callee: ($) =>
      choice(
        $._identifier,
        $.member_expression,
        alias($._optional_member_expression, $.optional_expression),
        alias($._parenthesized_generic_callee, $.parenthesized_expression)
      ),

    _optional_member_expression: ($) =>
      prec(PREC.member, seq(field('object', $.expression), '?.', field('rest', $._property_name))),

    // parser.c wraps a postfix chain in N_OPT_CHAIN when any `?.` appears in
    // it, so a parenthesized callee is a member only when its own postfix
    // spine has no optional step. `(a?.b.c)<T>(...)` is a comparison, while
    // `(a?.b).c<T>(...)` and `((a?.b).c)<T>(...)` are generic calls.
    _parenthesized_generic_callee: ($) =>
      seq(
        '(',
        choice(
          $._identifier,
          alias($._plain_member_expression, $.member_expression),
          alias($._parenthesized_generic_callee, $.parenthesized_expression)
        ),
        ')'
      ),

    _plain_member_expression: ($) =>
      prec(
        PREC.member,
        seq(
          field('object', choice(alias($._plain_expression, $.expression), $.super)),
          '.',
          field('property', $._property_name)
        )
      ),

    _plain_index_expression: ($) =>
      prec(
        PREC.member,
        seq(field('object', alias($._plain_expression, $.expression)), '[', field('index', $.expression), ']')
      ),

    _plain_call_expression: ($) =>
      choice(
        prec.dynamic(
          2,
          prec(
            PREC.call,
            seq(
              field('function', $._plain_generic_callee),
              field('type_arguments', $.type_arguments),
              field('arguments', $.arguments)
            )
          )
        ),
        prec(
          PREC.call,
          seq(
            field(
              'function',
              choice(
                alias($._plain_primary_expression, $.primary_expression),
                $.new_expression,
                $.function_expression
              )
            ),
            field('arguments', $.arguments)
          )
        )
      ),

    _plain_generic_callee: ($) =>
      choice(
        $._identifier,
        alias($._plain_member_expression, $.member_expression),
        alias($._parenthesized_generic_callee, $.parenthesized_expression)
      ),

    _plain_postfix_update_expression: ($) =>
      prec.left(
        PREC.update,
        seq(
          field(
            'argument',
            choice(
              $._identifier,
              $.member_expression,
              $.index_expression,
              alias($._parenthesized_target, $.parenthesized_expression)
            )
          ),
          field('operator', choice('++', '--'))
        )
      ),

    _plain_expression: ($) =>
      choice(
        alias($._plain_primary_expression, $.primary_expression),
        $.new_expression,
        $.function_expression,
        alias($._plain_postfix_update_expression, $.update_expression)
      ),

    _plain_primary_expression: ($) =>
      choice(
        alias($._plain_call_expression, $.call_expression),
        alias($._plain_member_expression, $.member_expression),
        alias($._plain_index_expression, $.index_expression),
        $.parenthesized_expression,
        $._identifier,
        $.super_call,
        $.number,
        $.string,
        $.template_string,
        $.regex,
        $.true,
        $.false,
        $.null,
        $.undefined,
        $.array,
        $.object,
        $.import_expression
      ),

    arguments: ($) =>
      seq('(', commaList(choice($.spread_element, $.named_argument, $.expression)), ')'),

    named_argument: ($) =>
      seq(field('name', $.property_identifier), ':', field('value', $.expression)),

    spread_element: ($) => seq('...', $.expression),

    // parser.c only allows `super` as the object of a member access or as a
    // call: `super` alone and `super?.x` are errors.
    member_expression: ($) =>
      prec(PREC.member, seq(field('object', choice(alias($._expression_without_kind, $.expression), $.super)), '.', field('property', $._property_name))),

    index_expression: ($) =>
      prec(PREC.member, seq(field('object', alias($._expression_without_kind, $.expression)), '[', field('index', $.expression), ']')),

    // a?.b, a?.[k], a?.()
    optional_expression: ($) =>
      prec(PREC.member, seq(field('object', alias($._expression_without_kind, $.expression)), '?.', field('rest', choice($._property_name, seq('[', $.expression, ']'), $.arguments)))),

    // parser.c only reads type arguments after a simple name, and only when
    // the matching '>' is followed by '(' (type_args_ahead). A qualified
    // constructor takes no type arguments.
    new_expression: ($) =>
      prec.right(
        PREC.member,
        choice(
          seq(
            'new',
            field('constructor', alias($._identifier, $.qualified_name)),
            field('type_arguments', $.type_arguments),
            field('arguments', $.arguments)
          ),
          seq(
            'new',
            field('constructor', $.qualified_name),
            repeat(choice(seq('.', field('property', $._property_name)), seq('[', field('index', $.expression), ']'))),
            optional(field('arguments', $.arguments))
          )
        )
      ),

    // fn name<T>(params): Ret { body }
    function_expression: ($) =>
      seq(
        optional('async'),
        'fn',
        optional('*'),
        optional(field('name', $._identifier)),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    // (params) => body, name => body, async (params) => body, <T>(params) => body.
    // parser.c does not accept type parameters on an async arrow.
    arrow_function: ($) =>
      prec.right(
        2,
        choice(
          seq(
            // The single-name form takes no return annotation: the parser only
            // reads one after a parenthesised parameter list, and allowing it
            // here is what let `a ? b : 3` be read as a ternary whose middle
            // was an arrow parameter's type.
            field('parameter', alias($._identifier, $.arrow_parameter)),
            '=>',
            field('body', choice($.block, $.expression))
          ),
          seq(
            'async',
            choice(
              field('parameter', alias($._identifier, $.arrow_parameter)),
              seq(
                field('parameters', $.parameters),
                optional(seq(':', field('return_type', $._type)))
              )
            ),
            '=>',
            field('body', choice($.block, $.expression))
          ),
          seq(
            optional(field('type_parameters', $.type_parameters)),
            field('parameters', $.parameters),
            optional(seq(':', field('return_type', $._type))),
            '=>',
            field('body', choice($.block, $.expression))
          )
        )
      ),

    parameters: ($) => seq('(', commaList($.parameter), ')'),

    // parser.c rejects `...` on a pattern and `?` on a destructuring
    // parameter: a rest parameter must be a name, and a pattern takes a
    // default instead of an optional marker.
    parameter: ($) => choice($._name_parameter, $._pattern_parameter),

    _name_parameter: ($) =>
      seq(
        optional('...'),
        field('name', $._identifier),
        optional('?'),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $.expression)))
      ),

    _pattern_parameter: ($) =>
      seq(
        field('pattern', $._binding_pattern),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $.expression)))
      ),

    parenthesized_expression: ($) => seq('(', $.expression, ')'),

    // parser.c's check_target unwraps parentheses, so `(a) = 1` and `((a)) = 1`
    // are targets while `(1) = 2` and `(a?.b) = 1` are not.
    _parenthesized_target: ($) =>
      seq(
        '(',
        choice(
          $._identifier,
          $.member_expression,
          $.index_expression,
          alias($._parenthesized_target, $.parenthesized_expression)
        ),
        ')'
      ),

    array: ($) => seq('[', commaList(choice($.spread_element, $.expression)), ']'),

    object: ($) =>
      seq(
        '{',
        commaList(choice($.spread_element, $.pair, $.shorthand_property_identifier)),
        '}'
      ),

    pair: ($) => seq(field('key', $._object_key), ':', field('value', $.expression)),

    shorthand_property_identifier: ($) => $.property_identifier,

    _ternary_qmark: ($) => '?',

    // `async` is a real keyword, but parser.c's expect_prop_name accepts it
    // as a member name: `class C { async: f64; }` and `class C { async() {} }`.
    // It takes only a name or keyword there, not a string or number: those are
    // object-literal and pattern keys, not member names. Keywords are reserved
    // as identifiers, so property names take them back through _keyword_name.
    _property_name: ($) =>
      choice($.property_identifier, $._identifier, $._keyword_name),

    _non_constructor_property_name: ($) =>
      choice($._non_constructor_identifier, $._keyword_name),

    _keyword_name: ($) =>
      alias(choice(...KEYWORDS), $.identifier),

    _object_key: ($) =>
      choice($._property_name, $.string, $.number),

    template_string: ($) =>
      seq(
        '`',
        repeat(
          choice(
            $.template_substitution,
            $.escape_sequence,
            $._template_chunk
          )
        ),
        '`'
      ),

    template_substitution: ($) => seq('${', $.expression, '}'),

    // Template text is any run without a backtick, a backslash or a `$`, and
    // a `$` that does not open `${` is text of its own: `\`a$\`` ends in a
    // dollar, and `$${x}` is a dollar beside a substitution. At `${` the
    // two-character substitution token wins over the one-character dollar.
    _template_chunk: ($) =>
      choice(
        token.immediate(prec(1, /[^`\\$]+/)),
        token.immediate(/\$/)
      ),

    // ---- modules ---------------------------------------------------------

    // A clause import always names its module with `from`; a side-effect
    // import is just the path string.
    import_statement: ($) =>
      choice(
        seq('import', $.import_clause, 'from', field('source', $.string), ';'),
        seq('import', field('source', $.string), ';')
      ),

    // Three forms only: named, namespace, default. Tandem has no
    // `import a, { b } from` combination.
    import_clause: ($) =>
      choice(
        seq('{', commaList($.import_specifier), '}'),
        seq('*', 'as', field('name', $._identifier)),
        field('name', $._identifier)
      ),

    import_specifier: ($) =>
      seq(field('name', $._identifier), optional(seq('as', field('alias', $._identifier)))),

    // `export default` takes a function, class, interface or expression, not
    // an enum, type alias or variable declaration (parser.c's parse_export).
    export_statement: ($) =>
      seq(
        'export',
        choice(
          seq(
            'default',
            choice(
              alias($._default_function_declaration, $.function_declaration),
              alias($._default_class_declaration, $.class_declaration),
              $.interface_declaration,
              seq($.expression, ';')
            )
          ),
          seq('*', optional(seq('as', field('name', $._identifier))), 'from', field('source', $.string), ';'),
          seq('{', commaList($.export_specifier), '}', optional(seq('from', field('source', $.string))), ';'),
          $._declaration
        )
      ),

    export_specifier: ($) =>
      seq(field('name', $._identifier), optional(seq('as', field('alias', $._identifier)))),

    // parser.c's parse_export accepts N_DECL but not N_DESTRUCTURE: an
    // exported `let`/`const` must name its binding.
    _export_variable_declaration: ($) =>
      seq(
        field('kind', choice('let', 'const')),
        field('name', $._identifier),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $.expression))),
        ';'
      ),

    _declaration: ($) =>
      choice(
        $.function_declaration,
        $.class_declaration,
        $.interface_declaration,
        $.enum_declaration,
        $.type_alias_declaration,
        alias($._export_variable_declaration, $.variable_declaration)
      ),

    import_expression: ($) =>
      seq('import', '(', field('source', $.expression), ')'),

    // ---- terminals -------------------------------------------------------

    // Words the compiler's lexer calls names but the grammar uses as
    // operators or markers. They are accepted as identifiers wherever a name
    // is expected, through `_identifier`.
    _reserved_identifier: ($) =>
      choice(
        'abstract',
        'interface',
        'enum',
        'type',
        'delete',
        'mut',
        'as',
        'from',
        'static',
        'get',
        'set',
        'private',
        'public',
        'protected',
        'extends',
        'implements',
        'kind',
        'is',
        'extern',
        'load',
        'unsafe'
      ),

    _identifier: ($) =>
      choice($.identifier, alias($._reserved_identifier, $.identifier), alias('constructor', $.identifier)),

    _non_constructor_identifier: ($) =>
      choice($.identifier, alias($._reserved_identifier, $.identifier)),

    // `async` is a keyword, but member_follows accepts it after a modifier and
    // expect_prop_name takes it as a member name when no `fn`, name or `*`
    // follows: `static async: f64;`, `static async() {}` and `*async() {}`.
    _modified_member_name: ($) =>
      choice($._non_constructor_identifier, alias('async', $.identifier)),

    identifier: ($) => /[A-Za-z_][A-Za-z0-9_]*/,

    // The same lexeme as `identifier`, kept as a separate symbol so a member
    // name can also be a keyword the way parser.c's expect_prop_name allows
    // (`obj.class`). It shares the identifier token instead of duplicating the
    // regular expression, which tree-sitter forbids next to `word`.
    property_identifier: ($) => $._identifier,

    // A `_` must sit between two digits of the literal's base: `1_`, `1__0`
    // and `0x_1` are rejected, matching compiler/lexer.c's lex_separator.
    number: ($) =>
      token(
        choice(
          /0[xX][0-9a-fA-F](_?[0-9a-fA-F])*/,
          /0[bB][01](_?[01])*/,
          /0[oO][0-7](_?[0-7])*/,
          /[0-9](_?[0-9])*(\.[0-9](_?[0-9])*)?([eE][+-]?[0-9](_?[0-9])*)?/
        )
      ),

    // One token, not a sequence of quote/characters/quote: between two tokens
    // tree-sitter allows extras, so as a sequence the `//` in "a//b" started a
    // line comment and the string ended early. URLs and paths make that the
    // most common string in the corpus.
    string: ($) =>
      choice(
        token(seq('"', repeat(choice(/[^"\\]/, ESCAPE_SEQUENCE)), '"')),
        token(seq("'", repeat(choice(/[^'\\]/, ESCAPE_SEQUENCE)), "'"))
      ),

    escape_sequence: ($) => token.immediate(ESCAPE_SEQUENCE),

    regex: ($) =>
      token(
        seq(
          '/',
          repeat1(choice(/[^/\\\[\n]+/, /\\[\s\S]/, seq('[', repeat(choice(/[^\]\\\n]/, /\\[\s\S]/)), ']'))),
          '/',
          optional(/[A-Za-z]+/)
        )
      ),

    line_comment: ($) => token(seq('//', /[^\n]*/)),

    // A block comment outranks a regular expression at the same position: both
    // can match `/* ... *` + `/`, and on a tie the longer/precedence order
    // decides. Inside an expression `/*` is never a regex, but at the start of a
    // statement the lexer cannot know that yet, so the precedence is explicit.
    block_comment: ($) => token(prec(2, seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'))),

    super: ($) => 'super',

    super_call: ($) => seq('super', $.arguments),

    true: ($) => 'true',

    false: ($) => 'false',

    null: ($) => 'null',

    undefined: ($) => 'undefined',
  },
});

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
//   * `as` binds tighter than any binary operator and looser than a prefix one.
//   * `abstract`, `interface`, `enum`, `type`, `defer`, `delete`, `mut`, `as`,
//     `from`, `default`, `static`, `get`, `set`, `private`, `public`,
//     `protected`, `extends` and `implements` are contextual: the lexer calls
//     them names, so they can also be identifiers.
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
  as: 13,
  unary: 14,
  update: 15,
  call: 16,
  member: 17,
  primary: 18,
};

function commaSep(rule) {
  return optional(seq(rule, repeat(seq(',', rule))));
}

function commaSep1(rule) {
  return seq(rule, repeat(seq(',', rule)));
}

module.exports = grammar({
  name: 'tandem',

  extras: ($) => [/\s/, $.line_comment, $.block_comment],

  word: ($) => $.identifier,

  conflicts: ($) => [
    [$.super, $.super_call],
    [$.block, $.object],
    [$.variable_declaration, $._pattern],
    [$._expression, $.parameter],
    [$.binary_expression, $.await_expression, $.call_expression],
    [$.binary_expression, $.unary_expression, $.call_expression],
    [$.binary_expression, $.borrow_expression, $.call_expression],
    [$.binary_expression, $.update_expression, $.call_expression],
    [$.binary_expression, $.yield_expression, $.call_expression],
    [$.binary_expression, $.delete_expression, $.call_expression],
    [$.qualified_name],
    [$._pattern_key, $.property_identifier],
    [$._property_name, $.property_identifier],
    [$.for_in_statement, $._pattern],
    [$.for_in_statement, $._pattern, $._expression],
    [$.binary_expression, $.call_expression],
    [$.primitive_type, $.null],
    [$.primitive_type, $.undefined],
    [$._type, $._expression],
    [$.qualified_name, $._expression],
    [$.function_type],
    [$._type, $.qualified_name],
    [$.object_pattern, $.object],
    [$._pattern_key, $._property_name, $.property_identifier],
    [$._pattern_key, $._property_name],
    [$.variable_declaration_no_semi, $._pattern],
    [$.array_pattern, $.array],
    [$._pattern, $._expression],
    [$.function_declaration, $.function_expression],
    [$.function_type_parameters, $.parameters],
    [$._type, $._expression, $.parameter],
    [$._type, $.parameter],
    [$.tuple_type, $.array],
    [$.type_parameter, $._expression],
    [$.rest_pattern, $._expression],
    [$.enum_declaration],
    [$.function_type_parameters, $.parenthesized_type],
    [$.function_type_parameters, $.parameter],
    [$.if_statement],
  ],

  rules: {
    source_file: ($) => repeat($._top_level),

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

    block: ($) => seq('{', repeat($._statement), '}'),

    empty_statement: ($) => ';',

    // let / const, either a name with an optional annotation and initialiser,
    // or a destructuring pattern that must have one.
    variable_declaration: ($) =>
      seq(
        field('kind', choice('let', 'const')),
        choice(
          seq(
            field('name', $.identifier),
            optional(seq(':', field('type', $._type))),
            optional(seq('=', field('value', $._expression)))
          ),
          seq(
            field('pattern', $._pattern),
            '=',
            field('value', $._expression)
          )
        ),
        ';'
      ),

    if_statement: ($) =>
      seq(
        'if',
        '(',
        field('condition', $._expression),
        ')',
        field('consequence', $._statement),
        optional(seq('else', field('alternative', $._statement)))
      ),

    while_statement: ($) =>
      seq('while', '(', field('condition', $._expression), ')', field('body', $._statement)),

    do_statement: ($) =>
      seq(
        'do',
        field('body', $._statement),
        'while',
        '(',
        field('condition', $._expression),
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
          seq(field('initializer', $._expression), ';')
        ),
        optional(field('condition', $._expression)),
        ';',
        optional(field('update', $._expression)),
        ')',
        field('body', $._statement)
      ),

    variable_declaration_no_semi: ($) =>
      seq(
        field('kind', choice('let', 'const')),
        choice(
          seq(
            field('name', $.identifier),
            optional(seq(':', field('type', $._type))),
            optional(seq('=', field('value', $._expression)))
          ),
          seq(field('pattern', $._pattern), '=', field('value', $._expression))
        )
      ),

    // for (const x of xs), for (k in o), for await (const x of xs).
    for_in_statement: ($) =>
      seq(
        'for',
        optional('await'),
        '(',
        optional(choice('let', 'const')),
        choice(
          seq(
            field('left', $.identifier),
            optional(seq(':', field('type', $._type)))
          ),
          field('left', $._pattern)
        ),
        field('operator', choice('of', 'in')),
        field('right', $._expression),
        ')',
        field('body', $._statement)
      ),

    switch_statement: ($) =>
      seq(
        'switch',
        '(',
        field('value', $._expression),
        ')',
        field('body', $.switch_body)
      ),

    switch_body: ($) => seq('{', repeat($.switch_case), '}'),

    switch_case: ($) =>
      choice(
        seq('case', field('value', $._expression), ':', repeat($._statement)),
        seq('default', ':', repeat($._statement))
      ),

    return_statement: ($) =>
      seq('return', optional(field('value', $._expression)), ';'),

    throw_statement: ($) => seq('throw', field('value', $._expression), ';'),

    try_statement: ($) =>
      seq(
        'try',
        field('body', $.block),
        optional(
          seq(
            'catch',
            optional(seq('(', field('parameter', $.identifier), ')')),
            field('handler', $.block)
          )
        ),
        optional(seq('finally', field('finalizer', $.block)))
      ),

    defer_statement: ($) =>
      seq('defer', choice(field('body', $.block), seq(field('body', $._expression), ';'))),

    break_statement: ($) =>
      seq('break', optional(field('label', $.identifier)), ';'),

    continue_statement: ($) =>
      seq('continue', optional(field('label', $.identifier)), ';'),

    labelled_statement: ($) =>
      seq(
        field('label', $.identifier),
        ':',
        field('body', choice($.for_statement, $.for_in_statement, $.while_statement, $.do_statement))
      ),

    expression_statement: ($) => seq($._expression, ';'),

    // async fn [*] name<T>(params): Ret { body }
    function_declaration: ($) =>
      seq(
        optional('async'),
        'fn',
        optional('*'),
        field('name', $.identifier),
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
        field('name', $.identifier),
        optional(field('type_parameters', $.type_parameters)),
        optional(seq('extends', field('superclass', $.qualified_name), optional(field('type_arguments', $.type_arguments)))),
        optional(seq('implements', commaSep1($.qualified_name))),
        field('body', $.class_body)
      ),

    // The `implements` half takes type arguments per interface in the parser;
    // they are written here on the qualified name so `implements Box<number>`
    // parses too.
    class_body: ($) => seq('{', repeat($.class_member), '}'),

    class_member: ($) =>
      seq(
        repeat($.member_modifier),
        choice($.method_definition, $.field_definition)
      ),

    member_modifier: ($) =>
      choice(
        'static',
        'abstract',
        'async',
        'private',
        'public',
        'protected',
        'get',
        'set',
        '*'
      ),

    method_definition: ($) =>
      seq(
        field('name', $._property_name),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        choice(field('body', $.block), ';')
      ),

    field_definition: ($) =>
      seq(
        field('name', $._property_name),
        optional('?'),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $._expression))),
        ';'
      ),

    // ---- interfaces, enums, type aliases ---------------------------------

    interface_declaration: ($) =>
      seq(
        'interface',
        field('name', $.identifier),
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

    // Interface parameter lists may omit the name: (number, string) => void.
    interface_parameters: ($) =>
      seq('(', commaSep(seq(optional('...'), optional(seq(field('name', $.identifier), ':')), field('type', $._type))), ')'),

    enum_declaration: ($) =>
      seq(
        'enum',
        field('name', $.identifier),
        '{',
        commaSep1($.enum_member),
        optional(','),
        '}',
        optional(';')
      ),

    enum_member: ($) =>
      seq(
        field('name', $.identifier),
        optional(seq('=', optional('-'), field('value', $.number)))
      ),

    type_alias_declaration: ($) =>
      seq(
        'type',
        field('name', $.identifier),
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
        alias($.identifier, $.type_identifier),
        $.parenthesized_type
      ),

    union_type: ($) => prec.left(1, seq($._type, '|', $._type)),

    array_type: ($) => prec.left(3, seq($._type, '[', ']')),

    tuple_type: ($) => seq('[', commaSep($._type), ']'),

    // Concrete syntax only: `fn(number, string): void` or `(a: number) => void`.
    function_type: ($) =>
      choice(
        seq('fn', optional(field('parameters', $.function_type_parameters)), optional(seq(':', field('return_type', $._type)))),
        prec(2, seq(field('parameters', $.function_type_parameters), '=>', field('return_type', $._type)))
      ),

    function_type_parameters: ($) =>
      seq('(', commaSep(seq(optional(seq(field('name', $.identifier), ':')), field('type', $._type))), ')'),

    primitive_type: ($) =>
      choice(
        'number',
        'string',
        'boolean',
        'bool',
        'any',
        'void',
        'null',
        'undefined',
        'unknown',
        'never'
      ),

    generic_type: ($) =>
      seq(field('name', $.qualified_name), field('type_arguments', $.type_arguments)),

    qualified_name: ($) => seq($.identifier, repeat(seq('.', $.identifier))),

    type_arguments: ($) => seq('<', commaSep1($._type), '>'),

    type_parameters: ($) => seq('<', commaSep1($.type_parameter), '>'),

    type_parameter: ($) =>
      seq(
        field('name', $.identifier),
        optional(seq('extends', field('constraint', $._type)))
      ),

    parenthesized_type: ($) => seq('(', $._type, ')'),

    // ---- patterns --------------------------------------------------------

    _pattern: ($) => choice($.object_pattern, $.array_pattern, $.identifier),

    object_pattern: ($) =>
      seq(
        '{',
        commaSep(
          choice(
            $.pair_pattern,
            $.object_assignment_pattern,
            $.rest_pattern
          )
        ),
        optional(','),
        '}'
      ),

    pair_pattern: ($) =>
      seq(field('key', $._pattern_key), ':', field('value', $._pattern), optional(seq('=', field('default', $._expression)))),

    object_assignment_pattern: ($) =>
      seq(field('key', $.identifier), '=', field('default', $._expression)),

    rest_pattern: ($) => seq('...', field('value', $.identifier)),

    array_pattern: ($) =>
      seq(
        '[',
        commaSep(choice($._pattern, $.rest_pattern)),
        optional(','),
        ']'
      ),

    _pattern_key: ($) =>
      choice($.identifier, $.string, $.number, $.property_identifier),

    // ---- expressions -----------------------------------------------------

    _expression: ($) =>
      choice(
        $.assignment_expression,
        $.ternary_expression,
        $.binary_expression,
        $.logical_expression,
        $.instanceof_expression,
        $.in_expression,
        $.as_expression,
        $.unary_expression,
        $.update_expression,
        $.await_expression,
        $.yield_expression,
        $.borrow_expression,
        $.delete_expression,
        $.call_expression,
        $.member_expression,
        $.index_expression,
        $.optional_expression,
        $.new_expression,
        $.function_expression,
        $.arrow_function,
        $.parenthesized_expression,
        $.identifier,
        $.this,
        $.super,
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

    assignment_expression: ($) =>
      prec.right(
        PREC.assignment,
        seq(
          field('left', $._expression),
          field('operator', choice('=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=')),
          field('right', $._expression)
        )
      ),

    ternary_expression: ($) =>
      prec.right(
        PREC.ternary,
        seq(
          field('condition', $._expression),
          '?',
          field('consequence', $._expression),
          ':',
          field('alternative', $._expression)
        )
      ),

    logical_expression: ($) =>
      choice(
        prec.left(PREC.logical_or, seq(field('left', $._expression), field('operator', choice('||', '??')), field('right', $._expression))),
        prec.left(PREC.logical_and, seq(field('left', $._expression), field('operator', '&&'), field('right', $._expression)))
      ),

    binary_expression: ($) => {
      const levels = [
        [['|'], PREC.bitwise_or],
        [['^'], PREC.bitwise_xor],
        [['&'], PREC.bitwise_and],
        [['==', '!=', '===', '!=='], PREC.equality],
        [['<', '>', '<=', '>='], PREC.relational],
        [['+', '-'], PREC.additive],
        [['*', '/', '%'], PREC.multiplicative],
      ];
      return choice(
        ...levels.map(([ops, p]) =>
          choice(
            ...ops.map((op) =>
              prec.left(
                p,
                seq(field('left', $._expression), field('operator', op), field('right', $._expression))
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
            field('left', $._expression),
            field('operator', choice(seq('<', '<'), seq('>', '>'), seq('>', '>', '>'))),
            field('right', $._expression)
          )
        )
      );
    },

    instanceof_expression: ($) =>
      prec.left(
        PREC.relational,
        seq(field('left', $._expression), 'instanceof', field('right', $._expression))
      ),

    in_expression: ($) =>
      prec.left(PREC.relational, seq(field('left', $._expression), 'in', field('right', $._expression))),

    // `expr as Type` asserts a type; it chains and binds tighter than any
    // binary operator (parser.c: parse_unary wraps parse_as around the operand).
    as_expression: ($) =>
      prec.left(PREC.as, seq(field('value', $._expression), 'as', field('type', $._type))),

    unary_expression: ($) =>
      prec(PREC.unary, seq(field('operator', choice('!', '-', '~', 'typeof')), field('argument', $._expression))),

    update_expression: ($) =>
      choice(
        prec.left(PREC.update, seq(field('argument', $._expression), field('operator', choice('++', '--')))),
        prec.right(PREC.unary, seq(field('operator', choice('++', '--')), field('argument', $._expression)))
      ),

    await_expression: ($) => prec(PREC.unary, seq('await', field('argument', $._expression))),

    yield_expression: ($) =>
      prec.right(
        PREC.unary,
        seq('yield', optional('*'), optional(field('argument', $._expression)))
      ),

    borrow_expression: ($) =>
      prec(PREC.unary, seq('&', optional('mut'), field('argument', $._expression))),

    delete_expression: ($) =>
      prec(PREC.unary, seq('delete', field('argument', $._expression))),

    call_expression: ($) =>
      choice(
        prec.dynamic(
          2,
          prec(
            PREC.call,
            seq(
              field('function', $._expression),
              field('type_arguments', $.type_arguments),
              field('arguments', $.arguments)
            )
          )
        ),
        prec(
          PREC.call,
          seq(field('function', $._expression), field('arguments', $.arguments))
        )
      ),

    arguments: ($) =>
      seq('(', commaSep(choice($.spread_element, $.named_argument, $._expression)), ')'),

    named_argument: ($) =>
      seq(field('name', $.property_identifier), ':', field('value', $._expression)),

    spread_element: ($) => seq('...', $._expression),

    member_expression: ($) =>
      prec(PREC.member, seq(field('object', $._expression), '.', field('property', $._property_name))),

    index_expression: ($) =>
      prec(PREC.member, seq(field('object', $._expression), '[', field('index', $._expression), ']')),

    // a?.b, a?.[k], a?.()
    optional_expression: ($) =>
      prec(PREC.member, seq(field('object', $._expression), '?.', field('rest', choice($._property_name, seq('[', $._expression, ']'), $.arguments)))),

    new_expression: ($) =>
      prec.right(
        PREC.member,
        seq(
          'new',
          field('constructor', $.qualified_name),
          optional(field('type_arguments', $.type_arguments)),
          repeat(choice(seq('.', field('property', $._property_name)), seq('[', field('index', $._expression), ']'))),
          optional(field('arguments', $.arguments))
        )
      ),

    // fn name<T>(params): Ret { body }
    function_expression: ($) =>
      seq(
        optional('async'),
        'fn',
        optional('*'),
        optional(field('name', $.identifier)),
        optional(field('type_parameters', $.type_parameters)),
        field('parameters', $.parameters),
        optional(seq(':', field('return_type', $._type))),
        field('body', $.block)
      ),

    // (params) => body, name => body, async (params) => body, <T>(params) => body
    arrow_function: ($) =>
      prec.right(
        2,
        seq(
          optional('async'),
          choice(
            field('parameter', $.identifier),
            seq(
              optional(field('type_parameters', $.type_parameters)),
              field('parameters', $.parameters)
            )
          ),
          optional(seq(':', field('return_type', $._type))),
          '=>',
          field('body', choice($.block, $._expression))
        )
      ),

    parameters: ($) => seq('(', commaSep($.parameter), ')'),

    parameter: ($) =>
      seq(
        optional('...'),
        field('name', $.identifier),
        optional('?'),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $._expression)))
      ),

    parenthesized_expression: ($) => seq('(', $._expression, ')'),

    array: ($) => seq('[', commaSep(choice($.spread_element, $._expression)), ']'),

    object: ($) =>
      seq(
        '{',
        commaSep(choice($.spread_element, $.pair, $.shorthand_property_identifier)),
        optional(','),
        '}'
      ),

    pair: ($) => seq(field('key', $._property_name), ':', field('value', $._expression)),

    shorthand_property_identifier: ($) => $.property_identifier,

    _property_name: ($) =>
      choice($.property_identifier, $.identifier, $.string, $.number),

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

    template_substitution: ($) => seq('${', $._expression, '}'),

    _template_chunk: ($) => token.immediate(prec(1, /([^`\\$]|\$[^{])+/)),

    // ---- modules ---------------------------------------------------------

    import_statement: ($) =>
      seq('import', choice($.import_clause, $.string), optional(seq('from', field('source', $.string))), ';'),

    // Three forms only: named, namespace, default. Tandem has no
    // `import a, { b } from` combination.
    import_clause: ($) =>
      choice(
        seq('{', commaSep($.import_specifier), optional(','), '}'),
        seq('*', 'as', field('name', $.identifier)),
        field('name', $.identifier)
      ),

    import_specifier: ($) =>
      seq(field('name', $.identifier), optional(seq('as', field('alias', $.identifier)))),

    export_statement: ($) =>
      seq(
        'export',
        choice(
          seq('default', choice($._declaration, seq($._expression, ';'))),
          seq('*', optional(seq('as', field('name', $.identifier))), 'from', field('source', $.string), ';'),
          seq('{', commaSep($.export_specifier), optional(','), '}', optional(seq('from', field('source', $.string))), ';'),
          $._declaration
        )
      ),

    export_specifier: ($) =>
      seq(field('name', $.identifier), optional(seq('as', field('alias', $.identifier)))),

    _declaration: ($) =>
      choice(
        $.function_declaration,
        $.class_declaration,
        $.interface_declaration,
        $.enum_declaration,
        $.type_alias_declaration,
        $.variable_declaration
      ),

    import_expression: ($) =>
      seq('import', '(', field('source', $._expression), ')'),

    // ---- terminals -------------------------------------------------------

    identifier: ($) => /[A-Za-z_][A-Za-z0-9_]*/,

    // The same lexeme as `identifier`, kept as a separate symbol so a member
    // name can also be a keyword the way parser.c's expect_prop_name allows
    // (`obj.class`). It shares the identifier token instead of duplicating the
    // regular expression, which tree-sitter forbids next to `word`.
    property_identifier: ($) => $.identifier,

    number: ($) =>
      token(
        choice(
          /0[xX][0-9a-fA-F][0-9a-fA-F_]*/,
          /0[bB][01][01_]*/,
          /0[oO][0-7][0-7_]*/,
          /[0-9][0-9_]*(\.[0-9][0-9_]*)?([eE][+-]?[0-9][0-9_]*)?/
        )
      ),

    string: ($) =>
      choice(
        seq('"', repeat(choice(/[^"\\]/, $.escape_sequence)), '"'),
        seq("'", repeat(choice(/[^'\\]/, $.escape_sequence)), "'")
      ),

    escape_sequence: ($) =>
      token.immediate(seq('\\', choice(/[0-7]{1,3}/, /x[0-9a-fA-F]{2}/, /u\{[0-9a-fA-F]+\}/, /u[0-9a-fA-F]{4}/, /[\s\S]/))),

    regex: ($) =>
      token(
        seq(
          '/',
          repeat(choice(/[^/\\\[\n]+/, /\\[\s\S]/, seq('[', repeat(choice(/[^\]\\\n]/, /\\[\s\S]/)), ']'))),
          '/',
          optional(/[A-Za-z]+/)
        )
      ),

    line_comment: ($) => token(seq('//', /[^\n]*/)),

    block_comment: ($) => token(seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/')),

    this: ($) => 'this',

    super: ($) => 'super',

    super_call: ($) => seq('super', $.arguments),

    true: ($) => 'true',

    false: ($) => 'false',

    null: ($) => 'null',

    undefined: ($) => 'undefined',
  },
});

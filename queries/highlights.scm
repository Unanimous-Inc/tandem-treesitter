; Syntax highlighting for Tandem (.tdm).
;
; The captures are the ones Neovim's default highlight groups and Zed both
; understand, so this one file serves the nvim plugin and zed-tandem. The bare
; keyword list comes from compiler/lexer.c's KEYWORDS array. Tandem's
; contextual words (abstract, interface, enum, type, defer, delete, mut, as,
; from, default, static, get, set, private, public, protected, extends,
; implements) are matched through the nodes they build, so they still read as
; identifiers where the program uses them as names.

; ---- identifiers ---------------------------------------------------------

; Every identifier is a variable unless a later, more specific rule says
; otherwise (a function name, a property, a type name, a parameter). The
; rules that name a more specific capture come after this one, so an editor
; that lets the last match win colours those instead.
(identifier) @variable

; ---- comments ------------------------------------------------------------

(line_comment) @comment
(block_comment) @comment

((line_comment) @comment.documentation
  (#match? @comment.documentation "^/{3}"))

; ---- keywords ------------------------------------------------------------

"fn" @keyword.function

[
  "async"
  "await"
  "yield"
] @keyword.coroutine

[
  "let"
  "const"
  "class"
  "interface"
  "enum"
  "type"
  "import"
  "export"
  "from"
  "if"
  "else"
  "while"
  "do"
  "for"
  "switch"
  "case"
  "return"
  "break"
  "continue"
  "throw"
  "try"
  "catch"
  "finally"
  "new"
  "extends"
  "implements"
] @keyword

"defer" @keyword

(switch_default "default" @keyword)
(export_statement "default" @keyword)

(member_modifier) @keyword.modifier

(class_declaration "abstract" @keyword.modifier)
(class_member "abstract" @keyword.modifier)

"mut" @keyword.modifier

"delete" @keyword.operator

[
  "in"
  "of"
  "as"
] @keyword.operator

(kind_expression "kind" @keyword.operator)

(is_expression "is" @keyword.operator)

(break_statement label: (identifier) @label)
(continue_statement label: (identifier) @label)
(labelled_statement label: (identifier) @label)

; ---- attributes ---------------------------------------------------------

(attribute_item "#![" @punctuation.special)
(attribute_item "no_std" @constant.builtin)
(attribute_item "tier" @keyword)
(attribute_item "=" @operator)
(attribute_item "]" @punctuation.bracket)
(attribute_item
  ["\"core\"" "\"alloc\"" "\"std\""] @string)

; ---- literals ------------------------------------------------------------

(true) @boolean
(false) @boolean

(null) @constant.builtin
(undefined) @constant.builtin

(number) @number

(string) @string

(template_string) @string

(escape_sequence) @string.escape

(regex) @string.regexp

(template_substitution
  "${" @punctuation.special
  "}" @punctuation.special)

; ---- types ---------------------------------------------------------------

(primitive_type) @type.builtin

(type_identifier) @type

(class_declaration
  name: (identifier) @type)

(interface_declaration
  name: (identifier) @type)

(enum_declaration
  name: (identifier) @type)

(type_alias_declaration
  name: (identifier) @type)

(type_parameter
  name: (identifier) @type)

(class_declaration
  superclass: (qualified_name (identifier) @type))

(class_declaration
  (qualified_name (identifier) @type))

(generic_type
  name: (qualified_name (identifier) @type))

(qualified_type
  (qualified_name (identifier) @type))

(new_expression
  constructor: (qualified_name (identifier) @constructor))

; ---- functions -----------------------------------------------------------

(function_declaration
  name: (identifier) @function)

(function_expression
  name: (identifier) @function)

(method_definition
  name: (_) @function)

(method_definition "get" @keyword)
(method_definition "set" @keyword)

(field_definition
  name: (_) @property)

(interface_member
  name: (_) @property)

(enum_member
  name: (identifier) @constant)

(call_expression
  function: (primary_expression
    (identifier) @function.call))

(call_expression
  function: (primary_expression
    (member_expression
      property: (_) @function.call)))

(call_expression
  function: (primary_expression
    (optional_expression
      rest: (property_identifier) @function.call)))

(call_expression
  function: (primary_expression
    (optional_expression
      rest: (identifier) @function.call)))

(call_expression
  function: (identifier) @function.call)

(call_expression
  function: (member_expression
    property: (_) @function.call))

(call_expression
  function: (optional_expression
    rest: (property_identifier) @function.call))

(call_expression
  function: (optional_expression
    rest: (identifier) @function.call))

((identifier) @function.builtin
  (#any-of? @function.builtin
    "println" "print" "eprintln" "eprint" "assert" "panic" "spawn"
    "coroutine" "parseInt" "parseFloat" "isFinite" "isNaN"))

; ---- parameters, bindings, members --------------------------------------

(parameter
  name: (identifier) @variable.parameter)

(interface_parameters
  name: (identifier) @variable.parameter)

(object_assignment_pattern
  key: (identifier) @property)

(shorthand_property_identifier_pattern
  (identifier) @variable)

(shorthand_property_identifier
  (property_identifier) @property)

(member_expression
  property: (_) @property)

(optional_expression
  rest: (property_identifier) @property)

(optional_expression
  rest: (identifier) @property)

(pair
  key: (_) @property)

(named_argument
  name: (property_identifier) @property)

(pair_pattern
  key: (_) @property)

(pair_pattern
  value: (identifier) @variable)

(pattern_element
  (identifier) @variable)

(rest_pattern
  value: (identifier) @variable)

(import_specifier
  name: (identifier) @variable)

(import_specifier
  alias: (identifier) @variable)

(import_clause
  "*" @operator)

(import_clause
  name: (identifier) @module)

(import_statement
  source: (string) @string.special)

(export_specifier
  name: (identifier) @variable)

(export_specifier
  alias: (identifier) @variable)

(export_statement
  source: (string) @string.special)

(import_expression
  source: (expression
    (primary_expression
      (string) @string.special)))

; ---- extern and unsafe ---------------------------------------------------

(extern_declaration "extern" @keyword)
(extern_declaration "load" @keyword)
(extern_declaration
  library: (string) @string.special)
(extern_declaration
  name: (identifier) @function)

(extern_parameter
  name: (identifier) @variable.parameter)

(c_type) @type.builtin

(unsafe_block "unsafe" @keyword)

(super) @variable.builtin

; `super(...)` is a `super_call` with a bare `'super'` token, not a `super`
; node, so the rule above does not reach it.
(super_call "super" @variable.builtin)

; ---- operators -----------------------------------------------------------

[
  "="
  "+="
  "-="
  "*="
  "/="
  "%="
  "&="
  "|="
  "^="
  "<<="
  ">>="
  ">>>="
  "=="
  "!="
  "==="
  "!=="
  "<"
  ">"
  "<="
  ">="
  "+"
  "-"
  "*"
  "/"
  "%"
  "!"
  "~"
  "&"
  "|"
  "^"
  "&&"
  "||"
  "??"
  "++"
  "--"
  "=>"
  "..."
] @operator

; ---- punctuation ---------------------------------------------------------
; Placed after the operator list on purpose: `<` and `>` are operators in an
; expression and brackets when they open or close a type argument list.

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

(type_arguments "<" @punctuation.bracket)
(type_arguments ">" @punctuation.bracket)
(type_parameters "<" @punctuation.bracket)
(type_parameters ">" @punctuation.bracket)

[
  ","
  ";"
  ":"
  "."
  "?."
] @punctuation.delimiter

(ternary_expression "?" @keyword.operator)
(ternary_expression ":" @keyword.operator)

(field_definition "?" @punctuation.delimiter)
(parameter "?" @punctuation.delimiter)
(interface_member "?" @punctuation.delimiter)
(interface_parameters "?" @punctuation.delimiter)

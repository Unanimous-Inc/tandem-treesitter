# Query coverage

Every named node type in `src/node-types.json` is either named in a query or listed here.

119 named node types; 86 appear by name in `queries/highlights.scm`, `queries/folds.scm`, `queries/injections.scm` or `queries/indents.scm`; the 33 below do not, and are not meant to:

## Statements whose keywords and punctuation are token rules: 11

`defer_statement`, `do_statement`, `empty_statement`, `expression_statement`, `return_statement`, `source_file`, `switch_statement`, `throw_statement`, `try_statement`, `variable_declaration`, `variable_declaration_no_semi`

## Expressions coloured through their children: 16

`arrow_function`, `arrow_parameter`, `as_expression`, `assignment_expression`, `await_expression`, `binary_expression`, `borrow_expression`, `delete_expression`, `in_expression`, `index_expression`, `logical_expression`, `parenthesized_expression`, `spread_element`, `unary_expression`, `update_expression`, `yield_expression`

## Type forms whose parts are captured (name, punctuation): 6

`array_type`, `function_type`, `function_type_parameters`, `parenthesized_type`, `tuple_type`, `union_type`


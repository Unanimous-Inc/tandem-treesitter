; Folds for Tandem. Anything with a `{...}` body, a bracketed literal, an
; argument list or a parameter list can be folded, plus a block comment that
; spans lines.

(block) @fold
(switch_body) @fold
(class_body) @fold
(interface_body) @fold

(object) @fold
(array) @fold
(object_pattern) @fold
(array_pattern) @fold
(arguments) @fold
(parameters) @fold
(interface_parameters) @fold
(extern_parameters) @fold
(type_parameters) @fold
(type_arguments) @fold

(block_comment) @fold

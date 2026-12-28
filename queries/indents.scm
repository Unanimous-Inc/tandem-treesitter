; Indents for Tandem. A node that opens a brace or a bracket indents the lines
; inside it and closes back to the line that opened it, which is what every
; tree-sitter indent query needs: one @indent.begin for the open, one
; @indent.end for the close.

[
  (block)
  (switch_body)
  (class_body)
  (interface_body)
  (object)
  (array)
  (object_pattern)
  (array_pattern)
] @indent.begin

[
  (arguments)
  (parameters)
  (interface_parameters)
  (extern_parameters)
] @indent.begin

[
  (if_statement)
  (while_statement)
  (for_statement)
  (for_in_statement)
  (switch_case)
] @indent.begin

; A closing `)`, `]` or `}` on its own line goes back to the line that opened
; the node it closes.
[
  "}"
  ")"
  "]"
] @indent.end

(block_comment) @indent.begin

; Copied verbatim from Unanimous-Inc/tandem-treesitter queries/folds.scm.
; Edit it there and re-run scripts/sync-queries.fish; this copy is what Neovim loads.
; Folds for Tandem. Anything with a `{...}` body, a bracketed literal, an
; argument list or a parameter list can be folded, plus a block comment that
; spans lines.

(block) @fold
(switch_body) @fold
(class_body) @fold
(interface_body) @fold

(object) @fold
(array) @fold
(arguments) @fold
(parameters) @fold
(type_parameters) @fold
(type_arguments) @fold

(block_comment) @fold

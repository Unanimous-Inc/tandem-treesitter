; Copied verbatim from Unanimous-Inc/tandem-treesitter queries/injections.scm.
; Edit it there and re-run scripts/sync-queries.fish; this copy is what Neovim loads.
; Injections for Tandem.
;
; Tandem source embeds no other language: a `.tdm` file is lexed end to end by
; compiler/lexer.c, and the only literal that carries structure of its own is a
; regular expression, which the highlights query captures as @string.regexp
; rather than injecting a separate grammar for.
;
; This file is here empty on purpose, because Neovim and Zed both look for it
; next to highlights.scm and folds.scm and a missing file makes a plugin's
; query set look incomplete. If Tandem ever grows an embedded language (SQL in
; a template tag, say), the rule belongs here.

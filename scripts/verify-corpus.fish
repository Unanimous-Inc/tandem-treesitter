#!/usr/bin/env fish
# Parse every Tandem source in a checkout with this grammar and report how many
# files parsed cleanly. This is the acceptance test for the grammar: a change
# that loses a file is a regression even when the diff looks harmless.
#
# A file "fails" when its tree contains an ERROR node or a MISSING node. Both
# are what a human means by "this file did not parse".
#
# Usage: scripts/verify-corpus.fish [TANDEM-CHECKOUT] [--cli PATH]
#        defaults: ../tandem, and `tree-sitter` on PATH

set -l here (cd (dirname (status filename)); and pwd)
set -l repo (realpath $here/..)
set -l checkout (realpath $repo/../tandem)
set -l cli tree-sitter

set -l i 1
while test $i -le (count $argv)
    switch $argv[$i]
        case --cli
            if test (math $i + 1) -gt (count $argv)
                echo "verify-corpus: --cli needs a path" >&2
                exit 2
            end
            set cli $argv[(math $i + 1)]
            set i (math $i + 2)
            continue
        case '-*'
            echo "verify-corpus: unknown option $argv[$i]" >&2
            exit 2
        case '*'
            set checkout (realpath $argv[$i])
    end
    set i (math $i + 1)
end

if not test -d $checkout
    echo "verify-corpus: no tandem checkout at $checkout" >&2
    exit 2
end

if not command -q $cli
    echo "verify-corpus: no tree-sitter CLI (install tree-sitter-cli, or pass --cli PATH)" >&2
    exit 2
end

set -l files (find $checkout -name '*.tdm' -type f | sort)

if test (count $files) -eq 0
    echo "verify-corpus: no .tdm files under $checkout" >&2
    exit 2
end

cd $repo
set -l list (mktemp)
set -l out (mktemp)
printf '%s\n' $files > $list

# One invocation parses the whole corpus: spawning the CLI once per file costs
# minutes on a checkout this size. --json-summary prints one line per failure
# and a JSON summary after it.
$cli parse --paths $list --json-summary > $out 2>/dev/null

set -l total (count $files)
set -l failed_lines (grep -E '\(ERROR|\(MISSING' $out | sort)
set -l failed (count $failed_lines)

printf 'checkout:   %s\n' $checkout
printf 'grammar:    %s\n' $repo
# The summary line only covers a file with an ERROR or MISSING node in it. A
# parse that recovers by inserting a missing token -- the module path of
# `import a from ;` is one -- prints no line there at all, so count the roots
# the CST pass marks as having errors and report any file the summary missed.
set -l cst (mktemp)
$cli parse -c --paths $list > $cst 2>/dev/null
set -l marked (grep -cE '^[0-9]+:[0-9]+[[:space:]]+-[[:space:]]+[0-9]+:[0-9]+[[:space:]]+•source_file' $cst)
rm -f $cst

printf 'files:      %d\n' $total
printf 'parsed:     %d\n' (math $total - $failed)
printf 'failed:     %d\n' $failed
printf 'marked:     %d\n' $marked
set -l recovered (math $marked - $failed)
printf 'recovered:  %d\n' $recovered
if test $recovered -gt 0
    printf '\n%d file(s) parsed only with a missing token the parser inserted; their roots are marked in `tree-sitter parse -c`.\n' $recovered
end
if test $failed -gt 0
    printf '\nfailed files:\n'
    for line in $failed_lines
        set -l parts (string split \t -- $line)
        set -l file (string trim $parts[1])
        set -l detail (string trim $parts[-1])
        printf '  %s\n' (string replace $checkout/ '' $file)
        printf '      %s\n' $detail
    end
    rm -f $list $out
    exit 1
end
if test $recovered -gt 0
    rm -f $list $out
    exit 1
end
rm -f $list $out

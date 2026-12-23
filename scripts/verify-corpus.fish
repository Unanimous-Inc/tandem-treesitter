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

for i in (seq (count $argv))
    switch $argv[$i]
        case --cli
            set cli $argv[(math $i + 1)]
        case '*'
            if not string match -q -- '-*' $argv[$i]
                set checkout (realpath $argv[$i])
            end
    end
end

if not test -d $checkout
    echo "verify-corpus: no tandem checkout at $checkout" >&2
    exit 2
end

if not command -q $cli
    echo "verify-corpus: no tree-sitter CLI (install tree-sitter-cli, or pass --cli PATH)" >&2
    exit 2
end

set -l files
for directory in benchmarks examples tests demos
    if test -d $checkout/$directory
        set files $files (find $checkout/$directory -name '*.tdm' -type f | sort)
    end
end

if test (count $files) -eq 0
    echo "verify-corpus: no .tdm files under $checkout" >&2
    exit 2
end

set -l failed 0
set -l failed_files
for file in $files
    # `parse --quiet` prints nothing for a clean tree and the ERROR positions
    # for a tree with one; the exit status is what says which it was.
    if not $cli parse --quiet $file >/dev/null 2>/tmp/tdm-parse-err
        set failed (math $failed + 1)
        set failed_files $failed_files $file
    end
end

printf 'checkout:   %s\n' $checkout
printf 'grammar:    %s\n' $repo
printf 'files:      %d\n' (count $files)
printf 'parsed:     %d\n' (math (count $files) - $failed)
printf 'failed:     %d\n' $failed
if test $failed -gt 0
    printf '\nfailed files:\n'
    for file in $failed_files
        printf '  %s\n' (string replace $checkout/ '' $file)
        $cli parse $file 2>/dev/null | rg -o 'ERROR|MISSING [a-z_]+' | sort | uniq -c | sed 's/^/      /'
    end
    exit 1
end

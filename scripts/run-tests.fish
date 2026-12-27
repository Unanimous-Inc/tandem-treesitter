#!/usr/bin/env fish
# Run the grammar's corpus tests. Pass --cli PATH to use a tree-sitter CLI that
# is not on PATH.
#
# Usage: scripts/run-tests.fish [--cli PATH]

set -l here (cd (dirname (status filename)); and pwd)
set -l repo (realpath $here/..)
set -l cli tree-sitter

set -l i 1
while test $i -le (count $argv)
    switch $argv[$i]
        case --cli
            if test (math $i + 1) -gt (count $argv)
                echo "run-tests: --cli needs a path" >&2
                exit 2
            end
            set cli $argv[(math $i + 1)]
            set i (math $i + 2)
            continue
        case '*'
            echo "run-tests: unknown argument $argv[$i]" >&2
            exit 2
    end
    set i (math $i + 1)
end

if not command -q $cli
    echo "run-tests: no tree-sitter CLI (install tree-sitter-cli, or pass --cli PATH)" >&2
    exit 2
end

cd $repo
$cli test

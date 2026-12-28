#!/usr/bin/env fish
# Check the editor queries. highlights.scm must compile, must capture text for
# every capture it makes (a zero-width node like an empty label name is a bug),
# and must colour the shapes below with the capture named beside them. Pass
# --cli PATH to use a tree-sitter CLI that is not on PATH.
#
# Usage: scripts/check-queries.fish [--cli PATH] [--corpus TANDEM]
#        --corpus also runs the four queries over the first 40 .tdm files in
#        that checkout's std/ and lib/ trees, so a query that breaks on real
#        code fails here and not in an editor.

set -l here (cd (dirname (status filename)); and pwd)
set -l repo (realpath $here/..)
set -l cli tree-sitter
set -l corpus ''

set -l i 1
while test $i -le (count $argv)
    switch $argv[$i]
        case --cli
            if test (math $i + 1) -gt (count $argv)
                echo "check-queries: --cli needs a path" >&2
                exit 2
            end
            set cli $argv[(math $i + 1)]
            set i (math $i + 2)
            continue
        case --corpus
            if test (math $i + 1) -gt (count $argv)
                echo "check-queries: --corpus needs a path" >&2
                exit 2
            end
            set corpus $argv[(math $i + 1)]
            set i (math $i + 2)
            continue
        case '*'
            echo "check-queries: unknown argument $argv[$i]" >&2
            exit 2
    end
    set i (math $i + 1)
end

if not command -q $cli
    echo "check-queries: no tree-sitter CLI (install tree-sitter-cli, or pass --cli PATH)" >&2
    exit 2
end

cd $repo

set -l tmp (mktemp -d)
set -l sample $tmp/sample.tdm
printf '%s\n' \
    'fn f(total: f64): Point {' \
    '    outer: while (true) {' \
    '        let x = total;' \
    '        break outer;' \
    '    }' \
    '    super();' \
    '    println(x);' \
    '    yield;' \
    '    let z = await load(x);' \
    '    let b = &mut total;' \
    '    let r = /ab/gi;' \
    '    let d = total - 1;' \
    '    fn inner(): void {}' \
    '}' > $sample

set -l failures 0

if not $cli query queries/highlights.scm $sample >$tmp/highlights.out 2>$tmp/highlights.err
    echo "check-queries: highlights.scm did not compile" >&2
    cat $tmp/highlights.err >&2
    exit 1
end

if $cli query queries/folds.scm $sample >/dev/null 2>$tmp/folds.err
else
    echo "check-queries: folds.scm did not compile" >&2
    cat $tmp/folds.err >&2
    exit 1
end

if $cli query queries/indents.scm $sample >$tmp/indents.out 2>$tmp/indents.err
else
    echo "check-queries: indents.scm did not compile" >&2
    cat $tmp/indents.err >&2
    exit 1
end

if $cli query queries/injections.scm $sample >/dev/null 2>$tmp/injections.err
else
    echo "check-queries: injections.scm did not compile" >&2
    cat $tmp/injections.err >&2
    exit 1
end

# A capture with no text colours nothing the user can see: the node is there
# but its span is empty, as a label name was before the scanner was fixed.
for line in (grep 'text: ' $tmp/highlights.out)
    if string match -q '*text: ``*' -- $line
        echo "check-queries: empty capture: $line" >&2
        set failures (math $failures + 1)
    end
end

if not string match -q -- '*indent.begin*' (cat $tmp/indents.out)
    echo "check-queries: indents.scm captures no indent point" >&2
    set failures (math $failures + 1)
end

for want in \
    'variable, .*text: `total`' \
    'variable.parameter, .*text: `total`' \
    'function, .*text: `f`' \
    'function.call, .*text: `println`' \
    'type, .*text: `Point`' \
    'label, .*text: `outer`' \
    'variable.builtin, .*text: `super`' \
    'keyword.coroutine, .*text: `yield`' \
    'keyword.coroutine, .*text: `await`' \
    'function.call, .*text: `load`' \
    'keyword.modifier, .*text: `mut`' \
    'string.regexp, .*text: `/ab/gi`' \
    'operator, .*text: `-`' \
    'function, .*text: `inner`'
    if not string match -rq -- $want (cat $tmp/highlights.out)
        echo "check-queries: highlights.scm never captures $want" >&2
        set failures (math $failures + 1)
    end
end

if test -n "$corpus"
    set -l files (find $corpus/std $corpus/lib -name '*.tdm' 2>/dev/null | sort | head -40)
    if test (count $files) -eq 0
        echo "check-queries: no .tdm files under $corpus/std or $corpus/lib" >&2
        exit 2
    end
    for q in highlights folds indents injections
        if not $cli query queries/$q.scm $files >/dev/null 2>$tmp/$q.corpus.err
            echo "check-queries: $q.scm failed on real files" >&2
            cat $tmp/$q.corpus.err >&2
            set failures (math $failures + 1)
        end
    end
end

rm -rf $tmp

if test $failures -gt 0
    exit 1
end

echo "check-queries: highlights, folds, indents and injections ok"

set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

check:
    npm run lint
    npm run ast
    npm run config:gate
    npm run coverage:gate
    npm run coverage:gate-dynamic
    npm run build
    just smoke

smoke:
    test "$(./result/scriptsie hello)" = "hello"
    bash -c 'rm -f stdout.txt stderr.txt; ./result/scriptsie >stdout.txt 2>stderr.txt; r=$?; test "$r" -eq 1; test ! -s stdout.txt; grep -q "usage:" stderr.txt; rm -f stdout.txt stderr.txt'
    test "$(./result/scriptsie --json '{"message":"hi"}')" = "hi"

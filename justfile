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
    test "$(printf 'typed\n' | ./result/scriptsie)" = "typed"
    test "$(./result/scriptsie --json '{"message":"hi"}')" = "hi"

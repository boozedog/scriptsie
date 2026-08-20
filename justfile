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
    test "$(printf 'typed\n' | ./result/scriptsie)" = "typed"
    test "$(./result/scriptsie --json '{"message":"hi"}')" = "hi"
    test "$(SCRIPTSIE_FAKE=1 ./result/scriptsie list the files)" = "Listed workspace entries."
    ! HOME="$(mktemp -d)" ./result/scriptsie missing-config-test 2>/dev/null

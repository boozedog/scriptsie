# scriptsie — coding-agent contract (scriptc TypeScript)

This repo is a **guardrails demo**: a tiny compiled CLI plus lint/AST/coverage gates for agents writing **scriptc** TypeScript.

## Stack

- **scriptc** (`0.0.31`) — compile `src/main.ts` to native `result/scriptsie`
- **oxlint** + **oxlint-tsgolint** — type-aware lint (`npm run lint`)
- **ast-grep** — AST bans (`npm run ast`)
- **just** — `just check` runs lint, AST, coverage, build, smoke

Develop inside the Nix flake: `nix develop` (clang, lld, node 24, just).

## MUST

- Keep `scriptc coverage src/main.ts` **fully static** (no dynamic remainder).
- Use the **local** `Result` union in `src/result.ts` (`_tag: "Ok" | "Err"`) and its **functions** (`ok`, `err`, `andThen`, `andThenAsync`).
- Pin or concretize generics so scriptc does not SC1090 on `_tag` reads (see `Ok<T>`, `Err<E>` aliases).
- Domain `async` functions MUST return `Promise<Result<T, E>>` (alias `Task<T, E>`).
- Use **tagged errors**: `class X extends Error { readonly _tag = "X" as const }`.
- Validate JSON with `JSON.parse(s) as { message: string }` plus runtime shape checks (scriptc validates the cast).
- Before `process.argv[i]`, check `process.argv.length` (arrays are dense; `argv[i] ?? fallback` traps).
- Run `just check` before handoff; it MUST exit 0.

## MUST NOT

- Pass `--dynamic` to scriptc.
- Import `effect`, `better-result`, `neverthrow`, `valibot`, `ts-pattern`, or other Result/Schema npm libraries.
- Use class-method Result APIs, `dual`, or `Symbol.iterator` for Result.
- Use `.then(` / `.catch(` chains or `new Promise(`.
- Use `as any`.
- Use `TaggedError("X")` factories — only tagged `class` errors.
- Add LLM calls in v1.
- `git commit` or `git push` without explicit human approval.

## CLI (v1)

```
scriptsie                         # interactive: echo stdin lines until EOF
scriptsie [message...]
scriptsie --json '{"message":"hi"}'
scriptsie --interactive           # same as no args
```

- No args (or `--interactive` / `-i`): read lines from stdin until EOF; echo each line to stdout (exit 0 on close).
- Args: join argv after program name with spaces → stdout, exit 0.
- `--json <string>`: parse `{ message: string }`, echo `message`; bad JSON/shape → tagged error, exit 1.

## Definition of done

- [x] `nix develop` provides clang, node, just
- [x] `just check` exits 0
- [x] `scriptc coverage` reports fully static for `src/main.ts`
- [x] `./result/scriptsie hello` → `hello`, exit 0
- [x] `./result/scriptsie` with piped stdin → echoes lines
- [x] `./result/scriptsie --json '{"message":"hi"}'` → `hi`

## Verify

```bash
nix develop
npm install
just check
```

## Static / island gates (automated)

`just check` enforces:

1. **`npm run config:gate`** — `package.json` and `justfile` MUST NOT pass `--dynamic` to `scriptc build` or `scriptc run`.
2. **`npm run coverage:gate`** — `scriptc coverage` output MUST contain `fully static`.
3. **`npm run coverage:gate-dynamic`** — `scriptc coverage --dynamic` MUST report `compile dynamically   0` (zero island sites).
4. **`npm run build`** — default `scriptc build` (no `--dynamic`); fails on SC2013 island imports.

## AST bans (ast-grep)

Rules in `rules/` forbid:

- `new Promise(`, `.then(`, `.catch(`, `as any` in `src/**/*.ts`
- imports from `effect`, `better-result`, `neverthrow`, `valibot`, `ts-pattern` in `src/**/*.ts`

`config:gate` (grep) blocks `--dynamic` on `scriptc build`/`run` in `package.json` and `justfile`.

No suppression comments in v1.

## Optional v2

A ts-morph “must consume Result” checker is optional. v1 relies on exhaustive `switch`, explicit return types, AST bans, and coverage gates.

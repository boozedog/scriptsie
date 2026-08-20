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
- Live HTTP MUST use `fetch` + `await` on `Response.json()` or `Response.text()`. scriptc `0.0.31` projects these as static.
- Live `fetch` MUST pass `signal: AbortSignal.timeout(<finite ms>)` (hardcode a constant in source, currently 120s in `src/openai.ts`). Do not add env vars or config fields for timeout in v0.
- Use **tagged errors**: `class X extends Error { readonly _tag = "X" as const }`.
- Validate JSON with `JSON.parse(s) as { message: string }` plus runtime shape checks (scriptc validates the cast).
- Before `process.argv[i]`, check `process.argv.length` (arrays are dense; `argv[i] ?? fallback` traps).
- Run `just check` before handoff; it MUST exit 0.

## MUST NOT

- Pass `--dynamic` to scriptc.
- Import `effect`, `better-result`, `neverthrow`, `valibot`, `ts-pattern`, or other Result/Schema npm libraries.
- Use class-method Result APIs, `dual`, or `Symbol.iterator` for Result.
- Use `.then(` / `.catch(` chains or `new Promise(`.
- Recursively `await` the same function.
- Import `node:http` / `node:https` or call `http.request` / `https.request`.
- Poll a closed-over flag that is only written from a callback (`waitFor`, `doneFlag`, equivalents).
- Use `as any`.
- Use `TaggedError("X")` factories — only tagged `class` errors.
- Read `OPENAI_API_KEY`, `OPENAI_MODEL`, or `SCRIPTSIE_MAX_STEPS` for product configuration.
- `git commit` or `git push` without explicit human approval.

## CLI (v0)

```
scriptsie                         # interactive: echo stdin lines until EOF
scriptsie [prompt...]             # agent loop (OpenAI Chat Completions)
scriptsie --json '{"message":"hi"}'
scriptsie --interactive           # same as no args
```

- No args (or `--interactive` / `-i`): read lines from stdin until EOF; echo each line to stdout (exit 0 on close).
- Args: join argv after program name with spaces → user prompt → agent loop; print final assistant text to stdout, exit 0.
- `--json <string>`: parse `{ message: string }`, echo `message`; bad JSON/shape → tagged error, exit 1.

## Config (v0)

Live agent runs read **`~/.scriptsie/config.json`** only:

```json
{
  "openai_api_key": "sk-...",
  "openai_base_url": "https://api.openai.com/v1",
  "model": "gpt-4o-mini",
  "max_steps": 8
}
```

| Field | Required | Default |
| --- | --- | --- |
| `openai_api_key` | yes (live run) | — |
| `openai_base_url` | no | `https://api.openai.com/v1` |
| `model` | no | `gpt-4o-mini` |
| `max_steps` | no | `8` |

Live Chat Completions requests use `POST {openai_base_url}/chat/completions` (default OpenAI host above). Invalid or non-http(s) `openai_base_url` → tagged `ConfigError`, exit 1.

Missing file, invalid JSON, or bad shape → tagged `ConfigError`, exit 1.

`just check` uses the in-process fake provider (`SCRIPTSIE_FAKE=1` in smoke); no config file or network required.

## Definition of done

- [x] `nix develop` provides clang, node, just
- [x] `just check` exits 0 (no config file, no API key)
- [x] Fake provider: scripted `list` tool_call → tool result → final text, no network
- [x] Missing/invalid `~/.scriptsie/config.json` on live prompt: tagged `ConfigError`, exit 1
- [x] Binary does not read `OPENAI_API_KEY` / `OPENAI_MODEL` / `SCRIPTSIE_MAX_STEPS`
- [x] `./result/scriptsie` with piped stdin → echoes lines
- [x] `./result/scriptsie --json '{"message":"hi"}'` → `hi`

## Verify

```bash
nix develop
npm install
just check
# optional live smoke: write ~/.scriptsie/config.json then
#   ./result/scriptsie list the files in this directory
```

## Static / island gates (automated)

`just check` enforces:

1. **`npm run config:gate`** — `package.json` and `justfile` MUST NOT pass `--dynamic` to `scriptc build` or `scriptc run`.
2. **`npm run coverage:gate`** — `scriptc coverage` output MUST contain `fully static`.
3. **`npm run coverage:gate-dynamic`** — `scriptc coverage --dynamic` MUST report `compile dynamically   0`, or (for native `fetch` live HTTP) `builds with --dynamic — no remaining blockers`. scriptc counts native `fetch`/`Response.text()` as island sites under the `--dynamic` audit even though default `scriptc build` is fully static.
4. **`npm run build`** — default `scriptc build` (no `--dynamic`); fails on SC2013 island imports.

## AST bans (ast-grep)

Rules in `rules/` forbid:

- `new Promise(`, `.then(`, `.catch(`, `as any` in `src/**/*.ts`
- recursively `await` the same function (`ban-async-self-await.yml`)
- `node:http` / `node:https` imports and `http.request` / `https.request` (`ban-node-https.yml`)
- imports from `effect`, `better-result`, `neverthrow`, `valibot`, `ts-pattern` in `src/**/*.ts`

`npm run ast` runs `sg scan` and `sg test --skip-snapshot-tests` on `rule-tests/`.

`config:gate` (grep) blocks `--dynamic` on `scriptc build`/`run` in `package.json` and `justfile`.

No suppression comments in v0.

## Optional v2

A ts-morph “must consume Result” checker is optional. v0 relies on exhaustive `switch`, explicit return types, AST bans, and coverage gates.

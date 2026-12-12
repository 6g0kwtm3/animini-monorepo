# AGENTS.md

Pointers for agents working in this repo. Behaviour lives in the files below — no generic LLM advice is loaded here every session.

## Review-time standards

- `CODING_STANDARDS.md` — behavioural guidelines (think before coding, simplicity, surgical changes, goal-driven execution). Review-time material, not a session-start read.

## Docs

- `docs/agents/` — domain language and docs pointer (`domain.md`), issue tracker and triage labels (`issue-tracker.md`, `triage-labels.md`), ESLint rule authoring gotchas (`eslint-rule-authoring.md`)
- `docs/adr/` — architectural decision records

## Check commands (from the repo root)

Task graphs, caching, and affected-since-base selection come from the `tasks` and `pipelines` sections of `pnpm-workspace.yaml`; `pnpm pipeline <name>` runs one.

- `pnpm check` — `pnpm pipeline check` (generate-code, then `tsrs` per package)
- `pnpm lint` — eslint, `--max-warnings 0` (note: the root script also passes `--fix`; a silent fix is not a pass)
- `pnpm lint:workspace` — `pnpm pipeline lint` (each package’s eslint)
- `pnpm test` — vitest over changed files vs `origin/master`
- `pnpm knip` — unused-export/dependency sweep
- `pnpm build`, `pnpm bench`, `pnpm test-e2e` — the matching `pnpm pipeline`

## Packages worth copying

- `packages/eslint-plugin-jsx/` — JSX ESLint plugin
- `packages/eslint-plugin-relay/` — Relay ESLint plugin
- `packages/eslint-plugin-json/` — newest example; `@eslint/json` rules

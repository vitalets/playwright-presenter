# Own eval framework vs promptfoo

Notes from building the skill evals (`evals/`) on promptfoo 0.127 and the headless Copilot CLI, researched 2026-12-03..08.
They answer one question: what would a purpose-built runner for agent-skill evals offer that promptfoo doesn't?

## Difficulties we hit

**promptfoo**

- By default, `promptfoo eval` runs every case against all configured providers, using the prompts assigned to each.
  The first provider has no special status. For day-to-day development, we want one provider selected by default
  for each developer, with an explicit way to run the full suite against all configured providers.
- Promptfoo `0.127.0` has no built-in environment variable that selects the default eval provider.
- No Copilot provider: the ACP provider with an `acp:copilot` preset is an open PR (promptfoo/promptfoo#12507). We wrote
  a provider that runs `copilot -p`.
- A custom provider returns no token usage or tool calls. Only the built-in Claude and Codex providers fill them in; for
  Copilot we'd parse `events.jsonl` ourselves.
- `copy_working_dir` deletes each workspace after assertions and before `afterEach`. There is no option to retain it or
  declare files to collect as artifacts. Output transforms run before assertions, but provider errors can skip them,
  so they cannot reliably preserve a partial recording.
- `beforeEach` runs before Promptfoo creates the copy. There is no hook to prepare the copied workspace before the agent
  starts, or to collect artifacts from it before cleanup. We manage our own copy in `beforeEach` so we can apply case
  patches and snapshot the starting state, then save recordings and remove the copy in `afterEach`.
- `copy_working_dir: git` needs a clean git repo root, so evaluating an uncommitted app needs a snapshot repo (a nested
  repo). `copy` mode has no `workspaceDiff`, and rejects symlinks that point outside the dir.
- Setup is not explicit: an `extensions` entry is `file://path:function` with no arguments, and the function is called
  for every hook (it crashed on `beforeEach`, which has no `suite`). Inputs have to travel through the config's `env:`.
- `PROMPTFOO_CONFIG_DIR` can't be set in the config (read before it loads), so it lives in an `--env-file`. The config is
  found only in the current dir, or with `-c`.
- No assertion for files or the working dir. All of it is custom `javascript` assertions.
- Custom assertions can't get their own `type` name. Built-in types are a closed map (`ASSERTION_HANDLERS` in
  `src/assertions/index.ts`, keyed by a zod enum); an unknown `type` throws. Each use repeats `type: javascript` and
  `value: file://...`, or uses `$ref: 'shared.yaml#/files'` (checked on 0.127: works from case files, path relative to
  the config dir, sibling `config`, `metric` and `type: not-javascript` are kept). No issue asks for named custom
  types; the closest is promptfoo/promptfoo#7823 (`file://` for whole assertion objects). Draft issue: [promptfoo-issue-named-assertions.md](./promptfoo-issue-named-assertions.md).
- Heavy: about 670 MB of `node_modules`, 1 GB at the repo root with the Copilot binary. It runs in CI's `npm ci` too.

**The environment**

- `srt` (Anthropic sandbox runtime) can't run Chromium on macOS: no `mach-register` (sandbox-runtime #210, #598) and a
  blocked `sysctl` (#835). Linux works.
- Agent sessions land in the global store unless `COPILOT_HOME` points elsewhere. promptfoo documents no way to avoid
  that, and its Claude and Codex providers write to `~/.claude` and `~/.codex` by default.
- A subagent run (skill-creator style) shares the orchestrator's session, can't be sandboxed, and lost tokens and time
  because nothing captured them.
- `--no-ask-user` means the skill can't ask the user, so cases that need an answer can't be driven yet.
- The agent made the cases flaky: `broken-app` is meant to fail after exploration, but the agent restarts its own
  dev server and re-seeds the data, so the failure never happens. Open.
- Agents write `recordings/` into `app/`, and tools (`.playwright-cli/`) dirty the app dir, so "app unchanged" needed
  ignore rules.

## What an own framework could win

Only worth it if these matter more than promptfoo's viewer, caching, `--repeat`, filters and community.

1. **Skill-aware.** The skill under test is a first-class input: loaded explicitly, asserted as loaded (the `skill` tool
   call), and compared with the released version or with no skill. promptfoo has no skill concept outside its Claude
   provider.
2. **One trace for every agent.** Adapters (Copilot, Claude Code, Codex) normalise the session log into tool calls, tokens
   and duration, so assertions like "started the app once" or "at most 3 recordings" work the same everywhere, and
   cost and time regressions are tracked per case.
3. **Isolation by default.** Every run gets its own copy of the project, its own agent home (no sessions in your main
   list), its own port and browser session, and stays on disk for inspection. Runs can go in parallel.
4. **Run-dir assertions built in.** Files, diffs against the starting state, videos, and the agent's transcript, without
   writing glue per eval.
5. **Explicit setup and artifact collection.** A case is a folder with the prompt, fixture app and its mode, environment,
   and simulated user answers. Provide a hook after making the workspace copy and before starting the agent. Collect
   declared artifact paths before cleanup, including on agent errors, and let the caller retain the workspace.
6. **Light.** No LLM-eval stack (SQL parsers, PDF and Azure SDKs) in `devDependencies`; fits a repo whose product ships
   a few kilobytes.

## Cost and risk

- A viewer, repeat and flakiness stats, filtering, retries and CI output all have to be built or skipped.
- Agent CLIs change often; each adapter is ongoing maintenance.
- Today's gaps close from the other side: promptfoo's ACP PR, or a small provider that parses `events.jsonl`, may be
  enough. Revisit when a second agent or parallel runs are needed.

## Landscape, 2026-12-18

Existing tools checked for "Node-only, light, YAML cases, assertions as plain functions, temp dir plus private agent home".
None matches; the ones that come close are listed first. Web research unless marked as run.

| Tool                                                               | Built on                    | Why it doesn't fit                                                                                                             |
| ------------------------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [skillgrade](https://github.com/mgechev/skillgrade) 0.5.0 (run)    | own TS loop, no test runner | See the next section.                                                                                                          |
| [waza](https://microsoft.github.io/waza/) (Microsoft)              | Go CLI                      | YAML tasks and a fresh copied workspace per task, but Go, and its native executor runs Copilot only; other agents need Harbor. |
| [agent-eval](https://github.com/vercel-labs/agent-eval) (Vercel)   | Vitest                      | Node, but cases are TypeScript and runs go to Docker or Vercel Sandbox.                                                        |
| [Harbor](https://docs.harborframework.com/) / Terminal-Bench       | Python                      | Container-oriented; supports every agent and skill injection.                                                                  |
| [vitest-evals](https://github.com/getsentry/vitest-evals), evalite | Vitest                      | Grade LLM calls, not coding-agent CLIs. evalite is archived.                                                                   |
| Anthropic skill-creator, agentskills.io, OpenAI guidance           | none                        | Workflows and guidance, not runners.                                                                                           |
| promptfoo ACP provider (promptfoo/promptfoo#12507)                 | promptfoo                   | Still open; declines permission requests.                                                                                      |

Worth borrowing: with-skill vs without-skill comparison (skill-creator, agentskills.io), a named grader registry
(skillgrade), a fresh workspace copy per task (waza), `turns` for multi-step prompts and pass@k over repeated trials
(skillgrade).

### skillgrade, checked in detail

Closest to the goal: YAML tasks, a `local` provider that copies fixtures into a temp dir and runs the agent there, a
`command` agent for any CLI, repeated trials with pass@k, JUnit, CSV, Markdown and browser reports, an LLM rubric grader.
MIT, 740 stars, 37 MB installed. Run on 0.5.0 (commit `ab2afd7`, 2026-10-11) with a shell-script agent.

What works with a launcher of about 30 lines (a script that registers a grader and replaces the `local` provider through
`skillgrade/dist/...` imports, then starts the unmodified CLI):

- private agent home: the agent command is a shell string, so `COPILOT_HOME=... copilot ...` works per task, or the
  replaced provider injects it;
- artifacts: a `cleanup()` override copies files out before the temp dir is removed, also after a timeout;
- named graders: `type: file-exists` in YAML resolved to the registered grader;
- per-task env: a `VAR=value` prefix on a per-task `command`;
- patched files: a later `workspace` mapping overwrites an earlier one.

What stays open (no issue filed for any of it; drafts are in the session notes):

- a registered grader receives only `type`, `weight` and `input`: its other YAML keys are dropped in `resolveTask`, so
  the `files` config used by 28 of the 33 assertions here can't be passed;
- an unknown grader type is detected at grading time, after the paid agent run;
- a timeout rejects the promise but doesn't kill the agent; the script kept running after its workspace was removed;
- the README's `import { registerGrader } from 'skillgrade'` fails: `main` is the CLI file, exports nothing, and runs
  the CLI on import;
- deterministic grader scripts, rubrics and a generated `Dockerfile` are copied into the agent's workspace;
- no Copilot agent; the Codex agent passes `--full-auto`, removed from `codex exec` in openai/codex#36054 (2026-07-30),
  so it fails on current Codex; the `command` agent returns stdout only, no tool calls; token counts are
  `length / 4` estimates;
- scoring is a weighted average: a trial shows `PASS` at reward >= 0.5, `--ci` compares the mean with `threshold`
  (default 0.8), and without `--ci` failed checks never set a non-zero exit code; the nearest to "every check must pass"
  is `threshold: 1` with `--ci`;
- the prompt is written to a fixed `/tmp/.prompt.md` on the host (a side effect of one command-string channel shared with
  Docker) and not removed.

Activity: external PRs were merged within two weeks up to 2026-10-05, the three open feature issues from August have no
maintainer reply, no commits since 2026-10-11. Verdict: not mature enough to depend on; the glue needed is the same as
with promptfoo.

## Runner for an own framework

promptfoo uses no test runner (a hand-written loop over `async.forEachOfLimit`); skillgrade neither. Shape tried in
both candidates: one test per case generated from data, the agent run once per case, one subtest per assertion. Probed
on Node 24.18 and Vitest 5.1.2 with the same three cases: passes, agent crashes, agent hangs.

|                                                  | `node:test` CLI                                                                        | `node:test` `run()` API                             | Vitest 5                                                              |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| Cases generated in a loop, parallel with a limit | yes                                                                                    | yes                                                 | yes (`describe.concurrent`, `maxConcurrency`)                         |
| Per-case timeout aborts the agent (`signal`)     | yes                                                                                    | yes                                                 | yes                                                                   |
| Cleanup after crash or timeout                   | `finally`                                                                              | `finally`                                           | `onTestFinished`                                                      |
| Name filter on generated cases                   | `--test-name-pattern` works                                                            | `testNamePatterns` ignored with `isolation: 'none'` | `-t` works                                                            |
| Exit code on failure                             | set                                                                                    | not set                                             | set                                                                   |
| Zero matched cases                               | exit 0                                                                                 | n/a                                                 | exit 0                                                                |
| Retry a flaky case                               | no option                                                                              | no option                                           | `retry: n`                                                            |
| Repeat a case                                    | no option (`--test-rerun-failures` keys by source position, shared by generated cases) | same                                                | `repeats: n`                                                          |
| Per-assertion metadata in reports                | `t.diagnostic` text                                                                    | same                                                | `annotate` → JUnit `<property>`, HTML attachments                     |
| Reporters                                        | spec, dot, tap, junit, lcov                                                            | same                                                | default, dot, json, junit, tap, github-actions, html via `@vitest/ui` |
| Fixtures                                         | none                                                                                   | none                                                | `test.extend`                                                         |
| Install                                          | 0                                                                                      | 0                                                   | 39 MB, 35 packages                                                    |

Neither gives YAML loading, validation before the run, "zero matches is an error", the workspace copy, agent adapters
or a results dir; the framework owns those either way. Leaning: `node:test` through the CLI entry, all runner usage in
one module, and a switch to Vitest when `retry`, repeats with statistics or the HTML report with video attachments are
wanted (where vitest-evals and agent-eval landed). Playwright Test would give the HTML report, `--repeat-each` and
`--retries` for free but is a heavy dependency for other skill authors.

## Design sketch

- Node >= 22.18 (native TypeScript), one runtime dependency (`yaml`), no agent SDKs: adapters spawn the CLIs.
- Config in code (`evals.config.ts`): skill path, cases glob, workspaces dir, agents (`copilot({ model })`,
  `codex({ model })`), the assertion registry (name → function), defaults, declared `artifacts` globs, hooks
  `beforeAll`, `beforeAgent` (after the copy, before the agent), `afterAgent` (before cleanup, also on errors).
- Assertions: plain functions `(ctx, config)` that throw to fail, so any assertion library works. `ctx` has the final
  message, workspace dir, normalised `trace` (tool calls, tokens, duration), `changes()` against the post-setup baseline,
  case, agent and vars. An optional `validate(config)` runs at load time. Shipped through the same registry:
  `output-contains`, `files`, `unchanged`, `tool-called`, `skill-loaded`, `max-tokens`.
- Cases in YAML: `name`, `prompt` (with `{{skill}}` rendered per agent as `/name` or `$name`), `workspace`, `files`,
  `patch`, `env`, `vars`, `timeout`, `defaults: false`, `assert`. An assertion entry is an optional `name` plus one key
  that is a registered assertion name, its value the config.
- Validation before any agent starts: unknown keys, duplicate names, unknown workspace, unregistered assertion name,
  `validate` errors, a filter matching zero cases. A `check` command runs only this step (pre-commit).
- Per case: temp root with `workspace/` copy and `home/`; apply `files` and `patch`; copy the skill into the copy's
  skills dir; baseline snapshot; `beforeAgent`; adapter spawns the CLI with JSONL output, private home and the abort
  signal; trace normalised; assertions as subtests; `afterAgent`; artifacts collected; temp root removed unless `--keep`.
- Adapters v1: `copilot -p --output-format json` with `COPILOT_HOME`; `codex exec --json` with `CODEX_HOME`. Later:
  `claude -p --output-format stream-json` with `CLAUDE_CONFIG_DIR`. ACP not in v1: tool names and arguments are optional
  in the protocol, token accounting is a draft, the SDK is 5.5 MB with a `zod` peer, Claude and Codex need separate
  adapter packages; it is the route to simulated user answers (elicitation), so it returns as an optional adapter.
- CLI: `run [--case <regex>] [--agent <name|all>] [--skill <dir>] [--no-skill] [--repeat <n>] [--concurrency <n>]
  [--prompt <text>] [--keep] [--reporter <name>]` and `check`. Default agent: flag, then `EVALS_AGENT`, then the first
  configured.
- Results: `results/run-<N>/summary.json` and one folder per case with `result.json`, `output.md`, `transcript.jsonl`
  and the artifacts.

Phases: (0) a paid spike per agent to confirm which JSONL events carry tool calls and usage, and how Codex signs in with
a private `CODEX_HOME`; (1) core against a fake script agent, no paid runs; (2) Copilot and Codex adapters; (3) port the
3 assertions and 19 cases, compare one case on both stacks, remove `promptfoo` and `@openai/codex-sdk`; (4) optional:
repeat statistics, HTML report, dev vs released vs no-skill comparison, `claude` and ACP adapters, LLM judge,
extraction to a package.

Open decisions: runner; location (self-contained folder here, extracted later, vs own repo); YAML assertion syntax
(`name` plus one assertion key vs `type` and `config`); assertion contract (throw vs `{ pass, reason }`); Codex auth
with a private home (copy `auth.json`, require `CODEX_API_KEY`, or share `~/.codex`); tests for the framework itself.

Not addressed by any option: Chromium under `srt` on macOS, subagent runs, the agent restarting its own dev server, and
cases that need user answers until an ACP adapter exists.

## Draft issues for skillgrade

Not filed. Checked against v0.5.0 (`ab2afd7`, 2026-10-11) with `provider: local` on macOS. No existing issue covers
them; mgechev/skillgrade#37 (persist the agent's session) is the closest to the first.

### 1. Keep the workspace or collect declared files before cleanup

`EvalRunner.runSingleTrial` and `runMultiTurnTrial` call `provider.cleanup(workspace)` in `finally`, and the results dir
only receives the report JSON. Anything the agent produced (here: a video, a plan, a script) is gone when the trial ends,
so a failed trial can't be inspected. No flag, config key or hook changes this. Workarounds: the agent wrapper copies
files out before it exits, or `registerProvider('local', …)` with an overridden `cleanup()`.

Proposal:

```yaml
defaults:
  artifacts: # globs relative to the workspace, copied to <output>/results/<task>/trial-<n>/
    - recordings/**
  keep_workspace: on_failure # never (default) | on_failure | always
```

Collected in the same `finally`, before `cleanup`, so it also works after a timeout or a grader error.

### 2. Grader scripts, rubrics and the Dockerfile are copied into the agent's workspace

`prepareTempTaskDir` writes `tests/test*.sh` (the `run:` of every deterministic grader), `prompts/quality*.md` (every
rubric) and `environment/Dockerfile` into the task dir, and copies any directory a `run:` references. `LocalProvider.setup`
copies the whole task dir into the workspace, and the Docker image does `COPY . .` into `/workspace`. The agent can read
how it will be graded, and those files show up in any check of what the agent changed. Observed: the agent's `find .`
lists `./tests/test.sh` and `./environment/Dockerfile`.

Proposal: keep grader material out of the agent's working dir. Local: write it to a sibling dir and run deterministic
graders with the workspace as cwd and the script by absolute path. Docker: `putArchive` it into the container after the
agent has exited.

### 3. `codex` agent fails: `--full-auto` was removed from `codex exec`

`src/agents/codex.ts` runs `codex exec --full-auto --skip-git-repo-check --json --ephemeral`. Codex deprecated the flag
in openai/codex#20133 and removed it in openai/codex#36054 (2026-07-30). codex-cli 0.169.1 exits with
`error: unexpected argument '--full-auto' found`. The Codex docs: "`--full-auto` is no longer supported. Update scripts
to use `--sandbox workspace-write`".

Proposal: `--sandbox workspace-write` by default, with the sandbox mode configurable (a headed browser needs
`danger-full-access`).

### Further candidates

4. The README's `import { registerGrader, … } from 'skillgrade'` fails: `main` is the CLI file, which exports nothing
   and runs the CLI on import. The registries are only reachable through `skillgrade/dist/...`.
5. A custom grader receives only `type`, `weight` and `input`; the other keys of its YAML entry are dropped in
   `resolveTask`, so a registered grader can't be configured per use.
6. An unknown grader `type` is detected at grading time, after the agent has run.
7. A timeout rejects the promise but doesn't kill the agent; with `provider: local` it keeps running after its workspace
   is removed.
8. No per-task `env`; the only way is a per-task `command` with a `VAR=value` prefix.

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
- no built-in Copilot agent (its `acp` agent runs `copilot --acp`); the Codex agent passes `--full-auto`, removed from `codex exec` in openai/codex#36054 (2026-07-30),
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

Decision, 2026-12-19: no test runner. promptfoo and skillgrade don't use one either (promptfoo has a hand-written
loop over `async.forEachOfLimit`). Evals are few, slow, paid runs whose work happens in a child process (the agent), so
one Node process with a concurrency-limited pool runs them in parallel; worker isolation buys nothing. What a runner
offers is small to own: a name filter (where zero matches can be an error), an `AbortSignal` per case for timeouts,
`finally` for cleanup, the exit code, repeats with our own statistics. Runners also impose a test → subtest result model
keyed by source position, while evals need case × agent × trial with assertion results as data. `node:test` is used only
to test the framework itself.

The probe behind the decision, on Node 24.18 and Vitest 5.1.2 with three cases (passes, agent crashes, agent hangs):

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

Retries are deliberately left out: in evals a flaky case is a finding, measured with repeats (pass@k: at least one of
k trials passes; pass^k: all k pass, the measure of reliability), not hidden by a retry.

## Sandbox

Decision, 2026-12-19: a `sandbox` option with one value, `temp-dir`, the default. Each case gets a temp root with a
`workspace/` copy and a private agent `home/`; the agent runs on the host. Docker, the default in benchmark harnesses
(Harbor, agent-eval, skillgrade), doesn't fit skill evals here: an image per workspace with Node, `node_modules`,
Playwright browsers and agent CLIs (GBs, minutes to build), agent sign-in passed into the container, no headed Chrome
on macOS, and Docker (licensed Docker Desktop in larger companies) required from every consumer. What a temp dir
doesn't stop is the agent touching files outside its workspace; `srt` or a `docker` value can be added to the option
later.

## Agents

Decision, 2026-12-19: subscriptions only, no API keys. Checked on this machine with each CLI's sign-in status command
(no paid runs):

| Agent               | Private home        | Signed in with a private home                                                                                                                    |
| ------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Copilot 1.0.127     | `COPILOT_HOME`      | yes, `gh auth token` or `COPILOT_GITHUB_TOKEN` (used today)                                                                                      |
| Codex 0.169.1       | `CODEX_HOME`        | an empty home is "Not logged in"; a symlink to `~/.codex/auth.json` is "Logged in using ChatGPT" (a copy would diverge on token refresh)         |
| Claude Code 2.1.347 | `CLAUDE_CONFIG_DIR` | no: the claude.ai login is in the macOS Keychain under the default dir; needs `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` (subscription) |

A private home is required for Claude Code, not only tidy: with the default one the agent loads the user's own skills,
plugins, `CLAUDE.md` and hooks. `--bare` can't help, it skips the Keychain and needs an API key. Codex also has
`--ephemeral` and `--ignore-user-config`. Skills are looked up in different dirs (`.agents/skills/` for Copilot and
Codex, `.claude/skills/` for Claude Code), so the skill location is per agent. The CLIs are found on PATH, with an
optional `bin` per agent; the framework depends on none of them.

### ACP, checked and deferred

[Agent Client Protocol](https://agentclientprotocol.com/) is JSON-RPC over stdio between a client (an editor, or here
the eval runner) and an agent: `initialize`, `session/new` with a `cwd`, `session/prompt`, streamed `session/update`
notifications (messages, tool calls, plans), and `session/request_permission` that the client answers. State on
2026-12-19:

- Copilot: native, `copilot --acp`.
- Codex: `@agentclientprotocol/codex-acp` 2.16.1, 2.5 MB, depends on its own `@openai/codex` ^0.178 (not the installed
  CLI), ChatGPT sign-in supported.
- Claude Code: `@agentclientprotocol/claude-agent-acp` 0.118.1, 3.8 MB plus `@anthropic-ai/claude-agent-sdk`, which
  ships its own Claude Code. Subscription sign-in through it has changed several times in 2026
  ([claude-agent-acp#517](https://github.com/agentclientprotocol/claude-agent-acp/issues/517), open), so verify it.
- skillgrade 0.5.0 has an `acp` agent (`--acp-command="copilot --acp"`), so the "no Copilot agent" above holds only for
  its built-in agents.
- `@agentclientprotocol/sdk` 2.15.0 is 5.5 MB with `zod` and `@modelcontextprotocol/server` as peers. The client side
  needed here (four methods, one notification) is small enough to write without it.

What it gives: one adapter instead of three; tool calls streamed in one shape; permission requests answered by the
runner (no `--allow-all`-style flags per CLI); and elicitation, the route to cases with simulated user answers.
What it doesn't: the private home and the skill dir stay per agent (env and paths of the launched command); tool call
`kind`, `title` and `rawInput` are optional and agent-specific, so "skill loaded" or "started the app once" still need
per-agent matching; token usage is not settled in the protocol; Codex and Claude run through adapter packages that
pin their own agent versions, which differ from the CLIs users run.

Decision, 2026-12-19: no ACP in v1. Each agent needs its own adapter anyway (private home, skill dir, workspace
setup, sign-in), and the CLIs users run are the ones to test, not the versions pinned by `codex-acp` and
`claude-agent-acp`. Instead, an own minimal adapter interface borrows ACP's shape for the three agents: prepare the home
and skill dir, start a turn with a prompt (resuming the session for later turns), stream normalised events (message,
tool call, usage, session id), stop on the abort signal. The adapters spawn the CLIs: `copilot -p --output-format json`,
`codex exec --json`, `claude -p --output-format stream-json`. ACP returns as an optional adapter when simulated user
answers (elicitation) are needed. A paid spike, one run per agent on one case, confirms which events carry tool calls
and usage, and that subscription sign-in works with a private home.

## Design sketch

Decisions up to 2026-12-20. playwright-presenter is the first consumer; the framework is built inside this repo and
tested with `node:test`.

### Stack

Node >= 22.18 (native TypeScript), one runtime dependency (`yaml`), no agent SDKs, no test runner, `sandbox: temp-dir`.

### Layout

```
evals/
  evals.config.ts     # agents, projects, assertion registry, hooks, paths
  defaults.yaml       # workspace, vars, assert for every case
  cases/**/*.yaml     # found by glob; one case or a list of cases per file
  workspaces/<name>/  # fixture apps
  assertions/*.ts     # custom assertions, registered in the config
  results/            # gitignored
```

### Config in TypeScript

Code lives in the config, where `import`, helpers and logic computed at run time are available: agents, projects, the
assertion registry, hooks. Cases and defaults stay in YAML, so assertions are written the same way everywhere.

```ts
export default defineConfig({
  skills: ['../skills-dev/*'],
  cases: 'cases/**/*.yaml',
  workspaces: 'workspaces',
  defaults: 'defaults.yaml', // or an inline object of the same shape
  agents: { copilot: copilot({ model: 'claude-sonnet-5.5' }), codex: codex({ model: 'gpt-6-luna' }) },
  assertions: { 'video-size': videoSize },
  artifacts: ['recordings/**'],
  hooks: { beforeAgent, afterAgent },
  projects: [
    { name: 'presenter', cases: 'cases/!(public-site).yaml' },
    { name: 'public-site', cases: 'cases/public-site.yaml', defaults: 'public-site.defaults.yaml' },
    { name: 'released', skills: ['../skills/*'] },
  ],
});
```

- `skills`: dirs or globs. Each is copied into the workspace copy, in the dir the current agent reads skills from
  (`.agents/skills/` for Copilot and Codex, `.claude/skills/` for Claude Code). Set at the top level, per project or per
  case; `skills: []` is the no-skill baseline.
- Projects as in Playwright: the top level is the base, a project overrides any of it. Agents are not a project setting
  but their own dimension (in Playwright, browsers inside projects multiply the project list): a run is selected
  projects × selected agents × selected cases.
- Hooks: `beforeAll`, `beforeAgent` (after the copy, before the agent), `afterAgent` (before cleanup, also on errors).
  `artifacts` are collected after `afterAgent`, also when the agent failed.
- Splitting files: none inside YAML. Cases are found by glob, shared code is imported in the config, and what cases share
  goes in a defaults file or YAML anchors (`&name`, `*name`) within one file.

### Cases in YAML

```yaml
# cases/approve-plan.yaml: a file with one case; the name defaults to the file name
workspace: todo-app
turns:
  - user: "{{skill}} adding a todo. Show me the plan for approval before making the video."
    assert:
      - reply-contains: plan.md
      - file-exists: recordings/*/*/plan.md
      - file-not-exists: recordings/*/*/video.mp4
  - user: Approved, record it.
assert: # after the last turn, together with the defaults
  - file-exists: recordings/*/*/video.mp4
  - name: app untouched apart from the recordings
    unchanged: { ignore: [recordings] }
```

```yaml
# cases/scrolling.yaml: a list of cases; each needs a name
- name: scrolling (desktop)
  default: true
  vars: { videoWidth: 1280, videoHeight: 720 }
  user: |-
    {{skill}}
    - Record on desktop.
    - Seed 30 todos via the API.
  assert: &scrolling
    - file-contains: { path: <storage>/requests.log, contains: POST /api/todos 201 }
- name: scrolling (mobile)
  vars: { videoWidth: 390, videoHeight: 694 }
  user: …
  assert: *scrolling
```

- Multi-turn is the model: `turns` is a list of `{ user, assert }`, the agent's session resumed between turns. `user` and
  `assert` at the top level are a single turn; both forms in one case is an error. A user answer the agent waits for is
  the next turn.
- Case keys: `name`, `default`, `workspace`, `skills`, `vars`, `env`, `files`, `patch`, `timeout`, `defaults: false`
  (drops the defaults' assertions), `user` or `turns`, `assert`.
- `{{skill}}` renders the invocation per agent (`/name` or `$name`); `{{skill:<name>}}` when several skills are loaded.
- Names are any string, unique across the suite.
- Settings: the most specific wins (top level → project → defaults file → case → turn). Assertions add up: defaults +
  case + turn.
- `defaults.yaml` has the shape of a case without `name`, `user` and `turns`.

### Assertions

- An entry is an object with one key, a registered assertion name, whose value (scalar, list or object) is its config.
  An optional `name` labels it where the default label (key and value) isn't clear; `name` is reserved.
- Built-ins are granular: `reply-contains`, `file-exists`, `file-not-exists`, `file-contains`, `file-not-contains`,
  `unchanged`, `tool-called`, `skill-loaded`, `max-tokens`. Grouped shapes (e.g. `files: { exists, not-exists }`) are
  custom assertions of a project.
- A custom assertion is a plain function `(ctx, config)` with an optional `validate(config)` that runs at load time.
  `ctx` has the turn's final message, workspace dir, normalised `trace` (tool calls, tokens, duration), `changes()`
  against the post-setup baseline, case, agent and vars.

### Selection: one thing by default

The opposite of Playwright, which runs everything: an eval run is slow and paid, so a plain `evals run` runs one case,
on one agent, in one project.

- For agents, projects and cases alike: those marked `default: true` run; if none is marked, the first one does (first
  in the config, or first case found by the glob in the project).
- `--agent`, `--project`, `--case` select explicitly; each is repeatable, matches a plain case-insensitive substring of
  the name, and `*` selects all. `EVALS_AGENT` sets the agent for a developer.
- The full suite is asked for: `--project '*' --case '*' --agent '*'`.
- Files as positional arguments narrow the cases: `evals run cases/scrolling.yaml --case mobile`.

### Run

- Validation before any agent starts: unknown keys, duplicate names, unknown workspace or skill, unregistered assertion,
  `validate` errors, a selection matching nothing. `evals check` runs only this step (pre-commit).
- Per case × agent: temp root with `workspace/` copy and `home/`; apply `files` and `patch`; copy the skills; baseline
  snapshot; `beforeAgent`; each turn spawns the agent's CLI through its adapter, with the private home and the abort
  signal, then runs the turn's assertions; final assertions; `afterAgent`; artifacts collected; temp root removed unless
  `--keep`.
- CLI: `run [files…] [--project] [--case] [--agent] [--skills <dir>] [--repeat <n>] [--concurrency <n>]
  [--prompt <text>] [--keep] [--reporter <name>]` and `check`.
- Results: `results/run-<N>/summary.json` and one folder per case × agent with `result.json`, `output.md`,
  `transcript.jsonl` and the artifacts.
- Out of scope for now: an own HTML UI centred on evals, with reruns from it. The results format should serve it.

### Phases

(0) a spike, one paid run per agent, to confirm the JSONL events for tool calls and usage, session resume, and
subscription sign-in with a private home; (1) core against a fake script agent, no paid runs; (2) the Copilot, Codex and
Claude Code adapters; (3) port the assertions and 19 cases, compare one case on both stacks, remove `promptfoo` and
`@openai/codex-sdk`; (4) optional: repeat statistics, the HTML UI, dev vs released vs no-skill comparison, LLM judge,
extraction to a package.

Open decisions: location (self-contained folder here, extracted later, vs own repo); assertion contract (throw vs
`{ pass, reason }`).

Not addressed by any option: Chromium under `srt` on macOS, subagent runs, and the agent restarting its own dev server.

## Splitting YAML across files: conventions

Checked 2026-12-19; the chosen approach is discovery by glob (above). YAML itself has no include; anchors and the merge
key work within one file.

| Convention                      | Used in                                        | Behaviour                                           | Drawback                                           |
| ------------------------------- | ---------------------------------------------- | --------------------------------------------------- | -------------------------------------------------- |
| Custom tag `!include file.yaml` | Home Assistant (`!include_dir_list` …), PyYAML | value replaced by the file                          | custom parser schema; editors flag the unknown tag |
| `$ref: file.yaml#/pointer`      | JSON Schema, OpenAPI                           | object replaced by the referenced one               | sibling keys ignored (OpenAPI 3.0), no override    |
| Top-level `include:` list       | Docker Compose 2.20+, GitLab CI, Taskfile      | whole files merged into the root                    | top level only; conflict rules differ per tool     |
| `extends:`                      | tsconfig, ESLint (legacy), Compose, GitLab CI  | inherit a base, override keys                       | for reuse, not splitting                           |
| File reference in a string      | promptfoo `file://`, Serverless `${file(...)}` | string replaced by the file content                 | meaning depends on the field                       |
| `$import` key                   | skillgrade                                     | file, dir or glob merged in place, sibling keys win | own syntax                                         |
| Discovery by glob               | Playwright `testDir`, `kubectl apply -f dir/`  | the tool finds the files                            | none for cases                                     |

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

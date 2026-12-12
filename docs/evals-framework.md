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

# Agent notes

The evals run the dev skill through promptfoo; see [README.md](README.md). Each eval is a slow, paid agent run, so run one
only when the change really needs it (e.g. an edit to the skill or the presenter that the eval can show). Run a single eval
yourself, selected by its description:

```bash
npm run evals:run -- --filter-pattern add-todo
```

Ask the user to approve before running more than one eval, which includes the full set (`npm run evals:run` without a
filter) and `--repeat`.

# Agent notes

The `playwright-presenter` skill is in `.agents/skills/playwright-presenter`. It's a gitignored symlink to either
the dev skill (`skills-dev/playwright-presenter`) or the released one (`skills/playwright-presenter`). Switch it from
the repo root:

```bash
npm run switch-evals-skill -- dev   # default; also rebuilds the bundle
npm run switch-evals-skill -- prod
```

Always run evals with the dev skill. Before an eval, run `npm run switch-evals-skill -- dev`, so the symlink exists, points
at `skills-dev/` and has a fresh bundle. Switch to `prod` only when the user explicitly asks for the released skill,
and switch back to `dev` afterwards.

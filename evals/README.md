# Evals

By default, evals run over the dev version of the skill (`skills-dev`). To run over the released version, ask explicitly.

## Scenario: Adding a todo item (success)

```text
/playwright-presenter make a video of adding a todo "Buy milk".
App path: evals/app
```

## Scenario: Adding a todo item (bug)

```text
/playwright-presenter reproduce a bug: adding todo item fails
App path: evals/app
Open the todo page with `?adding-fails` and keep that parameter on reload.
```

## Scenario: Select with scroll

```text
/playwright-presenter for evals/app:

The scenario: prepopulate the list with 20 todos, so the scroll appears, and highlight the entire list showing that all todos are visible.
```

## Scenario: Multiple tabs

The "About" link under the todo card opens `about.html` in a new tab, so the video has to follow the popup.

```text
/playwright-presenter in evals/app record a video checking the about page, opened from the main page.
```

## Scenario: Failed to reproduce

With `?empty-after-first`, server returns empty list of todos, from the second request.

```text
/playwright-presenter 
- start the fresh evals/app 
- prepopulate 3 todos via api
- for navigations always use query param `?empty-after-first` 
- record a video of adding todo.
```

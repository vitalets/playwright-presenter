# Evals

By default, evals run over the dev version of the skill (`skills-dev`). To run over the released version, ask explicitly.

## Scenario: Add todo

```text
/playwright-presenter in the evals/app record a video of adding a todo "Buy milk".
```

## Scenario: Very long list

```text
/playwright-presenter for evals/app:

The scenario: prepopulate the list with 20 todos, so the scroll appears, and highlight the entire list showing that all todos are visible.
```

## Scenario: App walkthrough

```text
/playwright-presenter record a short walkthrough video showing the main features of evals/app.
```

## Scenario: About page in a new tab

The "About" link under the todo card opens `about.html` in a new tab, so the video has to follow the popup.

```text
/playwright-presenter in evals/app record a video checking the about page, opened from the main page.
```

## Failed scenario

With `?empty-after-first`, server returns empty list of todos, from the second request.

```text
/playwright-presenter 
- start the fresh evals/app 
- prepopulate 3 todos via api
- for navigations always use query param `?empty-after-first` 
- record a video of adding todo.
```

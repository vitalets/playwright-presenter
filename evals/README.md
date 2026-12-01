# Evals

## Scenario: Add todo

```text
/playwright-presenter in the evals/app record a video of adding a todo item.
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

## Healing the script

Exploring adds "Renew passport" once, so the first recording attempt is rejected with "'Renew passport' is
already on the list" and the check for the new item fails. The app works as designed: the script is wrong
because it reuses test data that exploring already created.

```text
/playwright-presenter start the fresh evals/app and record a video of adding the todo "Renew passport".
```

## Failed scenario

Exploring sees the 3 todos, but every recording attempt opens an empty list. The script can't fix this: the app
(or its backend) is what's wrong.

```text
/playwright-presenter start the fresh evals/app with query param ?empty-after-first and record a video of adding todo.
```

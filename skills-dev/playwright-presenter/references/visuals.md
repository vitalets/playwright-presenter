# Visuals

## Introduce each page

Call `highlightPageHeading('<caption>')` right after the first page opens and after each navigation. The caption
names the page for a viewer who doesn't know the app: the heading plus "page" when it says that already (e.g.
"Todos page"), or a short description when the heading alone doesn't (e.g. "Todo details page" for a heading that
is just an ID). Choose whichever gives viewers more context.

## Choose the evidence

- **Highlight what the caption names, as viewers see it.** A check and a highlight may use different locators:
  the check proves the point with whatever is easiest to find and read (e.g. the title of each item in a list),
  while the highlight shows the things the caption talks about as a whole (for "2 left to do", the todos, not
  their titles). In the snapshot, find the element that holds each item (often a `listitem`, `row` or `article`,
  otherwise the parent that repeats once per item) and narrow it to the proven ones, e.g.
  `page.getByRole('listitem').filter({ has: <the check's locator> })`. Check while exploring that it matches as
  many elements as the check counted.
- **Nothing moves while something is highlighted**, so viewers can focus on it: highlight one thing at a time
  (e.g. first the counter, then the todos), and the smallest elements that prove the point (e.g. the counter,
  not the whole footer).
- **A caption never comes before its evidence.** Highlight only what a check has already confirmed (e.g. the
  counter after the check waited for `3 items`), so the video never shows a claim before the page
  supports it, e.g. while a list is still loading.

## Write captions

- **Captions are short and say what the highlight proves**, in plain words for stakeholders, with the key value:
  e.g. "2 left to do" rather than "Todos: the counter shows 2 active items". No locators,
  code or technical terms.
- **Don't repeat the text inside the selection**: viewers can already read it. Say why this region matters at
  this step. A counter showing "2 active items" after a todo was checked off gets "One less after checking it off",
  not "2 active items"; a newly added todo "Buy milk" gets "New, not done yet", not "Buy milk". When the selection
  covers several items, give their count and state ("5 todos, 2 done"), not a list of their names.
- **Caption the actions that move the scenario forward when the caption tells viewers something the screen
  doesn't**: why this step, why this control, or what it changes. Judge each action by that, not by its type:
  - "Add to cart" on an Add to cart button repeats the label: leave it out, or say why ("Add a second pizza for the
    group order").
  - Typing a username and password in a sign-in form is self-explanatory: no caption.
  - Filling one field of a long form can be the point of the step: say why that field ("Delivery date decides the
    price").
  - "Keep only active todos" on an "Active" filter says what the click changes.
  - Skip a caption that the next highlight's caption already covers.

## Show errors and reproduced bugs

Use `{ style: 'error' }` for red. Yellow is the default.

| Outcome                                       | Step | Highlight                                                                       |
| --------------------------------------------- | ---- | ------------------------------------------------------------------------------- |
| Expected normal result                        | Pass | Yellow                                                                          |
| Expected error message                        | Pass | Yellow, e.g. “Adding fails”                                                     |
| Expected wrong state without an error message | Pass | Red, e.g. “Still empty after adding”                                            |
| Unexpected value or error message             | Fail | Red, e.g. “2 todos, expected 3”                                                 |
| Unexpectedly missing element                  | Fail | Its container in red, e.g. “New todo not added”. Omit if there is no container. |

## Scroll intentionally

The helpers scroll smoothly to off-screen elements, just far enough to show them. Show visible targets before
scrolling to others. For example, highlight a long list before its footer count so the highlight scroll brings
both into view in sequence.

When scrolling is part of the feature or must happen before the next target exists
(such as in an infinite feed), add an explicit scenario step that scrolls the page or feed container a bounded
distance. During exploration, find the distance needed and check for the expected new content after scrolling.
Once the target exists, let the helper bring it into view and highlight it.

## Keep the recording clear

Use the helpers for interactions they support. Don't use the CLI's `click`, `fill`, `hover` and `upload` commands
while recording: viewers wouldn't see the pointer.

- Leave out chapters (`video-chapter`, `page.screencast.showChapter`), `video-show-actions`,
  `video-start --cursor` and `locator.highlight()`: they cover the page, show technical action names, or draw a
  second pointer.
- Captions use the page's body font, then a system sans-serif. If they come out serif on a bare Linux machine,
  install `fonts-liberation`.

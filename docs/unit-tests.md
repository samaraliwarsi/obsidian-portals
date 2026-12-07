# Unit tests

`npm test` builds the suites with esbuild (aliasing `obsidian` to a stub) and runs
them with Node's built-in test runner. No Obsidian, no vault, no DOM — these cover
pure logic only. Behaviour that needs the app is in
`docs/render-regression-matrix.md` (manual) and `docs/render-harness.md` (in-Obsidian).

Files: `test/*.test.ts`. Stub: `test/stubs/obsidian.ts`. Builder: `test/build-tests.mjs`.

## renderBus.test.ts — the queue that decides what redraws

| Test | What it actually does | Passes when | Guards against |
|---|---|---|---|
| repeated invalidations collapse | calls `invalidate('tree:structure')` 13× then `flush()` | `render('tree')` called exactly once | the rename cascade that rebuilt the tree 13× and the clinic 13× |
| scroll saved once, or not at all | one batch with and without `skipScrollSave: true` | default saves once; skip saves zero | a click-driven rebuild losing the scroll position |
| different intents don't collapse | queues `tree:structure` and `tree:appearance` together | tree renders once, row patch runs once | an appearance change being swallowed by a structural one |
| panels queue per tab | queues `panel` for journal and properties | both tabs refresh, each side | two panels collapsing into one rebuild |
| same panel twice, renders once | queues `panel:journal` twice | journal refreshes once | journal rebuilding twice per settings change |
| deferred while busy | `isBusy()` true → flush → false → flush | nothing renders while busy, one render after | rebuilding a row mid-rename or mid-drag |
| cancel drops queued work | queue `all`, `cancel()`, `flush()` | no render happens | a closed view still receiving renders |
| slow intent doesn't block a fast one | appearance (due now) + panel (10 s) | appearance runs, panel stays queued | a 2 s journal delay holding back a tree patch |
| later `afterMs` pushes the deadline out | same intent twice, second with 10 s | nothing due yet | a debounce that fires too early |
| reason/tabId don't duplicate entries | same panel twice with different reasons | one refresh | option merging creating extra renders |

## sortHelpers.test.ts — file ordering

| Test | Checks | Guards against |
|---|---|---|
| natural string sort | `File 2` orders before `File 10` | lexicographic sorting (`10` before `2`) |
| name sort respects order | ascending and descending both natural | an inverted or non-natural sort |
| created / modified sorts | uses `stat.ctime` / `stat.mtime` per setting | sorting by the wrong timestamp |
| input not mutated | source array unchanged after sorting | callers' arrays being reordered in place |

## tabNames.test.ts — which tabs show labels

| Test | Checks | Guards against |
|---|---|---|
| active-only follows selection | a tab shows its name only while selected | the old tab keeping its label after a portal switch |
| all / none modes | every tab, or none, shows a label | labels appearing when disabled |
| pinned root | `/` is icon-only in every mode | the home tab growing a vault-name label |

## taskParser.test.ts — the task counter behind task previews

| Test | Checks | Guards against |
|---|---|---|
| no tasks | prose-only content | a false `0/0` badge appearing |
| mixed states | `[ ]`, `[x]`, `[X]` across `-`, `*`, `+` | miscounting completed tasks |
| all complete | every task done | `isComplete` false when nothing remains |
| none complete | none done | `isComplete` true on an untouched list |
| quoted / variants | `> - [ ]`, `[/]`, `[-]` counted but not completed | callouts and in-progress/cancelled states being skipped or counted done |
| mid-line markers | `text - [ ] x` is not a task | prose containing bracket patterns inflating the count |

## fileItemFactory.test.ts — the tooltip word count

| Test | Checks | Guards against |
|---|---|---|
| plain prose | `Hello world` → 2 | the baseline count |
| frontmatter excluded | YAML block not counted | frontmatter keys inflating every tooltip |
| code blocks counted | fenced code contributes words | the 20–25% under-count we fixed (code was stripped) |
| links counted | `[[Note]]` target and `[text](url)` both count | link-heavy notes reporting near-zero |
| markers stripped, text kept | `# Title`, `- item`, `1. first` → 1 each | heading/list syntax being counted as words |
| numbers / empty | `42` → 1, blanks → 0 | punctuation-only or empty notes reporting words |
| tables / callouts | pipe table → 2, `> [!note] Title` → 2 | syntax counted as words |
| inline code / CJK | backticked code counts; `你好 世界` → 2 | non-Latin text reporting zero |
| underscored identifiers | `snake_case name` → 2 | splitting identifiers at the underscore |

## dateHelpers.test.ts — reminder and journal dates

All local-time, so assertions use `getFullYear/getMonth/getDate` rather than ISO strings.

| Test | Checks | Guards against |
|---|---|---|
| parses `YYYY-MM-DD` | components match the input | UTC shift moving the day |
| parses `DD-MM-YYYY` | year-last form detected | day/month swap |
| invalid / empty | `null` | a bad reminder date becoming today |
| ISO with time | still parses | journal filenames with timestamps |
| local formatting | `formatLocalDate` pads and keeps the day | the `toISOString` off-by-one |
| display formats | all three settings formats | wrong global date format |
| day difference | ignores time of day; negative in the past | reminders due/overdue miscalculation |

## tagHelpers.test.ts — frontmatter tags

| Test | Checks | Guards against |
|---|---|---|
| no cache / no frontmatter | `[]` | tag portals showing phantom tags |
| array form | strings kept, others dropped | a numeric tag crashing the tree |
| single string | wrapped in an array | a one-tag note having no tag |
| other shapes | object/number → `[]` | malformed frontmatter breaking portals |
| empty array | `[]` | — |

## sectionsRenderer.test.ts — grouping and visibility

The grouping logic was extracted from `renderSections` so it can be asserted
without a DOM: `filterVisibleSections(sections, hiddenItems)` is now exported and
used by both the caller and the tests. `buildSections` stays private and runs
through a typed cast.

Tests use `test/stubs/rows.ts` because importing the real `Rows` pulls in the
menu/modal graph; grouping never calls it.

| Test | Checks | Guards against |
|---|---|---|
| extension grouping | one section per extension, `.md (Markdown)` label, others upper-cased | sections merging or a stray dot label |
| per-space preferences | a portal's `spaceSectionPrefs` criterion overrides the global one | a folder ignoring its own section settings |
| missing property | grouped under `none` with label "No value" | files without the property vanishing |
| array values | joined into one key (`x, y`) | one note per array item |
| sort inside a section | name asc/desc honoured | sections ignoring the sort setting |
| unknown criterion | no sections | leftover grouping from a removed criterion |
| hidden files | a section whose files are all hidden is dropped | empty headers with nothing under them |
| early exits | `enableSections` off, or a single section, returns false | headers drawn for a single group |

## Reading a run

```
✔ name (0.42ms)   one passing test; the number is that test's duration
✖ name            failure, followed by expected vs actual and a stack
# tests / pass / fail   summary; npm test exits non-zero on any failure
```

The build line (`test bundles written to test/.build`) is the esbuild step, not a
result. A first test in a bundle looking slower (e.g. 17 ms) is module warm-up.

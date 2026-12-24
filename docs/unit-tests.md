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
| case-insensitive name sort | `apple` before `Zebra`; sections share the same helper | raw ASCII comparison putting `Zebra` before `apple` |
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
| fenced code | backtick/tilde fences, info strings, longer closing fences and unclosed fences | tasks inside code blocks inflating progress |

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
| preview toggle visibility | absent entry is hidden only while previews are collapsed; toggling flips effective visibility in one click | per-file preview requiring two clicks after bulk collapse |
| open-file indicator state | active file wins over open set; other open tabs are inactive; closed files are none | active/inactive dot inconsistency across tree and Recents |

## dateHelpers.test.ts — reminder and journal dates

All local-time, so assertions use `getFullYear/getMonth/getDate` rather than ISO strings.

| Test | Checks | Guards against |
|---|---|---|
| parses `YYYY-MM-DD` | components match the input | UTC shift moving the day |
| parses `DD-MM-YYYY` | year-last form detected | day/month swap |
| invalid / empty | `null` | a bad reminder date becoming today |
| non-date strings | `1`, `2`, `Phase 3`, `10-25-2026` → `null` | JS `Date` heuristics turning scalar values into year-2001 dates / month overflow |
| invalid calendar dates | `2026-02-31`, `2026-13-01`, `31-04-2026` → `null` | `Date` rollover hiding invalid dates |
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

## colorParsing.test.ts — color values and alpha

Pure parsing/formatting for the color picker and preview alpha sync.

| Test | Checks | Guards against |
|---|---|---|
| hex forms | `#rgb`, `#rrggbb`, `#rgba`, `#rrggbbaa` normalize to hex + opacity | hex colors resetting to the picker default |
| rgb / rgba | comma syntax parses RGB and explicit alpha (number or percent) | stored rgba colors losing opacity when reopened |
| transparent / invalid | transparent maps to opacity 0; invalid input returns null | malformed values crashing the picker |
| formatting | rgba output clamps alpha and normalizes short hex; hex display adds alpha suffix only when below 1 | invalid CSS values being saved / stale alpha in the hex field |

## frontmatterCacheHelpers.test.ts — Clinic cache refcounts

Pure per-file replacement logic behind the Properties (Clinic) cache. Each update
removes that file's old contribution before adding its current values.

| Test | Checks | Guards against |
|---|---|---|
| repeated updates | unchanged scalar/array values stay at refcount 1 | counts increasing on every save |
| value change | old value option disappears after one update | stale Clinic dropdown values |
| shared array values | two files sharing a tag remain counted correctly after edits | under/over-counting shared values |
| empty/removed file | emptying or deleting frontmatter removes all its values | ghost options after property removal or file delete |
| null / objects / empty arrays | skipped instead of becoming `"null"` or `"[object Object]"`; no property key leak | phantom Clinic values and empty property keys |

## pathHelpers.test.ts — canonical root paths

Shared vault path and root-space section key helpers, plus the settings
migration for legacy `folder:///` keys. No Obsidian runtime needed.

| Test | Checks | Guards against |
|---|---|---|
| `joinVaultPath` | `""` and `"/"` both act as vault root; relative folders join normally | `//note.md` and `//Folder/note.md` paths |
| `buildSpaceSectionKey` | root space yields `folder:/` and `folder:/Portals`; normal spaces stay unchanged | `folder:///` section keys being written again |
| `isProtectedPortalFolderPath` | root, portal folders, and ancestors of portal folders are protected; siblings are not | deleting/hiding a folder and stranding a portal |
| legacy key normalization | collapses leading double slashes after the type prefix; canonical keys unchanged | repeated migration or corrupting normal keys |
| section key migration | moves and merges `sectionOrders` and `sectionManualFolds`; second run is a no-op | losing saved root section order |
| path validation | rejects separators, dot segments, control characters and empty names; final path must stay under the parent | rename/new-folder input escaping its folder |

## frontmatterEditHelpers.test.ts — safe frontmatter mutations

Pure helpers behind the frontmatter modal: list merge/remove and scalar
assignment/removal. The modal/DOM wiring itself stays manual-test territory.

| Test | Checks | Guards against |
|---|---|---|
| existing tag add | appends only the matched tag to the target file; duplicate add is a no-op; source file untouched | copying a whole tags array from another file |
| custom tags / aliases | strips leading \# on tags, promotes legacy scalar tags, keeps commas in chosen alias values | malformed tags, splitting stored aliases |
| list remove | removes only matching entries; deletes the key when the last item goes; non-matching files pass through | deleting the whole list when removing one value |
| scalar remove | with value deletes only matching file; empty value deletes property unconditionally | wiping mismatched scalar properties |
| date round-trip | display formats map back to raw `YYYY-MM-DD` without day/month ambiguity | DD-MM-YYYY vs MM-DD-YYYY mix-ups |
| type inference | built-in lists, mixed scalar/array properties, datetimes, null values | arrays parsed as scalars / wrong input type |
| typed inline choices | display map preserves number/boolean/string values and maps formatted date labels back to raw ISO dates; inline list merge keeps existing array items | Clinic inline edit coercing `2`/`Phase 3` into dates, losing numeric types, or wiping sibling list items |
| empty guards | blank property name or blank Save value mutates nothing | writing empty keys or corrupt values |

## deviceDensity.test.ts — per-device density overrides

Uses a mocked `window.localStorage` to test the device-local override layer
behind compact tabs/tree density.

| Test | What it actually does | Passes when | Guards against |
|---|---|---|---|
| override read/write/clear | imports the module after installing fake localStorage, then reads, writes, and clears keys | `null` initially, written true/false values round-trip, cleared key is `null` | device overrides leaking across reset or not persisting in local storage |

## filePropertyValues.test.ts — Extension file-property rules

Pure parsing/matching logic for the Extension file property used by Appearance
rules and the Properties (Clinic) panel.

| Test | Checks | Guards against |
|---|---|---|
| extension list normalization | plain comma input, braces/dots, mixed case, duplicates and blanks normalize to lower-case extension list | malformed stored extension values |
| parse errors / unknown extensions | empty input errors, valid list clean, unknown extension reported, path-containing extension rejected | invalid rule values being accepted silently |
| case-insensitive matching | `MD` matches `md`; unrelated extension does not | extension filtering depending on case |
| complete rules | blank editor rows incomplete; frontmatter and Extension rules complete only with required values | blank rule rows being saved |
| registry behavior | definition lookup, labels, parse/unknown/truncation, matching, formatting, and Clinic group values | UI and matching drifting apart for the Extension property |

## treeEventHelpers.test.ts — unique child paths for vault events

Pure path-collision handling for file/folder creation events.

| Test | Checks | Guards against |
|---|---|---|
| free name | unused name is returned unchanged under its parent | unnecessary suffixes |
| collision suffix | `image.png` becomes `image 2.png` when base and 1 exist | overwriting an existing child |
| extension-less names | `README` becomes `README 1` | suffixing after an absent extension |
| vault root paths | root produces no leading slash and handles collisions | `/note.md` paths from empty/root folder inputs |

## pathPreferences.test.ts — path-keyed settings on rename/delete

Unified rename and delete migration for icons, colors, hidden items, tree order,
preview exclusions, section keys and portal section preferences.

| Test | Checks | Guards against |
|---|---|---|
| folder rename | every path-keyed record follows the folder; tag keys and sibling paths stay untouched; section keys rewrite both portal and parent paths | stale preferences and root-space section key loss |
| child folder rename | nested portal section keys (`folder:Portal/Portal/Sub`) are parsed and rebuilt correctly | blind prefix replacement corrupting section keys |
| file rename | exact path keys move; section keys are unaffected | directory-only migration forgetting files |
| folder deletion | descendants and folder-scoped keys are removed; matching tag keys survive | stale preferences inherited by a later folder |
| file deletion | exact path keys are removed | sibling-prefix entries being deleted |

## settingsNormalization.test.ts — persisted and imported settings

| Test | Checks | Guards against |
|---|---|---|
| deep clone / fill | missing nested defaults are cloned and added | shared default objects and missing new keys |
| wrong types / enums | invalid keys, booleans, numbers, enums and tab IDs fall back to defaults; unknown keys are dropped | malformed JSON crashing render paths |
| spaces / stacks / rules | invalid entries are filtered and defaults filled | stale `SpaceConfig` references and malformed rules |
| legacy Clinic | old single-property shape becomes a `filters` entry | losing legacy Clinic configuration |
| record filtering | invalid record values are dropped; valid entries survive | bad map entries leaking into UI state |

## baseFilters.test.ts — Bases filter literals

| Test | Checks | Guards against |
|---|---|---|
| expression escaping | quotes and backslashes are escaped inside `file.inFolder(...)` | broken Base files for paths with punctuation |
| YAML scalar | single quotes are doubled in YAML single-quoted strings | apostrophes terminating the filter scalar |

## bookmarkUrl.test.ts — safe bookmark links

| Test | Checks | Guards against |
|---|---|---|
| allowed schemes | http, https, mailto and obsidian links normalize | blocking valid bookmarks |
| unsafe schemes | javascript:, data:, file: and malformed links are rejected | opening unsafe payloads from bookmarks |

## commandIds.test.ts — stable portal command IDs

| Test | Checks | Guards against |
|---|---|---|
| colliding slugs | `A/B` and `A-B` get different IDs | portal commands overwriting each other |
| stability / safety | same input yields the same safe ID | hotkey bindings and command registration churn |

## tooltipCache.test.ts — bounded tooltip cache

| Test | Checks | Guards against |
|---|---|---|
| eviction | oldest entries are dropped over the limit; re-setting refreshes recency | unbounded path-keyed growth |
| forgetting | folder paths remove descendant entries | stale word counts after rename/delete |

## Reading a run

```
✔ name (0.42ms)   one passing test; the number is that test's duration
✖ name            failure, followed by expected vs actual and a stack
# tests / pass / fail   summary; npm test exits non-zero on any failure
```

The build line (`test bundles written to test/.build`) is the esbuild step, not a
result. A first test in a bundle looking slower (e.g. 17 ms) is module warm-up.
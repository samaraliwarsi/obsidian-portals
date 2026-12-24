# Backlog

One place for work that is not done, grouped by what it needs:

- **Known issues** — defects with a reproduction; fix when scheduled.
- **Pending design** — feature is agreed, one decision is still open.
- **Deferred** — optional work deliberately postponed.
- **Parked** — not planned.

## Known issues

Release-readiness findings from the 2026-12-23 examination. Check items off as
they are fixed and verified.

### Release and metadata

- [x] ~~**Release version is stale.**~~ Bumped to `1.7.0` in `package.json`,
  `package-lock.json`, `manifest.json` and `versions.json` (`1.7.0` →
  `minAppVersion` `1.16.2`). Remaining release step: merge the release commit to
  `main` and tag from the merged state.
- [x] ~~**CI does not guard version metadata or generated CSS.**~~
  Added `scripts/check-release-metadata.mjs` (part of `npm run verify` and
  `check:release`) plus a CI `git diff --exit-code -- styles.css` step.

### Data integrity

- [x] ~~**Renames/moves use `Vault.rename`, breaking internal links and
  embeds.**~~ Fixed: every user-facing move/rename now uses
  `app.fileManager.renameFile` so Obsidian updates links according to the
  user's preferences. This covers file rename, folder rename, drag/drop moves,
  multi-select moves, create-folder-from-selected, set-as-context-note, and tag
  note migration. (The dev harness still uses `vault.rename` for fixture
  cleanup, and trash restore uses `adapter.rename` because `.trash` items are
  not normal vault files — see below.)
- [ ] **Trash restore does not update links.** `TrashRenderer.restoreItem` uses
  `vault.adapter.rename` from `.trash` to the vault root and applies
  `copy N` suffixes on collision; links that pointed at the trashed file are
  not rewritten. Decide whether restore should use a vault-level API or
  explicitly update links when the restored path changes.
- [x] ~~**User-entered path components are not validated.**~~ Added
  `validateVaultPathComponent`/`isPathUnderFolder` in `pathHelpers.ts` and
  wired them into inline file/folder rename and new-folder creation; tests
  cover separators, dot segments, control characters and traversal.
- [x] ~~**Preference cleanup is incomplete on delete and rename.**~~ Added
  unified `pathPreferences.ts` helpers and wired them into rename/delete flows
  (including external vault deletes via the plugin delete listener).
- [x] ~~**Rename migration misses some path-keyed state.**~~ Unified migration
  now covers preview exclusions, section fold defaults, root-space keys and
  folder-portal section keys with correct portal-parent parsing.
- [x] ~~**`trashFile()` results are ignored.**~~ Delete helpers now check the
  resolved boolean, skip failed/cancelled removals, and count only items that
  were actually trashed.

### Rendering and lifecycle

- [x] ~~**Full-scope renders leak side-panel renderers.**~~
  Fixed: `PortalsView.renderFullScope()` now calls
  `destroySidePanelRenderer(this)` before replacing the view content, releasing
  the active journal/clinic/panel renderer. Context notes stay cached and are
  rebound by the panel factory; journal and clinic are recreated afterwards.
- [x] ~~**Overlapping async panel renders race.**~~
  Fixed within the panel registry: each content element has one render queue,
  coalescing pending requests to the latest tab (the same latest-wins model as
  RenderBus) so async renderers cannot overlap. Teardown cancels a queued
  request, and a render whose content element has been detached does not publish
  active-tab/scroll state. Failed renders clean up their panel/registry entry.
  The journal factory also destroys a pre-existing owner-view journal renderer
  before creating a replacement.
- [x] ~~**Right side panel does not rebind or tear down when the main view
  changes.**~~ Fixed: `AltSidePanelView` now re-resolves the main Portals leaf on
  every `layout-change`, tears down the strip/panel when it changes or
  disappears, destroys the context renderer only when there is no main view, and
  rebuilds through the existing `refresh()`/`refreshContent()` paths. Its
  no-main branches now release sortables/renderers instead of leaving them
  running.
- [x] ~~**Context notes can show stale content and leak work.**~~ Fixed: the
  renderer/cache is still intentionally kept alive across full renders and tab
  switches (it holds rendered Markdown/Dataview elements and per-note scroll
  positions). Missing-target/cache-hit paths clear old content; rename/delete
  invalidate cache entries and resolve with `activeGroupTag`; failed renders
  clean up components and reset `scrollFrozen`; vault/file-open updates only
  render when the owning panel is active; and the renderer is destroyed when
  `enableContextNotes` is switched off or the owning view closes.
- [x] ~~**Tag portal membership can stay stale on the first tag edit.**~~
  Fixed: `rebuildFileTagCache()` now primes every markdown file's tag signature
  at layout-ready and on metadata resolution; an absent baseline is also treated
  as changed. Delete/rename events drop stale cache entries.
- [x] ~~**Startup reminder/tag data can be incomplete.**~~
  Fixed: `metadataCache.on('resolved')` now rebuilds reminder and tag caches,
  updates the badge, refreshes an open reminders panel, and queues a tree
  structure refresh.
- [x] ~~**Tag trees eagerly build all collapsed nodes and files.**~~
  Fixed: collapsed subtag nodes and tag groups now build their children/files
  lazily on first open, with load-once guards and existing expansion persistence
  left intact.
- [x] ~~**Panel section toggles persist settings on every render.**~~
  Fixed: reminders sections and Clinic controls/groups compare `details.open`
  against the stored value before saving, so programmatic open state does not
  trigger writes.
- [x] ~~**`RenderBus.flush()` does not run due work immediately.**~~
  Fixed at the call site: the portal-switch invalidation now passes
  `afterMs: 0`; `flush()` itself was left unchanged so slow intents still do
  not hold back fast ones.
- [x] ~~**String settings share one render timer.**~~
  Fixed with a per-key timer map in `SpacesSettingTab`; each changed key
  schedules its own existing `renderBus.invalidate(intent, ...)` call, so a
  later string setting cannot cancel an earlier key's intent.

### Modals and popovers

- [x] ~~**FrontmatterPopup bypasses `showMenuAt`.**~~ Property/type/value menus
  now use the shared helper for deferred opening and Escape layering.
- [x] ~~**Modal lifecycle is not exception-safe.**~~ `PortalsModal.open()`
  catches build failures and rolls back guard/DOM state; `close()` always removes
  the root and overlay even if `beforeClose()` throws. A blocked/failed
  `ConfirmModal` resolves `false`.
- [x] ~~**Color picker swatch timers outlive the popover.**~~ Swatch timers are
  tracked, cancelled on double-click and cleared in `destroy()`.
- [x] ~~**Native Modal subclasses do not accept a document.**~~ Accepted as-is:
  Obsidian native `Modal` owns its document/modal layer and closes with a single
  Escape; Settings can be a window or embedded and mobile follows its own path.
  Existing native modals open/work as expected and don't depend on
  PortalsModal-only features. A full migration to `PortalsModal` is planned
  later as optional cleanup, not a bug fix.
- [x] ~~**Right-panel tooltips are created in the main view's document.**~~
  Fixed: `PortalsView.showTooltip` now creates/reuses the tooltip in the target
  element's document, so side-panel targets get a tooltip in their own
  Native-interface document.
- [ ] **Overlay stack lazily binds non-main documents for modals/popovers.**
  Side-portal panel content itself needs no Escape handling. The concern is only
  for a `PortalsModal`, native menu layer, or popover opened from a document
  other than the main one (for example a Native-interface side panel or a
  Settings window): that window is bound on first `overlayStack.push`, which may
  land after Obsidian's keymap listener. Verify Escape ordering there only; bind
  earlier if it is reproducible.
- [x] ~~**Modal persistence failures are unhandled.**~~ Appearance-rules
  clear/save, palette saves in the modal/popover, reminder removal and
  reorder-modal saves now catch failures and report them; "Save Rules"
  announces success only after persistence resolves.

### Frontmatter clinic and side panels

- [x] ~~**“No frontmatter” filter only works as the sole filter.**~~
  Fixed: the filter is handled inside the per-filter loop and combines with
  other filters.
- [x] ~~**Clinic grouping can throw on prototype-property values.**~~
  Fixed: grouping uses a `Map` instead of a plain object accumulator.
- [x] ~~**Clinic search popover is dropped without destroy on re-render.**~~
  Fixed: the previous popover is destroyed before the panel rebuilds.
- [x] ~~**Trash panel lacks render/restore error handling.**~~
  Fixed: render/load failures show an inline error; single-item restore/delete
  and bulk delete paths catch and report failures instead of producing
  unhandled rejections.
- [x] ~~**Journal quote state survives an unmounted panel.**~~
  Fixed: the current quote is validated against the current journal quotes/file
  on render and cleared on destroy when its file no longer exists.
- [x] ~~**Context notes panel can stay empty on first start.**~~ Fixed: the
  panel now subscribes to vault/workspace/metadata events before resolving a
  target, so a startup render that happens before the active file or metadata
  is ready recovers when the file opens or metadata resolves. Also listens for
  newly created context notes and invalidates the panel's renderer safely.
- [x] ~~**Context notes stayed on the previous portal after a portal-tab
  switch.**~~ Portal-tab switching is tree-only, so it previously refreshed only
  the right side panel. It now also refreshes the left context-notes panel
  after the selected space changes; switching side tabs is no longer needed.
- [x] ~~**Bookmark URL and delete fallback issues.**~~ Bookmark clicks now permit
  only http/https/mailto/obsidian URLs and open with `noopener,noreferrer`; when
  the internal bookmark list is used as fallback, deletes use the internal API.

### Utilities and smaller issues

- [x] ~~**Unvalidated settings import / shallow merge.**~~
  Fixed: `normalizeSettings` now validates/coerces every setting (deep-cloning
  defaults, filtering invalid record entries, normalizing spaces/stacks/rules,
  migrating the legacy Clinic shape, validating enum/tab IDs), and is used by
  both `loadSettings` and import. Import saves transactionally, rolls back on
  failure, and rebuilds the open settings UI; tests cover the normalization
  cases.
- [x] ~~**Generated `.base` file breaks on quotes/apostrophes in folder paths.**~~
  `baseFilters.ts` now escapes filter string literals and YAML single-quoted
  scalars, with tests.
- [x] ~~**Dynamic portal command IDs can collide.**~~ Command IDs now add a
  stable type/path hash to the readable slug; tests cover colliding slugs.
- [x] ~~**`promptForFolderName` can hang.**~~ Escape/backdrop close now settles
  the promise and Enter submits the folder name.
- [x] ~~**`showMenuAt` can leak an overlay layer.**~~ The deferred callback skips
  disconnected anchors and removes the overlay layer if showing the menu fails.
- [x] ~~**Task parser counts tasks in fenced code blocks.**~~ `parseTasks` now
  tracks backtick/tilde fences, info strings, longer closing fences and unclosed
  fences; tests cover them.
- [x] ~~**Tooltip word-count cache is unbounded.**~~ Extracted `TooltipCache`
  (bounded LRU-ish with eviction and folder-descendant invalidation), wired into
  the rename/delete listeners and covered with tests.
- [x] ~~**`frontmatterCacheHelpers` leaks property keys for empty arrays** and
  stringifies null/object values.~~ Null/undefined/object values and empty
  arrays are now omitted from the cache; tests cover mixed arrays and refcounts.
- [x] ~~**Section reorder arrows use a stale render-time index.**~~ The click
  handler recomputes the section's live index before swapping.
- [x] ~~**Swipe-selection can also trigger the row click/icon action.**~~ Swipe
  completion suppresses the synthetic click via a capture handler; the icon
  context-note action now uses click only.
- [ ] **Tag rename/move migration remains deferred** (see the deferred section
  below).

### Documentation, tests and tooling

- [x] ~~**Docs counts and harness interface are stale.**~~ Updated README and
  architecture to 26 matrix scenarios, testing.md to 11 harness scenarios,
  render-harness.md to the actual `setup?`/`run`/`cleanup?`/`expect` interface
  and in-process runner, and the architecture source map with newer utils.
- [x] ~~**Harness install does not copy `styles.css`, and prepare can leave the
  recorder installed.**~~ `harness:install` copies the complete plugin
  (`main.js`, `manifest.json`, `styles.css`); `harness:prepare` is now a Node
  wrapper that always restores the stubs in `finally`; `check:probe` compares the
  probe file exactly against `dev/probe-stub.ts`. The full harness now lives in
  `dev/harness.ts`; `src/dev/harness.ts` is a shipped no-op stub, so Obsidian's
  source scan no longer lints the dev runner.
- [x] ~~**CSS dev workflow does not watch/update root `styles.css`.**~~
  `build-css.js --watch` rebuilds both bundles and writes root `styles.css`;
  `npm run dev` runs it alongside the esbuild watch through `scripts/dev.mjs`.
- [x] ~~**Tests are not typechecked.**~~ Added `tsconfig.test.json` and
  `npm run typecheck:tests`, included in `npm run verify`; test typing errors
  were fixed.
- [ ] **Remaining test gaps:** custom sortable gestures have no DOM tests;
  some pure helpers remain untested.
- [x] ~~**Unused dev dependencies / stale ignore entries**~~ Removed unused
  `postcss`, `postcss-scss`, `jiti`, `tslib`; removed nonexistent
  `mainSidebarStyles.css` entries from `.gitignore`/`.stylelintignore`; removed
  the global `*.mjs` ESLint ignore so helper scripts are linted again.
- [ ] **Dependency updates (separate last pass).** `npm outdated` currently
  reports majors for `@eslint/js` 10, `eslint` 10, `globals` 17,
  `@types/node` 26 and `typescript` 7, plus minor updates for
  `typescript-eslint` 8.77. Keep these separate from the release cleanup and
  verify the build/toolchain after upgrading.

### Drag follow-ups (optional polish)

- [ ] **Dragging a portal tab into/out of a stack is not supported.** Stack
  membership is still changed through the tab context menu; cross-container drag
  would need updates in both sortable containers and stack/tab-order callbacks.
- [ ] **No floating ghost follows the finger.** The item reorders in place with
  the grabbed/dragging outline; add a pointer-following ghost only if desired.
- [ ] **Desktop reorder state and drag-grabbed style are separate.** The desktop
  native SortableJS path still uses its own drag visuals; consider one shared
  treatment later.

## Pending design

### To be decided later — Agent access (CLI / MCP)

See [agent-access.md](agent-access.md). Portals does not expose its own state to
agents yet. Both a CLI and an MCP server are possible, but either needs an
explicit settings toggle (off by default: users may not want it), a plugin-side
bridge, permission/security design and considerable testing. Tradeoffs to weigh:
CLI fits shell agents and is the current preference, but registering Obsidian
commands is intrusive; MCP gives structured discovery but opens a local access
surface to other clients and needs stricter privacy controls. A private personal
path could be built first and released later only if mature and wanted; there is
no assumed demand today.

### Unified file appearance in side portals

**Status:** pending design.

Appearance rules resolve consistently in the tree via `getFileAppearance()`
(manual override > frontmatter/extension rule > default), but side portals
bypass them: Recent and Reminders read raw `customColors` and only render manual
icons, Properties/Clinic reads raw colours and has no row icon, and Bookmarks
renders generic file/folder/link icons. Making them consistent needs decisions
on:

- whether Clinic rows should gain an icon column to show rule icons;
- how Reminders keeps its default `calendar` icon when no rule/manual icon
  applies (`getFileAppearance()` currently hardcodes the `file` fallback);
- how Bookmarks handles file bookmarks versus folder/URL bookmarks, and whether
  custom bookmark titles stay instead of using the file display name;
- how rule edits and metadata changes invalidate/refresh the side panels.

### Portal as a Properties query dimension (Clinic scoping)

**Status:** pending design.

Alternative to a separate “Scope to active portal” toggle in Properties and
Reminders: keep the Reminders side portal vault-wide and treat portal membership
as another query property in the Properties/Clinic dropdown, alongside
Frontmatter and Extensions. Portals (and possibly reminders) would become
queryable properties, keeping the UI consistent and making Properties/Clinic the
scoping tool rather than adding scope controls to each side portal.

Candidate Portals properties (broader than just portal membership): hidden,
reminders, portals, files with rules, journal marks, stacks, and context notes.
These mix per-file state, set membership, and portal/tab-level state, so this
is a substantial property-model/UI effort rather than a small dropdown addition.

Open questions to think through:

- How should each candidate be represented in the dropdown and value picker:
  boolean, portal/stack name, date, rule, or live active-portal state?
- `stacks` is portal/tab-level rather than per-file: does it mean files in
  portals belonging to a stack, and how is that expanded?
- Journal marks, hidden state, context notes, and rule matches are file sets
  with their own edit/refresh lifecycles; querying them must respect existing
  invalidation.
- A file can belong to multiple portals (and multiple tag groups) and match
  multiple appearance rules, so how do multi-values/grouping work, and do saved
  Clinic views store these rules?
- Should reminders remain only a vault-wide side portal, or become a queryable
  property/column in Clinic too (and how does that interact with the reminder
  indicator and date editing)?
- Does this fit the existing file-property registry, or need a broader
  Properties property registry so Frontmatter, Extensions, and Portals share
  one model?

The normal “Scope to active portal” toggle remains a simpler fallback; decide
between the two after the property-registry wiring is clear.

### Future file properties

Extension is implemented through the file-property registry. See
[file-properties.md](file-properties.md) for scope (file properties only — no
metadata cache or file contents), candidates (Path and Size are the worthwhile
next ones; hidden/dotfile is interesting but undecided), and the checklist for
adding a definition. Name and timestamp properties are not priorities; timestamps
are unreliable on synced vaults.

### Protected portal folders as a consistent category

**Status:** pending design — do in one pass when protection is next touched.

Protected folders currently guard Delete in the folder menu, multi-select delete,
`deleteFolder()`, and the native file-menu filter that strips Obsidian's Delete
from Portals menus. Hide is less clear-cut and may not need guarding: hiding a
folder only omits it from its parent tree, while a portal tab still renders the
folder's contents, so hiding a protected folder at the root does not affect its
portal. Current Hide handling is inconsistent: multi-select excludes protected
paths, the single-folder menu only avoids hiding the selected portal root, and
`hideItem()` has no folder guard.

Decide the full action matrix (Delete, Hide, Rename, Move, Duplicate, context
notes, etc.). If protection means blocking destructive actions only, treat Hide
as a normal tree-visibility action and unify/remove the hide exemptions; if it
is meant to cover all actions, route every hide path through the same helper.
Tag portals
are a separate rabbit hole: tags are virtual (no tag deletion action), hiding a
tag summary is non-destructive, tag rename/move migration has no public event,
and folder-style ancestor protection does not map cleanly to `#a/b` hierarchy.
Keep folder-only unless a tag design is chosen; tag summaries are unaffected by
the current file/folder menu filtering.

## Deferred

### Tag rename/move migration

Accepted for now: tag Rename/Move/drag-to-nest in Obsidian's core Tags view only
updates tags inside notes, with no public rename event. Portals keeps stale tag
portal paths, group-tag entries (dead groups are pruned on render), tag-keyed
customizations, and old context-note filenames. Subtags are derived from note
metadata, so moving/renaming a subtag under an unchanged parent is handled
automatically. Revisit only if users need automatic migration; likely approach
would be intercepting the internal `fileManager.renameTag` or accepting manual
recreation.

### Rendering

| Item | Why deferred | Effort |
|---|---|---|
| Virtualise large tag portals | harness S6 measures ~19 ms for 100 rows, so this only matters at several hundred | 1–2 days |
| Panel scroll across restarts | session-only was accepted; persisting invites stale offsets | 2 h |

### Documentation

- `settings-render-matrix.md` observations for tab-level settings now read
  `intent:chrome`; re-run that section if the intents change again.
- `render-regression-matrix.md` remains the behaviour contract and should be re-run
  after any change to the render bus, chrome, or tree scope.

## Parked — not planned

| Item | Why parked |
|---|---|
| CDP driver for unattended harness runs | Parked for good: the in-process harness already runs the real app; CDP only removes the click. Its accuracy is limited to structural assertions, and it adds Electron/CDP churn plus GUI-CI cost for a task that is already cheap locally. |
| Automate the render-regression matrix | Not planned: it would require building and maintaining Chrome/Electron inside the repo. The render-regression matrix stays one manual test with values recorded by hand — the confidence layer, not an obstacle to remove. |
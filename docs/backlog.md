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

- [ ] **Release version is stale.** `HEAD` still says `1.6.0` in
  `manifest.json`/`package.json`, tag `1.6.0` already exists, and
  `versions.json` correctly records that old release as needing Obsidian 1.13.
  Bump to the next version (through `npm version` or `version-bump.mjs`) so a
  new `versions.json` entry points at the current `minAppVersion` (currently
  1.16.2), then merge the release commit to `main` and tag from the merged
  state.
- [ ] **CI does not guard version metadata or generated CSS.** Add checks that
  `package.json`, `manifest.json`, `versions.json` and the tag agree, and that
  the committed `styles.css` matches the CSS build output.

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
- [ ] **User-entered path components are not validated.** Inline rename and
  new-folder prompts pass raw input through `joinVaultPath`; `/`, `\`, `.`/`..`
  and control characters are not rejected. Typing `Sub/Name` moves an item into
  a subfolder or fails; `..` is not guaranteed to stay under the intended
  parent. Validate one component and assert the final path is under the parent.
- [ ] **Preference cleanup is incomplete on delete and rename.** Deletes remove
  only some `customIcons` entries; `customColors`, `hiddenItems`,
  `customTreeOrder`, `previewExcludedFiles`, `sectionOrders`,
  `sectionManualFolds`, `spaceSectionPrefs` and `sectionFoldDefaults` can
  survive a deleted path and be inherited by a later file/folder at the same
  path. `deleteFolder` also deletes `customTreeOrder[folder.path]` inside the
  custom-icons loop instead of each removed path.
- [ ] **Rename migration misses some path-keyed state.** `previewExcludedFiles`
  entries are not migrated for file renames, `sectionFoldDefaults` is not
  migrated for folder-portal renames, and root-space section keys such as
  `folder:/Portals` are not rewritten when a child folder is renamed
  (`renameFolderKey` strips the prefix but the path still starts with `/`).
- [ ] **`trashFile()` results are ignored.** Delete helpers mutate settings,
  clear selection and report success even when `trashFile` resolves `false` or
  fails without throwing; count only items actually removed.
- [ ] **Bookmark URL opening lacks scheme/`noopener` handling.** Bookmarks open
  arbitrary URLs from vault data and can fall back to the public delete API
  with internally sourced items.

### Rendering and lifecycle

- [ ] **Full-scope renders leak side-panel renderers.**
  `PortalsView.renderFullScope()` empties the view and creates new panel
  elements without calling `destroySidePanelRenderer(this)`. Active journal
  renderers keep their interval and clinic renderers keep their metadata/key
  listeners; the owner-view maps are overwritten, so the old instances are not
  reachable for cleanup. Destroy the old panel before replacing the content
  element.
- [ ] **Overlapping async panel renders race.**
  `renderSidePanelContent`/`renderPanelContent` have no generation token; a
  second render can destroy the first while it awaits, and the first then
  writes `activePanelTab` and restores scroll onto the new panel's DOM.
- [ ] **Right side panel does not rebind or tear down when the main view
  changes.** `AltSidePanelView` only refreshes on `layout-change` while
  `mainView` is null; closing/replacing the main Portals leaf leaves a stale
  reference and running renderers. The no-main branches also skip destroying
  the strip sortable/renderers.
- [ ] **Context notes can show stale content and leak work.** Missing-target
  and cache-hit paths do not clear previous content; rename/delete handlers do
  not invalidate the cache and resolve without `activeGroupTag`; errors can
  leave an empty panel, `scrollFrozen = true`, and an uncleaned child component;
  disabling context notes leaves the existing renderer and its event listeners
  alive, and its `file-open` listener checks only the left panel setting.
- [ ] **Tag portal membership can stay stale on the first tag edit.**
  `fileTagCache` is never primed with the vault's existing tags, so the first
  `metadataCache` event for a file has no baseline and cannot detect that the
  file entered or left the selected tag portal. Prime the cache at load or
  treat an absent baseline as changed.
- [ ] **Startup reminder/tag data can be incomplete.**
  `rebuildReminderDatesCache()` runs at layout-ready but there is no
  `metadataCache.on('resolved')` listener; on large vaults metadata can resolve
  later, leaving reminders/tag data stale until a file changes.
- [ ] **Tag trees eagerly build all collapsed nodes and files.**
  `tagtreeRenderer` renders every subtag and file row even when collapsed,
  unlike the lazy folder tree; this becomes expensive with deep tag hierarchies.
- [ ] **Panel section toggles persist settings on every render.** Programmatically
  setting `details.open` before attaching the `toggle` listener still queues a
  `toggle` event, so reminders/Clinic renders can write settings repeatedly.
- [ ] **`RenderBus.flush()` does not run due work immediately.** It only runs
  entries whose `dueAt` has passed; the portal-switch click invalidates with the
  default 120 ms delay and calls `flush()`, so it still waits out the debounce.
  Use `afterMs: 0` (or make flush force-due) for interactive clicks.
- [ ] **String settings share one render timer.** A second string setting
  change within 500 ms cancels the first timer and only the last key's intent
  is emitted, which can drop a broader render needed by the earlier setting.

### Modals and popovers

- [ ] **FrontmatterPopup bypasses `showMenuAt`.** Its property/type/value menus
  call `menu.showAtPosition` synchronously from click handlers, reintroducing
  the Windows click-dismiss issue and broken Escape ordering; the helper in
  `utils/menuHelpers.ts` already exists.
- [ ] **Modal lifecycle is not exception-safe.** `PortalsModal.open()` marks
  itself open and enters the guard before `buildContent()`, and `close()` removes
  the overlay before `beforeClose()`; an exception leaves an unclosable modal or
  blocked single-instance guard. A blocked `ConfirmModal` leaves its promise
  unsettled.
- [ ] **Color picker swatch timers outlive the popover.** A single-click swatch
  schedules `onSelect` after 200 ms; `destroy()` does not cancel it, so Escape,
  outside click or "Remove color" can still apply the cancelled colour.
- [ ] **Native Modal subclasses do not accept a document.** Folder picker, icon
  picker and date/reminder modals rely on Obsidian's active window; verify
  Settings/sidebar flows on phones with Native interface on.
- [ ] **Right-panel tooltips are created in the main view's document.**
  `AltSidePanelView` routes tooltips through `mainView.showTooltip`, which
  appends to `PortalsView.doc`; if the panels are in different Native-interface
  documents, placement can be wrong.
- [ ] **Overlay stack binds sidebar documents lazily.** Windows are bound at
  load for `activeWindow`/`activeDocument`, and on first `push` for other
  documents; Escape ordering in a sidebar document can lose to Obsidian's keymap.
- [ ] **Modal persistence failures are unhandled.** Appearance-rules clear/save,
  palette saves, reminder removal and reorder-modal saves use raw `saveData`/
  `processFrontMatter` without catch, and "Save Rules" announces success before
  the save resolves.

### Frontmatter clinic and side panels

- [ ] **“No frontmatter” filter only works as the sole filter.** Adding a second
  filter makes it a literal property name and returns no rows.
- [ ] **Clinic grouping can throw on prototype-property values.** A frontmatter
  value such as `__proto__` or `constructor` collides with the plain `{}` group
  accumulator; use a `Map` or null-prototype object.
- [ ] **Clinic search popover is dropped without destroy on re-render.** It stays
  attached to the document with stale callbacks.
- [ ] **Trash panel lacks render/restore error handling.** Load failures leave a
  blank panel and unhandled rejections; single-item restore failures are silent.
- [ ] **Journal quote state survives an unmounted panel.** The module-global
  `journalState.currentQuote` is only cleared by a registered renderer; deleting
  or renaming the quote while the tab is hidden leaves a stale `TFile`.

### Utilities and smaller issues

- [ ] **Unvalidated settings import.** `importSettings` shallow-merges arbitrary
  JSON into `DEFAULT_SETTINGS` and does not rebuild the open settings UI; bad
  types can crash render paths, and captured `SpaceConfig` references go stale
  after import. `loadSettings` also shallow-merges, leaving nested defaults
  aliased or older nested shapes missing new keys.
- [ ] **Generated `.base` file breaks on quotes/apostrophes in folder paths.**
  The `file.inFolder("...")` expression is interpolated without escaping.
- [ ] **Dynamic portal command IDs can collide.** Slugging `[^a-zA-Z0-9]` to `-`
  makes distinct portal paths share a command ID.
- [ ] **`promptForFolderName` can hang.** Escape/backdrop close does not resolve
  the promise and there is no Enter submit.
- [ ] **`showMenuAt` can leak an overlay layer.** The deferred timer is not
  cancelled if the anchor is gone, and a failed `showAtPosition` leaves the
  layer registered.
- [ ] **Task parser counts tasks in fenced code blocks.**
- [ ] **Tooltip word-count cache is unbounded.** Entries are never evicted on
  delete/rename and are keyed by path.
- [ ] **`frontmatterCacheHelpers` leaks property keys for empty arrays** and
  stringifies null/object values to `"null"`/`"[object Object]"`.
- [ ] **Section reorder arrows use a stale render-time index**, so rapid clicks
  can undo each other.
- [ ] **Swipe-selection can also trigger the row click/icon action**, and the
  icon context-note handler is registered for both click and touchstart.
- [ ] **Tag rename/move migration remains deferred** (see the deferred section
  below).

### Documentation, tests and tooling

- [ ] **Docs counts and harness interface are stale.** README/architecture say
  22 regression scenarios (the matrix has 26), testing.md says 5 harness
  scenarios (there are 11), and render-harness.md documents older `setup/run`
  signatures; the architecture source map also omits newer files.
- [ ] **Harness install does not copy `styles.css`,** and `harness:prepare` can
  leave the dev recorder in `src/pipeline/probe.ts` if a build step fails.
  `check:probe` checks only marker strings, not the exact stub.
- [ ] **CSS dev workflow does not watch/update root `styles.css`.**
  `npm run dev` only runs `build:css` once before esbuild watch.
- [ ] **Test gaps:** custom sortable gestures have no DOM tests; several pure
  helpers are untested; tests are not typechecked; `*.mjs` scripts are globally
  lint-ignored.
- [ ] **Unused dev dependencies / stale ignore entries** (`postcss`,
  `postcss-scss`, `jiti`, `tslib`; nonexistent `mainSidebarStyles.css` etc.).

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
# Backlog

One place for work that is not done, grouped by what it needs:

- **Known issues** — defects with a reproduction; fix when scheduled.
- **Pending design** — feature is agreed, one decision is still open.
- **Deferred** — optional work deliberately postponed.
- **Parked** — far future, probably never.

## Known issues

### Appearance Rules: left-click menu on Windows

**Status:** fix implemented; awaiting verification on Windows.

**Repro (before fix):** open Appearance Rules, left-click a Property or Value button
once. Expected a menu; nothing opened. Right-click search still worked.

**Cause:** `Menu.showAtPosition()` ran inside the button's `click` handler. The same
click/mouseup sequence could dismiss the menu on Windows; macOS event ordering hid it.

**Fix:** `showMenuAt()` in `src/utils/menuHelpers.ts` defers the menu by one task.
Used by Appearance Rules and Frontmatter Clinic menus. Verify on Windows: menu opens
and stays open, selection updates the row, outside click closes the menu without
closing the modal.

### Appearance Rules modal: Escape layering

**Status:** known, not fixed.

**Report:** the modal has layered transient UI (target/value menus, search popover,
file-value popover, icon/colour pickers). A single Escape can close the entire modal
instead of only the top layer. Expected: Escape closes the open menu/popover first;
a second Escape closes the modal. Revisit if the popovers/menus do not consume the
key consistently.

## Pending design

### Future file properties — Size, Path

Extension is implemented for Appearance Rules and Frontmatter Clinic. The same
file-property shape (`fileProperty`, parsed values, text popover/validator) should
carry later properties such as Size ranges and Path prefixes/globs. Each property
supplies its own validator and matcher; the popover stays a wide textbox.

## Deferred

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

## Parked — far future, probably never

| Item | Why parked |
|---|---|
| CDP driver for unattended harness runs | The in-process harness already runs the real app; CDP only removes the click. Its accuracy is limited to structural assertions, and it adds Electron/CDP churn plus GUI-CI cost for a task that is already cheap locally. |
| Automate the render-regression matrix | The gesture, layout and feel rows stay manual either way; screenshot diffing is flaky, and the manual matrix is the confidence layer, not an obstacle to remove. |
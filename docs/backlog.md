# Backlog

One place for work that is not done, grouped by what it needs:

- **Known issues** — defects with a reproduction; fix when scheduled.
- **Pending design** — feature is agreed, one decision is still open.
- **Deferred** — optional work deliberately postponed.
- **Parked** — not planned.

## Known issues

### Appearance Rules modal: Escape layering

**Status:** known, not fixed; deferred.

**Report:** the modal has layered transient UI (target/value menus, search popover,
file-value popover, icon/colour pickers). A single Escape can close the entire modal
instead of only the top layer. Expected: Escape closes the open menu/popover first;
a second Escape closes the modal.

**Fix route:** `PortalsModal` already owns our custom modal surface
(overlayStack Escape, backdrop, lifecycle, single-instance; no focus trap by
design) and is used by FrontmatterPopup, ColorPickerModal and others.
AppearanceRulesModal is still one of the remaining Obsidian `Modal`s. Moving it
onto `PortalsModal` puts it in `overlayStack`, so popovers close first and the
modal closes second without rebuilding modal infrastructure. Remaining work:
adapt layout CSS that assumes `.modal-content`, pass the custom container instead
of `modalEl` to popovers, and cover native Obsidian `Menu`s (they are not in
`overlayStack`, so they may need a small adapter layer to close on the first
Escape).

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

### Future file properties

Extension is implemented through the file-property registry. See
[file-properties.md](file-properties.md) for scope (file properties only — no
metadata cache or file contents), candidates (Path and Size are the worthwhile
next ones; hidden/dotfile is interesting but undecided), and the checklist for
adding a definition. Name and timestamp properties are not priorities; timestamps
are unreliable on synced vaults.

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

## Parked — not planned

| Item | Why parked |
|---|---|
| CDP driver for unattended harness runs | Parked for good: the in-process harness already runs the real app; CDP only removes the click. Its accuracy is limited to structural assertions, and it adds Electron/CDP churn plus GUI-CI cost for a task that is already cheap locally. |
| Automate the render-regression matrix | Not planned: it would require building and maintaining Chrome/Electron inside the repo. The render-regression matrix stays one manual test with values recorded by hand — the confidence layer, not an obstacle to remove. |
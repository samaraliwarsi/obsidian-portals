# Backlog

Optional work that is deliberately not done. Nothing here is a defect; each entry has
a reason it was deferred.

## Rendering

| Item | Why deferred | Effort |
|---|---|---|
| Virtualise large tag portals | harness S6 measures ~19 ms for 100 rows, so this only matters at several hundred | 1–2 days |
| Panel scroll across restarts | session-only was accepted; persisting invites stale offsets | 2 h |

## Modals and popovers

| Item | Why deferred | Effort |
|---|---|---|
| `attachPopoverLifecycle` helper (outside-click, reposition, teardown shared by the three popovers) | positioning is context-dependent (tab opens down, left panel opens right, mobile differs); see `architecture.md` | 1 day |
| Popover base class | same reason; composition was chosen over inheritance | — |
| File icons on Obsidian editor tabs | patches Obsidian's chrome, conflicts with icon plugins, permanent maintenance | 1–2 days + upkeep |
| Move `AppearanceRulesModal` onto `PortalsModal` | only needed if popover-first Escape inside it becomes a requirement | 1 h |

## Testing

| Item | Why deferred | Effort |
|---|---|---|
| CDP driver for unattended harness runs | the in-process harness covers local runs; this only removes the click | 1 day |

## Open observations (not reproduced)

| Report | Status |
|---|---|
| Move file showed no immediate update for the first attempts (test vault) | **Fixed**: pressing Enter in the inline rename without changing the name skipped cleanup, leaving `renaming = true`; `isBusy()` then deferred every render until an unrelated click. Both rename paths now clean up on the unchanged-name return, and `isBusy()` self-heals a stale flag. |

## Documentation

- `settings-render-matrix.md` observations for tab-level settings now read
  `intent:chrome`; re-run that section if the intents change again.
- `render-regression-matrix.md` remains the behaviour contract and should be re-run
  after any change to the render bus, chrome, or tree scope.

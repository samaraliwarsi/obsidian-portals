# Backlog

Optional work that is deliberately not done. Nothing here is a defect; each entry has
a reason it was deferred.

## Rendering

| Item | Why deferred | Effort |
|---|---|---|
| `AppearanceRulesModal` → `invalidate('tree:appearance')` instead of calling `refreshFileAppearances()` directly | works today; the change is for observability (it would appear in captures) | 10 min |
| Tab colour while summaries are enabled: `chrome` + `tree:structure` instead of `all` | correctness first; two intents need testing together | 1 h |
| Virtualise large tag portals (100+ files ≈ 50–70 ms build) | structural change; current cost is acceptable | 1–2 days |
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
| In-app harness (`render-harness.md`) | the manual matrix still covers the paths; unit tests cover logic | 1–2 days |
| Unit tests for `sectionsRenderer` grouping | needs mocked metadata cache; lower value than the current four suites | half a day |

## Documentation

- `settings-render-matrix.md` observations for tab-level settings now read
  `intent:chrome`; re-run that section if the intents change again.
- `render-regression-matrix.md` remains the behaviour contract and should be re-run
  after any change to the render bus, chrome, or tree scope.

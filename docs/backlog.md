# Backlog

Optional work that is deliberately not done. Nothing here is a defect; each entry has
a reason it was deferred.

## Rendering

| Item | Why deferred | Effort |
|---|---|---|
| Virtualise large tag portals | harness S6 measures ~19 ms for 100 rows, so this only matters at several hundred | 1–2 days |
| Panel scroll across restarts | session-only was accepted; persisting invites stale offsets | 2 h |

## Documentation

- `settings-render-matrix.md` observations for tab-level settings now read
  `intent:chrome`; re-run that section if the intents change again.
- `render-regression-matrix.md` remains the behaviour contract and should be re-run
  after any change to the render bus, chrome, or tree scope.

## Parked — far future, probably never

| Item | Why parked |
|---|---|
| CDP driver for unattended harness runs | The in-process harness already runs the real app; CDP only removes the click. Its accuracy is limited to structural assertions, and it adds Electron/CDP churn plus GUI-CI cost for a task that is already cheap locally. |
| Automate the render-regression matrix | The gesture, layout and feel rows stay manual either way; screenshot diffing is flaky, and the manual matrix is the confidence layer, not an obstacle to remove. |

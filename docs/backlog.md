# Backlog

One place for work that is not done, grouped by what it needs:

- **Known issues** — defects with a reproduction; fix when scheduled.
- **Pending design** — feature is agreed, one decision is still open.
- **Deferred** — optional work deliberately postponed.
- **Parked** — not planned.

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

### Obsidian review lint cleanup

Mechanical warnings from the Obsidian plugin review lint, deferred until after
the mobile Native Interface migration:

- `src/dev/harness.ts`: replace `Vault.delete()` cleanup calls with
  `FileManager.trashFile()` (or a suitable harness cleanup path), and remove the
  two console logging lines.
- Remove unnecessary type assertions in `src/modals/colorModal.ts`,
  `src/renderers/frontmatterClinic.ts`, and `src/utils/portalsActions.ts`.
- Fix the two unsafe spreads of `Array.isArray()`-narrowed `any[]` in
  `src/utils/frontmatterEditHelpers.ts`.

The review lint did not flag the `activeDocument` / `document` / `window` uses
that matter for 1.16 multi-document support, so those are handled by the mobile
migration rather than this cleanup.

## Parked — not planned

| Item | Why parked |
|---|---|
| CDP driver for unattended harness runs | Parked for good: the in-process harness already runs the real app; CDP only removes the click. Its accuracy is limited to structural assertions, and it adds Electron/CDP churn plus GUI-CI cost for a task that is already cheap locally. |
| Automate the render-regression matrix | Not planned: it would require building and maintaining Chrome/Electron inside the repo. The render-regression matrix stays one manual test with values recorded by hand — the confidence layer, not an obstacle to remove. |
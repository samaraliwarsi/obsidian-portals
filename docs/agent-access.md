# Agent access (CLI / MCP) — to be decided later

**Status:** to be decided later. Not scheduled, no current demand assumed.
Either path needs considerable implementation and testing, and could start as a
private/personal workflow before becoming a released feature.

## Short version

Agents can already control Obsidian through the CLI and edit vault files, but
they cannot interact with Portals' own state (portals/spaces, appearance rules,
hidden items, Clinic views, icons/colours, reminders, side-panel tabs, etc.).
Two possible interfaces would give them that access:

- a **Portals CLI** over a plugin-hosted local bridge (current preference), and/or
- an **MCP server** exposing the same operations to MCP clients.

Both should be built over one plugin-side operation/service layer so behaviour,
validation and rendering stay consistent. Everything must go through the running
plugin: validation → `saveData` / vault APIs → `RenderBus` intent. Writing
`data.json` or vault files behind the plugin's back would bypass caches and UI
updates and is not an acceptable implementation.

## The toggle question

**Both layers need an explicit setting toggle, off by default.** A user may not
want Portals to expose any agent surface; enabling must be an informed choice
(desktop-only, with clear endpoint/token/permission controls).

Likely shared settings/permission options to decide later:

- Enable agent access (off by default; desktop only — mobile cannot host it)
- CLI vs MCP (or both)
- Permission mode: read-only / Portals state writes / navigation / vault
  mutations (or per-category toggles)
- Auth/endpoint details (local-only, token copy/regenerate, active status)
- Include hidden items in queries
- Dry-run / confirmation for destructive actions
- Audit log
- Device-local storage for port/token/enabled state (must not sync through
  Obsidian Sync via `data.json`)

## CLI path

**Preference leaning towards CLI.**

Pros / reasons:

- Our agents already work through a shell and use the Obsidian CLI; a CLI fits
  naturally alongside vault/file operations.
- Command-shaped operations with `--json`, exit codes, `--dry-run`, `--yes`,
  `--help` are easy for agents to discover, script, compose and test.
- No MCP host configuration/protocol/session maintenance per client.
- Can be developed privately for personal use first and released later only if
  mature and wanted.

Considerations / tradeoffs:

- It still needs a plugin-side bridge (local HTTP/IPC + token) because Portals
  state lives in the running plugin; a standalone CLI does not remove the
  loopback/access surface, it just changes the client.
- Packaging/install path for the CLI needs a decision (bundled Node script? npm?
  plugin folder path? user-installed?).
- **Registering Obsidian commands/command-palette entries is user-visible and
  more intrusive.** A standalone CLI talking to a bridge can avoid palette
  pollution; command registration would only be for optional shortcuts, not the
  main API. If Obsidian's official CLI can invoke plugin commands, that route
  has limited structured arguments/results.
- Multiple vaults/windows need discovery (`--vault`/cwd/local discovery file)
  and port-conflict handling.
- Personal-use vs released path: private bridge/script can be simpler initially;
  a public release would need tests, docs, compatibility and security review.

## MCP path

Pros / reasons:

- Structured tool/resource discovery with schemas, annotations
  (`readOnlyHint`, `destructiveHint`), and resources make Portals a first-class
  connector for non-shell / GUI MCP clients.
- Works for hosts that cannot run shell commands; no shell docs needed.
- Streamable HTTP on loopback fits modern hosts (e.g. DSH/OpenMotion); an
  optional stdio bridge could cover stdio-only clients.

Considerations / tradeoffs:

- **Opening a local MCP server exposes an access surface to other clients** —
  privacy/security is harder to reason about than a shell command the user runs
  themselves. Must be loopback-only, token-authenticated, permissioned,
  audited, and off unless toggled on.
- Needs per-client endpoint/token configuration and MCP protocol/session
  maintenance; more moving parts than a CLI.
- Still requires the same plugin-side operation layer and RenderBus writes;
  MCP is an adapter over the bridge, not a shortcut around it.
- Tool surface can grow large; needs careful naming, validation and permission
  grouping so agents do not get broad destructive defaults.

## Possible operation surface (for either client)

1. **Read-only first:** status/vault summary, spaces/portals/stacks, space
   files, resolved file appearance, Clinic saved views and filter queries,
   reminders, appearance rules, current UI state.
2. **Portals state writes:** appearance rules, Clinic views/filters, hide/unhide,
   custom icons/colours, tab/space ordering and display names, reminders,
   context notes — validated, persisted, and emitted through `RenderBus`.
3. **Navigation/UI:** open/reveal file, switch portal/side-panel tab, expand or
   collapse panels.
4. **Vault mutations last/separate:** new note/folder/canvas/base, move,
   duplicate, delete. Obsidian CLI already handles general vault files, so
   Portals could leave most of this out.

General note content editing/reading is better left to Obsidian/other tools;
Portals' scope is its own configuration, organization, appearance, Clinic,
reminders and navigation.

## Decision points for later

- CLI only, MCP only, or CLI first with MCP as a later adapter?
- Private personal path first, then evaluate whether to ship a supported
  feature (no demand assumed today)?
- Is optional Obsidian command registration acceptable, or should it stay a
  standalone CLI over a local bridge?
- Permission model and confirmation UX for writes/destructive operations.
- Effort/testing budget: either path needs substantial work; MCP adds protocol
  and exposure concerns without removing the plugin bridge work.

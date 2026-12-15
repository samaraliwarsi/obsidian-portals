# File properties

What a "file property" is in Portals, what is deliberately out of scope, and
which candidates are worth adding later.

Appearance Rules and Frontmatter Clinic can target either:

- a **frontmatter property** (`property` + `value`), or
- a **file property** (`fileProperty` + `fileValues`).

Only **Extension** is implemented today. The model is shaped around a small
registry so later properties do not need parallel branches in each surface.

## Scope

File properties come from the file itself as Obsidian exposes it on `TFile`:
`extension`, `path`, `basename`, `name`, and `stat` (`size`, `ctime`,
`mtime`), plus cheap derivations from those fields (folder, hidden/dotfile,
file kind, depth).

Not file properties:

- **Obsidian metadata cache data** — has frontmatter, frontmatter property
  existence/count, tags, aliases, links/backlinks, embeds. These are already
  available and are frontmatter/metadata queries (Clinic already has
  `No frontmatter`); they are not part of this file-property model.
- **File contents / OS metadata** — word or character counts, text, encoding,
  line endings, checksum, true MIME type, permissions/owner. These require
  reading the file or are not exposed by Obsidian's API.

## Candidates

| Property | Source | Assessment | Input shape |
|---|---|---|---|
| **Extension** | `file.extension` | Implemented. | Comma/space list, lower-case, no dot. |
| **Path / Folder** | `file.path`, parent folder | Worthwhile later. Useful for tree-scale rules (e.g. an archive folder, attachments folder). Folder match and/or path prefixes/globs. | Comma list of prefixes/globs; folder exact/prefix. |
| **Size** | `file.stat.size` (bytes) | Worthwhile later. Needs sensible units and ranges, not a flat list. | Numeric range/threshold editor, e.g. `>10MB`, `1MB..5MB`. |
| **Hidden / dotfile** | name or path segment starts with `.` | Interesting; cheap derived boolean. Decide later whether it belongs here or as a Clinic view. | Boolean/enum picker. |
| **File kind / category** | derived from extension | Interesting but mostly redundant with Extension (markdown, canvas, base, image, audio, video, pdf, other). Only worth it if a friendly category is actually needed. | Multi-select enum. |
| **Folder depth** | derived from `file.path` | Niche; useful only for broad rules ("top-level only"). | Numeric range. |
| **Name / Basename** | `file.name`, `file.basename` | Not worthwhile: noisy and usually better served by path patterns or search. | — |
| **Created / Modified** | `file.stat.ctime`, `file.stat.mtime` | Not reliable as user-facing truth: synced vaults can change these timestamps. Avoid for now. | Date range (if ever). |
| **Age** | derived from timestamps | Same reliability concern as modified/created. | — |

Decisions so far: Path and Size are the only properties currently judged
worthwhile for a future addition; hidden/dotfile is interesting but undecided;
Name and timestamp properties are not priorities; metadata cache and contents
stay out of scope.

## Current implementation

- `src/types.ts`: `FilePropertyId = 'extension'`; `AppearanceRule` and
  `ClinicFilter` carry `fileProperty?: FilePropertyId` and `fileValues?: string[]`.
- `src/utils/filePropertyValues.ts`: `FILE_PROPERTIES` registry keyed by id.
  Each `FilePropertyDefinition` owns:
  - `label`, `placeholder`, `hint`, optional `width`
  - `parse(input, files)` → `{ values, unknown, error }`
  - `matches(file, values)`
  - `formatValues(values)`
  - optional `describeUnknown(unknown)`, `isComplete(values)`
  - optional Clinic grouping hooks: `clinicGroupKey`, `clinicGroupLabel`,
    `clinicGroupValue(file)`
- `src/modals/popovers/filePropertyValuePopover.ts`: property-driven text
  editor. It reads placeholder, parser, hint, unknown warning and width from
  the definition; surfaces can override width (Clinic uses compact width).
- `src/modals/native/appearanceRulesModal.ts`: builds the File property menu
  and editor from the registry; completeness check is property-aware.
- `src/renderers/frontmatterClinic.ts`: builds the File property menu, editor
  call, value label and grouping option from the registry; fetching files and
  matching goes through the definition.
- `src/main.ts` (`getFileAppearance`): matches file-property rules through the
  same definition.
- Current Clinic constraint: one file-property filter only, cannot mix with
  frontmatter filters; extension saves `clinicState.groupBy = '__extension__'`.
  Keep stored keys stable when adding properties.

## Adding a new property

1. Add its id to `FilePropertyId` in `src/types.ts`.
2. Add a `FilePropertyDefinition` in `FILE_PROPERTIES`:
   parse, validate, match, format, unknown warning, optional grouping and
   completeness. Use `FileLike` fields only; do not read file contents or
   metadata cache from a definition.
3. For text-list properties (Path-like), the existing popover is enough. For
   Size ranges or date/enum properties, add the appropriate editor/validator
   while keeping the same `fileProperty`/`fileValues` state shape and menu
   entry point.
4. Confirm both surfaces pick it up automatically: Appearance Rules and Clinic
   menus/labels/matching/grouping read the registry. Add tests for parser,
   matcher, completeness and grouping.
5. Update this doc and the backlog if the candidate list changes.

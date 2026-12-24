# Portals for Obsidian

<div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
<a href="https://github.com/samaraliwarsi/obsidian-portals/releases"><img src="https://img.shields.io/github/v/release/samaraliwarsi/obsidian-portals" alt="GitHub release"></a>
<a href="https://github.com/samaraliwarsi/obsidian-portals/releases"><img src="https://img.shields.io/github/downloads/samaraliwarsi/obsidian-portals/total" alt="Downloads"></a>
<a href="https://github.com/samaraliwarsi/obsidian-portals/stargazers"><img src="https://img.shields.io/github/stars/samaraliwarsi/obsidian-portals" alt="Stars"></a>
<a href="https://github.com/samaraliwarsi/obsidian-portals/blob/main/LICENSE"><img src="https://img.shields.io/github/license/samaraliwarsi/obsidian-portals" alt="License"></a>
<a href="https://github.com/samaraliwarsi/obsidian-portals/actions/workflows/ci.yml"><img src="https://github.com/samaraliwarsi/obsidian-portals/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="https://github.com/samaraliwarsi/obsidian-portals/actions/workflows/codeql.yml"><img src="https://github.com/samaraliwarsi/obsidian-portals/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
<a href="https://obsidian.md"><img src="https://img.shields.io/badge/Obsidian-Plugin-blue?logo=obsidian" alt="Obsidian Plugin"></a>
</div>

Portals enhances your Obsidian file navigation by letting you pin any folder or tag as a customisable tab, a Portal into your selected folder trees. Add icons to Tabs, background colours, gradients and rearrange them to suit your workflow.

![Portals_Main](Screenshots/Portals_Main.png)

![Portals_Side](Screenshots/Portals_Side.png)
## ✨ Features

- **Pin folders & tags** as tabs at the top of the file pane.
- **Stacks** – group multiple tabs into collapsible stacks.
- **Custom icons, colours & emojis** – Use Phosphor, Lucide, or native emojis; picker includes favourites and a custom paste field.
- **Auto collapse folders** - Automatically fold and unfold folders or tag summaries that are in use.
- **Appearance Rules** - Color and assign icons to files based on frontmatter or file properties (such as Extension) using priority-based rules.
- **File preview** – Show content snippets below filenames; toggle per file or globally. This can include tags and tasks.
- **Sections** – Organise folders or tags into foldable, reorderable sections by property or extension; use `Portals: Fold or expand all sections` to fold/unfold a portal at once.
- **Dynamic commands** – Every portal tab (folder or tag) is registered as its own command in the command palette for quick switching without leaving the keyboard.
- **Auto backups** – Automatically save `data.json` on Obsidian reload.
- **Six visual styles** + compact tree view + bold folder names.
- **Tag grouping & subtag support** for tag portals.
- **Multi‑select** files, folders, and tags with `Alt+Click` or `Swipe right`. Use multi-select toolbar for actions. 
- **Command palette** support includes many commands that can enhance workflow, especially when coupled with hotkeys. 
- **Foldable floating action buttons** for note/ folder creation, tag grouping, sections, collapse and sort. 
- **Quick-add buttons** for folders, tags to quickly create new items inside the target folder or tag.
- **Custom display names** for tabs, stacks. 
- **Side Portal** - A modular, collapsible, resizable view containing, **Bookmarks**, **Recent Files**, **Context notes**, **Hidden**, **Reminders**, **Properties** and **Journal**. 
	- **Context Notes** - an expansion to the older Folder notes feature. Context notes apply to folder as well as tags. 
	- **Recents** - Shows recent files list from across the vault. 
	- **Bookmarks** - Shows bookmarked files, folders or web links.
	- **Journal** - A viewing and marking tool for Daily Notes with a quote display feature. 
	- **Hidden** - Place to show files, tags and folders hidden from the main view. 
	- **Properties** - a full database view with multi-property filtering, saved views, grouped lists and much more for property based querying. 
	- **Trash** - A trash explorer for notes and folders based on Obsidian's `.trash` folder at vault root. 
	- **Reminders** - A side portal view for tracking due dates on notes.
- **Drag & drop** – Reorder portal tabs, stacks and side-portal tabs with the mouse or long-press drag on touch; drop files from your OS file manager into folder portals (desktop).
- **Mobile friendly** – Responsive design with touch drag/reorder that works on small screens. Tested on Android (more platforms coming).
- **Export/Import settings** – Backup your tab configuration or transfer it to another vault using json files from `Settings`.

> For a full featured guide, checkout [Portals guide](https://github.com/samaraliwarsi/obsidian-portals/blob/main/Portals_Guide.md)

> [!Note]
> - Please back up your data file after preferences setup, colour & icon choices. Copy the file `.obsidian/plugins/portals/data.json` to a safe location. You can also export the same via `Settings` and later import it. Make sure to backup before any plugin updates. 
> - Portals requires Obsidian 1.16.2 or later. If you're on an older version, update Obsidian please.
> - For best results,
> 	- On mobile: Works best with Baseline Theme as the theme renders vault on the top side. On other themes, turn off floating navigation in settings, i.e. Settings > Appearance > Floating Navigation. 
> 	- On desktop, you may need to turn off vault hiding if your theme hides the vault selector on the lower side. 
> 	- **Auto backups** – Enable in settings to save your configuration automatically on Obsidian reload.

## ⚙️ Installation
	
### Using Community Plugins

1. **Enable community plugins**: Go to Settings → Community plugins → Turn on community plugins
2. **Install Portals**: Click "Browse" → Search for "Portals" → Install



### Using BRAT (Beta Reviewers Auto-update Tester)

1. Install the **BRAT** plugin from the Obsidian community plugins (if you haven’t already).
2. Open BRAT settings and click **Add Beta plugin**.
3. Enter the repository URL: `https://github.com/samaraliwarsi/obsidian-portals`.
4. Click **Add Plugin** – BRAT will download and enable the latest release.



### Manual installation

1. Download the latest release from the [releases page](https://github.com/samaraliwarsi/obsidian-portals/releases).
2. Extract the files into your vault’s `.obsidian/plugins/portals/` folder.
3. Enable the plugin in Obsidian settings.

## 🚀 Quick start

- First installation - use Ribbon menu or command palette to open **Portals** view.
- Add portal tabs using settings or command palette. 
- Add existing portals to stacks using `Right-click` context menu on tabs.
- Drag tabs left/right to reorder (long-press on touch devices).
- Add **Side Portals** using settings, command palette.
- **Side Portal** can be turned off for mobile devices.
- Customise tags, stacks and folders. 

> For detailed walkthroughs and tips, read the **[Portals Guide](https://github.com/samaraliwarsi/obsidian-portals/blob/main/Portals_Guide.md)**.

## 🧑‍💻 Development

Clone the repository, install dependencies, and build:

```bash

git clone https://github.com/samaraliwarsi/obsidian-portals.git

cd obsidian-portals

npm install

npm run build

```

The built `main.js` and `styles.css` will be in the root folder. Copy them into your test vault’s `.obsidian/plugins/portals/` directory.

While working, `npm run dev` watches both TypeScript and CSS sources and updates `main.js` / `styles.css` in the root folder.

## For contributors

- [Rendering architecture](docs/architecture.md) — how renders are triggered, contracts, invariants
- [Regression matrix](docs/render-regression-matrix.md) — 26 scenarios with pass criteria
- [Settings matrix](docs/settings-render-matrix.md) — which setting reaches which surface

## 📝 License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

---

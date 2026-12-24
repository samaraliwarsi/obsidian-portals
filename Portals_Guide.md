# PORTALS PLUGIN USER GUIDE

Welcome to **Portals** – an Obsidian plugin to enhance user file navigation. This plugin enables users to pin any folder or tag as a customisable tab, a Portal into user selected folder/ tag trees. This guide covers every feature, from obvious buttons to hidden shortcuts. The guide is updated to **Version 1.7.0**

>Portals requires **Obsidian 1.16.2 or later**.

---
## INSTALLATION

1. **Using Community Plugins**
	- Enable community plugins: Go to Settings → Community plugins → Turn on community plugins
	- Install Portals: Click "Browse" → Search for "Portals" → Install

2. **Using BRAT (Beta Reviewers Auto-update Tester)**
	- Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin from the Obsidian community plugins.
	- Open BRAT settings and click Add Beta plugin.
	- Enter the repository URL: `https://github.com/samaraliwarsi/obsidian-portals`.
	- Click Add Plugin – BRAT will download and enable the latest release. 

3. **Manual Installation**
	-  Download the latest release from the [releases page](https://github.com/samaraliwarsi/obsidian-portals/releases).
	- Extract the `manifest.json`, `styles.css` and `main.js` files into obsidian vault’s `.obsidian/plugins/portals/` folder.
	- Enable the plugin in Obsidian settings.

---
## GETTING STARTED

- Once installed, from `Community plugins`, find `Portals` and enable the plugin. 
- Open command palette `Cmd/Ctrl+P`, type and choose `Portals: Open explorer`.
- This can also be done from the ribbon menu which will have an icon for portals after plugin is enabled. 

>After setting up plugin preferences, please create a backup. The plugin is in active development and will go through several changes over time, it's advisable to keep a data backup. Users can do this three ways:
> 	- Copy the `data.json` file at `.obsidian/plugins/portals/` and save it at a secure location. 
> 	- Open `Settings → Portals`, switch to the **Maintenance tab**, scroll to **Backup & restore**, and click `Export`, then save the file at a secure location. 
> 	- Or turn on auto backups; refer to the auto-backup section of this guide to understand how it works. 

>To enable full context menus with icons, turn off `Native menus` setting in Obsidian, found inside `Settings - Appearance`.

---
## ADD PORTAL TABS

Folders, tags can be added as portals in two ways,
1. **Add Portals using command palette.** - Press `Cmd/Ctrl+P` and type **Portals: Add portal tab**, this will trigger a modal to add folders or tags as Portals. Users can select multiple items using `Alt+click` and add them all in one go. 
2. **Add portals using settings**
	-  Open `Settings → Portals`. Switch over to the **Portal tabs** page. 
	- Under **Add new portal**, click `Add`.
	- Choose **Root Folders**, **Sub Folders**, or **Tags**. 
	- Select the folders or tags from the list and click `Add`. Once selected, the folder or tag will be greyed out. 
	- All active portals will be listed in settings in a collapsible list separated as Root folders, tags and subfolders.

> **Pin vault** – Root vault can only be added from settings. Enable `Pin vault` in settings to show Obsidian’s vault root as a tab. Vault root is placed on the left by default and can be dragged to reorder like any other tab; the `Tab name display` setting has no effect on it. 
### Portal tab customisations 

**Reordering and context menu customisations**
- Drag and drop tabs with mouse (hold for a moment on touch devices).
- Use context menu on portal tabs to `Rename portal`, change colour or icon.
 
 **Active Tab Behaviour**
- The active tab is highlighted with a coloured bottom border. This colour will be the theme accent colour, or if `Tab colours` setting is enabled, match the colour chosen by the user for this particular portal. 
- By default the active tab shows its name; users can change this in settings using `Tab name display`. Any tab names hidden using this setting will always show tooltips on mouse hover. Tooltips, as of now, are only available on desktop. 

> Portal tab context menu will not show option to change colour if `Tab colours` setting is off. Without that setting, the custom colours don't apply to tab bottom borders.
### Tab settings 

These settings are available in **Portal tabs** page of  `Settings → Portals`. 
#### Compact tabs
Compact tabs settings will reduce the spacing between tabs and the size of icons and names on tabs, stacks and side portals. 
#### Tab name display
Users can control how tab names appear in `Tab name display`. 
- Icons only – never show names; tooltip on hover.
- Show only active tab name – name appears only on the active tab.
- Show all tab names – always visible.
This setting applies to both the main tab bar and the side portal tabs.
#### Tab icon position
Choose if you want to display icons on left or right. This is relevant when `Tab name display` is not set to `Icon only`. This setting applies to both portal tabs and side portals. 
#### Tab colours
Tab colours define whether the bottom border of an active tab, or the left border of the pinned tab will carry the user defined colour respective to each active portal defined in **Active Tabs** section. When turned on, this setting extends into other sections as well, specifically the defined colour of `Pinned vault`,
- It applies to side portal tabs of Journal, Properties, Hidden etc. 
- It applies to `Styles`, specifically to the file tree, recents, hidden, properties and bookmarks with **Portals** style. 
- `Tab colours to summaries` (when Styles is set to `Portals`) additionally applies the active portal’s colour to folder and tag summaries and side panel accents. 
#### Quick Tab Switcher
Assign a numeric badge (1–10) to any portal tab as a visual aid for rapid keyboard switching.
- `Right-click` a portal tab → **Set quick tab number…** → assign a number using the Quick switch tabs modal.
- Use command palette `Portals: Switch to [<number>] <portal name>` when a number is assigned, or `Portals: Switch to <portal name>` otherwise, or assign a hotkey (e.g., `Alt+1`, `Shift+2`) in Obsidian’s Hotkeys settings. *(Requires `Register portals in Obsidian command palette` to be enabled in `Settings → Portals` → **Utilities**.)*
- Display the numeric badge on tabs: enable `Show quick tab badge` in `Settings → Portals` → **Portal tabs** page.

---
## STACK

Portal tabs can be catalogued into collapsible stacks. To create a stack, 
- `Right click` on a portal tab and select `Add to stack`. 
- This creates a stack with the same name as the portal. The name can be edited using context menu. 
- Once a stack is created more items can be added, removed from it using context menu. 
- `Delete stack` option in context menu, removes the stack and the contents appear as regular unstacked portals. 

### Stack settings
There are some settings available for stacks. To access them go to `Settings → Portals` and switch over to the **Portal tabs** page, go down to access the **Stacks** section. 
-  `Hide stack names` setting can change if the stacks appear with a name or just the icon. 
- `Stack icon position` setting can change the position of icon display on a stack from left to right.
- `Show stack count` is a dropdown that can help show number of portal tabs inside a stack. The number can be shown while closed, always or turned off using the dropdown. 
- `Colored stack icon` can have the stack icon displayed as the Obsidian accent colour or custom colour, if user has defined a custom colour. 
- `Auto-collapse stacks` is a user setting that helps consolidate the view automatically, where one stack can collapse when another stack is opened. 

### Stack customisations

**Reordering stacks**
Stacks can be reordered by dragging with a mouse or touch. Stacks can be dragged to exchange positions with other stacks as well as unstacked portals. Portal tabs inside a stack can be rearranged inside the stack. 

> Stacks cannot be edited using drag, i.e. tabs inside the stack cannot be dragged outside, unstacked tabs outside cannot be dragged inside as of now. 

**customising stacks**
Stacks can have custom colours which will be used to define the border highlight and icon colour, if `coloured stack icon` setting is on. Stacks can have custom names. To customise a tab, press `Right-click` on desktop or `Long press` on touch devices. Stack customisations don't depend on `Tab colour` or `Background colour type` settings, they can always be edited from `Right-click` context menu. Stack icon colour however is affected by the `Colored stack icon` setting in the **Stacks** section inside the **Portal tabs** page of `Settings → Portals`.

---
## EXPLORER SETTINGS

The portal view can be customised in many ways, here we will explain each of them. 
### Replace file explorer
To make portals the default explorer when opening Obsidian, use the `Replace file explorer in left sidebar` setting inside the **Explorer** page in `Settings → Portals`. This will ensure portals remains the focused view every time Obsidian reloads. The default Obsidian explorer will still be available via Obsidian tabs. 
### Compact tree view
Compact tree view can help reduce the spacing between folders and file items. To enable, go to `Settings → Portals`, in the **Explorer** page, find `Compact tree view`, turn it on/ off based on personal preferences. 

### Auto collapse trees
A setting enables automatic folding and unfolding of folder and tag trees in the Portals explorer. This is a tree-level collapse behavior, distinct from the existing “Collapse/fold” floating action button that collapses subfolders.

### Styles
Portals offers several visual styles for the file/tag tree. Choose a style in `Settings → Portals`, go to **Explorer** page to open the dropdown options in `Styles`. The options are, 

| Style       | Description                                                                                 | Custom colours application                                            |
| ----------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Default** | Standard Obsidian look with icons and borders.                                              | Folder summary background colour + folder children dashed left border |
| **Minimal** | No icons; uses `•` and `◦` for bullets, less spacing.                                       | Folder name + folder children dotted left border                     |
| **Boxed**   | Each folder has a rounded border; files have a subtle bottom border.                        | Border bottom + solid folder children left border                    |
| **Portals** | Left border accent lines on folders and files.                                              | Folder summary left border (if `Tab colours` setting is off)          |
| **Shades**  | First‑level folders get progressively lighter grey backgrounds.                             | None                                                                 |
| **Hues**    | First‑level folders get a rainbow gradient (cyan to pink) with opacity decreasing by index. | None                                                                 |
### Background colour type
Each portal tab can have its own colour and transparency setting. The `Background color type` setting in **Explorer settings** can define whether portal views have `No color`, `Solid` or `Gradient`. This setting will apply to all active tabs. 

> These don't apply to side portal. 

### Bold Folder Names
This setting is available inside **Explorer** page in `Settings → Portals`. It can help make the folders and tag groups stand out from the rest of the file items. 

---
### Extension Badge
Non-Markdown files can display an extension badge. To turn this on, go to **Explorer** page inside `Settings → Portals`, find the setting named `Extension badge for non-markdown files`. The extensions are always shown on the right-hand side of each file. Non-Markdown files do not show a separate `active dot` when the badge is enabled; instead the badge reflects open state (accent when active, muted when open in an inactive tab). If the setting is on, the file's own extension (e.g. `.pdf`) is hidden from the filename. If the setting is off, the extension remains visible. 

---
### Quick-Add buttons
Quick-add buttons are enabled by a user setting `Quick-add icons` can be turned on in `Settings → Portals`. They allow users to create new folders or notes inside a target folder in a folder space. For tag space, only quick add new note is added, and it creates files with the tag of the space it was created in. The setting can be kept off, it can be used on `Desktop only` mode (hover to reveal), or kept active for all devices. Hover is not available on mobile, the icons are visible normally. 

---
### File Preview
Markdown files can display a content snippet below the filename in the file tree. To enable, go to `Settings → Portals` → **Explorer** page and turn on `Show file preview`. 
- Previews show file tags in folder spaces, and folders in tag spaces, if `Show file info bar` is enabled in **Explorer settings**.
- Toggle preview per file using the hover icon or via multi-select toolbar using the `Toggle preview` action. Preferences of per file collapse and expand are stored in user data.json. Preview toggles also affect visibility of Infobar and Task progress.
- If a file has no content, no preview appears.
- Disable globally using the setting or command palette, `Portals: Toggle file previews in explorer`. Users can add it to hotkey using Obsidian settings.

#### Task progress

Files containing open tasks can show progress below the preview. Enable with `Show task progress` in **Explorer** settings, which offers `Number` (`2/5`), `Ring`, `Bar`, or `Off`. Progress appears only while the file has incomplete tasks; a file with all tasks done or none shows nothing. The setting is tied to file previews — turning previews off, or collapsing a single file's preview with the `+`/`−` hover button, hides the task indicator with it.
#### File preview bulk toggle
This is a floating button activated only when file previews are enabled from settings. **Preview button** works on all files generally but respects the user defined expand or collapse of individual file previews over time. The file previews that user has manually turned off or on are saved in data.json and those are left unaffected by bulk opening or closing using the Preview button. This is to respect long term preferences for certain files that user may want to keep expanded or closed. 

>[!Note]
>A preview preferences clean up option is available. This can be used to reset all accumulated preview preferences from Settings, inside the Maintenance section. This can help users who have lots of files and wish to start over fresh with the introduction of the bulk preview button. 

---
### File & Header Tooltips
These can be enabled via `Settings → Portals` → **Explorer** page → `Show tree item tooltips`.

**File tooltips**
On desktops, when hovering over a file, a tooltip can show word count, last modified date, and full filename (if truncated by side panel width constraints). This is limited to Markdown files. Non-Markdown files only display full filename (if truncated by side panel). The word count and last modified stats are limited to Markdown files. 

**Header (folder/tag) tooltips**
On desktops, when hovering a folder or tag, a tooltip can show number of items inside, and the full name (if truncated by side panel width constraints). 

---
### Sections
Organise folders or tags into collapsible section breaks.  
- Enable sections via `Settings → Portals` → **Explorer** page → `Enable sections`, or using command palette `Portals: Toggle sections in explorer`.
- Use the **Sections** floating button (appears near the sort button when sections are enabled) to define section rules:
    - **Properties** – group by a frontmatter property. Use `Right‑click` on the property button to search properties already present in the vault's notes.
    - **Extensions** – group by file extensions.
- Section headers appear only when files fall into at least two groups; a folder/tag with a single group keeps its normal flat list.
- Click a section's fold caret or label to fold/unfold that section; the individual fold is remembered. The **Fold or expand all sections** command toggles the portal-wide default, while manual folds still win. **Clear section fold preferences** in Maintenance clears the manual folds so the command/default takes over again.
- Each section respects the current sort order. Use hover icons on section headers to reposition sections up or down.
- Sections can display different information on each portal space, with different properties, different orders based on user choices.

---
## SIDE PORTALS

A collapsible, resizable panel at the bottom of Portals. To enable it, go to `Settings → Portals`, switch to **Side Portal** page and turn it on. In order to display the side portal, one of its views must be selected. Side portals can be reordered by dragging (hold for a moment on touch devices). 

**On Right**
Side Portals can also be opened on the right side panel of Obsidian. The side portal modal has toggle options for it. Each side portal can be opened on the left or right side (not both at once).

**On Mobile** 
Mobile display of side portal may be affected by elements based on themes. On default obsidian, turn off the `Floating navigation` in `Appearance` settings on mobile. On other themes, depending on the CSS styling, side portal visibility on mobile may be affected to various degrees. Users can opt to disable the **Side Portal** on mobile from settings. 

> Side Portal works perfectly with [Baseline](https://github.com/aaaaalexis/obsidian-baseline) theme on mobile because the theme sends the vault selector to the top on mobile. Other themes that allow vault selector to be sent to top, on mobile, can also achieve the same. On desktop, some themes provide the option to hide the vault. That setting may visually conflict with side portal, it's better to turn off vault hiding. 

> **Commands** – Every side portal has a command palette action under `Portals: Show <name>` (`Show recent files`, `Show bookmarks`, `Show context notes`, `Show journal`, `Show hidden items`, `Show properties`, `Show trash`, `Show reminders`). The command opens that side portal; on the left side portal it enables the panel if needed.

The tabs available to be displayed in **Side Portal** are as described below. 

---
### Recent
- Shows the last 30 files opened in editor.
- Right‑click for context menu, Click to open.
- Updates live: the active editor file shows the accent active dot and other open tabs show a muted dotted indicator.
- Supports custom colours and icons for files as set by user. 
- Supports scroll saving to return where left off. 

---
### Bookmarks
- Mirrors Obsidian’s built‑in bookmarks.
- Right‑click on any bookmark or group to delete.
- Supports folders (groups) and individual bookmarks (files, URLs). 

> Note: This supports display of groups already created in Obsidian bookmarks. Users must create a group in obsidian bookmarks. Once done, any file can be added to that group from Portals and will be displayed as a group in side portal bookmarks. 

---
### Context Notes

#### Overview
A context note is a Markdown file with the *same name* as the folder or tag it was created from. It's placed inside the folder it was created from (if it belongs to a folder) or inside a dedicated, user defined folder (if it belongs to a tag). Context notes side portal is a viewing mode for **Context Note** feature. Please note that context notes is an expansion of the initial feature of folder notes which has changed in 1.2.0 and onwards to support both tags and folders, hence the name update. 
- To enable context notes feature, go to `Settings → Portals`, switch to the **Side Portal** page and scroll down to the **Context Note** section and turn on `Enable context notes`
- To view context notes in side portal, go to **Context notes** section in `Settings`,  press `Configure` and select the `Context notes` tab. This can also be done using command palette, `Cmd/Ctrl+P` and type *Configure side portals*, or using `Right click` on the triangular collapse button on the side portal collapsible window. 

> Context notes as a feature can function without being displayed on the side portal. However, the context note side portal tab will not display anything if the context note feature is off. 
#### Important Points
The context note tab shows the associated context note of the currently active portal, if it exists. If it doesn't exist, it shows a notice. Here are some important details about context notes feature, 
- Click a non-interactive area inside the side portal tab to open the context note in a new tab. Links, checkboxes/inputs, buttons and selected text are left alone. 
- Context note tab view renders Markdown, including embeds (up to 5 levels deep). 
- It supports [Dataview](https://github.com/blacksmithgu/obsidian-dataview) to help query the notes inside a folder. This needs the Dataview plugin, downloadable from community plugins or GitHub. For users new to Dataview, some queries can be found in the file [Portals_ContextNote_Queries](https://github.com/samaraliwarsi/obsidian-portals/blob/main/templates/Portals_ContextNote_Queries.md). A quick start template is also available, [Sample_ContextNote](https://github.com/samaraliwarsi/obsidian-portals/blob/main/templates/Sample_ContextNote.md). Both files can be downloaded from GitHub. 
- Context note tab in side portal is helped by a cache that saves the renders of last 20 used context notes in side portal. This helps save the view scroll position and save on the need for re-rendering during tab switches. A limit of 20 is used to keep the cache size in check. 
- Note that all context notes related to tags are created automatically with the same tag in their frontmatter. For subtags (for example `Writing/Fiction`) the tag is created as `Writing--Fiction`. This tag must not be removed for the note to display correctly in the context note side portal or to transfer when the Migrate folder option is used. 
- If context notes is disabled, the listeners, helpers, cache that help the feature are also turned off, making Portals somewhat lighter for users who don't prefer to use Context notes. 
#### Context note shortcuts
- To create a context note, use `Shift+Click` on any folder or tag, or create from `Context Menu`. If a context note already exists for the target folder, the key combo opens the context note in the current active tab. 
- `Cmd/Ctrl+Click` on a folder or a tag to open an existing context note in a new tab. 
#### Context note highlight type 
The folders & tags that have a context note can be highlighted with an accent-colour icon or an underline, or turned off. To toggle this, go to `Settings → Portals`, switch over to **Side portal** page, scroll down to the **Context Note** section and choose `Context note highlight type`. Context note highlight of icon colour is affected by `Tab colours` setting, making each portal capable of displaying a unique colour as defined by user preferences. 
#### Open context notes from Icon
Context notes can also be directly opened from the icon (apart from shades and minimal style as they don't show icons). To do this, go to `Settings → Portals`, switch to **Side Portal** page, scroll down to **Context notes** section and turn on `Open context note from icon`. 
#### Tag notes dedicated folder 
All context notes related to tags are saved in a dedicated folder called `_Tag notes` by default. Since tags aren't folder spaces, this has been opted as a storage folder for it, so as to keep the folder views clean of tag related context notes. If users decide to change this feature, it can be done from the `Tag notes folder` setting. Set your desired folder, type the name or choose from the `Browse` list. Once selected, it is important to press the red `Migrate` button to move the available tag related context notes into the new folder. 
#### Show context note in file tree 
Users can choose if they want to see the context note file inside a folder or a tag tree. To enable, turn on `Show context notes in file tree`. If `Enable context notes` setting is off, all context notes are displayed in file tree regardless of the other settings. 
#### Show closest context note

**For Folders**
The `Show closest context note` setting has three options: **Off**, **On, show status**, and **On, no status**. When enabled, the context note side portal shows the context note of the parent folder of the active file. If no context note exists in the parent folder, it looks one level upwards, walking up to the portal space or root. If none exist, it falls back to the portal tab's own context note. With the status option on, the panel shows `Following ➜ <note>` or `Fallback ➜ <note>` so you can see which note is being displayed.

**For Tags**
Tag portals and hierarchy is different from folders. Tags don't have a defined *Main* (a folder's main is clear using hierarchical tree), example a file can have `Writing` tag, a `Fiction` tag and a `Writing/in-progress` tag. It can be opened in a space of `Writing` as well as `Fiction` and both portal spaces can open the other tag as a `Group tag`. For this reason, defining a main for tags is tricky and depends on user configuration. For this reason, the `Show closest context note` setting for tags is implemented differently. A file open will show its nearest relative context note within the bounds of the active portal tab. When the active tab changes, and even if the file open is the same, it'll fall back to the context note of the active portal tab. Active portal tab in tag spaces is used as the hook to set context. This is a W.I.P feature which will evolve with user feedback. 

> To track what's being displayed, a status overlay option has been added to the dropdown setting to show what's being displayed.

#### New folder with context
This is a context menu option available in folder spaces. Users can trigger the creation of a folder using this setting. The new folder acquires the selected file as a context note, inherit its custom colour and icon (if defined).

---
### Journal
A dedicated side portal tab for sneak peak into daily notes. For its consistent performance, users need to point it to their daily notes folder and select the correct date format. To do this, go to `Settings → Portals`, switch to the **Side portal** page, scroll to the **Journal** section, set the date format used in their daily notes using `Journal date format` and select a `Journal folder`, it must be the same as daily notes folder. Users can type the path exactly or use the `Browse folders` option to select from a modal.  When using the Daily Notes core plugin, and if the folder is the same as defined in core plugin settings, users can leave the `Journal folder` setting empty. 

> [!info]
> 1. The feature is designed to work with daily notes core plugin. While support is extended to other plugins/ methods of daily notes, the most reliable behaviour can be expected with the core plugin. 
> 2. Date format matching, is critical. While the plugin is designed to use fall back date create time, its output can be inaccurate in quotes and file sorting. Hence, if date format does not match **all Markdown files** in the `Journal folder`, there are two levels of warnings 
> 	- A warning inside the journal. 
> 	- Further, if there are files that match the date but have other texts, a console debug message will be generated, highlighting the specific files that mismatch. To view it, users can go to console using `Cmd+Alt+i` on MacOS or `Ctrl+Shift+i` on Windows, and turn on verbose logging. 
> 3. Once `Journal date format` setting is applied correctly, or files are renamed to match that setting, the warnings will go away. 

The **Journal** side portal has two areas in display, 
#### File area
- This displays the note files inside the folder chosen in settings, or as defined by Daily Notes core plugin. It contains a button that can be toggled to display `All files`, `This month` or `This year` to filter between all the files in daily notes folder. 
- The files displayed here can be marked using `Right-Click` or `Long Press` (mobile). Marked files display a bottom border. 
#### Quotes
Quotes area is used to display snippets of text that user marks in their daily notes. These notes must be in the dedicated folder as defined in settings or by Daily Notes core plugin. The quotes are displayed using a 30 second timer and auto refresh. There are two buttons for this, 
##### Quote buttons
- **Random** – shows random quotes from all the daily notes available in the user pointed folder.
- **On this day** – shows quotes from the same day in all the months of the previous year, and on the same day and same month in the previous 10 years (today’s quotes are excluded). 
- **Marked files** – All quotes from marked notes appear here.
##### Marking Quotes
Quotes are extracted using a delimiter. Users must manually mark the snippets of text they wish to display across all their daily notes using the set delimiter. The default delimiter is `==`, for example `==This is a quote==` (the same as Obsidian’s highlight syntax). Users can change the delimiter in the **Journal** section of settings using the `Quote delimiter` dropdown.

> - Changes to quote delimiter or journal folder apply live without restarting Obsidian.
> - After changing the quote delimiter, mark quotes in your notes using the new delimiter. 
##### Quote indicator 
Quote indicator can help users figure out if and which of their files carry wrong delimiters or which carry the correct delimiters, based on the user settings. It can help in situations where users decide to change their delimiters. It provides a visual feedback for what files are successfully adding to the quote system and what files are not, without opening the files. The quote indicator dropdown provides a few choices, 
- Show a quote icon on the journal cards for daily notes that have quotes being extracted successfully. 
- Show a warning on journal cards for daily notes that have quotes but with wrong delimiter, which means quotes not extracted. 
- Show both and show none. 
Users can turn this on from `Settings → Portals`, switch to **Side Portal** page, scroll down to **Journal** section and use the dropdown on `Show quote indicator on date cards`. 
##### Default tab
Choose which Journal tab opens by default (All, Random, On this day, Marked) in `Settings → Portals` → **Side Portal** page → `Journal default quote tab`.

---
### Hidden
**Hidden** is a side portal that shows a list of items (files, folders, tags) that appear in the portal view. 
- Use the context menu to hide anything. Hiding a folder/ tag will also hide its contents. However, for a hidden tag, its content file can still appear on another folder. 
- Unhide options are available inside the Hidden side portal. Side portal also shows the type of item that was originally hidden, helping categorise items incase tags and folders share the same name. 
- Tag groups cannot be hidden, the feature is not enabled on them as they can be turned off using the `Tag groups` button. 

---
### Properties

**Properties** is a side portal that functions as a database view for Markdown files. It allows users to browse, filter, group, and sort files by frontmatter properties or file properties such as Extension, with support for multi-property queries, saved views, and inline editing. The main features are as follows:
#### Filtering
- The **Status** (property) filter dropdown contains all available frontmatter properties found in the Markdown files of the vault, an option to display files with no frontmatter, and **File property → Extension** for filtering by file extension.
- The **Filter** (value) filter dropdown narrows the results down to specific values of the selected property or properties. A value filter requires at least one property to be selected first.
- Multiple property filters can be applied simultaneously, allowing users to build compound queries across several frontmatter fields at once.
- Both the **Status** and **Filter** buttons support a search mode. To enable search, users `Right-click` on either dropdown button and type their input to reveal suggested entries from all available options.
#### Grouping
- Files can be grouped by any frontmatter property, with each group rendered as a collapsible section in the list. In Extension file-property mode, files are grouped by extension automatically.
- Groups can be collapsed or expanded independently, making it easier to navigate large result sets without losing the active filter context.
- Grouping respects the current filter and sort order, so grouped results remain consistent with the query in use.
#### Sorting
- Sort order is controlled separately from the filtered count badge. Files can be sorted by **Name** (ascending/descending), **Created** (oldest/newest), or **Modified** (oldest/newest).
#### Saved custom views
- Configured filter, grouping, and sort setups can be saved as named custom views for quick recall. Saved views allow users to switch between frequently used database configurations without rebuilding the query each time.
#### Controls panel
- The entire controls panel (filters, search, grouping, and related options) can be collapsed, giving more vertical space to the file list when the query is already configured
#### Inline editing
- Value badges displayed on files in the list can be edited inline, directly within the Properties panel, without opening the frontmatter editor.
#### Preferences & options

- A user preference controls whether the count of queried files is shown (`Hide filtered badge`), and another controls whether the value badge is displayed on files in the list (`Show current value`).
- The global date display setting (`YYYY-MM-DD`, `DD-MM-YYYY`, `MM-DD-YYYY`) applies to how date values are rendered in this panel. This is a display-only format; files continue to store dates as `YYYY-MM-DD`. The Journal side portal retains its own separate date settings.
- This side panel supports multi-select using `Alt+click` or `Swipe-right` on mobile. For range selection, users can use `Alt+Shift+Click`. Multi-select actions are performed via the portal's multi-select toolbar, which includes options for bulk editing frontmatter properties or resetting colours. Future updates will add more multi-select options here.
- The Properties panel pauses updates while the **Frontmatter editing** modal is open, so that all changes can be bulk rendered in one go. This improves performance when editing a large number of files. Once the modal closes, the panel renders to show the updated state.
- **Cache** – The Property browser works on a cache system, so it lazy-loads its data while listening for actual changes in file frontmatter, as well as file create, delete, and rename operations.
### Trash
 The trash side portal is for files and folders that are sent to Obsidian's native trash folder, the `.trash/` folder at root of your vault. Trash side portal works if the `Deleted files` setting in Obsidian is set to `Move to obsidian trash`. Users can manage trash items - delete/ restore individually or Empty all/ Restore all. An easy way to manage trash without leaving Obsidian app. 

---

### Reminders
A side portal for tracking due dates attached to file front matter. 
- Right click on any file to set edit or remove reminders. 
- Bell icon on files in Portals folder or tag tree can display which files hold reminders. The icon can be set to greyscale, colored based on time remaining or turned off. 
- Optional startup notifications for overdue or due-today can be turned on from settings. 
- Property based reminders are set to work with `remind_at` property by default, which can be changed in the settings. 
- Bulk reminders can be added via the bulk front matter edit modal if the property already exists on any file.
- Reminder dates appear in file tooltips when tooltips are enabled.
- Reminder tab lists all the files based on due dates. Its arrangement can be reversed in the settings.
- **Global Date Display:** The global date format setting (`YYYY-MM-DD`, `DD-MM-YYYY`, `MM-DD-YYYY`) affects how reminder dates are displayed. This also affects other places where dates are mentioned but not the Journal. 

---
## MORE FEATURES

### Colors and Icons 

Portal elements can carry custom colors and custom icons. The approach for files differs from the approach for folder, tag headers inside a Portal space, stacks and Portal tabs. 

>[!Note] Note
>- For files, individually set custom icons or colors rank higher in priority than Appearance rules set by user. 
>- In settings, users can choose `Clear custom icons, colors from files` to remove custom icon and colour preferences they set over time. This setting only works on files and is meant for users who prefer to move towards Appearance rules. 
#### Custom colours

**Custom colours** apply to summary, details of folders, tag groups, subtags depending upon the chosen style, and to the text of the file items. To set a custom colour, `Right-click` to open context menu, choose your colour and desired opacity from the modal and save. The picker accepts hex (`#rrggbb`, `#rrggbbaa`) and `rgb()`/`rgba()` input; palette swatches apply on click, edit on double-click and reset on right-click. User preferences set here will be saved in the data file. In the styles section, it is described how custom colours apply differently to each style. User set colours in one style are consistent across. 

>[!Note] Note
>- When the user selected style is `Shades` or `Hues`, custom colors do not apply to folder or tag headers because those colors are defined based on the total number of folders/ tag groups/ subtags. Context menu option for changing colours on folders or tag headers is disabled in when either of the styles is chosen.
>- Same effect is applied when user selected style is `Portals` and `Tab colors` setting is turned on. If both conditions are true, then user decided colors of Portal space define the folder & tab header color of items. 

##### How to set/remove custom color
- `Right‑click` on the item → **Set color** → choose an color from the modal that opens, user defined or from `Palettes` that can be customized as well.
- If color is already set, the context menu shows **Remove color**, to help go back. 

---
#### Custom Icons & Emojis
Portals comes with Phosphor and Lucide icon sets. Phosphor icon set is embedded into the code, Lucide icon set is called using Obsidian. Apart from this there are 300+ device based emojis embedded into the code. All three work completely offline. Users can assign any icon to files, folders, tags, group tags, subtags, stacks and portal tabs. User preferences are saved based on library and icon name.
##### How to set/remove an icon
- `Right‑click` on the item → **Set custom icon** → choose an icon from the picker.
- If an icon is already set, the context menu shows **Remove custom icon**.

>[!Note] Note
> 1. Since there are no icons in the styles `Shades` or `Minimal`, the context menu options for icon change in those are muted. This doesn't change user set preferences of icons per folder/ file/ tag group/ subtag. 
> 2. For plugin elements with hardcoded icons, use the `Plugin icon library setting` in **Utilities** page to switch between Phosphor and Lucide. These only affect some Portals UI elements. 
> 3. Icon modal contains a **favourites** tab. Users can add to that from both libraries for quicker access to their preferred icons. 
> 4. Custom paste field allows users to paste any emoji outside the Portal set directly into the icon picker modal. 

#### Appearance rules 

Appearance rules only apply to files in Portals explorer. These are user-defined rules based on frontmatter properties or file properties such as Extension to assign colours or icons. Files that match a rule automatically receive its colours or icons. 
##### Setting appearance rules 

To set rules, users can open the **Appearance rules** modal. It can be opened in two ways, 
- `Cmd/Ctrl-P` to open the Command Palette, then type `Open appearance rules`. 
- From **Utilities** section of Portals settings. 

Once open, 
- Click the `Add New Rule` button to start. 
- Select an existing property and value from the search that pops over the `Property` and `Value` buttons. `File property → Extension` accepts comma-separated extensions such as `md, pdf`. 
- Select icon & color for the set using the Color and Icon selectors that pop from the `Icon` and `Color` buttons. 
- Click `Save rules` button at the bottom of the modal. 
- To delete a rule, use the `Trash` icon on the rows to delete a rule. 
- To delete all rules, use the `Clear all` button on the modal. 
- Use the drag handle on the left to drag up and down to rearrange the rules. Higher rules have higher priority. 

>[!Note]
>Appearance rules are saved separately from custom icons and colors in `data.json`. Deleting a rule clears those entries. 

---
### Active Dot
The file open in the active editor tab shows an accent colour dot on the right hand side of its row. The same applies to the entire folder chain or tag tree chain of the active file. Inactive editor tabs do not add dots to folder or tag chains; files open in inactive editor tabs show only a muted, dotted indicator on their own file row. This is a default state and cannot be changed. The same active/inactive distinction applies in **Recents** in **Side Portal**. Active dot's colour syncs with the `Tab colours` setting, using which each portal tab can display a different colour of the dot, as defined by user's portal tab colours. 

---
### Custom reordering for folders and tags
All folders, tags and their portals have a context menu option of `Reorder items`. This applies to sub-folders, subtags and group tags of the item from which the context menu was triggered. `Reorder items` triggers a modal that displays the active folders, tags, groups that exist under the header and allows them to be reordered by dragging (hold for a moment on touch devices). For Portal spaces, this can be triggered directly from command palette, using `Portals: Reorder folders/tags`. The reorder settings chosen persist across the vault, i.e. edits made in `Folder/subfolder` portal space would also show the same way in edits made at `Folder/` portal space or root (`/`) portal space. 

---
### Frontmatter editing
Portals includes a frontmatter editor starting version 1.2.5. This can be used to edit the tags, properties of single files as well as bulk editing. The modal supports adding, removing existing values as well as adding  new values from directly inside the modal. Frontmatter editor has four sections with dropdown pickers, input areas etc,

#### Existing & custom properties

**Property**
This is where users can set the property. It has a dropdown to list available entries. `Right-click` on the dropdown can enable search of available properties. Below that is direct text input which can be used to enter new properties. 

**Type**
This is a toggle that is important when setting new custom properties or values. It has options to suggest the type of inputs such as `string`, `number`, `date`, `datetime`, `list`. As of now the options are the ones available in native obsidian. Type toggle updates is ignored when setting properties from the list, the save function simply applies the existing type to the file. 

**Value**
Users can select the values from the list of dropdown, search using `Right-click` for available values or create custom values using the text input area. For values to function, a property must be selected or created. In case of editing date, and datetime, the value function shows an option of `Today` which adds system date or system date and time, respectively. 

#### YAML Section

In this part users can directly apply YAML to the Markdown files. Simply press `Copy from file` to load the YAML into the text area, copy it using keyboard shortcuts or context menu. Then select the file or list of files you want to apply the same YAML to, Paste the copied YAML into the text area and press `Paste to files` button. 

**Important points**
- Please note that the YAML parser may face issues in nested YAML, the front matter editor may fail and give errors so it is ideal to use Obsidian's built-in editor source mode for those. 
- YAML blocks can be pasted with or without the `---` markers.
- YAML editing works through `Copy from file`, `Paste to files` buttons only. The buttons at the bottom, i.e. for `Save` and `Remove` are for properties selected through dropdown or for custom properties. 
- The `Clear all` button inside YAML section can be used to clear every frontmatter property from the files selected. 
- For individual files use the frontmatter editor from context menu. For multiple files, make sure to use the frontmatter editor from multi-select toolbar. 
 
---

### Foldable floating Action Buttons
A foldable column of action buttons at the bottom‑left of the file panel. `Right-click` the collapse/fold button to fold or unfold the rest of the buttons:

| Button                           | Icon              | Action                                                                                                                                                       |
| -------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| New Note                         | file-plus         | Create a new note in the current folder/tag space.                                                                                                           |
| New folder (Folder portals only)  | folder-plus       | Create a new subfolder.                                                                                                                                      |
| Tag groups (Tag portals only)    | funnel            | Open the **Tag groups** modal – choose which subtags appear as separate collapsible sections.                                                                |
| Sections                         | rows              | Only enabled when the setting 'Enable sections' is on. Helps user choose sections preferences.                                                               |
| Sort                              | caret-up-down     | Change sorting (Name A→Z, Name Z→A, Created oldest/newest, Modified oldest/newest).                                                                          |
| Toggle preview                   | circle-plus/minus | Toggles bulk preview on or off. Users can manually turn individual file previews on or off, those choices are respected even when using bulk preview button. |
| Collapse/fold                    | stack             | Click to collapse all subfolders (root stays expanded). Right click to fold/ unfold icons.                                                                   |

> [!note]
> - **Collapse button** has two functions: `Click` collapses the view, `Right-Click` folds/ unfolds the other 3 icons. Click to collapse works in both folded and unfolded state. A tooltip related to this is set to display once per session on hover, after which the collapse button shows its regular tooltip. 
> - **Sort button** works primarily on files. Folders, over the course of sync, backup and system explorer level changes can lose the modified and created status. So the sort for folders using created, modified times may not work as reliably. 

---
### Page Preview 
Portals supports Obsidian's native page preview core plugin. If enabled, all supported files anywhere across the plugin (except in **Trash**) will show hover preview using `Cmd/Ctrl` key. In **Context notes** side portal, direct typed links are supported as of now. Page preview also supports dataview queried links in context notes side portal.  

---
### Multi-select files and folders
Multi-select is available for files, folders and tags. This feature works through a pop-out multi toolbar attached  at the bottom of the file container. All actions related to the feature will be available in the pop-out toolbar and not in context menu. 
- Use `Alt+Click` on desktop or `Swipe-right`  on touch devices to select multiple files or folders. 
- Use `Alt+Shift+Click` to select all items in a range of two items clicked on. 
- The current actions available in the multi-select toolbar are `Delete`, `Move`, `Create folder from selected`, `Reset colors`, `Reset icons`, `Edit frontmatter` (Markdown files), `Hide`, `Toggle preview` (when file previews are enabled), and `Clear selection`. Available actions depend on the types of items selected.

> Note: Context menu on multi-select still acts on the first selected file or folder.  So make sure to use actions in multi-select toolbar. 

---

### Context menu options
#### Portal Tabs/ stacks context menu actions
 - Renaming Portal tabs
 - Change Portal tab icon
 - Change portal tab colour
#### Files
- Open in new tab / split to the right
- Delete (moves to Obsidian trash)
- Duplicate
- Rename
- Set custom icon / Remove custom icon 
- Set custom colour / Reset custom colour
#### Folders
- New note / new folder / new canvas
- Create context note / Open context note (if context notes enabled)
- Delete / Duplicate / Rename
- Set custom icon / Remove custom icon
- Set custom colour / Reset custom colour
- Hide
#### Tags
- Set custom icon / Remove custom icon (applies to the entire group)
- Hide
- Create context note / Open context note (if context notes enabled)
- Set custom colour / Reset custom colour

---
### Command palette actions
The actions available with command palette are as follows:

| Commands                        | Effect                                                                                                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open explorer                   | Enables portals view. Important for loading the plugin post first install or after disabling portals view.                                                                                   |
| Add portal tab                  | Opens the Add portal modal for adding folder, subfolder, or tag portals.                                                                                                                      |
| Remove portal tab               | Opens the modal for removing existing portal tabs.                                                                                                                                            |
| Set reminder for current file   | Adds or edits a reminder on the active file.                                                                                                                                                 |
| Configure side portal tabs      | Opens the modal for configuring which tabs appear in the left and right side portals.                                                                                                        |
| Reorder folders/tags            | Opens reorder modal to rearrange summary items (not files) on portal level. For subfolders, call the same from context menu.                                                                 |
| Bulk frontmatter edit           | Needs at least one file selected using multi-select. Opens the frontmatter editor modal.                                                                                                     |
| Open guide                      | Opens this guide in a web viewer page on GitHub.                                                                                                                                             |
| Toggle sections in explorer     | Enables or disables sections in the explorer.                                                                                                                                                |
| Fold or expand all sections     | Folds or expands all sections in the current portal.                                                                                                                                          |
| Toggle file previews in explorer | Toggles file previews for the current selection/portal depending on available preview actions.                                                                                               |
| Open right side panel (alt side portal) | Opens the right side portal panel.                                                                                                                                                    |
| Open appearance rules           | Opens the Appearance rules modal.                                                                                                                                                             |
| Show recent files               | Opens the Recent side portal.                                                                                                                                                                 |
| Show bookmarks                  | Opens the Bookmarks side portal.                                                                                                                                                              |
| Show context notes              | Opens the Context Notes side portal.                                                                                                                                                          |
| Show journal                    | Opens the Journal side portal.                                                                                                                                                                |
| Show hidden items               | Opens the Hidden side portal.                                                                                                                                                                 |
| Show properties                 | Opens the Properties side portal.                                                                                                                                                             |
| Show trash                      | Opens the Trash side portal.                                                                                                                                                                  |
| Show reminders                  | Opens the Reminders side portal.                                                                                                                                                              |
| Switch root vault portal tab    | Switches to the root folder portal (pinned root from settings), if enabled.                                                                                                                  |
| Stack all unstacked portal tabs | Stacks all unstacked portal tabs into a new stack.                                                                                                                                           |
| Switch to previous portal       | Switches back to the last open portal.                                                                                                                                                       |
| Switch to [n] {portal name}     | Connects every portal to a separate command named `Switch to <portal name>` (or `Switch to [<n>] <portal name>` when assigned a quick tab number), available when `Register portals in Obsidian command palette` is enabled. Up to 10 portals can be numbered from the portal tab context menu for hotkey use and tab badges. |
|                                 |                                                                                                                                                                                              |

---
## IMPORTANT POINTS
### About Folder trees
- Any folder can be added as a portal tab via `Settings → Portals`. 
- New notes created from a folder portal use Obsidian's default new-note template and location settings.
- Renaming or moving a folder in Obsidian updates portal paths and path-keyed preferences automatically, preserving each portal’s display name, icon, colour, stack, and quick-tab number.
- For leftover portals whose folder was removed outside Obsidian, use `Clean up dead portals` on the **Maintenance** page in settings. 
-  **Drag and Drop** : Moving files/folders between folder rows and dropping files from the OS file manager into a folder row are desktop-only. Dropped OS files are imported into that folder; name collisions get a numeric suffix. Drag and drop between portals is not available right now and planned for a future release. On touch devices, use swipe-select and the multi-select toolbar's **Move** action for file moves; tab, stack and side-portal tabs can still be reordered by long-press drag. 
### About Tag trees
Tag trees can be added using the same method as folder trees via `Settings → Portals`. The view of a tag tree depends on the type of tag usage. 
- For users with **simple tags**, eg. `#Writing`, the tag trees will show a simple list of files matching their tags. 
- For users with **nested tags**, eg. `#Writing/Poetry`, the tag trees will display a folder tree style view with subtags being rendered in hierarchy.
- For users with **secondary tags**, eg. `Writing, Poetry`, the tag trees show an option to display `Tag groups` using a floating button of the same name. Toggle that button to open a modal, it lists the tags already in use alongside the main tag that forms the portal space. 
	- The word secondary is relative here. Both`Writing` and `Poetry` can be chosen to view as a portal tab and in that case the other one becomes secondary, to be opted in using `Tag groups`.
- Tag groups & nested tags/ subtags are displayed in the same file tree. Tag groups can be turned on and off, but nested tags always appear in the list, if files carry those tags. File drop downs in tag portal using # before a name are simple tags, the drop downs that appear without a # are subtags/nested tags. 
	- Nested tags or subtags cannot themselves be used as a portal space, or added as a group tag. This logic is maintained for simplicity. 
	- Files carrying subtags as well nested tags can appear at two places, in the nested dropdown as well as the tag group (if chosen). This is a viewing consistency, not a bug. 
- Tag names are linked directly to form portal tabs. If the name or spelling of a tag on a file changes, the file will not be populated in the tag view. 
- **Buttons** : Tag trees omit the `New Folder` button and display a `Tag group` button that can be used to add grouped separation to tag views based on secondary tags. 

---
## SHORTCUTS & QUICK ACTIONS

| **Shortcut**         | **Target**        | **Action**                                                                                                          |     |
| -------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------- | --- |
| `Cmd/Ctrl+Click`     | File              | Opens a file in a new tab.                                                                                          |     |
| `Cmd/Ctrl+Click`     | Folder/ Tag       | Opens the context note of a folder or a tag in a new tab, if it exists.                                             |     |
| `Shift+Click`        | File              | Opens a file in a vertical split tab.                                                                               |     |
| `Shift+Click`        | Folder/ Tag       | Opens the context note of a folder or a tag in the same tab.                                                        |     |
| `Mouse middle-click` | File              | Opens the file in a new tab.                                                                                        |     |
| `Alt-click`          | File/ Folder/ Tag | Toggles multi-select on, renders the multi-select toolbar.                                                          |     |
| `Alt+Shift+click`    | File/ Folder/ Tag | Selects all items between the range of two mouse clicks, toggles multi-select on, renders the multi-select toolbar. |     |
| `Swipe-right`        | File/ Folder/ Tag | Mobile devices. Toggles multi-select on or off, renders the multi-select toolbar.                                   |     |
| `Cmd/Ctrl+Hover`     | File              | Page preview, if Obsidian core plugin Page Preview is on.                                                           |     |

---
## SETTINGS OVERVIEW
The settings page supports Obsidian’s native searchable settings. Each item is a searchable entry directly accessible from Obsidian’s settings search. The page is broken down into groups and sections: 

### Configuration
The first group is Configuration which includes several pages
#### Explorer

| Setting                                | Description                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Replace file explorer in left sidebar | Opens Portals in the left sidebar on startup.                                                                          |
| Compact tree view                      | Reduces spacing to show more items.                                                                                    |
| Auto-collapse folders and tags         | Automatically fold/unfold folder and tag trees.                                                                        |
| Styles                                 | Choose tree visual theme.                                                                                              |
| Background color type                  | How tab colours are applied to the file area (Gradient/Solid/No color).                                                |
| Bold folder names                      | Makes folder names bold.                                                                                               |
| Extension badge for non-markdown files | Displays a badge (e.g., `.PDF`) instead of a dot; hides the extension from the filename when on.                     |
| Quick-add icons                        | Choose how to display quick-add icons on folder/tag rows (Off/On/Desktop only).                                        |
| Show tree item tooltips                | Shows file details (word count, last modified), folder/tag subitem counts, and truncated names.                          |
| Show file preview                      | Shows a snippet of text under the file name. The snippet is the file content post frontmatter.                         |
| Show file info bar                     | Tied to file preview. Shows file tags in folder portals under preview and folders in tag portals under file preview.   |
| Show task progress                     | Tied to file preview. Shows a progress bar, progress ring or numeric task progress based on checkboxes inside a file.  |
| Enable sections                        | Show sections within each folder or tag to help sort and categorise files using user customisable sections.            |
#### Portal tabs
###### Tabs

| Setting                 | Description                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| Compact tabs            | Reduce padding, margin, sizes on portal tabs & side portal                                            |
| Tab name display        | Choose how to display item name on portal                                                             |
| Tab icon position       | Choose the position of icon on named portal tabs                                                      |
| Show quick tab badge    | Shows a badge to denote an assigned number for quick switching tabs using commands or hotkeys.        |
| Tab colors              | Global toggle for tab border colours, side portal colours, icon dots, context note highlights and more. |
| Tab colours to summaries | Portals style only: applies tab colours to folder/tag summaries and side portal accents.                |
###### Root vault
| Setting                   | Description                                                          |
| ------------------------- | -------------------------------------------------------------------- |
| Pin vault                 | Shows the vault root as a pinned tab (placed on the left by default, and draggable). |
| Pinned vault appearance  | Style setting for the pinned vault root portal.                     |
| Add new portal            | Opens a modal to add new folder/ tag portals using available data.   |
| Active tabs               | Shows a list of all folders, tags, and subfolders being used as portals. |
###### Stacks

| Setting              | Description                                              |
| -------------------- | -------------------------------------------------------- |
| Hide stack names     | Hides the names on stack tabs in portal header.          |
| Stack icon position  | Choose the position of icon on named stacks              |
| Show stack count     | Shows total number of items in a stack.                  |
| Colored stack icon    | Highlights stack with app accent or user defined colours. |
| Auto-collapse stacks  | Stacks will auto collapse when another stack is opened.  |

#### Side Portal

###### Side Portal

| Setting                       | Description                                                           |
| ----------------------------- | --------------------------------------------------------------------- |
| Side portal                   | Enable/disable the bottom panel.                                      |
| Choose side portals           | Select which tabs appear in the left and right side portals (Recent, Bookmarks, Context Notes, Journal, Hidden, Properties, Trash, Reminders). |
| Disable side portal on mobile | Hides side portal on small screens.                                   |
###### Context Notes

| Setting                         | Description                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| Enable context notes            | Master switch for all context note features.                                                        |
| Tag Notes folder                | Dedicated folder for tag notes.                                                                     |
| Show context notes in file tree | If disabled, context notes are hidden from the tree.                                                |
| Context note highlight type     | Highlight folders/tags with a context note using an accent icon, underline, or off.                   |
| Open context note from icon     | Opens the context note directly from the folder/tag header icon.                                    |
| Show closest context note       | Context note side portal follows the active file’s folder ancestor chain or tag hierarchy, falling back to the portal’s own context note. |
###### Journal 

| Setting                       | Description                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| Journal date format           | Choose the date format used in daily notes folder on note title names.              |
| Journal folder                | Folder where daily notes live.                                                      |
| Quote delimiter               | Symbols used to mark quotes, e.g, `double-equal(==)` or `double-asterisk(**)`       |
| Show quote indicator on date cards | Shows an indicator on Journal date cards for quote extraction status.        |
| Journal default quote tab     | Helps change the default opening tab of journal. System default is **Random** tab.  |
###### Properties 

| Setting             | Description                                              |
| ------------------- | -------------------------------------------------------- |
| Show current value   | Show property value on listed files after sorting.       |
| Hide filtered badge | Hide the count of total filtered items before the file list. |
###### Reminders
| Setting                   | Description                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| Reminder property         | Set to `remind_at` by default, can be changed.                                             |
| Show overdue              | Display past-due reminders in the side portal.                                             |
| Order                     | Set sorting order of Reminders side portal                                                 |
| Tab notification          | Show a red colored reminder side portal tab when notifications of today or overdue.        |
| Reminder indicator        | Show bell icon next to files with reminders. Can be dynamically colored, greyscale or off. |
| Show startup notification | Show a notification on obsidian start if there are reminders of due today or overdue.      |

#### Maintenance
###### Backup & restore

| Setting            | Description                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| Export settings    | Exports json file of user data. Shows an option to choose location on desktop. On mobile, saves to vault root. |
| Import settings    | Imports json file of user data. The file is validated and missing defaults are filled in; the previous settings are restored if saving fails. |
| Auto backup settings on startup | Helps auto backup data on Obsidian reload. Can be changed per device using the cloud icon. |
| Select Auto backup folder       | Folder where auto backups are stored (default: vault root). |
###### Force cleanup

| Settings                                 | Description                                                                                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean up dead portals                    |Remove portal tabs for folders or tags that no longer exist & clear leftover preferences for portals removed earlier. This cannot be undone.                                            |
| Clean up dead hidden keys                | Use this to clean data.json only if changes were made outside Obsidian to hidden files, folders or tags. Changes inside Obsidian are updated automatically. |
| Reset all preview preferences            | Clears saved per-file preview choices for a fresh start.                                                                                                   |
| Clear section fold preferences           | Clears manually folded section preferences so section defaults and the Fold or expand all sections command take over again.                                 |
| Clean up orphaned setting fields         | Removes stale data.json fields left over from older plugin versions.                                                                                        |
| Clear custom icons, colors from files    | Removes custom icon and colour entries from data.json for files only.                                                                                      |

### Utilities
The second group is Utilities, displayed on the main settings page, these include,

| Settings                    | Description                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Plugin icon library         | Switch plugin hardcoded icons between Lucide and Phosphor library. Does not affect custom icons      |
| Appearance rules            | Opens the Appearance rules modal.                                                                    |
| Register portals in Obsidian command palette | Registers every portal as a `Portals: Switch to...` command so you can call it by name or assign a hotkey. |
| General date display format | Display format for dates. Files continue to save dates as `YYYY-MM-DD`.                               |
| User guide                  | Opens this user guide on GitHub.                                                                     |
| Release notes               | Opens release notes on GitHub                                                                        |

---
## TROUBLESHOOTING TIPS

- **My custom icon disappeared after rename** – custom icons should migrate with the renamed file or folder. If one is missing, check that an Appearance rule or a different portal is not overriding it.  
- **Journal quotes not showing** – ensure journal folder is set correctly and daily notes use the chosen delimiter.  
- **Side portal not visible** – check that `Side portal` is enabled and not disabled on mobile.  
- **Shift+Click doesn’t create a context note** – verify that context notes are enabled in settings. 
- **Drag & drop not working on mobile** – File drag-and-drop (from the OS or between folder rows) is desktop-only. Select items with swipe-right and use the multi-select toolbar's **Move** action instead. Reordering tabs, stacks, side-portal tabs and Reorder items rows still works with a long-press drag on touch devices.
- **Backup data file** - After setting the plugin up to desired customisations, please create a backup. The plugin is in active development and will go through several changes over time, it's advisable to keep a data backup. Users can do this two ways:
	- Copy the `data.json` file at `.obsidian/plugins/portals` and save it at a secure location. 
	- Open `Settings → Portals`, switch to the **Maintenance** page, scroll down to the **Backup & restore** section and click `Export`, then save the file at a secure location. 
- **Auto backups**, saves a data backup with obsidian reloads. Important points related to auto backups,
	- Saves by default at vault root, can be configured to user defined folder
	- Saves 3 copies named by system date and time. 
	- Test feature - per device sync. A cloud icon is added next to this setting. For those who switch devices quickly, this feature has a potential to cause conflicts as it saves 100ms after full obsidian reload. Using the cloud icon, users can disable the creation process on certain devices. The setting being on is still synced, only the creation process stops. This should help prevent multiple file creations with obsidian reloads on multiple devices. The files created by one device would sync anyway since they're inside the vault. 

---
## Need More Help?

- Open an issue on [GitHub](https://github.com/samaraliwarsi/obsidian-portals/issues)
- Check the [README](https://github.com/samaraliwarsi/obsidian-portals) for updates

Happy navigating! 🚪✨
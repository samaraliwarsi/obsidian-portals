// Builds src/styles/** into the intermediate bundle and the root styles.css.
// Use `node build-css.js --watch` while developing; `npm run dev` also watches JS.
import { readFileSync, writeFileSync, mkdirSync, watch } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Order matters – legacy first, then modules
const files = [
  'src/styles/util_styles/phosphorIcons.css',
  'src/styles/util_styles/emojiIcons.css',
  'src/styles/util_styles/tooltips.css',
  'src/styles/util_styles/utilities.css',
  'src/styles/util_styles/scrollbars.css',
  'src/styles/portalsView.css',
  'src/styles/treeStyles.css',
  'src/styles/util_styles/floatingButtons.css',
  'src/styles/sideportal_styles/journalStyles.css',
  'src/styles/sideportal_styles/contextNotesStyles.css',
  'src/styles/sideportal_styles/trashStyles.css',
  'src/styles/sideportal_styles/frontmatterClinicStyles.css',
  'src/styles/sideportal_styles/hiddenItemsStyles.css',
  'src/styles/sideportal_styles/reminders.css',
  'src/styles/settings.css',
  'src/styles/util_styles/settingsPortalList.css',
  'src/styles/util_styles/previewStyles.css',
  'src/styles/modal_styles/searchPopover.css',
  'src/styles/modal_styles/addPortalModal.css',
  'src/styles/modal_styles/removePortalModal.css',
  'src/styles/modal_styles/sidePortalModal.css',
  'src/styles/modal_styles/renamePortalModal.css',
  'src/styles/modal_styles/colorModal.css',
  'src/styles/modal_styles/quickTabNumberModal.css',
  'src/styles/modal_styles/selectFolderModal.css',
  'src/styles/modal_styles/groupTagsModal.css',
  'src/styles/modal_styles/reorderModal.css',
  'src/styles/modal_styles/frontmatterPopup.css',
  'src/styles/modal_styles/iconPicker.css',
  'src/styles/modal_styles/confirmModal.css',
  'src/styles/modal_styles/datepicker-saveview.css',
  'src/styles/modal_styles/reminderStartupModal.css',
  'src/styles/modal_styles/appearanceModal.css',
  'src/styles/modal_styles/colorPopover.css',
  'src/styles/modal_styles/iconPickerPopover.css',

  // Future modules:
  // 'src/styles/icons.css',
];

const intermediatePath = resolve(__dirname, 'src/build-css/styles.css');
const rootPath = resolve(__dirname, 'styles.css');

function buildCss() {
  const output = files
    .map(file => readFileSync(resolve(__dirname, file), 'utf8'))
    .join('\n');

  // Create output directory if it doesn’t exist
  mkdirSync(resolve(__dirname, 'src/build-css'), { recursive: true });

  writeFileSync(intermediatePath, output);
  // Keep the installed plugin copy current even when only CSS is being edited
  // (esbuild's watch rebuilds JS, not this bundle).
  writeFileSync(rootPath, output);
}

if (process.argv.includes('--watch')) {
  buildCss();
  console.log('✅ Combined CSS → src/build-css/styles.css and styles.css');

  const directories = [...new Set(files.map(file => dirname(resolve(__dirname, file))))];
  let timer = null;
  const rebuild = () => {
    timer = null;
    try {
      buildCss();
      console.log('✅ CSS rebuilt');
    } catch (err) {
      // A save may briefly replace a file; report and wait for the next event.
      console.error(`CSS rebuild failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  const schedule = () => {
    if (timer !== null) return;
    timer = setTimeout(rebuild, 100);
  };

  for (const directory of directories) {
    try {
      watch(directory, { persistent: true }, (_event, filename) => {
        if (filename && !String(filename).endsWith('.css')) return;
        schedule();
      });
    } catch (err) {
      console.error(`Cannot watch CSS directory ${directory}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  console.log(`👀 Watching ${files.length} CSS files for changes`);
} else {
  buildCss();
  console.log('✅ Combined CSS → src/build-css/styles.css and styles.css');
}

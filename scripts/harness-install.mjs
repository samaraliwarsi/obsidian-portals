// Installs the built plugin into the fixture vault and seeds its settings.
// Generated files (.obsidian/, generated/) are git-ignored; run after a build.
import { cp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const vault = path.join(root, 'dev/harness/fixtures/vault');
const dest = path.join(vault, '.obsidian/plugins/portals');

await mkdir(dest, { recursive: true });
for (const file of ['main.js', 'manifest.json', 'styles.css']) {
    try {
        await cp(path.join(root, file), path.join(dest, file));
    } catch {
        console.error(`${file} not found — run npm run build first.`);
        process.exit(1);
    }
}

// Minimal seed; scenarios reset settings in memory when they need to.
const seed = {
    spaces: [
        { path: 'folder-a', type: 'folder' },
        { path: 'folder-b', type: 'folder' },
        { path: 'life', type: 'tag' },
        { path: 'perf', type: 'tag' },
    ],
    selectedSpace: { path: 'folder-a', type: 'folder' },
    previousSelectedSpace: { path: 'folder-a', type: 'folder' },
    tabBarOrder: ['folder:folder-a', 'folder:folder-b', 'tag:life', 'tag:perf'],
    portalStacks: [],
    treeStyle: 'portals',
    tabColorEnabled: true,
    enableSections: false,
    pinVaultRoot: false,
    openFolders: ['/'],
};
await writeFile(path.join(dest, 'data.json'), JSON.stringify(seed, null, 2));

// Generated corpus: 100 notes for the tag-portal timing pass. Regenerated on
// every install and never committed — 100 files would bloat the repo for a
// measurement that only needs them present locally.
const manyDir = path.join(vault, 'generated/many');
await mkdir(manyDir, { recursive: true });
for (let i = 1; i <= 100; i++) {
    const id = String(i).padStart(3, '0');
    const body = [
        '---',
        'tags:',
        '  - perf',
        '---',
        '',
        `# Perf note ${id}`,
        '',
        '- [ ] one',
        '- [ ] two',
        '',
    ].join('\n');
    await writeFile(path.join(manyDir, `note-${id}.md`), body);
}

console.log(`installed plugin + seed into ${path.relative(root, dest)}`);
console.log(`generated 100 notes in ${path.relative(root, manyDir)} (git-ignored)`);

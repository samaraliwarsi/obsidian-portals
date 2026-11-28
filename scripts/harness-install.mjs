// Installs the built plugin into the fixture vault and seeds its settings.
// Generated files (.obsidian/) are git-ignored; run this after npm run build.
import { cp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const vault = path.join(root, 'dev/harness/fixtures/vault');
const dest = path.join(vault, '.obsidian/plugins/portals');

await mkdir(dest, { recursive: true });
for (const file of ['main.js', 'manifest.json']) {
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
        { path: 'life', type: 'tag' },
    ],
    selectedSpace: { path: 'folder-a', type: 'folder' },
    previousSelectedSpace: { path: 'folder-a', type: 'folder' },
    tabBarOrder: ['folder:folder-a', 'tag:life'],
    portalStacks: [],
    treeStyle: 'portals',
    tabColorEnabled: true,
    enableSections: false,
    pinVaultRoot: false,
    openFolders: ['/'],
};
await writeFile(path.join(dest, 'data.json'), JSON.stringify(seed, null, 2));
console.log(`installed plugin + seed into ${path.relative(root, dest)}`);

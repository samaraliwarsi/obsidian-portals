// Bundles the unit tests with esbuild so node:test can run them directly.
// esbuild is already a dev dependency; this keeps the test path dependency-free.
import { build } from 'esbuild';
import path from 'node:path';
import { rm, mkdir } from 'node:fs/promises';

const root = process.cwd();
const entries = [
    'test/renderBus.test.ts',
    'test/sortHelpers.test.ts',
    'test/taskParser.test.ts',
    'test/fileItemFactory.test.ts',
    'test/dateHelpers.test.ts',
    'test/tagHelpers.test.ts',
    'test/treeEventHelpers.test.ts',
    'test/deviceDensity.test.ts',
    'test/sectionsRenderer.test.ts',
    'test/tabNames.test.ts',
    'test/filePropertyValues.test.ts',
    'test/frontmatterEditHelpers.test.ts',
    'test/baseFilters.test.ts',
    'test/bookmarkUrl.test.ts',
    'test/commandIds.test.ts',
    'test/frontmatterCacheHelpers.test.ts',
    'test/pathHelpers.test.ts',
    'test/pathPreferences.test.ts',
    'test/settingsNormalization.test.ts',
    'test/tooltipCache.test.ts',
    'test/colorParsing.test.ts',
];

await rm(path.join(root, 'test/.build'), { recursive: true, force: true });
await mkdir(path.join(root, 'test/.build'), { recursive: true });

await build({
    entryPoints: entries,
    outdir: path.join(root, 'test/.build'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    sourcemap: false,
    logLevel: 'warning',
    outExtension: { '.js': '.mjs' },
    alias: { obsidian: path.join(root, 'test/stubs/obsidian.ts') },
    // The real probe file flips between stub and recorder; pin tests to a no-op.
    plugins: [{
        name: 'probe-stub',
        setup(build) {
            build.onResolve({ filter: /\/probe$/ }, () => ({
                path: path.join(root, 'test/stubs/probe.ts'),
            }));
            // sectionsRenderer only needs grouping logic; Rows drags in the UI graph.
            build.onResolve({ filter: /\/pipeline\/rows$/ }, () => ({
                path: path.join(root, 'test/stubs/rows.ts'),
            }));
        },
    }],
});

console.log('test bundles written to test/.build');

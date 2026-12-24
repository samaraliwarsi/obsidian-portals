// Runs the CSS watcher and the JS/metadata esbuild watcher together, and stops
// both when either one exits or the process is interrupted.
import { spawn } from 'node:child_process';

const children = [
    spawn(process.execPath, ['build-css.js', '--watch'], { stdio: 'inherit' }),
    spawn(process.execPath, ['esbuild.config.mjs'], { stdio: 'inherit' }),
];

let shuttingDown = false;
const shutdown = (code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const child of children) {
        if (!child.killed) child.kill();
    }
    // Give children a moment to release the terminal, then exit with the
    // watcher's status. The failed watcher already reported its own error.
    setTimeout(() => process.exit(code), 200).unref();
};

for (const child of children) {
    child.on('exit', (code, signal) => {
        if (shuttingDown) return;
        console.error(`[dev] process exited (code ${code ?? 'none'}, signal ${signal ?? 'none'})`);
        shutdown(code ?? 1);
    });
    child.on('error', (err) => {
        if (shuttingDown) return;
        console.error(`[dev] failed to start process: ${err.message}`);
        shutdown(1);
    });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

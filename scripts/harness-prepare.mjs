// Builds the recorder-instrumented plugin, installs it into the fixture vault,
// and ALWAYS restores the committed probe stub afterwards — even if a build or
// install step fails.
import { spawnSync } from 'node:child_process';

const run = (script) => {
    const result = spawnSync('npm', ['run', script], {
        stdio: 'inherit',
        shell: process.platform === 'win32',
    });
    return result.status ?? 1;
};

let status = 0;
try {
    if (run('probe:on') !== 0) status = 1;
    else if (run('harness:on') !== 0) status = 1;
    else if (run('build') !== 0) status = 1;
    else if (run('harness:install') !== 0) status = 1;
} finally {
    // Restore both shipped stubs even if a build/install step failed.
    const probeRestored = run('probe:off');
    const harnessRestored = run('harness:off');
    if (status === 0 && (probeRestored !== 0 || harnessRestored !== 0)) status = 1;
}
process.exit(status);

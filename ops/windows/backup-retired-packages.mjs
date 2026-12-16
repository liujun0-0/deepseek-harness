import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync } from 'node:fs';
import path from 'node:path';

const [projectDirectory, runtimeDirectory] = process.argv.slice(2);
const root = realpathSync(projectDirectory);
const runtime = realpathSync(runtimeDirectory);
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
const directories = directory => readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory() && !entry.isSymbolicLink());
const packages = path.join(root, 'packages');
if (lstatSync(packages).isSymbolicLink()) throw new Error('Refusing to scan a linked packages directory.');
let backup;

for (const group of directories(packages)) {
  for (const candidate of directories(path.join(packages, group.name))) {
    const relative = `packages/${group.name}/${candidate.name}`;
    const source = path.join(root, relative);
    if (realpathSync(source) !== source) continue;
    const entries = readdirSync(source);
    if (entries.includes('package.json')) continue;
    // The regular cleaner already handles these standard outputs.
    if (entries.every(entry => ['node_modules', 'lib', '.typecheck'].includes(entry) || entry.endsWith('.tsbuildinfo'))) continue;
    const spec = `:(literal)${relative}`;
    if (git(['ls-files', '--', spec])) continue;
    if (!git(['log', '-1', '--format=%H', 'HEAD', '--', `:(literal)${relative}/package.json`])) continue;
    backup ??= mkdtempSync(path.join(runtime, 'retired-packages-'));
    const destination = path.join(backup, group.name, candidate.name);
    mkdirSync(path.dirname(destination), { recursive: true });
    renameSync(source, destination);
    console.log(`[clean] Backed up ${relative} to ${destination}`);
  }
}

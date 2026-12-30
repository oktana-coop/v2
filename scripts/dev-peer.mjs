// Launches a self-sufficient dev instance ("peer"): its own `electron-vite dev`
// with its own output dir, dependency cache, Vite port and persistent
// user-data dir, so several can run side by side and each builds what it runs.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

import { runProcessTree } from './process-tree.mjs';

const name = process.argv[2];
if (!name) {
  console.error('Usage: node scripts/dev-peer.mjs <name>');
  process.exit(1);
}

const outDir = `dist-${name}`;
const userDataDir = resolve('.dev-peers', name);
mkdirSync(userDataDir, { recursive: true });

console.log(`[${name}] user data: ${userDataDir}`);
console.log(`[${name}] out dir: ${outDir}`);

// Electron runs as a grandchild (pnpm → electron-vite → Electron), so the
// tree is run in a way that lets it be stopped as one unit.
runProcessTree({
  command: 'pnpm',
  args: [
    'exec',
    'electron-vite',
    'dev',
    '-w',
    `--outDir=${outDir}`,
    '--',
    `--user-data-dir=${userDataDir}`,
  ],
  env: {
    ...process.env,
    // Electron otherwise starts the bundle named in package.json's `main`,
    // which belongs to another instance.
    ELECTRON_ENTRY: join(outDir, 'main', 'index.js'),
    DEV_PEER_CACHE_DIR: resolve('node_modules', `.vite-${name}`),
  },
});

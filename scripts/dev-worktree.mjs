import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import process from 'node:process';

import { runProcessTree } from './process-tree.mjs';

const ENV_FILES = ['.env', '.env.development'];
const WORKTREE_PREFIX = 'worktree ';
const BRANCH_PREFIX = 'branch refs/heads/';

const parseWorktrees = (worktreeListOutput) =>
  worktreeListOutput
    .split(/\r?\n\r?\n/)
    .map((entry) => entry.split(/\r?\n/))
    .filter((lines) => lines[0].startsWith(WORKTREE_PREFIX))
    .map((lines) => ({
      path: lines[0].slice(WORKTREE_PREFIX.length),
      branch: lines
        .find((line) => line.startsWith(BRANCH_PREFIX))
        ?.slice(BRANCH_PREFIX.length),
    }));

const describeWorktree = ({ path, branch }) =>
  `  ${basename(path)} [${branch ?? 'detached'}]`;

const copyMissingEnvFiles = ({ fromDir, toDir }) => {
  for (const file of ENV_FILES) {
    const source = join(fromDir, file);
    const target = join(toDir, file);

    if (existsSync(target)) {
      continue;
    }

    if (!existsSync(source)) {
      console.warn(
        `No ${file} in ${toDir} or ${fromDir}: see "Environment Setup" in the README.`
      );
      continue;
    }

    copyFileSync(source, target);
    console.log(`Copied ${file} from ${fromDir}`);
  }
};

const installDependencies = (dir) => {
  const { status } = spawnSync('pnpm', ['install'], {
    cwd: dir,
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });

  return status ?? 1;
};

const name = process.argv[2];

// Git lists the main worktree first.
const [mainWorktree, ...linkedWorktrees] = parseWorktrees(
  execFileSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' })
);

// Git keeps listing a worktree whose folder was deleted by hand.
const existingWorktrees = linkedWorktrees.filter(({ path }) =>
  existsSync(path)
);

const worktree = name
  ? existingWorktrees.find(
      ({ path, branch }) => basename(path) === name || branch === name
    )
  : undefined;

if (!worktree) {
  console.error('Usage: pnpm dev:worktree <folder or branch of a worktree>');
  console.error(
    existingWorktrees.length > 0
      ? ['Worktrees:', ...existingWorktrees.map(describeWorktree)].join('\n')
      : 'This repository has no worktrees besides the main one.'
  );
  process.exit(1);
}

copyMissingEnvFiles({ fromDir: mainWorktree.path, toDir: worktree.path });

const installExitCode = installDependencies(worktree.path);

if (installExitCode !== 0) {
  process.exit(installExitCode);
}

console.log(`Starting the app from ${worktree.path}`);

runProcessTree({ command: 'pnpm', args: ['run', 'dev'], cwd: worktree.path });

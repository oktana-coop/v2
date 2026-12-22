import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { type GitServer } from './git-server';

export type Files = Record<string, string>;

export const runGitCommand = ({
  args,
  cwd,
}: {
  args: string[];
  cwd: string;
}): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const commitOptions = [
  '-c',
  'user.name=Bob',
  '-c',
  'user.email=bob@example.com',
  // Signing is enabled globally on some machines, which would fail the commit.
  '-c',
  'commit.gpgsign=false',
];

const writeFiles = ({ dir, files }: { dir: string; files: Files }) => {
  Object.entries(files).forEach(([filePath, content]) => {
    fs.mkdirSync(path.dirname(path.join(dir, filePath)), { recursive: true });
    fs.writeFileSync(path.join(dir, filePath), content);
  });
};

const commitWorkdirChanges = ({
  dir,
  message,
}: {
  dir: string;
  message: string;
}) => {
  runGitCommand({ args: ['add', '--all'], cwd: dir });
  runGitCommand({
    args: [...commitOptions, 'commit', '--quiet', '--message', message],
    cwd: dir,
  });
};

const initRepositoryWithBranch = ({
  dir,
  branch,
}: {
  dir: string;
  branch: string;
}) =>
  runGitCommand({
    args: ['init', '--quiet', `--initial-branch=${branch}`],
    cwd: dir,
  });

const cloneAsBareRepository = ({
  dir,
  bareRepoDir,
}: {
  dir: string;
  bareRepoDir: string;
}) =>
  runGitCommand({
    args: ['clone', '--quiet', '--bare', dir, bareRepoDir],
    cwd: dir,
  });

const cloneBranch = ({
  repoDir,
  branch,
  dir,
}: {
  repoDir: string;
  branch: string;
  dir: string;
}) =>
  runGitCommand({
    args: ['clone', '--quiet', '--branch', branch, repoDir, '.'],
    cwd: dir,
  });

const pushBranch = ({ dir, branch }: { dir: string; branch: string }) =>
  runGitCommand({ args: ['push', '--quiet', 'origin', branch], cwd: dir });

const withTempDir = <A>(run: (dir: string) => A): A => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-testing-'));
  try {
    return run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const createBareRepositoryWithCommit = ({
  repoDir,
  branch = 'main',
  files,
  message = 'Add files',
}: {
  repoDir: string;
  branch?: string;
  files: Files;
  message?: string;
}): void =>
  withTempDir((workdir) => {
    // A bare repository has no working tree, so the commit is made in a
    // regular repository that is then cloned as bare.
    initRepositoryWithBranch({ dir: workdir, branch });
    writeFiles({ dir: workdir, files });
    commitWorkdirChanges({ dir: workdir, message });
    cloneAsBareRepository({ dir: workdir, bareRepoDir: repoDir });
  });

export type HostedRepository = { url: string; dir: string };

export const createRepositoryOnServer = ({
  server,
  name,
  defaultBranch = 'main',
  files,
}: {
  server: GitServer;
  name: string;
  defaultBranch?: string;
  files: Files;
}): HostedRepository => {
  const dir = path.join(server.repositoriesDir, `${name}.git`);
  createBareRepositoryWithCommit({
    repoDir: dir,
    branch: defaultBranch,
    files,
  });

  return { url: `${server.url}/${name}.git`, dir };
};

export const commitToBareRepository = ({
  repoDir,
  branch = 'main',
  files,
  message,
}: {
  repoDir: string;
  branch?: string;
  files: Files;
  message: string;
}): void =>
  withTempDir((workdir) => {
    // A bare repository has no working tree, so the commit is made in a clone.
    cloneBranch({ repoDir, branch, dir: workdir });
    writeFiles({ dir: workdir, files });
    commitWorkdirChanges({ dir: workdir, message });
    pushBranch({ dir: workdir, branch });
  });

export const getCommitIdForRef = ({
  repoDir,
  ref,
}: {
  repoDir: string;
  ref: string;
}): string => runGitCommand({ args: ['rev-parse', ref], cwd: repoDir });

export const getCommitMessageForRef = ({
  repoDir,
  ref,
}: {
  repoDir: string;
  ref: string;
}): string =>
  runGitCommand({ args: ['log', '-1', '--format=%s', ref], cwd: repoDir });

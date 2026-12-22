import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as Effect from 'effect/Effect';
import { type HttpClient as IsoGitHttpApi } from 'isomorphic-git';
import { onTestFinished, test } from 'vitest';

import {
  type GitServer,
  runGitCommand,
  startGitServer,
} from '../../git-testing';
import { stageAndCommitWorkdirChanges } from '../committing';
import { setUserInfo } from '../config';
import { cloneRepository } from '../repositories';

export const it = test.extend<{ gitServer: GitServer }>({
  gitServer: async ({}, use) => {
    const server = await startGitServer();
    await use(server);
    await server.stop();
  },
});

export const authToken = 'ghu_token';

export const createTempDir = ({
  prefix = 'git-lib-',
}: { prefix?: string } = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

export const cloneOf = async ({
  url,
  isoGitHttp,
  authToken,
}: {
  url: string;
  isoGitHttp: IsoGitHttpApi;
  authToken: string;
}) => {
  const dir = createTempDir({ prefix: 'git-lib-clone-' });
  await Effect.runPromise(
    cloneRepository({ isoGitFs: fs, isoGitHttp, dir, url, authToken })
  );
  // Pulling needs an author in the clone's config.
  await Effect.runPromise(
    setUserInfo({
      isoGitFs: fs,
      dir,
      username: 'Alice',
      email: 'alice@example.com',
    })
  );

  return dir;
};

export const commitParagraph = ({
  dir,
  paragraph,
}: {
  dir: string;
  paragraph: string;
}) => {
  fs.appendFileSync(path.join(dir, 'paper.md'), `\n${paragraph}\n`);

  return Effect.runPromise(
    stageAndCommitWorkdirChanges({ isoGitFs: fs, dir, message: paragraph })
  );
};

export const initRepository = () => {
  const dir = createTempDir({ prefix: 'git-lib-repository-' });
  runGitCommand({ args: ['init', '--quiet'], cwd: dir });

  return dir;
};

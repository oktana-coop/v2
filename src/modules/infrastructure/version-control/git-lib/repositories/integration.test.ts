// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';

import * as Effect from 'effect/Effect';
import http from 'isomorphic-git/http/node';

import { RepositoryError } from '../../errors';
import {
  createFakeGithubHttpClient,
  createRepositoryOnServer,
  getCommitIdForRef,
  runGitCommand,
} from '../../git-testing';
import { authToken, createTempDir, it } from '../integration-tests/setup';
import { cloneRepository } from './index';

const githubUrl = 'https://github.com/alice/paper.git';
const githubToken = 'ghu_alice';

describe('cloneRepository', () => {
  it('copies the commits and files of the remote', async ({ gitServer }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: {
        'paper.md': '# Paper\n',
        'sections/related-work.md': '# Related work\n',
      },
    });
    const dir = createTempDir({ prefix: 'git-lib-clone-' });

    await Effect.runPromise(
      cloneRepository({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        url: serverRepo.url,
        authToken,
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'HEAD',
    });
    const paperContent = fs.readFileSync(path.join(dir, 'paper.md'), 'utf8');
    const relatedWorkContent = fs.readFileSync(
      path.join(dir, 'sections', 'related-work.md'),
      'utf8'
    );
    expect(commitId).toBe(serverCommitId);
    expect(paperContent).toBe('# Paper\n');
    expect(relatedWorkContent).toBe('# Related work\n');
  });

  it("checks out the remote's default branch", async ({ gitServer }) => {
    const defaultBranch = 'trunk';
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      defaultBranch,
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = createTempDir({ prefix: 'git-lib-clone-' });

    await Effect.runPromise(
      cloneRepository({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        url: serverRepo.url,
        authToken,
      })
    );

    const currentBranch = runGitCommand({
      args: ['branch', '--show-current'],
      cwd: dir,
    });
    expect(currentBranch).toBe(defaultBranch);
  });

  describe('from github.com', () => {
    it('uses the token as the login', async ({ gitServer }) => {
      const serverRepo = createRepositoryOnServer({
        server: gitServer,
        name: 'alice/paper',
        files: { 'paper.md': '# Paper\n' },
      });
      const fakeGithubClient = createFakeGithubHttpClient({
        githubReplacementUrl: gitServer.url,
        acceptedToken: githubToken,
      });
      const dir = createTempDir({ prefix: 'git-lib-clone-' });

      await Effect.runPromise(
        cloneRepository({
          isoGitFs: fs,
          isoGitHttp: fakeGithubClient,
          dir,
          url: githubUrl,
          authToken: githubToken,
        })
      );

      const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
      const serverCommitId = getCommitIdForRef({
        repoDir: serverRepo.dir,
        ref: 'HEAD',
      });
      expect(commitId).toBe(serverCommitId);
    });

    it('fails with a different token', async ({ gitServer }) => {
      createRepositoryOnServer({
        server: gitServer,
        name: 'alice/paper',
        files: { 'paper.md': '# Paper\n' },
      });
      const fakeGithubClient = createFakeGithubHttpClient({
        githubReplacementUrl: gitServer.url,
        acceptedToken: githubToken,
      });
      const dir = createTempDir({ prefix: 'git-lib-clone-' });

      const failure = await Effect.runPromise(
        Effect.flip(
          cloneRepository({
            isoGitFs: fs,
            isoGitHttp: fakeGithubClient,
            dir,
            url: githubUrl,
            authToken: 'ghu_other',
          })
        )
      );

      expect(failure).toBeInstanceOf(RepositoryError);
    });
  });

  it('does not use the token as the login for a host other than github.com', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    const clientAskingForToken = createFakeGithubHttpClient({
      githubReplacementUrl: gitServer.url,
      acceptedToken: githubToken,
    });

    const dir = createTempDir({ prefix: 'git-lib-clone-' });

    const requestSpy = vi.spyOn(clientAskingForToken, 'request');

    const failure = await Effect.runPromise(
      Effect.flip(
        cloneRepository({
          isoGitFs: fs,
          isoGitHttp: clientAskingForToken,
          dir,
          url: serverRepo.url,
          authToken: githubToken,
        })
      )
    );

    const sentLogins = requestSpy.mock.calls.map(
      ([request]) => request.headers?.Authorization
    );

    expect(failure).toBeInstanceOf(RepositoryError);
    expect(sentLogins).toEqual([undefined]);
  });
});

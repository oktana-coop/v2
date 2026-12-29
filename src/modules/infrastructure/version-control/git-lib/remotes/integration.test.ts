// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';

import * as Effect from 'effect/Effect';
import { type HttpClient } from 'isomorphic-git';
import http from 'isomorphic-git/http/node';

import {
  NotFoundError,
  RepositoryError,
  SyncProviderArtifactNotFoundError,
  SyncProviderAuthenticationError,
  SyncProviderAuthorizationError,
  UnsupportedRemoteProtocolError,
} from '../../errors';
import {
  commitToBareRepository,
  createFakeGithubHttpClient,
  createRepositoryOnServer,
  getCommitIdForRef,
  runGitCommand,
} from '../../git-testing';
import { parseBranch, remoteProtocols } from '../../models';
import { createAndSwitchToBranch } from '../branching';
import {
  cloneOf,
  commitParagraph,
  findBasicHttpAuthorization,
  findNoHttpAuthorization,
  initRepository,
  it,
} from '../integration-tests/setup';
import {
  findRemoteByName,
  listRemotes,
  pullFromRemote,
  pushToRemote,
  validateAndAddRemote,
} from './index';

const remoteName = 'origin';
const remoteUrl = 'https://github.com/alice/paper.git';
const githubToken = 'ghu_alice';
const draftsBranch = parseBranch('drafts');

describe('pushToRemote', () => {
  it('pushes a new commit on the current branch to the remote', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    const commitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    await Effect.runPromise(
      pushToRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    expect(serverCommitId).toBe(commitId);
  });

  it('pushes a new local branch to the remote', async ({ gitServer }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    await Effect.runPromise(
      createAndSwitchToBranch({ isoGitFs: fs, dir, branch: draftsBranch })
    );
    const commitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    await Effect.runPromise(
      pushToRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: draftsBranch,
    });
    expect(serverCommitId).toBe(commitId);
  });

  it('fails and leaves the remote as it was when the push is not a fast-forward', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });
    const serverCommitIdBefore = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    const failure = await Effect.runPromise(
      Effect.flip(
        pushToRemote({
          isoGitFs: fs,
          isoGitHttp: http,
          dir,
          remoteName,
          findHttpAuthorization: findNoHttpAuthorization,
        })
      )
    );

    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    expect(failure).toBeInstanceOf(RepositoryError);
    expect(serverCommitId).toBe(serverCommitIdBefore);
  });

  it("goes to github.com directly when the project's config sets a CORS proxy", async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    const fakeGithubClient = createFakeGithubHttpClient({
      githubReplacementUrl: gitServer.url,
      acceptedToken: githubToken,
    });

    const dir = await cloneOf({
      url: remoteUrl,
      isoGitHttp: fakeGithubClient,
      findHttpAuthorization: findBasicHttpAuthorization(githubToken),
    });

    runGitCommand({
      args: ['config', 'http.corsProxy', `${gitServer.url}/proxy`],
      cwd: dir,
    });

    const commitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    const requestSpy = vi.spyOn(fakeGithubClient, 'request');

    await Effect.runPromise(
      pushToRemote({
        isoGitFs: fs,
        isoGitHttp: fakeGithubClient,
        dir,
        remoteName,
        findHttpAuthorization: findBasicHttpAuthorization(githubToken),
      })
    );

    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });

    const requestedOrigins = requestSpy.mock.calls.map(
      ([request]) => new URL(request.url).origin
    );

    expect(new Set(requestedOrigins)).toEqual(new Set(['https://github.com']));
    expect(serverCommitId).toBe(commitId);
  });

  it("pushes over HTTPS to a GitHub SSH remote without changing the remote's URL", async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    const fakeGithubClient = createFakeGithubHttpClient({
      githubReplacementUrl: gitServer.url,
      acceptedToken: githubToken,
    });

    const dir = await cloneOf({
      url: remoteUrl,
      isoGitHttp: fakeGithubClient,
      findHttpAuthorization: findBasicHttpAuthorization(githubToken),
    });

    runGitCommand({
      args: ['remote', 'set-url', remoteName, 'git@github.com:alice/paper.git'],
      cwd: dir,
    });

    const commitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    await Effect.runPromise(
      pushToRemote({
        isoGitFs: fs,
        isoGitHttp: fakeGithubClient,
        dir,
        remoteName,
        findHttpAuthorization: findBasicHttpAuthorization(githubToken),
      })
    );

    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    const remoteBranchCommitId = getCommitIdForRef({
      repoDir: dir,
      ref: 'origin/main',
    });
    const url = runGitCommand({
      args: ['remote', 'get-url', remoteName],
      cwd: dir,
    });
    expect(serverCommitId).toBe(commitId);
    expect(remoteBranchCommitId).toBe(commitId);
    expect(url).toBe('git@github.com:alice/paper.git');
  });

  it("pushes to the remote's push URL when it has one", async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const serverFork = createRepositoryOnServer({
      server: gitServer,
      name: 'bob/paper',
      files: { 'notes.md': '# Notes\n' },
    });

    const fakeGithubClient = createFakeGithubHttpClient({
      githubReplacementUrl: gitServer.url,
      acceptedToken: githubToken,
    });

    const dir = await cloneOf({
      url: remoteUrl,
      isoGitHttp: fakeGithubClient,
      findHttpAuthorization: findBasicHttpAuthorization(githubToken),
    });

    runGitCommand({
      args: [
        'remote',
        'set-url',
        '--push',
        remoteName,
        'git@github.com:bob/paper.git',
      ],
      cwd: dir,
    });

    await Effect.runPromise(
      createAndSwitchToBranch({ isoGitFs: fs, dir, branch: draftsBranch })
    );
    const commitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    await Effect.runPromise(
      pushToRemote({
        isoGitFs: fs,
        isoGitHttp: fakeGithubClient,
        dir,
        remoteName,
        findHttpAuthorization: findBasicHttpAuthorization(githubToken),
      })
    );

    const forkCommitId = getCommitIdForRef({
      repoDir: serverFork.dir,
      ref: draftsBranch,
    });
    const serverBranches = runGitCommand({
      args: ['branch', '--format=%(refname:short)'],
      cwd: serverRepo.dir,
    });
    expect(forkCommitId).toBe(commitId);
    expect(serverBranches).toBe('main');
  });

  it.each([
    [remoteProtocols.SSH, 'git@git.example.com:alice/paper.git'],
    [remoteProtocols.OTHER, 'git://git.example.com/alice/paper.git'],
    [remoteProtocols.FILE, '../paper.git'],
  ])(
    'fails with an unsupported remote protocol error for %s remotes such as %s',
    async (protocol, url) => {
      const dir = initRepository();
      runGitCommand({
        args: ['remote', 'add', remoteName, url],
        cwd: dir,
      });
      await commitParagraph({
        dir,
        paragraph: 'We study how people write together.',
      });

      const failure = await Effect.runPromise(
        Effect.flip(
          pushToRemote({
            isoGitFs: fs,
            isoGitHttp: http,
            dir,
            remoteName,
            findHttpAuthorization: findNoHttpAuthorization,
          })
        )
      );

      expect(failure).toBeInstanceOf(UnsupportedRemoteProtocolError);
      expect(failure).toMatchObject({ data: { protocol } });
    }
  );

  it.each(['ssh:///alice/paper.git', 'git@github.com:alice'])(
    'fails with a repository error for the malformed SSH URL %s',
    async (url) => {
      const dir = initRepository();
      runGitCommand({
        args: ['remote', 'add', remoteName, url],
        cwd: dir,
      });
      await commitParagraph({
        dir,
        paragraph: 'We study how people write together.',
      });

      const failure = await Effect.runPromise(
        Effect.flip(
          pushToRemote({
            isoGitFs: fs,
            isoGitHttp: http,
            dir,
            remoteName,
            findHttpAuthorization: findNoHttpAuthorization,
          })
        )
      );

      expect(failure).toBeInstanceOf(RepositoryError);
    }
  );
});

describe('pullFromRemote', () => {
  it('pulls a commit made on the remote into the current branch', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    const paperContent = fs.readFileSync(path.join(dir, 'paper.md'), 'utf8');
    expect(commitId).toBe(serverCommitId);
    expect(paperContent).toBe('# Paper\n\nWe thank the reviewers.\n');
  });

  it("pulls a commit made on the remote when the clone's config has no author name", async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    runGitCommand({ args: ['config', '--unset', 'user.name'], cwd: dir });
    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    expect(commitId).toBe(serverCommitId);
  });

  it('fails and leaves the local branch as it was when it has diverged from the remote one', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    const localCommitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });
    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'acknowledgments.md': '# Acknowledgments\n' },
      message: 'Add acknowledgments',
    });

    const failure = await Effect.runPromise(
      Effect.flip(
        pullFromRemote({
          isoGitFs: fs,
          isoGitHttp: http,
          dir,
          remoteName,
          findHttpAuthorization: findNoHttpAuthorization,
        })
      )
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    expect(failure).toBeInstanceOf(RepositoryError);
    expect(commitId).toBe(localCommitId);
  });

  // Skipped until isomorphic-git refuses the pull before it moves the branch.
  it.skip('fails and leaves the local branch, the index and the files as they were when the remote commit changes a file that has uncommitted edits', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    const localCommitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    fs.writeFileSync(
      path.join(dir, 'paper.md'),
      '# Paper\n\nWe study how people write together.\n'
    );
    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    const failure = await Effect.runPromise(
      Effect.flip(
        pullFromRemote({
          isoGitFs: fs,
          isoGitHttp: http,
          dir,
          remoteName,
          findHttpAuthorization: findNoHttpAuthorization,
        })
      )
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const stagedFiles = runGitCommand({
      args: ['diff', '--cached', '--name-only'],
      cwd: dir,
    });
    const paperContent = fs.readFileSync(path.join(dir, 'paper.md'), 'utf8');
    expect(failure).toBeInstanceOf(RepositoryError);
    expect(commitId).toBe(localCommitId);
    expect(stagedFiles).toBe('');
    expect(paperContent).toBe(
      '# Paper\n\nWe study how people write together.\n'
    );
  });

  it('pulls a commit made on the remote and keeps the uncommitted edits to a file the commit does not change', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n', 'notes.md': '# Notes\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    fs.writeFileSync(
      path.join(dir, 'notes.md'),
      '# Notes\n\nAsk the reviewers about the method.\n'
    );
    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    const paperContent = fs.readFileSync(path.join(dir, 'paper.md'), 'utf8');
    const notesContent = fs.readFileSync(path.join(dir, 'notes.md'), 'utf8');
    expect(commitId).toBe(serverCommitId);
    expect(paperContent).toBe('# Paper\n\nWe thank the reviewers.\n');
    expect(notesContent).toBe(
      '# Notes\n\nAsk the reviewers about the method.\n'
    );
  });

  it('leaves the local branch and the files as they were when the local branch is ahead of the remote one', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    const localCommitId = await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });

    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const paperContent = fs.readFileSync(path.join(dir, 'paper.md'), 'utf8');
    expect(commitId).toBe(localCommitId);
    expect(paperContent).toBe(
      '# Paper\n\nWe study how people write together.\n'
    );
  });

  it('pulls a commit made on the remote into a pushed local branch that has no upstream set', async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = await cloneOf({
      url: serverRepo.url,
      isoGitHttp: http,
      findHttpAuthorization: findNoHttpAuthorization,
    });
    await Effect.runPromise(
      createAndSwitchToBranch({ isoGitFs: fs, dir, branch: draftsBranch })
    );
    await commitParagraph({
      dir,
      paragraph: 'We study how people write together.',
    });
    await Effect.runPromise(
      pushToRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );
    commitToBareRepository({
      repoDir: serverRepo.dir,
      branch: draftsBranch,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    // Neither creating the branch nor pushing it sets an upstream branch.
    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: draftsBranch,
    });
    expect(commitId).toBe(serverCommitId);
  });

  it("goes to github.com directly when the project's config sets a CORS proxy", async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    const fakeGithubClient = createFakeGithubHttpClient({
      githubReplacementUrl: gitServer.url,
      acceptedToken: githubToken,
    });

    const dir = await cloneOf({
      url: remoteUrl,
      isoGitHttp: fakeGithubClient,
      findHttpAuthorization: findBasicHttpAuthorization(githubToken),
    });

    runGitCommand({
      args: ['config', 'http.corsProxy', `${gitServer.url}/proxy`],
      cwd: dir,
    });

    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    const requestSpy = vi.spyOn(fakeGithubClient, 'request');

    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: fakeGithubClient,
        dir,
        remoteName,
        findHttpAuthorization: findBasicHttpAuthorization(githubToken),
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });

    const requestedOrigins = requestSpy.mock.calls.map(
      ([request]) => new URL(request.url).origin
    );

    expect(new Set(requestedOrigins)).toEqual(new Set(['https://github.com']));
    expect(commitId).toBe(serverCommitId);
  });

  it("pulls over HTTPS from a GitHub SSH remote without changing the remote's URL", async ({
    gitServer,
  }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    const fakeGithubClient = createFakeGithubHttpClient({
      githubReplacementUrl: gitServer.url,
      acceptedToken: githubToken,
    });

    const dir = await cloneOf({
      url: remoteUrl,
      isoGitHttp: fakeGithubClient,
      findHttpAuthorization: findBasicHttpAuthorization(githubToken),
    });

    runGitCommand({
      args: ['remote', 'set-url', remoteName, 'git@github.com:alice/paper.git'],
      cwd: dir,
    });

    commitToBareRepository({
      repoDir: serverRepo.dir,
      files: { 'paper.md': '# Paper\n\nWe thank the reviewers.\n' },
      message: 'Add acknowledgments',
    });

    await Effect.runPromise(
      pullFromRemote({
        isoGitFs: fs,
        isoGitHttp: fakeGithubClient,
        dir,
        remoteName,
        findHttpAuthorization: findBasicHttpAuthorization(githubToken),
      })
    );

    const commitId = getCommitIdForRef({ repoDir: dir, ref: 'HEAD' });
    const serverCommitId = getCommitIdForRef({
      repoDir: serverRepo.dir,
      ref: 'main',
    });
    const url = runGitCommand({
      args: ['remote', 'get-url', remoteName],
      cwd: dir,
    });
    expect(commitId).toBe(serverCommitId);
    expect(url).toBe('git@github.com:alice/paper.git');
  });

  it.each([
    [remoteProtocols.SSH, 'git@git.example.com:alice/paper.git'],
    [remoteProtocols.OTHER, 'git://git.example.com/alice/paper.git'],
    [remoteProtocols.FILE, '../paper.git'],
  ])(
    'fails with an unsupported remote protocol error for %s remotes such as %s',
    async (protocol, url) => {
      const dir = initRepository();
      runGitCommand({
        args: ['remote', 'add', remoteName, url],
        cwd: dir,
      });

      const failure = await Effect.runPromise(
        Effect.flip(
          pullFromRemote({
            isoGitFs: fs,
            isoGitHttp: http,
            dir,
            remoteName,
            findHttpAuthorization: findNoHttpAuthorization,
          })
        )
      );

      expect(failure).toBeInstanceOf(UnsupportedRemoteProtocolError);
      expect(failure).toMatchObject({ data: { protocol } });
    }
  );
});

describe('validateAndAddRemote', () => {
  it('adds a remote whose repository can be reached', async ({ gitServer }) => {
    const serverRepo = createRepositoryOnServer({
      server: gitServer,
      name: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });
    const dir = initRepository();

    await Effect.runPromise(
      validateAndAddRemote({
        isoGitFs: fs,
        isoGitHttp: http,
        dir,
        name: remoteName,
        url: serverRepo.url,
        findHttpAuthorization: findNoHttpAuthorization,
      })
    );

    const url = runGitCommand({
      args: ['remote', 'get-url', remoteName],
      cwd: dir,
    });
    expect(url).toBe(serverRepo.url);
  });

  it('fails and adds no remote when there is no repository at the address', async ({
    gitServer,
  }) => {
    const dir = initRepository();

    const failure = await Effect.runPromise(
      Effect.flip(
        validateAndAddRemote({
          isoGitFs: fs,
          isoGitHttp: http,
          dir,
          name: remoteName,
          url: `${gitServer.url}/alice/missing.git`,
          findHttpAuthorization: findNoHttpAuthorization,
        })
      )
    );

    const remotes = runGitCommand({ args: ['remote'], cwd: dir });
    expect(failure).toBeInstanceOf(RepositoryError);
    expect(remotes).toBe('');
  });
});

describe('listRemotes', () => {
  it('lists the remotes with their addresses', async () => {
    const dir = initRepository();
    runGitCommand({ args: ['remote', 'add', remoteName, remoteUrl], cwd: dir });

    const remotes = await Effect.runPromise(listRemotes({ isoGitFs: fs, dir }));

    expect(remotes).toEqual([{ remote: remoteName, url: remoteUrl }]);
  });
});

describe('findRemoteByName', () => {
  it('finds a remote by its name', async () => {
    const dir = initRepository();
    runGitCommand({ args: ['remote', 'add', remoteName, remoteUrl], cwd: dir });

    const remote = await Effect.runPromise(
      findRemoteByName({ isoGitFs: fs, dir, name: remoteName })
    );

    expect(remote).toEqual({ remote: remoteName, url: remoteUrl });
  });

  it('fails with a not-found error when no remote has the name', async () => {
    const dir = initRepository();
    runGitCommand({ args: ['remote', 'add', remoteName, remoteUrl], cwd: dir });

    const failure = await Effect.runPromise(
      Effect.flip(findRemoteByName({ isoGitFs: fs, dir, name: 'upstream' }))
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });
});

describe('when the remote refuses access', () => {
  const urlWithCredentials = 'https://alice:token@github.com/alice/paper.git';

  const createRefusingHttpClient = ({
    statusCode,
    reason,
  }: {
    statusCode: number;
    reason: string;
  }): HttpClient => ({
    request: async ({ url, method = 'GET' }) => ({
      url,
      method,
      statusCode,
      statusMessage: '',
      headers: {},
      body: (async function* () {
        yield new TextEncoder().encode(reason);
      })(),
    }),
  });

  it.each([
    {
      statusCode: 401,
      reason: 'Invalid username or token.',
      ErrorClass: SyncProviderAuthenticationError,
      data: { url: 'https://github.com/alice/paper.git' },
    },
    {
      statusCode: 403,
      reason: 'Permission to alice/paper.git denied to bob.',
      ErrorClass: SyncProviderAuthorizationError,
      data: {
        url: 'https://github.com/alice/paper.git',
        reason: 'Permission to alice/paper.git denied to bob.',
      },
    },
    {
      statusCode: 404,
      reason: 'Repository not found.',
      ErrorClass: SyncProviderArtifactNotFoundError,
      data: { url: 'https://github.com/alice/paper.git' },
    },
  ])(
    'a push and a pull fail with an error that has the URL without credentials when the remote answers $statusCode',
    async ({ statusCode, reason, ErrorClass, data }) => {
      const dir = initRepository();
      runGitCommand({
        args: ['remote', 'add', remoteName, urlWithCredentials],
        cwd: dir,
      });
      await commitParagraph({
        dir,
        paragraph: 'We study how people write together.',
      });
      const args = {
        isoGitFs: fs,
        isoGitHttp: createRefusingHttpClient({ statusCode, reason }),
        dir,
        remoteName,
        findHttpAuthorization: findNoHttpAuthorization,
      };

      const pushFailure = await Effect.runPromise(
        Effect.flip(pushToRemote(args))
      );
      const pullFailure = await Effect.runPromise(
        Effect.flip(pullFromRemote(args))
      );

      expect(pushFailure).toBeInstanceOf(ErrorClass);
      expect(pushFailure).toMatchObject({ data });
      expect(pullFailure).toBeInstanceOf(ErrorClass);
      expect(pullFailure).toMatchObject({ data });
    }
  );

  it.each([
    ['there is no login', findNoHttpAuthorization],
    ['the login is rejected', findBasicHttpAuthorization('ghu_expired')],
  ])(
    'a push and a pull fail with an authentication error when %s',
    async (_, findHttpAuthorization) => {
      const dir = initRepository();
      runGitCommand({
        args: ['remote', 'add', remoteName, remoteUrl],
        cwd: dir,
      });
      await commitParagraph({
        dir,
        paragraph: 'We study how people write together.',
      });
      const args = {
        isoGitFs: fs,
        isoGitHttp: createRefusingHttpClient({
          statusCode: 401,
          reason: 'Invalid username or token.',
        }),
        dir,
        remoteName,
        findHttpAuthorization,
      };

      const pushFailure = await Effect.runPromise(
        Effect.flip(pushToRemote(args))
      );
      const pullFailure = await Effect.runPromise(
        Effect.flip(pullFromRemote(args))
      );

      expect(pushFailure).toBeInstanceOf(SyncProviderAuthenticationError);
      expect(pullFailure).toBeInstanceOf(SyncProviderAuthenticationError);
    }
  );
});

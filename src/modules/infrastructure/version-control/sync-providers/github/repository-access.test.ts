// @vitest-environment node
import * as Effect from 'effect/Effect';

import { SyncProviderError, ValidationError } from '../../errors';
import {
  getGithubRepositoryAccess,
  githubAppInstallations,
  githubUserPermissions,
} from './repository-access';
import { stubGithubApi } from './test-utils';

const accessToken = 'ghu_bob';
const remoteUrl = 'https://github.com/alice/paper.git';

const alice = { id: 1, login: 'alice' };
const bob = { id: 2, login: 'bob' };

const userUrl = 'https://api.github.com/user';
const repositoryUrl = 'https://api.github.com/repos/alice/paper';
const installationsUrl =
  'https://api.github.com/user/installations?per_page=100&page=1';
const installationRepositoriesUrl =
  'https://api.github.com/user/installations/7/repositories?per_page=100&page=1';
const installationRepositoriesSecondPageUrl =
  'https://api.github.com/user/installations/7/repositories?per_page=100&page=2';

const paper = { id: 10, owner: alice };
const writablePaper = { ...paper, permissions: { push: true } };
const readOnlyPaper = { ...paper, permissions: { push: false } };

const installationOn = (account: typeof alice) => ({
  installations: [{ id: 7, account }],
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getGithubRepositoryAccess', () => {
  it('resolves write access with an installed app', async () => {
    stubGithubApi({
      [repositoryUrl]: writablePaper,
      [installationsUrl]: installationOn(alice),
      [installationRepositoriesUrl]: { repositories: [{ id: paper.id }] },
    });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.INSTALLED,
    });
  });

  it('resolves write access with an installed app in a repository that is not on the first page', async () => {
    const otherRepositories = Array.from({ length: 100 }, (_, index) => ({
      id: 100 + index,
    }));
    stubGithubApi({
      [repositoryUrl]: writablePaper,
      [installationsUrl]: installationOn(alice),
      [installationRepositoriesUrl]: { repositories: otherRepositories },
      [installationRepositoriesSecondPageUrl]: {
        repositories: [{ id: paper.id }],
      },
    });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.INSTALLED,
    });
  });

  it('resolves a missing app when the owner has not installed it on any repository', async () => {
    stubGithubApi({
      [repositoryUrl]: writablePaper,
      [installationsUrl]: installationOn(bob),
    });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.NOT_INSTALLED,
    });
  });

  it('resolves a missing app when the owner has installed it only on other repositories', async () => {
    stubGithubApi({
      [repositoryUrl]: writablePaper,
      [installationsUrl]: installationOn(alice),
      [installationRepositoriesUrl]: { repositories: [{ id: 11 }] },
    });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.NOT_INSTALLED,
    });
  });

  it('leaves the app unknown when its installations cannot be read', async () => {
    stubGithubApi({ [repositoryUrl]: writablePaper });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.UNKNOWN,
    });
  });

  it('resolves read access in a repository the user cannot write to', async () => {
    stubGithubApi({ [repositoryUrl]: readOnlyPaper });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.READ,
      appInstallation: githubAppInstallations.UNKNOWN,
    });
  });

  it('does not read the installations of the app for a repository the user cannot write to', async () => {
    const fetchSpy = stubGithubApi({ [repositoryUrl]: readOnlyPaper });

    await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    const requestedUrls = fetchSpy.mock.calls.map(([input]) => String(input));
    expect(requestedUrls).toEqual([repositoryUrl]);
  });

  it('returns unknown access when GitHub leaves out the permissions', async () => {
    stubGithubApi({ [repositoryUrl]: paper });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.UNKNOWN,
      appInstallation: githubAppInstallations.UNKNOWN,
    });
  });

  it("resolves a missing app in the user's own hidden repository, whatever the case of the username", async () => {
    stubGithubApi({ [userUrl]: { login: 'Alice' } });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.NOT_INSTALLED,
    });
  });

  it("returns unknown access in someone else's hidden repository", async () => {
    stubGithubApi({ [userUrl]: bob });

    const access = await Effect.runPromise(
      getGithubRepositoryAccess({ accessToken, remoteUrl })
    );

    expect(access).toEqual({
      userPermission: githubUserPermissions.UNKNOWN,
      appInstallation: githubAppInstallations.UNKNOWN,
    });
  });

  it('fails with a sync provider error when GitHub refuses the request', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{"message":"Bad credentials"}', { status: 401 })
    );

    const failure = await Effect.runPromise(
      Effect.flip(getGithubRepositoryAccess({ accessToken, remoteUrl }))
    );

    expect(failure).toBeInstanceOf(SyncProviderError);
  });

  it('fails with a validation error for a remote on another host', async () => {
    const failure = await Effect.runPromise(
      Effect.flip(
        getGithubRepositoryAccess({
          accessToken,
          remoteUrl: 'https://git.example.com/alice/paper.git',
        })
      )
    );

    expect(failure).toBeInstanceOf(ValidationError);
  });
});

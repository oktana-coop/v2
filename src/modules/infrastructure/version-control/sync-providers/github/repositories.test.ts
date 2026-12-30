// @vitest-environment node
import * as Effect from 'effect/Effect';

import { SyncProviderError } from '../../errors';
import { getGithubUserRepositories } from './repositories';
import {
  githubAppInstallations,
  githubUserPermissions,
} from './repository-access';
import { stubGithubApi } from './test-utils';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json' },
  });

const repositoriesUrl =
  'https://api.github.com/user/repos?sort=updated&per_page=100&page=1';
const repositoriesSecondPageUrl =
  'https://api.github.com/user/repos?sort=updated&per_page=100&page=2';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getGithubUserRepositories', () => {
  it('sends the token as a bearer token', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([]));

    await Effect.runPromise(getGithubUserRepositories('ghu_token'));

    const headers = new Headers(fetchSpy.mock.calls[0][1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer ghu_token');
  });

  it("gives the user's repositories", async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json([
        {
          id: 1,
          name: 'paper',
          full_name: 'alice/paper',
          private: true,
          default_branch: 'main',
          clone_url: 'https://github.com/alice/paper.git',
          ssh_url: 'git@github.com:alice/paper.git',
        },
      ])
    );

    const repositories = await Effect.runPromise(
      getGithubUserRepositories('ghu_token')
    );

    expect(repositories).toMatchObject([
      {
        id: 1,
        name: 'paper',
        fullName: 'alice/paper',
        private: true,
        defaultBranch: 'main',
        cloneUrl: 'https://github.com/alice/paper.git',
        sshUrl: 'git@github.com:alice/paper.git',
      },
    ]);
  });

  it('gives the repositories that GitHub lists after its first page', async () => {
    const createRepositories = ({
      count,
      firstId,
    }: {
      count: number;
      firstId: number;
    }) =>
      Array.from({ length: count }, (_, index) => ({
        id: firstId + index,
        full_name: `alice/paper-${firstId + index}`,
      }));

    stubGithubApi({
      [repositoriesUrl]: createRepositories({ count: 100, firstId: 1 }),
      [repositoriesSecondPageUrl]: createRepositories({
        count: 2,
        firstId: 101,
      }),
    });

    const repositories = await Effect.runPromise(
      getGithubUserRepositories('ghu_token')
    );

    expect(repositories).toHaveLength(102);
    expect(repositories[101]).toMatchObject({ fullName: 'alice/paper-102' });
  });

  describe('the access to each repository', () => {
    const alice = { id: 1, login: 'alice' };
    const lab = { id: 2, login: 'lab' };

    const installationsUrl =
      'https://api.github.com/user/installations?per_page=100&page=1';
    const aliceInstallationRepositoriesUrl =
      'https://api.github.com/user/installations/7/repositories?per_page=100&page=1';
    const labInstallationRepositoriesUrl =
      'https://api.github.com/user/installations/8/repositories?per_page=100&page=1';

    const paper = {
      id: 10,
      full_name: 'alice/paper',
      owner: alice,
      permissions: { push: true },
    };
    const notes = {
      id: 11,
      full_name: 'alice/notes',
      owner: alice,
      permissions: { push: true },
    };
    const handbook = {
      id: 12,
      full_name: 'lab/handbook',
      owner: lab,
      permissions: { push: true },
    };
    const guidelines = {
      id: 13,
      full_name: 'lab/guidelines',
      owner: lab,
      permissions: { push: false },
    };

    it('tells whether the user can write to it and whether the app is installed on it', async () => {
      stubGithubApi({
        [repositoriesUrl]: [paper, notes, handbook, guidelines],
        [installationsUrl]: {
          installations: [
            { id: 7, account: alice },
            { id: 8, account: lab },
          ],
        },
        [aliceInstallationRepositoriesUrl]: {
          repositories: [{ id: paper.id }],
        },
        [labInstallationRepositoriesUrl]: {
          repositories: [{ id: handbook.id }, { id: guidelines.id }],
        },
      });

      const repositories = await Effect.runPromise(
        getGithubUserRepositories('ghu_token')
      );

      expect(repositories).toMatchObject([
        {
          fullName: 'alice/paper',
          access: {
            userPermission: githubUserPermissions.WRITE,
            appInstallation: githubAppInstallations.INSTALLED,
          },
        },
        {
          fullName: 'alice/notes',
          access: {
            userPermission: githubUserPermissions.WRITE,
            appInstallation: githubAppInstallations.NOT_INSTALLED,
          },
        },
        {
          fullName: 'lab/handbook',
          access: {
            userPermission: githubUserPermissions.WRITE,
            appInstallation: githubAppInstallations.INSTALLED,
          },
        },
        {
          fullName: 'lab/guidelines',
          access: {
            userPermission: githubUserPermissions.READ,
            appInstallation: githubAppInstallations.UNKNOWN,
          },
        },
      ]);
    });

    it('leaves the app unknown when its installations cannot be read', async () => {
      stubGithubApi({ [repositoriesUrl]: [paper, guidelines] });

      const repositories = await Effect.runPromise(
        getGithubUserRepositories('ghu_token')
      );

      expect(repositories).toMatchObject([
        {
          fullName: 'alice/paper',
          access: {
            userPermission: githubUserPermissions.WRITE,
            appInstallation: githubAppInstallations.UNKNOWN,
          },
        },
        {
          fullName: 'lab/guidelines',
          access: {
            userPermission: githubUserPermissions.READ,
            appInstallation: githubAppInstallations.UNKNOWN,
          },
        },
      ]);
    });
  });

  it('fails with a sync provider error when GitHub refuses the request', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ message: 'Bad credentials' }, { status: 401 })
    );

    const failure = await Effect.runPromise(
      Effect.flip(getGithubUserRepositories('ghu_token'))
    );

    expect(failure).toBeInstanceOf(SyncProviderError);
  });
});

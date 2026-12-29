// @vitest-environment node
import * as Effect from 'effect/Effect';

import { SyncProviderError } from '../../errors';
import { getGithubUserRepositories } from './repositories';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json' },
  });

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

    expect(repositories).toEqual([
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

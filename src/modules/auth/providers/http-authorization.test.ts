// @vitest-environment node
import * as Effect from 'effect/Effect';

import { NotFoundError } from '../errors';
import { type GithubAccessTokenInfo } from './github';
import { findSyncProviderHttpAuthorization } from './http-authorization';
import { createInMemoryEncryptedStore } from './test-utils';

const githubTokenFileName = 'github-auth.bin';
const hourInMs = 60 * 60_000;

const createEncryptedStoreWithGithubToken = (accessToken: string) => {
  const tokenInfo: GithubAccessTokenInfo = {
    accessToken,
    accessTokenExpiresAt: Date.now() + hourInMs,
    refreshToken: 'ghr_alice',
    refreshTokenExpiresAt: Date.now() + 24 * hourInMs,
    scope: '',
    tokenType: 'bearer',
  };

  return createInMemoryEncryptedStore({
    [githubTokenFileName]: JSON.stringify(tokenInfo),
  });
};

describe('findSyncProviderHttpAuthorization', () => {
  it("gives GitHub's authorization for a GitHub HTTPS URL", async () => {
    const encryptedStore = createEncryptedStoreWithGithubToken('ghu_alice');

    const authorization = await Effect.runPromise(
      findSyncProviderHttpAuthorization({ encryptedStore })(
        'https://github.com/alice/paper.git'
      )
    );

    expect(authorization).toEqual({
      scheme: 'basic',
      username: 'oauth2',
      password: 'ghu_alice',
    });
  });

  it.each([
    ['another host', 'https://git.example.com/alice/paper.git'],
    ['github.com without HTTPS', 'http://github.com/alice/paper.git'],
    [
      'a host that starts with github.com',
      'https://github.com.example.com/alice/paper.git',
    ],
  ])(
    'fails with a not-found error for %s, without reading the GitHub token',
    async (_, url) => {
      const encryptedStore = createEncryptedStoreWithGithubToken('ghu_alice');
      const readSpy = vi.spyOn(encryptedStore, 'readFromFileAndDecrypt');

      const failure = await Effect.runPromise(
        Effect.flip(findSyncProviderHttpAuthorization({ encryptedStore })(url))
      );

      expect(failure).toBeInstanceOf(NotFoundError);
      expect(readSpy).not.toHaveBeenCalled();
    }
  );

  it('fails with a not-found error for a GitHub HTTPS URL when no GitHub token is saved', async () => {
    const encryptedStore = createInMemoryEncryptedStore();

    const failure = await Effect.runPromise(
      Effect.flip(
        findSyncProviderHttpAuthorization({ encryptedStore })(
          'https://github.com/alice/paper.git'
        )
      )
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });
});

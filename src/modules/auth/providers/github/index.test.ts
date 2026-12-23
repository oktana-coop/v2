// @vitest-environment node
import * as Effect from 'effect/Effect';

import { useFakeTimersInTest } from '../../../../utils/test-utils';
import {
  DataIntegrityError,
  NotFoundError,
  SyncProviderAuthError,
} from '../../errors';
import { type EncryptedStore } from '../../ports/encrypted-store';
import { createInMemoryEncryptedStore } from '../test-utils';
import {
  disconnectFromGithub,
  getGithubHttpAuthorization,
  getValidGithubAccessToken,
  type GithubAccessTokenInfo,
  githubAuthUsingDeviceFlow,
  isGithubHttpsUrl,
} from './index';

const tokenFileName = 'github-auth.bin';
const now = new Date('2026-12-18T12:00:00Z').getTime();

const readSavedTokenInfo = async (encryptedStore: EncryptedStore) => {
  const content = await Effect.runPromise(
    encryptedStore.readFromFileAndDecrypt({ fileName: tokenFileName })
  );
  return JSON.parse(content) as GithubAccessTokenInfo;
};

const hasSavedToken = (encryptedStore: EncryptedStore) =>
  Effect.runPromise(
    Effect.isSuccess(
      encryptedStore.readFromFileAndDecrypt({ fileName: tokenFileName })
    )
  );

const createJsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json' },
  });

const defaultDeviceCode = {
  device_code: 'device-code',
  user_code: 'ABCD-EFGH',
  verification_uri: 'https://github.com/login/device',
  expires_in: 900,
  interval: 5,
};

const defaultAccessToken = {
  access_token: 'ghu_default',
  expires_in: 28_800,
  refresh_token: 'ghr_default',
  refresh_token_expires_in: 15_897_600,
  scope: '',
  token_type: 'bearer',
};

const defaultGithubUser = {
  login: 'alice',
  name: 'Alice',
  email: 'alice@example.com',
  avatar_url: 'https://avatars.githubusercontent.com/u/1',
};

const createTokenInfo = ({
  accessToken = 'ghu_saved',
  refreshToken = 'ghr_saved',
  expiresInMs,
}: {
  accessToken?: string;
  refreshToken?: string;
  expiresInMs: number;
}): GithubAccessTokenInfo => ({
  accessToken,
  accessTokenExpiresAt: now + expiresInMs,
  refreshToken,
  refreshTokenExpiresAt: now + 15_897_600_000,
  scope: '',
  tokenType: 'bearer',
});

type Endpoint = (init?: RequestInit) => Response;

const deviceCodeEndpoint = vi.fn<Endpoint>(() =>
  createJsonResponse(defaultDeviceCode)
);
const accessTokenEndpoint = vi.fn<Endpoint>(() =>
  createJsonResponse(defaultAccessToken)
);
const userEndpoint = vi.fn<Endpoint>(() =>
  createJsonResponse(defaultGithubUser)
);

const endpoints: Record<string, Endpoint> = {
  'https://github.com/login/device/code': deviceCodeEndpoint,
  'https://github.com/login/oauth/access_token': accessTokenEndpoint,
  'https://api.github.com/user': userEndpoint,
};

const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const endpoint = endpoints[String(input)];
  if (!endpoint) {
    throw new Error(`Unexpected request to ${String(input)}`);
  }

  return endpoint(init);
};

const parseRequestBody = (init?: RequestInit) => JSON.parse(String(init?.body));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fakeFetch);
  useFakeTimersInTest();
  vi.setSystemTime(now);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getValidGithubAccessToken', () => {
  it('gives the saved token while it is valid for more than a minute', async () => {
    const encryptedStore = createInMemoryEncryptedStore({
      [tokenFileName]: JSON.stringify(
        createTokenInfo({ accessToken: 'ghu_saved', expiresInMs: 2 * 60_000 })
      ),
    });

    const token = await Effect.runPromise(
      getValidGithubAccessToken({ encryptedStore })()
    );

    expect(token).toBe('ghu_saved');
    expect(accessTokenEndpoint).not.toHaveBeenCalled();
  });

  it('refreshes a token that expires within a minute, and saves the new one', async () => {
    const encryptedStore = createInMemoryEncryptedStore({
      [tokenFileName]: JSON.stringify(
        createTokenInfo({ refreshToken: 'ghr_saved', expiresInMs: 30_000 })
      ),
    });
    accessTokenEndpoint.mockReturnValueOnce(
      createJsonResponse({
        ...defaultAccessToken,
        access_token: 'ghu_new',
        expires_in: 28_800,
        refresh_token: 'ghr_new',
      })
    );

    const token = await Effect.runPromise(
      getValidGithubAccessToken({ encryptedStore })()
    );

    const saved = await readSavedTokenInfo(encryptedStore);
    const refreshRequest = parseRequestBody(
      accessTokenEndpoint.mock.calls[0][0]
    );
    expect(token).toBe('ghu_new');
    expect(refreshRequest).toMatchObject({
      grant_type: 'refresh_token',
      refresh_token: 'ghr_saved',
    });
    expect(saved).toMatchObject({
      accessToken: 'ghu_new',
      accessTokenExpiresAt: now + 28_800_000,
      refreshToken: 'ghr_new',
    });
  });

  it('fails with an auth error when GitHub refuses the refresh', async () => {
    const encryptedStore = createInMemoryEncryptedStore({
      [tokenFileName]: JSON.stringify(createTokenInfo({ expiresInMs: 30_000 })),
    });
    accessTokenEndpoint.mockReturnValueOnce(
      createJsonResponse({ error: 'bad_refresh_token' })
    );

    const failure = await Effect.runPromise(
      Effect.flip(getValidGithubAccessToken({ encryptedStore })())
    );

    expect(failure).toBeInstanceOf(SyncProviderAuthError);
  });

  it('fails with a not-found error when no token is saved', async () => {
    const encryptedStore = createInMemoryEncryptedStore();

    const failure = await Effect.runPromise(
      Effect.flip(getValidGithubAccessToken({ encryptedStore })())
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });

  it('fails with a data integrity error when the saved token is not JSON', async () => {
    const encryptedStore = createInMemoryEncryptedStore({
      [tokenFileName]: 'not json',
    });

    const failure = await Effect.runPromise(
      Effect.flip(getValidGithubAccessToken({ encryptedStore })())
    );

    expect(failure).toBeInstanceOf(DataIntegrityError);
  });
});

describe('isGithubHttpsUrl', () => {
  it.each([
    'https://github.com/alice/paper.git',
    'https://GitHub.com/alice/paper.git',
  ])('is true for %s', (url) => {
    expect(isGithubHttpsUrl(url)).toBe(true);
  });

  it.each([
    ['another host', 'https://git.example.com/alice/paper.git'],
    ['github.com without HTTPS', 'http://github.com/alice/paper.git'],
    ['github.com on another port', 'https://github.com:8443/alice/paper.git'],
    [
      'github.com with the default port written out',
      'https://github.com:443/alice/paper.git',
    ],
    ['a subdomain of github.com', 'https://pages.github.com/alice/paper.git'],
    [
      'a host that starts with github.com',
      'https://github.com.example.com/alice/paper.git',
    ],
    ['a host that ends with github.com', 'https://notgithub.com/paper.git'],
    [
      'github.com in the path of another host',
      'https://git.example.com/github.com/alice/paper.git',
    ],
    [
      'github.com as the username for another host',
      'https://github.com@git.example.com/alice/paper.git',
    ],
    [
      'github.com with a percent-encoded letter',
      'https://github.co%6D/alice/paper.git',
    ],
    ['github.com after an empty host', 'https:///github.com/alice/paper.git'],
  ])('is false for %s', (_, url) => {
    expect(isGithubHttpsUrl(url)).toBe(false);
  });
});

describe('getGithubHttpAuthorization', () => {
  it('gives the valid token as a Basic authorization', async () => {
    const encryptedStore = createInMemoryEncryptedStore({
      [tokenFileName]: JSON.stringify(
        createTokenInfo({ accessToken: 'ghu_alice', expiresInMs: 2 * 60_000 })
      ),
    });

    const authorization = await Effect.runPromise(
      getGithubHttpAuthorization({ encryptedStore })()
    );

    expect(authorization).toEqual({
      scheme: 'basic',
      username: 'oauth2',
      password: 'ghu_alice',
    });
  });

  it('fails with a not-found error when no token is saved', async () => {
    const encryptedStore = createInMemoryEncryptedStore();

    const failure = await Effect.runPromise(
      Effect.flip(getGithubHttpAuthorization({ encryptedStore })())
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });
});

describe('githubAuthUsingDeviceFlow', () => {
  const signIn = ({
    encryptedStore,
    onDeviceVerificationInfoAvailable = () => {},
  }: {
    encryptedStore: EncryptedStore;
    onDeviceVerificationInfoAvailable?: Parameters<
      ReturnType<typeof githubAuthUsingDeviceFlow>
    >[0];
  }) =>
    githubAuthUsingDeviceFlow({ encryptedStore })(
      onDeviceVerificationInfoAvailable
    );

  const runOverTime = async <A, E>(effect: Effect.Effect<A, E>) => {
    const result = Effect.runPromise(effect);
    await vi.runAllTimersAsync();
    return result;
  };

  it('passes on the code and the address to enter it at', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    const onDeviceVerificationInfoAvailable = vi.fn();
    deviceCodeEndpoint.mockReturnValueOnce(
      createJsonResponse({
        ...defaultDeviceCode,
        user_code: 'WDJB-MJHT',
        verification_uri: 'https://github.com/login/device',
      })
    );

    await runOverTime(
      signIn({ encryptedStore, onDeviceVerificationInfoAvailable })
    );

    expect(onDeviceVerificationInfoAvailable).toHaveBeenCalledWith({
      userCode: 'WDJB-MJHT',
      verificationUri: 'https://github.com/login/device',
    });
  });

  it('asks for the token with the device code, and reads the user with the new token', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    deviceCodeEndpoint.mockReturnValueOnce(
      createJsonResponse({ ...defaultDeviceCode, device_code: 'dc_alice' })
    );
    accessTokenEndpoint.mockReturnValueOnce(
      createJsonResponse({ ...defaultAccessToken, access_token: 'ghu_new' })
    );

    await runOverTime(signIn({ encryptedStore }));

    const tokenRequest = parseRequestBody(accessTokenEndpoint.mock.calls[0][0]);
    const userRequestHeaders = new Headers(
      userEndpoint.mock.calls[0][0]?.headers
    );
    expect(tokenRequest).toMatchObject({
      device_code: 'dc_alice',
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    expect(userRequestHeaders.get('Authorization')).toBe('Bearer ghu_new');
  });

  it('polls while authorization is pending, then saves the token and gives the user', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    accessTokenEndpoint
      .mockReturnValueOnce(
        createJsonResponse({ error: 'authorization_pending' })
      )
      .mockReturnValueOnce(
        createJsonResponse({ error: 'authorization_pending' })
      )
      .mockReturnValueOnce(
        createJsonResponse({ ...defaultAccessToken, access_token: 'ghu_new' })
      );
    userEndpoint.mockReturnValueOnce(
      createJsonResponse({
        login: 'alice',
        name: 'Alice',
        email: 'alice@example.com',
        avatar_url: 'https://avatars.githubusercontent.com/u/1',
      })
    );

    const signedIn = await runOverTime(signIn({ encryptedStore }));

    const saved = await readSavedTokenInfo(encryptedStore);
    expect(accessTokenEndpoint).toHaveBeenCalledTimes(3);
    expect(signedIn).toEqual({
      token: 'ghu_new',
      userInfo: {
        username: 'alice',
        name: 'Alice',
        email: 'alice@example.com',
        avatarUrl: 'https://avatars.githubusercontent.com/u/1',
      },
    });
    expect(saved.accessToken).toBe('ghu_new');
  });

  it('polls at the interval GitHub gives', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    deviceCodeEndpoint.mockReturnValueOnce(
      createJsonResponse({ ...defaultDeviceCode, interval: 7 })
    );
    accessTokenEndpoint.mockReturnValueOnce(
      createJsonResponse({ error: 'authorization_pending' })
    );

    const signedIn = Effect.runPromise(signIn({ encryptedStore }));
    await vi.advanceTimersByTimeAsync(6_999);
    expect(accessTokenEndpoint).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(accessTokenEndpoint).toHaveBeenCalledTimes(2);
    await signedIn;
  });

  it('waits 5 seconds longer between polls after GitHub asks to slow down', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    deviceCodeEndpoint.mockReturnValueOnce(
      createJsonResponse({ ...defaultDeviceCode, interval: 7 })
    );
    accessTokenEndpoint.mockReturnValueOnce(
      createJsonResponse({ error: 'slow_down' })
    );

    const signedIn = Effect.runPromise(signIn({ encryptedStore }));
    await vi.advanceTimersByTimeAsync(11_999);
    expect(accessTokenEndpoint).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(accessTokenEndpoint).toHaveBeenCalledTimes(2);
    await signedIn;
  });

  it.each(['access_denied', 'expired_token'])(
    'stops polling, fails with an auth error and saves no token on %s',
    async (error) => {
      const encryptedStore = createInMemoryEncryptedStore();
      accessTokenEndpoint.mockReturnValueOnce(createJsonResponse({ error }));

      const failure = await runOverTime(
        Effect.flip(signIn({ encryptedStore }))
      );

      const tokenSaved = await hasSavedToken(encryptedStore);
      expect(failure).toBeInstanceOf(SyncProviderAuthError);
      expect(accessTokenEndpoint).toHaveBeenCalledTimes(1);
      expect(tokenSaved).toBe(false);
    }
  );

  it('fails with an auth error once the code has expired', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    deviceCodeEndpoint.mockReturnValueOnce(
      createJsonResponse({ ...defaultDeviceCode, expires_in: 15 })
    );
    accessTokenEndpoint.mockImplementation(() =>
      createJsonResponse({ error: 'authorization_pending' })
    );

    const signedIn = Effect.runPromise(Effect.flip(signIn({ encryptedStore })));
    await vi.advanceTimersByTimeAsync(15_000);
    const failure = await signedIn;

    expect(failure).toBeInstanceOf(SyncProviderAuthError);
  });

  it('deletes the saved token when the user cannot be read', async () => {
    const encryptedStore = createInMemoryEncryptedStore();
    userEndpoint.mockReturnValueOnce(
      createJsonResponse({ message: 'Bad credentials' }, { status: 401 })
    );

    const failure = await runOverTime(Effect.flip(signIn({ encryptedStore })));

    const tokenSaved = await hasSavedToken(encryptedStore);
    expect(failure).toBeInstanceOf(SyncProviderAuthError);
    expect(tokenSaved).toBe(false);
  });
});

describe('disconnectFromGithub', () => {
  it('deletes the saved token', async () => {
    const encryptedStore = createInMemoryEncryptedStore({
      [tokenFileName]: JSON.stringify(
        createTokenInfo({ expiresInMs: 2 * 60_000 })
      ),
    });

    await Effect.runPromise(disconnectFromGithub({ encryptedStore })());

    const tokenSaved = await hasSavedToken(encryptedStore);
    expect(tokenSaved).toBe(false);
  });
});

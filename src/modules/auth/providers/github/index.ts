import type { Endpoints } from '@octokit/types';
import * as Cause from 'effect/Cause';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import * as Ref from 'effect/Ref';
import * as Schedule from 'effect/Schedule';

import { buildConfig } from '../../../../modules/config';
import { mapErrorTo } from '../../../../utils/errors';
import { GITHUB_API_ORIGIN, GITHUB_ORIGIN } from '../../constants/github';
import {
  DataIntegrityError,
  NotFoundError,
  RepositoryError,
  SyncProviderAuthError,
} from '../../errors';
import {
  type GithubDeviceFlowVerificationInfo,
  type GithubUserInfo,
  type HttpAuthorization,
} from '../../models';
import { EncryptedStore } from '../../ports/encrypted-store';

type UserResponse = Endpoints['GET /user']['response']['data'];

const DEVICE_CODE_URL = `${GITHUB_ORIGIN}/login/device/code`;
const ACCESS_TOKEN_URL = `${GITHUB_ORIGIN}/login/oauth/access_token`;
const ACCESS_TOKEN_GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code';
const USER_URL = `${GITHUB_API_ORIGIN}/user`;
// As instructed in GitHub docs:
// https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app#using-the-device-flow-to-generate-a-user-access-token
const SLOW_DOWN_INTERVAL_INCREASE_SECONDS = 5;

const ENCRYPTED_GITHUB_TOKEN_INFO_FILENAME = 'github-auth.bin';
const ACCESS_TOKEN_REFRESH_BUFFER_MS = 60_000; // 1 minute

type RequestDeviceCodeGithubApiResponse = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
};

type RequestDeviceCodeResponse = {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
};

type RequestAccessTokenInput = RequestDeviceCodeResponse;

type RequestAccessTokenGithubApiSuccessResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_token_expires_in: number;
  scope: string;
  token_type: string;
};

type RequestAccessTokenGithubApiErrorResponse = {
  error:
    'authorization_pending' | 'slow_down' | 'expired_token' | 'access_denied';
};

type RequestAccessTokenGithubApiResponse =
  | RequestAccessTokenGithubApiSuccessResponse
  | RequestAccessTokenGithubApiErrorResponse;

export type GithubAccessTokenInfo = {
  accessToken: string;
  accessTokenExpiresAt: number; // epoch ms
  refreshToken: string;
  refreshTokenExpiresAt: number; // epoch ms
  scope: string;
  tokenType: string;
};

export type GithubAuthUsingDeviceFlowDeps = {
  encryptedStore: EncryptedStore;
};

export type DisconnectFromGithubDeps = {
  encryptedStore: EncryptedStore;
};

export type GithubDeviceFlowResponse = {
  token: string;
  userInfo: GithubUserInfo;
};

export const requestDeviceCode = (): Effect.Effect<
  RequestDeviceCodeResponse,
  SyncProviderAuthError,
  never
> =>
  pipe(
    Effect.tryPromise({
      try: async () => {
        const response = await fetch(DEVICE_CODE_URL, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: buildConfig.githubAppClientId,
          }),
        });

        if (!response.ok) {
          throw new Error(
            `Failed to request device code: ${response.statusText}`
          );
        }

        return (await response.json()) as RequestDeviceCodeGithubApiResponse;
      },
      catch: mapErrorTo(
        SyncProviderAuthError,
        'Error in getting the current branch'
      ),
    }),
    Effect.map(
      ({ device_code, user_code, verification_uri, expires_in, interval }) => ({
        deviceCode: device_code,
        userCode: user_code,
        verificationUri: verification_uri,
        expiresIn: expires_in,
        interval,
      })
    )
  );

const GithubAuthorizationPendingErrorTag = 'GithubAuthorizationPendingError';
class GithubAuthorizationPendingError extends Cause.YieldableError {
  readonly _tag = GithubAuthorizationPendingErrorTag;
}

const GithubAuthorizationSlowDownErrorTag = 'GithubAuthorizationSlowDownError';
class GithubAuthorizationSlowDownError extends Cause.YieldableError {
  readonly _tag = GithubAuthorizationSlowDownErrorTag;
}

type RequestAccessTokenError =
  | GithubAuthorizationPendingError
  | GithubAuthorizationSlowDownError
  | SyncProviderAuthError;

const githubApiResponseToTokenInfo = (
  input: RequestAccessTokenGithubApiSuccessResponse
): GithubAccessTokenInfo => ({
  accessToken: input.access_token,
  accessTokenExpiresAt: Date.now() + input.expires_in * 1000,
  refreshToken: input.refresh_token,
  refreshTokenExpiresAt: Date.now() + input.refresh_token_expires_in * 1000,
  scope: input.scope,
  tokenType: input.token_type,
});

const requestAccessToken = (
  input: RequestAccessTokenInput
): Effect.Effect<GithubAccessTokenInfo, RequestAccessTokenError, never> =>
  pipe(
    Effect.tryPromise({
      try: async () => {
        const response = await fetch(ACCESS_TOKEN_URL, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: buildConfig.githubAppClientId,
            device_code: input.deviceCode,
            grant_type: ACCESS_TOKEN_GRANT_TYPE,
          }),
        });

        return (await response.json()) as RequestAccessTokenGithubApiResponse;
      },
      catch: mapErrorTo(
        SyncProviderAuthError,
        'Error polling for access token'
      ),
    }),
    Effect.flatMap(
      (
        githubApiResponse
      ): Effect.Effect<
        GithubAccessTokenInfo,
        RequestAccessTokenError,
        never
      > => {
        if ('access_token' in githubApiResponse) {
          const tokenInfo = githubApiResponseToTokenInfo(githubApiResponse);
          return Effect.succeed(tokenInfo);
        } else if (githubApiResponse.error === 'authorization_pending') {
          return Effect.fail(
            new GithubAuthorizationPendingError(
              `Token request failed: ${githubApiResponse.error}`
            )
          );
        } else if (githubApiResponse.error === 'slow_down') {
          return Effect.fail(
            new GithubAuthorizationSlowDownError(
              `Token request failed: ${githubApiResponse.error}`
            )
          );
        } else {
          return Effect.fail(
            new SyncProviderAuthError(
              `Token request failed: ${githubApiResponse.error}`
            )
          );
        }
      }
    )
  );

const tokenRequestPollingScheduleEffect = ({
  initialIntervalSeconds,
  expiresInSeconds,
}: {
  initialIntervalSeconds: number;
  expiresInSeconds: number;
}): Effect.Effect<
  Schedule.Schedule<Duration.Duration, RequestAccessTokenError, never>,
  never,
  never
> =>
  pipe(
    Ref.make(initialIntervalSeconds),
    Effect.map((intervalRef) =>
      pipe(
        // Timeout schedule - outputs elapsed Duration.
        // The output type (Duration) doesn't change in the next steps of the pipeline.
        pipe(
          Schedule.elapsed,
          Schedule.whileOutput((elapsed) =>
            Duration.lessThan(elapsed, Duration.seconds(expiresInSeconds))
          )
        ),
        // Only retry on specific errors
        Schedule.whileInput(
          (error: RequestAccessTokenError) =>
            error._tag === GithubAuthorizationPendingErrorTag ||
            error._tag === GithubAuthorizationSlowDownErrorTag
        ),
        // Update the Ref when we see slow_down
        Schedule.tapInput((error: RequestAccessTokenError) =>
          error._tag === GithubAuthorizationSlowDownErrorTag
            ? Ref.update(
                intervalRef,
                (n) => n + SLOW_DOWN_INTERVAL_INCREASE_SECONDS
              )
            : Effect.void
        ),
        // Set delay based on current Ref value
        Schedule.modifyDelayEffect(() =>
          pipe(
            Ref.get(intervalRef),
            Effect.map((interval) => Duration.seconds(interval))
          )
        )
      )
    )
  );

const pollForToken = (
  input: RequestAccessTokenInput
): Effect.Effect<GithubAccessTokenInfo, SyncProviderAuthError, never> =>
  pipe(
    tokenRequestPollingScheduleEffect({
      initialIntervalSeconds: input.interval,
      expiresInSeconds: input.expiresIn,
    }),
    Effect.flatMap((schedule) =>
      pipe(requestAccessToken(input), Effect.retry(schedule))
    ),
    Effect.catchAll((err) =>
      Effect.fail(new SyncProviderAuthError(err.message))
    )
  );

const getAuthenticatedUser = (
  token: string
): Effect.Effect<GithubUserInfo, SyncProviderAuthError, never> =>
  pipe(
    Effect.tryPromise({
      try: async () => {
        const response = await fetch(USER_URL, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
          },
        });

        if (!response.ok) {
          throw new Error(`Failed to get user: ${response.statusText}`);
        }

        return (await response.json()) as UserResponse;
      },
      catch: mapErrorTo(
        SyncProviderAuthError,
        'Error getting authenticated user'
      ),
    }),
    Effect.map((user) => ({
      username: user.login,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatar_url,
    }))
  );

export const githubAuthUsingDeviceFlow =
  ({ encryptedStore }: GithubAuthUsingDeviceFlowDeps) =>
  (
    onDeviceVerificationInfoAvailable: (
      verificationInfo: GithubDeviceFlowVerificationInfo
    ) => void
  ): Effect.Effect<
    GithubDeviceFlowResponse,
    SyncProviderAuthError | RepositoryError,
    never
  > =>
    pipe(
      requestDeviceCode(),
      Effect.tap(({ userCode, verificationUri }) =>
        Effect.sync(() => {
          // Callback to the caller so that we can display verification info (code)
          // to the user and prompt them to fill it in their browser.
          onDeviceVerificationInfoAvailable({ userCode, verificationUri });
        })
      ),
      Effect.flatMap((deviceCodeResponse) => pollForToken(deviceCodeResponse)),
      Effect.tap((tokenInfo) =>
        encryptedStore.encryptAndSaveToFile({
          fileName: ENCRYPTED_GITHUB_TOKEN_INFO_FILENAME,
          content: JSON.stringify(tokenInfo),
        })
      ),
      Effect.flatMap(({ accessToken: token }) =>
        pipe(
          getAuthenticatedUser(token),
          Effect.map((userInfo) => ({
            token,
            userInfo,
          })),
          // In the case of an error we must delete the token info file created in a previous pipeline step.
          Effect.tapError(() =>
            encryptedStore.deleteEncryptedFile({
              fileName: ENCRYPTED_GITHUB_TOKEN_INFO_FILENAME,
            })
          )
        )
      )
    );

export const disconnectFromGithub =
  ({ encryptedStore }: DisconnectFromGithubDeps) =>
  (): Effect.Effect<void, RepositoryError, never> =>
    encryptedStore.deleteEncryptedFile({
      fileName: ENCRYPTED_GITHUB_TOKEN_INFO_FILENAME,
    });

type GetValidGithubAccessTokenDeps = {
  encryptedStore: EncryptedStore;
};

const refreshGithubToken: (
  refreshToken: string
) => Effect.Effect<GithubAccessTokenInfo, SyncProviderAuthError, never> = (
  refreshToken
) =>
  pipe(
    Effect.tryPromise({
      try: async () => {
        const response = await fetch(ACCESS_TOKEN_URL, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: buildConfig.githubAppClientId,
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
          }),
        });

        return (await response.json()) as RequestAccessTokenGithubApiResponse;
      },
      catch: mapErrorTo(
        SyncProviderAuthError,
        'Error polling for access token'
      ),
    }),
    Effect.flatMap((githubApiResponse) => {
      if ('access_token' in githubApiResponse) {
        const tokenInfo = githubApiResponseToTokenInfo(githubApiResponse);
        return Effect.succeed(tokenInfo);
      } else {
        return Effect.fail(
          new SyncProviderAuthError(
            `Token request failed: ${githubApiResponse.error}`
          )
        );
      }
    })
  );

// This function can be used before any request to the GitHub API.
export const getValidGithubAccessToken =
  ({ encryptedStore }: GetValidGithubAccessTokenDeps) =>
  (): Effect.Effect<
    string,
    | SyncProviderAuthError
    | DataIntegrityError
    | RepositoryError
    | NotFoundError,
    never
  > =>
    pipe(
      encryptedStore.readFromFileAndDecrypt({
        fileName: ENCRYPTED_GITHUB_TOKEN_INFO_FILENAME,
      }),
      Effect.flatMap((tokenInfoStr) =>
        Effect.try({
          try: () => JSON.parse(tokenInfoStr) as GithubAccessTokenInfo,
          catch: mapErrorTo(
            DataIntegrityError,
            'Could not parse GitHub token info from disk.'
          ),
        })
      ),
      Effect.flatMap((tokenInfo) =>
        Date.now() <
        tokenInfo.accessTokenExpiresAt - ACCESS_TOKEN_REFRESH_BUFFER_MS
          ? Effect.succeed(tokenInfo)
          : refreshGithubToken(tokenInfo.refreshToken)
      ),
      Effect.tap((tokenInfo) =>
        encryptedStore.encryptAndSaveToFile({
          fileName: ENCRYPTED_GITHUB_TOKEN_INFO_FILENAME,
          content: JSON.stringify(tokenInfo),
        })
      ),
      Effect.map(({ accessToken }) => accessToken)
    );

export const isGithubHttpsUrl = (url: string): boolean =>
  url.toLowerCase().startsWith(`${GITHUB_ORIGIN}/`);

type GetGithubHttpAuthorizationDeps = {
  encryptedStore: EncryptedStore;
};

export const getGithubHttpAuthorization =
  ({ encryptedStore }: GetGithubHttpAuthorizationDeps) =>
  (): Effect.Effect<
    HttpAuthorization,
    | SyncProviderAuthError
    | DataIntegrityError
    | RepositoryError
    | NotFoundError,
    never
  > =>
    pipe(
      getValidGithubAccessToken({ encryptedStore })(),
      Effect.map((token) => ({
        scheme: 'basic',
        username: 'oauth2', // arbitrary / doesn't matter for token auth
        password: token,
      }))
    );

import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import git from 'isomorphic-git';

import { mapErrorTo } from '../../../../../utils/errors';
import { type FindHttpAuthorization } from '../../../../auth';
import {
  NotFoundError,
  RepositoryError,
  SyncProviderArtifactNotFoundError,
  SyncProviderAuthenticationError,
  SyncProviderAuthorizationError,
  UnsupportedRemoteProtocolError,
  VersionControlNotFoundErrorTag,
  VersionControlValidationErrorTag,
} from '../../errors';
import {
  getRemoteProtocol,
  parseSshUrlEffect,
  remoteProtocols,
  removeCredentialsFromRemoteUrl,
} from '../../models';
import { findSyncProviderHttpsUrl } from '../../sync-providers';
import { isoGitAuthCallback, NO_CORS_PROXY } from '../auth';
import { IsoGitDeps } from '../types';

type ValidateRemoteConnectivityAndAuthArgs = Pick<IsoGitDeps, 'isoGitHttp'> & {
  url: string;
  findHttpAuthorization: FindHttpAuthorization;
};

const validateRemoteConnectivityAndAuth = ({
  isoGitHttp,
  url,
  findHttpAuthorization,
}: ValidateRemoteConnectivityAndAuthArgs): Effect.Effect<
  void,
  RepositoryError,
  never
> =>
  Effect.tryPromise({
    try: () =>
      git.getRemoteInfo({
        http: isoGitHttp,
        url,
        onAuth: isoGitAuthCallback(findHttpAuthorization),
      }),
    catch: mapErrorTo(
      RepositoryError,
      `Error in validate remote connectivity for ${url}`
    ),
  });

type AddRemoteArgs = Omit<IsoGitDeps, 'isoGitHttp'> & {
  name: string;
  url: string;
};

const addRemote = ({
  isoGitFs,
  dir,
  name,
  url,
}: AddRemoteArgs): Effect.Effect<void, RepositoryError, never> =>
  Effect.tryPromise({
    try: () =>
      git.addRemote({
        fs: isoGitFs,
        dir,
        remote: name,
        url,
      }),
    catch: mapErrorTo(RepositoryError, 'Error in adding remote to git repo'),
  });

export type ValidateAndAddRemoteArgs = ValidateRemoteConnectivityAndAuthArgs &
  AddRemoteArgs;

export const validateAndAddRemote = ({
  isoGitFs,
  isoGitHttp,
  dir,
  name,
  url,
  findHttpAuthorization,
}: ValidateAndAddRemoteArgs): Effect.Effect<void, RepositoryError, never> =>
  pipe(
    validateRemoteConnectivityAndAuth({
      isoGitHttp,
      url,
      findHttpAuthorization,
    }),
    Effect.flatMap(() =>
      addRemote({
        isoGitFs,
        dir,
        name,
        url,
      })
    )
  );

type FindRemoteUrlArgs = Omit<IsoGitDeps, 'isoGitHttp'> & {
  remoteName: string;
};

const findPullUrl = ({
  isoGitFs,
  dir,
  remoteName,
}: FindRemoteUrlArgs): Effect.Effect<string, RepositoryError, never> =>
  pipe(
    findRemoteByName({ isoGitFs, dir, name: remoteName }),
    Effect.map(({ url }) => url),
    Effect.catchTag(VersionControlNotFoundErrorTag, (err) =>
      Effect.fail(new RepositoryError(err.message))
    )
  );

const findPushUrl = ({
  isoGitFs,
  dir,
  remoteName,
}: FindRemoteUrlArgs): Effect.Effect<string, RepositoryError, never> =>
  pipe(
    Effect.tryPromise({
      try: () =>
        git.getConfig({
          fs: isoGitFs,
          dir,
          // Git lets a remote have a separate URL for pushing.
          path: `remote.${remoteName}.pushurl`,
        }),
      catch: mapErrorTo(
        RepositoryError,
        'Error in getting the push URL of the git remote'
      ),
    }),
    Effect.flatMap((pushUrl) =>
      pushUrl
        ? Effect.succeed(String(pushUrl))
        : // Fall back to the pull URL when the push one is not defined.
          findPullUrl({ isoGitFs, dir, remoteName })
    )
  );

const convertSshToHttpsUrl = (
  sshUrl: string
): Effect.Effect<
  string,
  RepositoryError | UnsupportedRemoteProtocolError,
  never
> =>
  pipe(
    parseSshUrlEffect(sshUrl),
    Effect.flatMap(findSyncProviderHttpsUrl),
    Effect.catchTags({
      [VersionControlValidationErrorTag]: (err) =>
        Effect.fail(new RepositoryError(err.message)),
      [VersionControlNotFoundErrorTag]: () =>
        Effect.fail(
          new UnsupportedRemoteProtocolError(
            'No sync provider supports the SSH remote',
            { protocol: remoteProtocols.SSH }
          )
        ),
    })
  );

const toIsoGitUrl = (
  remoteUrl: string
): Effect.Effect<
  string,
  RepositoryError | UnsupportedRemoteProtocolError,
  never
> => {
  const protocol = getRemoteProtocol(remoteUrl);

  switch (protocol) {
    case remoteProtocols.HTTP:
    case remoteProtocols.HTTPS:
      return Effect.succeed(remoteUrl);
    case remoteProtocols.SSH:
      // isomorphic-git has no SSH support.
      return convertSshToHttpsUrl(remoteUrl);
    case remoteProtocols.FILE:
    case remoteProtocols.OTHER:
      return Effect.fail(
        new UnsupportedRemoteProtocolError(
          'The protocol of the remote is not supported',
          { protocol }
        )
      );
  }
};

const mapRemoteOperationError =
  ({
    remoteUrl,
    fallbackMessage,
  }: {
    remoteUrl: string;
    fallbackMessage: string;
  }) =>
  (
    error: unknown
  ):
    | RepositoryError
    | SyncProviderAuthenticationError
    | SyncProviderAuthorizationError
    | SyncProviderArtifactNotFoundError => {
    if (error instanceof git.Errors.HttpError) {
      const url = removeCredentialsFromRemoteUrl(remoteUrl);

      switch (error.data.statusCode) {
        case 401:
          return new SyncProviderAuthenticationError(error.message, { url });
        case 403:
          return new SyncProviderAuthorizationError(error.message, {
            url,
            reason: error.data.response?.trim() || null,
          });
        case 404:
          return new SyncProviderArtifactNotFoundError(error.message, {
            url,
          });
      }
    }

    return mapErrorTo(RepositoryError, fallbackMessage)(error);
  };

export type PushToRemoteArgs = IsoGitDeps & {
  remoteName: string;
  findHttpAuthorization: FindHttpAuthorization;
};

export const pushToRemote = ({
  isoGitFs,
  isoGitHttp,
  dir,
  remoteName,
  findHttpAuthorization,
}: PushToRemoteArgs): Effect.Effect<
  void,
  | RepositoryError
  | UnsupportedRemoteProtocolError
  | SyncProviderAuthenticationError
  | SyncProviderAuthorizationError
  | SyncProviderArtifactNotFoundError,
  never
> =>
  pipe(
    findPushUrl({ isoGitFs, dir, remoteName }),
    Effect.flatMap(toIsoGitUrl),
    Effect.flatMap((url) =>
      Effect.tryPromise({
        try: () =>
          git.push({
            fs: isoGitFs,
            http: isoGitHttp,
            dir,
            remote: remoteName,
            url,
            corsProxy: NO_CORS_PROXY,
            onAuth: isoGitAuthCallback(findHttpAuthorization),
          }),
        catch: mapRemoteOperationError({
          remoteUrl: url,
          fallbackMessage: 'Error in pushing to remote git repo',
        }),
      })
    )
  );

export type PullFromRemoteArgs = IsoGitDeps & {
  remoteName: string;
  findHttpAuthorization: FindHttpAuthorization;
};

export const pullFromRemote = ({
  isoGitFs,
  isoGitHttp,
  dir,
  remoteName,
  findHttpAuthorization,
}: PullFromRemoteArgs): Effect.Effect<
  void,
  | RepositoryError
  | UnsupportedRemoteProtocolError
  | SyncProviderAuthenticationError
  | SyncProviderAuthorizationError
  | SyncProviderArtifactNotFoundError,
  never
> =>
  pipe(
    findPullUrl({ isoGitFs, dir, remoteName }),
    Effect.flatMap(toIsoGitUrl),
    Effect.flatMap((url) =>
      Effect.tryPromise({
        try: () =>
          git.fastForward({
            fs: isoGitFs,
            http: isoGitHttp,
            dir,
            remote: remoteName,
            url,
            corsProxy: NO_CORS_PROXY,
            onAuth: isoGitAuthCallback(findHttpAuthorization),
          }),
        catch: mapRemoteOperationError({
          remoteUrl: url,
          fallbackMessage: 'Error in pulling from remote git repo',
        }),
      })
    )
  );

type ListRemotesArgs = Omit<IsoGitDeps, 'isoGitHttp'>;

type RemoteInfo = { remote: string; url: string };

export const listRemotes = ({
  isoGitFs,
  dir,
}: ListRemotesArgs): Effect.Effect<RemoteInfo[], RepositoryError, never> =>
  Effect.tryPromise({
    try: () =>
      git.listRemotes({
        fs: isoGitFs,
        dir,
      }),
    catch: mapErrorTo(RepositoryError, 'Error in listing git remotes'),
  });

type FindRemoteByNameValidatingConnectivityAndAuthArgs = Omit<
  IsoGitDeps,
  'isoGitHttp'
> & {
  name: string;
};

export const findRemoteByName = ({
  isoGitFs,
  dir,
  name,
}: FindRemoteByNameValidatingConnectivityAndAuthArgs): Effect.Effect<
  RemoteInfo,
  NotFoundError | RepositoryError,
  never
> =>
  pipe(
    listRemotes({ isoGitFs, dir }),
    Effect.flatMap((remotes) => {
      const remote = remotes.find((r) => r.remote === name);

      return remote
        ? Effect.succeed(remote)
        : Effect.fail(new NotFoundError(`Remote with name ${name} not found`));
    })
  );

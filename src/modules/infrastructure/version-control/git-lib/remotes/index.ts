import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import git from 'isomorphic-git';

import { mapErrorTo } from '../../../../../utils/errors';
import { type FindHttpAuthorization } from '../../../../auth';
import { NotFoundError, RepositoryError } from '../../errors';
import { authCallback, NO_CORS_PROXY } from '../auth';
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
        onAuth: authCallback(findHttpAuthorization),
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

export type PushToRemoteArgs = IsoGitDeps & {
  remote: string;
  findHttpAuthorization: FindHttpAuthorization;
};

export const pushToRemote = ({
  isoGitFs,
  isoGitHttp,
  dir,
  remote,
  findHttpAuthorization,
}: PushToRemoteArgs): Effect.Effect<void, RepositoryError, never> =>
  Effect.tryPromise({
    try: () =>
      git.push({
        fs: isoGitFs,
        http: isoGitHttp,
        dir,
        remote,
        corsProxy: NO_CORS_PROXY,
        onAuth: authCallback(findHttpAuthorization),
      }),
    catch: mapErrorTo(RepositoryError, 'Error in pushing to remote git repo'),
  });

export type PullFromRemoteArgs = IsoGitDeps & {
  remote: string;
  findHttpAuthorization: FindHttpAuthorization;
};

export const pullFromRemote = ({
  isoGitFs,
  isoGitHttp,
  dir,
  remote,
  findHttpAuthorization,
}: PullFromRemoteArgs): Effect.Effect<void, RepositoryError, never> =>
  Effect.tryPromise({
    try: () =>
      git.fastForward({
        fs: isoGitFs,
        http: isoGitHttp,
        dir,
        remote,
        corsProxy: NO_CORS_PROXY,
        onAuth: authCallback(findHttpAuthorization),
      }),
    catch: mapErrorTo(RepositoryError, 'Error in pulling from remote git repo'),
  });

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

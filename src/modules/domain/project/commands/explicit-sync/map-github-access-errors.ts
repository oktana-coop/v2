import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import { isGithubHttpsUrl } from '../../../../../modules/auth';
import {
  githubAppInstallations,
  type GithubRepositoryAccess,
  type SyncProviderAuthorizationError,
  type SyncProviderError,
  VersionControlSyncProviderAuthorizationErrorTag,
} from '../../../../../modules/infrastructure/version-control';
import { type EffectErrorType } from '../../../../../utils/effect';
import {
  GithubAppNotInstalledError,
  type RemoteProjectNotFoundError,
  RemoteProjectNotFoundErrorTag,
} from '../../errors';
import { type ProjectStore } from '../../ports';

export type MapGithubAccessErrorsDeps = {
  getGithubRepositoryAccess: (
    remoteUrl: string
  ) => Effect.Effect<GithubRepositoryAccess, SyncProviderError, never>;
};

type RemoteOperation = ReturnType<
  ProjectStore['pushToRemoteProject' | 'pullFromRemoteProject']
>;

const isGithubAppMissing = ({
  appInstallation,
}: GithubRepositoryAccess): boolean =>
  appInstallation === githubAppInstallations.NOT_INSTALLED;

export const mapGithubAccessErrors =
  ({ getGithubRepositoryAccess }: MapGithubAccessErrorsDeps) =>
  (
    remoteOperation: RemoteOperation
  ): Effect.Effect<
    void,
    EffectErrorType<RemoteOperation> | GithubAppNotInstalledError,
    never
  > => {
    const mapAccessError = (
      error: SyncProviderAuthorizationError | RemoteProjectNotFoundError
    ) =>
      isGithubHttpsUrl(error.data.url)
        ? pipe(
            getGithubRepositoryAccess(error.data.url),
            Effect.map(isGithubAppMissing),
            Effect.orElseSucceed(() => false),
            Effect.flatMap((isAppMissing) =>
              Effect.fail(
                isAppMissing
                  ? new GithubAppNotInstalledError(
                      'The GitHub App is not installed on the repository'
                    )
                  : error
              )
            )
          )
        : Effect.fail(error);

    return pipe(
      remoteOperation,
      Effect.catchTags({
        [VersionControlSyncProviderAuthorizationErrorTag]: mapAccessError,
        [RemoteProjectNotFoundErrorTag]: mapAccessError,
      })
    );
  };

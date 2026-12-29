import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import {
  githubAppInstallations,
  type GithubRepositoryAccess,
  githubUserPermissions,
  SyncProviderError,
} from '../../../../../modules/infrastructure/version-control';
import { mapErrorTo } from '../../../../../utils/errors';

export const getGithubRepositoryAccess = (
  remoteUrl: string
): Effect.Effect<GithubRepositoryAccess, SyncProviderError, never> =>
  pipe(
    Effect.tryPromise({
      try: () =>
        window.versionControlSyncProvidersAPI.getGithubRepositoryAccess(
          remoteUrl
        ),
      catch: mapErrorTo(
        SyncProviderError,
        'Could not get the access to the GitHub repository'
      ),
    }),
    Effect.tapError((err) => Effect.sync(() => console.error(err)))
  );

export type RepositoryReadOnlyAccessDetails = {
  label: string;
  problem: string;
  resolution: string;
};

const noWriteAccess: RepositoryReadOnlyAccessDetails = {
  label: 'Read-only',
  problem: "You don't have write access to this repository",
  resolution: "The repository's owner or an admin can give you write access.",
};

const appNotInstalled: RepositoryReadOnlyAccessDetails = {
  label: 'v2 GitHub App not installed',
  problem: "The v2 Editor GitHub App isn't installed on this repository",
  resolution:
    "The repository's owner has to install the app, or an admin if the organization allows it.",
};

export const getRepositoryReadOnlyAccessDetails = ({
  userPermission,
  appInstallation,
}: GithubRepositoryAccess): RepositoryReadOnlyAccessDetails | null => {
  if (userPermission === githubUserPermissions.READ) {
    return noWriteAccess;
  }

  if (appInstallation === githubAppInstallations.NOT_INSTALLED) {
    return appNotInstalled;
  }

  return null;
};

export const isGithubAppNotInstalled = ({
  appInstallation,
}: GithubRepositoryAccess): boolean =>
  appInstallation === githubAppInstallations.NOT_INSTALLED;

import type { Endpoints } from '@octokit/types';
import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import type { ValueOf } from 'type-fest';

import { equalsIgnoringCase } from '../../../../../utils/string';
import {
  NotFoundError,
  SyncProviderError,
  type ValidationError,
  VersionControlNotFoundErrorTag,
} from '../../errors';
import { getFromGithubApi, getItemsFromAllPages } from './api';
import {
  buildGithubRepositoryId,
  parseGithubHttpsUrlEffect,
} from './github-repository-id';

type UserResponse = Endpoints['GET /user']['response']['data'];
type RepositoryResponse =
  Endpoints['GET /repos/{owner}/{repo}']['response']['data'];
type InstallationsResponse =
  Endpoints['GET /user/installations']['response']['data'];
type InstallationRepositoriesResponse =
  Endpoints['GET /user/installations/{installation_id}/repositories']['response']['data'];

export const githubUserPermissions = {
  WRITE: 'WRITE',
  READ: 'READ',
  UNKNOWN: 'UNKNOWN',
} as const;

export type GithubUserPermission = ValueOf<typeof githubUserPermissions>;

export const githubAppInstallations = {
  INSTALLED: 'INSTALLED',
  NOT_INSTALLED: 'NOT_INSTALLED',
  UNKNOWN: 'UNKNOWN',
} as const;

export type GithubAppInstallation = ValueOf<typeof githubAppInstallations>;

export type GithubRepositoryAccess = {
  userPermission: GithubUserPermission;
  appInstallation: GithubAppInstallation;
};

const getUserPermission = ({
  permissions,
}: RepositoryResponse): GithubUserPermission => {
  if (!permissions) {
    return githubUserPermissions.UNKNOWN;
  }

  return permissions.push
    ? githubUserPermissions.WRITE
    : githubUserPermissions.READ;
};

const findAppInstallation = ({
  accessToken,
  repository,
}: {
  accessToken: string;
  repository: RepositoryResponse;
}): Effect.Effect<GithubAppInstallation, SyncProviderError, never> =>
  pipe(
    getItemsFromAllPages({
      path: '/user/installations',
      accessToken,
      extractItemsFromPage: ({ installations }: InstallationsResponse) =>
        installations,
    }),
    Effect.map((installations) =>
      installations.filter(({ account }) => account?.id === repository.owner.id)
    ),
    Effect.flatMap(
      Effect.forEach(({ id }) =>
        getItemsFromAllPages({
          path: `/user/installations/${id}/repositories`,
          accessToken,
          extractItemsFromPage: ({
            repositories,
          }: InstallationRepositoriesResponse) => repositories,
        })
      )
    ),
    Effect.map((repositories) =>
      repositories.flat().some(({ id }) => id === repository.id)
        ? githubAppInstallations.INSTALLED
        : githubAppInstallations.NOT_INSTALLED
    )
  );

const getAccessFromRepository = ({
  accessToken,
  repository,
}: {
  accessToken: string;
  repository: RepositoryResponse;
}): Effect.Effect<GithubRepositoryAccess, SyncProviderError, never> => {
  const userPermission = getUserPermission(repository);

  // GitHub lists an installation's repositories only when the user has a role
  // on them, so a missing one says nothing about the app for other users.
  return userPermission === githubUserPermissions.WRITE
    ? pipe(
        findAppInstallation({ accessToken, repository }),
        Effect.map((appInstallation) => ({ userPermission, appInstallation }))
      )
    : Effect.succeed({
        userPermission,
        appInstallation: githubAppInstallations.UNKNOWN,
      });
};

// GitHub usernames are case-insensitive.
const isSameUsername = equalsIgnoringCase;

// GitHub hides private repositories that the app isn't installed on.
const inferAccessFromOwner = ({
  accessToken,
  owner,
}: {
  accessToken: string;
  owner: string;
}): Effect.Effect<
  GithubRepositoryAccess,
  SyncProviderError | NotFoundError,
  never
> =>
  pipe(
    getFromGithubApi<UserResponse>({ path: '/user', accessToken }),
    Effect.map(({ login: username }) =>
      isSameUsername(username, owner)
        ? {
            userPermission: githubUserPermissions.WRITE,
            appInstallation: githubAppInstallations.NOT_INSTALLED,
          }
        : {
            userPermission: githubUserPermissions.UNKNOWN,
            appInstallation: githubAppInstallations.UNKNOWN,
          }
    )
  );

export const getGithubRepositoryAccess = ({
  accessToken,
  remoteUrl,
}: {
  accessToken: string;
  remoteUrl: string;
}): Effect.Effect<
  GithubRepositoryAccess,
  SyncProviderError | NotFoundError | ValidationError,
  never
> =>
  pipe(
    parseGithubHttpsUrlEffect(remoteUrl),
    Effect.flatMap((decomposedRepositoryId) =>
      pipe(
        getFromGithubApi<RepositoryResponse>({
          path: `/repos/${buildGithubRepositoryId(decomposedRepositoryId)}`,
          accessToken,
        }),
        Effect.flatMap((repository) =>
          getAccessFromRepository({ accessToken, repository })
        ),
        Effect.catchTag(VersionControlNotFoundErrorTag, () =>
          inferAccessFromOwner({
            accessToken,
            owner: decomposedRepositoryId.owner,
          })
        )
      )
    )
  );

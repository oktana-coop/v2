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

type RepositoryWithPermissions = {
  id: number;
  owner: { id: number };
  permissions?: { push: boolean };
};

const getUserPermission = ({
  permissions,
}: RepositoryWithPermissions): GithubUserPermission => {
  if (!permissions) {
    return githubUserPermissions.UNKNOWN;
  }

  return permissions.push
    ? githubUserPermissions.WRITE
    : githubUserPermissions.READ;
};

const userHasWritePermission = (
  repository: RepositoryWithPermissions
): boolean => getUserPermission(repository) === githubUserPermissions.WRITE;

const getIdsOfRepositoriesWithApp = ({
  accessToken,
  installedOnAccountIds,
}: {
  accessToken: string;
  installedOnAccountIds: number[];
}): Effect.Effect<number[], SyncProviderError, never> => {
  if (installedOnAccountIds.length === 0) {
    return Effect.succeed([]);
  }

  return pipe(
    getItemsFromAllPages({
      path: '/user/installations',
      accessToken,
      extractItemsFromPage: ({ installations }: InstallationsResponse) =>
        installations,
    }),
    Effect.map((installations) =>
      installations.filter(
        ({ account }) =>
          account !== null && installedOnAccountIds.includes(account.id)
      )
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
    Effect.map((repositories) => repositories.flat().map(({ id }) => id))
  );
};

const getAccessFromUserPermissionAlone = (
  repository: RepositoryWithPermissions
): GithubRepositoryAccess => ({
  userPermission: getUserPermission(repository),
  appInstallation: githubAppInstallations.UNKNOWN,
});

const getAccess = ({
  repository,
  idsOfRepositoriesWithApp,
}: {
  repository: RepositoryWithPermissions;
  idsOfRepositoriesWithApp: number[];
}): GithubRepositoryAccess => {
  // GitHub lists an installation's repositories only when the user has a role
  // on them, so a missing one says nothing about the app for other users.
  if (!userHasWritePermission(repository)) {
    return getAccessFromUserPermissionAlone(repository);
  }

  return {
    userPermission: githubUserPermissions.WRITE,
    appInstallation: idsOfRepositoriesWithApp.includes(repository.id)
      ? githubAppInstallations.INSTALLED
      : githubAppInstallations.NOT_INSTALLED,
  };
};

type WithAccess<Repository> = Repository & { access: GithubRepositoryAccess };

export const addAccessToGithubRepositories = <
  Repository extends RepositoryWithPermissions,
>({
  accessToken,
  repositories,
}: {
  accessToken: string;
  repositories: Repository[];
}): Effect.Effect<WithAccess<Repository>[], never, never> => {
  const writableRepositoriesOwnerIds = repositories
    .filter(userHasWritePermission)
    .map(({ owner }) => owner.id);

  const addAccess = (
    getAccessToRepository: (repository: Repository) => GithubRepositoryAccess
  ) =>
    repositories.map((repository) => ({
      ...repository,
      access: getAccessToRepository(repository),
    }));

  return pipe(
    getIdsOfRepositoriesWithApp({
      accessToken,
      installedOnAccountIds: writableRepositoriesOwnerIds,
    }),
    Effect.map((idsOfRepositoriesWithApp) =>
      addAccess((repository) =>
        getAccess({ repository, idsOfRepositoriesWithApp })
      )
    ),
    Effect.orElseSucceed(() => addAccess(getAccessFromUserPermissionAlone))
  );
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
          addAccessToGithubRepositories({
            accessToken,
            repositories: [repository],
          })
        ),
        Effect.map(([{ access }]) => access),
        Effect.catchTag(VersionControlNotFoundErrorTag, () =>
          inferAccessFromOwner({
            accessToken,
            owner: decomposedRepositoryId.owner,
          })
        )
      )
    )
  );

import type { Endpoints } from '@octokit/types';
import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import {
  SyncProviderError,
  VersionControlNotFoundErrorTag,
} from '../../errors';
import { type Branch } from '../../models';
import { getFromGithubApi } from './api';
import {
  addAccessToGithubRepositories,
  type GithubRepositoryAccess,
} from './repository-access';

type GetRepositoriesResponse = Endpoints['GET /user/repos']['response']['data'];

export type GithubRepositoryInfo = {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: Branch;
  cloneUrl: string;
  sshUrl: string;
  access: GithubRepositoryAccess;
};

export const getGithubUserRepositories = (
  accessToken: string
): Effect.Effect<GithubRepositoryInfo[], SyncProviderError, never> =>
  pipe(
    getFromGithubApi<GetRepositoriesResponse>({
      path: '/user/repos',
      queryParameters: { sort: 'updated', per_page: '100' },
      accessToken,
    }),
    Effect.catchTag(VersionControlNotFoundErrorTag, (err) =>
      Effect.fail(new SyncProviderError(err.message))
    ),
    Effect.flatMap((repos) =>
      addAccessToGithubRepositories({ accessToken, repositories: repos })
    ),
    Effect.map((repos) =>
      repos.map((repo) => ({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        // TODO: Consider validating the branch.
        defaultBranch: repo.default_branch as Branch,
        cloneUrl: repo.clone_url,
        sshUrl: repo.ssh_url,
        access: repo.access,
      }))
    )
  );

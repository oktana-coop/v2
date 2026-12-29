import * as Effect from 'effect/Effect';
import git from 'isomorphic-git';
import path from 'path';

import { mapErrorTo } from '../../../../../utils/errors';
import { type FindHttpAuthorization } from '../../../../auth';
import { RepositoryError } from '../../errors';
import { isoGitAuthCallback, NO_CORS_PROXY } from '../auth';
import { pathExists } from '../fs-utils';
import { IsoGitDeps } from '../types';

export type RepositoryExistsArgs = Omit<IsoGitDeps, 'isoGitHttp'>;

export const repositoryExists = ({
  isoGitFs,
  dir,
}: RepositoryExistsArgs): Effect.Effect<boolean, RepositoryError, never> =>
  pathExists({ isoGitFs, filePath: path.join(dir, '.git') });

type CloneRepositoryArgs = IsoGitDeps & {
  url: string;
  findHttpAuthorization: FindHttpAuthorization;
};

export const cloneRepository = ({
  isoGitFs,
  isoGitHttp,
  dir,
  url,
  findHttpAuthorization,
}: CloneRepositoryArgs): Effect.Effect<void, RepositoryError, never> =>
  Effect.tryPromise({
    try: () =>
      git.clone({
        fs: isoGitFs,
        http: isoGitHttp,
        dir,
        url,
        corsProxy: NO_CORS_PROXY,
        onAuth: isoGitAuthCallback(findHttpAuthorization),
      }),
    catch: mapErrorTo(RepositoryError, 'Error in cloning git repo'),
  });

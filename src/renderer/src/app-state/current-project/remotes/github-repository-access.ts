import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import {
  type GithubRepositoryAccess,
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

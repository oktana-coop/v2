import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import { mapErrorTo } from '../../../../../utils/errors';
import { GITHUB_API_ORIGIN } from '../../../../auth';
import {
  NotFoundError,
  SyncProviderError,
  VersionControlNotFoundErrorTag,
} from '../../errors';

const PAGE_SIZE = 100;

export const getFromGithubApi = <Response>({
  path,
  accessToken,
}: {
  path: string;
  accessToken: string;
}): Effect.Effect<Response, SyncProviderError | NotFoundError, never> =>
  pipe(
    Effect.tryPromise({
      try: () =>
        fetch(`${GITHUB_API_ORIGIN}${path}`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
          },
        }),
      catch: mapErrorTo(SyncProviderError, 'Error in reaching the GitHub API'),
    }),
    Effect.filterOrFail(
      (response) => response.status !== 404,
      () => new NotFoundError(`GitHub has nothing to show at ${path}`)
    ),
    Effect.filterOrFail(
      (response) => response.ok,
      (response) =>
        new SyncProviderError(
          `GitHub responded with ${response.status} to ${path}`
        )
    ),
    Effect.flatMap((response) =>
      Effect.tryPromise({
        try: () => response.json() as Promise<Response>,
        catch: mapErrorTo(
          SyncProviderError,
          'Error in reading the response of the GitHub API'
        ),
      })
    )
  );

export const getItemsFromAllPages = <Response, Item>({
  path,
  accessToken,
  extractItemsFromPage,
  page = 1,
}: {
  path: string;
  accessToken: string;
  extractItemsFromPage: (response: Response) => Item[];
  page?: number;
}): Effect.Effect<Item[], SyncProviderError, never> =>
  pipe(
    getFromGithubApi<Response>({
      path: `${path}?per_page=${PAGE_SIZE}&page=${page}`,
      accessToken,
    }),
    Effect.catchTag(VersionControlNotFoundErrorTag, (err) =>
      Effect.fail(new SyncProviderError(err.message))
    ),
    Effect.map(extractItemsFromPage),
    Effect.flatMap((items) =>
      items.length < PAGE_SIZE
        ? Effect.succeed(items)
        : pipe(
            getItemsFromAllPages({
              path,
              accessToken,
              extractItemsFromPage,
              page: page + 1,
            }),
            Effect.map((nextItems) => [...items, ...nextItems])
          )
    )
  );

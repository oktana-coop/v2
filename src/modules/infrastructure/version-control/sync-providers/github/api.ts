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

type QueryParameters = Record<string, string>;

const buildGithubApiUrl = ({
  path,
  queryParameters,
}: {
  path: string;
  queryParameters?: QueryParameters;
}): string => {
  const urlWithoutQuery = `${GITHUB_API_ORIGIN}${path}`;

  if (!queryParameters) {
    return urlWithoutQuery;
  }

  return `${urlWithoutQuery}?${new URLSearchParams(queryParameters)}`;
};

export const getFromGithubApi = <ResponseBody>({
  path,
  queryParameters,
  accessToken,
}: {
  path: string;
  queryParameters?: QueryParameters;
  accessToken: string;
}): Effect.Effect<ResponseBody, SyncProviderError | NotFoundError, never> =>
  pipe(
    Effect.tryPromise({
      try: () =>
        fetch(buildGithubApiUrl({ path, queryParameters }), {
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
        try: () => response.json() as Promise<ResponseBody>,
        catch: mapErrorTo(
          SyncProviderError,
          'Error in reading the response of the GitHub API'
        ),
      })
    )
  );

export const getItemsFromAllPages = <ResponseBody, Item>({
  path,
  queryParameters,
  accessToken,
  extractItemsFromPage,
  page = 1,
}: {
  path: string;
  queryParameters?: QueryParameters;
  accessToken: string;
  extractItemsFromPage: (responseBody: ResponseBody) => Item[];
  page?: number;
}): Effect.Effect<Item[], SyncProviderError, never> =>
  pipe(
    getFromGithubApi<ResponseBody>({
      path,
      queryParameters: {
        ...queryParameters,
        per_page: String(PAGE_SIZE),
        page: String(page),
      },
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
              queryParameters,
              accessToken,
              extractItemsFromPage,
              page: page + 1,
            }),
            Effect.map((nextItems) => [...items, ...nextItems])
          )
    )
  );

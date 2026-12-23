import * as Effect from 'effect/Effect';

import {
  type DataIntegrityError,
  type NotFoundError,
  type RepositoryError,
  type SyncProviderAuthError,
} from '../errors';

export type HttpAuthorization =
  | { scheme: 'basic'; username: string; password: string }
  | { scheme: 'bearer'; token: string };

export type FindHttpAuthorization = (
  url: string
) => Effect.Effect<
  HttpAuthorization,
  SyncProviderAuthError | DataIntegrityError | RepositoryError | NotFoundError,
  never
>;

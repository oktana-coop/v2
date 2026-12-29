import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import { NotFoundError, type ValidationError } from '../errors';
import { type DecomposedSshUrl } from '../models';
import {
  buildGithubHttpsUrl,
  isGithubSshUrl,
  parseGithubSshUrlEffect,
} from './github';

export * from './github';

export const findSyncProviderHttpsUrl = (
  sshUrl: DecomposedSshUrl
): Effect.Effect<string, NotFoundError | ValidationError, never> =>
  isGithubSshUrl(sshUrl)
    ? pipe(parseGithubSshUrlEffect(sshUrl), Effect.map(buildGithubHttpsUrl))
    : Effect.fail(
        new NotFoundError('No sync provider has an HTTPS URL for the host')
      );

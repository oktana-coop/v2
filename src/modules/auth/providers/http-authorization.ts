import * as Effect from 'effect/Effect';

import { NotFoundError } from '../errors';
import { type FindHttpAuthorization } from '../models';
import { type EncryptedStore } from '../ports/encrypted-store';
import { getGithubHttpAuthorization, isGithubHttpsUrl } from './github';

type FindSyncProviderHttpAuthorizationDeps = {
  encryptedStore: EncryptedStore;
};

export const findSyncProviderHttpAuthorization =
  ({
    encryptedStore,
  }: FindSyncProviderHttpAuthorizationDeps): FindHttpAuthorization =>
  (url) =>
    isGithubHttpsUrl(url)
      ? getGithubHttpAuthorization({ encryptedStore })()
      : Effect.fail(
          new NotFoundError('No sync provider has an authorization for the URL')
        );

// @vitest-environment node
import * as Effect from 'effect/Effect';

import { NotFoundError, ValidationError } from '../errors';
import { findSyncProviderHttpsUrl } from './index';

describe('findSyncProviderHttpsUrl', () => {
  it("gives GitHub's HTTPS URL for a GitHub SSH URL", async () => {
    const url = await Effect.runPromise(
      findSyncProviderHttpsUrl({ host: 'github.com', path: 'alice/paper.git' })
    );

    expect(url).toBe('https://github.com/alice/paper.git');
  });

  it('fails with a not-found error for another host', async () => {
    const failure = await Effect.runPromise(
      Effect.flip(
        findSyncProviderHttpsUrl({
          host: 'git.example.com',
          path: 'alice/paper.git',
        })
      )
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });

  it('fails with a validation error for a GitHub SSH URL without a repository', async () => {
    const failure = await Effect.runPromise(
      Effect.flip(
        findSyncProviderHttpsUrl({ host: 'github.com', path: 'alice' })
      )
    );

    expect(failure).toBeInstanceOf(ValidationError);
  });
});

import * as Effect from 'effect/Effect';
import { describe, expect, it } from 'vitest';

import {
  githubAppInstallations,
  githubUserPermissions,
  SyncProviderAuthorizationError,
} from '../../../../../modules/infrastructure/version-control';
import { GithubAppNotInstalledError } from '../../errors';
import { type ProjectId } from '../../models';
import { pullFromRemoteProject } from './pull-from-remote-project';

describe('pullFromRemoteProject', () => {
  it('fails with a missing app error when the pull is refused and the GitHub App is not installed', async () => {
    const pull = pullFromRemoteProject({
      pullFromRemote: () =>
        Effect.fail(
          new SyncProviderAuthorizationError('403 Forbidden', {
            url: 'https://github.com/alice/paper.git',
            reason: null,
          })
        ),
      getGithubRepositoryAccess: () =>
        Effect.succeed({
          userPermission: githubUserPermissions.WRITE,
          appInstallation: githubAppInstallations.NOT_INSTALLED,
        }),
    })({ projectId: '/projects/one' as ProjectId, remoteName: 'origin' });

    const error = await Effect.runPromise(Effect.flip(pull));

    expect(error).toBeInstanceOf(GithubAppNotInstalledError);
  });
});

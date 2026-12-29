import * as Effect from 'effect/Effect';
import { describe, expect, it, vi } from 'vitest';

import {
  type GithubAppInstallation,
  githubAppInstallations,
  type GithubRepositoryAccess,
  githubUserPermissions,
  SyncProviderAuthorizationError,
  SyncProviderError,
} from '../../../../../modules/infrastructure/version-control';
import { type EffectErrorType } from '../../../../../utils/effect';
import {
  GithubAppNotInstalledError,
  RemoteProjectNotFoundError,
  RepositoryError,
} from '../../errors';
import { type ProjectId } from '../../models';
import { type ProjectStore } from '../../ports';
import {
  pushToRemoteProject,
  type PushToRemoteProjectDeps,
} from './push-to-remote-project';

const githubUrl = 'https://github.com/alice/paper.git';
const otherHostUrl = 'https://git.example.com/alice/paper.git';

const createRefusedError = (url: string) =>
  new SyncProviderAuthorizationError('403 Forbidden', {
    url,
    reason: 'Permission to alice/paper.git denied to bob.',
  });

const createNotFoundError = (url: string) =>
  new RemoteProjectNotFoundError('404 Not Found', { url });

const createAccess = (
  appInstallation: GithubAppInstallation
): GithubRepositoryAccess => ({
  userPermission: githubUserPermissions.WRITE,
  appInstallation,
});

const setUp = ({
  storeError,
  access = Effect.succeed(createAccess(githubAppInstallations.NOT_INSTALLED)),
}: {
  storeError: EffectErrorType<ReturnType<ProjectStore['pushToRemoteProject']>>;
  access?: ReturnType<PushToRemoteProjectDeps['getGithubRepositoryAccess']>;
}) => {
  const getGithubRepositoryAccess = vi.fn<
    PushToRemoteProjectDeps['getGithubRepositoryAccess']
  >(() => access);

  const push = pushToRemoteProject({
    pushToRemote: () => Effect.fail(storeError),
    getGithubRepositoryAccess,
  })({ projectId: '/projects/one' as ProjectId, remoteName: 'origin' });

  return { push, getGithubRepositoryAccess };
};

describe('pushToRemoteProject', () => {
  describe.each([
    ['refused', createRefusedError],
    ['not found', createNotFoundError],
  ])('when the repository is %s', (_, createStoreError) => {
    it('fails with a missing app error when the GitHub App is not installed', async () => {
      const { push, getGithubRepositoryAccess } = setUp({
        storeError: createStoreError(githubUrl),
      });

      const error = await Effect.runPromise(Effect.flip(push));

      expect(error).toBeInstanceOf(GithubAppNotInstalledError);
      expect(getGithubRepositoryAccess).toHaveBeenCalledWith(githubUrl);
    });

    it.each<
      [string, ReturnType<PushToRemoteProjectDeps['getGithubRepositoryAccess']>]
    >([
      [
        'the app is installed',
        Effect.succeed(createAccess(githubAppInstallations.INSTALLED)),
      ],
      [
        'it is not known if the app is installed',
        Effect.succeed(createAccess(githubAppInstallations.UNKNOWN)),
      ],
      [
        'the access cannot be looked up',
        Effect.fail(new SyncProviderError('offline')),
      ],
    ])('keeps the error when %s', async (_, access) => {
      const storeError = createStoreError(githubUrl);
      const { push } = setUp({ storeError, access });

      const error = await Effect.runPromise(Effect.flip(push));

      expect(error).toBe(storeError);
    });

    it('keeps the error of a remote on another host, without looking up the access', async () => {
      const storeError = createStoreError(otherHostUrl);
      const { push, getGithubRepositoryAccess } = setUp({ storeError });

      const error = await Effect.runPromise(Effect.flip(push));

      expect(error).toBe(storeError);
      expect(getGithubRepositoryAccess).not.toHaveBeenCalled();
    });
  });

  it('does not look up the access when the push fails for another reason', async () => {
    const storeError = new RepositoryError('Could not find main');
    const { push, getGithubRepositoryAccess } = setUp({ storeError });

    const error = await Effect.runPromise(Effect.flip(push));

    expect(error).toBe(storeError);
    expect(getGithubRepositoryAccess).not.toHaveBeenCalled();
  });
});

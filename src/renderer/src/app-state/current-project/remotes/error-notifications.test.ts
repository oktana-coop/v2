import {
  GithubAppNotInstalledError,
  RemoteProjectNotFoundError,
  RepositoryError,
} from '../../../../../modules/domain/project';
import {
  type RemoteProtocol,
  remoteProtocols,
  SyncProviderAuthenticationError,
  SyncProviderAuthorizationError,
  UnsupportedRemoteProtocolError,
} from '../../../../../modules/infrastructure/version-control';
import { buildExplicitSyncErrorNotification } from './error-notifications';

const openInstallPage = vi.fn();
const openSyncSettings = vi.fn();

const buildNotification = ({
  error,
  operation = 'push',
}: Pick<Parameters<typeof buildExplicitSyncErrorNotification>[0], 'error'> & {
  operation?: 'push' | 'pull';
}) =>
  buildExplicitSyncErrorNotification({
    error,
    operation,
    openInstallPage,
    openSyncSettings,
  });

describe('buildExplicitSyncErrorNotification', () => {
  describe('when the user has to sign in', () => {
    const createSignInError = (url: string) =>
      new SyncProviderAuthenticationError('HTTP Error: 401', { url });

    it('offers to open the settings for a GitHub remote', () => {
      const notification = buildNotification({
        error: createSignInError('https://github.com/alice/paper.git'),
      });

      expect(notification).toMatchObject({
        title: 'Push Error',
        message:
          'You need to sign in to push to this project. Connect your GitHub account in the settings.',
        actions: [{ label: 'Open settings', run: openSyncSettings }],
      });
    });

    it('does not offer to open the settings for a remote on another host', () => {
      const notification = buildNotification({
        error: createSignInError('https://git.example.com/alice/paper.git'),
        operation: 'pull',
      });

      expect(notification).toMatchObject({
        title: 'Pull Error',
        message:
          'You need to sign in to pull from this project, but signing in is only supported for GitHub.',
        actions: [],
      });
    });
  });

  it.each<[RemoteProtocol, string]>([
    [remoteProtocols.SSH, 'SSH remotes are only supported for github.com.'],
    [remoteProtocols.FILE, 'Remotes in a local folder are not supported.'],
    [remoteProtocols.OTHER, "The remote's protocol is not supported."],
  ])(
    'says that a remote with the protocol %s is not supported',
    (protocol, message) => {
      const notification = buildNotification({
        error: new UnsupportedRemoteProtocolError('Unsupported', { protocol }),
      });

      expect(notification).toMatchObject({
        title: 'Push Error',
        message,
        actions: [],
      });
    }
  );

  it('gives a general message for any other error', () => {
    const notification = buildNotification({
      error: new RepositoryError('Could not find main'),
      operation: 'pull',
    });

    expect(notification).toMatchObject({
      title: 'Pull Error',
      message:
        'An error happened when trying to pull changes from the remote project.',
      actions: [],
    });
  });

  it('offers to open the install page when the app is not installed on the repository', () => {
    const notification = buildNotification({
      error: new GithubAppNotInstalledError('Not installed'),
    });

    expect(notification).toMatchObject({
      title: 'Push Error',
      message:
        "The v2 Editor GitHub App isn't installed on the project's repository. The repository's owner has to install it, or an admin if the organization allows it.",
      actions: [{ label: 'Open install page', run: openInstallPage }],
    });
  });

  describe('when the push or pull is refused', () => {
    const createRefusedError = ({
      url = 'https://github.com/alice/paper.git',
      reason = 'Permission to alice/paper.git denied to bob.',
    }: {
      url?: string;
      reason?: string | null;
    } = {}) =>
      new SyncProviderAuthorizationError('HTTP Error: 403 Forbidden', {
        url,
        reason,
      });

    it.each<['push' | 'pull', string]>([
      [
        'push',
        'GitHub refused the push: Permission to alice/paper.git denied to bob. Pushing needs write access to the repository and the v2 Editor GitHub App installed on it.',
      ],
      [
        'pull',
        'GitHub refused the pull: Permission to alice/paper.git denied to bob. Pulling needs access to the repository and the v2 Editor GitHub App installed on it.',
      ],
    ])(
      "gives GitHub's reason and what a %s needs, without offering to install the app",
      (operation, message) => {
        const notification = buildNotification({
          error: createRefusedError(),
          operation,
        });

        expect(notification).toMatchObject({ message, actions: [] });
      }
    );

    it('does not mention GitHub for another host', () => {
      const notification = buildNotification({
        error: createRefusedError({
          url: 'https://git.example.com/alice/paper.git',
          reason: null,
        }),
      });

      expect(notification).toMatchObject({
        message: 'The remote refused the push.',
        actions: [],
      });
    });

    it('fits a long reason in the notification', () => {
      const notification = buildNotification({
        error: createRefusedError({ reason: 'Access denied. '.repeat(50) }),
      });

      expect(notification.title).toBe('Push Error');
    });
  });

  describe('when the repository is not found', () => {
    const createNotFoundError = (url: string) =>
      new RemoteProjectNotFoundError('HTTP Error: 404 Not Found', { url });

    it('says what to check on GitHub, without offering to install the app', () => {
      const notification = buildNotification({
        error: createNotFoundError('https://github.com/alice/paper.git'),
      });

      expect(notification).toMatchObject({
        message:
          "GitHub couldn't find the project's repository. Check that it exists, that the v2 Editor GitHub App is installed on it and that you have access to it.",
        actions: [],
      });
    });

    it('does not mention GitHub for another host', () => {
      const notification = buildNotification({
        error: createNotFoundError('https://git.example.com/alice/paper.git'),
      });

      expect(notification).toMatchObject({
        message: "The project's repository couldn't be found.",
        actions: [],
      });
    });
  });
});

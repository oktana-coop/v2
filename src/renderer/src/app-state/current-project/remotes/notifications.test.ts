import {
  GithubAppNotInstalledError,
  RemoteProjectNotFoundError,
  RepositoryError,
} from '../../../../../modules/domain/project';
import {
  githubAppInstallations,
  githubUserPermissions,
  remoteProtocols,
  SyncProviderAuthenticationError,
  SyncProviderAuthorizationError,
  UnsupportedRemoteProtocolError,
} from '../../../../../modules/infrastructure/version-control';
import {
  buildExplicitSyncErrorNotification,
  buildReadOnlyRepositoryNotification,
} from './notifications';

const githubUrl = 'https://github.com/alice/paper.git';
const otherHostUrl = 'https://git.example.com/alice/paper.git';

const openInstallPage = vi.fn();
const openSyncSettings = vi.fn();

const buildErrorNotification = (
  error: Parameters<typeof buildExplicitSyncErrorNotification>[0]['error']
) =>
  buildExplicitSyncErrorNotification({
    error,
    operation: 'push',
    openInstallPage,
    openSyncSettings,
  });

const createSignInError = (url: string) =>
  new SyncProviderAuthenticationError('HTTP Error: 401', { url });

const createRefusedError = ({
  url,
  reason = null,
}: {
  url: string;
  reason?: string | null;
}) =>
  new SyncProviderAuthorizationError('HTTP Error: 403 Forbidden', {
    url,
    reason,
  });

const createNotFoundError = (url: string) =>
  new RemoteProjectNotFoundError('HTTP Error: 404 Not Found', { url });

describe('buildExplicitSyncErrorNotification', () => {
  it('offers to open the settings when the user has to sign in to GitHub', () => {
    const notification = buildErrorNotification(createSignInError(githubUrl));

    expect(notification).toMatchObject({
      actions: [{ run: openSyncSettings }],
    });
  });

  it('does not offer to open the settings when the user has to sign in to another host', () => {
    const notification = buildErrorNotification(
      createSignInError(otherHostUrl)
    );

    expect(notification.actions).toEqual([]);
  });

  it('offers to open the install page when the app is not installed on the repository', () => {
    const notification = buildErrorNotification(
      new GithubAppNotInstalledError('Not installed')
    );

    expect(notification).toMatchObject({ actions: [{ run: openInstallPage }] });
  });

  it.each([
    ['refuses the push', createRefusedError({ url: githubUrl })],
    ['does not find the repository', createNotFoundError(githubUrl)],
  ])(
    'does not offer to open the install page when GitHub only %s',
    (_, error) => {
      const notification = buildErrorNotification(error);

      expect(notification.actions).toEqual([]);
    }
  );

  it.each([
    [
      'the protocol of the remote is not supported',
      new UnsupportedRemoteProtocolError('Unsupported', {
        protocol: remoteProtocols.SSH,
      }),
    ],
    ['any other error happens', new RepositoryError('Could not find main')],
  ])('does not offer an action when %s', (_, error) => {
    const notification = buildErrorNotification(error);

    expect(notification.actions).toEqual([]);
  });

  it.each([
    ['refuses the push', createRefusedError({ url: githubUrl })],
    ['does not find the repository', createNotFoundError(githubUrl)],
  ])('mentions GitHub when GitHub %s', (_, error) => {
    const notification = buildErrorNotification(error);

    expect(notification.message).toContain('GitHub');
  });

  it.each([
    ['refuses the push', createRefusedError({ url: otherHostUrl })],
    ['does not find the repository', createNotFoundError(otherHostUrl)],
  ])('does not mention GitHub when another host %s', (_, error) => {
    const notification = buildErrorNotification(error);

    expect(notification.message).not.toContain('GitHub');
  });

  it.each([
    ['the user has to sign in', createSignInError(githubUrl)],
    ['GitHub refuses it', createRefusedError({ url: githubUrl })],
    ['any other error happens', new RepositoryError('Could not find main')],
  ])('words a pull differently from a push when %s', (_, error) => {
    const pushNotification = buildExplicitSyncErrorNotification({
      error,
      operation: 'push',
      openInstallPage,
      openSyncSettings,
    });
    const pullNotification = buildExplicitSyncErrorNotification({
      error,
      operation: 'pull',
      openInstallPage,
      openSyncSettings,
    });

    expect(pullNotification.title).not.toBe(pushNotification.title);
    expect(pullNotification.message).not.toBe(pushNotification.message);
  });

  it("includes GitHub's reason for refusing the push", () => {
    const notification = buildErrorNotification(
      createRefusedError({
        url: githubUrl,
        reason: 'Permission to alice/paper.git denied to bob.',
      })
    );

    expect(notification.message).toContain(
      'Permission to alice/paper.git denied to bob'
    );
  });

  it('fits a long reason in the notification', () => {
    const notification = buildErrorNotification(
      createRefusedError({
        url: githubUrl,
        reason: 'Access denied. '.repeat(50),
      })
    );

    expect(notification.message).toContain('Access denied.');
  });
});

describe('buildReadOnlyRepositoryNotification', () => {
  it('offers to open the install page when the app is not installed', () => {
    const notification = buildReadOnlyRepositoryNotification({
      access: {
        userPermission: githubUserPermissions.WRITE,
        appInstallation: githubAppInstallations.NOT_INSTALLED,
      },
      openInstallPage,
    });

    expect(notification).toMatchObject({ actions: [{ run: openInstallPage }] });
  });

  it('does not offer to open the install page to a user without write access', () => {
    const notification = buildReadOnlyRepositoryNotification({
      access: {
        userPermission: githubUserPermissions.READ,
        appInstallation: githubAppInstallations.UNKNOWN,
      },
      openInstallPage,
    });

    expect(notification).toMatchObject({ actions: [] });
  });

  it('gives no notification for a repository the editor can push to', () => {
    const notification = buildReadOnlyRepositoryNotification({
      access: {
        userPermission: githubUserPermissions.WRITE,
        appInstallation: githubAppInstallations.INSTALLED,
      },
      openInstallPage,
    });

    expect(notification).toBeNull();
  });
});

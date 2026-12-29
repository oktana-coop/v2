import { isGithubHttpsUrl } from '../../../../../modules/auth/browser';
import {
  GithubAppNotInstalledErrorTag,
  type pullFromRemoteProject,
  type pushToRemoteProject,
  type RemoteProjectNotFoundError,
  RemoteProjectNotFoundErrorTag,
} from '../../../../../modules/domain/project';
import {
  createErrorNotification,
  createInfoNotification,
  type Notification,
  type NotificationAction,
} from '../../../../../modules/infrastructure/notifications/browser';
import {
  type GithubRepositoryAccess,
  type RemoteProtocol,
  remoteProtocols,
  type SyncProviderAuthenticationError,
  type SyncProviderAuthorizationError,
  VersionControlSyncProviderAuthenticationErrorTag,
  VersionControlSyncProviderAuthorizationErrorTag,
  VersionControlUnsupportedRemoteProtocolErrorTag,
} from '../../../../../modules/infrastructure/version-control';
import { type EffectErrorType } from '../../../../../utils/effect';
import {
  getRepositoryReadOnlyAccessDetails,
  isGithubAppNotInstalled,
} from './github-repository-access';

type NotificationContent = {
  message: string;
  actions?: NotificationAction[];
};

type ExplicitSyncOperation = 'push' | 'pull';

type ExplicitSyncError = EffectErrorType<
  ReturnType<
    ReturnType<typeof pushToRemoteProject | typeof pullFromRemoteProject>
  >
>;

const getUnsupportedProtocolMessage = (protocol: RemoteProtocol): string => {
  switch (protocol) {
    case remoteProtocols.SSH:
      return 'SSH remotes are only supported for github.com.';
    case remoteProtocols.FILE:
      return 'Remotes in a local folder are not supported.';
    default:
      return "The remote's protocol is not supported.";
  }
};

const getAuthenticationErrorContent = ({
  error,
  operation,
  openSyncSettings,
}: {
  error: SyncProviderAuthenticationError;
  operation: ExplicitSyncOperation;
  openSyncSettings: () => void;
}): NotificationContent => {
  const signInMessage = `You need to sign in to ${operation === 'push' ? 'push to' : 'pull from'} this project`;

  return isGithubHttpsUrl(error.data.url)
    ? {
        message: `${signInMessage}. Connect your GitHub account in the settings.`,
        actions: [{ label: 'Open settings', run: openSyncSettings }],
      }
    : {
        message: `${signInMessage}, but signing in is only supported for GitHub.`,
      };
};

const getAppNotInstalledContent = (
  openInstallPage: () => void
): NotificationContent => ({
  message:
    "The v2 Editor GitHub App isn't installed on the project's repository. The repository's owner has to install it, or an admin if the organization allows it.",
  actions: [{ label: 'Open install page', run: openInstallPage }],
});

const MAX_REASON_LENGTH = 90;

const truncate = (text: string): string =>
  text.length > MAX_REASON_LENGTH
    ? `${text.slice(0, MAX_REASON_LENGTH - 1)}…`
    : text;

const getRefusalMessage = ({
  refusedBy,
  operation,
  reason,
}: {
  refusedBy: string;
  operation: ExplicitSyncOperation;
  reason: string | null;
}): string =>
  reason
    ? `${refusedBy} refused the ${operation}: ${truncate(reason.replace(/\.$/, ''))}.`
    : `${refusedBy} refused the ${operation}.`;

const getGithubRequirementsMessage = (
  operation: ExplicitSyncOperation
): string =>
  `${operation === 'push' ? 'Pushing needs write access' : 'Pulling needs access'} to the repository and the v2 Editor GitHub App installed on it.`;

const getAuthorizationErrorMessage = ({
  error,
  operation,
}: {
  error: SyncProviderAuthorizationError;
  operation: ExplicitSyncOperation;
}): string => {
  const { url, reason } = error.data;

  return isGithubHttpsUrl(url)
    ? `${getRefusalMessage({ refusedBy: 'GitHub', operation, reason })} ${getGithubRequirementsMessage(operation)}`
    : getRefusalMessage({ refusedBy: 'The remote', operation, reason });
};

const getRemoteProjectNotFoundMessage = (
  error: RemoteProjectNotFoundError
): string =>
  isGithubHttpsUrl(error.data.url)
    ? "GitHub couldn't find the project's repository. Check that it exists, that the v2 Editor GitHub App is installed on it and that you have access to it."
    : "The project's repository couldn't be found.";

const getGeneralErrorMessage = (operation: ExplicitSyncOperation): string =>
  operation === 'push'
    ? 'An error happened when trying to push to the remote project.'
    : 'An error happened when trying to pull changes from the remote project.';

const getErrorTitle = (operation: ExplicitSyncOperation): string =>
  operation === 'push' ? 'Push Error' : 'Pull Error';

export const buildGeneralExplicitSyncErrorNotification = (
  operation: ExplicitSyncOperation
): Notification =>
  createErrorNotification({
    title: getErrorTitle(operation),
    message: getGeneralErrorMessage(operation),
  });

type BuildExplicitSyncErrorNotificationArgs = {
  error: ExplicitSyncError;
  operation: ExplicitSyncOperation;
  openInstallPage: () => void;
  openSyncSettings: () => void;
};

const mapExplicitSyncErrorToNotificationContent = ({
  error,
  operation,
  openInstallPage,
  openSyncSettings,
}: BuildExplicitSyncErrorNotificationArgs): NotificationContent => {
  switch (error._tag) {
    case VersionControlUnsupportedRemoteProtocolErrorTag:
      return { message: getUnsupportedProtocolMessage(error.data.protocol) };
    case VersionControlSyncProviderAuthenticationErrorTag:
      return getAuthenticationErrorContent({
        error,
        operation,
        openSyncSettings,
      });
    case GithubAppNotInstalledErrorTag:
      return getAppNotInstalledContent(openInstallPage);
    case VersionControlSyncProviderAuthorizationErrorTag:
      return { message: getAuthorizationErrorMessage({ error, operation }) };
    case RemoteProjectNotFoundErrorTag:
      return { message: getRemoteProjectNotFoundMessage(error) };
    default:
      return { message: getGeneralErrorMessage(operation) };
  }
};

export const buildExplicitSyncErrorNotification = (
  args: BuildExplicitSyncErrorNotificationArgs
): Notification =>
  createErrorNotification({
    title: getErrorTitle(args.operation),
    ...mapExplicitSyncErrorToNotificationContent(args),
  });

export const buildReadOnlyRepositoryNotification = ({
  access,
  openInstallPage,
}: {
  access: GithubRepositoryAccess;
  openInstallPage: () => void;
}): Notification | null => {
  const details = getRepositoryReadOnlyAccessDetails(access);

  if (!details) {
    return null;
  }

  return createInfoNotification({
    title: 'Read-only Repository',
    message: `${details.problem}. ${details.resolution}`,
    actions: isGithubAppNotInstalled(access)
      ? [{ label: 'Open install page', run: openInstallPage }]
      : [],
  });
};

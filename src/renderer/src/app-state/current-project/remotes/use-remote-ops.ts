import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import { useCallback, useContext } from 'react';
import { useNavigate } from 'react-router';

import {
  DEFAULT_REMOTE_PROJECT_NAME,
  pullFromRemoteProject,
  pushToRemoteProject,
} from '../../../../../modules/domain/project';
import { ElectronContext } from '../../../../../modules/infrastructure/cross-platform/browser';
import {
  createErrorNotification,
  createSuccessNotification,
  NotificationsContext,
} from '../../../../../modules/infrastructure/notifications/browser';
import { type GithubRepositoryAccess } from '../../../../../modules/infrastructure/version-control';
import { type ProjectContextType, type ProjectStateSetters } from '../types';
import { getGithubRepositoryAccess } from './github-repository-access';
import {
  buildExplicitSyncErrorNotification,
  buildGeneralExplicitSyncErrorNotification,
  buildReadOnlyRepositoryNotification,
} from './notifications';

type RemoteDeps = Pick<
  ProjectContextType,
  'projectId' | 'projectStore' | 'remoteProject'
> &
  Pick<ProjectStateSetters, 'setRemoteProject' | 'setPulledUpstreamChanges'>;

type RemoteOps = Pick<
  ProjectContextType,
  | 'addRemoteProject'
  | 'pushToRemoteProject'
  | 'pullFromRemoteProject'
  | 'notifyIfGithubRepositoryIsReadOnly'
  | 'openGithubAppInstallPage'
  | 'supportsSync'
>;

export const useRemoteOps = ({
  projectId,
  projectStore,
  remoteProject,
  setRemoteProject,
  setPulledUpstreamChanges,
}: RemoteDeps): RemoteOps => {
  const navigate = useNavigate();
  const { dispatchNotification } = useContext(NotificationsContext);
  const {
    config: { githubAppUrl },
    openExternalLink,
  } = useContext(ElectronContext);

  const openInstallPage = useCallback(
    () => openExternalLink(`${githubAppUrl}/installations/new`),
    [openExternalLink, githubAppUrl]
  );

  const openSyncSettings = useCallback(
    () => navigate('/settings/sync'),
    [navigate]
  );

  const handleAddRemoteProject = useCallback(
    async (url: string) => {
      if (!projectStore || !projectId) {
        throw new Error(
          'Project store is not ready or project has not been set yet. Cannot add remote project.'
        );
      }

      const { notification, result } = await Effect.runPromise(
        pipe(
          pipe(
            projectStore.addRemoteProject({
              projectId,
              remoteName: DEFAULT_REMOTE_PROJECT_NAME,
              remoteUrl: url,
            }),
            Effect.map(() => ({
              result: {
                name: DEFAULT_REMOTE_PROJECT_NAME,
                url,
              },
              notification: null,
            }))
          ),
          Effect.catchAll((err) => {
            console.error(err);
            const notification = createErrorNotification({
              title: 'Remote Project Error',
              message: `An error happened when trying to connect the remote project.`,
            });

            return Effect.succeed({ result: null, notification });
          })
        )
      );

      if (notification) {
        dispatchNotification(notification);
      }

      setRemoteProject(result);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectStore, projectId]
  );

  const handlePushToRemoteProject = useCallback(async () => {
    if (!projectStore || !projectId || !remoteProject) {
      throw new Error(
        'Project store is not ready or project has not been set yet. Cannot push to remote project.'
      );
    }

    try {
      const notification = await Effect.runPromise(
        pipe(
          pushToRemoteProject({
            pushToRemote: projectStore.pushToRemoteProject,
            getGithubRepositoryAccess,
          })({
            projectId,
            remoteName: remoteProject.name,
          }),
          Effect.map(() =>
            createSuccessNotification({
              title: 'Push Successful',
              message: `Changes have been successfully pushed to the remote project.`,
            })
          ),
          Effect.tapError((error) => Effect.sync(() => console.error(error))),
          Effect.catchAll((error) =>
            Effect.succeed(
              buildExplicitSyncErrorNotification({
                error,
                operation: 'push',
                openInstallPage,
                openSyncSettings,
              })
            )
          )
        )
      );

      dispatchNotification(notification);
    } catch (err) {
      console.error(err);
      dispatchNotification(buildGeneralExplicitSyncErrorNotification('push'));
    }
  }, [
    projectStore,
    projectId,
    remoteProject,
    dispatchNotification,
    openInstallPage,
    openSyncSettings,
  ]);

  const handlePullFromRemoteProject = useCallback(async () => {
    if (!projectStore || !projectId || !remoteProject) {
      throw new Error(
        'Project store is not ready or project has not been set yet. Cannot pull from remote project.'
      );
    }

    try {
      const errorNotification = await Effect.runPromise(
        pipe(
          pullFromRemoteProject({
            pullFromRemote: projectStore.pullFromRemoteProject,
            getGithubRepositoryAccess,
          })({
            projectId,
            remoteName: remoteProject.name,
          }),
          Effect.map(() => null),
          Effect.tapError((error) => Effect.sync(() => console.error(error))),
          Effect.catchAll((error) =>
            Effect.succeed(
              buildExplicitSyncErrorNotification({
                error,
                operation: 'pull',
                openInstallPage,
                openSyncSettings,
              })
            )
          )
        )
      );

      if (errorNotification) {
        dispatchNotification(errorNotification);
        return;
      }

      setPulledUpstreamChanges(true);
    } catch (err) {
      console.error(err);
      dispatchNotification(buildGeneralExplicitSyncErrorNotification('pull'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    projectStore,
    projectId,
    remoteProject,
    dispatchNotification,
    openInstallPage,
    openSyncSettings,
  ]);

  const notifyIfGithubRepositoryIsReadOnly = useCallback(
    (access: GithubRepositoryAccess) => {
      const notification = buildReadOnlyRepositoryNotification({
        access,
        openInstallPage,
      });

      if (notification) {
        dispatchNotification(notification);
      }
    },
    [dispatchNotification, openInstallPage]
  );

  return {
    addRemoteProject: handleAddRemoteProject,
    pushToRemoteProject: handlePushToRemoteProject,
    pullFromRemoteProject: handlePullFromRemoteProject,
    notifyIfGithubRepositoryIsReadOnly,
    openGithubAppInstallPage: openInstallPage,
    supportsSync: Boolean(remoteProject),
  };
};

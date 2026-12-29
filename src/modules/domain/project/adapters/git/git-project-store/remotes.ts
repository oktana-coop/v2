import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import {
  type HttpClient as IsoGitHttpApi,
  type PromiseFsClient as IsoGitFsApi,
} from 'isomorphic-git';

import { type FindHttpAuthorization } from '../../../../../../modules/auth';
import {
  findRemoteByName as findGitRemoteByName,
  listRemotes as listGitRemotes,
  pullFromRemote as pullFromRemoteGitRepo,
  pushToRemote as pushToRemoteGitRepo,
  validateAndAddRemote,
  VersionControlNotFoundErrorTag,
  VersionControlRepositoryErrorTag,
  VersionControlSyncProviderArtifactNotFoundErrorTag,
} from '../../../../../../modules/infrastructure/version-control';
import {
  NotFoundError,
  RemoteProjectNotFoundError,
  RepositoryError,
} from '../../../errors';
import { type ProjectStore } from '../../../ports';
import { ensureProjectIdIsFsPath } from './project-id';

type RemoteOps = Pick<
  ProjectStore,
  | 'addRemoteProject'
  | 'listRemoteProjects'
  | 'findRemoteProjectByName'
  | 'pushToRemoteProject'
  | 'pullFromRemoteProject'
>;

export const createRemoteOps = ({
  isoGitFs,
  isoGitHttp,
  findHttpAuthorization,
}: {
  isoGitFs: IsoGitFsApi;
  isoGitHttp: IsoGitHttpApi;
  findHttpAuthorization: FindHttpAuthorization;
}): RemoteOps => {
  const addRemoteProject: RemoteOps['addRemoteProject'] = ({
    projectId,
    remoteName = 'origin',
    remoteUrl,
  }) =>
    pipe(
      ensureProjectIdIsFsPath(projectId),
      Effect.flatMap((projectPath) =>
        pipe(
          validateAndAddRemote({
            isoGitFs,
            isoGitHttp,
            dir: projectPath,
            name: remoteName,
            url: remoteUrl,
            findHttpAuthorization,
          }),
          Effect.catchTag(VersionControlRepositoryErrorTag, (err) =>
            Effect.fail(new RepositoryError(err.message))
          )
        )
      )
    );

  const listRemoteProjects: RemoteOps['listRemoteProjects'] = ({ projectId }) =>
    pipe(
      ensureProjectIdIsFsPath(projectId),
      Effect.flatMap((projectPath) =>
        pipe(
          listGitRemotes({
            isoGitFs,
            dir: projectPath,
          }),
          Effect.catchTag(VersionControlRepositoryErrorTag, (err) =>
            Effect.fail(new RepositoryError(err.message))
          ),
          Effect.flatMap((remotes) =>
            Effect.succeed(
              remotes.map((remote) => ({
                name: remote.remote,
                url: remote.url,
              }))
            )
          )
        )
      )
    );

  const findRemoteProjectByName: RemoteOps['findRemoteProjectByName'] = ({
    projectId,
    remoteName = 'origin',
  }) =>
    pipe(
      ensureProjectIdIsFsPath(projectId),
      Effect.flatMap((projectPath) =>
        pipe(
          findGitRemoteByName({
            isoGitFs,
            dir: projectPath,
            name: remoteName,
          }),
          Effect.catchTag(VersionControlRepositoryErrorTag, (err) =>
            Effect.fail(new RepositoryError(err.message))
          ),
          Effect.catchTag(VersionControlNotFoundErrorTag, (err) =>
            Effect.fail(new NotFoundError(err.message))
          ),
          Effect.map((remoteInfo) => ({
            name: remoteInfo.remote,
            url: remoteInfo.url,
          }))
        )
      )
    );

  const pushToRemoteProject: RemoteOps['pushToRemoteProject'] = ({
    projectId,
    remoteName = 'origin',
  }) =>
    pipe(
      ensureProjectIdIsFsPath(projectId),
      Effect.flatMap((projectPath) =>
        pipe(
          pushToRemoteGitRepo({
            isoGitFs,
            isoGitHttp,
            dir: projectPath,
            remoteName,
            findHttpAuthorization,
          }),
          Effect.catchTags({
            [VersionControlRepositoryErrorTag]: (err) =>
              Effect.fail(new RepositoryError(err.message)),
            [VersionControlSyncProviderArtifactNotFoundErrorTag]: (err) =>
              Effect.fail(
                new RemoteProjectNotFoundError(err.message, err.data)
              ),
          })
        )
      )
    );

  const pullFromRemoteProject: RemoteOps['pullFromRemoteProject'] = ({
    projectId,
    remoteName = 'origin',
  }) =>
    pipe(
      ensureProjectIdIsFsPath(projectId),
      Effect.flatMap((projectPath) =>
        pipe(
          pullFromRemoteGitRepo({
            isoGitFs,
            isoGitHttp,
            dir: projectPath,
            remoteName,
            findHttpAuthorization,
          }),
          Effect.catchTags({
            [VersionControlRepositoryErrorTag]: (err) =>
              Effect.fail(new RepositoryError(err.message)),
            [VersionControlSyncProviderArtifactNotFoundErrorTag]: (err) =>
              Effect.fail(
                new RemoteProjectNotFoundError(err.message, err.data)
              ),
          })
        )
      )
    );

  return {
    addRemoteProject,
    listRemoteProjects,
    findRemoteProjectByName,
    pushToRemoteProject,
    pullFromRemoteProject,
  };
};

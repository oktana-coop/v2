import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import { type EffectErrorType } from '../../../../../utils/effect';
import { type GithubAppNotInstalledError } from '../../errors';
import {
  type ProjectPushToRemoteProjectArgs,
  type ProjectStore,
} from '../../ports';
import {
  mapGithubAccessErrors,
  type MapGithubAccessErrorsDeps,
} from './map-github-access-errors';

export type PushToRemoteProjectDeps = MapGithubAccessErrorsDeps & {
  pushToRemote: ProjectStore['pushToRemoteProject'];
};

export const pushToRemoteProject =
  ({ pushToRemote, getGithubRepositoryAccess }: PushToRemoteProjectDeps) =>
  (
    args: ProjectPushToRemoteProjectArgs
  ): Effect.Effect<
    void,
    | EffectErrorType<ReturnType<ProjectStore['pushToRemoteProject']>>
    | GithubAppNotInstalledError,
    never
  > =>
    pipe(
      pushToRemote(args),
      mapGithubAccessErrors({ getGithubRepositoryAccess })
    );

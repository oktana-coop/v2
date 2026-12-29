import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import { type EffectErrorType } from '../../../../../utils/effect';
import { type GithubAppNotInstalledError } from '../../errors';
import {
  type ProjectPullFromRemoteProjectArgs,
  type ProjectStore,
} from '../../ports';
import {
  mapGithubAccessErrors,
  type MapGithubAccessErrorsDeps,
} from './map-github-access-errors';

export type PullFromRemoteProjectDeps = MapGithubAccessErrorsDeps & {
  pullFromRemote: ProjectStore['pullFromRemoteProject'];
};

export const pullFromRemoteProject =
  ({ pullFromRemote, getGithubRepositoryAccess }: PullFromRemoteProjectDeps) =>
  (
    args: ProjectPullFromRemoteProjectArgs
  ): Effect.Effect<
    void,
    | EffectErrorType<ReturnType<ProjectStore['pullFromRemoteProject']>>
    | GithubAppNotInstalledError,
    never
  > =>
    pipe(
      pullFromRemote(args),
      mapGithubAccessErrors({ getGithubRepositoryAccess })
    );

import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import { z } from 'zod';

import { GITHUB_ORIGIN } from '../../../../auth';
import { ValidationError } from '../../errors';
import { type DecomposedSshUrl, parseSshUrlEffect } from '../../models';

export type DecomposedGithubRepositoryId = {
  owner: string;
  name: string;
};

const GITHUB_SSH_HOST = 'github.com';

const githubRepositoryIdSchema = z.string().regex(/^[\w-]+\/[\w.-]+$/);

export const parseGithubRepositoryIdEffect = (
  input: string
): Effect.Effect<DecomposedGithubRepositoryId, ValidationError, never> =>
  pipe(
    Effect.try({
      try: () => githubRepositoryIdSchema.parse(input),
      catch: () =>
        new ValidationError(`Invalid GitHub repository ID: ${input}`),
    }),
    Effect.map((repositoryId) => {
      const [owner, name] = repositoryId.split('/');

      return { owner, name };
    })
  );

const parseUrlPathEffect = (
  path: string
): Effect.Effect<DecomposedGithubRepositoryId, ValidationError, never> =>
  parseGithubRepositoryIdEffect(
    path
      .replace(/^\//, '')
      .replace(/\/$/, '')
      .replace(/\.git$/, '')
  );

export const isGithubSshUrl = ({ host }: DecomposedSshUrl): boolean =>
  host === GITHUB_SSH_HOST;

export const parseGithubSshUrlEffect = (
  sshUrl: DecomposedSshUrl
): Effect.Effect<DecomposedGithubRepositoryId, ValidationError, never> =>
  isGithubSshUrl(sshUrl)
    ? parseUrlPathEffect(sshUrl.path)
    : Effect.fail(new ValidationError('Not a GitHub SSH URL'));

export const parseGithubHttpsUrlEffect = (
  url: string
): Effect.Effect<DecomposedGithubRepositoryId, ValidationError, never> =>
  pipe(
    Effect.try({
      try: () => new URL(url),
      catch: () => new ValidationError('Invalid URL'),
    }),
    Effect.filterOrFail(
      ({ origin }) => origin === GITHUB_ORIGIN,
      () => new ValidationError('Not a GitHub HTTPS URL')
    ),
    Effect.flatMap(({ pathname }) => parseUrlPathEffect(pathname))
  );

export const parseGithubUrlEffect = (
  url: string
): Effect.Effect<DecomposedGithubRepositoryId, ValidationError, never> =>
  pipe(
    parseSshUrlEffect(url),
    Effect.flatMap(parseGithubSshUrlEffect),
    Effect.orElse(() => parseGithubHttpsUrlEffect(url))
  );

export const buildGithubRepositoryId = ({
  owner,
  name,
}: DecomposedGithubRepositoryId): string => `${owner}/${name}`;

export const buildGithubHttpsUrl = (
  decomposedRepositoryId: DecomposedGithubRepositoryId
): string =>
  `${GITHUB_ORIGIN}/${buildGithubRepositoryId(decomposedRepositoryId)}.git`;

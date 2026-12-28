import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import type { ValueOf } from 'type-fest';

import { ValidationError } from '../../errors';

export const remoteProtocols = {
  HTTP: 'HTTP',
  HTTPS: 'HTTPS',
  SSH: 'SSH',
  FILE: 'FILE',
  OTHER: 'OTHER',
} as const;

export type RemoteProtocol = ValueOf<typeof remoteProtocols>;

export type DecomposedSshUrl = {
  host: string;
  path: string;
};

// Git's scp-like form of an SSH URL: `user@host:path` or `host:path`,
// e.g. `git@git.example.com:alice/paper.git`.
// Other remotes with a colon must not match:
// - `./notes:old`, a local path
// - `C:\papers`, a Windows path
// - `https://…` and `ext::…`, other protocols
const SCP_LIKE_URL_REGEX = /^(?:[^/@:]+@)?([^/@:]{2,}):(?!\/\/|:)(.+)$/;

// e.g. `https://git.example.com/alice/paper.git` or `ext::command`.
const SCHEME_REGEX = /^([a-z][a-z\d+.-]*)(?::\/\/|::)/i;

const protocolsByScheme: Record<string, RemoteProtocol> = {
  http: remoteProtocols.HTTP,
  https: remoteProtocols.HTTPS,
  ssh: remoteProtocols.SSH,
  'git+ssh': remoteProtocols.SSH,
  'ssh+git': remoteProtocols.SSH,
  file: remoteProtocols.FILE,
};

export const getRemoteProtocol = (remoteUrl: string): RemoteProtocol => {
  if (SCP_LIKE_URL_REGEX.test(remoteUrl)) {
    return remoteProtocols.SSH;
  }

  const scheme = SCHEME_REGEX.exec(remoteUrl)?.[1];

  if (!scheme) {
    // Git reads anything else as a local path.
    return remoteProtocols.FILE;
  }

  return protocolsByScheme[scheme] ?? remoteProtocols.OTHER;
};

// e.g. `https://alice:token@git.example.com/alice/paper.git`.
const CREDENTIALS_REGEX = /^([a-z][a-z\d+.-]*:\/\/)[^/]*@/i;

export const removeCredentialsFromRemoteUrl = (remoteUrl: string): string =>
  remoteUrl.replace(CREDENTIALS_REGEX, '$1');

const createInvalidSshUrlError = () => new ValidationError('Invalid SSH URL');

// e.g. git@git.example.com:alice/paper.git
const parseScpLikeUrlEffect = (
  url: string
): Effect.Effect<DecomposedSshUrl, ValidationError, never> => {
  const match = SCP_LIKE_URL_REGEX.exec(url);

  return match
    ? Effect.succeed({ host: match[1], path: match[2] })
    : Effect.fail(createInvalidSshUrlError());
};

// e.g. ssh://git@git.example.com:22/alice/paper.git
const parseSshProtocolUrlEffect = (
  url: string
): Effect.Effect<DecomposedSshUrl, ValidationError, never> =>
  pipe(
    Effect.try({ try: () => new URL(url), catch: createInvalidSshUrlError }),
    Effect.filterOrFail(
      ({ hostname }) =>
        getRemoteProtocol(url) === remoteProtocols.SSH && hostname !== '',
      createInvalidSshUrlError
    ),
    Effect.map(({ hostname, pathname }) => ({ host: hostname, path: pathname }))
  );

export const parseSshUrlEffect = (
  url: string
): Effect.Effect<DecomposedSshUrl, ValidationError, never> =>
  pipe(
    parseScpLikeUrlEffect(url),
    Effect.orElse(() => parseSshProtocolUrlEffect(url)),
    Effect.map(({ host, path }) => ({ host: host.toLowerCase(), path }))
  );

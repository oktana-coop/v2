import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import { type AuthCallback, type GitAuth } from 'isomorphic-git';

import {
  type FindHttpAuthorization,
  type HttpAuthorization,
} from '../../../auth';

// `http.corsProxy` in a project's Git config is meant for Git in the browser.
// Stops isomorphic-git from using it, so that the login token is never
// revealed to the proxy.
// An empty string, because `undefined` makes isomorphic-git fall back to the
// Git config, which is undesired in this case.
export const NO_CORS_PROXY = '';

const toGitAuth = (authorization: HttpAuthorization): GitAuth => {
  switch (authorization.scheme) {
    case 'basic':
      return {
        username: authorization.username,
        password: authorization.password,
      };
    case 'bearer':
      return { headers: { Authorization: `Bearer ${authorization.token}` } };
  }
};

export const authCallback =
  (findHttpAuthorization: FindHttpAuthorization): AuthCallback =>
  (url) =>
    Effect.runPromise(pipe(findHttpAuthorization(url), Effect.map(toGitAuth)));

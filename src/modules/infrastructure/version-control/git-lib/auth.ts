import { type GitAuth } from 'isomorphic-git';

export const GITHUB_ORIGIN = 'https://github.com';

// `http.corsProxy` in a project's Git config is meant for Git in the browser.
// Stops isomorphic-git from using it, so that the login token is never
// revealed to the proxy.
// An empty string, because `undefined` makes isomorphic-git fall back to the
// Git config, which is undesired in this case.
export const NO_CORS_PROXY = '';

export const authCallback =
  (authToken: string) =>
  (url: string): GitAuth | undefined => {
    // TODO: Take the origin from the caller when a second sync provider is added.
    if (!url.toLowerCase().startsWith(`${GITHUB_ORIGIN}/`)) {
      return undefined;
    }

    return {
      username: 'oauth2', // arbitrary / doesn't matter for token auth
      password: authToken,
    };
  };

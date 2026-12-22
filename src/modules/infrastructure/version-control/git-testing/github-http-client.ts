import {
  type GitHttpRequest,
  type GitHttpResponse,
  type HttpClient,
} from 'isomorphic-git';
import http from 'isomorphic-git/http/node';

const GITHUB_URL = 'https://github.com';

const getBasicAuthPassword = (request: GitHttpRequest): string | undefined => {
  const authorization = Object.entries(request.headers ?? {}).find(
    ([name]) => name.toLowerCase() === 'authorization'
  )?.[1];
  if (!authorization?.startsWith('Basic ')) {
    return undefined;
  }

  const login = Buffer.from(
    authorization.slice('Basic '.length),
    'base64'
  ).toString('utf8');
  return login.slice(login.indexOf(':') + 1);
};

const createEmptyResponse = ({
  request,
  statusCode,
  statusMessage,
}: {
  request: GitHttpRequest;
  statusCode: number;
  statusMessage: string;
}): GitHttpResponse => ({
  url: request.url,
  method: request.method,
  statusCode,
  statusMessage,
  headers: {},
});

export const createFakeGithubHttpClient = ({
  githubReplacementUrl,
  acceptedToken,
}: {
  githubReplacementUrl: string;
  acceptedToken: string;
}): HttpClient => ({
  request: async (request) => {
    if (getBasicAuthPassword(request) !== acceptedToken) {
      return createEmptyResponse({
        request,
        statusCode: 401,
        statusMessage: 'Unauthorized',
      });
    }

    return http.request({
      ...request,
      url: request.url.replace(GITHUB_URL, githubReplacementUrl),
    });
  },
});

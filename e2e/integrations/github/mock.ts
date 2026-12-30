import type { ElectronApplication } from '@playwright/test';

export type GithubRepositoryStub = {
  fullName: string;
  cloneUrl: string;
  userCanWrite?: boolean;
  appInstalled?: boolean;
};

export type GithubAccountStub = {
  login: string;
  repositories: GithubRepositoryStub[];
};

export const installGithubMock = async ({
  electronApp,
  account,
  authorization = 'granted',
  userCode = 'ABCD-EFGH',
  verificationUri = 'https://github.com/login/device',
}: {
  electronApp: ElectronApplication;
  account: GithubAccountStub;
  authorization?: 'granted' | 'pending';
  userCode?: string;
  verificationUri?: string;
}): Promise<void> =>
  electronApp.evaluate(
    (_electron, stub) => {
      const owner = { id: 1, login: stub.account.login };
      const appInstallationId = 1;
      const repositories = stub.account.repositories.map(
        (repository, index) => ({ ...repository, id: index + 1 })
      );

      const githubDefaultPageSize = 30;
      const getPage = <Item>({
        items,
        searchParams,
      }: {
        items: Item[];
        searchParams: URLSearchParams;
      }): Item[] => {
        const pageSize = Number(
          searchParams.get('per_page') ?? githubDefaultPageSize
        );
        const page = Number(searchParams.get('page') ?? 1);

        return items.slice((page - 1) * pageSize, page * pageSize);
      };

      // Keyed by address without the query, which the requests vary.
      const getResponses = (
        searchParams: URLSearchParams
      ): Record<string, unknown> => ({
        'https://github.com/login/device/code': {
          device_code: 'fake-device-code',
          user_code: stub.userCode,
          verification_uri: stub.verificationUri,
          expires_in: 900,
          interval: 5,
        },
        'https://github.com/login/oauth/access_token':
          stub.authorization === 'granted'
            ? {
                access_token: 'ghu_e2e',
                expires_in: 28_800,
                refresh_token: 'ghr_e2e',
                refresh_token_expires_in: 15_897_600,
                scope: '',
                token_type: 'bearer',
              }
            : { error: 'authorization_pending' },
        'https://api.github.com/user': {
          login: stub.account.login,
          name: null,
          email: null,
          avatar_url: '',
        },
        'https://api.github.com/user/repos': getPage({
          items: repositories.map(
            ({ id, fullName, cloneUrl, userCanWrite = true }) => ({
              id,
              name: fullName.split('/')[1],
              full_name: fullName,
              private: true,
              default_branch: 'main',
              clone_url: cloneUrl,
              ssh_url: '',
              owner,
              permissions: { push: userCanWrite },
            })
          ),
          searchParams,
        }),
        'https://api.github.com/user/installations': {
          installations: [{ id: appInstallationId, account: owner }],
        },
        [`https://api.github.com/user/installations/${appInstallationId}/repositories`]:
          {
            repositories: getPage({
              items: repositories
                .filter(({ appInstalled = true }) => appInstalled)
                .map(({ id }) => ({ id })),
              searchParams,
            }),
          },
      });
      const githubHosts = ['github.com', 'api.github.com'];

      // Assumes the GitHub auth module uses the global `fetch`;
      // a switch to axios/undici etc would silently bypass these stubs.
      // TODO: Handle this in a better way.
      const realFetch = globalThis.fetch;
      globalThis.fetch = (async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const responses = getResponses(url.searchParams);
        const body = responses[`${url.origin}${url.pathname}`];
        if (body !== undefined) {
          return new Response(JSON.stringify(body), {
            headers: { 'Content-Type': 'application/json' },
          });
        }

        // Keeps a request the mock doesn't know from reaching the real GitHub.
        if (githubHosts.includes(url.hostname)) {
          throw new Error(`Unexpected request to ${url.href}`);
        }

        return realFetch(input, init);
      }) as typeof fetch;
    },
    { account, authorization, userCode, verificationUri }
  );

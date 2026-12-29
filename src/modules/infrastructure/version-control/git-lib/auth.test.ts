import * as Effect from 'effect/Effect';

import {
  DataIntegrityError,
  type FindHttpAuthorization,
  NotFoundError,
  RepositoryError,
  SyncProviderAuthError,
} from '../../../auth';
import { isoGitAuthCallback } from './auth';

const url = 'https://git.example.com/alice/paper.git';

describe('isoGitAuthCallback', () => {
  it('asks for the authorization of the URL that asked for a login', async () => {
    const findHttpAuthorization = vi.fn<FindHttpAuthorization>(() =>
      Effect.succeed({ scheme: 'bearer', token: 'forge_alice' })
    );

    await isoGitAuthCallback(findHttpAuthorization)(url, {});

    expect(findHttpAuthorization).toHaveBeenCalledWith(url);
  });

  it('gives the username and password of a Basic authorization as the login', async () => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.succeed({
        scheme: 'basic',
        username: 'alice',
        password: 'ghu_alice',
      });

    const login = await isoGitAuthCallback(findHttpAuthorization)(url, {});

    expect(login).toEqual({ username: 'alice', password: 'ghu_alice' });
  });

  it('gives the token of a Bearer authorization as an Authorization header', async () => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.succeed({ scheme: 'bearer', token: 'forge_alice' });

    const login = await isoGitAuthCallback(findHttpAuthorization)(url, {});

    expect(login).toEqual({
      headers: { Authorization: 'Bearer forge_alice' },
    });
  });

  it.each([
    ['is not found', new NotFoundError('No saved token')],
    ['cannot be read', new DataIntegrityError('Unexpected end of JSON input')],
    ['cannot be renewed', new SyncProviderAuthError('Token request failed')],
  ])('gives no login when the authorization %s', async (_, error) => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.fail(error);

    const login = await isoGitAuthCallback(findHttpAuthorization)(url, {});

    expect(login).toBeUndefined();
  });

  it('fails when the saved authorizations cannot be accessed', async () => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.fail(new RepositoryError('Encrypted storage is not available.'));

    const login = isoGitAuthCallback(findHttpAuthorization)(url, {});

    await expect(login).rejects.toThrow('Encrypted storage is not available.');
  });
});

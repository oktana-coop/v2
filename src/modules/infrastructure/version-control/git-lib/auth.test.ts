import * as Effect from 'effect/Effect';

import { type FindHttpAuthorization, NotFoundError } from '../../../auth';
import { authCallback } from './auth';

const url = 'https://git.example.com/alice/paper.git';

describe('authCallback', () => {
  it('asks for the authorization of the URL that asked for a login', async () => {
    const findHttpAuthorization = vi.fn<FindHttpAuthorization>(() =>
      Effect.succeed({ scheme: 'bearer', token: 'forge_alice' })
    );

    await authCallback(findHttpAuthorization)(url, {});

    expect(findHttpAuthorization).toHaveBeenCalledWith(url);
  });

  it('gives the username and password of a Basic authorization as the login', async () => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.succeed({
        scheme: 'basic',
        username: 'alice',
        password: 'ghu_alice',
      });

    const login = await authCallback(findHttpAuthorization)(url, {});

    expect(login).toEqual({ username: 'alice', password: 'ghu_alice' });
  });

  it('gives the token of a Bearer authorization as an Authorization header', async () => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.succeed({ scheme: 'bearer', token: 'forge_alice' });

    const login = await authCallback(findHttpAuthorization)(url, {});

    expect(login).toEqual({
      headers: { Authorization: 'Bearer forge_alice' },
    });
  });

  it('fails when no authorization is found for the URL', async () => {
    const findHttpAuthorization: FindHttpAuthorization = () =>
      Effect.fail(new NotFoundError('No saved token'));

    const login = authCallback(findHttpAuthorization)(url, {});

    await expect(login).rejects.toThrow('No saved token');
  });
});

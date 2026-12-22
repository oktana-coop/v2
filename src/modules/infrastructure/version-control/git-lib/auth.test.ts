import { authCallback } from './auth';

const authToken = 'ghu_alice';

describe('authCallback', () => {
  it.each([
    'https://github.com/alice/paper.git',
    'https://GitHub.com/alice/paper.git',
  ])('gives the token as the login for %s', (url) => {
    const login = authCallback(authToken)(url);

    expect(login).toEqual({ username: 'oauth2', password: authToken });
  });

  it.each([
    ['another host', 'https://git.example.com/alice/paper.git'],
    ['github.com without HTTPS', 'http://github.com/alice/paper.git'],
    ['github.com on another port', 'https://github.com:8443/alice/paper.git'],
    [
      'github.com with the default port written out',
      'https://github.com:443/alice/paper.git',
    ],
    ['a subdomain of github.com', 'https://pages.github.com/alice/paper.git'],
    [
      'a host that starts with github.com',
      'https://github.com.example.com/alice/paper.git',
    ],
    ['a host that ends with github.com', 'https://notgithub.com/paper.git'],
    [
      'github.com in the path of another host',
      'https://git.example.com/github.com/alice/paper.git',
    ],
    [
      'github.com as the username for another host',
      'https://github.com@git.example.com/alice/paper.git',
    ],
    [
      'github.com with a percent-encoded letter',
      'https://github.co%6D/alice/paper.git',
    ],
    ['github.com after an empty host', 'https:///github.com/alice/paper.git'],
  ])('gives no login for %s', (_, url) => {
    const login = authCallback(authToken)(url);

    expect(login).toBeUndefined();
  });
});

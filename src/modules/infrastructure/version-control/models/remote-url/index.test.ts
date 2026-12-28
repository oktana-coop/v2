// @vitest-environment node
import * as Effect from 'effect/Effect';

import { ValidationError } from '../../errors';
import {
  getRemoteProtocol,
  parseSshUrlEffect,
  remoteProtocols,
  removeCredentialsFromRemoteUrl,
} from './index';

describe('getRemoteProtocol', () => {
  it.each([
    ['git@git.example.com:alice/paper.git', remoteProtocols.SSH],
    ['git.example.com:alice/paper.git', remoteProtocols.SSH],
    ['ssh://git@git.example.com:2222/alice/paper.git', remoteProtocols.SSH],
    ['git+ssh://git@git.example.com/alice/paper.git', remoteProtocols.SSH],
    ['ssh+git://git@git.example.com/alice/paper.git', remoteProtocols.SSH],
    ['https://git.example.com/alice/paper.git', remoteProtocols.HTTPS],
    [
      'https://alice:token@git.example.com/alice/paper.git',
      remoteProtocols.HTTPS,
    ],
    ['http://127.0.0.1:3000/alice/paper.git', remoteProtocols.HTTP],
    ['git://git.example.com/alice/paper.git', remoteProtocols.OTHER],
    ['ext::git-remote-command paper', remoteProtocols.OTHER],
    ['file:///projects/paper.git', remoteProtocols.FILE],
    ['/projects/paper.git', remoteProtocols.FILE],
    ['../paper.git', remoteProtocols.FILE],
    ['./notes:old/paper', remoteProtocols.FILE],
    ['C:\\projects\\paper.git', remoteProtocols.FILE],
    ['C:/projects/paper.git', remoteProtocols.FILE],
  ])('reads %s as %s', (remoteUrl, expected) => {
    const protocol = getRemoteProtocol(remoteUrl);

    expect(protocol).toBe(expected);
  });
});

describe('parseSshUrlEffect', () => {
  it.each([
    ['git@git.example.com:alice/paper.git', 'alice/paper.git'],
    ['alice@git.example.com:alice/paper.git', 'alice/paper.git'],
    ['git.example.com:alice/paper.git', 'alice/paper.git'],
    ['git@Git.Example.com:alice/paper.git', 'alice/paper.git'],
    ['ssh://git@git.example.com/alice/paper.git', '/alice/paper.git'],
    ['ssh://git@git.example.com:2222/alice/paper.git', '/alice/paper.git'],
    ['ssh://git.example.com/alice/paper.git', '/alice/paper.git'],
    ['git+ssh://git@git.example.com/alice/paper.git', '/alice/paper.git'],
    ['ssh+git://git@git.example.com/alice/paper.git', '/alice/paper.git'],
    ['ssh://git@Git.Example.com/alice/paper.git', '/alice/paper.git'],
  ])('gives the host and the path of %s', (url, path) => {
    const sshUrl = Effect.runSync(parseSshUrlEffect(url));

    expect(sshUrl).toEqual({ host: 'git.example.com', path });
  });

  it.each([
    ['an HTTPS URL', 'https://git.example.com/alice/paper.git'],
    [
      'an HTTPS URL with a login',
      'https://alice:token@git.example.com/alice/paper.git',
    ],
    ['an HTTP URL with a port', 'http://127.0.0.1:3000/alice/paper.git'],
    ['a file URL', 'file:///projects/paper.git'],
    ['a relative path', 'alice/paper'],
    ['a relative path with a colon', './notes:old/paper'],
    ['an absolute path', '/projects/paper.git'],
    ['a Windows path', 'C:\\projects\\paper.git'],
    ['a Windows path with forward slashes', 'C:/projects/paper.git'],
    ['a remote helper address', 'ext::git-remote-command paper'],
    ['an SSH URL without a host', 'ssh:///alice/paper.git'],
    ['an empty string', ''],
  ])('fails with a validation error for %s', (_, url) => {
    const failure = Effect.runSync(Effect.flip(parseSshUrlEffect(url)));

    expect(failure).toBeInstanceOf(ValidationError);
  });
});

describe('removeCredentialsFromRemoteUrl', () => {
  it.each([
    [
      'https://alice:token@git.example.com/alice/paper.git',
      'https://git.example.com/alice/paper.git',
    ],
    [
      'https://token@git.example.com/alice/paper.git',
      'https://git.example.com/alice/paper.git',
    ],
    [
      'http://alice:token@127.0.0.1:3000/alice/paper.git',
      'http://127.0.0.1:3000/alice/paper.git',
    ],
    [
      'https://alice:to@ken@git.example.com/alice/paper.git',
      'https://git.example.com/alice/paper.git',
    ],
  ])('turns %s into %s', (remoteUrl, expected) => {
    const url = removeCredentialsFromRemoteUrl(remoteUrl);

    expect(url).toBe(expected);
  });

  it.each([
    'https://git.example.com/alice/paper.git',
    'https://git.example.com/@alice/paper.git',
    'git@git.example.com:alice/paper.git',
    '../paper.git',
  ])('leaves %s as it is', (remoteUrl) => {
    const url = removeCredentialsFromRemoteUrl(remoteUrl);

    expect(url).toBe(remoteUrl);
  });
});

// @vitest-environment node
import * as Effect from 'effect/Effect';

import { ValidationError } from '../../errors';
import {
  getGithubFullName,
  getGithubHttpsUrl,
  parseGithubFullNameEffect,
  parseGithubUrlEffect,
} from './index';

describe('parseGithubUrlEffect', () => {
  it.each([
    'git@github.com:alice/paper.git',
    'git@github.com:alice/paper',
    'git@github.com:/alice/paper.git',
    'ssh://git@github.com/alice/paper.git',
    'ssh://git@github.com:22/alice/paper.git',
    'https://github.com/alice/paper.git',
    'https://github.com/alice/paper',
    'https://github.com/alice/paper/',
    'https://alice:token@github.com/alice/paper.git',
    'https://GitHub.com/alice/paper.git',
  ])('gives the owner and the name in %s', (url) => {
    const repositoryId = Effect.runSync(parseGithubUrlEffect(url));

    expect(repositoryId).toEqual({ owner: 'alice', name: 'paper' });
  });

  it.each([
    ['an SSH URL on another host', 'git@git.example.com:alice/paper.git'],
    ['an HTTPS URL on another host', 'https://git.example.com/alice/paper.git'],
    [
      'a host that starts with github.com',
      'git@github.com.example.com:alice/paper.git',
    ],
    ['a host that ends with github.com', 'git@notgithub.com:alice/paper.git'],
    [
      'github.com in the path of another host',
      'https://git.example.com/github.com/alice/paper.git',
    ],
    [
      'github.com as the username for another host',
      'https://github.com@git.example.com/alice/paper.git',
    ],
    ['a URL without a repository', 'https://github.com/alice'],
    ['a page of a repository', 'https://github.com/alice/paper/issues'],
    ['a relative path', 'alice/paper'],
  ])('fails with a validation error for %s', (_, url) => {
    const failure = Effect.runSync(Effect.flip(parseGithubUrlEffect(url)));

    expect(failure).toBeInstanceOf(ValidationError);
  });
});

describe('parseGithubFullNameEffect', () => {
  it.each([
    ['alice/paper', { owner: 'alice', name: 'paper' }],
    ['alice-lab/paper.v2', { owner: 'alice-lab', name: 'paper.v2' }],
    ['alice_lab/my_paper', { owner: 'alice_lab', name: 'my_paper' }],
  ])('gives the owner and the name of %s', (fullName, expected) => {
    const repositoryId = Effect.runSync(parseGithubFullNameEffect(fullName));

    expect(repositoryId).toEqual(expected);
  });

  it.each([
    '',
    'paper',
    '/paper',
    'alice/',
    'alice/paper/issues',
    'alice/my paper',
  ])('fails with a validation error for %j', (fullName) => {
    const failure = Effect.runSync(
      Effect.flip(parseGithubFullNameEffect(fullName))
    );

    expect(failure).toBeInstanceOf(ValidationError);
  });
});

describe('getGithubFullName', () => {
  it('gives the owner and the name', () => {
    const fullName = getGithubFullName({ owner: 'alice', name: 'paper' });

    expect(fullName).toBe('alice/paper');
  });
});

describe('getGithubHttpsUrl', () => {
  it('gives the URL Git reads the repository from', () => {
    const url = getGithubHttpsUrl({ owner: 'alice', name: 'paper' });

    expect(url).toBe('https://github.com/alice/paper.git');
  });
});

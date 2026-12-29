// @vitest-environment node
import * as Effect from 'effect/Effect';

import { ValidationError } from '../../errors';
import {
  buildGithubHttpsUrl,
  buildGithubRepositoryId,
  parseGithubRepositoryIdEffect,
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
    const decomposedRepositoryId = Effect.runSync(parseGithubUrlEffect(url));

    expect(decomposedRepositoryId).toEqual({ owner: 'alice', name: 'paper' });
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

describe('parseGithubRepositoryIdEffect', () => {
  it.each([
    ['alice/paper', { owner: 'alice', name: 'paper' }],
    ['alice-lab/paper.v2', { owner: 'alice-lab', name: 'paper.v2' }],
    ['alice_lab/my_paper', { owner: 'alice_lab', name: 'my_paper' }],
  ])('gives the owner and the name of %s', (repositoryId, expected) => {
    const decomposedRepositoryId = Effect.runSync(
      parseGithubRepositoryIdEffect(repositoryId)
    );

    expect(decomposedRepositoryId).toEqual(expected);
  });

  it.each([
    '',
    'paper',
    '/paper',
    'alice/',
    'alice/paper/issues',
    'alice/my paper',
  ])('fails with a validation error for %j', (repositoryId) => {
    const failure = Effect.runSync(
      Effect.flip(parseGithubRepositoryIdEffect(repositoryId))
    );

    expect(failure).toBeInstanceOf(ValidationError);
  });
});

describe('buildGithubRepositoryId', () => {
  it('gives the owner and the name', () => {
    const repositoryId = buildGithubRepositoryId({
      owner: 'alice',
      name: 'paper',
    });

    expect(repositoryId).toBe('alice/paper');
  });
});

describe('buildGithubHttpsUrl', () => {
  it('gives the URL Git reads the repository from', () => {
    const url = buildGithubHttpsUrl({ owner: 'alice', name: 'paper' });

    expect(url).toBe('https://github.com/alice/paper.git');
  });
});

import { runGitCommand } from '../../src/modules/infrastructure/version-control/git-testing';
import { test } from '../shared/fixtures';
import { initRepositoryWithCommit } from '../shared/git';
import {
  expectErrorNotification,
  openProjectFolder,
  pushToRemoteBranch,
} from '../shared/helpers';

test.describe('a remote that uses an unsupported protocol', () => {
  test('pushing to an SSH remote that is not on GitHub says that only github.com is supported', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    initRepositoryWithCommit({
      repoDir: testProjectDir,
      message: 'first commit',
    });
    runGitCommand({
      args: ['remote', 'add', 'origin', 'git@git.example.com:alice/paper.git'],
      cwd: testProjectDir,
    });

    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });

    await pushToRemoteBranch({ window });

    await expectErrorNotification({
      window,
      message: 'SSH remotes are only supported for github.com.',
    });
  });
});

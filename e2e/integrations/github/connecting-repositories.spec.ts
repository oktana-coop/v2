import { runGitCommand } from '../../../src/modules/infrastructure/version-control/git-testing';
import { expect, test } from '../../shared/fixtures';
import { openProjectFolder } from '../../shared/helpers';
import { connectGithubRepository, createGithubRepository } from './helpers';
import { installGithubMock } from './mock';

const remoteName = 'origin';

test.describe('connecting a project to a GitHub repository', () => {
  test("the GitHub repository shows in the project settings and becomes the local project's remote", async ({
    electronApp,
    window,
    gitServer,
    testProjectDir,
  }) => {
    const githubRepository = createGithubRepository({
      gitServer,
      fullName: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    await installGithubMock({
      electronApp,
      account: { login: 'alice', repositories: [githubRepository] },
    });

    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });

    await connectGithubRepository({ window, repository: githubRepository });

    await expect(window.getByText('Connected to')).toContainText(
      githubRepository.fullName
    );
    const remoteUrl = runGitCommand({
      args: ['remote', 'get-url', remoteName],
      cwd: testProjectDir,
    });
    expect(remoteUrl).toBe(githubRepository.cloneUrl);
  });
});

import { expect, test } from '../../shared/fixtures';
import {
  mockPickFolder,
  openRichTextDocumentExpectingContent,
} from '../../shared/helpers';
import {
  cloneGithubRepository,
  cloneSelectedGithubRepository,
  createGithubRepository,
  getGithubRepositoryInput,
  getGithubRepositoryInputOption,
  openCloneFromGithubDialog,
  selectGithubRepository,
} from './helpers';
import { installGithubMock } from './mock';

test.describe('cloning from GitHub', () => {
  test('a cloned repository opens as a project with its documents', async ({
    electronApp,
    window,
    gitServer,
    emptyProjectDir: localProjectDir,
  }) => {
    const githubRepository = createGithubRepository({
      gitServer,
      fullName: 'alice/paper',
      files: { 'paper.md': '# Paper\n\nWe study how people write together.\n' },
    });

    await installGithubMock({
      electronApp,
      account: { login: 'alice', repositories: [githubRepository] },
    });

    await cloneGithubRepository({
      electronApp,
      window,
      repository: githubRepository,
      folderPath: localProjectDir,
    });

    await openRichTextDocumentExpectingContent({
      window,
      relativePath: 'paper.md',
      content: 'We study how people write together.',
    });
  });

  test('a repository that the long list leaves out is found by its name and cloned', async ({
    electronApp,
    window,
    gitServer,
    emptyProjectDir: localProjectDir,
  }) => {
    const githubRepository = createGithubRepository({
      gitServer,
      fullName: 'alice/paper',
      files: { 'paper.md': '# Paper\n\nWe study how people write together.\n' },
    });
    const moreRecentlyUpdatedRepositories = Array.from(
      { length: 120 },
      (_, index) => ({
        fullName: `alice/notes-${index + 1}`,
        cloneUrl: `https://github.invalid/alice/notes-${index + 1}.git`,
      })
    );

    await installGithubMock({
      electronApp,
      account: {
        login: 'alice',
        repositories: [...moreRecentlyUpdatedRepositories, githubRepository],
      },
    });

    await mockPickFolder({ electronApp, folderPath: localProjectDir });
    await openCloneFromGithubDialog({ window });

    await getGithubRepositoryInput({ window }).click();
    await expect(window.getByRole('option').first()).toBeVisible();
    await expect(
      getGithubRepositoryInputOption({
        window,
        fullName: githubRepository.fullName,
      })
    ).toHaveCount(0);

    await selectGithubRepository({
      window,
      fullName: githubRepository.fullName,
    });
    await cloneSelectedGithubRepository({ window });

    await openRichTextDocumentExpectingContent({
      window,
      relativePath: 'paper.md',
      content: 'We study how people write together.',
    });
  });

  test('a repository without the GitHub App offers to install it before and after cloning', async ({
    electronApp,
    window,
    gitServer,
    emptyProjectDir: localProjectDir,
  }) => {
    const installPageButton = { name: /open install page/i };
    const githubRepository = createGithubRepository({
      gitServer,
      fullName: 'alice/paper',
      files: { 'paper.md': '# Paper\n' },
    });

    await installGithubMock({
      electronApp,
      account: {
        login: 'alice',
        repositories: [{ ...githubRepository, appInstalled: false }],
      },
    });

    await mockPickFolder({ electronApp, folderPath: localProjectDir });
    await openCloneFromGithubDialog({ window });
    await selectGithubRepository({
      window,
      fullName: githubRepository.fullName,
    });

    await expect(
      window.getByRole('dialog').getByRole('button', installPageButton)
    ).toBeVisible();

    await cloneSelectedGithubRepository({ window });

    await expect(
      window
        .getByTestId('info-notification')
        .getByRole('button', installPageButton)
    ).toBeVisible();
  });
});

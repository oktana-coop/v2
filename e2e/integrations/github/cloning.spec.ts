import { test } from '../../shared/fixtures';
import { openRichTextDocumentExpectingContent } from '../../shared/helpers';
import { cloneGithubRepository, createGithubRepository } from './helpers';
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
});

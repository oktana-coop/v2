import { type ElectronApplication, type Page } from '@playwright/test';
import path from 'path';

import {
  commitToBareRepository,
  getCommitIdForRef,
  getCommitMessageForRef,
  type GitServer,
} from '../../../src/modules/infrastructure/version-control/git-testing';
import { expect, test } from '../../shared/fixtures';
import {
  commitChanges,
  expectErrorNotification,
  expectFileToContain,
  openRichTextDocumentExpectingContent,
  pullFromRemoteBranch,
  pushToRemoteBranch,
  typeInEditorAndWaitForDebounce,
} from '../../shared/helpers';
import { cloneGithubRepository, createGithubRepository } from './helpers';
import { installGithubMock } from './mock';

const cloneAliceResearchRepository = async ({
  electronApp,
  window,
  gitServer,
  localProjectDir,
}: {
  electronApp: ElectronApplication;
  window: Page;
  gitServer: GitServer;
  localProjectDir: string;
}) => {
  const githubRepository = createGithubRepository({
    gitServer,
    fullName: 'alice/research',
    files: {
      'paper.md': '# Paper\n\nWe study how people write together.\n',
    },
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

  return githubRepository;
};

const openPaper = ({ window }: { window: Page }) =>
  openRichTextDocumentExpectingContent({
    window,
    relativePath: 'paper.md',
    content: 'We study how people write together.',
  });

test.describe('pushing to GitHub', () => {
  test('a local commit reaches GitHub', async ({
    electronApp,
    window,
    gitServer,
    emptyProjectDir: localProjectDir,
  }) => {
    const githubRepository = await cloneAliceResearchRepository({
      electronApp,
      window,
      gitServer,
      localProjectDir,
    });

    await openPaper({ window });
    await typeInEditorAndWaitForDebounce({ window, text: ' in small groups' });
    await commitChanges({ window, message: 'extend the abstract' });

    await pushToRemoteBranch({ window });

    const localCommitId = getCommitIdForRef({
      repoDir: localProjectDir,
      ref: 'HEAD',
    });
    const localCommitMessage = getCommitMessageForRef({
      repoDir: localProjectDir,
      ref: 'HEAD',
    });
    await expect
      .poll(() =>
        getCommitIdForRef({ repoDir: githubRepository.repoDir, ref: 'main' })
      )
      .toBe(localCommitId);
    expect(localCommitMessage).toBe('extend the abstract');
  });
});

test.describe('pulling from GitHub', () => {
  test('a commit made on GitHub reaches the local project and the open document', async ({
    electronApp,
    window,
    gitServer,
    emptyProjectDir: localProjectDir,
  }) => {
    const githubRepository = await cloneAliceResearchRepository({
      electronApp,
      window,
      gitServer,
      localProjectDir,
    });

    await openPaper({ window });

    commitToBareRepository({
      repoDir: githubRepository.repoDir,
      files: {
        'paper.md':
          '# Paper\n\nWe study how people write together.\n\nWe thank the reviewers.\n',
      },
      message: 'Add acknowledgments',
    });

    await pullFromRemoteBranch({ window });

    await expect(window.locator('.ProseMirror')).toContainText(
      'We thank the reviewers.'
    );

    const localCommitId = getCommitIdForRef({
      repoDir: localProjectDir,
      ref: 'HEAD',
    });
    const githubCommitId = getCommitIdForRef({
      repoDir: githubRepository.repoDir,
      ref: 'main',
    });
    expect(localCommitId).toBe(githubCommitId);
  });

  // Skipped until isomorphic-git refuses the pull before it moves the branch.
  test.fixme('a pull that would overwrite uncommitted edits to the open document is refused and leaves the local branch as it was', async ({
    electronApp,
    window,
    gitServer,
    emptyProjectDir: localProjectDir,
  }) => {
    const githubRepository = await cloneAliceResearchRepository({
      electronApp,
      window,
      gitServer,
      localProjectDir,
    });

    await openPaper({ window });
    await typeInEditorAndWaitForDebounce({ window, text: ' in small groups' });
    await expectFileToContain({
      filePath: path.join(localProjectDir, 'paper.md'),
      text: 'in small groups',
    });
    const localCommitIdBeforePull = getCommitIdForRef({
      repoDir: localProjectDir,
      ref: 'HEAD',
    });

    commitToBareRepository({
      repoDir: githubRepository.repoDir,
      files: {
        'paper.md':
          '# Paper\n\nWe study how people write together.\n\nWe thank the reviewers.\n',
      },
      message: 'Add acknowledgments',
    });

    await pullFromRemoteBranch({ window });

    await expectErrorNotification({
      window,
      message:
        'An error happened when trying to pull changes from the remote project.',
    });
    await expect(window.locator('.ProseMirror')).toContainText(
      'in small groups'
    );

    const localCommitId = getCommitIdForRef({
      repoDir: localProjectDir,
      ref: 'HEAD',
    });
    const fetchedCommitId = getCommitIdForRef({
      repoDir: localProjectDir,
      ref: 'origin/main',
    });
    const githubCommitId = getCommitIdForRef({
      repoDir: githubRepository.repoDir,
      ref: 'main',
    });
    expect(localCommitId).toBe(localCommitIdBeforePull);
    // The pull got as far as fetching GitHub's commit before it was refused.
    expect(fetchedCommitId).toBe(githubCommitId);
  });
});

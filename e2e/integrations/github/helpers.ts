import {
  type ElectronApplication,
  expect,
  type Locator,
  type Page,
} from '@playwright/test';

import {
  createRepositoryOnServer,
  type Files,
  type GitServer,
} from '../../../src/modules/infrastructure/version-control/git-testing';
import {
  clickSettingsTab,
  mockPickFolder,
  navigateToSettings,
  openCommandPalette,
} from '../../shared/helpers';
import { type GithubRepositoryStub } from './mock';

export type GithubRepository = GithubRepositoryStub & {
  // The repository's folder on the Git server.
  repoDir: string;
};

export const createGithubRepository = ({
  gitServer,
  fullName,
  files,
}: {
  gitServer: GitServer;
  fullName: string;
  files: Files;
}): GithubRepository => {
  const repository = createRepositoryOnServer({
    server: gitServer,
    name: fullName,
    files,
  });

  return { fullName, cloneUrl: repository.url, repoDir: repository.dir };
};

export const signInToGithubInSettings = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await navigateToSettings({ window });
  await clickSettingsTab({ window, tabName: 'Sync' });
  await window.getByRole('button', { name: 'Connect' }).click();

  await expect(
    window.getByRole('button', { name: 'Disconnect' })
  ).toBeVisible();
};

export const getGithubRepositoryInput = ({
  window,
}: {
  window: Page;
}): Locator => window.getByRole('combobox', { name: /github repository/i });

export const getGithubRepositoryInputOption = ({
  window,
  fullName,
}: {
  window: Page;
  fullName: string;
}): Locator => window.getByRole('option', { name: fullName });

export const selectGithubRepository = async ({
  window,
  fullName,
}: {
  window: Page;
  fullName: string;
}): Promise<void> => {
  await getGithubRepositoryInput({ window }).fill(fullName);
  await getGithubRepositoryInputOption({ window, fullName }).click();
};

export const openCloneFromGithubDialog = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window
    .getByRole('button', { name: 'Clone from GitHub' })
    .first()
    .click();
  await window
    .getByRole('dialog')
    .getByRole('button', { name: 'Connect' })
    .click();
};

export const cloneSelectedGithubRepository = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByRole('button', { name: 'Select Local Folder' }).click();

  await window.waitForSelector('[data-testid="project-bottom-bar"]', {
    timeout: 15_000,
  });
};

export const cloneGithubRepository = async ({
  electronApp,
  window,
  repository,
  folderPath,
}: {
  electronApp: ElectronApplication;
  window: Page;
  repository: GithubRepositoryStub;
  folderPath: string;
}): Promise<void> => {
  await mockPickFolder({ electronApp, folderPath });

  await openCloneFromGithubDialog({ window });
  await selectGithubRepository({ window, fullName: repository.fullName });
  await cloneSelectedGithubRepository({ window });
};

export const connectGithubRepository = async ({
  window,
  repository,
}: {
  window: Page;
  repository: GithubRepositoryStub;
}): Promise<void> => {
  await openCommandPalette({ window });
  await window.getByRole('option', { name: 'Open Project Settings' }).click();
  await window.getByRole('button', { name: 'Connect' }).click();
  await selectGithubRepository({ window, fullName: repository.fullName });
  await window.getByRole('button', { name: 'Connect' }).click();
};

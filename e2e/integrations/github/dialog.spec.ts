import { withSystemClipboard } from '../../shared/clipboard-lock';
import { expect, test } from '../../shared/fixtures';
import {
  clearClipboard,
  clickSettingsTab,
  navigateToSettings,
  readClipboardText,
  recordOpenedExternalLinks,
} from '../../shared/helpers';
import { installGithubMock } from './mock';

const userCode = 'WDJB-MJHT';
const verificationUri = 'https://example.com/device';

test.describe('the GitHub sign-in dialog', () => {
  test('clicking the code copies it, and Open GitHub opens the page to enter it', async ({
    electronApp,
    window,
  }) => {
    await installGithubMock({
      electronApp,
      account: { login: 'alice', repositories: [] },
      authorization: 'pending',
      userCode,
      verificationUri,
    });

    const readOpenedExternalLinks = await recordOpenedExternalLinks({
      electronApp,
    });

    await navigateToSettings({ window });
    await clickSettingsTab({ window, tabName: 'Sync' });

    await window.getByRole('button', { name: 'Connect' }).click();

    await expect(window.getByText('GitHub Integration')).toBeVisible();
    const copyButton = window.getByRole('button', {
      name: new RegExp(userCode),
    });
    await expect(copyButton).toBeVisible();

    // From clearing the clipboard until the code is read from it.
    await withSystemClipboard(async () => {
      await clearClipboard({ electronApp });
      await copyButton.click();
      await expect
        .poll(() => readClipboardText({ electronApp }), { timeout: 2_000 })
        .toBe(userCode);
    });

    await window.getByRole('link', { name: /Open GitHub/ }).click();
    await expect
      .poll(readOpenedExternalLinks, { timeout: 2_000 })
      .toContain(verificationUri);
  });

  test('Cancel closes the dialog', async ({ electronApp, window }) => {
    await installGithubMock({
      electronApp,
      account: { login: 'alice', repositories: [] },
      authorization: 'pending',
    });

    await navigateToSettings({ window });
    await clickSettingsTab({ window, tabName: 'Sync' });

    await window.getByRole('button', { name: 'Connect' }).click();

    const dialogTitle = window.getByText('GitHub Integration');
    await expect(dialogTitle).toBeVisible();

    await window.getByRole('button', { name: 'Cancel' }).click();

    // Dialog only hides after the cancel IPC round-trip clears the verification
    // info, so this implicitly exercises the full cancellation path.
    await expect(dialogTitle).toBeHidden();
  });
});

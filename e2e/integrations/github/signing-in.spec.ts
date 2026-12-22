import { expect, test } from '../../shared/fixtures';
import { signInToGithubInSettings } from './helpers';
import { installGithubMock } from './mock';

test.describe('signing in to GitHub', () => {
  test('the settings show the account once signed in', async ({
    electronApp,
    window,
  }) => {
    await installGithubMock({
      electronApp,
      account: { login: 'alice', repositories: [] },
    });

    await signInToGithubInSettings({ window });

    await expect(window.getByText('Connected as alice')).toBeVisible();
  });

  test('the settings offer to connect again after disconnecting', async ({
    electronApp,
    window,
  }) => {
    await installGithubMock({
      electronApp,
      account: { login: 'alice', repositories: [] },
    });

    await signInToGithubInSettings({ window });

    await window.getByRole('button', { name: 'Disconnect' }).click();

    await expect(window.getByRole('button', { name: 'Connect' })).toBeVisible();
    await expect(window.getByText('Connected as alice')).toBeHidden();
  });
});

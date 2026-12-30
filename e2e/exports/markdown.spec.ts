import fs from 'fs';
import path from 'path';

import { withSystemClipboard } from '../shared/clipboard-lock';
import { expect, test } from '../shared/fixtures';
import {
  clearClipboard,
  openHelloMd,
  openProjectFolder,
  readClipboardText,
  runPaletteAction,
} from '../shared/helpers';

test.describe('copy as markdown', () => {
  test('copies the whole document as Markdown to the clipboard', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });

    // From clearing the clipboard until reading what was copied.
    const clipboardText = await withSystemClipboard(async () => {
      await clearClipboard({ electronApp });

      await runPaletteAction({ window, actionName: 'Copy as Markdown' });

      // The success notification confirms the clipboard write completed
      await expect(window.getByText('Copied to Clipboard')).toBeVisible({
        timeout: 10_000,
      });

      return readClipboardText({ electronApp });
    });

    expect(clipboardText).toContain('# Hello');
    expect(clipboardText).toContain('This is a test document.');
  });

  test('copies the front matter with the document', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '---\ntitle: Hello\ndraft: true\n---\n\n# Hello\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });

    // From clearing the clipboard until reading what was copied.
    const copiedText = await withSystemClipboard(async () => {
      await clearClipboard({ electronApp });

      await runPaletteAction({ window, actionName: 'Copy as Markdown' });

      await expect(window.getByText('Copied to Clipboard')).toBeVisible({
        timeout: 10_000,
      });

      return readClipboardText({ electronApp });
    });

    // Text on the Windows clipboard has CRLF line endings.
    const clipboardText = copiedText.replace(/\r\n/g, '\n');
    expect(clipboardText).toMatch(/^---\ntitle: Hello\ndraft: true\n---\n/);
    expect(clipboardText).toContain('# Hello');
  });
});

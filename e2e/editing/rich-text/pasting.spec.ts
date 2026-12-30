import { withSystemClipboard } from '../../shared/clipboard-lock';
import { expect, test } from '../../shared/fixtures';
import {
  clearRichTextEditor,
  clickInRichTextEditor,
  expectErrorNotification,
  modKey,
  pasteMarkdown,
} from '../../shared/helpers';
import {
  markdownWithAttributes,
  setupEditor,
  writeAndOpenHelloMd,
} from './helpers';

test.describe('paste markdown', () => {
  test('paste heading and paragraph', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({ window, text: '# Heading\n\nSome paragraph' });

    await expect(window.locator('.ProseMirror h1')).toContainText('Heading');
    await expect(window.locator('.ProseMirror p')).toContainText(
      'Some paragraph'
    );
  });

  test('paste bullet list', async ({ electronApp, window, testProjectDir }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({ window, text: '- item 1\n- item 2' });

    await expect(window.locator('.ProseMirror ul')).toBeVisible();
    await expect(window.locator('.ProseMirror li')).toHaveCount(2);
  });

  test('paste bold and italic marks', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({ window, text: '**bold** and *italic*' });

    await expect(window.locator('.ProseMirror strong')).toContainText('bold');
    await expect(window.locator('.ProseMirror em')).toContainText('italic');
  });

  test('pasting a table inserts it as raw Markdown', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({
      window,
      text: '# Heading\n\n| a | b |\n|---|---|\n| 1 | 2 |\n',
    });

    await expect(window.locator('.ProseMirror h1')).toContainText('Heading');
    await expect(
      window.locator('.ProseMirror pre[data-raw-format="markdown"]')
    ).toContainText('| 1   | 2   |');
  });

  test('pasting a table with a footnote shows an error saying the editor can not show it yet', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({
      window,
      text: '# Heading\n\n| a | b[^1] |\n|---|---|\n| 1 | 2 |\n\n[^1]: A note.\n',
    });

    await expectErrorNotification({
      window,
      message:
        "The editor can't show footnotes in tables, definition lists or line blocks yet.",
    });
    await expect(window.locator('.ProseMirror h1')).toHaveCount(0);
  });
});

test.describe('copies of content with ids', () => {
  test('pasting content twice keeps its ids on the first copy only', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: markdownWithAttributes,
    });

    await clickInRichTextEditor({ target: window.locator('.ProseMirror') });
    await window.keyboard.press(`${modKey}+a`);
    const headings = window.locator('.ProseMirror h2');

    // From the copy until the second pasted copy shows.
    await withSystemClipboard(async () => {
      await window.keyboard.press(`${modKey}+c`);
      // Over the selection, so the caret is left at the end of the document.
      await window.keyboard.press(`${modKey}+v`);
      await expect
        .poll(() => window.evaluate(() => getSelection()?.isCollapsed))
        .toBe(true);
      await window.keyboard.press(`${modKey}+v`);

      await expect(headings).toHaveText(['Getting started', 'Getting started']);
    });

    await expect(headings.first()).toHaveAttribute('data-pandoc-id', 'setup');
    await expect(headings.last()).not.toHaveAttribute('data-pandoc-id');
    await expect(
      window.locator('.ProseMirror h2[data-pandoc-classes="intro"]')
    ).toHaveCount(2);

    const links = window.locator('.ProseMirror a');
    await expect(links).toHaveText(['guide', 'guide']);
    await expect(links.first()).toHaveAttribute('data-pandoc-id', 'guide');
    await expect(links.last()).not.toHaveAttribute('data-pandoc-id');
    await expect(
      window.locator('.ProseMirror a[data-pandoc-classes="external"]')
    ).toHaveCount(2);
  });
});

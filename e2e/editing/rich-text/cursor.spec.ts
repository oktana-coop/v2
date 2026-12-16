import { expect, test } from '../../shared/fixtures';
import { writeAndOpenHelloMd } from './helpers';

test.describe('cursor', () => {
  test('a click on a paragraph puts the cursor in it', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: 'one\n\ntwo\n\nthree\n',
    });
    const paragraphs = window.locator('.ProseMirror p');

    await paragraphs.nth(2).click();
    await window.keyboard.type(' typed');

    await expect(paragraphs).toHaveText(['one', 'two', 'three typed']);
  });

  test('a click in the empty area below a short document focuses the editor', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: 'one\n',
    });
    const editor = window.locator('.ProseMirror');

    // The middle of the area around the editor, which a one-line document
    // doesn't reach.
    await window.locator('div:has(> #editor)').click();

    await expect(editor).toBeFocused();
    await window.keyboard.type('typed ');
    await expect(editor.locator('p')).toHaveText('typed one');
  });
});

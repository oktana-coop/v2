import fs from 'fs';
import path from 'path';

import { expect, test } from '../../shared/fixtures';
import {
  expectFileToContain,
  focusParagraph,
  lineEndKey,
  modKey,
  openHelloMd,
  openProjectFolder,
} from '../../shared/helpers';

const writeAndOpenHelloMd = async ({
  electronApp,
  window,
  testProjectDir,
  markdown,
}: {
  electronApp: Parameters<typeof openProjectFolder>[0]['electronApp'];
  window: Parameters<typeof openProjectFolder>[0]['window'];
  testProjectDir: string;
  markdown: string;
}): Promise<string> => {
  const helloPath = path.join(testProjectDir, 'hello.md');
  fs.writeFileSync(helloPath, markdown, 'utf8');
  await openProjectFolder({
    electronApp,
    window,
    folderPath: testProjectDir,
  });
  await openHelloMd({ window });
  return helloPath;
};

test.describe('notes', () => {
  test('a document shows its notes linked to their references and saves them unchanged', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown:
        '# Hello\n\nfirst.[^1] second.[^2]\n\n[^1]: note one\n\n[^2]: note two\n',
    });

    const editor = window.locator('.ProseMirror');
    await expect(editor.locator('a.note-ref[data-note-id="1"]')).toHaveText(
      '1'
    );
    await expect(editor.locator('a.note-ref[data-note-id="2"]')).toHaveText(
      '2'
    );
    await expect(editor.locator('#note-1-ref')).toHaveAttribute(
      'href',
      '#note-1'
    );
    await expect(
      editor.locator('div.note-content[data-note-id="1"]#note-1')
    ).toContainText('note one');
    await expect(
      editor.locator('div.note-content[data-note-id="2"]#note-2')
    ).toContainText('note two');

    await editor.click();
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' edited');

    await expectFileToContain({ filePath: helloPath, text: '# Hello edited' });
    const markdown = fs.readFileSync(helloPath, 'utf8');
    expect(markdown).toContain('first.[^1] second.[^2]');
    expect(markdown).toContain('[^1]: note one');
    expect(markdown).toContain('[^2]: note two');
  });

  test('inserting a note before another numbers it first and renumbers the other', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: '# Hello\n\nfirst[^1]\n\n[^1]: note one\n',
    });

    await focusParagraph({ window });
    await window.keyboard.press('Home');
    await window.keyboard.type('zero');
    await window.keyboard.press(`${modKey}+Alt+f`);

    const editor = window.locator('.ProseMirror');
    await expect(editor.locator('a.note-ref')).toHaveText(['1', '2']);
    await expect(
      editor.locator('div.note-content[data-note-id="1"]')
    ).toContainText('footnote text');
    await expect(
      editor.locator('div.note-content[data-note-id="2"]')
    ).toContainText('note one');

    await expectFileToContain({ filePath: helloPath, text: '[^2]: note one' });
    const markdown = fs.readFileSync(helloPath, 'utf8');
    expect(markdown).toContain('zero[^1]');
    expect(markdown).toContain('first[^2]');
    expect(markdown).toContain('[^1]: footnote text');
  });

  test('deleting a note reference deletes its note and renumbers the rest', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown:
        '# Hello\n\nfirst[^1]\n\nsecond[^2]\n\n[^1]: note one\n\n[^2]: note two\n',
    });

    await focusParagraph({ window });
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type('x');
    await window.keyboard.press('Backspace');
    await window.keyboard.press('Backspace');

    const editor = window.locator('.ProseMirror');
    await expect(editor.locator('a.note-ref')).toHaveText(['1']);
    await expect(
      editor.locator('div.note-content[data-note-id="1"]')
    ).toContainText('note two');
    await expect(editor).not.toContainText('note one');

    await expectFileToContain({ filePath: helloPath, text: '[^1]: note two' });
    const markdown = fs.readFileSync(helloPath, 'utf8');
    expect(markdown).not.toContain('note one');
    expect(markdown).not.toContain('[^2]');
  });
});

import fs from 'fs';
import path from 'path';

import { expect, test } from '../shared/fixtures';
import {
  clearRichTextEditor,
  expectErrorNotification,
  expectFigureImageRendered,
  expectFileToContain,
  expectNoErrorNotification,
  focusAndTypeInRichTextEditor,
  insertImageFromToolbar,
  mockPickFile,
  openHelloMd,
  openPlainTextDocument,
  openProjectFolder,
  plainTextEditor,
  plainTextEditorLines,
  PNG_1x1,
  returnToRichTextEditor,
  seedExternalImage,
  selectFirstCommit,
  typeAtEndOfPlainTextDocument,
  typeInEditorAndWaitForDebounce,
  typeInParagraphAndWaitForDebounce,
} from '../shared/helpers';

test.describe('a rich-text document', () => {
  test('disk write: typed content is saved to the .md file', async ({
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

    await focusAndTypeInRichTextEditor({ window, text: ' persisted' });

    await expectFileToContain({
      filePath: path.join(testProjectDir, 'hello.md'),
      text: 'persisted',
    });
  });

  test('markdown round-trip: typed content survives a window reload', async ({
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

    // Verify the markdown h1 renders as a heading in ProseMirror
    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello'
    );

    // Append to the heading
    await typeInEditorAndWaitForDebounce({
      window,
      text: ' roundtrip',
      waitFor: 700,
    });

    // Reload the window — forces a cold load from disk
    await window.reload();

    // Re-open the project and hello.md
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });

    // The heading with the appended text must survive the round-trip
    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello roundtrip'
    );
  });

  test('outside edit: changing the .md file shows up in the open editor', async ({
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

    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello'
    );

    // Stands in for the user editing the file in another editor.
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '# Hello from outside\n',
      'utf8'
    );

    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello from outside',
      { timeout: 5_000 }
    );
  });

  test('outside save through a temporary file shows up in the open editor', async ({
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

    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello'
    );

    // Many editors save by writing a temporary file and renaming it over the
    // original.
    const temporaryPath = path.join(testProjectDir, '.hello.md.swp');
    fs.writeFileSync(temporaryPath, '# Hello saved elsewhere\n', 'utf8');
    fs.renameSync(temporaryPath, path.join(testProjectDir, 'hello.md'));

    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello saved elsewhere',
      { timeout: 5_000 }
    );
  });

  test('typing keeps the order of the front matter keys', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = path.join(testProjectDir, 'hello.md');
    fs.writeFileSync(
      helloPath,
      '---\ntitle: Hello\ndate: 2025-09-04\nauthor: Ada\n---\n\n# Hello\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });

    await focusAndTypeInRichTextEditor({ window, text: ' world' });

    await expectFileToContain({
      filePath: helloPath,
      text: '---\ntitle: Hello\ndate: 2025-09-04\nauthor: Ada\n---\n\n# Hello world',
    });
  });

  test('outside edit: changed front matter is kept when typing afterwards', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = path.join(testProjectDir, 'hello.md');
    fs.writeFileSync(helloPath, '---\ntitle: Hello\n---\n\n# Hello\n', 'utf8');
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });
    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello'
    );

    // Stands in for the user editing the file in another editor.
    fs.writeFileSync(
      helloPath,
      '---\ntitle: Changed outside\nstatus: draft\n---\n\n# Hello from outside\n',
      'utf8'
    );
    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello from outside',
      { timeout: 5_000 }
    );

    await focusAndTypeInRichTextEditor({ window, text: ' and inside' });

    await expectFileToContain({
      filePath: helloPath,
      text: '---\ntitle: Changed outside\nstatus: draft\n---\n\n# Hello from outside and inside',
    });
  });

  test('a document whose front matter is not valid YAML opens, and typing keeps the front matter as it was', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = path.join(testProjectDir, 'hello.md');
    fs.writeFileSync(
      helloPath,
      '---\ntitle: Hello\nauthor Ada: x: y\n---\n\n# Hello\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });

    await focusAndTypeInRichTextEditor({ window, text: ' world' });

    await expectFileToContain({
      filePath: helloPath,
      text: '---\ntitle: Hello\nauthor Ada: x: y\n---\n\n# Hello world',
    });
    await expectNoErrorNotification({ window });
  });

  test('opening a document with a table shows the table as raw Markdown', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '# Hello\n\n| a | b |\n|---|---|\n| 1 | 2 |\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });

    await expect(
      window.locator('.ProseMirror pre[data-raw-format="markdown"]')
    ).toContainText('| 1   | 2   |');
    await expectNoErrorNotification({ window });
  });

  test('opening a document with a footnote in a table shows an error saying the editor can not show it yet', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '# Hello\n\n| a | b[^1] |\n|---|---|\n| 1 | 2 |\n\n[^1]: A note.\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    // The editor can't read the document, so it doesn't wait for one.
    await window.getByText('hello').click();

    await expectErrorNotification({
      window,
      message:
        "The editor can't show footnotes in tables, definition lists or line blocks yet.",
    });
  });

  test('opening a document with math shows an error saying the editor can not show math yet', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '# Hello\n\nEnergy is $E = mc^2$.\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    // The editor can't read the document, so it doesn't wait for one.
    await window.getByText('hello').click();

    await expectErrorNotification({
      window,
      message: "The editor can't show math yet.",
    });
  });

  test('opening a document with HTML in a paragraph shows an error saying the editor can not show it yet', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '# Hello\n\nSome <b>bold</b> text.\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    // The editor can't read the document, so it doesn't wait for one.
    await window.getByText('hello').click();

    await expectErrorNotification({
      window,
      message: "The editor can't show embedded HTML or LaTeX yet.",
    });
  });

  test('opening a document with a footnote in its front matter shows an error saying the editor can not show it yet', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '---\ntitle: Hello[^1]\n---\n\n# Hello\n\n[^1]: A note.\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    // The editor can't read the document, so it doesn't wait for one.
    await window.getByText('hello').click();

    await expectErrorNotification({
      window,
      message: "The editor can't show footnotes in the document metadata yet.",
    });
  });

  test('a document with an empty code block opens and saves', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'hello.md'),
      '# Hello\n\nThis is a test document.\n\n``` plaintext\n```\n',
      'utf8'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });
    await expect(window.locator('.ProseMirror pre')).toBeVisible();

    await typeInParagraphAndWaitForDebounce({ window, text: ' persisted' });

    await expectFileToContain({
      filePath: path.join(testProjectDir, 'hello.md'),
      text: 'This is a test document. persisted\n\n``` plaintext\n```\n',
    });
    await expectNoErrorNotification({ window });
  });

  test('editing after a trip through history keeps every edit', async ({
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

    await typeInEditorAndWaitForDebounce({
      window,
      text: ' hello',
      waitFor: 500,
    });

    // Leaving for the history view and back remounts the editor.
    await selectFirstCommit({ window, commitMessage: 'Set up versioning' });
    await expect(window.locator('.ProseMirror')).toBeVisible({
      timeout: 2_000,
    });
    await returnToRichTextEditor({ window });

    await expect(window.locator('.ProseMirror').locator('h1')).toHaveText(
      'Hello hello',
      { timeout: 2_000 }
    );

    await focusAndTypeInRichTextEditor({ window, text: ' world' });

    await expectFileToContain({
      filePath: path.join(testProjectDir, 'hello.md'),
      text: 'Hello hello world',
    });
  });

  test('an inserted image is written to markdown and survives a reload', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const externalImage = seedExternalImage('photo.png', PNG_1x1);

    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });
    await clearRichTextEditor({ window });

    await mockPickFile({ electronApp, filePath: externalImage });
    await insertImageFromToolbar(window);
    // Let the debounced save flush the figure to hello.md.
    await window.waitForTimeout(600);

    // The figure serializes back to a Markdown image reference on disk.
    const md = fs.readFileSync(path.join(testProjectDir, 'hello.md'), 'utf8');
    expect(md).toContain('](assets/photo.png)');

    await window.reload();
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openHelloMd({ window });
    await window.waitForSelector('.ProseMirror figure img', { timeout: 2_000 });

    await expectFigureImageRendered({ window });

    fs.rmSync(path.dirname(externalImage), { recursive: true, force: true });
  });
});

test.describe('a plain-text document', () => {
  test('typed text is saved to the file', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openPlainTextDocument({ window, name: 'config.json' });

    await typeAtEndOfPlainTextDocument({
      window,
      text: '{ "other": "value" }',
    });

    await expect
      .poll(() =>
        fs.readFileSync(path.join(testProjectDir, 'config.json'), 'utf8')
      )
      .toBe('{ "key": "value" }\n{ "other": "value" }');
  });

  test('a file with Windows line endings keeps them when edited', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    fs.writeFileSync(
      path.join(testProjectDir, 'notes.txt'),
      'first line\r\nsecond line\r\n'
    );
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openPlainTextDocument({ window, name: 'notes.txt' });

    await typeAtEndOfPlainTextDocument({ window, text: 'third line' });

    await expect
      .poll(() =>
        fs.readFileSync(path.join(testProjectDir, 'notes.txt'), 'utf8')
      )
      .toBe('first line\r\nsecond line\r\nthird line');
  });

  test('outside edit: changing the file shows up in the open editor', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openProjectFolder({
      electronApp,
      window,
      folderPath: testProjectDir,
    });
    await openPlainTextDocument({ window, name: 'config.json' });
    await expect(plainTextEditor({ window })).toContainText('"key"');

    // Stands in for the user editing the file in another editor.
    fs.writeFileSync(
      path.join(testProjectDir, 'config.json'),
      '{ "key": "changed outside" }\n'
    );

    await expect
      .poll(() => plainTextEditorLines({ window }).allTextContents(), {
        timeout: 5_000,
      })
      .toEqual(['{ "key": "changed outside" }', '']);
  });
});

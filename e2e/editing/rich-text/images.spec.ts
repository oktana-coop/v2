import * as fs from 'node:fs';
import * as path from 'node:path';

import { type Page } from '@playwright/test';

import { withSystemClipboard } from '../../shared/clipboard-lock';
import { expect, test } from '../../shared/fixtures';
import {
  clearRichTextEditor,
  clickInRichTextEditor,
  expectFigureImageRendered,
  expectFileToContain,
  expectNodeToBeSelected,
  grayPng,
  insertImageFromToolbar,
  lineEndKey,
  mockPickFile,
  modKey,
  openHelloMd,
  openProjectFolder,
  pasteMarkdown,
  PNG_1x1,
  seedExternalImage,
} from '../../shared/helpers';
import { setupEditor, writeAndOpenHelloMd } from './helpers';

// ProseMirror puts a separator image of its own after a figure's image.
const figureImage = 'img:not(.ProseMirror-separator)';

// Opens hello.md with the given Markdown, next to an image it can reference as `assets/photo.png`.
const openHelloMdWithPhoto = async ({
  electronApp,
  window,
  testProjectDir,
  markdown,
}: Parameters<typeof writeAndOpenHelloMd>[0]): Promise<string> => {
  fs.mkdirSync(path.join(testProjectDir, 'assets'));
  fs.writeFileSync(
    path.join(testProjectDir, 'assets', 'photo.png'),
    grayPng({ width: 320, height: 200 })
  );

  return writeAndOpenHelloMd({
    electronApp,
    window,
    testProjectDir,
    markdown,
  });
};

test.describe('figure', () => {
  test('clicking below the figure lands the cursor in the trailing paragraph', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({
      window,
      text: `# Foo\n\n![hide-the-pain-harold](assets/hide-the-pain-harold.jpg)\n`,
    });

    const figure = window.locator('.ProseMirror figure');
    await expect(figure).toHaveCount(1);

    // Click below the figure (where the trailing paragraph lives) and type.
    const figureBox = await figure.first().boundingBox();
    expect(figureBox).toBeTruthy();
    if (!figureBox) return;
    await window.mouse.click(
      figureBox.x + 20,
      figureBox.y + figureBox.height + 20
    );
    await window.keyboard.type('typed below figure');

    // The text must land in the trailing paragraph (the <p> right after the
    // <figure>) — not inside the figure, where PM's textblock-rendering
    // artifacts used to capture clicks.
    await expect(window.locator('.ProseMirror figure + p').first()).toHaveText(
      'typed below figure'
    );
    // The cursor didn't land inside the figure, so no text leaked into it.
    await expect(figure.first()).not.toContainText('typed below figure');
  });

  test('copies an image picked from outside the project and renders it', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    // The picked file lives outside the project, so it must be copied
    // into the assets folder (not referenced in place).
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

    // The asset was copied into the project's assets folder, byte-for-byte.
    const copiedPath = path.join(testProjectDir, 'assets', 'photo.png');
    expect(fs.existsSync(copiedPath)).toBe(true);
    expect(fs.readFileSync(copiedPath)).toEqual(PNG_1x1);

    await expectFigureImageRendered({ window });

    fs.rmSync(path.dirname(externalImage), { recursive: true, force: true });
  });
});

test.describe('figure caption', () => {
  const clickCaptionButton = async ({ window }: { window: Page }) => {
    const figure = window.locator('.ProseMirror figure');
    const controls = figure.locator('div[contenteditable="false"]');
    await figure.hover();
    // The figure's controls show while it is hovered.
    await expect
      .poll(() =>
        controls.evaluate((element) =>
          Number(getComputedStyle(element).opacity)
        )
      )
      .toBeGreaterThan(0);
    await figure.getByRole('button', { name: 'Caption' }).click();
  };

  test('adds a caption with the button on the image and saves it to the Markdown file', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![](assets/photo.png)\n',
    });
    const caption = window.locator('.ProseMirror figure figcaption');
    await expect(caption).toHaveCount(0);

    await clickCaptionButton({ window });
    await expect(caption).toContainText('Write a caption…');
    await window.keyboard.type('a caption');

    await expect(caption).toHaveText('a caption');
    await expectFileToContain({
      filePath: helloPath,
      text: '![a caption](assets/photo.png)',
    });
  });

  test('reads and displays a formatted caption from the source file and saves an edit to it', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a *formatted* caption](assets/photo.png)\n',
    });
    const caption = window.locator('.ProseMirror figure figcaption');
    await expect(caption).toHaveText('a formatted caption');
    await expect(caption.locator('em')).toHaveText('formatted');

    // The button puts the cursor at the caption's end.
    await clickCaptionButton({ window });
    await window.keyboard.type(' edited');

    await expectFileToContain({
      filePath: helloPath,
      text: '![a *formatted* caption edited](assets/photo.png)',
    });
  });

  test('removes a caption left empty and saves the image without one', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a caption](assets/photo.png)\n\nbelow\n',
    });
    const caption = window.locator('.ProseMirror figure figcaption');

    // A triple click selects the caption's text.
    await caption.click({ clickCount: 3 });
    await window.keyboard.press('Backspace');
    await expect(caption).toContainText('Write a caption…');
    await clickInRichTextEditor({
      target: window.locator('.ProseMirror figure + p'),
    });

    await expect(caption).toHaveCount(0);
    await expect(
      window.locator(`.ProseMirror figure ${figureImage}`)
    ).toHaveCount(1);
    await expectFileToContain({
      filePath: helloPath,
      text: '![](assets/photo.png)',
    });
  });

  test('puts an image inserted from an empty caption below the figure and removes the caption', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![](assets/photo.png)\n',
    });
    const externalImage = seedExternalImage('second.png', PNG_1x1);
    const caption = window.locator('.ProseMirror figure figcaption');

    await clickCaptionButton({ window });
    await expect(caption).toContainText('Write a caption…');
    await mockPickFile({ electronApp, filePath: externalImage });
    await insertImageFromToolbar(window);

    await expect(window.locator('.ProseMirror figure')).toHaveCount(2);
    await expect(caption).toHaveCount(0);
    await expectFileToContain({
      filePath: helloPath,
      text: '![](assets/photo.png)\n\n![](assets/second.png)',
    });

    fs.rmSync(path.dirname(externalImage), { recursive: true, force: true });
  });

  test('Enter in a caption moves the cursor to the paragraph below the figure', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a caption](assets/photo.png)\n',
    });

    await clickCaptionButton({ window });
    await window.keyboard.press('Enter');
    await window.keyboard.type('typed below');

    await expect(window.locator('.ProseMirror figure + p')).toHaveText(
      'typed below'
    );
    await expect(window.locator('.ProseMirror figure figcaption')).toHaveText(
      'a caption'
    );
  });

  test('a copied figure is pasted with its caption', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a caption](assets/photo.png)\n',
    });
    const figures = window.locator('.ProseMirror figure');

    await figures.locator(figureImage).click();
    await expectNodeToBeSelected({ node: figures });

    // From the copy until the pasted figure shows.
    await withSystemClipboard(async () => {
      await window.keyboard.press(`${modKey}+c`);
      // The empty paragraph the editor keeps below a figure that ends
      // the document.
      await clickInRichTextEditor({
        target: window.locator('.ProseMirror figure + p'),
      });
      await window.keyboard.press(`${modKey}+v`);

      await expect(figures.locator('figcaption')).toHaveText([
        'a caption',
        'a caption',
      ]);
    });

    await expect(figures.locator(figureImage)).toHaveCount(2);
  });
});

test.describe('Backspace and Delete around a figure', () => {
  test('Backspace from below selects a figure without a caption, and a second Backspace removes it', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await setupEditor({ electronApp, window, testProjectDir });
    await clearRichTextEditor({ window });

    await pasteMarkdown({
      window,
      text: `# Foo\n\n![](assets/one.jpg)\n`,
    });

    const figure = window.locator('.ProseMirror figure');
    await expect(figure).toHaveCount(1);

    // The empty paragraph the editor keeps below a figure that ends the document.
    await clickInRichTextEditor({
      target: window.locator('.ProseMirror figure + p'),
    });

    await window.keyboard.press('Backspace');
    await expectNodeToBeSelected({ node: figure });
    await expect(window.locator('.ProseMirror figure + p')).toHaveCount(1);

    await window.keyboard.press('Backspace');
    await expect(figure).toHaveCount(0);
  });

  test('Backspace at the start of a paragraph below a figure without a caption selects the figure', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![](assets/photo.png)\n\nbelow\n',
    });
    const figure = window.locator('.ProseMirror figure');

    // Enter on a selected figure puts the cursor at the start of the paragraph below it.
    await figure.locator(figureImage).click();
    await expectNodeToBeSelected({ node: figure });
    await window.keyboard.press('Enter');
    await expect(figure).not.toHaveClass(/ProseMirror-selectednode/);

    await window.keyboard.press('Backspace');

    await expectNodeToBeSelected({ node: figure });
    await expect(window.locator('.ProseMirror')).toContainText('below');
  });

  test('Delete at the end of a paragraph above a figure selects the figure', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: 'above\n\n![a caption](assets/photo.png)\n',
    });
    const figure = window.locator('.ProseMirror figure');
    const paragraphAbove = window.locator('.ProseMirror > p').first();

    // A click on the middle of the short paragraph puts the cursor at its end.
    await clickInRichTextEditor({ target: paragraphAbove });
    await window.keyboard.press('Delete');

    await expectNodeToBeSelected({ node: figure });
    await expect(paragraphAbove).toHaveText('above');
    await expect(figure.locator('figcaption')).toHaveText('a caption');
  });

  test("Backspace below a figure with a caption moves the cursor to the caption's end", async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a caption](assets/photo.png)\n',
    });

    // The empty paragraph the editor keeps below a figure that ends the document.
    await clickInRichTextEditor({
      target: window.locator('.ProseMirror figure + p'),
    });
    await window.keyboard.press('Backspace');
    await window.keyboard.type(' typed');

    await expect(window.locator('.ProseMirror figure figcaption')).toHaveText(
      'a caption typed'
    );
  });

  test('a click on the image selects the figure, and Backspace deletes it with its caption', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a caption](assets/photo.png)\n\nbelow\n',
    });
    const figure = window.locator('.ProseMirror figure');

    await figure.locator(figureImage).click();
    await expectNodeToBeSelected({ node: figure });
    await window.keyboard.press('Backspace');

    await expect(figure).toHaveCount(0);
    await expect(window.locator('.ProseMirror')).not.toContainText('a caption');
    await expect(window.locator('.ProseMirror')).toContainText('below');
  });
});

test.describe('an empty line between two figures', () => {
  // Enter on a selected figure puts the cursor in a new, empty line below it.
  const addEmptyLineBelowFirstFigure = async ({ window }: { window: Page }) => {
    const firstFigure = window.locator('.ProseMirror figure').first();
    await firstFigure.locator(figureImage).click();
    await expectNodeToBeSelected({ node: firstFigure });
    await window.keyboard.press('Enter');

    // The new line, and the empty paragraph the editor keeps below a figure that ends the document.
    await expect(window.locator('.ProseMirror > p')).toHaveCount(2);
  };

  test('Backspace removes the line and selects the figure above', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![](assets/photo.png)\n\n![](assets/photo.png)\n',
    });
    const figures = window.locator('.ProseMirror figure');
    await addEmptyLineBelowFirstFigure({ window });

    await window.keyboard.press('Backspace');

    await expect(window.locator('.ProseMirror > p')).toHaveCount(1);
    await expect(figures.locator(figureImage)).toHaveCount(2);
    await expectNodeToBeSelected({ node: figures.first() });
  });

  test("Backspace below a figure with a caption removes the line and moves the cursor to the caption's end", async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![a caption](assets/photo.png)\n\n![](assets/photo.png)\n',
    });
    const figures = window.locator('.ProseMirror figure');
    await addEmptyLineBelowFirstFigure({ window });

    await window.keyboard.press('Backspace');
    await expect(window.locator('.ProseMirror > p')).toHaveCount(1);
    await window.keyboard.type(' typed');

    await expect(figures.locator(figureImage)).toHaveCount(2);
    await expect(figures.first().locator('figcaption')).toHaveText(
      'a caption typed'
    );
  });

  test('Delete removes the line and selects the figure below', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: '![](assets/photo.png)\n\n![](assets/photo.png)\n',
    });
    const figures = window.locator('.ProseMirror figure');
    await addEmptyLineBelowFirstFigure({ window });

    await window.keyboard.press('Delete');

    await expect(window.locator('.ProseMirror > p')).toHaveCount(1);
    await expect(figures.locator(figureImage)).toHaveCount(2);
    await expectNodeToBeSelected({ node: figures.nth(1) });
  });
});

test.describe('images written in HTML', () => {
  const typeAtEndOfTitle = async ({ window }: { window: Page }) => {
    await clickInRichTextEditor({ target: window.locator('.ProseMirror h1') });
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' edited');
  };

  test('a figure of one image opens as a figure, and an edit to its caption saves it as a Markdown image with its attributes', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown:
        '<figure>\n  <img src="assets/photo.png" alt="a gray photo" width="200" />\n  <figcaption>an html caption</figcaption>\n</figure>\n',
    });
    const figure = window.locator('.ProseMirror figure');
    const caption = figure.locator('figcaption');

    await expect(caption).toHaveText('an html caption');
    await expect(figure.locator(figureImage)).toHaveAttribute(
      'alt',
      'a gray photo'
    );
    await expectFigureImageRendered({ window });

    await clickInRichTextEditor({ target: caption });
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' edited');

    await expectFileToContain({
      filePath: helloPath,
      text: '![an html caption edited](assets/photo.png){alt="a gray photo" width="200"}',
    });
  });

  test('a figure of two images opens as a raw block, and an edit elsewhere keeps its HTML', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const figureHtml =
      '<figure>\n  <img src="assets/photo.png" /> <img src="assets/photo.png" />\n  <figcaption>two photos</figcaption>\n</figure>';
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown: `# Hello\n\n${figureHtml}\n`,
    });

    await expect(
      window.locator('.ProseMirror pre[data-raw-format="html"]')
    ).toContainText('<figcaption>two photos</figcaption>');
    await expect(window.locator('.ProseMirror figure')).toHaveCount(0);

    await typeAtEndOfTitle({ window });

    await expectFileToContain({ filePath: helloPath, text: '# Hello edited' });
    expect(fs.readFileSync(helloPath, 'utf8')).toBe(
      `# Hello edited\n\n${figureHtml}\n`
    );
  });

  test('an image alone on its line opens as a figure without a caption, and an edit elsewhere saves it as a Markdown image with its alt', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      // The line-end key selects a figure directly below the cursor's line,
      // so a paragraph separates the title from the image.
      markdown:
        '# Hello\n\nthe photo:\n\n<img src="assets/photo.png" alt="a gray photo" width="200" />\n',
    });
    const figure = window.locator('.ProseMirror figure');

    await expect(figure.locator(figureImage)).toHaveAttribute(
      'alt',
      'a gray photo'
    );
    await expect(figure.locator('figcaption')).toHaveCount(0);
    await expectFigureImageRendered({ window });

    await typeAtEndOfTitle({ window });

    await expectFileToContain({ filePath: helloPath, text: '# Hello edited' });
    expect(fs.readFileSync(helloPath, 'utf8')).toBe(
      '# Hello edited\n\nthe photo:\n\n![](assets/photo.png){alt="a gray photo" width="200"}\n'
    );
  });

  test('an image inside a paragraph opens as an inline image, and an edit elsewhere saves it as a Markdown image', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await openHelloMdWithPhoto({
      electronApp,
      window,
      testProjectDir,
      markdown:
        '# Hello\n\nA photo <img src="assets/photo.png" alt="a gray photo" width="16" /> in a sentence.\n',
    });

    await expect(
      window.locator(`.ProseMirror p ${figureImage}`)
    ).toHaveAttribute('alt', 'a gray photo');
    await expect(window.locator('.ProseMirror figure')).toHaveCount(0);

    await typeAtEndOfTitle({ window });

    await expectFileToContain({ filePath: helloPath, text: '# Hello edited' });
    expect(fs.readFileSync(helloPath, 'utf8')).toBe(
      '# Hello edited\n\nA photo ![a gray photo](assets/photo.png){width="16"} in a sentence.\n'
    );
  });
});

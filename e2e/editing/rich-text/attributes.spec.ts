import fs from 'fs';

import { expect, test } from '../../shared/fixtures';
import {
  clickInRichTextEditor,
  expectFileToContain,
  lineEndKey,
} from '../../shared/helpers';
import { writeAndOpenHelloMd } from './helpers';

test.describe('attributes', () => {
  test('editing a document keeps its attributes', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const contentAfterTitle =
      '\n\n## Setup {#setup .intro lang="en"}\n\nRun `main`{.haskell} and read [the docs](https://example.com){#docs .external rel="nofollow"}.\n\n``` {#example .haskell .numberLines startFrom="10"}\nmain = pure ()\n```\n\n![A caption](diagram.png){#fig-one .wide width="50%"}\n';
    const helloPath = await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: `# Hello${contentAfterTitle}`,
    });

    await clickInRichTextEditor({ target: window.locator('.ProseMirror h1') });
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' edited');

    await expectFileToContain({ filePath: helloPath, text: '# Hello edited' });
    expect(fs.readFileSync(helloPath, 'utf8')).toBe(
      `# Hello edited${contentAfterTitle}`
    );
  });

  test('renaming a heading neither changes nor adds an id', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: '## Setup {#setup}\n\n## Install\n',
    });

    await clickInRichTextEditor({
      target: window.locator('.ProseMirror h2').first(),
    });
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' renamed');
    await window.keyboard.press('ArrowDown');
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' again');

    await expectFileToContain({ filePath: helloPath, text: 'Install again' });
    expect(fs.readFileSync(helloPath, 'utf8')).toBe(
      '## Setup renamed {#setup}\n\n## Install again\n'
    );
  });

  test('an implicit heading reference is saved as a link', async ({
    electronApp,
    window,
    testProjectDir,
  }) => {
    const helloPath = await writeAndOpenHelloMd({
      electronApp,
      window,
      testProjectDir,
      markdown: '# Hello\n\n## Install\n\nSee [Install].\n',
    });

    await clickInRichTextEditor({ target: window.locator('.ProseMirror h1') });
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(' edited');

    await expectFileToContain({ filePath: helloPath, text: '# Hello edited' });
    expect(fs.readFileSync(helloPath, 'utf8')).toBe(
      '# Hello edited\n\n## Install\n\nSee [Install](#install).\n'
    );
  });
});

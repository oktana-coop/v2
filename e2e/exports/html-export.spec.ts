import { ElectronApplication, Page } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { expect, test } from '../shared/fixtures';
import {
  mockCreateFileWithDialog,
  openCommandPalette,
  openHelloMd,
  openProjectFolder,
} from '../shared/helpers';

const exportToHtml = async ({
  electronApp,
  window,
  htmlOutputPath,
}: {
  electronApp: ElectronApplication;
  window: Page;
  htmlOutputPath: string;
}) => {
  await mockCreateFileWithDialog({ electronApp, filePath: htmlOutputPath });

  await openCommandPalette({ window });

  const exportHtmlOption = window.getByText('Export to HTML');
  await exportHtmlOption.waitFor({ state: 'visible', timeout: 2_000 });
  await exportHtmlOption.click();

  await expect
    .poll(
      () =>
        fs.existsSync(htmlOutputPath) && fs.statSync(htmlOutputPath).size > 0,
      { timeout: 15_000 }
    )
    .toBe(true);
};

test('export to HTML keeps written heading ids and derives the rest', async ({
  electronApp,
  window,
  testProjectDir,
}) => {
  fs.writeFileSync(
    path.join(testProjectDir, 'hello.md'),
    '# Hello\n\n## Getting started {#setup}\n\n## Next steps\n',
    'utf8'
  );
  await openProjectFolder({ electronApp, window, folderPath: testProjectDir });
  await openHelloMd({ window });

  const htmlOutputPath = path.join(
    os.tmpdir(),
    `v2-e2e-html-${Date.now()}.html`
  );
  await exportToHtml({ electronApp, window, htmlOutputPath });

  const html = fs.readFileSync(htmlOutputPath, 'utf8');
  expect(html).toContain('<h1 id="hello">Hello</h1>');
  expect(html).toContain('<h2 id="setup">Getting started</h2>');
  expect(html).toContain('<h2 id="next-steps">Next steps</h2>');

  try {
    fs.unlinkSync(htmlOutputPath);
  } catch {}
});

import fs from 'fs';
import path from 'path';

import { openHelloMd, openProjectFolder } from '../../shared/helpers';

export const setupEditor = async ({
  electronApp,
  window,
  testProjectDir,
}: {
  electronApp: Parameters<typeof openProjectFolder>[0]['electronApp'];
  window: Parameters<typeof openProjectFolder>[0]['window'];
  testProjectDir: string;
}) => {
  await openProjectFolder({ electronApp, window, folderPath: testProjectDir });
  await openHelloMd({ window });
};

export const writeAndOpenHelloMd = async ({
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

// A heading and a link with Pandoc attributes. The heading comes first, so a click on the editor puts the caret at its start.
export const markdownWithAttributes =
  '## Getting started {#setup .intro}\n\nSee the [guide](https://example.com){#guide .external}.\n';

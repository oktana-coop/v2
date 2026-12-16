import { Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import { expect } from '../../shared/fixtures';
import {
  clickInRichTextEditor,
  commitChanges,
  createAndSwitchToBranch,
  documentEndKey,
  documentStartKey,
  lineEndKey,
  mergeToMainBranch,
  metadataPanel,
  moveToEndOfFirstPlainTextLine,
  openPlainTextDocument,
  openRichTextDocument,
  plainTextEditorLines,
  showMetadata,
  switchToBranch,
  typeInParagraphAndWaitForDebounce,
} from '../../shared/helpers';

const defaultInitialRichTextContent = '# Bar\n\nLorem ipsum dolor\n';

export const seedRichTextDocument = ({
  projectDir,
  relativePath,
  content = defaultInitialRichTextContent,
}: {
  projectDir: string;
  relativePath: string;
  content?: string;
}): void => {
  const fullPath = path.join(projectDir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content);
};

const editor = (window: Page) => window.locator('.ProseMirror');

export const setFrontMatterTitle = async ({
  window,
  title,
}: {
  window: Page;
  title: string;
}): Promise<void> => {
  await showMetadata({ window });
  const titleInput = metadataPanel({ window }).getByRole('textbox', {
    name: 'title',
    exact: true,
  });
  await titleInput.fill(title);
  await titleInput.press('Enter');
  await expect(titleInput).toHaveValue(title);
  // Hides the properties again, so that typing in the body isn't affected by them.
  await window.getByRole('button', { name: 'Hide properties' }).click();
  await expect(metadataPanel({ window })).toBeHidden();
};

export const addRowAboveLastTableRow = async ({
  window,
  row,
}: {
  window: Page;
  row: string;
}): Promise<void> => {
  const table = editor(window).locator('pre[data-raw-format="markdown"]');
  await clickInRichTextEditor({ target: editor(window) });
  await window.keyboard.press(documentEndKey);
  // To the start of the last row, from the empty paragraph that the editor keeps after the table.
  await window.keyboard.press('ArrowUp');
  // Typed before Enter: right after the arrow keys, Enter can act where the editor's selection was before them.
  await window.keyboard.type(row);
  await window.keyboard.press('Enter');
  await expect(table).toContainText(row);
  await window.keyboard.press(documentStartKey);
};

export const setCodeBlockLanguage = async ({
  window,
  language,
}: {
  window: Page;
  language: string;
}): Promise<void> => {
  const languageSelect = editor(window).locator('.code-block-header select');
  await languageSelect.selectOption(language);
  await expect(languageSelect).toHaveValue(language);
};

export const createMergeConflictForRichTextDocument = async ({
  window,
  relativePath,
  alsoEditOnExperiment = async () => {},
  alsoEditOnMain = async () => {},
}: {
  window: Page;
  relativePath: string;
  alsoEditOnExperiment?: () => Promise<void>;
  alsoEditOnMain?: () => Promise<void>;
}): Promise<void> => {
  await openRichTextDocument({ window, relativePath });

  await expect(editor(window)).toContainText('Lorem ipsum dolor');

  await createAndSwitchToBranch({ window, branchName: 'experiment' });
  await expect(editor(window)).toContainText('Lorem ipsum dolor');
  // Pauses while the editor reloads the document. On a new branch the content is the same, so the reload can't be detected.
  await window.waitForTimeout(500);
  await alsoEditOnExperiment();
  await typeInParagraphAndWaitForDebounce({ window, text: ' on experiment' });
  await commitChanges({ window, message: 'experiment commit' });

  await switchToBranch({ window, from: 'experiment', to: 'main' });
  // Wait for main's content to reload before editing.
  await expect(editor(window)).toContainText('Lorem ipsum dolor');
  await expect(editor(window)).not.toContainText('on experiment');
  await alsoEditOnMain();
  await typeInParagraphAndWaitForDebounce({ window, text: ' on main' });
  await commitChanges({ window, message: 'main commit' });

  await switchToBranch({ window, to: 'experiment' });
  await expect(editor(window)).toContainText('on experiment');
  await mergeToMainBranch({ window, currentBranch: 'experiment' });
};

const initialPlainTextContent = 'name: v2\nversion: 1.2\n';

export const seedPlainTextDocument = ({
  projectDir,
  name,
}: {
  projectDir: string;
  name: string;
}): void => {
  fs.writeFileSync(path.join(projectDir, name), initialPlainTextContent);
};

// Both branches change the second line of a seeded plain-text document, `main`
// to `version: 1.29` and `experiment` to `version: 1.25`, then `experiment` is
// merged into `main`.
export const createMergeConflictForPlainTextDocument = async ({
  window,
  name,
}: {
  window: Page;
  name: string;
}): Promise<void> => {
  const appendToSecondLine = async (text: string) => {
    await moveToEndOfFirstPlainTextLine({ window });
    await window.keyboard.press('ArrowDown');
    await window.keyboard.press(lineEndKey);
    await window.keyboard.type(text);
  };

  await openPlainTextDocument({ window, name });

  await createAndSwitchToBranch({ window, branchName: 'experiment' });
  await appendToSecondLine('5');
  await commitChanges({ window, message: 'experiment commit' });

  await switchToBranch({ window, from: 'experiment', to: 'main' });
  // Wait for main's content to reload before editing.
  await expect
    .poll(() => plainTextEditorLines({ window }).allTextContents())
    .toContain('version: 1.2');
  await appendToSecondLine('9');
  await commitChanges({ window, message: 'main commit' });

  await switchToBranch({ window, to: 'experiment' });
  await mergeToMainBranch({ window, currentBranch: 'experiment' });
};

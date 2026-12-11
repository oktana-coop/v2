import { Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import { expect, test } from '../../shared/fixtures';
import { hasCleanWorkingTree } from '../../shared/git';
import { openProjectFolder } from '../../shared/helpers';
import {
  addRowAboveLastTableRow,
  createMergeConflictForPlainTextDocument,
  createMergeConflictForRichTextDocument,
  seedPlainTextDocument,
  seedRichTextDocument,
  setCodeBlockLanguage,
  setFrontMatterTitle,
} from './helpers';

const expectConflictResolutionScreen = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  // Absent when the route fails to match.
  await expect(
    window.getByRole('heading', { name: 'Merge Conflicts', exact: true })
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    window.getByRole('heading', { name: /Resolving merge conflicts/ })
  ).toBeVisible();
};

const expectPlainTextConflictScreen = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await expectConflictResolutionScreen({ window });
  await expect(window.locator('.cm-editor')).toBeVisible({ timeout: 15_000 });
  await expect(
    window.locator('.cm-editor .cm-mergeConflictMarker').first()
  ).toBeVisible();
};

const expectRichTextConflictScreen = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await expectConflictResolutionScreen({ window });

  // The preview renders only once a merged document is suggested.
  await expect(
    window.getByText(/This is a suggested merge preview/)
  ).toBeVisible({ timeout: 15_000 });
  await expect(window.locator('.ProseMirror')).toBeVisible();
};

test.describe('merge conflict resolution', () => {
  // The full flow drives many git + WASM operations; give it room.
  test.slow();

  test.describe('a conflict in a rich-text document', () => {
    const tableHead = '| Fruit | Color |\n|-------|-------|\n';
    const tableLastRow = '| Apple | Red   |\n';

    test('shows a suggested merge for a document at the project root', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      seedRichTextDocument({ projectDir: emptyProjectDir, relativePath });

      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({ window, relativePath });

      await expectRichTextConflictScreen({ window });
    });

    test('shows a suggested merge for a document in a nested folder', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = path.join('Tech', 'Bar.md');
      seedRichTextDocument({ projectDir: emptyProjectDir, relativePath });

      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({ window, relativePath });

      await expectRichTextConflictScreen({ window });
    });

    // Automerge would renumber this list from 1, so the conflict falls back to the plain-text view.
    test('is resolved as plain text when a rich-text merge would lose content', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content: '# Bar\n\nLorem ipsum dolor\n\n3. Third\n4. Fourth\n',
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({ window, relativePath });
      await expectPlainTextConflictScreen({ window });

      const resolveButton = window.getByRole('button', {
        name: 'Resolve Conflict',
      });
      await expect(resolveButton).toBeDisabled();
      expect(fs.readFileSync(documentPath, 'utf8')).toBe(
        '# Bar\n\n<<<<<<< main\nLorem ipsum dolor on main\n=======\nLorem ipsum dolor on experiment\n>>>>>>> experiment\n\n3.  Third\n4.  Fourth\n'
      );

      await window.getByRole('button', { name: 'Keep experiment' }).click();
      await resolveButton.click();

      await expect(
        window.getByText('The branch was merged successfully', { exact: false })
      ).toBeVisible({ timeout: 15_000 });
      expect(fs.readFileSync(documentPath, 'utf8')).toBe(
        '# Bar\n\nLorem ipsum dolor on experiment\n\n3.  Third\n4.  Fourth\n'
      );
      expect(hasCleanWorkingTree({ repoDir: emptyProjectDir })).toBe(true);
    });

    test('keeps the front matter that one side changed', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content: '---\ntitle: Bar\n---\n\n# Bar\n\nLorem ipsum dolor\n',
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({
        window,
        relativePath,
        alsoEditOnExperiment: () =>
          setFrontMatterTitle({ window, title: 'Bar on experiment' }),
      });
      await expectRichTextConflictScreen({ window });

      await window.getByRole('button', { name: 'Resolve Conflict' }).click();

      await expect(
        window.getByText('The branch was merged successfully', { exact: false })
      ).toBeVisible({ timeout: 15_000 });
      const mergedContent = fs.readFileSync(documentPath, 'utf8');
      expect(mergedContent).toMatch(/^---\ntitle: Bar on experiment\n---\n/);
      expect(mergedContent).toContain('on main');
      expect(mergedContent).toContain('on experiment');
      expect(hasCleanWorkingTree({ repoDir: emptyProjectDir })).toBe(true);
    });

    // A rich-text merge can't combine front matter changes from both sides, so the conflict falls back to the plain-text view.
    test('is resolved as plain text when both sides change the front matter', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content: '---\ntitle: Bar\n---\n\n# Bar\n\nLorem ipsum dolor\n',
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({
        window,
        relativePath,
        alsoEditOnExperiment: () =>
          setFrontMatterTitle({ window, title: 'Bar on experiment' }),
        alsoEditOnMain: () =>
          setFrontMatterTitle({ window, title: 'Bar on main' }),
      });
      await expectPlainTextConflictScreen({ window });

      expect(fs.readFileSync(documentPath, 'utf8')).toBe(
        '---\n<<<<<<< main\ntitle: Bar on main\n=======\ntitle: Bar on experiment\n>>>>>>> experiment\n---\n\n# Bar\n\n<<<<<<< main\nLorem ipsum dolor on main\n=======\nLorem ipsum dolor on experiment\n>>>>>>> experiment\n'
      );

      const keepExperiment = window.getByRole('button', {
        name: 'Keep experiment',
      });
      await expect(keepExperiment).toHaveCount(2);
      await keepExperiment.first().click();
      await expect(keepExperiment).toHaveCount(1);
      await keepExperiment.click();
      await window.getByRole('button', { name: 'Resolve Conflict' }).click();

      await expect(
        window.getByText('The branch was merged successfully', { exact: false })
      ).toBeVisible({ timeout: 15_000 });
      expect(fs.readFileSync(documentPath, 'utf8')).toBe(
        '---\ntitle: Bar on experiment\n---\n\n# Bar\n\nLorem ipsum dolor on experiment\n'
      );
      expect(hasCleanWorkingTree({ repoDir: emptyProjectDir })).toBe(true);
    });

    test('keeps the table that one side changed', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content: `# Bar\n\nLorem ipsum dolor\n\n${tableHead}${tableLastRow}`,
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({
        window,
        relativePath,
        alsoEditOnExperiment: () =>
          addRowAboveLastTableRow({ window, row: '| Pear  | Green |' }),
      });
      await expectRichTextConflictScreen({ window });
      await expect(
        window.locator('.ProseMirror pre[data-raw-format="markdown"]')
      ).toContainText('| Pear  | Green |');

      await window.getByRole('button', { name: 'Resolve Conflict' }).click();

      await expect(
        window.getByText('The branch was merged successfully', { exact: false })
      ).toBeVisible({ timeout: 15_000 });
      const mergedContent = fs.readFileSync(documentPath, 'utf8');
      expect(mergedContent).toContain(
        `${tableHead}| Pear  | Green |\n${tableLastRow}`
      );
      expect(mergedContent).toContain('on main');
      expect(mergedContent).toContain('on experiment');
      expect(hasCleanWorkingTree({ repoDir: emptyProjectDir })).toBe(true);
    });

    // Changes to one table from both sides can merge into a broken table, so the conflict falls back to the plain-text view.
    test('is resolved as plain text when both sides change a table', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content: `# Bar\n\nLorem ipsum dolor\n\n${tableHead}${tableLastRow}`,
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({
        window,
        relativePath,
        alsoEditOnExperiment: () =>
          addRowAboveLastTableRow({ window, row: '| Pear  | Green |' }),
        alsoEditOnMain: () =>
          addRowAboveLastTableRow({ window, row: '| Plum  | Blue  |' }),
      });
      await expectPlainTextConflictScreen({ window });

      expect(fs.readFileSync(documentPath, 'utf8')).toBe(
        `# Bar\n\n<<<<<<< main\nLorem ipsum dolor on main\n=======\nLorem ipsum dolor on experiment\n>>>>>>> experiment\n\n${tableHead}<<<<<<< main\n| Plum  | Blue  |\n=======\n| Pear  | Green |\n>>>>>>> experiment\n${tableLastRow}`
      );
    });

    test('keeps the attributes neither side changed', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      const contentWithAttributes =
        '## Setup {#setup .intro}\n\nSee the [guide](https://example.com){#guide .external}.\n\n``` {#example .rust}\nfn main() {}\n```\n';
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content: `# Bar\n\nLorem ipsum dolor\n\n${contentWithAttributes}`,
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({ window, relativePath });
      await expectRichTextConflictScreen({ window });

      await window.getByRole('button', { name: 'Resolve Conflict' }).click();

      await expect(
        window.getByText('The branch was merged successfully', { exact: false })
      ).toBeVisible({ timeout: 15_000 });
      const mergedContent = fs.readFileSync(documentPath, 'utf8');
      expect(mergedContent).toContain(contentWithAttributes);
      expect(mergedContent).toContain('on main');
      expect(mergedContent).toContain('on experiment');
      expect(hasCleanWorkingTree({ repoDir: emptyProjectDir })).toBe(true);
    });

    // A rich-text merge would put the characters of the two languages together, so the conflict falls back to the plain-text view.
    test("is resolved as plain text when both sides change a code block's language", async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      const relativePath = 'Bar.md';
      const documentPath = path.join(emptyProjectDir, relativePath);
      seedRichTextDocument({
        projectDir: emptyProjectDir,
        relativePath,
        content:
          '# Bar\n\nLorem ipsum dolor\n\nRun this:\n\n``` rust\nfn main() {}\n```\n',
      });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });

      await createMergeConflictForRichTextDocument({
        window,
        relativePath,
        alsoEditOnExperiment: () =>
          setCodeBlockLanguage({ window, language: 'go' }),
        alsoEditOnMain: () =>
          setCodeBlockLanguage({ window, language: 'haskell' }),
      });
      await expectPlainTextConflictScreen({ window });

      expect(fs.readFileSync(documentPath, 'utf8')).toBe(
        '# Bar\n\n<<<<<<< main\nLorem ipsum dolor on main\n=======\nLorem ipsum dolor on experiment\n>>>>>>> experiment\n\nRun this:\n\n<<<<<<< main\n``` haskell\n=======\n``` go\n>>>>>>> experiment\nfn main() {}\n```\n'
      );
    });
  });

  test.describe('a conflict in a plain-text document', () => {
    const name = 'config.yaml';
    const configPath = (projectDir: string) => path.join(projectDir, name);

    test('is resolved by keeping one side, once no markers remain', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      seedPlainTextDocument({ projectDir: emptyProjectDir, name });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });
      await createMergeConflictForPlainTextDocument({ window, name });
      await expectPlainTextConflictScreen({ window });

      const resolveButton = window.getByRole('button', {
        name: 'Resolve Conflict',
      });
      await expect(resolveButton).toBeDisabled();
      expect(fs.readFileSync(configPath(emptyProjectDir), 'utf8')).toBe(
        'name: v2\n<<<<<<< main\nversion: 1.29\n=======\nversion: 1.25\n>>>>>>> experiment\n'
      );

      await window.getByRole('button', { name: 'Keep experiment' }).click();
      await expect(window.locator('.cm-content')).toHaveText(
        'name: v2version: 1.25'
      );
      await resolveButton.click();

      await expect(
        window.getByText('The branch was merged successfully', { exact: false })
      ).toBeVisible({ timeout: 15_000 });
      expect(fs.readFileSync(configPath(emptyProjectDir), 'utf8')).toBe(
        'name: v2\nversion: 1.25\n'
      );
      expect(hasCleanWorkingTree({ repoDir: emptyProjectDir })).toBe(true);
    });

    test('aborting the merge leaves the file as it was on the branch merged into', async ({
      electronApp,
      window,
      emptyProjectDir,
    }) => {
      seedPlainTextDocument({ projectDir: emptyProjectDir, name });
      await openProjectFolder({
        electronApp,
        window,
        folderPath: emptyProjectDir,
      });
      await createMergeConflictForPlainTextDocument({ window, name });
      await expectPlainTextConflictScreen({ window });

      await window.getByRole('button', { name: 'Abort Merge' }).click();

      await expect
        .poll(() => fs.readFileSync(configPath(emptyProjectDir), 'utf8'))
        .toBe('name: v2\nversion: 1.29\n');
    });
  });
});

import {
  ElectronApplication,
  expect,
  type Locator,
  Page,
} from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as zlib from 'zlib';

/**
 * Returns the platform-appropriate modifier key for keyboard shortcuts.
 * macOS uses Meta (Cmd), Linux/Windows use Control.
 */
export const modKey = os.platform() === 'darwin' ? 'Meta' : 'Control';

// Undo and redo through their keyboard shortcuts, in whatever has the focus.
export const pressUndo = async ({ window }: { window: Page }) =>
  window.keyboard.press(`${modKey}+z`);

export const pressRedo = async ({ window }: { window: Page }) =>
  window.keyboard.press(`${modKey}+Shift+z`);

/**
 * Returns the platform-appropriate shortcuts for moving the caret to the start
 * or end of the document. macOS uses Cmd+Up/Down, Linux/Windows Ctrl+Home/End.
 */
export const documentStartKey =
  os.platform() === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home';
export const documentEndKey =
  os.platform() === 'darwin' ? 'Meta+ArrowDown' : 'Control+End';

/**
 * Returns the platform-appropriate shortcut for moving the caret to the end of
 * the line. macOS uses Cmd+Right (End only scrolls there), Linux/Windows End.
 */
export const lineEndKey =
  os.platform() === 'darwin' ? 'Meta+ArrowRight' : 'End';

/**
 * Returns the platform-appropriate key for triggering rename in the file tree.
 * macOS uses Enter (like Finder), Linux/Windows use F2 (like File Explorer).
 */
export const renameKey = os.platform() === 'darwin' ? 'Enter' : 'F2';

/**
 * Returns the platform-appropriate shortcut for deleting a file/folder in the tree.
 * macOS uses Cmd+Backspace, Linux/Windows use Ctrl+Backspace.
 */
export const deleteKey = `${modKey}+Backspace`;

/**
 * Returns the platform-appropriate shortcut for creating a new file.
 * macOS uses Cmd+N, Linux/Windows use Ctrl+N.
 */
export const newFileKey = `${modKey}+n`;

/**
 * Returns the platform-appropriate shortcut for creating a new folder.
 * macOS uses Cmd+Option+N, Linux/Windows use Ctrl+Alt+N.
 */
export const newFolderKey = `${modKey}+Alt+n`;

/**
 * Opens a project folder in the app by:
 * 1. Mocking Electron's showOpenDialog to return the given path
 * 2. Clicking the "Open Folder" button in the UI to trigger the flow
 * 3. Waiting for the project route to mount
 */
export const openProjectFolder = async ({
  electronApp,
  window,
  folderPath,
}: {
  electronApp: ElectronApplication;
  window: Page;
  folderPath: string;
}): Promise<void> => {
  // Mock the native dialog before clicking so no system dialog appears
  await electronApp.evaluate(async ({ dialog }, dirPath) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [dirPath],
    });
  }, folderPath);

  // Click the button that triggers openDirectory
  await window
    .getByRole('button', { name: /open folder/i })
    .first()
    .click();

  // Wait for the project bottom bar to appear — confirms project is loaded
  await window.waitForSelector('[data-testid="project-bottom-bar"]', {
    timeout: 15_000,
  });
};

/**
 * Mocks Electron's showSaveDialog so it answers with the given path without
 * showing the native OS dialog.
 */
export const mockCreateFileWithDialog = async ({
  electronApp,
  filePath,
}: {
  electronApp: ElectronApplication;
  filePath: string;
}): Promise<void> => {
  await electronApp.evaluate(async ({ dialog }, fp) => {
    dialog.showSaveDialog = async () => ({
      canceled: false,
      filePath: fp,
    });
  }, filePath);
};

/**
 * Mocks Electron's showOpenDialog so it answers with the given file path
 * without showing the native OS dialog. The open-file counterpart to
 * {@link mockCreateFileWithDialog}.
 */
export const mockPickFile = async ({
  electronApp,
  filePath,
}: {
  electronApp: ElectronApplication;
  filePath: string;
}): Promise<void> => {
  await electronApp.evaluate(async ({ dialog }, fp) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
  }, filePath);
};

export const mockPickFolder = async ({
  electronApp,
  folderPath,
}: {
  electronApp: ElectronApplication;
  folderPath: string;
}): Promise<void> => {
  await electronApp.evaluate(async ({ dialog }, dirPath) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [dirPath],
    });
  }, folderPath);
};

/**
 * The field in the explorer tree where a new file is named.
 */
export const newDocumentInput = ({ window }: { window: Page }) =>
  window.getByRole('textbox', { name: 'New file name', exact: true });

/**
 * The field in the explorer tree where a new folder is named.
 */
export const newFolderInput = ({ window }: { window: Page }) =>
  window.getByRole('textbox', { name: 'New folder name', exact: true });

/**
 * The field in the explorer tree where a file is renamed.
 */
export const renameFileInput = ({ window }: { window: Page }) =>
  window.getByRole('textbox', { name: 'File name', exact: true });

/**
 * The field in the explorer tree where a folder is renamed.
 */
export const renameFolderInput = ({ window }: { window: Page }) =>
  window.getByRole('textbox', { name: 'Folder name', exact: true });

/**
 * Types a name into the new-file field and confirms it.
 */
export const nameNewDocument = async ({
  window,
  name,
}: {
  window: Page;
  name: string;
}): Promise<void> => {
  const input = newDocumentInput({ window });
  await input.waitFor({ state: 'visible', timeout: 2_000 });
  await input.fill(name);
  await window.keyboard.press('Enter');
};

/**
 * Clicks the "New Document" button, names the file in the explorer tree and
 * waits for the editor to open.
 */
export const createNewRichTextDocumentFromButton = async ({
  window,
  name,
}: {
  window: Page;
  name: string;
}): Promise<void> => {
  await window.getByRole('button', { name: /new document/i }).click();
  await nameNewDocument({ window, name });

  await window.waitForSelector('.ProseMirror', { timeout: 3_000 });
};

/**
 * Mocks the main-process context-menu:show handler to auto-respond with
 * a "New File" action (bypassing the native OS menu popup that Playwright
 * cannot interact with).
 */
export const createNewDocumentFromContextMenu = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => {
  await electronApp.evaluate(async ({ ipcMain, BrowserWindow }) => {
    ipcMain.removeHandler('context-menu:show');

    ipcMain.handle('context-menu:show', async (_, payload) => {
      if (
        payload.context === 'EXPLORER_TREE_NODE' &&
        payload.nodeType === 'DIRECTORY'
      ) {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.send('context-menu:action', {
          context: 'EXPLORER_TREE_DIRECTORY',
          action: { type: 'NEW_FILE', parentPath: payload.path },
        });
      }
    });
  });
};

/**
 * Mocks the main-process context-menu:show handler to auto-respond with
 * a "New Folder" action (bypassing the native OS menu popup that Playwright
 * cannot interact with).
 */
export const createNewSubfolderFromContextMenu = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => {
  await electronApp.evaluate(async ({ ipcMain, BrowserWindow }) => {
    ipcMain.removeHandler('context-menu:show');

    ipcMain.handle('context-menu:show', async (_, payload) => {
      if (
        payload.context === 'EXPLORER_TREE_NODE' &&
        payload.nodeType === 'DIRECTORY'
      ) {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.send('context-menu:action', {
          context: 'EXPLORER_TREE_DIRECTORY',
          action: { type: 'NEW_DIRECTORY', parentPath: payload.path },
        });
      }
    });
  });
};

/**
 * Opens the command palette using the platform-appropriate shortcut (Cmd+K / Ctrl+K).
 */
export const openCommandPalette = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.keyboard.press(`${modKey}+k`);
  await window.waitForTimeout(300);
};

/**
 * Opens the command palette and clicks the action with the given name.
 */
export const runPaletteAction = async ({
  window,
  actionName,
}: {
  window: Page;
  actionName: string;
}): Promise<void> => {
  await openCommandPalette({ window });

  const option = window.getByRole('option', { name: actionName, exact: true });
  await option.waitFor({ state: 'visible', timeout: 5_000 });
  await option.click();
};

/**
 * Reads the system clipboard through Electron's clipboard module in the
 * main process.
 */
export const readClipboardText = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<string> =>
  electronApp.evaluate(({ clipboard }) => clipboard.readText());

/**
 * Clears the system clipboard, so a test cannot pass on a value left over
 * from a previous copy.
 */
export const clearClipboard = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => electronApp.evaluate(({ clipboard }) => clipboard.clear());

export const recordOpenedExternalLinks = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<() => Promise<string[]>> => {
  const openedLinks = await electronApp.evaluateHandle(async ({ ipcMain }) => {
    // The app registers its handler some time after launch; replacing it
    // before then would leave both, and the app's would open a browser.
    const deadline = Date.now() + 10_000;
    while (ipcMain.listenerCount('open-external-link') === 0) {
      if (Date.now() > deadline) {
        throw new Error('Timed out waiting for the open-external-link handler');
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    const links: string[] = [];
    ipcMain.removeAllListeners('open-external-link');
    ipcMain.on('open-external-link', (_event, url: string) => {
      links.push(url);
    });

    return links;
  });

  return () => openedLinks.evaluate((links) => [...links]);
};

export const openHelloMd = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByText('hello').click();
  await window.waitForSelector('.ProseMirror', { timeout: 2_000 });
};

export const plainTextEditor = ({ window }: { window: Page }) =>
  window.locator('.cm-content');

export const openPlainTextDocument = async ({
  window,
  name,
}: {
  window: Page;
  name: string;
}): Promise<void> => {
  await window.getByTestId('file-explorer').getByText(name).click();
  await plainTextEditor({ window }).waitFor({ timeout: 5_000 });
};

// The plain-text editor's lines as rendered, so only those on screen.
export const plainTextEditorLines = ({ window }: { window: Page }) =>
  plainTextEditor({ window }).locator('.cm-line');

export const typeAtEndOfPlainTextDocument = async ({
  window,
  text,
}: {
  window: Page;
  text: string;
}): Promise<void> => {
  await plainTextEditor({ window }).click();
  await window.keyboard.press(documentEndKey);
  await window.keyboard.type(text);
};

// The underlines under the text a lint error is about.
export const lintErrorUnderlines = ({ window }: { window: Page }) =>
  window.locator('.cm-lintRange-error');

export const moveToEndOfFirstPlainTextLine = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await plainTextEditor({ window }).click();
  await window.keyboard.press(documentStartKey);
  await window.keyboard.press(lineEndKey);
};

export const openRichTextDocument = async ({
  window,
  relativePath,
}: {
  window: Page;
  relativePath: string;
}): Promise<void> => {
  const name = path.basename(relativePath, path.extname(relativePath));
  await window.getByTestId('file-explorer').getByText(name).click();
  await window.waitForSelector('.ProseMirror', { timeout: 3_000 });
};

export const openRichTextDocumentExpectingContent = async ({
  window,
  relativePath,
  content,
}: {
  window: Page;
  relativePath: string;
  content: string;
}): Promise<void> => {
  await openRichTextDocument({ window, relativePath });
  await expect(window.locator('.ProseMirror')).toContainText(content);
};

export const typeInEditor = async ({
  window,
  text,
}: {
  window: Page;
  text: string;
}): Promise<void> => {
  await window.keyboard.type(text);
};

type ClickPosition = { x: number; y: number };

const clickWithDelay = async ({
  target,
  position,
}: {
  target: Locator;
  position?: ClickPosition;
}): Promise<void> => {
  await target.click({ delay: 100, position });
};

// ProseMirror syncs its cursor with the browser's late. A click right after
// the editor gets the focus is undone, and a key right after a click (e.g.
// Enter) acts at the old position. The pause and the delay avoid both.
// TODO: Fix this in the editor.
export const clickInRichTextEditor = async ({
  target,
  position,
}: {
  target: Locator;
  position?: ClickPosition;
}): Promise<void> => {
  await target.page().waitForTimeout(50);
  await clickWithDelay({ target, position });
};

const firstRichTextBlock = ({ window }: { window: Page }): Locator =>
  window.locator('.ProseMirror > :first-child');

const clickAtEndOfFirstRichTextBlock = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  const block = firstRichTextBlock({ window });
  await block.waitFor();

  const box = await block.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;

  await clickInRichTextEditor({
    target: block,
    // The bottom-right corner is on the block's last line, even when it wraps.
    position: { x: box.width - 1, y: box.height - 1 },
  });
};

/**
 * Types at the end of the document's first block.
 */
export const focusAndTypeInRichTextEditor = async ({
  window,
  text,
}: {
  window: Page;
  text: string;
}): Promise<void> => {
  await clickAtEndOfFirstRichTextBlock({ window });
  await window.keyboard.press(lineEndKey);
  await typeInEditor({ window, text });
};

/**
 * Types text in the editor with a simulated delay between keystrokes,
 * mimicking real user typing behavior.
 */
export const typeInRichTextEditorSlowly = async ({
  window,
  text,
  delay = 50,
}: {
  window: Page;
  text: string;
  delay?: number;
}): Promise<void> => {
  await clickAtEndOfFirstRichTextBlock({ window });
  await window.keyboard.press(lineEndKey);
  await window.keyboard.type(text, { delay });
};

/**
 * Clears all content in the ProseMirror editor by selecting all and deleting.
 */
export const clearRichTextEditor = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await clickInRichTextEditor({ target: window.locator('.ProseMirror') });
  await window.keyboard.press(`${modKey}+a`);
  await window.keyboard.press('Backspace');
};

/**
 * Returns the inner HTML of the ProseMirror editor.
 */
export const getRichTextEditorHTML = async ({
  window,
}: {
  window: Page;
}): Promise<string> => {
  const editor = window.locator('.ProseMirror');
  return editor.innerHTML();
};

/**
 * Opens the editor toolbar by clicking the "Toggle Toolbar" button.
 *
 * Note: The toolbar uses absolute positioning with a CSS transition
 * (bottom: -3rem → bottom: 1rem) inside an overflow-hidden container.
 * Playwright may not consider the toolbar buttons "visible" due to
 * clipping. Use clickToolbarButton() to interact with toolbar buttons.
 */
export const openEditorToolbar = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByRole('button', { name: /toggle toolbar/i }).click();
};

/**
 * Clicks a toolbar button by its aria-label.
 *
 * The toolbar is inside an overflow-hidden container (may be clipped) and
 * the editor may remount due to debounce save cycles (destroying toolbar
 * elements temporarily). This helper retries the click to handle both issues.
 */
export const clickToolbarButton = async ({
  window,
  label,
}: {
  window: Page;
  label: string;
}): Promise<void> => {
  await window.getByRole('button', { name: label }).click();
};

export const metadataPanel = ({ window }: { window: Page }) =>
  window.getByRole('region', { name: 'Properties' });

export const showMetadata = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByRole('button', { name: 'Show properties' }).click();
  await expect(metadataPanel({ window })).toBeVisible();
};

/**
 * There is a debounce of (at the time of writing this) 300ms as the user is typing.
 * This function waits for this debounce period before returning.
 */
export const typeInEditorAndWaitForDebounce = async ({
  window,
  text,
  waitFor = 350,
}: {
  window: Page;
  text: string;
  waitFor?: number;
}): Promise<void> => {
  await focusAndTypeInRichTextEditor({ window, text });
  await window.waitForTimeout(waitFor);
};

/**
 * Opens the given project folder, opens hello.md, and replaces its content
 * with the given text.
 */
export const setupEditorWithText = async ({
  electronApp,
  window,
  folderPath,
  text,
}: {
  electronApp: ElectronApplication;
  window: Page;
  folderPath: string;
  text: string;
}): Promise<void> => {
  await openProjectFolder({ electronApp, window, folderPath });
  await openHelloMd({ window });
  await clearRichTextEditor({ window });
  await typeInEditorAndWaitForDebounce({ window, text });
};

/**
 * Puts the cursor in the document's first paragraph, by clicking it.
 */
export const focusParagraph = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await clickInRichTextEditor({
    target: window.locator('.ProseMirror p').first(),
  });
};

/**
 * Appends to the body paragraph and waits for the save debounce.
 */
export const typeInParagraphAndWaitForDebounce = async ({
  window,
  text,
  waitFor = 350,
}: {
  window: Page;
  text: string;
  waitFor?: number;
}): Promise<void> => {
  await focusParagraph({ window });
  await window.keyboard.press(lineEndKey);
  await window.keyboard.type(text);
  await window.waitForTimeout(waitFor);
};

/**
 * Pastes markdown text into the ProseMirror editor by dispatching a synthetic
 * paste event. Waits briefly for the async paste plugin to process.
 */
export const pasteMarkdown = async ({
  window,
  text,
}: {
  window: Page;
  text: string;
}): Promise<void> => {
  const editor = window.locator('.ProseMirror');
  await editor.focus();
  await window.evaluate((md: string) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', md);
    const event = new ClipboardEvent('paste', {
      clipboardData,
      bubbles: true,
      cancelable: true,
    });
    document.querySelector('.ProseMirror')!.dispatchEvent(event);
  }, text);
  // The paste plugin is async (uses setTimeout(..., 0))
  await window.waitForTimeout(200);
};

/**
 * Clicks the commit button (CheckIcon) in the editor ActionsBar,
 * fills in the commit message, and submits the dialog.
 *
 * HeadlessUI Dialog uses CSS transitions; we wait for the textarea inside
 * the dialog rather than waiting for the dialog element itself.
 */
export const commitChanges = async ({
  window,
  message,
}: {
  window: Page;
  message: string;
}): Promise<void> => {
  const commitBtn = window.getByRole('button', { name: /commit changes/i });
  await expect(commitBtn).toBeEnabled({ timeout: 1_500 });
  await commitBtn.click();

  // Wait for the commit message textarea to be visible (autofocused in dialog)
  const textarea = window.getByRole('dialog').getByRole('textbox');
  await textarea.waitFor({ state: 'visible', timeout: 1_000 });
  await textarea.fill(message);

  // Click the "Commit" button in the dialog
  await window.getByRole('button', { name: /^Commit$/i }).click();

  // Wait for dialog to close (textarea disappears) — git operations can be
  // slow on Windows CI, so allow more time than the default.
  await textarea.waitFor({ state: 'hidden', timeout: 5_000 });
};

/**
 * Opens the commit dialog from the editor, fills the message, opens the
 * SplitButton dropdown, and clicks "Commit all project changes" — the
 * project-scoped commit option exposed for multi-document projects.
 */
export const commitAllProjectChanges = async ({
  window,
  message,
}: {
  window: Page;
  message: string;
}): Promise<void> => {
  const commitBtn = window.getByRole('button', { name: /commit changes/i });
  await expect(commitBtn).toBeEnabled({ timeout: 1_000 });
  await commitBtn.click();

  const textarea = window.getByRole('dialog').getByRole('textbox');
  await textarea.waitFor({ state: 'visible', timeout: 1_000 });
  await textarea.fill(message);

  // Open the SplitButton's dropdown (chevron next to the primary Commit button)
  await window.getByRole('button', { name: /more commit options/i }).click();

  // Click the "Commit all project changes" menu item
  await window
    .getByRole('menuitem', { name: /commit all project changes/i })
    .click();

  // Wait for the dialog to close
  await textarea.waitFor({ state: 'hidden', timeout: 5_000 });
};

export const enableShowDiff = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  const checkbox = window.getByLabel(/show diff with/i);
  await checkbox.check();
  await expect(checkbox).toBeChecked();
};

export const selectUncommittedChanges = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByTestId('uncommitted-changes').click();
};

export const selectFirstCommit = async ({
  window,
  commitMessage,
}: {
  window: Page;
  commitMessage: string;
}): Promise<void> => {
  const commits = window.getByTestId('history-commit');
  await commits.filter({ hasText: commitMessage }).first().click();
};

/**
 * Clicks the "Edit Document" (PenIcon) button in the history ActionsBar
 * to return to the editor from the history view.
 */
export const returnToRichTextEditor = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByRole('button', { name: /edit document/i }).click();
  await window.waitForSelector('.ProseMirror', { timeout: 500 });
};

/**
 * With uncommitted changes selected, clicks the Discard Changes button
 * and confirms the dialog.
 *
 * HeadlessUI Dialog uses CSS transitions; we wait for the "Discard" button
 * inside the dialog rather than the dialog element itself.
 */
export const discardChanges = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByRole('button', { name: /discard changes/i }).click();

  // Wait for the Discard button inside the confirmation dialog
  const discardBtn = window.getByRole('button', { name: /^Discard$/i });
  await discardBtn.waitFor({ state: 'visible', timeout: 500 });
  await discardBtn.click();

  // Wait for dialog to close
  await discardBtn.waitFor({ state: 'hidden', timeout: 500 });
};

/**
 * With a committed change selected, clicks the "Revert to this State" button
 * and confirms the restore dialog (which auto-fills a commit message).
 */
export const restoreCommit = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window.getByRole('button', { name: /revert to this state/i }).click();

  const restoreBtn = window.getByRole('button', { name: /^Restore$/i });
  await restoreBtn.waitFor({ state: 'visible', timeout: 1000 });
  await restoreBtn.click();

  await restoreBtn.waitFor({ state: 'hidden', timeout: 1000 });
};

/**
 * Mocks the main-process context-menu:show handler to auto-respond with
 * a "Delete" action for directory nodes (bypassing the native OS menu popup
 * that Playwright cannot interact with).
 */
export const deleteFolderFromContextMenu = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => {
  await electronApp.evaluate(async ({ ipcMain, BrowserWindow }) => {
    ipcMain.removeHandler('context-menu:show');

    ipcMain.handle('context-menu:show', async (_, payload) => {
      if (
        payload.context === 'EXPLORER_TREE_NODE' &&
        payload.nodeType === 'DIRECTORY'
      ) {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.send('context-menu:action', {
          context: 'EXPLORER_TREE_DIRECTORY',
          action: { type: 'DELETE', path: payload.path },
        });
      }
    });
  });
};

/**
 * Mocks the main-process context-menu:show handler to auto-respond with
 * a "Delete" action for file nodes (bypassing the native OS menu popup that
 * Playwright cannot interact with).
 */
export const deleteFileFromContextMenu = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => {
  await electronApp.evaluate(async ({ ipcMain, BrowserWindow }) => {
    ipcMain.removeHandler('context-menu:show');

    ipcMain.handle('context-menu:show', async (_, payload) => {
      if (
        payload.context === 'EXPLORER_TREE_NODE' &&
        payload.nodeType === 'FILE'
      ) {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.send('context-menu:action', {
          context: 'EXPLORER_TREE_FILE',
          action: { type: 'DELETE', path: payload.path },
        });
      }
    });
  });
};

/**
 * Mocks the main-process context-menu:show handler to auto-respond with
 * a "Rename" action for file nodes (bypassing the native OS menu popup that
 * Playwright cannot interact with).
 */
export const renameFileFromContextMenu = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => {
  await electronApp.evaluate(async ({ ipcMain, BrowserWindow }) => {
    ipcMain.removeHandler('context-menu:show');

    ipcMain.handle('context-menu:show', async (_, payload) => {
      if (
        payload.context === 'EXPLORER_TREE_NODE' &&
        payload.nodeType === 'FILE'
      ) {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.send('context-menu:action', {
          context: 'EXPLORER_TREE_FILE',
          action: { type: 'RENAME', path: payload.path },
        });
      }
    });
  });
};

/**
 * Mocks the main-process context-menu:show handler to auto-respond with
 * a "Rename" action for directory nodes (bypassing the native OS menu popup that
 * Playwright cannot interact with).
 */
export const renameFolderFromContextMenu = async ({
  electronApp,
}: {
  electronApp: ElectronApplication;
}): Promise<void> => {
  await electronApp.evaluate(async ({ ipcMain, BrowserWindow }) => {
    ipcMain.removeHandler('context-menu:show');

    ipcMain.handle('context-menu:show', async (_, payload) => {
      if (
        payload.context === 'EXPLORER_TREE_NODE' &&
        payload.nodeType === 'DIRECTORY'
      ) {
        const win = BrowserWindow.getAllWindows()[0];
        win.webContents.send('context-menu:action', {
          context: 'EXPLORER_TREE_DIRECTORY',
          action: { type: 'RENAME', path: payload.path },
        });
      }
    });
  });
};

/**
 * Clicks the "Delete" button in the delete-file confirmation dialog
 * and waits for the dialog to close.
 */
export const confirmDeletion = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  const deleteBtn = window.getByRole('button', { name: /^Delete$/i });
  await deleteBtn.waitFor({ state: 'visible', timeout: 2_000 });
  await deleteBtn.click();
  await deleteBtn.waitFor({ state: 'hidden', timeout: 2_000 });
};

/**
 * Navigates to the project history view by clicking the History icon
 * in the navigation bar and waits for the commit history panel to appear.
 */
export const navigateToProjectHistory = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window
    .getByTestId('nav-bar')
    .getByRole('link', { name: /history/i })
    .click();
  await window.waitForSelector('[data-testid="commit-history-panel"]', {
    timeout: 2_000,
  });
};

export const navigateToEdit = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window
    .getByTestId('nav-bar')
    .getByRole('link', { name: /edit/i })
    .click();
  await window.waitForSelector('[data-testid="file-explorer"]', {
    timeout: 2_000,
  });
};

/**
 * Navigates to the Settings page by clicking the options link in the nav bar
 * and waiting for the Settings title.
 */
export const navigateToSettings = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await window
    .getByTestId('nav-bar')
    .getByRole('link', { name: /options/i })
    .click();
  await expect(window).toHaveTitle(/settings/i, { timeout: 2_000 });
};

/**
 * Clicks a settings tab by its exact name (e.g. "General", "Appearance", "Exports").
 */
export const clickSettingsTab = async ({
  window,
  tabName,
}: {
  window: Page;
  tabName: string;
}): Promise<void> => {
  await window.getByRole('link', { name: tabName, exact: true }).click();
};

/**
 * Clicks a commit row in the project history sidebar to expand/collapse it.
 * Matches the first commit row containing the given message text.
 */
export const toggleProjectCommit = async ({
  window,
  commitMessage,
}: {
  window: Page;
  commitMessage: string;
}): Promise<void> => {
  await window
    .getByTestId('project-commit-row')
    .filter({ hasText: commitMessage })
    .first()
    .click();
};

/**
 * Asserts the project history sidebar holds exactly these commits, newest
 * first, matched by message.
 */
export const expectProjectCommits = async ({
  window,
  messages,
}: {
  window: Page;
  messages: string[];
}): Promise<void> => {
  const commitRows = window.getByTestId('project-commit-row');
  await expect(commitRows).toHaveCount(messages.length);

  await Promise.all(
    messages.map((message, index) =>
      expect(commitRows.nth(index)).toContainText(message)
    )
  );
};

// The single letter each change type is badged with in the sidebar.
const changeTypeLabels = {
  added: 'A',
  modified: 'M',
  deleted: 'D',
  renamed: 'R',
} as const;

type ChangedPaths = Partial<Record<keyof typeof changeTypeLabels, string[]>>;

/**
 * Expands a commit and asserts exactly which files it changed and how. Paths
 * not listed must be absent, so this pins the whole change set rather than
 * spot-checking it.
 */
export const expectCommitChanges = async ({
  window,
  commitMessage,
  ...changedPaths
}: {
  window: Page;
  commitMessage: string;
} & ChangedPaths): Promise<void> => {
  await toggleProjectCommit({ window, commitMessage });

  const expected = Object.entries(changedPaths).flatMap(([changeType, paths]) =>
    paths.map((path) => ({
      path,
      label: changeTypeLabels[changeType as keyof typeof changeTypeLabels],
    }))
  );

  const changedRows = window.getByTestId('changed-document-row');
  await expect(changedRows).toHaveCount(expected.length);

  await Promise.all(
    expected.map(async ({ path, label }) => {
      const row = changedRows.filter({ hasText: path });
      await expect(row).toHaveCount(1);
      await expect(row.getByTestId('change-type-badge')).toHaveText(label);
    })
  );
};

/**
 * Clicks a changed document row inside an expanded commit in project history.
 * The document is identified by its file name text.
 */
export const selectChangedDocument = async ({
  window,
  fileName,
}: {
  window: Page;
  fileName: string;
}): Promise<void> => {
  // dispatchEvent bypasses Playwright's coordinate-based hit-testing, which
  // fails on Windows CI where the panel header visually overlaps the row.
  await window
    .getByTestId('changed-document-row')
    .filter({ hasText: fileName })
    .first()
    .locator('button')
    .dispatchEvent('click');
};

/**
 * Clicks an uncommitted file in the project history uncommitted changes panel.
 */
export const selectUncommittedDocument = async ({
  window,
  fileName,
}: {
  window: Page;
  fileName: string;
}): Promise<void> => {
  await window
    .getByTestId('uncommitted-changes-panel')
    .getByTestId('changed-document-row')
    .filter({ hasText: fileName })
    .first()
    .locator('button')
    .dispatchEvent('click');
};

export const openBranchingPalette = async ({
  window,
  currentBranch = 'main',
}: {
  window: Page;
  currentBranch?: string;
}): Promise<void> => {
  await window.getByRole('button', { name: currentBranch }).click();
  await expect(
    window.getByPlaceholder('Search for branches and actions')
  ).toBeVisible();
};

export const createAndSwitchToBranch = async ({
  window,
  currentBranch = 'main',
  branchName,
}: {
  window: Page;
  currentBranch?: string;
  branchName: string;
}): Promise<void> => {
  await openBranchingPalette({ window, currentBranch });
  await window.getByRole('option', { name: 'Create New Branch' }).click();

  // The CreateBranchDialog opens after the palette closes.
  const createBranchBtn = window.getByRole('button', {
    name: /create branch/i,
  });
  await expect(createBranchBtn).toBeVisible({ timeout: 3_000 });
  await window.getByRole('dialog').getByRole('textbox').fill(branchName);
  await createBranchBtn.click();

  await expectCurrentBranch({ window, branch: branchName });
};

export const expectCurrentBranch = async ({
  window,
  branch,
}: {
  window: Page;
  branch: string;
}): Promise<void> => {
  await expect(window.getByRole('button', { name: branch })).toBeVisible({
    timeout: 5_000,
  });
};

export const expectErrorNotification = async ({
  window,
  message,
}: {
  window: Page;
  message: string;
}): Promise<void> => {
  await expect(window.getByTestId('error-notification')).toContainText(message);
};

export const expectNoErrorNotification = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await expect(window.getByTestId('error-notification')).toHaveCount(0);
};

// Waits until the file on disk contains the text, e.g. once a save reaches it.
export const expectFileToContain = async ({
  filePath,
  text,
  timeout = 10_000,
}: {
  filePath: string;
  text: string;
  timeout?: number;
}): Promise<void> => {
  await expect
    .poll(() => fs.readFileSync(filePath, 'utf8'), { timeout })
    .toContain(text);
};

export const expectNoErrorNotificationAfterWaiting = async ({
  window,
  ms = 500,
}: {
  window: Page;
  ms?: number;
}): Promise<void> => {
  await window.waitForTimeout(ms);
  await expectNoErrorNotification({ window });
};

export const expectNoOpenDocument = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  await expect(window.locator('.ProseMirror')).toHaveCount(0);
  await expect(plainTextEditor({ window })).toHaveCount(0);
};

export const expectCurrentProject = async ({
  window,
  directory,
}: {
  window: Page;
  directory: string;
}): Promise<void> => {
  await expect(
    window
      .getByTestId('file-explorer')
      .getByRole('heading', { name: path.basename(directory) })
  ).toBeVisible();
};

export const attemptBranchSwitch = async ({
  window,
  from = 'main',
  to,
}: {
  window: Page;
  from?: string;
  to: string;
}): Promise<void> => {
  await openBranchingPalette({ window, currentBranch: from });
  await window.getByRole('option', { name: to, exact: true }).click();
};

export const switchToBranch = async ({
  window,
  from = 'main',
  to,
}: {
  window: Page;
  from?: string;
  to: string;
}): Promise<void> => {
  await attemptBranchSwitch({ window, from, to });
  await expectCurrentBranch({ window, branch: to });
};

export const mergeToMainBranch = async ({
  window,
  currentBranch = 'main',
}: {
  window: Page;
  currentBranch?: string;
}): Promise<void> => {
  await openBranchingPalette({ window, currentBranch });
  await window.getByRole('option', { name: 'Merge to Main Branch' }).click();
};

export const pushToRemoteBranch = async ({
  window,
  currentBranch = 'main',
}: {
  window: Page;
  currentBranch?: string;
}): Promise<void> => {
  await openBranchingPalette({ window, currentBranch });
  await window
    .getByRole('option', { name: 'Push Changes to Remote Branch' })
    .click();
};

export const pullFromRemoteBranch = async ({
  window,
  currentBranch = 'main',
}: {
  window: Page;
  currentBranch?: string;
}): Promise<void> => {
  await openBranchingPalette({ window, currentBranch });
  await window
    .getByRole('option', { name: 'Pull Changes from Remote Branch' })
    .click();
};

/**
 * A real, minimal 1x1 PNG, for specs that need actual image bytes on disk.
 */
export const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

/**
 * Asserts the figure's <img> resolved to a project-asset:// URL and actually
 * decoded its bytes (naturalWidth stays 0 for a broken or unresolved src).
 */
export const expectFigureImageRendered = async ({
  window,
}: {
  window: Page;
}): Promise<void> => {
  const img = window.locator('.ProseMirror figure img').first();
  await expect(img).toBeAttached({ timeout: 3_000 });
  expect(await img.getAttribute('src')).toMatch(/^project-asset:\/\//);
  await expect
    .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth), {
      timeout: 3_000,
    })
    .toBeGreaterThan(0);
};

// Creates a throwaway directory outside the project to hold a source image,
// exercising the "pick a file from elsewhere → copy it into the project" flow.
export const seedExternalImage = (name: string, bytes: Buffer): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-e2e-ext-'));
  const filePath = path.join(dir, name);
  fs.writeFileSync(filePath, bytes);
  return filePath;
};

export const insertImageFromToolbar = async (window: Page): Promise<void> => {
  await openEditorToolbar({ window });
  await clickToolbarButton({ window, label: 'Image' });
  await window.waitForSelector('.ProseMirror figure img', { timeout: 2_000 });
  await window.waitForTimeout(300);
};

// A gray PNG of the given size, for specs that need an image with real dimensions.
export const grayPng = ({
  width,
  height,
}: {
  width: number;
  height: number;
}): Buffer => {
  const chunk = ({ type, data }: { type: string; data: Buffer }): Buffer => {
    const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(zlib.crc32(typeAndData));
    return Buffer.concat([length, typeAndData, checksum]);
  };

  // Width and height, then 8 bits per pixel. The zero bytes after it stand for
  // grayscale and no interlacing.
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8);

  // Each row is a filter byte (none) followed by one gray byte per pixel.
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width, 0x88)]);
  const rows = Buffer.concat(Array.from({ length: height }, () => row));

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk({ type: 'IHDR', data: header }),
    chunk({ type: 'IDAT', data: zlib.deflateSync(rows) }),
    chunk({ type: 'IEND', data: Buffer.alloc(0) }),
  ]);
};

// ProseMirror gives this class to a node that is selected as a whole.
export const expectNodeToBeSelected = async ({
  node,
}: {
  node: Locator;
}): Promise<void> => {
  await expect(node).toHaveClass(/ProseMirror-selectednode/);
};

import { startClipboardLockServer } from './shared/clipboard-lock';

export default async () => {
  // All workers share the system clipboard, so one server for the whole run
  // lets one test at a time use it.
  const clipboardLockServer = await startClipboardLockServer();

  // Playwright calls the returned function when the run is over.
  return async () => clipboardLockServer.stop();
};

# Clipboard Lock

All Playwright workers share the system clipboard, so two tests that copy at the same time can read each other's text. This module lets one test at a time use it.

## Usage

Wrap the part of a test that uses the clipboard, from the copy to the read or the paste:

```ts
const copiedText = await withSystemClipboard(async () => {
  await clearClipboard({ electronApp });
  await copyButton.click();

  return readClipboardText({ electronApp });
});
```

Everything outside the wrapped part keeps running in parallel.

## How It Works

`startClipboardLockServer` starts one server for the whole run, on a free port that the workers find in `E2E_CLIPBOARD_LOCK_PORT`. The server writes to one connection at a time, in order of arrival, and moves on when that connection closes.

With two workers, A slightly ahead of B:

1. A reaches `withSystemClipboard`. It connects to the server and waits for data.
2. The server writes to A's connection, then waits for it to close.
3. A runs its clipboard part.
4. B reaches `withSystemClipboard` meanwhile. It connects and waits too. The server is still waiting on A, so nothing is written to B.
5. A finishes and closes its connection, whether its clipboard part passed or threw.
6. The server writes to B's connection.
7. B runs its clipboard part and closes its connection.

A worker that dies gives up its turn: the system closes its connection, and a connection that is already closed when its turn comes is skipped.

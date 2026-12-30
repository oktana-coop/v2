import {
  type AutomergeUrl,
  isValidDocumentId,
  parseAutomergeUrl,
  Repo,
} from '@automerge/automerge-repo';
import { WebSocketClientAdapter } from '@automerge/automerge-repo-network-websocket';
import { expect } from '@playwright/test';
import { type ChildProcess, spawn } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';

export type SyncServer = {
  url: string;
  port: number;
  // The IDs of the documents the server has stored so far.
  storedDocumentIds: () => string[];
  // Sharing is local-first: the share ID is shown before the document reaches
  // the server, so a peer joining straight away can find nothing there.
  waitForShare: (shareId: string) => Promise<void>;
  stop: () => void;
};

// The server's storage keeps each document under <first two ID chars>/<rest>.
//
// TODO: List the documents through a higher-level API once the sync server
// offers one, rather than relying on the storage adapter's layout.
const readStoredDocumentIds = (dataDir: string): string[] =>
  fs
    .readdirSync(dataDir, { withFileTypes: true })
    .filter((prefix) => prefix.isDirectory())
    .flatMap((prefix) =>
      fs
        .readdirSync(path.join(dataDir, prefix.name), { withFileTypes: true })
        .filter((rest) => rest.isDirectory())
        .map((rest) => `${prefix.name}${rest.name}`)
    )
    .filter(isValidDocumentId);

const findFreePort = async (): Promise<number> => {
  const server = net.createServer();
  // Port 0 asks the system for a free port.
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as net.AddressInfo;
  await new Promise((resolve) => server.close(resolve));

  return port;
};

// Runs automerge-repo-sync-server locally, in place of the build-configured
// sync server. Passing the same port and data dir brings a stopped server back
// with its documents.
export const startSyncServer = async ({
  port: portInput,
  dataDir,
}: {
  port?: number;
  dataDir?: string;
} = {}): Promise<SyncServer> => {
  const port = portInput ?? (await findFreePort());
  const resolvedDataDir =
    dataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'v2-e2e-sync-'));

  const server: ChildProcess = spawn(
    process.execPath,
    [
      // The .bin entry is a shell shim on Windows, so run the package's script.
      path.join(
        'node_modules',
        '@automerge',
        'automerge-repo-sync-server',
        'src',
        'index.js'
      ),
    ],
    { env: { ...process.env, PORT: String(port), DATA_DIR: resolvedDataDir } }
  );

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('sync server did not start')),
      10_000
    );
    server.stdout?.on('data', (data: Buffer) => {
      if (data.toString().includes('Listening')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.on('error', reject);
  });

  const storedDocumentIds = () => readStoredDocumentIds(resolvedDataDir);

  return {
    url: `ws://127.0.0.1:${port}`,
    port,
    storedDocumentIds,
    waitForShare: async (shareId) => {
      const { documentId } = parseAutomergeUrl(shareId as AutomergeUrl);
      await expect
        .poll(storedDocumentIds, { timeout: 15_000 })
        .toContain(documentId);
    },
    stop: () => {
      server.kill();
      if (dataDir !== undefined) return;
      try {
        fs.rmSync(resolvedDataDir, { recursive: true, force: true });
      } catch {}
    },
  };
};

// A bare TCP listener standing in for the sync service. It answers nothing,
// so a test can check that the app never dialled it.
export const startTcpListener = async (): Promise<{
  url: string;
  expectNoConnectionsAfterWaiting: (ms?: number) => Promise<void>;
  stop: () => void;
}> => {
  let connectionCount = 0;
  const server = net.createServer(() => {
    connectionCount += 1;
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as net.AddressInfo;

  return {
    url: `ws://127.0.0.1:${port}`,
    expectNoConnectionsAfterWaiting: async (ms = 2_000) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      expect(connectionCount).toBe(0);
    },
    stop: () => server.close(),
  };
};

// Forwards TCP traffic to the sync server with a delay in both directions,
// standing in for the round-trip of a hosted sync service. setTimeout with a
// fixed delay preserves ordering, so frames arrive intact, just later.
export const startLatencyProxy = async ({
  targetPort,
  delayMs,
}: {
  targetPort: number;
  delayMs: number;
}): Promise<{ url: string; stop: () => void }> => {
  const server = net.createServer((client) => {
    const upstream = net.connect(targetPort, '127.0.0.1');
    const forward = (from: net.Socket, to: net.Socket) => {
      from.on('data', (chunk) => {
        setTimeout(() => {
          if (!to.destroyed) to.write(chunk);
        }, delayMs);
      });
      from.on('close', () => {
        setTimeout(() => to.destroy(), delayMs);
      });
      from.on('error', () => to.destroy());
    };
    forward(client, upstream);
    forward(upstream, client);
  });

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as net.AddressInfo;

  return {
    url: `ws://127.0.0.1:${port}`,
    stop: () => server.close(),
  };
};

export type DocumentContent = {
  kind: string;
  formatVersion: number;
  content: string;
};

// A plain automerge-repo client of the sync server, standing in for a peer.
export const connectPeer = (syncServerUrl: string) => {
  const repo = new Repo({
    network: [new WebSocketClientAdapter(syncServerUrl)],
  });

  return {
    // The peer's copy of a shared document, once it has synced.
    findDocument: (shareId: string) =>
      repo.find<DocumentContent>(shareId as AutomergeUrl, {
        signal: AbortSignal.timeout(15_000),
      }),
    disconnect: () => {
      for (const adapter of repo.networkSubsystem.adapters) {
        adapter.disconnect();
      }
    },
  };
};

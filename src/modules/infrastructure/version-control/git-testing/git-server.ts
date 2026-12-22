import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';

export type GitServer = {
  url: string;
  repositoriesDir: string;
  stop: () => Promise<void>;
};

type CgiResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: Buffer;
};

const httpBackendPath = (): string =>
  path.join(
    execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(),
    process.platform === 'win32' ? 'git-http-backend.exe' : 'git-http-backend'
  );

const parseCgiOutput = (output: Buffer): CgiResponse => {
  const headersEnd = output.indexOf('\r\n\r\n');
  const headers = output
    .subarray(0, headersEnd)
    .toString('utf8')
    .split('\r\n')
    .reduce<Record<string, string>>((parsed, line) => {
      const separator = line.indexOf(':');
      parsed[line.slice(0, separator).trim().toLowerCase()] = line
        .slice(separator + 1)
        .trim();
      return parsed;
    }, {});
  const { status = '200', ...responseHeaders } = headers;

  return {
    statusCode: parseInt(status, 10),
    headers: responseHeaders,
    body: output.subarray(headersEnd + 4),
  };
};

const runHttpBackend = async ({
  httpBackend,
  repositoriesDir,
  request,
}: {
  httpBackend: string;
  repositoriesDir: string;
  request: http.IncomingMessage;
}): Promise<CgiResponse> => {
  const [pathInfo, query = ''] = (request.url ?? '/').split('?');
  const header = (name: string): string =>
    [request.headers[name] ?? []].flat().join(', ');
  const contentLength = header('content-length');
  const backend = spawn(httpBackend, [], {
    env: {
      ...process.env,
      GIT_PROJECT_ROOT: repositoriesDir,
      GIT_HTTP_EXPORT_ALL: '1',
      // git http-backend accepts pushes only from a logged-in user.
      REMOTE_USER: 'alice',
      REQUEST_METHOD: request.method ?? 'GET',
      PATH_INFO: decodeURIComponent(pathInfo),
      QUERY_STRING: query,
      CONTENT_TYPE: header('content-type'),
      ...(contentLength === '' ? {} : { CONTENT_LENGTH: contentLength }),
      HTTP_CONTENT_ENCODING: header('content-encoding'),
      HTTP_GIT_PROTOCOL: header('git-protocol'),
    },
  });
  request.pipe(backend.stdin);

  const [output] = await Promise.all([
    buffer(backend.stdout),
    once(backend, 'close'),
  ]);

  return parseCgiOutput(output);
};

export const startGitServer = async (): Promise<GitServer> => {
  const repositoriesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-server-'));
  const httpBackend = httpBackendPath();
  const server = http.createServer((request, response) => {
    runHttpBackend({ httpBackend, repositoriesDir, request }).then(
      ({ statusCode, headers, body }) => {
        response.writeHead(statusCode, headers);
        response.end(body);
      },
      (error: unknown) => {
        response.writeHead(500);
        response.end(String(error));
      }
    );
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  const stop = async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
    fs.rmSync(repositoriesDir, { recursive: true, force: true });
  };

  return { url: `http://127.0.0.1:${port}`, repositoriesDir, stop };
};

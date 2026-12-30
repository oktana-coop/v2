import { on, once } from 'events';
import net from 'net';

const PORT_VARIABLE = 'E2E_CLIPBOARD_LOCK_PORT';
const GRANTED = 'granted';

const closed = (socket: net.Socket): Promise<void> =>
  new Promise((resolve) => socket.once('close', () => resolve()));

const grantToOneConnectionAtATime = async (
  server: net.Server
): Promise<void> => {
  // Connections in order of arrival, until the server closes.
  const connections = on(server, 'connection', {
    close: ['close'],
  }) as AsyncIterable<[net.Socket]>;

  for await (const [socket] of connections) {
    // Skip a connection whose process ended while it waited.
    if (!socket.destroyed) {
      socket.write(GRANTED);
      // The next connection is taken once this one has closed: its process is
      // done with the clipboard, or has ended.
      await closed(socket);
    }
  }
};

export const startClipboardLockServer = async (): Promise<{
  stop: () => void;
}> => {
  const server = net.createServer((socket) => {
    // A killed process resets its connection. 'close' follows the error.
    socket.on('error', () => {});
  });

  // Not awaited: the loop runs until the server closes.
  grantToOneConnectionAtATime(server);

  // Port 0 asks the system for a free port.
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as net.AddressInfo;

  // Processes started after this point inherit the variable.
  process.env[PORT_VARIABLE] = String(port);

  return { stop: () => server.close() };
};

export const withSystemClipboard = async <Result>(
  useClipboard: () => Promise<Result>
): Promise<Result> => {
  // Connecting joins the queue.
  const socket = net.connect(Number(process.env[PORT_VARIABLE]), '127.0.0.1');

  // The server writes to a connection when its turn has come.
  await once(socket, 'data');

  try {
    return await useClipboard();
  } finally {
    // Closing the connection lets the next one have its turn.
    socket.destroy();
  }
};

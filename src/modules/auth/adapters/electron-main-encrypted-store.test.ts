// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as Effect from 'effect/Effect';
import { app, safeStorage } from 'electron';

import {
  AccessControlError as FilesystemAccessControlError,
  DataIntegrityError as FilesystemDataIntegrityError,
  type Filesystem,
  RepositoryError as FilesystemRepositoryError,
} from '../../infrastructure/filesystem';
import { createAdapter as createFilesystem } from '../../infrastructure/filesystem/adapters/filesystem/electron-node-api';
import { NotFoundError, RepositoryError } from '../errors';
import { createAdapter } from './electron-main-encrypted-store';

vi.mock('electron', () => ({
  app: { getPath: vi.fn() },
  dialog: {},
  safeStorage: {
    isEncryptionAvailable: vi.fn(() => true),
    encryptString: vi.fn((text: string) => Buffer.from(text).reverse()),
    decryptString: vi.fn((encrypted: Buffer) =>
      Buffer.from(encrypted).reverse().toString()
    ),
  },
}));

const createEncryptedStore = ({
  filesystem = createFilesystem(),
}: { filesystem?: Filesystem } = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'encrypted-store-'));
  onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  vi.mocked(app.getPath).mockReturnValue(dir);

  return createAdapter({ filesystem });
};

const getFailure = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(Effect.flip(effect));

describe('readFromFileAndDecrypt', () => {
  it('gives back the content that was saved', async () => {
    const encryptedStore = createEncryptedStore();
    await Effect.runPromise(
      encryptedStore.encryptAndSaveToFile({
        content: 'secret',
        fileName: 'token.enc',
      })
    );

    const content = await Effect.runPromise(
      encryptedStore.readFromFileAndDecrypt({ fileName: 'token.enc' })
    );

    expect(content).toBe('secret');
  });

  it('fails with a not-found error when the file does not exist', async () => {
    const encryptedStore = createEncryptedStore();

    const failure = await getFailure(
      encryptedStore.readFromFileAndDecrypt({ fileName: 'token.enc' })
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });

  it.each([
    ['access to it is denied', new FilesystemAccessControlError('Denied')],
    ['reading it fails', new FilesystemRepositoryError('Disk error')],
    ['it is not binary', new FilesystemDataIntegrityError('Not binary')],
  ])(
    'fails with a repository error when the file exists but %s',
    async (_, filesystemError) => {
      const encryptedStore = createEncryptedStore({
        filesystem: {
          ...createFilesystem(),
          readBinaryFile: () => Effect.fail(filesystemError),
        },
      });

      const failure = await getFailure(
        encryptedStore.readFromFileAndDecrypt({ fileName: 'token.enc' })
      );

      expect(failure).toBeInstanceOf(RepositoryError);
      expect(failure.message).toBe(filesystemError.message);
    }
  );

  it('fails with a repository error when the content cannot be decrypted', async () => {
    const encryptedStore = createEncryptedStore();
    await Effect.runPromise(
      encryptedStore.encryptAndSaveToFile({
        content: 'secret',
        fileName: 'token.enc',
      })
    );
    vi.mocked(safeStorage.decryptString).mockImplementationOnce(() => {
      throw new Error('Wrong key');
    });

    const failure = await getFailure(
      encryptedStore.readFromFileAndDecrypt({ fileName: 'token.enc' })
    );

    expect(failure).toBeInstanceOf(RepositoryError);
    expect(failure.message).toBe('Wrong key');
  });
});

describe('encryptAndSaveToFile', () => {
  it('saves nothing when encryption is not available', async () => {
    const encryptedStore = createEncryptedStore();
    vi.mocked(safeStorage.isEncryptionAvailable).mockReturnValueOnce(false);

    const saveFailure = await getFailure(
      encryptedStore.encryptAndSaveToFile({
        content: 'secret',
        fileName: 'token.enc',
      })
    );
    const readFailure = await getFailure(
      encryptedStore.readFromFileAndDecrypt({ fileName: 'token.enc' })
    );

    expect(saveFailure).toBeInstanceOf(RepositoryError);
    expect(readFailure).toBeInstanceOf(NotFoundError);
  });
});

describe('deleteEncryptedFile', () => {
  it('removes the saved content', async () => {
    const encryptedStore = createEncryptedStore();
    await Effect.runPromise(
      encryptedStore.encryptAndSaveToFile({
        content: 'secret',
        fileName: 'token.enc',
      })
    );

    await Effect.runPromise(
      encryptedStore.deleteEncryptedFile({ fileName: 'token.enc' })
    );
    const failure = await getFailure(
      encryptedStore.readFromFileAndDecrypt({ fileName: 'token.enc' })
    );

    expect(failure).toBeInstanceOf(NotFoundError);
  });
});

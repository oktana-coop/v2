import * as Effect from 'effect/Effect';

import { NotFoundError } from '../errors';
import { type EncryptedStore } from '../ports/encrypted-store';

export const createInMemoryEncryptedStore = (
  files: Record<string, string> = {}
): EncryptedStore => {
  const stored = new Map(Object.entries(files));

  return {
    encryptAndSaveToFile: ({ fileName, content }) =>
      Effect.sync(() => {
        stored.set(fileName, content);
      }),
    readFromFileAndDecrypt: ({ fileName }) =>
      Effect.suspend(() => {
        const content = stored.get(fileName);
        return content === undefined
          ? Effect.fail(new NotFoundError('Encrypted file not found'))
          : Effect.succeed(content);
      }),
    deleteEncryptedFile: ({ fileName }) =>
      Effect.sync(() => {
        stored.delete(fileName);
      }),
  };
};

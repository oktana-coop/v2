import * as Effect from 'effect/Effect';

import { ValidationError } from '../../../errors';
import { buildTestStore, PROJECT_PATH } from './test-utils';

const { mockValidateAndAddRemote, mockPushToRemote, mockPullFromRemote } =
  vi.hoisted(() => ({
    mockValidateAndAddRemote: vi.fn(),
    mockPushToRemote: vi.fn(),
    mockPullFromRemote: vi.fn(),
  }));

vi.mock(
  '../../../../../../modules/infrastructure/version-control',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../../../../modules/infrastructure/version-control')
      >();

    return {
      ...actual,
      validateAndAddRemote: mockValidateAndAddRemote,
      pushToRemote: mockPushToRemote,
      pullFromRemote: mockPullFromRemote,
    };
  }
);

const store = buildTestStore();

beforeEach(() => {
  vi.clearAllMocks();
  mockValidateAndAddRemote.mockReturnValue(Effect.void);
  mockPushToRemote.mockReturnValue(Effect.void);
  mockPullFromRemote.mockReturnValue(Effect.void);
});

describe('without a token', () => {
  it('fails to add a remote with a validation error, before reaching Git', async () => {
    const failure = await Effect.runPromise(
      Effect.flip(
        store.addRemoteProject({
          projectId: PROJECT_PATH,
          remoteUrl: 'https://github.com/alice/paper.git',
        })
      )
    );

    expect(failure).toBeInstanceOf(ValidationError);
    expect(mockValidateAndAddRemote).not.toHaveBeenCalled();
  });

  it('fails to push with a validation error, before reaching Git', async () => {
    const failure = await Effect.runPromise(
      Effect.flip(store.pushToRemoteProject({ projectId: PROJECT_PATH }))
    );

    expect(failure).toBeInstanceOf(ValidationError);
    expect(mockPushToRemote).not.toHaveBeenCalled();
  });

  it('fails to pull with a validation error, before reaching Git', async () => {
    const failure = await Effect.runPromise(
      Effect.flip(store.pullFromRemoteProject({ projectId: PROJECT_PATH }))
    );

    expect(failure).toBeInstanceOf(ValidationError);
    expect(mockPullFromRemote).not.toHaveBeenCalled();
  });
});

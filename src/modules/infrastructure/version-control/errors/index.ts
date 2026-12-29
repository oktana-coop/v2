import * as Cause from 'effect/Cause';

import { MergeConflictInfo, type RemoteProtocol } from '../models';

export const VersionControlRepositoryErrorTag = 'VersionControlRepositoryError';
export class RepositoryError extends Cause.YieldableError {
  readonly _tag = VersionControlRepositoryErrorTag;
}

export const VersionControlNotFoundErrorTag = 'VersionControlNotFoundError';
export class NotFoundError extends Cause.YieldableError {
  readonly _tag = VersionControlNotFoundErrorTag;
}

export const VersionControlMigrationErrorTag = 'VersionControlMigrationError';
export class MigrationError extends Cause.YieldableError {
  readonly _tag = VersionControlMigrationErrorTag;
}

export const VersionControlValidationErrorTag = 'VersionControlValidationError';
export class ValidationError extends Cause.YieldableError {
  readonly _tag = VersionControlValidationErrorTag;
}

export const VersionControlMergeConflictErrorTag =
  'VersionControlMergeConflictError';
export class MergeConflictError extends Cause.YieldableError {
  readonly _tag = VersionControlMergeConflictErrorTag;
  readonly data;

  constructor(message: string, data: MergeConflictInfo) {
    super(message);
    this.data = data;
  }
}

export const VersionControlDeletedDocumentErrorTag =
  'VersionControlDeletedDocumentError';
export class DeletedDocumentError extends Cause.YieldableError {
  readonly _tag = VersionControlDeletedDocumentErrorTag;
  readonly data;

  constructor(message: string, data: { parentCommitId: string | null }) {
    super(message);
    this.data = data;
  }
}

export const VersionControlSyncProviderErrorTag =
  'VersionControlSyncProviderError';
export class SyncProviderError extends Cause.YieldableError {
  readonly _tag = VersionControlSyncProviderErrorTag;
}

export const VersionControlBranchSwitchConflictErrorTag =
  'VersionControlBranchSwitchConflictError';
export class BranchSwitchConflictError extends Cause.YieldableError {
  readonly _tag = VersionControlBranchSwitchConflictErrorTag;
  readonly data;

  constructor(message: string, data: { filepaths: string[] }) {
    super(message);
    this.data = data;
  }
}

export const VersionControlUnsupportedRemoteProtocolErrorTag =
  'VersionControlUnsupportedRemoteProtocolError';
export class UnsupportedRemoteProtocolError extends Cause.YieldableError {
  readonly _tag = VersionControlUnsupportedRemoteProtocolErrorTag;
  readonly data;

  constructor(message: string, data: { protocol: RemoteProtocol }) {
    super(message);
    this.data = data;
  }
}

export const VersionControlSyncProviderAuthenticationErrorTag =
  'VersionControlSyncProviderAuthenticationError';
export class SyncProviderAuthenticationError extends Cause.YieldableError {
  readonly _tag = VersionControlSyncProviderAuthenticationErrorTag;
  readonly data;

  constructor(message: string, data: { url: string }) {
    super(message);
    this.data = data;
  }
}

export const VersionControlSyncProviderAuthorizationErrorTag =
  'VersionControlSyncProviderAuthorizationError';
export class SyncProviderAuthorizationError extends Cause.YieldableError {
  readonly _tag = VersionControlSyncProviderAuthorizationErrorTag;
  readonly data;

  constructor(message: string, data: { url: string; reason: string | null }) {
    super(message);
    this.data = data;
  }
}

export const VersionControlSyncProviderArtifactNotFoundErrorTag =
  'VersionControlSyncProviderArtifactNotFoundError';
export class SyncProviderArtifactNotFoundError extends Cause.YieldableError {
  readonly _tag = VersionControlSyncProviderArtifactNotFoundErrorTag;
  readonly data;

  constructor(message: string, data: { url: string }) {
    super(message);
    this.data = data;
  }
}

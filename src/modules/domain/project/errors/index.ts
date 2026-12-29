import * as Cause from 'effect/Cause';

import { type Branch } from '../../../infrastructure/version-control';

export const VersionedProjectRepositoryErrorTag =
  'VersionedProjectRepositoryError';
export class RepositoryError extends Cause.YieldableError {
  readonly _tag = VersionedProjectRepositoryErrorTag;
}

export const VersionedProjectNotFoundErrorTag = 'VersionedProjectNotFoundError';
export class NotFoundError extends Cause.YieldableError {
  readonly _tag = VersionedProjectNotFoundErrorTag;
}

export const VersionedProjectMissingProjectMetadataErrorTag =
  'VersionedProjectMissingProjectMetadataError';
export class MissingProjectMetadataError extends Cause.YieldableError {
  readonly _tag = VersionedProjectMissingProjectMetadataErrorTag;
}

export const VersionedProjectDataIntegrityErrorTag =
  'VersionedProjectDataIntegrityError';
export class DataIntegrityError extends Cause.YieldableError {
  readonly _tag = VersionedProjectDataIntegrityErrorTag;
}

export const VersionedProjectValidationErrorTag =
  'VersionedProjectValidationError';
export class ValidationError extends Cause.YieldableError {
  readonly _tag = VersionedProjectValidationErrorTag;
}

export const VersionedProjectDeletedDocumentErrorTag =
  'VersionedProjectDeletedDocumentError';
export class DeletedDocumentError extends Cause.YieldableError {
  readonly _tag = VersionedProjectDeletedDocumentErrorTag;
  readonly data;

  constructor(message: string, data: { parentCommitId: string | null }) {
    super(message);
    this.data = data;
  }
}

export const VersionedProjectDocumentNotOnCurrentRefErrorTag =
  'VersionedProjectDocumentNotOnCurrentRefError';
export class DocumentNotOnCurrentRefError extends Cause.YieldableError {
  readonly _tag = VersionedProjectDocumentNotOnCurrentRefErrorTag;
  readonly data;

  constructor(message: string, data: { currentBranch: Branch | null }) {
    super(message);
    this.data = data;
  }
}

export const SharedDocumentOnAnotherBranchErrorTag =
  'SharedDocumentOnAnotherBranchError';
export class SharedDocumentOnAnotherBranchError extends Cause.YieldableError {
  readonly _tag = SharedDocumentOnAnotherBranchErrorTag;
  readonly data;

  constructor(message: string, data: { branch: Branch }) {
    super(message);
    this.data = data;
  }
}

export const SharedDocumentNotInProjectErrorTag =
  'SharedDocumentNotInProjectError';
export class SharedDocumentNotInProjectError extends Cause.YieldableError {
  readonly _tag = SharedDocumentNotInProjectErrorTag;
}

export const PendingEditsNotSavedErrorTag = 'PendingEditsNotSavedError';
export class PendingEditsNotSavedError extends Cause.YieldableError {
  readonly _tag = PendingEditsNotSavedErrorTag;
  readonly data;

  constructor(message: string, data: { cause: unknown }) {
    super(message);
    this.data = data;
  }
}

export const VersionedProjectTextDecodingErrorTag =
  'VersionedProjectTextDecodingError';
export class TextDecodingError extends Cause.YieldableError {
  readonly _tag = VersionedProjectTextDecodingErrorTag;
}

export const RemoteProjectNotFoundErrorTag = 'RemoteProjectNotFoundError';
export class RemoteProjectNotFoundError extends Cause.YieldableError {
  readonly _tag = RemoteProjectNotFoundErrorTag;
  readonly data;

  constructor(message: string, data: { url: string }) {
    super(message);
    this.data = data;
  }
}

export const GithubAppNotInstalledErrorTag = 'GithubAppNotInstalledError';
export class GithubAppNotInstalledError extends Cause.YieldableError {
  readonly _tag = GithubAppNotInstalledErrorTag;
}

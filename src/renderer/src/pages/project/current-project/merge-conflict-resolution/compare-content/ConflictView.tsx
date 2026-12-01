import { type RichTextDocument } from '../../../../../../../modules/domain/rich-text';
import {
  type CompareContentConflict,
  isContentConflict,
  type MergeConflictInfo,
} from '../../../../../../../modules/infrastructure/version-control';
import { LongTextSkeleton } from '../../../../../components/progress/skeletons/LongText';
import { UnsupportedConflict } from '../UnsupportedConflict';
import {
  type PlainTextConflictEdit,
  PlainTextContentConflict,
} from './plain-text/PlainTextContentConflict';
import { RichTextContentConflict } from './rich-text/RichTextContentConflict';

export type ConflictViewProps = {
  conflict: CompareContentConflict | null;
  mergeConflictInfo: MergeConflictInfo;
  isPlainTextConflict: boolean;
  isEditorToolbarOpen: boolean;
  showDiff: boolean;
  onPlainTextEdit: (args: {
    path: string;
    edit: PlainTextConflictEdit;
  }) => void;
  onRichTextEdit: (args: {
    path: string;
    doc: RichTextDocument;
  }) => Promise<void>;
  onNotMergeableAsRichText: (path: string) => void;
};

export const ConflictView = ({
  conflict,
  mergeConflictInfo,
  isPlainTextConflict,
  isEditorToolbarOpen,
  showDiff,
  onPlainTextEdit,
  onRichTextEdit,
  onNotMergeableAsRichText,
}: ConflictViewProps) => {
  if (!conflict) {
    return <LongTextSkeleton />;
  }

  // TODO: Implement AddAddConflict.
  // In this case it's probably best to ask from the user
  // to select one of the two versions instead of comparing.
  if (!isContentConflict(conflict)) {
    return (
      <UnsupportedConflict>
        v2 is not yet able to handle this conflict type. Please reach out to us
        for support.
      </UnsupportedConflict>
    );
  }

  if (isPlainTextConflict) {
    return (
      <PlainTextContentConflict
        key={conflict.path}
        conflict={conflict}
        onEdit={(edit) => onPlainTextEdit({ path: conflict.path, edit })}
      />
    );
  }

  return (
    <RichTextContentConflict
      conflict={conflict}
      mergeConflictInfo={mergeConflictInfo}
      isEditorToolbarOpen={isEditorToolbarOpen}
      showDiff={showDiff}
      onDocChange={(doc) => onRichTextEdit({ path: conflict.path, doc })}
      onNotMergeableAsRichText={() => onNotMergeableAsRichText(conflict.path)}
    />
  );
};

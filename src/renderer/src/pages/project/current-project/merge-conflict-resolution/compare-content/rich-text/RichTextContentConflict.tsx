import { useContext, useEffect, useRef, useState } from 'react';

import {
  parseProjectRelPath,
  type ProjectId,
} from '../../../../../../../../modules/domain/project';
import { type RichTextDocument } from '../../../../../../../../modules/domain/rich-text';
import {
  ContentConflict as ContentConflictType,
  type MergeConflictInfo,
} from '../../../../../../../../modules/infrastructure/version-control';
import {
  ProjectContext,
  useAssetInsertion,
  useAssetSrcResolver,
} from '../../../../../../app-state';
import { LongTextSkeleton } from '../../../../../../components/progress/skeletons/LongText';
import { SnapshotRichTextDocumentEditor } from '../../../../../../components/rich-text-editing/SnapshotRichTextDocumentEditor';
import { useMergeConflictResolution } from '../../use-merge-conflict-resolution';
import { SuggestedMergeInfoPanel } from './SuggestedMergeInfoPanel';

export type RichTextContentConflictProps = {
  conflict: ContentConflictType;
  mergeConflictInfo: MergeConflictInfo;
  isEditorToolbarOpen: boolean;
  showDiff: boolean;
  onDocChange: (doc: RichTextDocument) => Promise<void>;
  onNotMergeableAsRichText: () => void;
};

export const RichTextContentConflict = ({
  conflict,
  mergeConflictInfo,
  isEditorToolbarOpen,
  showDiff,
  onDocChange,
  onNotMergeableAsRichText,
}: RichTextContentConflictProps) => {
  const { projectId } = useContext(ProjectContext);
  const resolveAssetSrc = useAssetSrcResolver({
    docPath: parseProjectRelPath(conflict.path),
  });
  const pickAsset = useAssetInsertion(conflict.targetArtifactId);
  const [suggestedResolution, setSuggestedResolution] = useState<{
    docBefore: RichTextDocument;
    docAfter: RichTextDocument;
  } | null>(null);
  const { suggestRichTextContentMerge } = useMergeConflictResolution();

  // Refs let the effect call the latest callbacks without suggesting the merge again when they change.
  // TODO: Use useEffectEvent instead once we're on React 19.2.
  const onDocChangeRef = useRef(onDocChange);
  const onNotMergeableAsRichTextRef = useRef(onNotMergeableAsRichText);
  useEffect(() => {
    onDocChangeRef.current = onDocChange;
    onNotMergeableAsRichTextRef.current = onNotMergeableAsRichText;
  });

  useEffect(() => {
    let isLatest = true;

    const suggestMerge = async (projId: ProjectId) => {
      try {
        const { targetDocument, mergedDocument } =
          await suggestRichTextContentMerge({
            projectId: projId,
            sourceDocumentId: conflict.sourceArtifactId,
            targetDocumentId: conflict.targetArtifactId,
            commonAncestorDocumentId: conflict.commonAncestorArtifactId,
            mergeConflictInfo,
          });

        if (!isLatest) return;

        setSuggestedResolution({
          docBefore: targetDocument,
          docAfter: mergedDocument,
        });

        onDocChangeRef.current(mergedDocument);
      } catch (err) {
        if (!isLatest) return;
        console.error(err);
        onNotMergeableAsRichTextRef.current();
      }
    };

    if (projectId) {
      suggestMerge(projectId);
    }

    return () => {
      isLatest = false;
    };
  }, [conflict, projectId, mergeConflictInfo, suggestRichTextContentMerge]);

  if (!suggestedResolution) {
    return <LongTextSkeleton />;
  }

  return (
    <div>
      <div className="p-4">
        <SuggestedMergeInfoPanel />
      </div>
      <SnapshotRichTextDocumentEditor
        doc={suggestedResolution.docAfter}
        isToolbarOpen={isEditorToolbarOpen}
        onDocChange={onDocChange}
        assetResolution={{ pickAsset, resolveAssetSrc }}
        showDiffWith={showDiff ? suggestedResolution.docBefore : undefined}
      />
    </div>
  );

  return null;
};

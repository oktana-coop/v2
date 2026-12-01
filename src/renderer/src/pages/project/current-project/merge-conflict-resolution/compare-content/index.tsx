import { useCallback, useContext, useEffect, useState } from 'react';
import { useParams } from 'react-router';

import {
  artifactKinds,
  inferArtifactKindFromExtension,
} from '../../../../../../../modules/domain/project';
import { type RichTextDocument } from '../../../../../../../modules/domain/rich-text';
import { ProseMirrorContext } from '../../../../../../../modules/domain/rich-text/react/prosemirror-context';
import { type CompareContentConflict as CompareContentConflictType } from '../../../../../../../modules/infrastructure/version-control';
import { ProjectContext } from '../../../../../app-state';
import { MergeConflictResolutionActionsBar } from '../ActionsBar';
import { useMergeConflictResolution } from '../use-merge-conflict-resolution';
import { ConflictView } from './ConflictView';
import { type PlainTextConflictEdit } from './plain-text/PlainTextContentConflict';

export const CompareContentConflictResolution = () => {
  const { compareContentPath } = useParams();
  const { projectId } = useContext(ProjectContext);
  const { view: editorView } = useContext(ProseMirrorContext);
  const {
    mergeConflictInfo,
    compareContentConflicts,
    abortMerge,
    resolveRichTextContentConflict,
    resolvePlainTextContentConflict,
  } = useMergeConflictResolution();
  const [conflict, setConflict] = useState<CompareContentConflictType | null>(
    null
  );
  const [richTextEdits] = useState<Record<string, RichTextDocument>>({});
  const [plainTextEdits, setPlainTextEdits] = useState<
    Record<string, PlainTextConflictEdit>
  >({});
  // Rich-text documents whose conflict is resolved as plain text,
  // since no rich-text merge could be suggested.
  const [notMergeableAsRichTextPaths, setNotMergeableAsRichTextPaths] =
    useState<ReadonlySet<string>>(new Set());
  const [isEditorToolbarOpen, toggleEditorToolbar] = useState<boolean>(false);
  const [showDiff, setShowDiff] = useState<boolean>(true);

  const isPlainTextConflict =
    conflict !== null &&
    (inferArtifactKindFromExtension(conflict.path) ===
      artifactKinds.PLAIN_TEXT_DOCUMENT ||
      notMergeableAsRichTextPaths.has(conflict.path));
  const plainTextEdit = conflict ? plainTextEdits[conflict.path] : undefined;
  const canResolvePlainTextConflict =
    plainTextEdit !== undefined && !plainTextEdit.hasMergeConflictMarkers;

  useEffect(() => {
    const selectedConflict = compareContentConflicts.find(
      (conf) => conf.path === compareContentPath
    );
    setConflict(selectedConflict ?? null);
  }, [compareContentConflicts, compareContentPath]);

  const handleEditorToolbarToggle = useCallback(() => {
    toggleEditorToolbar(!isEditorToolbarOpen);
    editorView?.focus();
  }, [editorView, isEditorToolbarOpen]);

  const handleSetShowDiff = (checked: boolean) => {
    setShowDiff(checked);
  };

  const handleAbortMerge = () => {
    abortMerge();
  };

  const handleRichTextEdit = async ({
    path,
    doc,
  }: {
    path: string;
    doc: RichTextDocument;
  }) => {
    richTextEdits[path] = doc;
  };

  const handlePlainTextEdit = ({
    path,
    edit,
  }: {
    path: string;
    edit: PlainTextConflictEdit;
  }) => {
    setPlainTextEdits((edits) => ({
      ...edits,
      [path]: edit,
    }));
  };

  const handleNotMergeableAsRichText = (path: string) => {
    setNotMergeableAsRichTextPaths((paths) => new Set(paths).add(path));
  };

  const handleResolveConflict = async () => {
    if (!projectId || !conflict) {
      return;
    }

    if (isPlainTextConflict) {
      if (plainTextEdit && canResolvePlainTextConflict) {
        await resolvePlainTextContentConflict({
          documentId: conflict.targetArtifactId,
          projectId,
          content: plainTextEdit.content,
        });
      }
      return;
    }

    if (richTextEdits[conflict.path]) {
      await resolveRichTextContentConflict({
        documentId: conflict.targetArtifactId,
        projectId,
        doc: richTextEdits[conflict.path],
      });
    }
  };

  if (!mergeConflictInfo) {
    return null;
  }

  const conflictView = (
    <ConflictView
      conflict={conflict}
      mergeConflictInfo={mergeConflictInfo}
      isPlainTextConflict={isPlainTextConflict}
      isEditorToolbarOpen={isEditorToolbarOpen}
      showDiff={showDiff}
      onPlainTextEdit={handlePlainTextEdit}
      onRichTextEdit={handleRichTextEdit}
      onNotMergeableAsRichText={handleNotMergeableAsRichText}
    />
  );

  return (
    <div className="relative flex w-full flex-col overflow-hidden">
      <div className="w-full">
        <MergeConflictResolutionActionsBar
          mergeConflictInfo={mergeConflictInfo}
          hasEditorToolbarToggle={!isPlainTextConflict}
          onEditorToolbarToggle={handleEditorToolbarToggle}
          onAbortMerge={handleAbortMerge}
          hasResolveConflictButton
          isResolveConflictDisabled={
            isPlainTextConflict && !canResolvePlainTextConflict
          }
          onResolveConflict={handleResolveConflict}
          hasShowDiffCheckbox={!isPlainTextConflict}
          showDiff={showDiff}
          onSetShowDiffChecked={handleSetShowDiff}
        />
      </div>
      {isPlainTextConflict ? (
        <div className="flex min-h-0 w-full flex-auto flex-col">
          {conflictView}
        </div>
      ) : (
        <div className="flex w-full flex-auto flex-col items-center overflow-auto">
          <div className="flex w-full max-w-3xl flex-col">{conflictView}</div>
        </div>
      )}
    </div>
  );
};

// Note the ?url suffix
import wasmUrl from '@automerge/automerge/automerge.wasm?url';
import * as Automerge from '@automerge/automerge/slim';
import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';

import { mapErrorTo } from '../../../../../utils/errors';
import {
  RepresentationTransformError,
  ResolveMergeConflictsError,
} from '../../errors';
import {
  CURRENT_SCHEMA_VERSION,
  RichTextDocument,
  richTextRepresentations,
} from '../../models';
import {
  getSpans,
  getSpansString,
  type RichTextDocumentSpan,
} from '../../models/document/automerge';
import {
  type MergeConflictResolver,
  type RepresentationTransform,
} from '../../ports';
import { hasAttributeOfNeitherSide } from './attributes';
import { hasMetadataChangedOnBothSides } from './metadata';
import { hasRawBlockChangedOnBothSides } from './raw-blocks';

export const createAdapter = ({
  transformToText,
}: {
  transformToText: RepresentationTransform['transformToText'];
}): MergeConflictResolver => {
  const initializeAutomerge = Effect.tryPromise({
    try: () => Automerge.initializeWasm(wasmUrl),
    catch: mapErrorTo(
      RepresentationTransformError,
      'Error in initializing Automerge.'
    ),
  });

  const getDocumentAutomergeSpans = (
    document: RichTextDocument
  ): Effect.Effect<
    RichTextDocumentSpan[],
    RepresentationTransformError,
    never
  > =>
    Effect.tryPromise({
      try: async () => {
        const automergeSpansJson = await transformToText({
          from: document.representation,
          to: richTextRepresentations.AUTOMERGE,
          input: document.content,
        });

        return JSON.parse(automergeSpansJson) as RichTextDocumentSpan[];
      },
      catch: mapErrorTo(
        RepresentationTransformError,
        'Error in converting document to Automerge.'
      ),
    });

  const resolveMergeConflicts: MergeConflictResolver['resolveMergeConflicts'] =
    ({ sourceDocument, targetDocument, commonAncestorDocument }) =>
      pipe(
        initializeAutomerge,
        Effect.flatMap(() =>
          Effect.all(
            {
              commonAncestorSpans: getDocumentAutomergeSpans(
                commonAncestorDocument
              ),
              sourceSpans: getDocumentAutomergeSpans(sourceDocument),
              targetSpans: getDocumentAutomergeSpans(targetDocument),
            },
            { concurrency: 'unbounded' }
          )
        ),
        Effect.filterOrFail(
          (spans) => !hasMetadataChangedOnBothSides(spans),
          () =>
            new ResolveMergeConflictsError(
              "The metadata changed on both sides, which a rich-text merge can't combine."
            )
        ),
        Effect.filterOrFail(
          (spans) => !hasRawBlockChangedOnBothSides(spans),
          () =>
            new ResolveMergeConflictsError(
              "A raw block changed on both sides, which a rich-text merge can't combine."
            )
        ),
        Effect.bind('commonAncestorAutomergeDoc', ({ commonAncestorSpans }) =>
          pipe(
            Effect.sync(() =>
              Automerge.from<RichTextDocument>({
                schemaVersion: CURRENT_SCHEMA_VERSION,
                representation: richTextRepresentations.AUTOMERGE,
                content: '',
              })
            ),
            Effect.flatMap((emptyDoc) =>
              Effect.try({
                try: () =>
                  Automerge.change(emptyDoc, (doc) =>
                    Automerge.updateSpans(doc, ['content'], commonAncestorSpans)
                  ),
                catch: mapErrorTo(
                  RepresentationTransformError,
                  'Error in creating an Automerge document corresponding to the common ancestor (base).'
                ),
              })
            )
          )
        ),
        Effect.bind(
          'sourceDocumentAutomergeDoc',
          ({ commonAncestorAutomergeDoc, sourceSpans }) =>
            Effect.try({
              try: () => {
                const clonedCommonAncestor = Automerge.clone(
                  commonAncestorAutomergeDoc
                );

                return Automerge.change(clonedCommonAncestor, (doc) =>
                  Automerge.updateSpans(doc, ['content'], sourceSpans)
                );
              },
              catch: mapErrorTo(
                RepresentationTransformError,
                'Error in creating an Automerge document corresponding to the source commit version.'
              ),
            })
        ),
        Effect.bind(
          'targetDocumentAutomergeDoc',
          ({ commonAncestorAutomergeDoc, targetSpans }) =>
            Effect.try({
              try: () => {
                const clonedCommonAncestor = Automerge.clone(
                  commonAncestorAutomergeDoc
                );

                return Automerge.change(clonedCommonAncestor, (doc) =>
                  Automerge.updateSpans(doc, ['content'], targetSpans)
                );
              },
              catch: mapErrorTo(
                RepresentationTransformError,
                'Error in creating an Automerge document corresponding to the target commit version.'
              ),
            })
        ),
        Effect.flatMap(
          ({
            sourceSpans,
            targetSpans,
            sourceDocumentAutomergeDoc,
            targetDocumentAutomergeDoc,
          }) =>
            pipe(
              Effect.try({
                try: () => {
                  const mergedAutomergeDoc = Automerge.merge(
                    sourceDocumentAutomergeDoc,
                    targetDocumentAutomergeDoc
                  );

                  const automergeConflicts = Automerge.getConflicts(
                    mergedAutomergeDoc,
                    'content'
                  );

                  return {
                    mergedAutomergeDoc,
                    automergeConflicts,
                  };
                },
                catch: mapErrorTo(
                  ResolveMergeConflictsError,
                  'Error in merging source and target versions using Automerge.'
                ),
              }),
              Effect.filterOrFail(
                ({ mergedAutomergeDoc }) =>
                  !hasAttributeOfNeitherSide({
                    sourceSpans,
                    targetSpans,
                    mergedSpans: getSpans(mergedAutomergeDoc),
                  }),
                () =>
                  new ResolveMergeConflictsError(
                    "A block's attributes changed on both sides, which a rich-text merge can't combine."
                  )
              ),
              Effect.flatMap(({ mergedAutomergeDoc }) =>
                Effect.tryPromise({
                  try: async () => {
                    const mergedDocumentContent = await transformToText({
                      from: richTextRepresentations.AUTOMERGE,
                      to: targetDocument.representation,
                      input: getSpansString(mergedAutomergeDoc),
                    });

                    return {
                      mergedDocument: {
                        schemaVersion: CURRENT_SCHEMA_VERSION,
                        representation: targetDocument.representation,
                        content: mergedDocumentContent,
                      },
                    };
                  },
                  catch: mapErrorTo(
                    RepresentationTransformError,
                    'Error in converting merged document to original representation.'
                  ),
                })
              )
            )
        )
      );

  return {
    resolveMergeConflicts,
  };
};

import { type RichTextDocumentSpan } from '../../models/document/automerge';

const METADATA_BLOCK_TYPE = '__ext__meta';

const hasSerializedMetadata = (attrs: unknown): attrs is { meta: string } =>
  typeof attrs === 'object' &&
  attrs !== null &&
  'meta' in attrs &&
  typeof attrs.meta === 'string';

const findSerializedMetadata = (
  spans: RichTextDocumentSpan[]
): string | null => {
  const metadataBlock = spans.find(
    (span) => span.type === 'block' && span.value.type === METADATA_BLOCK_TYPE
  );

  if (metadataBlock?.type !== 'block') {
    return null;
  }

  const { attrs } = metadataBlock.value;

  return hasSerializedMetadata(attrs) ? attrs.meta : null;
};

export const hasMetadataChangedOnBothSides = ({
  commonAncestorSpans,
  sourceSpans,
  targetSpans,
}: {
  commonAncestorSpans: RichTextDocumentSpan[];
  sourceSpans: RichTextDocumentSpan[];
  targetSpans: RichTextDocumentSpan[];
}): boolean => {
  const commonAncestorMetadata = findSerializedMetadata(commonAncestorSpans);

  return (
    findSerializedMetadata(sourceSpans) !== commonAncestorMetadata &&
    findSerializedMetadata(targetSpans) !== commonAncestorMetadata
  );
};

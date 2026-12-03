import { type RichTextDocumentSpan } from '../../models/document/automerge';

const RAW_BLOCK_TYPE = '__ext__raw_block';

type RawBlock = { format: string; text: string };

const hasFormat = (attrs: unknown): attrs is { format: string } =>
  typeof attrs === 'object' &&
  attrs !== null &&
  'format' in attrs &&
  typeof attrs.format === 'string';

const blockText = ({
  spans,
  markerIndex,
}: {
  spans: RichTextDocumentSpan[];
  markerIndex: number;
}): string => {
  const spansAfterMarker = spans.slice(markerIndex + 1);
  const nextMarkerIndex = spansAfterMarker.findIndex(
    (span) => span.type === 'block'
  );
  const textSpans =
    nextMarkerIndex === -1
      ? spansAfterMarker
      : spansAfterMarker.slice(0, nextMarkerIndex);

  return textSpans
    .map((span) => (span.type === 'text' ? span.value : ''))
    .join('');
};

const findRawBlocks = (spans: RichTextDocumentSpan[]): RawBlock[] =>
  spans.flatMap((span, index) => {
    if (span.type !== 'block' || span.value.type !== RAW_BLOCK_TYPE) {
      return [];
    }

    const { attrs } = span.value;

    return hasFormat(attrs)
      ? [
          {
            format: attrs.format,
            text: blockText({ spans, markerIndex: index }),
          },
        ]
      : [];
  });

const isSameRawBlock =
  (rawBlock: RawBlock) =>
  (otherRawBlock: RawBlock): boolean =>
    rawBlock.format === otherRawBlock.format &&
    rawBlock.text === otherRawBlock.text;

// A raw block of the common ancestor that neither side still has was changed or removed on both sides.
export const hasRawBlockChangedOnBothSides = ({
  commonAncestorSpans,
  sourceSpans,
  targetSpans,
}: {
  commonAncestorSpans: RichTextDocumentSpan[];
  sourceSpans: RichTextDocumentSpan[];
  targetSpans: RichTextDocumentSpan[];
}): boolean => {
  const sidesRawBlocks = [
    ...findRawBlocks(sourceSpans),
    ...findRawBlocks(targetSpans),
  ];

  return findRawBlocks(commonAncestorSpans).some(
    (commonAncestorRawBlock) =>
      !sidesRawBlocks.some(isSameRawBlock(commonAncestorRawBlock))
  );
};

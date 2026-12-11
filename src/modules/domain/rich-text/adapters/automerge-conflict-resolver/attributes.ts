import { type RichTextDocumentSpan } from '../../models/document/automerge';

const BLOCK_TYPES_WITH_ATTRIBUTES = [
  'heading',
  'code-block',
  'image',
  '__ext__figure',
];

const findStrings = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [value];
  }

  return typeof value === 'object' && value !== null
    ? Object.values(value).flatMap(findStrings)
    : [];
};

const findAttributeStrings = (spans: RichTextDocumentSpan[]): string[] =>
  spans.flatMap((span) =>
    span.type === 'block' &&
    BLOCK_TYPES_WITH_ATTRIBUTES.some((type) => type === span.value.type)
      ? findStrings(span.value.attrs)
      : []
  );

export const hasAttributeOfNeitherSide = ({
  sourceSpans,
  targetSpans,
  mergedSpans,
}: {
  sourceSpans: RichTextDocumentSpan[];
  targetSpans: RichTextDocumentSpan[];
  mergedSpans: RichTextDocumentSpan[];
}): boolean => {
  const sidesAttributeStrings = new Set([
    ...findAttributeStrings(sourceSpans),
    ...findAttributeStrings(targetSpans),
  ]);

  return findAttributeStrings(mergedSpans).some(
    (attributeString) => !sidesAttributeStrings.has(attributeString)
  );
};

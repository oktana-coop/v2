import { describe, expect, it } from 'vitest';

import { type RichTextDocumentSpan } from '../../models/document/automerge';
import { hasMetadataChangedOnBothSides } from './metadata';

const metadataBlock = (meta: string): RichTextDocumentSpan => ({
  type: 'block',
  value: {
    type: '__ext__meta',
    parents: [],
    isEmbed: true,
    attrs: { meta },
  },
});

const paragraph = (text: string): RichTextDocumentSpan[] => [
  {
    type: 'block',
    value: { type: 'paragraph', parents: [], isEmbed: false, attrs: {} },
  },
  { type: 'text', value: text },
];

const titled = (title: string): RichTextDocumentSpan =>
  metadataBlock(`{"title":{"t":"MetaString","c":"${title}"}}`);

describe('hasMetadataChangedOnBothSides', () => {
  it('is true when both sides changed the metadata', () => {
    const result = hasMetadataChangedOnBothSides({
      commonAncestorSpans: [titled('Base'), ...paragraph('Text.')],
      sourceSpans: [titled('Source'), ...paragraph('Text.')],
      targetSpans: [titled('Target'), ...paragraph('Text.')],
    });

    expect(result).toBe(true);
  });

  it('is true when both sides changed the metadata in the same way', () => {
    const result = hasMetadataChangedOnBothSides({
      commonAncestorSpans: [titled('Base'), ...paragraph('Text.')],
      sourceSpans: [titled('New'), ...paragraph('Text.')],
      targetSpans: [titled('New'), ...paragraph('Text.')],
    });

    expect(result).toBe(true);
  });

  it('is true when both sides added metadata', () => {
    const result = hasMetadataChangedOnBothSides({
      commonAncestorSpans: paragraph('Text.'),
      sourceSpans: [titled('Source'), ...paragraph('Text.')],
      targetSpans: [titled('Target'), ...paragraph('Text.')],
    });

    expect(result).toBe(true);
  });

  it('is false when only one side changed the metadata', () => {
    const result = hasMetadataChangedOnBothSides({
      commonAncestorSpans: [titled('Base'), ...paragraph('Text.')],
      sourceSpans: [titled('Source'), ...paragraph('Text on source.')],
      targetSpans: [titled('Base'), ...paragraph('Text on target.')],
    });

    expect(result).toBe(false);
  });

  it('is false when only one side removed the metadata', () => {
    const result = hasMetadataChangedOnBothSides({
      commonAncestorSpans: [titled('Base'), ...paragraph('Text.')],
      sourceSpans: paragraph('Text.'),
      targetSpans: [titled('Base'), ...paragraph('Text.')],
    });

    expect(result).toBe(false);
  });

  it('is false for documents without metadata', () => {
    const result = hasMetadataChangedOnBothSides({
      commonAncestorSpans: paragraph('Text.'),
      sourceSpans: paragraph('Text on source.'),
      targetSpans: paragraph('Text on target.'),
    });

    expect(result).toBe(false);
  });
});

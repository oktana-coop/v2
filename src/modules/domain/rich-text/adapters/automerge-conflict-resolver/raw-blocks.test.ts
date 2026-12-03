import { describe, expect, it } from 'vitest';

import { type RichTextDocumentSpan } from '../../models/document/automerge';
import { hasRawBlockChangedOnBothSides } from './raw-blocks';

const rawBlock = ({
  format,
  text,
}: {
  format: string;
  text: string;
}): RichTextDocumentSpan[] => [
  {
    type: 'block',
    value: {
      type: '__ext__raw_block',
      parents: [],
      isEmbed: false,
      attrs: { format },
    },
  },
  { type: 'text', value: text },
];

const html = (text: string): RichTextDocumentSpan[] =>
  rawBlock({ format: 'html', text });

const paragraph = (text: string): RichTextDocumentSpan[] => [
  {
    type: 'block',
    value: { type: 'paragraph', parents: [], isEmbed: false, attrs: {} },
  },
  { type: 'text', value: text },
];

describe('hasRawBlockChangedOnBothSides', () => {
  it('is true when both sides changed the raw block', () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: [...paragraph('Text.'), ...html('<b>Base</b>')],
      sourceSpans: [...paragraph('Text.'), ...html('<b>Source</b>')],
      targetSpans: [...paragraph('Text.'), ...html('<b>Target</b>')],
    });

    expect(result).toBe(true);
  });

  it('is true when both sides changed the raw block in the same way', () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: html('<b>Base</b>'),
      sourceSpans: html('<b>New</b>'),
      targetSpans: html('<b>New</b>'),
    });

    expect(result).toBe(true);
  });

  it('is true when one side removed the raw block and the other changed it', () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: [...paragraph('Text.'), ...html('<b>Base</b>')],
      sourceSpans: paragraph('Text.'),
      targetSpans: [...paragraph('Text.'), ...html('<b>Target</b>')],
    });

    expect(result).toBe(true);
  });

  it("is true when one side changed the raw block's format and the other its text", () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: rawBlock({ format: 'html', text: '<b>Base</b>' }),
      sourceSpans: rawBlock({ format: 'latex', text: '<b>Base</b>' }),
      targetSpans: rawBlock({ format: 'html', text: '<b>Target</b>' }),
    });

    expect(result).toBe(true);
  });

  it('is false when only one side changed the raw block', () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: [...paragraph('Text.'), ...html('<b>Base</b>')],
      sourceSpans: [...paragraph('Text on source.'), ...html('<b>Source</b>')],
      targetSpans: [...paragraph('Text on target.'), ...html('<b>Base</b>')],
    });

    expect(result).toBe(false);
  });

  it('is false when each side changed a different raw block', () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: [
        ...html('<b>First</b>'),
        ...paragraph('Text.'),
        ...html('<b>Second</b>'),
      ],
      sourceSpans: [
        ...html('<b>First on source</b>'),
        ...paragraph('Text.'),
        ...html('<b>Second</b>'),
      ],
      targetSpans: [
        ...html('<b>First</b>'),
        ...paragraph('Text.'),
        ...html('<b>Second on target</b>'),
      ],
    });

    expect(result).toBe(false);
  });

  it('is false for documents without raw blocks', () => {
    const result = hasRawBlockChangedOnBothSides({
      commonAncestorSpans: paragraph('Text.'),
      sourceSpans: paragraph('Text on source.'),
      targetSpans: paragraph('Text on target.'),
    });

    expect(result).toBe(false);
  });
});

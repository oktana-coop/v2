import { describe, expect, it } from 'vitest';

import { type RichTextDocumentSpan } from '../../models/document/automerge';
import { hasAttributeOfNeitherSide } from './attributes';

type Attrs = Extract<RichTextDocumentSpan, { type: 'block' }>['value'];

const block = ({
  type,
  attrs,
  text,
}: {
  type: string;
  attrs: Attrs;
  text: string;
}): RichTextDocumentSpan[] => [
  { type: 'block', value: { type, parents: [], isEmbed: false, attrs } },
  { type: 'text', value: text },
];

const heading = (attrs: Attrs): RichTextDocumentSpan[] =>
  block({ type: 'heading', attrs: { level: 2, ...attrs }, text: 'Setup' });

const codeBlock = (attrs: Attrs): RichTextDocumentSpan[] =>
  block({ type: 'code-block', attrs, text: 'fn main() {}' });

const image = (attrs: Attrs): RichTextDocumentSpan[] =>
  block({ type: 'image', attrs: { alt: 'Diagram', ...attrs }, text: '' });

const noteRef = (id: string): RichTextDocumentSpan[] =>
  block({ type: '__ext__note_ref', attrs: { id }, text: '' });

const paragraph = (text: string): RichTextDocumentSpan[] =>
  block({ type: 'paragraph', attrs: {}, text });

describe('hasAttributeOfNeitherSide', () => {
  it("is true when the merged language is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: [...paragraph('Text.'), ...codeBlock({ language: 'go' })],
      targetSpans: [
        ...paragraph('Text.'),
        ...codeBlock({ language: 'haskell' }),
      ],
      mergedSpans: [
        ...paragraph('Text.'),
        ...codeBlock({ language: 'hagokell' }),
      ],
    });

    expect(result).toBe(true);
  });

  it("is true when the merged id is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: heading({ id: 'one' }),
      targetSpans: heading({ id: 'two' }),
      mergedSpans: heading({ id: 'onwo' }),
    });

    expect(result).toBe(true);
  });

  it("is true when a merged class is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: heading({ classes: ['intro', 'guide'] }),
      targetSpans: heading({ classes: ['intro', 'manual'] }),
      mergedSpans: heading({ classes: ['intro', 'guimanualde'] }),
    });

    expect(result).toBe(true);
  });

  it("is true when a merged key-value attribute is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: heading({ attributes: [['data-step', 'two']] }),
      targetSpans: heading({ attributes: [['data-step', 'three']] }),
      mergedSpans: heading({ attributes: [['data-step', 'twthre']] }),
    });

    expect(result).toBe(true);
  });

  it("is true when the merged image source is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: image({ src: 'chart.png' }),
      targetSpans: image({ src: 'graph.png' }),
      mergedSpans: image({ src: 'chgraphart.png' }),
    });

    expect(result).toBe(true);
  });

  it("is true when the merged figure id is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: block({
        type: '__ext__figure',
        attrs: { id: 'chart' },
        text: '',
      }),
      targetSpans: block({
        type: '__ext__figure',
        attrs: { id: 'graph' },
        text: '',
      }),
      mergedSpans: block({
        type: '__ext__figure',
        attrs: { id: 'chgraphart' },
        text: '',
      }),
    });

    expect(result).toBe(true);
  });

  it('is false when the merged attributes come from different sides', () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: codeBlock({ language: 'go' }),
      targetSpans: codeBlock({ language: 'rust', id: 'entry' }),
      mergedSpans: codeBlock({ language: 'go', id: 'entry' }),
    });

    expect(result).toBe(false);
  });

  it('is false when both sides added a class', () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: heading({ classes: ['intro', 'guide'] }),
      targetSpans: heading({ classes: ['intro', 'manual'] }),
      mergedSpans: heading({ classes: ['intro', 'guide', 'manual'] }),
    });

    expect(result).toBe(false);
  });

  it('is false when both sides changed the text of a block with attributes', () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: block({
        type: 'heading',
        attrs: { level: 2, id: 'setup' },
        text: 'Setting up',
      }),
      targetSpans: block({
        type: 'heading',
        attrs: { level: 2, id: 'setup' },
        text: 'Setup guide',
      }),
      mergedSpans: block({
        type: 'heading',
        attrs: { level: 2, id: 'setup' },
        text: 'Setting up guide',
      }),
    });

    expect(result).toBe(false);
  });

  it("is false when the merged attributes are one side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: [
        ...paragraph('Text on source.'),
        ...codeBlock({ language: 'go' }),
      ],
      targetSpans: [
        ...paragraph('Text on target.'),
        ...codeBlock({ language: 'rust' }),
      ],
      mergedSpans: [
        ...paragraph('Text on source and target.'),
        ...codeBlock({ language: 'go' }),
      ],
    });

    expect(result).toBe(false);
  });

  it("is false when a merged note id is neither side's", () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: [...paragraph('Text'), ...noteRef('2')],
      targetSpans: [...paragraph('Text'), ...noteRef('2')],
      mergedSpans: [...paragraph('Text'), ...noteRef('22')],
    });

    expect(result).toBe(false);
  });

  it('is false for documents without attributes', () => {
    const result = hasAttributeOfNeitherSide({
      sourceSpans: paragraph('Text on source.'),
      targetSpans: paragraph('Text on target.'),
      mergedSpans: paragraph('Text on source and target.'),
    });

    expect(result).toBe(false);
  });
});

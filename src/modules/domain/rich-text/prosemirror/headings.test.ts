import { setHeadingLevel, splitBlockWithoutDuplicateIds } from './headings';
import { schema } from './schema';
import {
  doc,
  editorState,
  para,
  runCommand,
  withCursorAt,
  withSelectionAt,
} from './test-utils';

const pandocAttributes = {
  id: 'setup',
  classes: ['intro'],
  attributes: [['lang', 'en']],
};

const headingWithAttributes = (text: string) =>
  schema.node('heading', { level: 2, ...pandocAttributes }, [
    schema.text(text),
  ]);

describe('setHeadingLevel', () => {
  it("keeps a heading's attributes when its level changes", () => {
    const state = withCursorAt({
      state: editorState([headingWithAttributes('Setup')]),
      pos: 1,
    });

    const { next } = runCommand({
      state,
      command: setHeadingLevel(schema)(3),
    });

    expect(next.doc.child(0).attrs).toEqual({ level: 3, ...pandocAttributes });
  });

  it("starts a heading made from a code block without the code block's attributes", () => {
    const state = withCursorAt({
      state: editorState([
        schema.node('code_block', pandocAttributes, [schema.text('main')]),
      ]),
      pos: 1,
    });

    const { next } = runCommand({
      state,
      command: setHeadingLevel(schema)(2),
    });

    expect(next.doc.child(0).attrs).toEqual({
      level: 2,
      id: null,
      classes: [],
      attributes: [],
    });
  });

  it('works out the attributes of each selected block', () => {
    // From inside `Setup` (1 to 6) to inside `Body` (8 to 12).
    const state = withSelectionAt({
      state: editorState([headingWithAttributes('Setup'), para('Body')]),
      from: 2,
      to: 10,
    });

    const { next } = runCommand({
      state,
      command: setHeadingLevel(schema)(3),
    });

    expect(
      next.doc.eq(
        doc([
          schema.node('heading', { level: 3, ...pandocAttributes }, [
            schema.text('Setup'),
          ]),
          schema.node('heading', { level: 3 }, [schema.text('Body')]),
        ])
      )
    ).toBe(true);
  });
});

describe('splitBlockWithoutDuplicateIds', () => {
  const split = splitBlockWithoutDuplicateIds(schema);

  it('starts the second half of a heading split in the middle without its attributes', () => {
    // `Get|ting started`: position 1 is the heading's start, so 4 is after `Get`.
    const state = withCursorAt({
      state: editorState([headingWithAttributes('Getting started')]),
      pos: 4,
    });

    const { handled, next } = runCommand({ state, command: split });

    expect(handled).toBe(true);
    expect(
      next.doc.eq(
        doc([
          schema.node('heading', { level: 2, ...pandocAttributes }, [
            schema.text('Get'),
          ]),
          schema.node('heading', { level: 2 }, [schema.text('ting started')]),
        ])
      )
    ).toBe(true);
  });

  it('starts the second half without the attributes when the selection runs into the next block', () => {
    // From after `Get` in the heading (4) to after `Body` in the paragraph (18 + 4).
    const state = withSelectionAt({
      state: editorState([
        headingWithAttributes('Getting started'),
        para('Body text'),
      ]),
      from: 4,
      to: 22,
    });

    const { next } = runCommand({ state, command: split });

    expect(
      next.doc.eq(
        doc([
          schema.node('heading', { level: 2, ...pandocAttributes }, [
            schema.text('Get'),
          ]),
          schema.node('heading', { level: 2 }, [schema.text(' text')]),
        ])
      )
    ).toBe(true);
  });

  it('adds a paragraph after a heading split at its end', () => {
    const state = withCursorAt({
      state: editorState([headingWithAttributes('Setup')]),
      pos: 6,
    });

    const { next } = runCommand({ state, command: split });

    expect(next.doc.eq(doc([headingWithAttributes('Setup'), para()]))).toBe(
      true
    );
  });

  it('adds a paragraph before a heading split at its start', () => {
    const state = withCursorAt({
      state: editorState([headingWithAttributes('Setup')]),
      pos: 1,
    });

    const { next } = runCommand({ state, command: split });

    expect(next.doc.eq(doc([para(), headingWithAttributes('Setup')]))).toBe(
      true
    );
  });

  it('splits a paragraph into two', () => {
    const state = withCursorAt({
      state: editorState([para('Setup')]),
      pos: 3,
    });

    const { next } = runCommand({ state, command: split });

    expect(next.doc.eq(doc([para('Se'), para('tup')]))).toBe(true);
  });
});

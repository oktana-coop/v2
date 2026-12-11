import { chainCommands, splitBlock } from 'prosemirror-commands';
import { type Mark } from 'prosemirror-model';
import { splitListItem } from 'prosemirror-schema-list';

import {
  splitBlockWithoutDuplicateIds,
  withoutMarkIdsDuplicatedBySplit,
} from './blocks';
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

const linkWithId = (id: string) =>
  schema.marks.link.create({
    href: 'https://example.com',
    title: '',
    id,
    classes: ['external'],
  });

const paragraph = (texts: { text: string; marks?: Mark[] }[]) =>
  schema.node(
    'paragraph',
    null,
    texts.map(({ text, marks }) => schema.text(text, marks))
  );

describe('withoutMarkIdsDuplicatedBySplit', () => {
  it("drops a link's id from the half after the split", () => {
    // `see ` is 1 to 5, `docs` 5 to 9 and ` now` 9 to 13.
    const state = withCursorAt({
      state: editorState([
        paragraph([
          { text: 'see ' },
          { text: 'docs', marks: [linkWithId('docs')] },
          { text: ' now' },
        ]),
      ]),
      pos: 7,
    });

    const { next } = runCommand({
      state,
      command: withoutMarkIdsDuplicatedBySplit(splitBlock),
    });

    const [firstHalf, secondHalf] = [next.doc.child(0), next.doc.child(1)];
    expect(
      schema.marks.link.isInSet(firstHalf.lastChild!.marks)?.attrs.id
    ).toBe('docs');
    expect(
      schema.marks.link.isInSet(secondHalf.firstChild!.marks)?.attrs
    ).toMatchObject({
      href: 'https://example.com',
      id: null,
      classes: ['external'],
    });
  });

  it("drops inline code's id from the half after the split", () => {
    const code = schema.marks.code.create({ id: 'snippet' });
    const state = withCursorAt({
      state: editorState([paragraph([{ text: 'code', marks: [code] }])]),
      pos: 3,
    });

    const { next } = runCommand({
      state,
      command: withoutMarkIdsDuplicatedBySplit(splitBlock),
    });

    expect(next.doc.child(0).firstChild!.marks[0].attrs.id).toBe('snippet');
    expect(next.doc.child(1).firstChild!.marks[0].attrs.id).toBeNull();
  });

  it("drops a link's id from the list item a split adds", () => {
    const item = schema.node('list_item', null, [
      paragraph([{ text: 'docs', marks: [linkWithId('docs')] }]),
    ]);
    // The list starts at 0, its item at 1 and the paragraph's text at 3.
    const state = withCursorAt({
      state: editorState([schema.node('bullet_list', null, [item])]),
      pos: 5,
    });

    const { next } = runCommand({
      state,
      command: withoutMarkIdsDuplicatedBySplit(
        splitListItem(schema.nodes.list_item)
      ),
    });

    const list = next.doc.child(0);
    expect(list.childCount).toBe(2);
    expect(list.child(1).firstChild!.firstChild!.marks[0].attrs.id).toBeNull();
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

  it('splits a heading inside a list item without duplicating its id', () => {
    const item = schema.node('list_item', null, [
      para('item'),
      headingWithAttributes('Setup'),
    ]);
    // `item` is 3 to 7, and `Setup` 9 to 14.
    const state = withCursorAt({
      state: editorState([schema.node('bullet_list', null, [item])]),
      pos: 11,
    });

    const { next } = runCommand({
      state,
      command: chainCommands(
        withoutMarkIdsDuplicatedBySplit(splitListItem(schema.nodes.list_item)),
        split
      ),
    });

    const blocks = next.doc.child(0).child(0);
    expect(blocks.child(1).attrs.id).toBe('setup');
    expect(blocks.child(2).attrs).toMatchObject({ level: 2, id: null });
  });
});

import { type Mark } from 'prosemirror-model';

import { schema } from '../schema';
import { doc, editorState, runCommand, withSelectionAt } from '../test-utils';
import { removeLink, updateLink } from './commands';

const pandocAttributes = {
  id: 'docs',
  classes: ['external'],
  attributes: [['rel', 'help']],
};
const link = schema.marks.link.create({
  href: 'https://example.com',
  title: '',
  ...pandocAttributes,
});

const paragraph = (texts: { text: string; marks?: Mark[] }[]) =>
  schema.node(
    'paragraph',
    null,
    texts.map(({ text, marks }) => schema.text(text, marks))
  );

// `see ` is 1 to 5, `docs` 5 to 9 and ` now` 9 to 13.
const withLinkOnDocs = paragraph([
  { text: 'see ' },
  { text: 'docs', marks: [link] },
  { text: ' now' },
]);

const selectionsInsideLink = [
  { selection: 'the whole link', from: 5, to: 9 },
  { selection: 'part of its text', from: 6, to: 8 },
  { selection: 'a cursor inside it', from: 7, to: 7 },
];

describe('updateLink', () => {
  const updatedLink = schema.marks.link.create({
    href: 'https://example.org',
    title: '',
    ...pandocAttributes,
  });
  const update = updateLink(schema)({ href: 'https://example.org', title: '' });

  it.each(selectionsInsideLink)(
    'changes the whole link, keeping its attributes, from $selection',
    ({ from, to }) => {
      const state = withSelectionAt({
        state: editorState([withLinkOnDocs]),
        from,
        to,
      });

      const { handled, next } = runCommand({ state, command: update });

      expect(handled).toBe(true);
      expect(
        next.doc.eq(
          doc([
            paragraph([
              { text: 'see ' },
              { text: 'docs', marks: [updatedLink] },
              { text: ' now' },
            ]),
          ])
        )
      ).toBe(true);
    }
  );

  it('changes only the link when the selection runs past it into another link', () => {
    const otherLink = schema.marks.link.create({
      href: 'https://example.com/more',
      title: '',
      id: 'more',
    });
    const withLinkOnMore = paragraph([
      { text: 'read ' },
      { text: 'more', marks: [otherLink] },
    ]);
    // From inside `docs` to inside `more`, in the next paragraph (`read ` is 15 to 20 and `more` 20 to 24).
    const state = withSelectionAt({
      state: editorState([withLinkOnDocs, withLinkOnMore]),
      from: 6,
      to: 22,
    });

    const { next } = runCommand({ state, command: update });

    expect(
      next.doc.eq(
        doc([
          paragraph([
            { text: 'see ' },
            { text: 'docs', marks: [updatedLink] },
            { text: ' now' },
          ]),
          withLinkOnMore,
        ])
      )
    ).toBe(true);
  });

  it('makes no change when the link stays the same', () => {
    const state = withSelectionAt({
      state: editorState([withLinkOnDocs]),
      from: 5,
      to: 9,
    });

    const { next } = runCommand({
      state,
      command: updateLink(schema)({ href: 'https://example.com', title: '' }),
    });

    expect(next.doc).toBe(state.doc);
  });

  it("doesn't handle a selection that starts outside a link", () => {
    const state = withSelectionAt({
      state: editorState([withLinkOnDocs]),
      from: 2,
      to: 7,
    });

    const { handled } = runCommand({ state, command: update });

    expect(handled).toBe(false);
  });
});

describe('removeLink', () => {
  it.each(selectionsInsideLink)(
    'removes the whole link from $selection',
    ({ from, to }) => {
      const state = withSelectionAt({
        state: editorState([withLinkOnDocs]),
        from,
        to,
      });

      const { handled, next } = runCommand({
        state,
        command: removeLink(schema),
      });

      expect(handled).toBe(true);
      expect(next.doc.eq(doc([paragraph([{ text: 'see docs now' }])]))).toBe(
        true
      );
    }
  );

  it("doesn't handle a selection that starts outside a link", () => {
    const state = withSelectionAt({
      state: editorState([withLinkOnDocs]),
      from: 2,
      to: 7,
    });

    const { handled } = runCommand({ state, command: removeLink(schema) });

    expect(handled).toBe(false);
  });
});

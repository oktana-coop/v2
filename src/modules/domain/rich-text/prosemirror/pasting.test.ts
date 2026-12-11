import { type Mark, type Node } from 'prosemirror-model';
import {
  AllSelection,
  EditorState,
  NodeSelection,
  type Selection,
  TextSelection,
} from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { uniquePastedIdsPlugin } from './pasting';
import { schema } from './schema';
import { doc, para } from './test-utils';

const headingWithId = ({ id, text }: { id: string; text: string }) =>
  schema.node('heading', { level: 2, id, classes: ['intro'] }, [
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

const textblocksIn = (node: Node): Node[] =>
  node.isTextblock ? [node] : node.content.content.flatMap(textblocksIn);

const textblockWithText = ({ doc, text }: { doc: Node; text: string }) =>
  textblocksIn(doc).find((textblock) => textblock.textContent === text);

const viewWith = (children: Node[]) => {
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({
      doc: doc(children),
      plugins: [uniquePastedIdsPlugin],
    }),
  });
  onTestFinished(() => view.destroy());

  return view;
};

const select = ({
  view,
  selection,
}: {
  view: EditorView;
  selection: Selection;
}) => view.dispatch(view.state.tr.setSelection(selection));

// jsdom has no `ClipboardEvent`.
const paste = ({ view, html }: { view: EditorView; html: string }) =>
  view.pasteHTML(html, new Event('paste') as ClipboardEvent);

// What ProseMirror does with the dragged content when it's dropped within the editor.
const dropSelection = ({ view, move }: { view: EditorView; move: boolean }) => {
  const dragged = view.state.selection.content();
  view.dragging = { slice: dragged, move };

  return view.someProp('transformPasted', (transformPasted) =>
    transformPasted(dragged, view, false)
  );
};

const pastedHeadingHTML = (id: string) =>
  `<h2 data-pm-slice="0 0 []" data-pandoc-id="${id}" data-pandoc-classes="intro">Copy</h2>`;

describe('uniquePastedIdsPlugin', () => {
  it("drops a pasted heading's id that's already in the document", () => {
    // `Setup` is 1 to 6 and `text` 8 to 12.
    const view = viewWith([
      headingWithId({ id: 'setup', text: 'Setup' }),
      para('text'),
    ]);
    select({ view, selection: TextSelection.create(view.state.doc, 12) });

    paste({ view, html: pastedHeadingHTML('setup') });

    const { doc } = view.state;
    expect(textblockWithText({ doc, text: 'Copy' })?.attrs).toMatchObject({
      id: null,
      classes: ['intro'],
    });
    expect(textblockWithText({ doc, text: 'Setup' })?.attrs.id).toBe('setup');
  });

  it("keeps a pasted heading's id that isn't in the document", () => {
    const view = viewWith([
      headingWithId({ id: 'setup', text: 'Setup' }),
      para('text'),
    ]);
    select({ view, selection: TextSelection.create(view.state.doc, 12) });

    paste({ view, html: pastedHeadingHTML('other') });

    const { doc } = view.state;
    expect(textblockWithText({ doc, text: 'Copy' })?.attrs.id).toBe('other');
  });

  it('keeps a pasted id when the paste replaces the element that has it', () => {
    const view = viewWith([
      headingWithId({ id: 'setup', text: 'Setup' }),
      para('text'),
    ]);
    select({ view, selection: new AllSelection(view.state.doc) });

    paste({ view, html: pastedHeadingHTML('setup') });

    const { doc } = view.state;
    expect(textblockWithText({ doc, text: 'Copy' })?.attrs.id).toBe('setup');
  });

  it("drops a pasted link's id that's already in the document", () => {
    // `see ` is 1 to 5, `docs` 5 to 9 and ` now` 9 to 13.
    const view = viewWith([
      paragraph([
        { text: 'see ' },
        { text: 'docs', marks: [linkWithId('docs')] },
        { text: ' now' },
      ]),
    ]);
    select({ view, selection: TextSelection.create(view.state.doc, 13) });

    paste({
      view,
      html: '<a href="https://example.com" data-pandoc-id="docs" data-pandoc-classes="external">copy</a>',
    });

    const pastedText = view.state.doc.child(0).lastChild!;
    expect(pastedText.text).toBe('copy');
    expect(schema.marks.link.isInSet(pastedText.marks)?.attrs).toMatchObject({
      href: 'https://example.com',
      id: null,
      classes: ['external'],
    });
  });

  it('keeps the ids of a heading moved within the editor', () => {
    const view = viewWith([
      headingWithId({ id: 'setup', text: 'Setup' }),
      para('text'),
    ]);
    select({ view, selection: NodeSelection.create(view.state.doc, 0) });

    const dropped = dropSelection({ view, move: true });

    expect(dropped?.content.child(0).attrs.id).toBe('setup');
  });

  it('drops the ids of a heading copied within the editor', () => {
    const view = viewWith([
      headingWithId({ id: 'setup', text: 'Setup' }),
      para('text'),
    ]);
    select({ view, selection: NodeSelection.create(view.state.doc, 0) });

    const dropped = dropSelection({ view, move: false });

    expect(dropped?.content.child(0).attrs.id).toBeNull();
  });
});

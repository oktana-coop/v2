import { type Mark } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { schema } from '../schema';
import { doc } from '../test-utils';
import { linkSelectionPlugin } from './selection';

const linkTo = (href: string) => schema.marks.link.create({ href, title: '' });

const viewWith = (texts: { text: string; marks?: Mark[] }[]) => {
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({
      doc: doc([
        schema.node(
          'paragraph',
          null,
          texts.map(({ text, marks }) => schema.text(text, marks))
        ),
      ]),
      plugins: [linkSelectionPlugin],
    }),
  });
  onTestFinished(() => view.destroy());

  return view;
};

const clickAt = ({ view, pos }: { view: EditorView; pos: number }) =>
  view.someProp('handleClick', (handleClick) =>
    handleClick(view, pos, new MouseEvent('click'))
  );

describe('linkSelectionPlugin', () => {
  it('selects only the clicked one of two adjacent links', () => {
    // `one` is 1 to 4 and `two` 4 to 7.
    const view = viewWith([
      { text: 'one', marks: [linkTo('https://example.com/one')] },
      { text: 'two', marks: [linkTo('https://example.com/two')] },
    ]);

    const handled = clickAt({ view, pos: 2 });

    expect(handled).toBe(true);
    expect(view.state.selection).toMatchObject({ from: 1, to: 4 });
  });

  it.each([
    { edge: 'start', pos: 5 },
    { edge: 'end', pos: 9 },
  ])("doesn't select a link clicked at its $edge", ({ pos }) => {
    // `see ` is 1 to 5, `docs` 5 to 9 and ` now` 9 to 13.
    const view = viewWith([
      { text: 'see ' },
      { text: 'docs', marks: [linkTo('https://example.com')] },
      { text: ' now' },
    ]);

    const handled = clickAt({ view, pos });

    expect(handled).toBeFalsy();
    expect(view.state.selection.empty).toBe(true);
  });
});

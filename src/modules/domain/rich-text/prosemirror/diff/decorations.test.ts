import { type Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { DecorationSet, EditorView } from 'prosemirror-view';

import { schema } from '../schema';
import { doc, figureWith, figureWithCaption, para } from '../test-utils';
import { createWidgetDeleteDecoration, diffDeleteClass } from './decorations';

// Renders a deleted node as the diff shows it, at the start of a document.
const viewWithDeleted = (deletedNode: Node) => {
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({ doc: doc([para('kept')]) }),
    decorations: (state) =>
      DecorationSet.create(state.doc, [
        createWidgetDeleteDecoration({
          pos: 0,
          node: deletedNode,
          proseMirrorSchema: schema,
          transformImageSrc: (src) => src,
        }),
      ]),
  });
  onTestFinished(() => view.destroy());

  return view;
};

describe('createWidgetDeleteDecoration', () => {
  const findImageHolder = (view: EditorView) =>
    view.dom.querySelector('figure [data-figure-content]');

  it("gives the delete class to the block and the image's holder of a deleted figure without a caption", () => {
    const view = viewWithDeleted(figureWith({ src: 'a.jpg' }));

    const block = view.dom.querySelector('figure')?.parentElement;
    expect(block?.classList.contains(diffDeleteClass)).toBe(true);
    expect(findImageHolder(view)?.classList.contains(diffDeleteClass)).toBe(
      true
    );
  });

  it("gives the delete class to the caption's text and the image's holder of a deleted figure with a caption", () => {
    const view = viewWithDeleted(
      figureWithCaption({ src: 'a.jpg', caption: 'Cap' })
    );

    const block = view.dom.querySelector('figure')?.parentElement;
    const deletedText = view.dom.querySelector(
      `figure figcaption span.${diffDeleteClass}`
    );
    expect(block?.classList.contains(diffDeleteClass)).toBe(false);
    expect(deletedText?.textContent).toBe('Cap');
    expect(findImageHolder(view)?.classList.contains(diffDeleteClass)).toBe(
      true
    );
  });
});

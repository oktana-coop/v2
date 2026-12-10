import { Plugin, Selection, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { getLinkAttrsFromDomElement, type LinkAttrs } from '../../models/link';
import { findMarkRange } from '../marks';

export const findLinkAtSelection = ({
  view,
  selection,
}: {
  view: EditorView;
  selection: Selection;
}): { element: HTMLElement; linkAttrs: LinkAttrs } | null => {
  const domAtPos = view.domAtPos(selection.from, 1);

  const findLinkElement = (
    node: Node
  ): { element: HTMLElement; linkAttrs: LinkAttrs } | null => {
    // Ensure the node exists and is a valid DOM element
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return null;

    // Base case: If the node is an <a> element, return it
    if (node instanceof HTMLElement && node.tagName === 'A') {
      const linkAttrs = getLinkAttrsFromDomElement(node);
      return { element: node, linkAttrs };
    }

    // Recursive case: Check the parent node if it exists
    return node.parentNode ? findLinkElement(node.parentNode) : null;
  };

  const initialNode =
    domAtPos.node.nodeType === Node.TEXT_NODE
      ? domAtPos.node.parentNode // Start with the parent of a text node
      : domAtPos.node; // Or use the node directly if it's not a text node

  return initialNode ? findLinkElement(initialNode) : null;
};

export const linkSelectionPlugin = new Plugin({
  props: {
    handleClick: (view, pos) => {
      const { state } = view;
      const { schema, doc } = state;
      const linkMark = schema.marks.link;

      const resolvedPosition = doc.resolve(pos);
      const positionMarks = resolvedPosition.marks();

      // `marks()` has no link at a link's edges, so clicking there, or between two links, selects nothing.
      const positionHasLink = positionMarks.some(
        (mark) => mark.type === linkMark
      );

      const linkRange = positionHasLink
        ? findMarkRange({ doc, pos, markType: linkMark })
        : null;

      if (linkRange) {
        const tr = state.tr.setSelection(
          TextSelection.create(doc, linkRange.from, linkRange.to)
        );
        view.dispatch(tr);

        return true;
      }

      return false;
    },
  },
});

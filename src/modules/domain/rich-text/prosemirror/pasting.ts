import { Slice } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';

import {
  findIds,
  fragmentWithoutIds,
  idsNotEntirelyWithinRange,
} from './pandoc-attributes';

export const uniquePastedIdsPlugin = new Plugin({
  props: {
    transformPasted: (slice, view) => {
      const { doc, selection } = view.state;

      // Dragging with Option (macOS) or Ctrl held copies, leaving the original in place.
      const isCopiedByDragging = view.dragging !== null && !view.dragging.move;
      const remainingIds = isCopiedByDragging
        ? new Set(findIds(doc.content))
        : // A paste replaces the selection, and a dragged move deletes it.
          idsNotEntirelyWithinRange({
            doc,
            from: selection.from,
            to: selection.to,
          });

      return new Slice(
        // The remaining ids are the ones the pasted content must not reuse, so they're dropped from the slice.
        fragmentWithoutIds({ fragment: slice.content, ids: remainingIds }),
        slice.openStart,
        slice.openEnd
      );
    },
  },
});

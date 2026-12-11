import { splitBlockAs } from 'prosemirror-commands';
import { NodeType, type ResolvedPos, Schema } from 'prosemirror-model';
import {
  type Command,
  NodeSelection,
  Plugin,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';

import { idsNotEntirelyWithinRange, markWithoutIds } from './pandoc-attributes';
import { transactionsInsertedNodeOfType } from './transactions';

// After one of these block types is inserted (via command, input rule, paste, etc),
// the cursor moves out of it and into the following block.
const blocksForWhichCursorMovesToNextBlockOnInsertion: (
  schema: Schema
) => Array<NodeType> = (schema) => [
  schema.nodes.horizontal_rule,
  schema.nodes.figure,
];

export const moveCursorToNextBlockOnInsertionPlugin = (schema: Schema) =>
  new Plugin({
    appendTransaction(transactions, _, newState) {
      const { selection } = newState;
      if (!(selection instanceof NodeSelection)) return null;

      const targetTypes =
        blocksForWhichCursorMovesToNextBlockOnInsertion(schema);
      if (!targetTypes.includes(selection.node.type)) return null;

      // Distinguish a freshly-inserted node from one that just became selected
      // (e.g. Backspace at the start of the paragraph after an HR). The latter
      // doesn't replace anything with new content, so we leave the selection
      // alone and let the user delete the node with a second keypress.
      if (
        !transactionsInsertedNodeOfType({ transactions, types: targetTypes })
      ) {
        return null;
      }

      const $afterNode = newState.doc.resolve(
        selection.from + selection.node.nodeSize
      );
      const next = TextSelection.findFrom($afterNode, 1);
      if (!next) return null;

      return newState.tr.setSelection(next);
    },
  });

/**
 * Ensures that if a paragraph ends with an inline atom (e.g., note_ref),
 * a non-breaking space is always appended after it.
 */
export const ensureTrailingSpaceAfterAtomPlugin = () =>
  new Plugin({
    appendTransaction(_, __, newState) {
      const { doc } = newState;
      const tr = newState.tr;

      doc.descendants((node, pos) => {
        if (node.type.name === 'paragraph' && node.childCount > 0) {
          const lastChild = node.lastChild;
          // Only insert a non-breaking space if the last child is an atom and not a text node
          if (
            lastChild &&
            lastChild.isAtom &&
            lastChild.isInline &&
            lastChild.type.name !== 'text'
          ) {
            // Insert the space immediately after the last atom
            const lastChildPos =
              pos + node.content.size - lastChild.nodeSize + 1;
            const insertPos = lastChildPos + lastChild.nodeSize;
            tr.insertText('\u00A0', insertPos);
          }
        }
        return true;
      });

      return tr.steps.length ? tr : null;
    },
  });

const dropMarkIdsFoundOutsideTextBlock = ({
  tr,
  $pos,
}: {
  tr: Transaction;
  // Any position inside the text block (paragraph, heading, etc.) whose marks are checked.
  $pos: ResolvedPos;
}): Transaction => {
  const textBlock = $pos.parent;

  if (!textBlock.isTextblock) {
    return tr;
  }

  const ids = idsNotEntirelyWithinRange({
    doc: tr.doc,
    from: $pos.before(),
    to: $pos.after(),
  });
  const marksWithDuplicateIds = textBlock.content.content.flatMap(
    (child, index) => {
      const childPos = $pos.posAtIndex(index);

      return child.marks
        .filter((mark) => ids.has(mark.attrs.id))
        .map((mark) => ({
          mark,
          from: childPos,
          to: childPos + child.nodeSize,
        }));
    }
  );

  return marksWithDuplicateIds.reduce(
    (next, { mark, from, to }) =>
      next.addMark(from, to, markWithoutIds({ mark, ids })),
    tr
  );
};

export const withoutMarkIdsDuplicatedBySplit =
  (split: Command): Command =>
  (state, dispatch, view) =>
    split(
      state,
      dispatch &&
        ((tr) =>
          dispatch(
            // After a split, the cursor is in the block the split added.
            dropMarkIdsFoundOutsideTextBlock({ tr, $pos: tr.selection.$from })
          )),
      view
    );

export const splitBlockWithoutDuplicateIds = (schema: Schema): Command =>
  withoutMarkIdsDuplicatedBySplit(
    // `splitBlockAs` calls this once it has deleted the selection, with the block being split.
    splitBlockAs((block, atEnd, $from) => {
      const isInTheMiddleOfHeading =
        block.type === schema.nodes.heading && $from.parentOffset > 0 && !atEnd;

      if (!isInTheMiddleOfHeading) {
        // The block `splitBlock` would split off.
        return null;
      }

      return {
        type: schema.nodes.heading,
        // The second half starts without the heading's Pandoc attributes, so no id is duplicated.
        attrs: { level: block.attrs.level },
      };
    })
  );

export {
  wrapInList,
  splitListItem,
  liftListItem,
  sinkListItem,
} from 'prosemirror-schema-list';

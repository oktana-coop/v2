import {
  type Node,
  type NodeRange,
  type ResolvedPos,
  type Schema,
} from 'prosemirror-model';
import {
  type Command,
  type EditorState,
  NodeSelection,
  Plugin,
  type Selection,
  TextSelection,
} from 'prosemirror-state';
import { type EditorView } from 'prosemirror-view';

import { type DocumentAsset } from '../../models';
import { transactionsMayHaveRemovedContent } from '../transactions';

export const hasCaption = (figure: Node): boolean =>
  figure.lastChild?.type.name === 'caption';

export const isInCaption = ($pos: ResolvedPos): boolean =>
  $pos.depth > 0 && $pos.node(-1).type.name === 'caption';

// Backspace at the start of a textblock immediately after a figure without a
// caption selects the figure.
export const selectFigureBeforeCursor: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const cursorIsAtBlockStart = empty && $from.parentOffset === 0;
  if (!cursorIsAtBlockStart) return false;

  const blockBefore = state.doc.resolve($from.before()).nodeBefore;
  const figureWithoutCaptionIsBefore =
    blockBefore?.type.name === 'figure' && !hasCaption(blockBefore);
  if (!figureWithoutCaptionIsBefore) return false;

  if (dispatch) {
    const figureStart = $from.before() - blockBefore.nodeSize;

    dispatch(
      state.tr
        .setSelection(NodeSelection.create(state.doc, figureStart))
        .scrollIntoView()
    );
  }

  return true;
};

// Delete at the end of a textblock immediately before a figure selects the figure.
export const selectFigureAfterCursor: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset !== $from.parent.content.size) return false;

  const nodeAfter = state.doc.resolve($from.after()).nodeAfter;
  if (!nodeAfter || nodeAfter.type.name !== 'figure') return false;

  if (dispatch) {
    dispatch(
      state.tr
        .setSelection(NodeSelection.create(state.doc, $from.after()))
        .scrollIntoView()
    );
  }
  return true;
};

const findRemovableEmptyBlockAtCursor = (
  state: EditorState
): NodeRange | null => {
  const { $from, empty } = state.selection;
  const cursorIsInEmptyBlock =
    empty && $from.parent.isTextblock && $from.parent.content.size === 0;
  if (!cursorIsInEmptyBlock) return null;

  const block = $from.blockRange();
  if (!block) return null;

  // The schema must allow the removal (e.g. a list item needs its first paragraph).
  const blockIsRemovable = block.parent.canReplace(
    block.startIndex,
    block.endIndex
  );
  return blockIsRemovable ? block : null;
};

const captionEndOrFigureSelection = ({
  doc,
  figure,
  figureEnd,
}: {
  doc: Node;
  figure: Node;
  figureEnd: number;
}): Selection => {
  if (!hasCaption(figure)) {
    return NodeSelection.create(doc, figureEnd - figure.nodeSize);
  }

  // The figure, its caption and the caption's paragraph each close with one token.
  return TextSelection.create(doc, figureEnd - 3);
};

// Backspace in a textblock without content immediately after a figure removes
// the textblock. The cursor moves to the end of the figure's caption, or the
// figure is selected when it has none.
export const removeEmptyBlockAfterFigure: Command = (state, dispatch) => {
  const emptyBlock = findRemovableEmptyBlockAtCursor(state);
  if (!emptyBlock) return false;

  const blockBefore = state.doc.resolve(emptyBlock.start).nodeBefore;
  if (blockBefore?.type.name !== 'figure') return false;

  // The editor keeps an empty paragraph below a figure that ends the document.
  const blockEndsDocument = emptyBlock.end === state.doc.content.size;
  if (blockEndsDocument) return false;

  if (dispatch) {
    const tr = state.tr.delete(emptyBlock.start, emptyBlock.end);
    const selection = captionEndOrFigureSelection({
      doc: tr.doc,
      figure: blockBefore,
      figureEnd: emptyBlock.start,
    });

    dispatch(tr.setSelection(selection).scrollIntoView());
  }
  return true;
};

// Delete in a textblock without content immediately before a figure removes
// the textblock and selects the figure.
export const removeEmptyBlockBeforeFigure: Command = (state, dispatch) => {
  const emptyBlock = findRemovableEmptyBlockAtCursor(state);
  if (!emptyBlock) return false;

  const blockAfter = state.doc.resolve(emptyBlock.end).nodeAfter;
  if (blockAfter?.type.name !== 'figure') return false;

  if (dispatch) {
    // The figure takes the removed textblock's place.
    const tr = state.tr.delete(emptyBlock.start, emptyBlock.end);
    dispatch(
      tr
        .setSelection(NodeSelection.create(tr.doc, emptyBlock.start))
        .scrollIntoView()
    );
  }
  return true;
};

const isFigureContentEmpty = ({
  figure,
  schema,
}: {
  figure: Node;
  schema: Schema;
}): boolean => {
  const figureFirstChild = figure.firstChild;

  return (
    !figureFirstChild ||
    figureFirstChild.type !== schema.nodes.figure_content ||
    figureFirstChild.childCount === 0
  );
};

type FigureWithPos = { figure: Node; pos: number };

export const findFigures = (doc: Node): FigureWithPos[] => {
  const figures: FigureWithPos[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'figure') return !node.isTextblock;
    figures.push({ figure: node, pos });
    // Don't descend into figures.
    return false;
  });
  return figures;
};

const findEmptyFigureRanges = ({
  doc,
  schema,
}: {
  doc: Node;
  schema: Schema;
}): Array<{ from: number; to: number }> =>
  findFigures(doc)
    .filter(({ figure }) => isFigureContentEmpty({ figure, schema }))
    .map(({ figure, pos }) => ({ from: pos, to: pos + figure.nodeSize }));

/**
 * Drops figures whose body has no image after a transaction. Deleting an image
 * inside a figure leaves the `figure_content` node empty, leaving dangling markup/content
 * in the document. Cleaning them up here keeps deletion behavior intuitive.
 */
export const removeEmptyFiguresPlugin = (schema: Schema) =>
  new Plugin({
    appendTransaction(transactions, _, newState) {
      if (!transactionsMayHaveRemovedContent({ transactions })) return null;

      const emptyFigures = findEmptyFigureRanges({ doc: newState.doc, schema });
      if (emptyFigures.length === 0) return null;

      // Delete back-to-front: each range is an offset into the original doc,
      // so removing a later figure first leaves earlier offsets undisturbed.
      const tr = newState.tr;
      for (let i = emptyFigures.length - 1; i >= 0; i--) {
        tr.delete(emptyFigures[i].from, emptyFigures[i].to);
      }
      return tr;
    },
  });

// The figure a selection points at, whether the figure node itself is
// selected or the selection sits somewhere inside it, as a cursor in its
// caption does. Returns null when no figure is in scope.
const findSelectedFigure = ({
  selection,
}: {
  selection: Selection;
}): { pos: number; size: number } | null => {
  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === 'figure'
  ) {
    return { pos: selection.from, size: selection.node.nodeSize };
  }

  const { $from } = selection;
  for (let depth = $from.depth; depth >= 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === 'figure') {
      const pos = $from.before(depth);
      const selectionEndsInFigure = selection.to < pos + node.nodeSize;
      return selectionEndsInFigure ? { pos, size: node.nodeSize } : null;
    }
  }
  return null;
};

// Enter while a figure is selected, or with the cursor in its caption, should
// drop the cursor into a paragraph immediately below the figure. If a
// paragraph already lives there we just move the cursor to it; otherwise we
// insert a new empty paragraph.
export const moveToParagraphAfterSelectedFigure: Command = (
  state,
  dispatch
) => {
  const selectedFigure = findSelectedFigure({ selection: state.selection });
  if (!selectedFigure) return false;

  if (dispatch) {
    const afterFigure = selectedFigure.pos + selectedFigure.size;
    const nodeAfter = state.doc.resolve(afterFigure).nodeAfter;
    const insertNewParagraph =
      !nodeAfter || nodeAfter.type.name !== 'paragraph';

    const tr = insertNewParagraph
      ? state.tr.insert(afterFigure, state.schema.nodes.paragraph.create())
      : state.tr;

    dispatch(
      tr
        .setSelection(TextSelection.create(tr.doc, afterFigure + 1))
        .scrollIntoView()
    );
  }
  return true;
};

export const canInsertFigure = (state: EditorState): boolean => {
  const { $from, empty } = state.selection;
  return (
    empty &&
    $from.parent.type.name === 'paragraph' &&
    $from.parent.content.size === 0
  );
};

export type InsertFigureArgs = {
  src: string;
  alt?: string | null;
  title?: string | null;
};

export const insertFigure =
  ({ src, alt = null, title = null }: InsertFigureArgs): Command =>
  (state, dispatch) => {
    if (!canInsertFigure(state)) {
      return false;
    }

    const { figure, figure_content, image } = state.schema.nodes;
    if (!figure || !figure_content || !image) {
      return false;
    }

    if (dispatch) {
      const { $from } = state.selection;

      const imageNode = image.create({ src, alt, title });
      const figureContentNode = figure_content.create(null, imageNode);
      const figureNode = figure.create(null, figureContentNode);

      const tr = state.tr
        .replaceRangeWith($from.before(), $from.after(), figureNode)
        .scrollIntoView();

      // The figure takes the paragraph's place, or goes below it where the
      // paragraph's parent can't hold a figure in its place. Either way, it
      // ends where the replaced range ends.
      const figureEnd = tr.mapping.map($from.after());
      tr.setSelection(
        NodeSelection.create(tr.doc, figureEnd - figureNode.nodeSize)
      );
      dispatch(tr);
    }

    return true;
  };

// Async asset picker the caller supplies. Returns `null` when the user cancels.
export type FigureAssetPicker = () => Promise<DocumentAsset | null>;

export const pickAndInsertFigure =
  (pickAsset: FigureAssetPicker) =>
  async (view: EditorView): Promise<boolean> => {
    // Snapshot `canInsertFigure` before awaiting — if the selection moves
    // during the picker, we still won't insert into an invalid position
    // because `insertFigure` re-checks at dispatch time.
    if (!canInsertFigure(view.state)) return false;

    const picked = await pickAsset();
    if (!picked) return false;

    return insertFigure(picked)(view.state, view.dispatch);
  };

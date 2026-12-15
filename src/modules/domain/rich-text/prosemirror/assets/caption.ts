import { type Node, type ResolvedPos } from 'prosemirror-model';
import {
  type Command,
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
} from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { findFigures, hasCaption, isInCaption } from './figure';

type CaptionRange = { from: number; to: number };

const findCaptionAround = (
  $pos: ResolvedPos
): { range: CaptionRange; figurePos: number } | null => {
  if (!isInCaption($pos)) return null;

  const captionDepth = $pos.depth - 1;
  return {
    range: { from: $pos.before(captionDepth), to: $pos.after(captionDepth) },
    figurePos: $pos.before(captionDepth - 1),
  };
};

// Backspace at the start of a textblock immediately after a figure with a
// caption moves the cursor to the caption's end.
export const moveToCaptionEndBeforeCursor: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const cursorIsAtBlockStart = empty && $from.parentOffset === 0;
  if (!cursorIsAtBlockStart) return false;

  const figureEnd = $from.before();
  const blockBefore = state.doc.resolve(figureEnd).nodeBefore;
  const figureWithCaptionIsBefore =
    blockBefore?.type.name === 'figure' && hasCaption(blockBefore);
  if (!figureWithCaptionIsBefore) return false;

  if (dispatch) {
    // The figure, its caption and the caption's paragraph each close with one token.
    const captionTextEnd = figureEnd - 3;
    dispatch(
      state.tr
        .setSelection(TextSelection.create(state.doc, captionTextEnd))
        .scrollIntoView()
    );
  }
  return true;
};

// Backspace in a caption without content removes the caption and selects its figure.
export const removeEmptyCaptionAtCursor: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const cursorIsInEmptyBlock = empty && $from.parent.content.size === 0;
  if (!cursorIsInEmptyBlock) return false;

  const caption = findCaptionAround($from);
  if (!caption) return false;

  if (dispatch) {
    const tr = state.tr.delete(caption.range.from, caption.range.to);
    dispatch(
      tr
        .setSelection(NodeSelection.create(tr.doc, caption.figurePos))
        .scrollIntoView()
    );
  }
  return true;
};

// Backspace at a caption's start selects its figure.
export const selectFigureFromCaptionStart: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const cursorIsAtBlockStart = empty && $from.parentOffset === 0;
  if (!cursorIsAtBlockStart) return false;

  const caption = findCaptionAround($from);
  if (!caption) return false;

  if (dispatch) {
    dispatch(
      state.tr
        .setSelection(NodeSelection.create(state.doc, caption.figurePos))
        .scrollIntoView()
    );
  }
  return true;
};

export const putCursorInCaption =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const nodeIsFigure = node?.type.name === 'figure';
    if (!nodeIsFigure) return false;

    if (dispatch) {
      const figure = node;
      const { caption, paragraph } = state.schema.nodes;
      const emptyCaption = caption.create(null, paragraph.create());
      const figureContentEnd = pos + figure.nodeSize - 1;

      // A figure without a caption gets an empty one.
      const tr = hasCaption(figure)
        ? state.tr
        : state.tr.insert(figureContentEnd, emptyCaption);
      const captionEnd = hasCaption(figure)
        ? figureContentEnd
        : figureContentEnd + emptyCaption.nodeSize;

      // The caption and its paragraph each close with one token.
      const captionTextEnd = captionEnd - 2;
      dispatch(
        tr
          .setSelection(TextSelection.create(tr.doc, captionTextEnd))
          .scrollIntoView()
      );
    }
    return true;
  };

const isBlank = (caption: Node): boolean =>
  caption.firstChild?.content.content.every(
    (child) => child.isText && child.text?.trim() === ''
  ) ?? true;

const findBlankCaptionRanges = (doc: Node): CaptionRange[] =>
  findFigures(doc).flatMap(({ figure, pos }) => {
    const caption = hasCaption(figure) ? figure.lastChild : null;
    if (!caption || !isBlank(caption)) return [];

    const figureContentEnd = pos + figure.nodeSize - 1;
    return [
      { from: figureContentEnd - caption.nodeSize, to: figureContentEnd },
    ];
  });

// A caption left blank would stay in the document as an empty line under the
// image, so it's removed once the cursor is no longer in it.
export const removeBlankCaptionsPlugin = () =>
  new Plugin({
    appendTransaction(transactions, oldState, newState) {
      const docChanged = transactions.some((tr) => tr.docChanged);
      const cursorWasInCaption = isInCaption(oldState.selection.$from);
      if (!docChanged && !cursorWasInCaption) return null;

      const { from, to } = newState.selection;
      // A blank caption that holds the cursor stays, so that one just added can be typed in.
      const blankCaptions = findBlankCaptionRanges(newState.doc).filter(
        (caption) => !(from > caption.from && to < caption.to)
      );
      if (blankCaptions.length === 0) return null;

      // Delete back-to-front, so that the earlier ranges stay valid.
      return blankCaptions.reduceRight(
        (tr, caption) => tr.delete(caption.from, caption.to),
        newState.tr
      );
    },
  });

const findFigureOfSelectedImage = (selection: NodeSelection): number | null => {
  const { $from, node } = selection;

  if (node.type.name === 'figure_content') {
    return $from.before();
  }

  if (
    node.type.name === 'image' &&
    $from.parent.type.name === 'figure_content'
  ) {
    return $from.before($from.depth - 1);
  }

  return null;
};

// A click on a figure's image selects the image or its holder. With the
// whole figure selected instead, deleting, cutting and copying take the
// caption along.
export const selectWholeFigurePlugin = () =>
  new Plugin({
    appendTransaction(_, __, newState) {
      const { selection } = newState;
      if (!(selection instanceof NodeSelection)) return null;

      const figurePos = findFigureOfSelectedImage(selection);
      if (figurePos === null) return null;

      return newState.tr.setSelection(
        NodeSelection.create(newState.doc, figurePos)
      );
    },
  });

const captionPlaceholderPluginKey = new PluginKey('caption-placeholder');

export const captionPlaceholderPlugin = (placeholderText: string) =>
  new Plugin({
    key: captionPlaceholderPluginKey,
    props: {
      decorations(state) {
        const { $from, empty } = state.selection;
        if (!empty || $from.parent.content.size > 0 || !isInCaption($from)) {
          return null;
        }

        const createPlaceholder = () => {
          const placeholder = document.createElement('span');
          placeholder.textContent = placeholderText;
          placeholder.className =
            'text-gray-400 pointer-events-none select-none';
          return placeholder;
        };

        return DecorationSet.create(state.doc, [
          Decoration.widget($from.pos, createPlaceholder, {
            key: 'caption-placeholder',
          }),
        ]);
      },
    },
  });

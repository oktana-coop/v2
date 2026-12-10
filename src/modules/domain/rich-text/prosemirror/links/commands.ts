import { toggleMark } from 'prosemirror-commands';
import { Schema } from 'prosemirror-model';
import { Command, EditorState, Transaction } from 'prosemirror-state';

import { LinkAttrs } from '../../models/link';
import { findMarkRange } from '../marks';
import { isMarkActive } from '../selection';

export const addLink =
  (schema: Schema) =>
  (attrs: LinkAttrs): Command => {
    return (
      state: EditorState,
      dispatch: ((tr: Transaction) => void) | undefined
    ) => {
      // if the selection is empty, insert text and mark at the cursor position
      if (state.selection.empty && attrs.title.length > 0) {
        const { tr } = state;

        tr.insertText(attrs.title, state.selection.from).addMark(
          state.selection.from,
          state.selection.from + attrs.title.length,
          schema.marks.link.create(attrs)
        );

        if (dispatch) {
          dispatch(tr.scrollIntoView());
        }

        return true;
      }

      // if the selection is not empty, apply the link mark on it if it's not already active
      if (!isMarkActive(schema.marks.link)(state)) {
        return toggleMark(schema.marks.link, attrs)(state, dispatch);
      }

      return false;
    };
  };

const linkRangeAtSelectionStart = ({
  state,
  schema,
}: {
  state: EditorState;
  schema: Schema;
}) =>
  findMarkRange({
    doc: state.doc,
    pos: state.selection.from,
    markType: schema.marks.link,
  });

export const removeLink = (schema: Schema): Command => {
  return (
    state: EditorState,
    dispatch: ((tr: Transaction) => void) | undefined
  ) => {
    const linkRange = linkRangeAtSelectionStart({ state, schema });

    if (!linkRange) {
      return false;
    }

    if (dispatch) {
      dispatch(
        state.tr
          .removeMark(linkRange.from, linkRange.to, linkRange.mark)
          .scrollIntoView()
      );
    }

    return true;
  };
};

export const updateLink =
  (schema: Schema) =>
  (attrs: LinkAttrs): Command => {
    return (
      state: EditorState,
      dispatch: ((tr: Transaction) => void) | undefined
    ) => {
      const linkRange = linkRangeAtSelectionStart({ state, schema });

      if (!linkRange) {
        return false;
      }

      if (dispatch) {
        dispatch(
          state.tr
            .addMark(
              linkRange.from,
              linkRange.to,
              schema.marks.link.create({ ...linkRange.mark.attrs, ...attrs })
            )
            .scrollIntoView()
        );
      }

      return true;
    };
  };

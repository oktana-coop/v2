import { setBlockType } from 'prosemirror-commands';
import { Attrs, type Node, Schema } from 'prosemirror-model';
import { Command } from 'prosemirror-state';

export const attrsIfHeading = ({
  schema,
  block,
}: {
  schema: Schema;
  block: Node;
}): Attrs => (block.type === schema.nodes.heading ? block.attrs : {});

export const setHeadingLevel =
  (schema: Schema) =>
  (level: number): Command => {
    const { heading } = schema.nodes;

    return (state, dispatch) => {
      // Calling a command without `dispatch` only checks whether it applies.
      const canSetHeading = setBlockType(heading, { level })(state);

      if (!canSetHeading) {
        return false;
      }

      if (dispatch) {
        const { tr } = state;
        state.selection.ranges.forEach(({ $from, $to }) => {
          tr.setBlockType($from.pos, $to.pos, heading, (block) => ({
            ...attrsIfHeading({ schema, block }),
            level,
          }));
        });
        dispatch(tr.scrollIntoView());
      }

      return true;
    };
  };

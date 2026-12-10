import { setBlockType, splitBlockAs } from 'prosemirror-commands';
import { Attrs, type Node, Schema } from 'prosemirror-model';
import { Command } from 'prosemirror-state';

// A heading's attributes; none for other blocks, whose attributes don't belong on a heading.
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

export const splitBlockWithoutDuplicateIds = (schema: Schema): Command =>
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
  });

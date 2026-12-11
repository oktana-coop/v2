import type { Mark, MarkType, Node } from 'prosemirror-model';

type SearchDirection = 'BACKWARD' | 'FORWARD';

export type MarkRange = { mark: Mark; from: number; to: number };

const marksAt = ({
  parent,
  nodeIndex,
}: {
  parent: Node;
  nodeIndex: number;
}): readonly Mark[] => parent.maybeChild(nodeIndex)?.marks ?? [];

export const findMarkRange = ({
  doc,
  pos,
  markType,
}: {
  doc: Node;
  pos: number;
  markType: MarkType;
}): MarkRange | null => {
  const $pos = doc.resolve(pos);
  const { parent } = $pos;
  const startNodeIndex = $pos.index();
  const mark = markType.isInSet(marksAt({ parent, nodeIndex: startNodeIndex }));

  if (!mark) {
    return null;
  }

  const furthestIndexWithMark = ({
    nodeIndex,
    direction,
  }: {
    nodeIndex: number;
    direction: SearchDirection;
  }): number => {
    const nextNodeIndex =
      direction === 'BACKWARD' ? nodeIndex - 1 : nodeIndex + 1;
    const nextNodeHasMark = mark.isInSet(
      marksAt({ parent, nodeIndex: nextNodeIndex })
    );

    if (nextNodeHasMark) {
      return furthestIndexWithMark({ nodeIndex: nextNodeIndex, direction });
    }

    return nodeIndex;
  };

  const first = furthestIndexWithMark({
    nodeIndex: startNodeIndex,
    direction: 'BACKWARD',
  });
  const last = furthestIndexWithMark({
    nodeIndex: startNodeIndex,
    direction: 'FORWARD',
  });

  return {
    mark,
    // Where the first node with the mark starts.
    from: $pos.posAtIndex(first),
    // Where the node after the last one starts, which is the same as where the last node ends.
    to: $pos.posAtIndex(last + 1),
  };
};

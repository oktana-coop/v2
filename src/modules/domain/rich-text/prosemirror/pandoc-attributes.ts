import {
  type AttributeSpec,
  type Attrs,
  Fragment,
  type Mark,
  type Node,
} from 'prosemirror-model';

export type PandocAttributes = {
  id: string | null;
  classes: string[];
  attributes: [string, string][];
};

export const pandocAttributesSpec: Record<
  keyof PandocAttributes,
  AttributeSpec
> = {
  id: { default: null },
  classes: { default: [] },
  attributes: { default: [] },
};

export const pandocAttributesToDataAttributes = ({
  id,
  classes,
  attributes,
}: Attrs): Record<string, string> => ({
  ...(id ? { 'data-pandoc-id': id } : {}),
  ...(classes.length > 0 ? { 'data-pandoc-classes': classes.join(' ') } : {}),
  ...(attributes.length > 0
    ? { 'data-pandoc-attributes': JSON.stringify(attributes) }
    : {}),
});

const isKeyValuePair = (value: unknown): value is [string, string] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((part) => typeof part === 'string');

const parseKeyValuePairs = (json: string | null): [string, string][] => {
  if (!json) {
    return [];
  }

  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) && value.every(isKeyValuePair) ? value : [];
  } catch {
    return [];
  }
};

export const getPandocAttributesFromDomElement = (
  domElement: HTMLElement
): PandocAttributes => ({
  id: domElement.getAttribute('data-pandoc-id') || null,
  classes:
    domElement
      .getAttribute('data-pandoc-classes')
      ?.split(' ')
      .filter((className) => className.length > 0) ?? [],
  attributes: parseKeyValuePairs(
    domElement.getAttribute('data-pandoc-attributes')
  ),
});

const findId = (attrs: Attrs): string | null =>
  typeof attrs.id === 'string' && attrs.id !== '' ? attrs.id : null;

export const findIds = (fragment: Fragment): string[] =>
  fragment.content.flatMap((node) => {
    const ids = [node.attrs, ...node.marks.map((mark) => mark.attrs)]
      .map(findId)
      .filter((id) => id !== null);

    return [...ids, ...findIds(node.content)];
  });

export const idsNotEntirelyWithinRange = ({
  doc,
  from,
  to,
}: {
  doc: Node;
  from: number;
  to: number;
}): Set<string> =>
  // An element partly in the range is in one of the slices.
  new Set([
    ...findIds(doc.slice(0, from).content),
    ...findIds(doc.slice(to).content),
  ]);

const attrsWithoutIds = ({
  attrs,
  ids,
}: {
  attrs: Attrs;
  ids: Set<string>;
}): Attrs => (ids.has(attrs.id) ? { ...attrs, id: null } : attrs);

export const markWithoutIds = ({
  mark,
  ids,
}: {
  mark: Mark;
  ids: Set<string>;
}): Mark => mark.type.create(attrsWithoutIds({ attrs: mark.attrs, ids }));

const nodeWithoutIds = ({
  node,
  ids,
}: {
  node: Node;
  ids: Set<string>;
}): Node => {
  const marks = node.marks.map((mark) => markWithoutIds({ mark, ids }));

  if (node.isText) {
    return node.mark(marks);
  }

  return node.type.create(
    attrsWithoutIds({ attrs: node.attrs, ids }),
    fragmentWithoutIds({ fragment: node.content, ids }),
    marks
  );
};

export const fragmentWithoutIds = ({
  fragment,
  ids,
}: {
  fragment: Fragment;
  ids: Set<string>;
}): Fragment =>
  Fragment.fromArray(
    fragment.content.map((node) => nodeWithoutIds({ node, ids }))
  );

import { type AttributeSpec, type Attrs } from 'prosemirror-model';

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

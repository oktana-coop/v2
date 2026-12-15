import { type DOMOutputSpec, Schema, type SchemaSpec } from 'prosemirror-model';

import {
  blockquote as blockquoteClasses,
  bulletList as bulletListClasses,
  caption as captionClasses,
  codeBlock as codeBlockClasses,
  figure as figureClasses,
  heading as headingClasses,
  horizontalRule as horizontalRuleClasses,
  noteContent as noteContentClasses,
  orderedList as orderedListClasses,
  paragraph as paragraphClasses,
  rawBlock as rawBlockClasses,
} from '../../../../renderer/src/components/rich-text-editing/blocks';
import { noteRef as noteRefClasses } from '../../../../renderer/src/components/rich-text-editing/inlines';
import {
  code as codeClasses,
  link as linkClasses,
} from '../../../../renderer/src/components/rich-text-editing/marks';
import { codeBlockLanguages, rawBlockFormatName } from '../constants';
import { getLinkAttrsFromDomElement } from '../models/link';
import {
  getPandocAttributesFromDomElement,
  pandocAttributesSpec,
  pandocAttributesToDataAttributes,
} from './pandoc-attributes';

// basics
const blockquoteDOM: DOMOutputSpec = [
  'blockquote',
  { class: blockquoteClasses },
  0,
];
const hrDOM: DOMOutputSpec = ['hr', { class: horizontalRuleClasses }];

// marks
const emDOM: DOMOutputSpec = ['em', 0];
const strongDOM: DOMOutputSpec = ['strong', 0];

// lists
const liDOM: DOMOutputSpec = ['li', 0];

const schemaSpec: SchemaSpec = {
  nodes: {
    /// NodeSpec The top level document node.
    doc: {
      content: 'block+',
      attrs: {
        frontMatter: { default: null },
      },
    },

    /// A plain paragraph textblock. Represented in the DOM
    /// as a `<p>` element.
    paragraph: {
      content: 'inline*',
      group: 'block',
      parseDOM: [{ tag: 'p' }],
      toDOM() {
        return ['p', { class: paragraphClasses }, 0];
      },
    },

    unknownBlock: {
      group: 'block',
      content: 'block+',
      parseDOM: [{ tag: 'div', attrs: { 'data-unknown-block': 'true' } }],
      toDOM() {
        return ['div', { 'data-unknown-block': 'true' }, 0];
      },
    },

    /// A blockquote (`<blockquote>`) wrapping one or more blocks.
    blockquote: {
      content: 'block+',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'blockquote' }],
      toDOM() {
        return blockquoteDOM;
      },
    },

    /// A horizontal rule (`<hr>`).
    horizontal_rule: {
      group: 'block',
      parseDOM: [{ tag: 'hr' }],
      toDOM() {
        return hrDOM;
      },
    },

    /// A heading textblock, with a `level` attribute that
    /// should hold the number 1 to 6. Parsed and serialized as `<h1>` to
    /// `<h6>` elements.
    heading: {
      attrs: { level: { default: 1 }, ...pandocAttributesSpec },
      content: 'inline*',
      group: 'block',
      defining: true,
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
        tag: `h${level}`,
        getAttrs: (dom: HTMLElement) => ({
          level,
          ...getPandocAttributesFromDomElement(dom),
        }),
      })),
      toDOM(node) {
        return [
          'h' + node.attrs.level,
          {
            class: headingClasses,
            ...pandocAttributesToDataAttributes(node.attrs),
          },
          0,
        ];
      },
    },

    /// A code listing. Disallows marks or non-text inline
    /// nodes by default. Represented as a `<pre>` element with a
    /// `<code>` element inside of it.
    /// Note: A custom node view is used to render this node, which includes a language selector dropdown.
    code_block: {
      attrs: {
        language: { default: codeBlockLanguages.PLAINTEXT },
        ...pandocAttributesSpec,
      },
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      parseDOM: [
        {
          tag: 'pre',
          preserveWhitespace: 'full',
          getAttrs(dom) {
            return {
              language: dom.getAttribute('data-language') || null,
              ...getPandocAttributesFromDomElement(dom),
            };
          },
        },
      ],
      toDOM(node) {
        const { language } = node.attrs;

        return [
          'pre',
          pandocAttributesToDataAttributes(node.attrs),
          [
            'code',
            {
              class:
                `${codeBlockClasses} ${language ? `language-${language}` : ''}`.trim(),
              spellcheck: 'false',
            },
            0,
          ],
        ];
      },
    },

    /// A block of text in another format, e.g. HTML or LaTeX, edited as
    /// plain text. `format` is Pandoc's name for the format.
    raw_block: {
      attrs: {
        format: {},
      },
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      parseDOM: [
        {
          tag: 'pre[data-raw-format]',
          // Ahead of code_block's rule, which matches any <pre>.
          priority: 60,
          preserveWhitespace: 'full',
          getAttrs(dom) {
            return { format: dom.getAttribute('data-raw-format') };
          },
        },
      ],
      toDOM(node) {
        return [
          'pre',
          {
            'data-raw-format': node.attrs.format,
            'data-raw-label': rawBlockFormatName(node.attrs.format),
            class: rawBlockClasses,
          },
          ['code', { spellcheck: 'false' }, 0],
        ];
      },
    },

    /// The text node.
    text: {
      group: 'inline',
    },

    /// An inline image (`<img>`) node. Supports `src`,
    /// `alt`, and `href` attributes. The latter two default to the empty
    /// string.
    image: {
      inline: true,
      attrs: {
        src: {},
        alt: { default: null },
        title: { default: null },
        ...pandocAttributesSpec,
      },
      group: 'inline',
      draggable: true,
      parseDOM: [
        {
          tag: 'img[src]',
          getAttrs(dom: HTMLElement) {
            return {
              src: dom.getAttribute('src'),
              title: dom.getAttribute('title'),
              alt: dom.getAttribute('alt'),
              ...getPandocAttributesFromDomElement(dom),
            };
          },
        },
      ],
      toDOM(node) {
        const { src, alt, title } = node.attrs;
        return [
          'img',
          { src, alt, title, ...pandocAttributesToDataAttributes(node.attrs) },
        ];
      },
    },

    /// A block-level figure.
    figure: {
      attrs: pandocAttributesSpec,
      group: 'block',
      content: 'figure_content caption?',
      defining: true,
      draggable: true,
      parseDOM: [
        { tag: 'figure', getAttrs: getPandocAttributesFromDomElement },
      ],
      toDOM(node) {
        return [
          'figure',
          {
            class: figureClasses,
            ...pandocAttributesToDataAttributes(node.attrs),
          },
          0,
        ];
      },
    },

    /// A block-level holder for a single inline `image`. Restricting content to exactly
    /// `image` (no text) keeps the figure body atomic for editing while still reusing the
    /// existing inline `image` node.
    figure_content: {
      // `image?` (rather than `image`) sidesteps PM's "required position
      // must be generatable" rule, since `image` has no default `src`.
      content: 'image?',
      defining: true,
      atom: true,
      // Above the default priority (50): `unknownBlock`'s rule matches every
      // `div` and would otherwise take this one when pasted HTML is parsed.
      parseDOM: [{ tag: 'div[data-figure-content]', priority: 60 }],
      toDOM() {
        return ['div', { 'data-figure-content': 'true' }, 0];
      },
    },

    caption: {
      content: 'paragraph',
      defining: true,
      isolating: true,
      parseDOM: [{ tag: 'figcaption' }, { tag: 'caption' }],
      toDOM() {
        return ['figcaption', { class: captionClasses }, 0];
      },
    },

    ordered_list: {
      group: 'block',
      content: 'list_item+',
      attrs: { order: { default: 1 } },
      parseDOM: [
        {
          tag: 'ol',
          getAttrs(dom: HTMLElement) {
            return {
              order: dom.hasAttribute('start')
                ? +dom.getAttribute('start')!
                : 1,
            };
          },
        },
      ],
      toDOM(node) {
        return node.attrs.order == 1
          ? ['ol', { class: orderedListClasses }, 0]
          : ['ol', { class: orderedListClasses, start: node.attrs.order }, 0];
      },
    },

    bullet_list: {
      content: 'list_item+',
      group: 'block',
      parseDOM: [{ tag: 'ul' }],
      toDOM() {
        return ['ul', { class: bulletListClasses }, 0];
      },
    },

    /// A list item (`<li>`) spec.
    list_item: {
      content: 'paragraph block*',
      parseDOM: [{ tag: 'li' }],
      toDOM() {
        return liDOM;
      },
      defining: true,
    },

    aside: {
      content: 'block+',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'aside' }],
      toDOM() {
        return ['aside', 0];
      },
    },

    note_ref: {
      group: 'inline',
      inline: true,
      atom: true,
      attrs: {
        noteId: { default: null },
      },
      parseDOM: [
        {
          tag: 'a.note-ref',
          getAttrs: (dom) => ({
            noteId: dom.getAttribute('data-note-id') ?? null,
          }),
        },
      ],
      toDOM(node) {
        if (!node.attrs.noteId) {
          // Return a placeholder element when no ID is present
          return ['span', { class: `note-ref ${noteRefClasses}` }, 0];
        }

        return [
          'a',
          {
            class: `note-ref ${noteRefClasses}`,
            id: `note-${node.attrs.noteId}-ref`,
            'data-note-id': node.attrs.noteId,
            href: `#note-${node.attrs.noteId}`,
          },
          String(node.attrs.noteId),
        ];
      },
    },

    note_content: {
      group: 'block',
      content: 'block+',
      defining: true,
      attrs: {
        noteId: { default: null },
      },
      parseDOM: [
        {
          tag: 'div.note-content',
          getAttrs: (dom) => ({
            noteId: dom.getAttribute('data-note-id') ?? null,
          }),
        },
      ],
      toDOM(node) {
        if (!node.attrs.noteId) {
          // Return a placeholder element when no ID is present
          return ['div', { class: `note-content ${noteContentClasses}` }, 0];
        }

        return [
          'div',
          {
            class: `note-content ${noteContentClasses}`,
            'data-note-id': node.attrs.noteId,
            id: `note-${node.attrs.noteId}`,
          },
          0,
        ];
      },
    },
  },
  marks: {
    /// A link. Has `href` and `title` attributes. `title`
    /// defaults to the empty string. Rendered and parsed as an `<a>`
    /// element.
    link: {
      attrs: {
        href: {},
        title: { default: null },
        ...pandocAttributesSpec,
      },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a[href]',
          getAttrs: (dom: HTMLElement) => ({
            ...getLinkAttrsFromDomElement(dom),
            ...getPandocAttributesFromDomElement(dom),
          }),
        },
      ],
      toDOM(node) {
        const { href, title } = node.attrs;
        return [
          'a',
          {
            href,
            title,
            class: linkClasses,
            ...pandocAttributesToDataAttributes(node.attrs),
          },
          0,
        ];
      },
    },
    /// An emphasis mark. Rendered as an `<em>` element. Has parse rules
    /// that also match `<i>` and `font-style: italic`.
    em: {
      parseDOM: [
        { tag: 'i' },
        { tag: 'em' },
        { style: 'font-style=italic' },
        { style: 'font-style=normal', clearMark: (m) => m.type.name == 'em' },
      ],
      toDOM() {
        return emDOM;
      },
    },
    /// A strong mark. Rendered as `<strong>`, parse rules also match
    /// `<b>` and `font-weight: bold`.
    strong: {
      parseDOM: [
        { tag: 'strong' },
        // This works around a Google Docs misbehavior where
        // pasted content will be inexplicably wrapped in `<b>`
        // tags with a font-weight normal.
        {
          tag: 'b',
          getAttrs: (node: HTMLElement) =>
            node.style.fontWeight != 'normal' && null,
        },
        { style: 'font-weight=400', clearMark: (m) => m.type.name == 'strong' },
        {
          style: 'font-weight',
          getAttrs: (value: string) =>
            /^(bold(er)?|[5-9]\d{2,})$/.test(value) && null,
        },
      ],
      toDOM() {
        return strongDOM;
      },
    },

    /// Code font mark. Represented as a `<code>` element.
    code: {
      attrs: pandocAttributesSpec,
      parseDOM: [{ tag: 'code', getAttrs: getPandocAttributesFromDomElement }],
      toDOM(mark) {
        return [
          'code',
          {
            class: codeClasses,
            spellcheck: 'false',
            ...pandocAttributesToDataAttributes(mark.attrs),
          },
          0,
        ];
      },
    },
  },
};

export const schema = new Schema(schemaSpec);

import {
  DOMParser,
  DOMSerializer,
  Fragment,
  type Node,
} from 'prosemirror-model';

import { schema } from './schema';
import {
  doc,
  figureWith,
  figureWithCaption,
  heading,
  para,
  rawBlock,
} from './test-utils';

const roundTripThroughDOM = (input: Node): Node => {
  const container = document.createElement('div');
  container.appendChild(
    DOMSerializer.fromSchema(schema).serializeFragment(input.content)
  );

  return DOMParser.fromSchema(schema).parse(container);
};

const parseHTML = (html: string): Node => {
  const container = document.createElement('div');
  container.innerHTML = html;

  return DOMParser.fromSchema(schema).parse(container);
};

describe('raw_block', () => {
  it('parses back from its DOM as a raw block, with its format and line breaks', () => {
    const input = doc([
      rawBlock({ format: 'html', text: '<b>x</b>\n\n<i>y</i>' }),
    ]);

    const parsed = roundTripThroughDOM(input);

    expect(parsed.eq(input)).toBe(true);
  });

  it.each([
    { format: 'markdown', label: 'Markdown' },
    { format: 'html', label: 'HTML' },
    { format: 'latex', label: 'LaTeX' },
    { format: 'rtf', label: 'rtf' },
  ])('labels a $format block as $label', ({ format, label }) => {
    const dom = DOMSerializer.fromSchema(schema).serializeNode(
      rawBlock({ format, text: 'x' })
    ) as HTMLElement;

    expect(dom.getAttribute('data-raw-label')).toBe(label);
  });
});

describe('Pandoc attributes', () => {
  const pandocAttributes = {
    id: 'setup',
    classes: ['intro', 'wide'],
    attributes: [
      ['lang', 'en'],
      ['data-x', '1'],
      ['data-x', '2'],
    ],
  };

  describe('round trip through the DOM', () => {
    it("keeps a heading's attributes", () => {
      const parsed = roundTripThroughDOM(
        doc([
          schema.node('heading', { level: 2, ...pandocAttributes }, [
            schema.text('Setup'),
          ]),
        ])
      );

      expect(parsed.child(0).attrs).toEqual({ level: 2, ...pandocAttributes });
    });

    it("keeps a code block's attributes", () => {
      const parsed = roundTripThroughDOM(
        doc([
          schema.node('code_block', pandocAttributes, [
            schema.text('main = pure ()'),
          ]),
        ])
      );

      expect(parsed.child(0).attrs).toMatchObject(pandocAttributes);
    });

    it("keeps a figure's attributes", () => {
      const parsed = roundTripThroughDOM(
        doc([
          schema.node('figure', pandocAttributes, [
            schema.node('figure_content', null, [
              schema.node('image', { src: 'figure.png' }),
            ]),
          ]),
        ])
      );

      expect(parsed.child(0).attrs).toEqual(pandocAttributes);
    });

    it("keeps an inline image's attributes", () => {
      const parsed = roundTripThroughDOM(
        doc([
          schema.node('paragraph', null, [
            schema.node('image', { src: 'icon.png', ...pandocAttributes }),
          ]),
        ])
      );

      expect(parsed.child(0).child(0).attrs).toMatchObject(pandocAttributes);
    });

    it("keeps a link's attributes", () => {
      const parsed = roundTripThroughDOM(
        doc([
          schema.node('paragraph', null, [
            schema.text('the docs', [
              schema.marks.link.create({
                href: 'https://example.com',
                ...pandocAttributes,
              }),
            ]),
          ]),
        ])
      );

      expect(parsed.child(0).child(0).marks[0].attrs).toMatchObject(
        pandocAttributes
      );
    });

    it("keeps inline code's attributes", () => {
      const parsed = roundTripThroughDOM(
        doc([
          schema.node('paragraph', null, [
            schema.text('main', [schema.marks.code.create(pandocAttributes)]),
          ]),
        ])
      );

      expect(parsed.child(0).child(0).marks[0].attrs).toEqual(pandocAttributes);
    });
  });

  it('renders no data attributes for an element without them', () => {
    const dom = DOMSerializer.fromSchema(schema).serializeNode(
      schema.node('heading', { level: 2 }, [schema.text('Setup')])
    ) as HTMLElement;

    expect(
      dom.getAttributeNames().filter((name) => name.startsWith('data-pandoc-'))
    ).toEqual([]);
  });

  it("reads none from HTML's own id, class and attributes", () => {
    const parsed = parseHTML(
      '<h2 id="setup" class="intro" lang="en">Setup</h2>'
    );

    expect(parsed.child(0).attrs).toEqual({
      level: 2,
      id: null,
      classes: [],
      attributes: [],
    });
  });

  it.each([
    { value: 'not json' },
    { value: '{"lang":"en"}' },
    { value: '[["lang"]]' },
    { value: '[["lang",1]]' },
  ])('reads key-value attributes $value as none', ({ value }) => {
    const heading = document.createElement('h2');
    heading.setAttribute('data-pandoc-attributes', value);
    heading.textContent = 'Setup';

    const parsed = parseHTML(heading.outerHTML);

    expect(parsed.child(0).attrs.attributes).toEqual([]);
  });
});

describe('caption', () => {
  it('holds one paragraph', () => {
    const { caption } = schema.nodes;

    expect(caption.validContent(Fragment.from([para('one')]))).toBe(true);
    expect(
      caption.validContent(Fragment.from([para('one'), para('two')]))
    ).toBe(false);
    expect(
      caption.validContent(Fragment.from([heading({ text: 'one' })]))
    ).toBe(false);
  });
});

describe('figure', () => {
  it('parses back from its DOM with its image', () => {
    const input = doc([figureWith({ src: 'a.jpg' })]);

    const parsed = roundTripThroughDOM(input);

    expect(parsed.eq(input)).toBe(true);
  });

  it('parses back from its DOM with its caption', () => {
    const input = doc([figureWithCaption({ src: 'a.jpg', caption: 'Cap' })]);

    const parsed = roundTripThroughDOM(input);

    expect(parsed.eq(input)).toBe(true);
  });
});

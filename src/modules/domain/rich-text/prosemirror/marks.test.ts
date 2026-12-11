import { type Mark } from 'prosemirror-model';

import { findMarkRange } from './marks';
import { schema } from './schema';
import { doc } from './test-utils';

describe('findMarkRange', () => {
  const linkTo = (href: string) =>
    schema.marks.link.create({ href, title: '' });

  const docWith = (texts: { text: string; marks?: Mark[] }[]) =>
    doc([
      schema.node(
        'paragraph',
        null,
        texts.map(({ text, marks }) => schema.text(text, marks))
      ),
    ]);

  it('finds the text of a mark across text nodes with other marks', () => {
    const link = linkTo('https://example.com');
    // `d` is 1 to 2, `oc` 2 to 4 and `s` 4 to 5.
    const range = findMarkRange({
      doc: docWith([
        { text: 'd', marks: [link] },
        { text: 'oc', marks: [link, schema.marks.strong.create()] },
        { text: 's', marks: [link] },
      ]),
      pos: 3,
      markType: schema.marks.link,
    });

    expect(range?.mark.eq(link)).toBe(true);
    expect(range).toMatchObject({ from: 1, to: 5 });
  });

  it('stops at an adjacent mark with other attributes', () => {
    const one = linkTo('https://example.com/one');
    const range = findMarkRange({
      doc: docWith([
        { text: 'one', marks: [one] },
        { text: 'two', marks: [linkTo('https://example.com/two')] },
      ]),
      pos: 2,
      markType: schema.marks.link,
    });

    expect(range?.mark.eq(one)).toBe(true);
    expect(range).toMatchObject({ from: 1, to: 4 });
  });

  it('finds the mark on the text just after the position', () => {
    // `see ` is 1 to 5 and `docs` 5 to 9.
    const range = findMarkRange({
      doc: docWith([
        { text: 'see ' },
        { text: 'docs', marks: [linkTo('https://example.com')] },
      ]),
      pos: 5,
      markType: schema.marks.link,
    });

    expect(range).toMatchObject({ from: 5, to: 9 });
  });

  it('finds nothing when the text just after the position has no such mark', () => {
    const range = findMarkRange({
      doc: docWith([
        { text: 'docs', marks: [linkTo('https://example.com')] },
        { text: ' now' },
      ]),
      pos: 5,
      markType: schema.marks.link,
    });

    expect(range).toBeNull();
  });
});

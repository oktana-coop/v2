import { DOMParser, DOMSerializer } from 'prosemirror-model';

import { schema } from './schema';
import { doc, rawBlock } from './test-utils';

describe('raw_block', () => {
  it('parses back from its DOM as a raw block, with its format and line breaks', () => {
    const input = doc([
      rawBlock({ format: 'html', text: '<b>x</b>\n\n<i>y</i>' }),
    ]);
    const container = document.createElement('div');
    container.appendChild(
      DOMSerializer.fromSchema(schema).serializeFragment(input.content)
    );

    const parsed = DOMParser.fromSchema(schema).parse(container);

    expect(parsed.eq(input)).toBe(true);
  });
});

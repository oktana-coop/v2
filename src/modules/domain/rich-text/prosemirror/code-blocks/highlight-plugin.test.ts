import { schema } from '../schema';
import { rawBlock } from '../test-utils';
import { highlightLanguage } from './highlight-plugin';

describe('highlightLanguage', () => {
  it('highlights a code block as its language', () => {
    const codeBlock = schema.node('code_block', { language: 'python' }, [
      schema.text('x = 1'),
    ]);

    expect(highlightLanguage(codeBlock)).toBe('python');
  });

  it.each([
    { format: 'markdown', language: 'markdown' },
    { format: 'html', language: 'html' },
    { format: 'tex', language: 'tex' },
    { format: 'typst', language: 'typst' },
    { format: 'rtf', language: 'plaintext' },
  ])('highlights a $format raw block as $language', ({ format, language }) => {
    expect(highlightLanguage(rawBlock({ format, text: 'x' }))).toBe(language);
  });
});

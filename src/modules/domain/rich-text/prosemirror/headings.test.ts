import { setHeadingLevel } from './headings';
import { schema } from './schema';
import {
  doc,
  editorState,
  para,
  runCommand,
  withCursorAt,
  withSelectionAt,
} from './test-utils';

const pandocAttributes = {
  id: 'setup',
  classes: ['intro'],
  attributes: [['lang', 'en']],
};

const headingWithAttributes = (text: string) =>
  schema.node('heading', { level: 2, ...pandocAttributes }, [
    schema.text(text),
  ]);

describe('setHeadingLevel', () => {
  it("keeps a heading's attributes when its level changes", () => {
    const state = withCursorAt({
      state: editorState([headingWithAttributes('Setup')]),
      pos: 1,
    });

    const { next } = runCommand({
      state,
      command: setHeadingLevel(schema)(3),
    });

    expect(next.doc.child(0).attrs).toEqual({ level: 3, ...pandocAttributes });
  });

  it("starts a heading made from a code block without the code block's attributes", () => {
    const state = withCursorAt({
      state: editorState([
        schema.node('code_block', pandocAttributes, [schema.text('main')]),
      ]),
      pos: 1,
    });

    const { next } = runCommand({
      state,
      command: setHeadingLevel(schema)(2),
    });

    expect(next.doc.child(0).attrs).toEqual({
      level: 2,
      id: null,
      classes: [],
      attributes: [],
    });
  });

  it('works out the attributes of each selected block', () => {
    // From inside `Setup` (1 to 6) to inside `Body` (8 to 12).
    const state = withSelectionAt({
      state: editorState([headingWithAttributes('Setup'), para('Body')]),
      from: 2,
      to: 10,
    });

    const { next } = runCommand({
      state,
      command: setHeadingLevel(schema)(3),
    });

    expect(
      next.doc.eq(
        doc([
          schema.node('heading', { level: 3, ...pandocAttributes }, [
            schema.text('Setup'),
          ]),
          schema.node('heading', { level: 3 }, [schema.text('Body')]),
        ])
      )
    ).toBe(true);
  });
});

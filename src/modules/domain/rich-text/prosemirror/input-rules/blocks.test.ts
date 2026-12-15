import { inputRules } from 'prosemirror-inputrules';
import { type Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { schema } from '../schema';
import { doc, figureWithCaption, para } from '../test-utils';
import { headingRule, horizontalRuleRule } from './blocks';

const viewWith = (children: Node[]) => {
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({
      doc: doc(children),
      plugins: [
        inputRules({
          rules: [
            headingRule(schema.nodes.heading, 6),
            horizontalRuleRule(schema.nodes.horizontal_rule),
          ],
        }),
      ],
    }),
  });
  onTestFinished(() => view.destroy());

  return view;
};

// Types each character at the cursor position, as the input rules see typing.
const typeAt = ({
  view,
  pos,
  text,
}: {
  view: EditorView;
  pos: number;
  text: string;
}) => {
  [...text].forEach((character, index) => {
    const characterPos = pos + index;
    const insertCharacter = () =>
      view.state.tr.insertText(character, characterPos);
    const handled = view.someProp('handleTextInput', (handleTextInput) =>
      handleTextInput(
        view,
        characterPos,
        characterPos,
        character,
        insertCharacter
      )
    );
    if (!handled) {
      view.dispatch(insertCharacter());
    }
  });
};

describe('headingRule', () => {
  const pandocAttributes = {
    id: 'setup',
    classes: ['intro'],
    attributes: [['lang', 'en']],
  };

  it("keeps a heading's attributes when typing changes its level", () => {
    const view = viewWith([
      schema.node('heading', { level: 2, ...pandocAttributes }, [
        schema.text('Setup'),
      ]),
    ]);

    typeAt({ view, pos: 1, text: '### ' });

    const heading = view.state.doc.child(0);
    expect(heading.attrs).toEqual({ level: 3, ...pandocAttributes });
    expect(heading.textContent).toBe('Setup');
  });

  it('makes a paragraph a heading without attributes', () => {
    const view = viewWith([para('Setup')]);

    typeAt({ view, pos: 1, text: '## ' });

    expect(view.state.doc.child(0).attrs).toEqual({
      level: 2,
      id: null,
      classes: [],
      attributes: [],
    });
  });
});

describe('horizontalRuleRule', () => {
  it('makes a paragraph holding `---` a horizontal rule', () => {
    const view = viewWith([para(), para('below')]);

    typeAt({ view, pos: 1, text: '---' });

    expect(view.state.doc.child(0).type.name).toBe('horizontal_rule');
  });

  it("keeps `---` as text in a figure's caption", () => {
    const view = viewWith([
      figureWithCaption({ src: 'a.jpg', caption: '' }),
      para('below'),
    ]);

    // The empty caption's paragraph holds position 6.
    typeAt({ view, pos: 6, text: '---' });

    const figure = view.state.doc.child(0);
    expect(figure.type.name).toBe('figure');
    expect(figure.lastChild?.textContent).toBe('---');
  });
});

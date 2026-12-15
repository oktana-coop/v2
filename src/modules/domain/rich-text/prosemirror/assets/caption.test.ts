import { history, undo } from 'prosemirror-history';
import { type Node } from 'prosemirror-model';
import {
  type EditorState,
  NodeSelection,
  TextSelection,
} from 'prosemirror-state';
import { type DecorationSet } from 'prosemirror-view';

import { insertHorizontalRule } from '../horizontal-rule';
import { schema } from '../schema';
import {
  editorState,
  figureWith,
  figureWithCaption,
  image,
  para,
  runCommand,
  topLevelTypes,
  withCursorAt,
} from '../test-utils';
import {
  captionPlaceholderPlugin,
  moveToCaptionEndBeforeCursor,
  putCursorInCaption,
  removeBlankCaptionsPlugin,
  removeEmptyCaptionAtCursor,
  selectFigureFromCaptionStart,
  selectWholeFigurePlugin,
} from './caption';
import { insertFigure } from './figure';

const captionTextOf = (state: EditorState): string | null => {
  const figure = state.doc.firstChild;
  const caption = figure?.childCount === 2 ? figure.lastChild : null;
  return caption ? caption.textContent : null;
};

const selectedNode = (state: EditorState): Node | null =>
  state.selection instanceof NodeSelection ? state.selection.node : null;

describe('moveToCaptionEndBeforeCursor', () => {
  it("moves the cursor to the caption's end from the start of the next block", () => {
    // The figure spans 0–12 and its caption's text 6–9; the paragraph's content starts at 13.
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para('hi'),
      ]),
      pos: 13,
    });
    const { handled, next } = runCommand({
      state,
      command: moveToCaptionEndBeforeCursor,
    });

    expect(handled).toBe(true);
    expect(next.doc.eq(state.doc)).toBe(true);
    expect(next.selection.empty).toBe(true);
    expect(next.selection.from).toBe(9);
  });

  it('returns false when the figure has no caption', () => {
    // The figure spans 0–5, the paragraph's content starts at 6.
    const state = withCursorAt({
      state: editorState([figureWith({ src: 'a.jpg' }), para('hi')]),
      pos: 6,
    });

    expect(
      runCommand({ state, command: moveToCaptionEndBeforeCursor }).handled
    ).toBe(false);
  });

  it('returns false mid-paragraph', () => {
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para('hi'),
      ]),
      pos: 14,
    });

    expect(
      runCommand({ state, command: moveToCaptionEndBeforeCursor }).handled
    ).toBe(false);
  });
});

describe('removeEmptyCaptionAtCursor', () => {
  it('removes a caption without content and selects its figure', () => {
    // The figure spans 0–9, and its empty caption's paragraph holds position 6.
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: '' }),
        para('hi'),
      ]),
      pos: 6,
    });
    const { handled, next } = runCommand({
      state,
      command: removeEmptyCaptionAtCursor,
    });

    expect(handled).toBe(true);
    expect(captionTextOf(next)).toBeNull();
    expect(topLevelTypes(next)).toEqual(['figure', 'paragraph']);
    expect(selectedNode(next)?.type.name).toBe('figure');
  });

  it('returns false in a caption with text', () => {
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para(),
      ]),
      pos: 6,
    });

    expect(
      runCommand({ state, command: removeEmptyCaptionAtCursor }).handled
    ).toBe(false);
  });

  it('returns false in an empty paragraph outside a caption', () => {
    expect(
      runCommand({
        state: editorState([para()]),
        command: removeEmptyCaptionAtCursor,
      }).handled
    ).toBe(false);
  });
});

describe('selectFigureFromCaptionStart', () => {
  it("selects the figure from the caption's start", () => {
    // The caption's text runs from 6 to 9.
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para(),
      ]),
      pos: 6,
    });
    const { handled, next } = runCommand({
      state,
      command: selectFigureFromCaptionStart,
    });

    expect(handled).toBe(true);
    expect(next.doc.eq(state.doc)).toBe(true);
    expect(selectedNode(next)?.type.name).toBe('figure');
  });

  it('returns false inside the caption', () => {
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para(),
      ]),
      pos: 7,
    });

    expect(
      runCommand({ state, command: selectFigureFromCaptionStart }).handled
    ).toBe(false);
  });

  it('returns false at the start of a paragraph outside a caption', () => {
    expect(
      runCommand({
        state: editorState([para('hi')]),
        command: selectFigureFromCaptionStart,
      }).handled
    ).toBe(false);
  });
});

describe('putCursorInCaption', () => {
  it('adds an empty caption to a figure without one, with the cursor in it', () => {
    const state = editorState([figureWith({ src: 'a.jpg' }), para('hi')]);
    const { handled, next } = runCommand({
      state,
      command: putCursorInCaption(0),
    });

    expect(handled).toBe(true);
    expect(captionTextOf(next)).toBe('');
    expect(next.selection.empty).toBe(true);
    // The new caption's paragraph holds position 6.
    expect(next.selection.from).toBe(6);
    expect(next.doc.lastChild?.textContent).toBe('hi');
  });

  it("puts the cursor at the end of a figure's caption", () => {
    const state = editorState([
      figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
      para('hi'),
    ]);
    const { handled, next } = runCommand({
      state,
      command: putCursorInCaption(0),
    });

    expect(handled).toBe(true);
    expect(next.doc.eq(state.doc)).toBe(true);
    expect(next.selection.empty).toBe(true);
    expect(next.selection.from).toBe(9);
  });

  it('returns false when there is no figure at the position', () => {
    const state = editorState([para('hi')]);

    expect(runCommand({ state, command: putCursorInCaption(0) }).handled).toBe(
      false
    );
  });
});

describe('removeBlankCaptionsPlugin', () => {
  const withPlugin = (children: Node[]) =>
    editorState(children, [removeBlankCaptionsPlugin()]);

  it('keeps an empty caption while the cursor is in it', () => {
    const state = withCursorAt({
      state: withPlugin([
        figureWithCaption({ src: 'a.jpg', caption: '' }),
        para('hi'),
      ]),
      pos: 6,
    });
    // Typing in the paragraph below (its content starts at 10) leaves the cursor in the caption.
    const next = state.apply(state.tr.insertText('a', 10));

    expect(captionTextOf(next)).toBe('');
  });

  it('removes an empty caption once the cursor leaves it', () => {
    const state = withCursorAt({
      state: withPlugin([
        figureWithCaption({ src: 'a.jpg', caption: '' }),
        para('hi'),
      ]),
      pos: 6,
    });
    const next = withCursorAt({ state, pos: 10 });

    expect(captionTextOf(next)).toBeNull();
    expect(next.doc.lastChild?.textContent).toBe('hi');
    expect(next.selection.$from.parent.textContent).toBe('hi');
  });

  it('removes a caption of only whitespace once the cursor leaves it', () => {
    const state = withCursorAt({
      state: withPlugin([
        figureWithCaption({ src: 'a.jpg', caption: '  ' }),
        para('hi'),
      ]),
      pos: 6,
    });
    // The caption's two characters move the paragraph's content to 12.
    const next = withCursorAt({ state, pos: 12 });

    expect(captionTextOf(next)).toBeNull();
  });

  it('keeps a caption with text when the cursor leaves it', () => {
    const state = withCursorAt({
      state: withPlugin([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para('hi'),
      ]),
      pos: 6,
    });
    const next = withCursorAt({ state, pos: 13 });

    expect(captionTextOf(next)).toBe('Cap');
  });

  it('removes a caption whose text is deleted with the cursor outside it', () => {
    const state = withCursorAt({
      state: withPlugin([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para('hi'),
      ]),
      pos: 13,
    });
    const next = state.apply(state.tr.delete(6, 9));

    expect(captionTextOf(next)).toBeNull();
  });

  it('brings back a caption and its text when the removal is undone', () => {
    const state = withCursorAt({
      state: editorState(
        [figureWithCaption({ src: 'a.jpg', caption: 'Cap' }), para('hi')],
        [history(), removeBlankCaptionsPlugin()]
      ),
      pos: 9,
    });
    const emptied = state.apply(state.tr.delete(6, 9));
    // The emptied caption spans 4–8, so the paragraph's content starts at 10.
    const left = withCursorAt({ state: emptied, pos: 10 });
    expect(captionTextOf(left)).toBeNull();

    const { next } = runCommand({ state: left, command: undo });

    expect(captionTextOf(next)).toBe('Cap');
  });
});

describe('selectWholeFigurePlugin', () => {
  const withPlugin = (children: Node[]) =>
    editorState(children, [selectWholeFigurePlugin()]);

  const selectNodeAt = ({ state, pos }: { state: EditorState; pos: number }) =>
    state.apply(state.tr.setSelection(NodeSelection.create(state.doc, pos)));

  it("selects the figure when the figure's image is selected", () => {
    // The figure opens at 0, its image's holder at 1, and the image is at 2.
    const state = withPlugin([
      figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
      para(),
    ]);
    const next = selectNodeAt({ state, pos: 2 });

    expect(selectedNode(next)?.type.name).toBe('figure');
    expect(next.selection.from).toBe(0);
  });

  it("selects the figure when the image's holder is selected", () => {
    const state = withPlugin([
      figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
      para(),
    ]);
    const next = selectNodeAt({ state, pos: 1 });

    expect(selectedNode(next)?.type.name).toBe('figure');
    expect(next.selection.from).toBe(0);
  });

  it('leaves a selected image inside a paragraph as it is', () => {
    const state = withPlugin([
      schema.node('paragraph', null, [image({ src: 'a.jpg' })]),
    ]);
    const next = selectNodeAt({ state, pos: 1 });

    expect(selectedNode(next)?.type.name).toBe('image');
  });

  it('leaves a cursor in a caption as it is', () => {
    const state = withPlugin([
      figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
      para(),
    ]);
    const next = withCursorAt({ state, pos: 7 });

    expect(next.selection).toBeInstanceOf(TextSelection);
    expect(next.selection.from).toBe(7);
  });
});

describe('captionPlaceholderPlugin', () => {
  const plugin = captionPlaceholderPlugin('Write a caption…');

  const placeholderPositions = (state: EditorState): number[] => {
    const decorations = plugin.props.decorations?.call(plugin, state) as
      DecorationSet | null | undefined;

    return decorations ? decorations.find().map(({ from }) => from) : [];
  };

  it('shows in an empty caption that holds the cursor', () => {
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: '' }),
        para(),
      ]),
      pos: 6,
    });

    expect(placeholderPositions(state)).toEqual([6]);
  });

  it("doesn't show in a caption with text", () => {
    const state = withCursorAt({
      state: editorState([
        figureWithCaption({ src: 'a.jpg', caption: 'Cap' }),
        para(),
      ]),
      pos: 6,
    });

    expect(placeholderPositions(state)).toEqual([]);
  });

  it("doesn't show in an empty paragraph outside a caption", () => {
    expect(placeholderPositions(editorState([para()]))).toEqual([]);
  });
});

describe('an empty caption', () => {
  const cursorInEmptyCaption = (plugins = [removeBlankCaptionsPlugin()]) =>
    withCursorAt({
      state: editorState(
        [figureWithCaption({ src: 'a.jpg', caption: '' }), para()],
        plugins
      ),
      pos: 6,
    });

  it('goes away when a figure is inserted from it, which goes below its figure', () => {
    const { handled, next } = runCommand({
      state: cursorInEmptyCaption(),
      command: insertFigure({ src: 'b.jpg' }),
    });

    expect(handled).toBe(true);
    expect(topLevelTypes(next)).toEqual(['figure', 'figure', 'paragraph']);
    expect(captionTextOf(next)).toBeNull();
    expect(selectedNode(next)).toBe(next.doc.child(1));
    expect(next.doc.child(1).firstChild?.firstChild?.attrs.src).toBe('b.jpg');
  });

  it('goes away when a horizontal rule is inserted from it, which goes below its figure', () => {
    const { handled, next } = runCommand({
      state: cursorInEmptyCaption(),
      command: insertHorizontalRule,
    });

    expect(handled).toBe(true);
    expect(topLevelTypes(next)).toEqual([
      'figure',
      'horizontal_rule',
      'paragraph',
    ]);
    expect(captionTextOf(next)).toBeNull();
  });

  it('comes back, without the inserted figure, when the insertion is undone', () => {
    const { next: inserted } = runCommand({
      state: cursorInEmptyCaption([history(), removeBlankCaptionsPlugin()]),
      command: insertFigure({ src: 'b.jpg' }),
    });

    const { next } = runCommand({ state: inserted, command: undo });

    expect(topLevelTypes(next)).toEqual(['figure', 'paragraph']);
    expect(captionTextOf(next)).toBe('');
  });
});

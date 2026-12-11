import { Slice } from 'prosemirror-model';
import { EditorState, Plugin } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { doc, para } from '../test-utils';
import { pasteMarkdownPlugin } from './paste-plugin';

describe('pasteMarkdownPlugin', () => {
  it("runs the editor's paste transforms on the parsed Markdown", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const markdown = '## Setup';
    const parsed = doc([para('parsed')]);
    const transformed = doc([para('transformed')]);
    const view = new EditorView(document.createElement('div'), {
      state: EditorState.create({
        doc: doc([para()]),
        plugins: [
          pasteMarkdownPlugin(async () => parsed),
          new Plugin({
            props: {
              transformPasted: () => new Slice(transformed.content, 0, 0),
            },
          }),
        ],
      }),
    });
    onTestFinished(() => view.destroy());

    view.pasteText(markdown, {
      clipboardData: { getData: () => markdown },
    } as unknown as ClipboardEvent);
    await vi.runAllTimersAsync();

    expect(view.state.doc.textContent).toBe('transformed');
  });
});

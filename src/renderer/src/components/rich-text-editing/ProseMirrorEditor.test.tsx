import { fireEvent, render, within } from '@testing-library/react';
import { type Node } from 'prosemirror-model';

import {
  doc,
  figureWith,
  para,
} from '../../../../modules/domain/rich-text/prosemirror/test-utils';
import {
  ProseMirrorContext,
  type ProseMirrorContextType,
} from '../../../../modules/domain/rich-text/react/prosemirror-context';
import { ProseMirrorEditor } from './ProseMirrorEditor';

// Only what the editor calls on the context; the rest goes unused.
const context = {
  setView: () => {},
  clearViewIfCurrent: () => {},
  onViewStateChange: () => {},
} as unknown as ProseMirrorContextType;

const renderEditor = ({
  children,
  isEditable = true,
}: {
  children: Node[];
  isEditable?: boolean;
}) => {
  const { container } = render(
    <ProseMirrorContext.Provider value={context}>
      <ProseMirrorEditor
        seed={{ doc: doc(children), plugins: [] }}
        isEditable={isEditable}
      />
    </ProseMirrorContext.Provider>
  );

  return container;
};

const findFigures = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('figure'));

describe('ProseMirrorEditor', () => {
  describe('figure controls', () => {
    it("adds a caption to a figure when the figure's caption button is clicked", () => {
      const container = renderEditor({
        children: [
          figureWith({ src: 'a.jpg' }),
          figureWith({ src: 'b.jpg' }),
          para(),
        ],
      });
      const [, secondFigure] = findFigures(container);

      fireEvent.click(
        within(secondFigure).getByRole('button', { name: 'Caption' })
      );

      const [firstFigureAfter, secondFigureAfter] = findFigures(container);
      expect(firstFigureAfter.querySelector('figcaption')).toBeNull();
      expect(secondFigureAfter.querySelector('figcaption')).not.toBeNull();
    });

    it('renders no caption button when the editor is not editable', () => {
      const container = renderEditor({
        children: [figureWith({ src: 'a.jpg' }), para()],
        isEditable: false,
      });

      expect(within(container).queryByRole('button')).toBeNull();
    });
  });
});

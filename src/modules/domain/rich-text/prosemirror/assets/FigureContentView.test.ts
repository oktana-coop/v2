import { type Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { type MountControls } from '../node-view-controls';
import { registerNodeViews } from '../node-views';
import { doc, figureWith, figureWithCaption, para } from '../test-utils';
import { type FigureControlsProps } from './FigureContentView';

type MountFigureControls = MountControls<FigureControlsProps>;

// Mounts a plain button, with the given spy as what takes it out.
const mountCaptionButton = ({
  unmount = vi.fn<() => void>(),
}: { unmount?: () => void } = {}) =>
  vi.fn<MountFigureControls>(({ container, props }) => {
    const button = document.createElement('button');
    button.addEventListener('click', props.onCaptionClick);
    container.appendChild(button);

    return { update: vi.fn(), unmount };
  });

const viewWith = ({
  children,
  mountFigureControls = mountCaptionButton(),
  isEditable = true,
}: {
  children: Node[];
  mountFigureControls?: MountFigureControls;
  isEditable?: boolean;
}) => {
  const view = new EditorView(document.createElement('div'), {
    state: EditorState.create({ doc: doc(children) }),
    nodeViews: registerNodeViews({ mountFigureControls }),
    editable: () => isEditable,
  });
  onTestFinished(() => view.destroy());

  return view;
};

const findCaptionButton = (view: EditorView) =>
  view.dom.querySelector<HTMLButtonElement>('figure button');

describe('FigureContentView', () => {
  it("renders the figure's image in its content holder", () => {
    const view = viewWith({ children: [figureWith({ src: 'a.jpg' }), para()] });

    expect(
      view.dom.querySelector('figure [data-figure-content] img')
    ).not.toBeNull();
  });

  it('adds a caption with the cursor in it when the caption control is clicked', () => {
    const view = viewWith({ children: [figureWith({ src: 'a.jpg' }), para()] });

    findCaptionButton(view)?.click();

    const figure = view.state.doc.firstChild;
    expect(figure?.lastChild?.type.name).toBe('caption');
    expect(view.dom.querySelector('figure figcaption')).not.toBeNull();
    // The figure opens at 0, and its new caption's paragraph holds position 6.
    expect(view.state.selection.from).toBe(6);
  });

  it("puts the cursor at the end of the figure's caption when the caption control is clicked", () => {
    const view = viewWith({
      children: [figureWithCaption({ src: 'a.jpg', caption: 'Cap' }), para()],
    });
    const docBefore = view.state.doc;

    findCaptionButton(view)?.click();

    expect(view.state.doc.eq(docBefore)).toBe(true);
    // The caption's text runs from 6 to 9.
    expect(view.state.selection.from).toBe(9);
  });

  it('prevents the default of a mouse down on the controls', () => {
    const view = viewWith({ children: [figureWith({ src: 'a.jpg' }), para()] });
    const mouseDown = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });

    findCaptionButton(view)?.dispatchEvent(mouseDown);

    expect(mouseDown.defaultPrevented).toBe(true);
  });

  it('takes the controls out when the view is destroyed', () => {
    const unmount = vi.fn<() => void>();
    const view = viewWith({
      children: [figureWith({ src: 'a.jpg' }), para()],
      mountFigureControls: mountCaptionButton({ unmount }),
    });

    view.destroy();

    expect(unmount).toHaveBeenCalledOnce();
  });

  it('mounts no controls in a view that is not editable', () => {
    const mountFigureControls = mountCaptionButton();
    const view = viewWith({
      children: [figureWith({ src: 'a.jpg' }), para()],
      mountFigureControls,
      isEditable: false,
    });

    expect(mountFigureControls).not.toHaveBeenCalled();
    expect(findCaptionButton(view)).toBeNull();
  });
});

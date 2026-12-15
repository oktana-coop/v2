import { Node as PMNode } from 'prosemirror-model';
import {
  EditorView,
  type NodeView,
  type ViewMutationRecord,
} from 'prosemirror-view';

import {
  type MountControls,
  type MountedControls,
} from '../node-view-controls';
import { putCursorInCaption } from './caption';

export type FigureControlsProps = {
  onCaptionClick: () => void;
};

const createControlsContainer = () => {
  const controls = document.createElement('div');
  controls.contentEditable = 'false';
  // Shown while the figure (the `figure` group) is hovered or selected.
  controls.className =
    'absolute top-2 right-2 z-10 opacity-0 group-hover/figure:opacity-100 group-[.ProseMirror-selectednode]/figure:opacity-100 focus-within:opacity-100 transition-opacity duration-200';

  return controls;
};

export class FigureContentView implements NodeView {
  node: PMNode;
  view: EditorView;
  getPos: () => number | undefined;

  dom: HTMLElement;
  contentDOM: HTMLElement;

  private controls: HTMLElement | null = null;
  private mountedControls: MountedControls<FigureControlsProps> | null = null;

  constructor(
    node: PMNode,
    view: EditorView,
    getPos: () => number | undefined,
    mountControls?: MountControls<FigureControlsProps>
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;

    this.dom = document.createElement('div');
    // As wide as the image, so that the controls sit on the image's corner.
    this.dom.className = 'relative w-fit max-w-full';

    this.contentDOM = document.createElement('div');
    this.contentDOM.setAttribute('data-figure-content', 'true');
    this.dom.appendChild(this.contentDOM);

    if (view.editable && mountControls) {
      this.controls = createControlsContainer();
      this.dom.appendChild(this.controls);
      // Room for the controls on an image smaller than them.
      this.dom.classList.add('min-w-9', 'min-h-9');

      this.controls.addEventListener('mousedown', this.keepEditorFocus);
      this.mountedControls = mountControls({
        container: this.controls,
        props: { onCaptionClick: this.handleCaptionClick },
      });
    }
  }

  keepEditorFocus = (ev: Event) => {
    ev.preventDefault();
  };

  handleCaptionClick = () => {
    const pos = this.getPos();
    if (pos === undefined || !this.view.editable) return;

    // The figure opens one token before its content.
    const figurePos = pos - 1;
    putCursorInCaption(figurePos)(this.view.state, this.view.dispatch);
    this.view.focus();
  };

  stopEvent(ev: Event) {
    // ProseMirror shouldn't handle events on the figure controls.
    return this.controls?.contains(ev.target as Node) ?? false;
  }

  ignoreMutation(mutation: ViewMutationRecord) {
    // DOM changes in the figure controls aren't edits to the document.
    return this.controls?.contains(mutation.target) ?? false;
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    return true;
  }

  destroy() {
    this.controls?.removeEventListener('mousedown', this.keepEditorFocus);
    this.mountedControls?.unmount();
  }
}

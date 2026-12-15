import { Node as PMNode } from 'prosemirror-model';
import { EditorView, type NodeView } from 'prosemirror-view';

import { figure as figureClasses } from '../../../../../renderer/src/components/rich-text-editing/blocks';

export class FigureView implements NodeView {
  node: PMNode;
  view: EditorView;
  getPos: () => number | undefined;

  dom: HTMLElement;
  contentDOM: HTMLElement;

  constructor(
    node: PMNode,
    view: EditorView,
    getPos: () => number | undefined
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;

    this.dom = document.createElement('figure');
    // `group/figure` lets the figure controls (e.g. the caption icon button)
    // show while the figure is hovered or selected.
    this.dom.className = `${figureClasses} group/figure`;
    // Render the figure's children (image, caption) directly into <figure>; no wrapper needed.
    this.contentDOM = this.dom;
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    return true;
  }
}

import { type NodeViewConstructor } from 'prosemirror-view';

import {
  FigureContentView,
  type FigureControlsProps,
  FigureView,
  ImageView,
} from './assets';
import { CodeBlockView } from './code-blocks';
import { type MountControls } from './node-view-controls';

export const registerNodeViews = ({
  mountFigureControls,
}: {
  mountFigureControls?: MountControls<FigureControlsProps>;
} = {}): {
  [node: string]: NodeViewConstructor;
} => ({
  code_block: (node, view, getPos) => new CodeBlockView(node, view, getPos),
  figure: (node, view, getPos) => new FigureView(node, view, getPos),
  figure_content: (node, view, getPos) =>
    new FigureContentView(node, view, getPos, mountFigureControls),
  image: (node, view, getPos) => new ImageView(node, view, getPos),
});

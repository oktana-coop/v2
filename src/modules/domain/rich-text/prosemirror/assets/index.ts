export {
  captionPlaceholderPlugin,
  moveToCaptionEndBeforeCursor,
  removeBlankCaptionsPlugin,
  removeEmptyCaptionAtCursor,
  selectFigureFromCaptionStart,
  selectWholeFigurePlugin,
} from './caption';
export {
  canInsertFigure,
  type FigureAssetPicker,
  insertFigure,
  type InsertFigureArgs,
  moveToParagraphAfterSelectedFigure,
  pickAndInsertFigure,
  removeEmptyBlockAfterFigure,
  removeEmptyBlockBeforeFigure,
  removeEmptyFiguresPlugin,
  selectFigureAfterCursor,
  selectFigureBeforeCursor,
} from './figure';
export {
  FigureContentView,
  type FigureControlsProps,
} from './FigureContentView';
export { FigureView } from './FigureView';
export { ImageView, type ResolveAssetSrc } from './ImageView';
export { assetsPlugin, assetsPluginKey } from './plugin';

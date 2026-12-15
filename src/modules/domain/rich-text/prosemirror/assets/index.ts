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
  deleteFigureAfterCursor,
  deleteFigureBeforeCursor,
  type FigureAssetPicker,
  insertFigure,
  type InsertFigureArgs,
  moveToParagraphAfterSelectedFigure,
  pickAndInsertFigure,
  removeEmptyFiguresPlugin,
} from './figure';
export {
  FigureContentView,
  type FigureControlsProps,
} from './FigureContentView';
export { FigureView } from './FigureView';
export { ImageView, type ResolveAssetSrc } from './ImageView';
export { assetsPlugin, assetsPluginKey } from './plugin';

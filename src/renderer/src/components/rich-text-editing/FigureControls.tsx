import { type prosemirror } from '../../../../modules/domain/rich-text';
import { IconButton } from '../actions/IconButton';
import { CaptionIcon } from '../icons';

export const FigureControls = ({
  onCaptionClick,
}: prosemirror.FigureControlsProps) => (
  <div className="flex rounded-md bg-neutral-900/85 p-0.5 text-white outline outline-1 -outline-offset-1 outline-white/10 hover:bg-neutral-900">
    <IconButton
      icon={<CaptionIcon size={20} />}
      color="inherit"
      tooltip="Caption"
      onClick={onCaptionClick}
    />
  </div>
);

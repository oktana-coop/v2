// Renders a node view's controls in the container.
export type MountControls<Props> = (args: {
  container: HTMLElement;
  props: Props;
}) => MountedControls<Props>;

export type MountedControls<Props> = {
  update: (props: Props) => void;
  unmount: () => void;
};

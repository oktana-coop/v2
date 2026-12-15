import { act, render } from '@testing-library/react';
import { useEffect } from 'react';

import { type prosemirror } from '../../../../modules/domain/rich-text';
import { useNodeViewControls } from './use-node-view-controls';

type LabelProps = { text: string };

const Label = ({ text }: LabelProps) => <span>{text}</span>;

type MountLabel = prosemirror.MountControls<LabelProps>;

// Renders the hook's portals, and returns its `mount` with the state updates
// it makes wrapped in `act`.
const renderLabelControls = (): MountLabel => {
  const hook: { mount: MountLabel | null } = { mount: null };

  const Host = () => {
    const { mount, portals } = useNodeViewControls(Label);
    useEffect(() => {
      hook.mount = mount;
    }, [mount]);

    return portals;
  };

  render(<Host />);

  return (args) => {
    let mounted: prosemirror.MountedControls<LabelProps> | null = null;
    act(() => {
      mounted = hook.mount!(args);
    });

    return {
      update: (props) => act(() => mounted!.update(props)),
      unmount: () => act(() => mounted!.unmount()),
    };
  };
};

const containerInDocument = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  onTestFinished(() => container.remove());

  return container;
};

describe('useNodeViewControls', () => {
  it('renders the controls in the container they are mounted with', () => {
    const firstContainer = containerInDocument();
    const secondContainer = containerInDocument();
    const mount = renderLabelControls();

    mount({ container: firstContainer, props: { text: 'first' } });
    mount({ container: secondContainer, props: { text: 'second' } });

    expect(firstContainer.textContent).toBe('first');
    expect(secondContainer.textContent).toBe('second');
  });

  it('renders the controls with the props they are updated with', () => {
    const firstContainer = containerInDocument();
    const secondContainer = containerInDocument();
    const mount = renderLabelControls();

    const first = mount({ container: firstContainer, props: { text: 'a' } });
    mount({ container: secondContainer, props: { text: 'b' } });
    first.update({ text: 'changed' });

    expect(firstContainer.textContent).toBe('changed');
    expect(secondContainer.textContent).toBe('b');
  });

  it('takes the controls out of their container when they are unmounted', () => {
    const firstContainer = containerInDocument();
    const secondContainer = containerInDocument();
    const mount = renderLabelControls();

    const first = mount({ container: firstContainer, props: { text: 'a' } });
    mount({ container: secondContainer, props: { text: 'b' } });
    first.unmount();

    expect(firstContainer.textContent).toBe('');
    expect(secondContainer.textContent).toBe('b');
  });
});

import {
  type ComponentType,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { type prosemirror } from '../../../../modules/domain/rich-text';

type Mounted<Props> = {
  id: number;
  container: HTMLElement;
  props: Props;
};

export const useNodeViewControls = <Props extends object>(
  Controls: ComponentType<Props>
): {
  mount: prosemirror.MountControls<Props>;
  portals: ReactNode;
} => {
  const [mounted, setMounted] = useState<Mounted<Props>[]>([]);
  const nextId = useRef(0);

  const mount = useCallback<prosemirror.MountControls<Props>>(
    ({ container, props }) => {
      const id = nextId.current;
      nextId.current = id + 1;

      setMounted((current) => [...current, { id, container, props }]);

      return {
        update: (updatedProps) =>
          setMounted((current) =>
            current.map((controls) =>
              controls.id === id
                ? { ...controls, props: updatedProps }
                : controls
            )
          ),
        unmount: () =>
          setMounted((current) =>
            current.filter((controls) => controls.id !== id)
          ),
      };
    },
    []
  );

  const portals = mounted.map(({ id, container, props }) =>
    createPortal(<Controls {...props} />, container, id)
  );

  return { mount, portals };
};

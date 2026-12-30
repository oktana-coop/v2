import { act, fireEvent, render, screen } from '@testing-library/react';

import { type ShareId } from '../../../../../../modules/domain/collaboration';
import { useFakeTimersInTest } from '../../../../../../utils/test-utils';
import { ShareDocumentDialog } from './ShareDocumentDialog';

const helloShareId: ShareId = 'automerge:hello';
const worldShareId: ShareId = 'automerge:world';

const renderDialog = ({ shareId }: { shareId: ShareId }) => {
  const dialog = (shownShareId: ShareId) => (
    <ShareDocumentDialog
      isOpen
      shareId={shownShareId}
      onShare={vi.fn()}
      onStopSharing={vi.fn()}
      onCancel={vi.fn()}
    />
  );
  const { rerender } = render(dialog(shareId));

  return {
    showShareId: (nextShareId: ShareId) => rerender(dialog(nextShareId)),
  };
};

const getCopyButton = () => {
  const buttons = screen.getAllByRole('button');

  // The dialog's primary button comes last.
  return buttons[buttons.length - 1];
};

const copyShownShareId = async () => {
  fireEvent.click(getCopyButton());

  // Lets the write to the clipboard finish.
  await act(async () => {});
};

describe('ShareDocumentDialog', () => {
  beforeEach(() => {
    // jsdom has no clipboard.
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn<Clipboard['writeText']>().mockResolvedValue(),
      },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
    vi.restoreAllMocks();
  });

  it('reads as copied only for the share ID that was copied', async () => {
    const { showShareId } = renderDialog({ shareId: helloShareId });
    const labelBeforeCopying = getCopyButton().textContent;

    await copyShownShareId();
    const labelAfterCopying = getCopyButton().textContent;
    showShareId(worldShareId);

    expect(labelAfterCopying).not.toBe(labelBeforeCopying);
    expect(getCopyButton().textContent).toBe(labelBeforeCopying);
  });

  it('still reads as copied when the time of an earlier copy runs out', async () => {
    useFakeTimersInTest();
    // jsdom has no animations, and Headless UI warns when it falls back to
    // its own stand-in for them.
    vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([]);
    const { showShareId } = renderDialog({ shareId: helloShareId });
    const labelBeforeCopying = getCopyButton().textContent;

    await copyShownShareId();
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    showShareId(worldShareId);
    await copyShownShareId();
    await act(() => vi.advanceTimersByTimeAsync(1_000));

    expect(getCopyButton().textContent).not.toBe(labelBeforeCopying);
  });
});

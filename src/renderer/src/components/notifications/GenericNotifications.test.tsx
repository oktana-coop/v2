import { fireEvent, render, screen } from '@testing-library/react';

import {
  createErrorNotification,
  createInfoNotification,
  type Notification,
  type NotificationAction,
  NotificationsContext,
} from '../../../../modules/infrastructure/notifications/browser';
import { GenericNotifications } from './GenericNotifications';

const renderNotification = (notification: Notification) =>
  render(
    <NotificationsContext.Provider
      value={{
        notifications: { [notification.id]: notification },
        dispatchNotification: vi.fn(),
        dismissNotification: vi.fn(),
      }}
    >
      <GenericNotifications />
    </NotificationsContext.Provider>
  );

const renderErrorNotification = (actions: NotificationAction[]) =>
  renderNotification(
    createErrorNotification({
      title: 'Push Error',
      message: "The app isn't installed on the project's repository.",
      actions,
    })
  );

describe('GenericNotifications', () => {
  it("runs an error notification's action", () => {
    const openInstallPage = vi.fn();
    renderErrorNotification([
      { label: 'Open install page', run: openInstallPage },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Open install page' }));

    expect(openInstallPage).toHaveBeenCalledOnce();
  });

  it('runs only the second action when it is clicked', () => {
    const openInstallPage = vi.fn();
    const openRepository = vi.fn();
    renderErrorNotification([
      { label: 'Open install page', run: openInstallPage },
      { label: 'Open repository', run: openRepository },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Open repository' }));

    expect(openRepository).toHaveBeenCalledOnce();
    expect(openInstallPage).not.toHaveBeenCalled();
  });

  it("runs an info notification's action", () => {
    const openInstallPage = vi.fn();
    renderNotification(
      createInfoNotification({
        title: 'Read-only Repository',
        message: "The app isn't installed on this repository.",
        actions: [{ label: 'Open install page', run: openInstallPage }],
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open install page' }));

    expect(openInstallPage).toHaveBeenCalledOnce();
  });
});

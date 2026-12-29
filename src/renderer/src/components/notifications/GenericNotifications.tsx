import { useContext } from 'react';

import {
  isErrorNotification,
  isSuccessNotification,
  type Notification,
  NotificationsContext,
  type NotificationType,
  notificationTypes,
} from '../../../../modules/infrastructure/notifications/browser';
import { CheckIcon, ErrorIcon, InfoIcon } from '../icons';
import { type IconProps } from '../icons/types';
import { NotificationWithActions } from './NotificationWithActions';
import { SimpleNotification } from './SimpleNotification';

const notificationTestIds: Record<NotificationType, string> = {
  [notificationTypes.INFO_NOTIFICATION]: 'info-notification',
  [notificationTypes.SUCCESS_NOTIFICATION]: 'success-notification',
  [notificationTypes.ERROR_NOTIFICATION]: 'error-notification',
};

type NotificationAppearance = {
  icon: React.ComponentType<IconProps>;
  iconClasses?: string;
};

const getNotificationAppearance = (
  notification: Notification
): NotificationAppearance => {
  if (isErrorNotification(notification)) {
    return { icon: ErrorIcon, iconClasses: 'text-red-400' };
  }

  if (isSuccessNotification(notification)) {
    return { icon: CheckIcon, iconClasses: 'text-green-400' };
  }

  return { icon: InfoIcon };
};

const GenericNotification = ({
  notification,
  onClose,
}: {
  notification: Notification;
  onClose: () => void;
}) => {
  const [mainAction, secondaryAction] = notification.actions;

  const props = {
    show: true,
    onClose,
    title: notification.title,
    message: notification.message,
    testId: notificationTestIds[notification.type],
    ...getNotificationAppearance(notification),
  };

  return mainAction ? (
    <NotificationWithActions
      {...props}
      mainActionLabel={mainAction.label}
      onMainActionClick={mainAction.run}
      secondaryActionLabel={secondaryAction?.label}
      onSecondaryActionClick={secondaryAction?.run}
    />
  ) : (
    <SimpleNotification {...props} />
  );
};

export const GenericNotifications = () => {
  const { notifications, dismissNotification } =
    useContext(NotificationsContext);

  const handleDismissNotification = (id: string) => () => {
    dismissNotification(id);
  };

  return Object.values(notifications).map((notification) => (
    <GenericNotification
      key={notification.id}
      notification={notification}
      onClose={handleDismissNotification(notification.id)}
    />
  ));
};

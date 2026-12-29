import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';

import { notificationTypes } from './notification-types';

const notificationActionSchema = z.object({
  label: z.string().min(1).max(64),
  run: z.custom<() => void>((value) => typeof value === 'function'),
});

export type NotificationAction = z.infer<typeof notificationActionSchema>;

const baseNotificationSchema = z.object({
  id: z.uuidv4(),
  title: z.string().min(1).max(64),
  message: z.string().min(1).max(255),
  actions: z.array(notificationActionSchema).max(2),
});

type BaseNotification = z.infer<typeof baseNotificationSchema>;

const infoNotificationSchema = baseNotificationSchema
  .extend({
    type: z.literal(notificationTypes.INFO_NOTIFICATION),
  })
  .brand('InfoNotification');

export type InfoNotification = z.infer<typeof infoNotificationSchema>;

const successNotificationSchema = baseNotificationSchema
  .extend({
    type: z.literal(notificationTypes.SUCCESS_NOTIFICATION),
  })
  .brand('SuccessNotification');

export type SuccessNotification = z.infer<typeof successNotificationSchema>;

const errorNotificationSchema = baseNotificationSchema
  .extend({
    type: z.literal(notificationTypes.ERROR_NOTIFICATION),
  })
  .brand('ErrorNotification');

export type ErrorNotification = z.infer<typeof errorNotificationSchema>;

export const notificationSchema = z.union([
  infoNotificationSchema,
  successNotificationSchema,
  errorNotificationSchema,
]);

export type Notification = z.infer<typeof notificationSchema>;

type CreateNotificationArgs = {
  title: BaseNotification['title'];
  message: BaseNotification['message'];
  actions?: BaseNotification['actions'];
};

export const createInfoNotification = ({
  title,
  message,
  actions = [],
}: CreateNotificationArgs) =>
  notificationSchema.parse({
    id: uuidv4(),
    type: notificationTypes.INFO_NOTIFICATION,
    title,
    message,
    actions,
  });

export const createSuccessNotification = ({
  title,
  message,
  actions = [],
}: CreateNotificationArgs) =>
  notificationSchema.parse({
    id: uuidv4(),
    type: notificationTypes.SUCCESS_NOTIFICATION,
    title,
    message,
    actions,
  });

export const createErrorNotification = ({
  title,
  message,
  actions = [],
}: CreateNotificationArgs) =>
  notificationSchema.parse({
    id: uuidv4(),
    type: notificationTypes.ERROR_NOTIFICATION,
    title,
    message,
    actions,
  });

export const isInfoNotification = (
  notification: Notification
): notification is InfoNotification =>
  notification.type === notificationTypes.INFO_NOTIFICATION;

export const isSuccessNotification = (
  notification: Notification
): notification is SuccessNotification =>
  notification.type === notificationTypes.SUCCESS_NOTIFICATION;

export const isErrorNotification = (
  notification: Notification
): notification is ErrorNotification =>
  notification.type === notificationTypes.ERROR_NOTIFICATION;

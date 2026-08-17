// Asikko Pulse — public notification API surface.

export type {
  NotificationChannel,
  NotificationType,
  NotificationPayload,
  DispatchInput,
  NotificationTypeMeta,
} from './types';
export { NOTIFICATION_TYPE_META } from './types';

export { dispatchNotification, dispatchBulk } from './dispatch';
export { sendViaEmail } from './channels/email';
export { sendViaInApp } from './channels/inApp';
export { sendViaPush, isQuietHours } from './channels/push';
export {
  organizerUpdateEmail,
  newEventEmail,
  recommendationDigestEmail,
} from './templates';

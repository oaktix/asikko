// Asikko Pulse — public notification API surface.

export type {
  NotificationChannel,
  NotificationType,
  NotificationPayload,
  DispatchInput,
} from './types';

export { dispatchNotification, dispatchBulk } from './dispatch';
export { sendViaEmail } from './channels/email';
export { sendViaInApp } from './channels/inApp';
export {
  organizerUpdateEmail,
  newEventEmail,
  recommendationDigestEmail,
} from './templates';

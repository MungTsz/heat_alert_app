// src/services/notificationService.ts
import notifee, { AndroidImportance, AndroidStyle } from '@notifee/react-native';
import { AlertMessage } from '../types/alerts';

// The existing channel id is kept so users' per-channel system settings
// carry over; createChannel updates its name. Urgent alerts get their own
// channel so people can keep those loud even if they quieten the rest.
const CHANNELS = {
  normal: { id: 'heat-alerts', name: 'Heat & air quality alerts' },
  urgent: { id: 'urgent-alerts', name: 'Urgent heat & air quality alerts' },
};

// Key in a notification's data payload holding the AlertMessageRecord id.
export const ALERT_MESSAGE_ID_KEY = 'alertMessageId';
// Key holding the person (pid) an exposure warning opens on.
export const EXPOSURE_PID_KEY = 'exposurePid';

let setupDone = false;

export const ensureNotificationSetup = async () => {
  if (setupDone) return;
  await notifee.requestPermission();
  await notifee.createChannel({
    id: CHANNELS.normal.id,
    name: CHANNELS.normal.name,
    importance: AndroidImportance.HIGH,
  });
  await notifee.createChannel({
    id: CHANNELS.urgent.id,
    name: CHANNELS.urgent.name,
    importance: AndroidImportance.HIGH,
    vibration: true,
  });
  setupDone = true;
};

// The evening exposure warning (exposureWarningService): normal channel,
// never urgent — it compares with the person's own usual and with days in
// a row, not a level that needs acting on this minute. A tap opens the
// Exposure tab on the person it is about.
export const displayExposureWarning = async (message: {
  title: string;
  body: string;
  pid: string;
}): Promise<void> => {
  await notifee.displayNotification({
    title: message.title,
    body: message.body,
    data: { [EXPOSURE_PID_KEY]: message.pid },
    android: {
      channelId: CHANNELS.normal.id,
      pressAction: { id: 'default' },
      style: { type: AndroidStyle.BIGTEXT, text: message.body },
    },
  });
};

// Shows one message. De-duplication and timing are decided upstream by the
// event machine and delivery rules — this layer only displays.
export const displayAlertMessage = async (message: AlertMessage): Promise<void> => {
  await notifee.displayNotification({
    title: message.title,
    body: message.body,
    // Read back on tap to open this message's detail sheet.
    data: { [ALERT_MESSAGE_ID_KEY]: message.id },
    android: {
      channelId: message.urgent ? CHANNELS.urgent.id : CHANNELS.normal.id,
      pressAction: { id: 'default' },
      // Long merged bodies stay readable when expanded.
      style: { type: AndroidStyle.BIGTEXT, text: message.body },
    },
  });
};

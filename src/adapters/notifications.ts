import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function setupAndroidChannel(
  channelId = 'events',
  name = 'Wedding Events'
): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(channelId, {
    name,
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  configureNotificationHandler();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export interface ScheduleLocalNotificationOptions {
  title: string;
  body: string;
  triggerAt: number;
  data?: Record<string, unknown>;
  channelId?: string;
}

export async function scheduleLocalNotification(
  opts: ScheduleLocalNotificationOptions
): Promise<string | null> {
  const now = Date.now();
  if (opts.triggerAt <= now) {
    return null;
  }

  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  const channelId = opts.channelId ?? 'events';
  await setupAndroidChannel(channelId);

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: opts.title,
      body: opts.body,
      data: opts.data ?? {},
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(opts.triggerAt),
      ...(Platform.OS === 'android' ? { channelId } : {}),
    },
  });

  return id;
}

export async function cancelNotification(notificationId: string): Promise<void> {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignore if already fired or cancelled
  }
}

export async function cancelAllNotifications(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore errors
  }
}

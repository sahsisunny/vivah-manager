import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import * as SMS from 'expo-sms';

export type ComposerSmsResult = 'sent' | 'cancelled' | 'unknown' | 'unavailable';

export interface DirectSmsResult {
  ok: boolean;
  error?: string;
}

interface NativeDirectSmsModule {
  hasTelephonyHardware?: () => Promise<boolean>;
  sendDirectSms?: (phone: string, body: string) => Promise<boolean>;
}

function getNativeDirectSmsModule(): NativeDirectSmsModule | null {
  const mod = (NativeModules as Record<string, unknown>).DirectSmsModule as
    | NativeDirectSmsModule
    | undefined;
  if (mod && typeof mod.sendDirectSms === 'function') {
    return mod;
  }
  return null;
}

export function isDirectSmsSupported(): boolean {
  return Platform.OS === 'android' && getNativeDirectSmsModule() !== null;
}

export async function requestSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.SEND_SMS,
      {
        title: 'SMS Permission',
        message: 'Vivah Manager needs SMS permission to send wedding invitations from your SIM card.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function isSmsAvailable(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      const mod = getNativeDirectSmsModule();
      if (mod?.hasTelephonyHardware) {
        const hasHardware = await mod.hasTelephonyHardware();
        if (!hasHardware) return false;
      }
    }
    return await SMS.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function sendViaComposer(
  phones: string[],
  body: string
): Promise<ComposerSmsResult> {
  if (phones.length === 0) return 'unavailable';
  const available = await isSmsAvailable();
  if (available) {
    try {
      const { result } = await SMS.sendSMSAsync(phones, body);
      return result;
    } catch {
      // Fall through to Linking sms: URI
    }
  }

  try {
    const sep = Platform.OS === 'ios' ? '&' : '?';
    const recipients = phones.join(',');
    const url = `sms:${recipients}${sep}body=${encodeURIComponent(body)}`;
    const canOpen = await Linking.canOpenURL(url);
    if (!canOpen) return 'unavailable';
    await Linking.openURL(url);
    return 'unknown';
  } catch {
    return 'unavailable';
  }
}

/**
 * Attempts to send an SMS directly from the local SIM card without opening the composer UI.
 * Works on Android dev/release builds with DirectSmsModule linked.
 */
export async function sendDirectSms(
  phone: string,
  body: string
): Promise<DirectSmsResult> {
  const nativeMod = getNativeDirectSmsModule();
  if (!nativeMod || !nativeMod.sendDirectSms) {
    return {
      ok: false,
      error: 'Direct SIM SMS requires an Android dev/release build; use SIM SMS Composer in Expo Go',
    };
  }

  try {
    const sent = await nativeMod.sendDirectSms(phone, body);
    return sent
      ? { ok: true }
      : { ok: false, error: 'Direct SIM SMS failed to send' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown direct SMS error',
    };
  }
}

import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';

const PIN_KEY = 'vivah_app_pin_hash';

/**
 * Pure-JS salted multi-lane FNV-1a hash (128-bit hex output).
 * Zero native crypto dependencies, suitable for local PIN verification.
 */
function hashWithSalt(salt: string, pin: string): string {
  const input = `${salt}:${pin}:vivah_v1`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x243f6a88;
  let h4 = 0xb7e15162;

  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i) ^ (round & 0xff);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + 31), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (c + 67), 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 ^ (c + 97), 0x27d4eb2f) >>> 0;
    }
  }

  return [h1, h2, h3, h4]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

function generateSalt(): string {
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

export async function hasPin(): Promise<boolean> {
  const stored = await SecureStore.getItemAsync(PIN_KEY);
  return typeof stored === 'string' && stored.includes(':');
}

export async function setPin(pin: string): Promise<void> {
  const trimmed = pin.trim();
  if (trimmed.length < 4) {
    throw new Error('PIN must be at least 4 digits');
  }
  const salt = generateSalt();
  const digest = hashWithSalt(salt, trimmed);
  await SecureStore.setItemAsync(PIN_KEY, `${salt}:${digest}`);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = await SecureStore.getItemAsync(PIN_KEY);
  if (!stored || !stored.includes(':')) return false;
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = hashWithSalt(salt, pin.trim());
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

export async function clearPin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY);
}

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    return await LocalAuthentication.isEnrolledAsync();
  } catch {
    return false;
  }
}

export async function authenticateBiometric(
  promptMessage = 'Unlock Vivah Manager'
): Promise<boolean> {
  try {
    const available = await isBiometricAvailable();
    if (!available) return false;
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
    });
    return res.success;
  } catch {
    return false;
  }
}

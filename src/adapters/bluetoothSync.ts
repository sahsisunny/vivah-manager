import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export interface PairedBluetoothDevice {
  name: string;
  address: string;
}

interface NativeBluetoothSyncModule {
  hasBluetoothHardware?: () => Promise<boolean>;
  isBluetoothEnabled?: () => Promise<boolean>;
  getPairedDevices?: () => Promise<PairedBluetoothDevice[]>;
  listenForSync?: () => Promise<string>;
  stopListening?: () => Promise<boolean>;
  sendSyncPayload?: (address: string, payload: string) => Promise<boolean>;
}

function getBtModule(): NativeBluetoothSyncModule | null {
  const mod = (NativeModules as Record<string, unknown>).BluetoothSyncModule as
    | NativeBluetoothSyncModule
    | undefined;
  if (mod && typeof mod.getPairedDevices === 'function') {
    return mod;
  }
  return null;
}

export function isDirectBluetoothSupported(): boolean {
  return Platform.OS === 'android' && getBtModule() !== null;
}

export async function requestBluetoothPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (Platform.Version >= 31) {
      const res = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      ]);
      return (
        res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] ===
        PermissionsAndroid.RESULTS.GRANTED
      );
    }
    return true;
  } catch {
    return false;
  }
}

export async function hasBluetoothHardware(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const mod = getBtModule();
  if (!mod?.hasBluetoothHardware) return false;
  try {
    return await mod.hasBluetoothHardware();
  } catch {
    return false;
  }
}

export async function isBluetoothEnabled(): Promise<boolean> {
  const mod = getBtModule();
  if (!mod?.isBluetoothEnabled) return false;
  try {
    return await mod.isBluetoothEnabled();
  } catch {
    return false;
  }
}

export async function getPairedBluetoothDevices(): Promise<PairedBluetoothDevice[]> {
  const mod = getBtModule();
  if (!mod?.getPairedDevices) {
    throw new Error('Bluetooth Sync native module requires an Android dev/release build.');
  }
  return mod.getPairedDevices();
}

export async function listenForBluetoothSync(): Promise<string> {
  const mod = getBtModule();
  if (!mod?.listenForSync) {
    throw new Error('Bluetooth Sync native module requires an Android dev/release build.');
  }
  return mod.listenForSync();
}

export async function stopBluetoothListening(): Promise<void> {
  const mod = getBtModule();
  if (mod?.stopListening) {
    await mod.stopListening().catch(() => {});
  }
}

export async function sendBluetoothSyncPayload(
  address: string,
  payload: string
): Promise<boolean> {
  const mod = getBtModule();
  if (!mod?.sendSyncPayload) {
    throw new Error('Bluetooth Sync native module requires an Android dev/release build.');
  }
  return mod.sendSyncPayload(address, payload);
}


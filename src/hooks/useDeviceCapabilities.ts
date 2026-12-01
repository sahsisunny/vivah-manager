import { useEffect, useState } from 'react';
import { isSmsAvailable } from '@/adapters/sms';
import { hasBluetoothHardware } from '@/adapters/bluetoothSync';

export interface DeviceCapabilities {
  smsAvailable: boolean;
  bluetoothAvailable: boolean;
  loading: boolean;
}

let cachedCapabilities: { smsAvailable: boolean; bluetoothAvailable: boolean } | null = null;

/**
 * Detects whether the current device has SMS/telephony and Bluetooth hardware.
 * Caches the result for the session so tabs and screens render without flicker.
 */
export function useDeviceCapabilities(): DeviceCapabilities {
  const [caps, setCaps] = useState<DeviceCapabilities>(
    cachedCapabilities
      ? { ...cachedCapabilities, loading: false }
      : { smsAvailable: false, bluetoothAvailable: false, loading: true }
  );

  useEffect(() => {
    if (cachedCapabilities) return;
    let mounted = true;
    (async () => {
      const [smsAvailable, bluetoothAvailable] = await Promise.all([
        isSmsAvailable(),
        hasBluetoothHardware(),
      ]);
      cachedCapabilities = { smsAvailable, bluetoothAvailable };
      if (mounted) {
        setCaps({ smsAvailable, bluetoothAvailable, loading: false });
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return caps;
}

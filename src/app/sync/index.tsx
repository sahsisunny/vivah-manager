import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Layout, Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  getPairedBluetoothDevices,
  isBluetoothEnabled,
  isDirectBluetoothSupported,
  listenForBluetoothSync,
  PairedBluetoothDevice,
  requestBluetoothPermissions,
  sendBluetoothSyncPayload,
  stopBluetoothListening,
} from '@/adapters/bluetoothSync';
import { buildSyncPayloadJson, mergeSyncPayloadJson } from '@/services/syncService';
import { getWedding } from '@/repositories/weddingRepo';

type SyncTab = 'send' | 'receive';

export default function BluetoothSyncScreen() {
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const activeWedding = useAppStore((s) => s.activeWedding);
  const setActiveWedding = useAppStore((s) => s.setActiveWedding);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [tab, setTab] = useState<SyncTab>('send');
  const [devices, setDevices] = useState<PairedBluetoothDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [sendingAddr, setSendingAddr] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [lastSyncInfo, setLastSyncInfo] = useState<string | null>(null);

  const btSupported = isDirectBluetoothSupported();

  useEffect(() => {
    return () => {
      stopBluetoothListening().catch(() => {});
    };
  }, []);

  const handleFindPairedDevices = async () => {
    if (!btSupported) {
      Alert.alert(
        'Android Build Required',
        'Direct Bluetooth device-to-device sync uses the native BluetoothSyncModule included in the Android APK build.'
      );
      return;
    }
    const granted = await requestBluetoothPermissions();
    if (!granted) {
      Alert.alert('Permission Needed', 'Allow Bluetooth access in Settings to find paired phones.');
      return;
    }
    const enabled = await isBluetoothEnabled();
    if (!enabled) {
      Alert.alert('Bluetooth Off', 'Turn on Bluetooth on both phones and pair them in Android Bluetooth settings first.');
      return;
    }

    setScanning(true);
    try {
      const list = await getPairedBluetoothDevices();
      setDevices(list);
      if (list.length === 0) {
        Alert.alert(
          'No Paired Phones',
          'Pair the two phones once in Android Bluetooth settings, then tap Scan Paired Phones again.'
        );
      }
    } catch (err) {
      Alert.alert(
        'Bluetooth Error',
        err instanceof Error ? err.message : 'Unable to list paired devices.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleSendToDevice = async (device: PairedBluetoothDevice) => {
    if (!activeWeddingId) {
      Alert.alert('No Wedding', 'Create or select a wedding first.');
      return;
    }
    setSendingAddr(device.address);
    try {
      const { json, totalRecords } = await buildSyncPayloadJson(activeWeddingId);
      const ok = await sendBluetoothSyncPayload(device.address, json);
      if (ok) {
        setLastSyncInfo(`Sent ${totalRecords} records to ${device.name}`);
        Alert.alert(
          'Bluetooth Sync Complete',
          `Sent ${totalRecords} wedding records directly to ${device.name}.`
        );
      } else {
        Alert.alert('Sync Failed', `Did not receive confirmation from ${device.name}.`);
      }
    } catch (err) {
      Alert.alert(
        'Connection Failed',
        err instanceof Error
          ? `${err.message}. Make sure the other phone is in "Receive" mode and waiting.`
          : 'Could not connect over Bluetooth.'
      );
    } finally {
      setSendingAddr(null);
    }
  };

  const handleStartListening = async () => {
    if (!btSupported) {
      Alert.alert(
        'Android Build Required',
        'Direct Bluetooth device-to-device sync uses the native BluetoothSyncModule included in the Android APK build.'
      );
      return;
    }
    const granted = await requestBluetoothPermissions();
    if (!granted) {
      Alert.alert('Permission Needed', 'Allow Bluetooth access to receive sync data.');
      return;
    }
    const enabled = await isBluetoothEnabled();
    if (!enabled) {
      Alert.alert('Bluetooth Off', 'Please turn on Bluetooth first.');
      return;
    }

    setListening(true);
    try {
      const rawJson = await listenForBluetoothSync();
      const { weddingId, mergedCount } = await mergeSyncPayloadJson(rawJson);
      if (weddingId) {
        const w = await getWedding(weddingId);
        if (w) setActiveWedding(w);
      }
      bumpRefresh();
      setLastSyncInfo(`Merged ${mergedCount} records via Bluetooth`);
      Alert.alert(
        'Bluetooth Sync Complete',
        `Received and merged ${mergedCount} wedding record(s) directly over Bluetooth.`
      );
    } catch (err) {
      if (listening) {
        Alert.alert(
          'Receive Stopped',
          err instanceof Error ? err.message : 'Bluetooth receive timed out or was cancelled.'
        );
      }
    } finally {
      setListening(false);
    }
  };

  const handleStopListening = async () => {
    setListening(false);
    await stopBluetoothListening();
  };

  return (
    <ScreenContainer scroll>
      {/* Hero Banner */}
      <View style={[styles.heroCard, { backgroundColor: palette.primary }]}>
        <View style={styles.heroIconWrap}>
          <MaterialCommunityIcons name="bluetooth" size={30} color="#FFFFFF" />
        </View>
        <View style={styles.heroTextWrap}>
          <Text style={styles.heroTitle}>Direct Bluetooth Sync</Text>
          <Text style={styles.heroSub}>
            Connect two phones directly over Bluetooth and sync {activeWedding?.title ?? 'wedding'} data automatically—no files, no internet.
          </Text>
        </View>
      </View>

      {lastSyncInfo ? (
        <Card style={styles.statusBanner}>
          <View style={styles.statusRow}>
            <MaterialCommunityIcons name="check-circle" size={18} color={palette.success} />
            <Text style={styles.statusText}>{lastSyncInfo}</Text>
          </View>
        </Card>
      ) : null}

      <NativeSegmentedControl
        values={['Send Data', 'Receive Data']}
        selectedIndex={tab === 'send' ? 0 : 1}
        onChange={(idx) => {
          if (listening) handleStopListening();
          setTab(idx === 0 ? 'send' : 'receive');
        }}
      />

      {tab === 'send' ? (
        <View>
          <Card style={styles.card}>
            <Text style={styles.stepTitle}>1. Pair phones in Android Bluetooth</Text>
            <Text style={styles.stepSub}>
              On the receiving phone, open this screen and switch to "Receive Data" → "Wait for Connection". Then tap below to pick that phone.
            </Text>
            <Button
              title={scanning ? 'Scanning...' : 'Scan Paired Phones'}
              icon="bluetooth-connect"
              loading={scanning}
              onPress={handleFindPairedDevices}
            />
          </Card>

          {devices.length > 0 ? (
            <>
              <SectionHeader title="Paired Phones" />
              <Card style={styles.devicesCard} padded={false}>
                {devices.map((dev, idx) => {
                  const isSending = sendingAddr === dev.address;
                  return (
                    <View key={dev.address}>
                      <Pressable
                        onPress={() => handleSendToDevice(dev)}
                        disabled={Boolean(sendingAddr)}
                        android_ripple={{ color: palette.primarySoft }}
                        style={styles.deviceRow}
                      >
                        <View
                          style={[
                            styles.deviceIcon,
                            { backgroundColor: palette.primarySoft },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name="cellphone-wireless"
                            size={22}
                            color={palette.primary}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.deviceName}>{dev.name}</Text>
                          <Text style={styles.deviceAddr}>{dev.address}</Text>
                        </View>
                        {isSending ? (
                          <ActivityIndicator size="small" color={palette.primary} />
                        ) : (
                          <Badge label="Sync Now" tone="primary" />
                        )}
                      </Pressable>
                      {idx < devices.length - 1 ? <View style={styles.divider} /> : null}
                    </View>
                  );
                })}
              </Card>
            </>
          ) : null}
        </View>
      ) : (
        <Card style={styles.receiveCard}>
          <View
            style={[
              styles.radarCircle,
              {
                backgroundColor: listening ? palette.primarySoft : palette.surfaceAlt,
                borderColor: listening ? palette.primary : palette.border,
              },
            ]}
          >
            {listening ? (
              <ActivityIndicator size="large" color={palette.primary} />
            ) : (
              <MaterialCommunityIcons
                name="bluetooth-audio"
                size={40}
                color={palette.primary}
              />
            )}
          </View>

          <Text style={styles.receiveTitle}>
            {listening ? 'Waiting for Nearby Phone...' : 'Ready to Receive'}
          </Text>
          <Text style={styles.receiveSub}>
            {listening
              ? 'Keep this screen open while the other phone taps your device name to sync.'
              : 'Tap below to listen over Bluetooth. Incoming records merge automatically without duplicates.'}
          </Text>

          {listening ? (
            <Button
              title="Stop Waiting"
              icon="close"
              variant="danger"
              onPress={handleStopListening}
              style={styles.fullWidthBtn}
            />
          ) : (
            <Button
              title="Wait for Bluetooth Sync"
              icon="bluetooth"
              onPress={handleStartListening}
              style={styles.fullWidthBtn}
            />
          )}
        </Card>
      )}
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  heroCard: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Layout.cardGap,
  },
  heroIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextWrap: {
    flex: 1,
    gap: 4,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    lineHeight: 17,
  },
  statusBanner: {
    marginBottom: Layout.cardGap,
    backgroundColor: palette.successSoft,
    borderColor: palette.success,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.success,
    flex: 1,
  },
  card: {
    gap: Spacing.md,
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
  },
  stepSub: {
    fontSize: 13,
    color: palette.textSecondary,
    lineHeight: 19,
  },
  devicesCard: {
    overflow: 'hidden',
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.md,
  },
  deviceIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceName: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  deviceAddr: {
    fontSize: 12,
    color: palette.textMuted,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 70,
  },
  receiveCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  radarCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiveTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.text,
  },
  receiveSub: {
    fontSize: 13,
    color: palette.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: Spacing.sm,
  },
  fullWidthBtn: {
    width: '100%',
  },
});

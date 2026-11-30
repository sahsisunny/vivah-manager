import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { desc } from 'drizzle-orm';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { createFullBackup, restoreFromBackup } from '@/services/backupService';
import { pickDocument, shareFile } from '@/adapters/files';
import { db } from '@/db/client';
import { backupLog } from '@/db/schema';
import { formatDateTime } from '@/utils/dates';

type BackupLogRow = typeof backupLog.$inferSelect;

export default function DeviceSyncScreen() {
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const activeWedding = useAppStore((s) => s.activeWedding);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();

  const [sending, setSending] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [recentLogs, setRecentLogs] = useState<BackupLogRow[]>([]);

  const loadLogs = useCallback(async () => {
    const rows = await db
      .select()
      .from(backupLog)
      .orderBy(desc(backupLog.createdAt))
      .limit(5);
    setRecentLogs(rows);
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleSendViaBluetooth = async () => {
    if (!activeWeddingId) {
      Alert.alert('No Wedding', 'Create or select a wedding first.');
      return;
    }
    setSending(true);
    try {
      const { uri, sizeBytes, receiptCount } = await createFullBackup(activeWeddingId);
      await shareFile(uri, 'application/octet-stream');
      await loadLogs();
      Alert.alert(
        'Sync Bundle Ready',
        `Prepared ${Math.max(1, Math.round(sizeBytes / 1024))} KB (${receiptCount} receipt(s)). Choose Bluetooth, Quick Share, Nearby Share, or AirDrop in the share sheet to send to the other phone.`
      );
    } catch (err) {
      Alert.alert(
        'Sync Failed',
        err instanceof Error ? err.message : 'Unable to prepare sync bundle.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleReceiveAndMerge = async () => {
    try {
      const picked = await pickDocument(['*/*']);
      if (!picked) return;

      Alert.alert(
        'Merge Synced Data?',
        `Merge "${picked.name}" into this phone? Newer edits win by timestamp and existing records will not be duplicated.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Merge Now',
            onPress: async () => {
              setReceiving(true);
              try {
                const res = await restoreFromBackup(picked.uri, 'merge');
                bumpRefresh();
                await loadLogs();
                Alert.alert(
                  'Sync Complete',
                  `Merged wedding data successfully (${res.receiptsRestored} receipt(s) restored).`
                );
              } catch (err) {
                Alert.alert(
                  'Merge Failed',
                  err instanceof Error ? err.message : 'Invalid sync file.'
                );
              } finally {
                setReceiving(false);
              }
            },
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to pick sync file.'
      );
    }
  };

  return (
    <ScreenContainer scroll>
      {/* Hero Banner */}
      <View style={[styles.heroCard, { backgroundColor: palette.primary }]}>
        <View style={styles.heroIconWrap}>
          <MaterialCommunityIcons
            name="bluetooth-transfer"
            size={30}
            color="#FFFFFF"
          />
        </View>
        <View style={styles.heroTextWrap}>
          <Text style={styles.heroTitle}>Bluetooth & Nearby Sync</Text>
          <Text style={styles.heroSub}>
            Sync wedding data offline between family phones using Bluetooth, Quick Share, Nearby Share, or AirDrop.
          </Text>
        </View>
      </View>

      {/* Step 1: Send from this phone */}
      <SectionHeader title="1. Send from This Phone" />
      <Card style={styles.card}>
        <View style={styles.stepRow}>
          <View style={[styles.stepBadge, { backgroundColor: palette.primarySoft }]}>
            <MaterialCommunityIcons
              name="cellphone-arrow-down"
              size={22}
              color={palette.primary}
            />
          </View>
          <View style={styles.stepInfo}>
            <Text style={styles.stepTitle}>
              Share {activeWedding?.title ?? 'Wedding'} Bundle
            </Text>
            <Text style={styles.stepSub}>
              Generates a checksum-verified offline sync file and opens Bluetooth / Quick Share / AirDrop.
            </Text>
          </View>
        </View>
        <Button
          title="Send via Bluetooth / Nearby"
          icon="bluetooth"
          loading={sending}
          onPress={handleSendViaBluetooth}
        />
      </Card>

      {/* Step 2: Receive on the other phone */}
      <SectionHeader title="2. Receive & Merge on Other Phone" />
      <Card style={styles.card}>
        <View style={styles.stepRow}>
          <View style={[styles.stepBadge, { backgroundColor: Colors.successSoft }]}>
            <MaterialCommunityIcons
              name="merge"
              size={22}
              color={Colors.success}
            />
          </View>
          <View style={styles.stepInfo}>
            <Text style={styles.stepTitle}>Smart ULID Timestamp Merge</Text>
            <Text style={styles.stepSub}>
              Pick the received .wmbackup file from Bluetooth / Downloads. Records merge safely without duplicates—the newest edit wins.
            </Text>
          </View>
        </View>
        <Button
          title="Pick Received File & Merge"
          icon="file-import-outline"
          variant="outline"
          loading={receiving}
          onPress={handleReceiveAndMerge}
        />
      </Card>

      {/* Recent Activity */}
      {recentLogs.length > 0 ? (
        <>
          <SectionHeader title="Recent Sync & Backup Activity" />
          <Card style={styles.card}>
            {recentLogs.map((log, idx) => (
              <View key={log.id}>
                <View style={styles.logRow}>
                  <View style={styles.logLeft}>
                    <Text style={styles.logDate}>{formatDateTime(log.createdAt)}</Text>
                    <Text style={styles.logSize}>
                      {Math.max(1, Math.round(log.sizeBytes / 1024))} KB
                    </Text>
                  </View>
                  <Badge
                    label={log.kind.toUpperCase()}
                    tone={log.kind === 'auto' ? 'neutral' : 'primary'}
                  />
                </View>
                {idx < recentLogs.length - 1 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.sm,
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
  card: {
    gap: Spacing.md,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  stepBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepInfo: {
    flex: 1,
    gap: 3,
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  stepSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  logLeft: {
    gap: 2,
  },
  logDate: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  logSize: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
});

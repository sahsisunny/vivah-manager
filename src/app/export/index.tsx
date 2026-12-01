import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Layout, Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { pickDocument, shareFile } from '@/adapters/files';
import {
  exportSchedulePdf,
  exportSheetXlsx,
  ExportSheetInput,
} from '@/services/exportService';
import { createFullBackup, restoreFromBackup } from '@/services/backupService';
import { listEvents } from '@/repositories/eventRepo';
import { listExpensesWithPayments } from '@/repositories/expenseRepo';
import { listGuests } from '@/repositories/guestRepo';
import { listVendors } from '@/repositories/vendorRepo';
import { listEntries } from '@/repositories/vyavharRepo';
import { listTasks } from '@/repositories/taskRepo';
import { listGroceryItems, listGroceryLists } from '@/repositories/groceryRepo';
import { getWedding, setActiveWeddingId } from '@/repositories/weddingRepo';
import { formatDateShort } from '@/utils/dates';
import { paiseToRupeesNumber } from '@/utils/money';

export default function ExportBackupScreen() {
  const { activeWeddingId, activeWedding, setActiveWedding, bumpRefresh } =
    useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const handleExportExcel = async () => {
    if (!activeWeddingId) return;
    setBusyAction('excel');
    try {
      const [events, expenses, guests, vendors, vyavhar, tasks, groceryLists] =
        await Promise.all([
          listEvents(activeWeddingId),
          listExpensesWithPayments(activeWeddingId),
          listGuests(activeWeddingId),
          listVendors(activeWeddingId),
          listEntries(activeWeddingId),
          listTasks(activeWeddingId),
          listGroceryLists(activeWeddingId),
        ]);

      const groceryRows: Array<Array<string | number | null>> = [];
      for (const list of groceryLists) {
        const items = await listGroceryItems(list.id);
        for (const it of items) {
          groceryRows.push([
            list.name,
            it.name,
            it.nameHi ?? '',
            it.qty,
            it.unit ?? '',
            paiseToRupeesNumber(it.ratePaise),
            it.status,
          ]);
        }
      }

      const sheets: ExportSheetInput[] = [
        {
          name: 'Events',
          headers: ['Title', 'Title (HI)', 'Date', 'Venue', 'Status'],
          rows: events.map((e) => [
            e.title,
            e.titleHi ?? '',
            formatDateShort(e.startAt),
            e.venueName ?? '',
            e.status,
          ]),
        },
        {
          name: 'Guests',
          headers: ['Name', 'Phone', 'Relation', 'Village', 'Side', 'Party Size', 'RSVP'],
          rows: guests.map((g) => [
            g.name,
            g.phone ?? '',
            g.relation ?? '',
            g.village ?? '',
            g.side,
            g.partySize,
            g.rsvp,
          ]),
        },
        {
          name: 'Expenses',
          headers: ['Title', 'Category', 'Vendor', 'Total (INR)', 'Paid (INR)', 'Balance (INR)', 'Status'],
          rows: expenses.map((ex) => [
            ex.title,
            ex.category?.name ?? '',
            ex.vendor?.name ?? '',
            paiseToRupeesNumber(ex.totalPaise),
            paiseToRupeesNumber(ex.paidPaise),
            paiseToRupeesNumber(ex.balancePaise),
            ex.status,
          ]),
        },
        {
          name: 'Vyavhar',
          headers: ['Person', 'Village', 'Relation', 'Direction', 'Kind', 'Amount (INR)', 'Gift'],
          rows: vyavhar.map((v) => [
            v.personName,
            v.village ?? '',
            v.relation ?? '',
            v.direction,
            v.kind,
            paiseToRupeesNumber(v.amountPaise),
            v.giftDesc ?? '',
          ]),
        },
        {
          name: 'Vendors',
          headers: ['Name', 'Service', 'Phone', 'Address', 'Rating'],
          rows: vendors.map((v) => [
            v.name,
            v.serviceType ?? '',
            v.phone ?? '',
            v.address ?? '',
            v.rating ?? '',
          ]),
        },
        {
          name: 'Grocery',
          headers: ['List', 'Item', 'Hindi', 'Qty', 'Unit', 'Rate (INR)', 'Status'],
          rows: groceryRows,
        },
        {
          name: 'Tasks',
          headers: ['Title', 'Status', 'Due Date'],
          rows: tasks.map((t) => [
            t.title,
            t.status,
            t.dueAt ? formatDateShort(t.dueAt) : '',
          ]),
        },
      ];

      const uri = await exportSheetXlsx(activeWeddingId, sheets);
      const shared = await shareFile(
        uri,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      if (!shared) {
        Alert.alert('Exported', `Excel saved at:\n${uri}`);
      }
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Unable to export Excel'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPdf = async () => {
    if (!activeWeddingId) return;
    setBusyAction('pdf');
    try {
      const uri = await exportSchedulePdf(activeWeddingId);
      const shared = await shareFile(uri, 'application/pdf');
      if (!shared) {
        Alert.alert('PDF Ready', `Schedule PDF saved at:\n${uri}`);
      }
    } catch (err) {
      Alert.alert(
        'PDF Failed',
        err instanceof Error ? err.message : 'Unable to export PDF'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBackup = async () => {
    if (!activeWeddingId) return;
    setBusyAction('backup');
    try {
      const { uri, sizeBytes, receiptCount } = await createFullBackup(activeWeddingId);
      const kb = Math.max(1, Math.round(sizeBytes / 1024));
      const shared = await shareFile(uri, 'application/zip');
      if (!shared) {
        Alert.alert(
          'Backup Created',
          `Saved (${kb} KB, ${receiptCount} receipts) at:\n${uri}`
        );
      }
    } catch (err) {
      Alert.alert(
        'Backup Failed',
        err instanceof Error ? err.message : 'Unable to create backup'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const performRestore = async (uri: string, mode: 'replace' | 'merge') => {
    setBusyAction('restore');
    try {
      const res = await restoreFromBackup(uri, mode);
      await setActiveWeddingId(res.weddingId);
      const restoredWedding = await getWedding(res.weddingId);
      if (restoredWedding) {
        setActiveWedding(restoredWedding);
      }
      bumpRefresh();
      Alert.alert(
        'Restore Complete',
        `Restored wedding data (${mode}) and ${res.receiptsRestored} receipt(s).`
      );
    } catch (err) {
      Alert.alert(
        'Restore Failed',
        err instanceof Error ? err.message : 'Invalid backup file'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestorePick = async () => {
    try {
      const picked = await pickDocument(['application/zip', 'application/octet-stream', '*/*']);
      if (!picked) return;
      Alert.alert(
        'Restore Mode',
        `Restore "${picked.name}"?\n\n• Replace: marks current wedding deleted before restoring.\n• Merge: upserts records into existing data.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Merge',
            onPress: () => performRestore(picked.uri, 'merge'),
          },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: () => performRestore(picked.uri, 'replace'),
          },
        ]
      );
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not pick file');
    }
  };

  return (
    <ScreenContainer scroll>
      <Card style={styles.bannerCard} accentColor={palette.primary}>
        <Text style={styles.bannerTitle}>
          {activeWedding?.title ?? 'Active Wedding'}
        </Text>
        <Text style={styles.bannerSub}>
          100% offline exports & encrypted-friendly local backups (.wmbackup).
        </Text>
      </Card>

      <SectionHeader title="Spreadsheets & Print" />

      <View style={styles.cardList}>
        <Card style={styles.actionCard}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: palette.successSoft }]}>
              <MaterialCommunityIcons
                name="file-excel-outline"
                size={24}
                color={palette.success}
              />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Export All Data to Excel</Text>
              <Text style={styles.cardSub}>
                Multi-sheet .xlsx workbook with Events, Guests, Expenses, Vyavhar, Vendors, Grocery & Tasks.
              </Text>
            </View>
          </View>
          <Button
            title="Export Excel (.xlsx)"
            icon="microsoft-excel"
            loading={busyAction === 'excel'}
            disabled={busyAction !== null && busyAction !== 'excel'}
            onPress={handleExportExcel}
          />
        </Card>

        <Card style={styles.actionCard}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
              <MaterialCommunityIcons
                name="file-pdf-box"
                size={24}
                color={palette.primary}
              />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Export Event Schedule PDF</Text>
              <Text style={styles.cardSub}>
                Printable wedding itinerary with dates, timings, venues & muhurat.
              </Text>
            </View>
          </View>
          <Button
            title="Export Schedule PDF"
            icon="file-pdf-box"
            variant="secondary"
            loading={busyAction === 'pdf'}
            disabled={busyAction !== null && busyAction !== 'pdf'}
            onPress={handleExportPdf}
          />
        </Card>
      </View>

      <SectionHeader title="Full Backup & Restore" />

      <View style={styles.cardList}>
        <Card style={styles.actionCard}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: palette.infoSoft }]}>
              <MaterialCommunityIcons
                name="archive-arrow-down-outline"
                size={24}
                color={palette.info}
              />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Create Full Backup (.wmbackup)</Text>
              <Text style={styles.cardSub}>
                Packages all wedding tables and receipt photos into a single shareable .wmbackup zip archive.
              </Text>
            </View>
          </View>
          <Button
            title="Create & Share Backup"
            icon="cloud-upload-outline"
            loading={busyAction === 'backup'}
            disabled={busyAction !== null && busyAction !== 'backup'}
            onPress={handleCreateBackup}
          />
        </Card>

        <Card style={styles.actionCard}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: palette.warningSoft }]}>
              <MaterialCommunityIcons
                name="archive-arrow-up-outline"
                size={24}
                color={palette.warning}
              />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Restore from .wmbackup</Text>
              <Text style={styles.cardSub}>
                Pick a .wmbackup file and choose Replace or Merge to restore wedding data & receipts.
              </Text>
            </View>
          </View>
          <Button
            title="Pick .wmbackup & Restore"
            icon="restore"
            variant="outline"
            loading={busyAction === 'restore'}
            disabled={busyAction !== null && busyAction !== 'restore'}
            onPress={handleRestorePick}
          />
        </Card>
      </View>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  bannerCard: {
    gap: Spacing.xs,
  },
  bannerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: palette.text,
  },
  bannerSub: {
    fontSize: 13,
    color: palette.textSecondary,
  },
  cardList: {
    gap: Layout.cardGap,
  },
  actionCard: {
    gap: Spacing.md,
  },
  rowHeader: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
  },
  cardSub: {
    fontSize: 13,
    color: palette.textSecondary,
    lineHeight: 18,
  },
});

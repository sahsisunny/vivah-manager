import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { pickDocument } from '@/adapters/files';
import {
  autoMapColumns,
  ImportTarget,
  ParsedSpreadsheet,
  parseSpreadsheet,
  undoImportBatch,
} from '@/services/importService';
import { createGuest } from '@/repositories/guestRepo';
import { createVendor } from '@/repositories/vendorRepo';
import { createEntry } from '@/repositories/vyavharRepo';
import {
  createGroceryItem,
  createGroceryList,
  listGroceryLists,
} from '@/repositories/groceryRepo';
import { createExpense } from '@/repositories/expenseRepo';
import { ulid } from '@/utils/ids';

const TARGETS: Array<{ key: ImportTarget; label: string }> = [
  { key: 'guest', label: 'Guests' },
  { key: 'vendor', label: 'Vendors' },
  { key: 'grocery', label: 'Grocery Items' },
  { key: 'vyavhar', label: 'Vyavhar' },
];

export default function ImportScreen() {
  const { activeWeddingId, bumpRefresh } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [target, setTarget] = useState<ImportTarget>('guest');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedSpreadsheet | null>(null);
  const [importing, setImporting] = useState(false);
  const [lastBatchId, setLastBatchId] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  const columnMapping = useMemo(() => {
    if (!parsed) return {};
    return autoMapColumns(parsed.headers, target);
  }, [parsed, target]);

  const previewRows = useMemo(() => {
    if (!parsed) return [];
    return parsed.rows.slice(0, 10);
  }, [parsed]);

  const handlePickFile = async () => {
    try {
      const doc = await pickDocument([
        'text/csv',
        'text/comma-separated-values',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        '*/*',
      ]);
      if (!doc) return;
      const result = await parseSpreadsheet(doc.uri);
      setFileName(doc.name);
      setParsed(result);
    } catch (err) {
      Alert.alert(
        'Parse Error',
        err instanceof Error ? err.message : 'Unable to read spreadsheet'
      );
    }
  };

  const handleImport = async () => {
    if (!activeWeddingId || !parsed || parsed.rows.length === 0) return;
    setImporting(true);
    const batchId = ulid();
    let count = 0;

    try {
      const getVal = (row: Record<string, string>, field: string): string => {
        const col = columnMapping[field];
        return col ? (row[col] ?? '').trim() : '';
      };

      if (target === 'guest') {
        for (const row of parsed.rows) {
          const name = getVal(row, 'name');
          if (!name) continue;
          const sideRaw = getVal(row, 'side').toLowerCase();
          const side =
            sideRaw.includes('ladka') || sideRaw.includes('लड़का') || sideRaw.includes('groom')
              ? 'ladka'
              : 'ladki';
          const rsvpRaw = getVal(row, 'rsvp').toLowerCase();
          const rsvp =
            rsvpRaw.includes('confirm') || rsvpRaw === 'yes' || rsvpRaw === 'हां'
              ? 'confirmed'
              : rsvpRaw.includes('declin') || rsvpRaw === 'no'
                ? 'declined'
                : 'pending';
          const party = Number.parseInt(getVal(row, 'partySize'), 10);
          await createGuest(activeWeddingId, {
            name,
            phone: getVal(row, 'phone') || null,
            relation: getVal(row, 'relation') || null,
            village: getVal(row, 'village') || null,
            side,
            partySize: Number.isFinite(party) && party > 0 ? party : 1,
            rsvp,
            notes: getVal(row, 'notes') || null,
            importBatchId: batchId,
          });
          count++;
        }
      } else if (target === 'vendor') {
        for (const row of parsed.rows) {
          const name = getVal(row, 'name');
          if (!name) continue;
          await createVendor(activeWeddingId, {
            name,
            serviceType: getVal(row, 'serviceType').toLowerCase() || 'other',
            phone: getVal(row, 'phone') || null,
            altPhone: getVal(row, 'altPhone') || null,
            address: getVal(row, 'address') || null,
            notes: getVal(row, 'notes') || null,
            importBatchId: batchId,
          });
          count++;
        }
      } else if (target === 'vyavhar') {
        for (const row of parsed.rows) {
          const personName = getVal(row, 'personName');
          if (!personName) continue;
          const dirRaw = getVal(row, 'direction').toLowerCase();
          const direction =
            dirRaw.includes('given') || dirRaw.includes('दिया') || dirRaw.includes('देना')
              ? 'given'
              : 'received';
          const kindRaw = getVal(row, 'kind').toLowerCase();
          const kind =
            kindRaw.includes('gift') || kindRaw.includes('उपहार') || kindRaw.includes('सामान')
              ? 'gift'
              : 'cash';
          const rupees = Number.parseFloat(getVal(row, 'amount').replace(/[₹,\s]/g, ''));
          const amountPaise = Number.isFinite(rupees) ? Math.round(rupees * 100) : 0;

          await createEntry(activeWeddingId, {
            personName,
            village: getVal(row, 'village') || null,
            relation: getVal(row, 'relation') || null,
            phone: getVal(row, 'phone') || null,
            direction,
            kind,
            amountPaise,
            giftDesc: getVal(row, 'giftDesc') || null,
            entryDate: Date.now(),
            notes: getVal(row, 'notes') || null,
            importBatchId: batchId,
          });
          count++;
        }
      } else if (target === 'grocery') {
        const lists = await listGroceryLists(activeWeddingId);
        const targetList =
          lists[0] ??
          (await createGroceryList(activeWeddingId, {
            name: fileName ? `Imported (${fileName})` : 'Imported Grocery',
            kind: 'general',
          }));
        for (const row of parsed.rows) {
          const name = getVal(row, 'name');
          if (!name) continue;
          const qty = Number.parseFloat(getVal(row, 'qty'));
          const rate = Number.parseFloat(getVal(row, 'rate').replace(/[₹,\s]/g, ''));
          await createGroceryItem(targetList.id, {
            name,
            nameHi: getVal(row, 'nameHi') || null,
            qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
            unit: getVal(row, 'unit') || null,
            ratePaise: Number.isFinite(rate) ? Math.round(rate * 100) : 0,
            notes: getVal(row, 'notes') || null,
            importBatchId: batchId,
          });
          count++;
        }
      } else if (target === 'expense') {
        for (const row of parsed.rows) {
          const title = getVal(row, 'title');
          if (!title) continue;
          const rupees = Number.parseFloat(getVal(row, 'amount').replace(/[₹,\s]/g, ''));
          const totalPaise = Number.isFinite(rupees) ? Math.round(rupees * 100) : 0;
          await createExpense(activeWeddingId, {
            title,
            totalPaise,
            notes: getVal(row, 'notes') || null,
            importBatchId: batchId,
          });
          count++;
        }
      }

      setLastBatchId(batchId);
      bumpRefresh();
      Alert.alert('Import Complete', `Imported ${count} row(s) into ${target}.`);
    } catch (err) {
      Alert.alert(
        'Import Failed',
        err instanceof Error ? err.message : 'Unable to import rows'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleUndoLast = async () => {
    if (!lastBatchId) return;
    setUndoing(true);
    try {
      const reverted = await undoImportBatch(lastBatchId);
      setLastBatchId(null);
      bumpRefresh();
      Alert.alert('Undo Complete', `Reverted ${reverted} imported record(s).`);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Undo failed');
    } finally {
      setUndoing(false);
    }
  };

  return (
    <ScreenContainer scroll>
      <Text style={styles.label}>1. Select Import Target</Text>
      <View style={styles.targetsRow}>
        {TARGETS.map((t) => {
          const active = target === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTarget(t.key)}
              style={[styles.targetChip, active && styles.targetChipActive]}
            >
              <Text
                style={[styles.targetText, active && styles.targetTextActive]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { marginTop: Spacing.md }]}>
        2. Pick Excel (.xlsx) or CSV File
      </Text>
      <Card style={styles.pickCard}>
        <Button
          title={fileName ? `Picked: ${fileName}` : 'Pick Excel / CSV File'}
          icon="file-upload-outline"
          variant="outline"
          onPress={handlePickFile}
        />
        {parsed ? (
          <Text style={styles.fileMeta}>
            Sheet: {parsed.sheetName} • {parsed.headers.length} columns •{' '}
            {parsed.rows.length} rows
          </Text>
        ) : null}
      </Card>

      {parsed ? (
        <>
          <SectionHeader title="Detected Columns & Auto-Mapping" />
          <Card style={styles.mapCard}>
            {Object.entries(columnMapping).map(([field, col]) => (
              <View key={field} style={styles.mapRow}>
                <Text style={styles.mapField}>{field}</Text>
                <Badge
                  label={col ? col : 'Not mapped'}
                  tone={col ? 'success' : 'neutral'}
                />
              </View>
            ))}
          </Card>

          <SectionHeader title={`Preview (First ${previewRows.length} Rows)`} />
          {previewRows.length === 0 ? (
            <Card>
              <Text style={styles.emptyText}>No data rows found in this file.</Text>
            </Card>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <Card padded={false} style={styles.tableCard}>
                <View style={styles.tableHeader}>
                  {parsed.headers.map((h) => (
                    <Text key={h} style={[styles.cell, styles.headerCell]} numberOfLines={1}>
                      {h}
                    </Text>
                  ))}
                </View>
                {previewRows.map((row, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    {parsed.headers.map((h) => (
                      <Text key={h} style={styles.cell} numberOfLines={1}>
                        {row[h] || '-'}
                      </Text>
                    ))}
                  </View>
                ))}
              </Card>
            </ScrollView>
          )}

          <View style={styles.actions}>
            <Button
              title={`Import ${parsed.rows.length} Rows`}
              icon="database-import-outline"
              loading={importing}
              disabled={parsed.rows.length === 0}
              onPress={handleImport}
            />
          </View>
        </>
      ) : null}

      {lastBatchId ? (
        <View style={styles.undoWrap}>
          <Button
            title="Undo Last Import"
            icon="undo"
            variant="danger"
            loading={undoing}
            onPress={handleUndoLast}
          />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
    marginBottom: Spacing.sm,
  },
  targetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  targetChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  targetChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  targetText: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  targetTextActive: {
    color: palette.textInverse,
  },
  pickCard: {
    gap: Spacing.sm,
  },
  fileMeta: {
    fontSize: 13,
    color: palette.textSecondary,
    textAlign: 'center',
  },
  mapCard: {
    gap: Spacing.sm,
  },
  mapRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  mapField: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.text,
  },
  tableCard: {
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: palette.primarySoft,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  cell: {
    width: 120,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    fontSize: 13,
    color: palette.text,
  },
  headerCell: {
    fontWeight: '700',
    color: palette.primary,
  },
  emptyText: {
    fontSize: 14,
    color: palette.textSecondary,
  },
  actions: {
    marginTop: Spacing.lg,
  },
  undoWrap: {
    marginTop: Spacing.md,
  },
});


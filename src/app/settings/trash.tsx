import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { Layout, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  listDeletedItems,
  purgeItem,
  restoreItem,
  TrashItem,
  TrashTable,
} from '@/repositories/trashRepo';
import { formatDateTime } from '@/utils/dates';

const TABLE_LABELS: Record<TrashTable, string> = {
  event: 'Event',
  expense: 'Expense',
  guest: 'Guest',
  vendor: 'Vendor',
  vyavharEntry: 'Vyavhar',
  groceryList: 'Grocery List',
  task: 'Task',
};

export default function TrashScreen() {
  const { activeWeddingId, refreshTick, bumpRefresh } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeWeddingId) return;
    setLoading(true);
    try {
      const deleted = await listDeletedItems(activeWeddingId);
      setItems(deleted);
    } finally {
      setLoading(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const handleRestore = async (item: TrashItem) => {
    await restoreItem(item.table, item.id);
    bumpRefresh();
  };

  const handlePurge = (item: TrashItem) => {
    Alert.alert(
      'Purge Permanently',
      `Permanently delete "${item.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Purge',
          style: 'destructive',
          onPress: async () => {
            await purgeItem(item.table, item.id);
            bumpRefresh();
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer>
      <Text style={styles.hint}>
        Items moved to Trash can be restored or permanently purged.
      </Text>

      <FlatList
        data={items}
        keyExtractor={(item) => `${item.table}-${item.id}`}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={loading}
        onRefresh={load}
        ListEmptyComponent={
          <EmptyState
            icon="delete-empty-outline"
            title="Trash is Empty"
            subtitle="Deleted events, guests, expenses, vendors, tasks, and vyavhar entries appear here."
          />
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.headerRow}>
              <Badge label={TABLE_LABELS[item.table]} tone="warning" />
              <Text style={styles.dateText}>{formatDateTime(item.deletedAt)}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            {item.subtitle ? (
              <Text style={styles.subtitle}>{item.subtitle}</Text>
            ) : null}
            <View style={styles.actionsRow}>
              <Button
                title="Restore"
                icon="restore"
                variant="outline"
                compact
                onPress={() => handleRestore(item)}
                style={styles.btn}
              />
              <Button
                title="Purge"
                icon="delete-forever-outline"
                variant="danger"
                compact
                onPress={() => handlePurge(item)}
                style={styles.btn}
              />
            </View>
          </Card>
        )}
      />
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  hint: {
    fontSize: 13,
    color: palette.textSecondary,
    marginBottom: Spacing.md,
  },
  listContent: {
    gap: Layout.cardGap,
    paddingBottom: Layout.stackBottom,
  },
  card: {
    gap: Spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateText: {
    fontSize: 12,
    color: palette.textMuted,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
    marginTop: 4,
  },
  subtitle: {
    fontSize: 13,
    color: palette.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  btn: {
    flex: 1,
  },
});


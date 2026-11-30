import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { NativeFab } from '@/components/ui/NativeFab';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore } from '@/stores/useAppStore';
import {
  GroceryListKind,
  GroceryListWithSummary,
  createGroceryList,
  listGroceryLists,
  softDeleteGroceryList,
} from '@/repositories/groceryRepo';
import { formatRupees } from '@/utils/money';

const KIND_BADGE: Record<GroceryListKind, { label: string; tone: BadgeTone }> = {
  catering: { label: 'Catering', tone: 'warning' },
  samagri: { label: 'Samagri', tone: 'primary' },
  general: { label: 'General', tone: 'info' },
};

export default function GroceryOverviewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [lists, setLists] = useState<GroceryListWithSummary[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GroceryListKind>('general');
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadLists = useCallback(async () => {
    if (!activeWeddingId) return;
    const rows = await listGroceryLists(activeWeddingId);
    setLists(rows);
  }, [activeWeddingId]);

  useFocusEffect(
    useCallback(() => {
      loadLists();
    }, [loadLists, refreshTick])
  );

  const handleCreate = async () => {
    if (!activeWeddingId) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('List name is required');
      return;
    }
    setSaving(true);
    try {
      const created = await createGroceryList(activeWeddingId, {
        name: trimmed,
        kind,
      });
      setName('');
      setKind('general');
      setNameError('');
      setModalVisible(false);
      bumpRefresh();
      await loadLists();
      router.push(`/grocery/${created.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: GroceryListWithSummary) => {
    Alert.alert('Delete List', `Remove "${item.name}" and its items?`, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await softDeleteGroceryList(item.id);
          bumpRefresh();
          await loadLists();
        },
      },
    ]);
  };

  return (
    <ScreenContainer contentStyle={styles.container}>
      <Stack.Screen options={{ title: t('grocery.title') }} />

      <FlatList
        data={lists}
        keyExtractor={(item) => item.id}
        style={lists.length > 0 ? styles.listGroup : undefined}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        ListEmptyComponent={
          <EmptyState
            icon="basket-outline"
            title="No grocery or samagri lists"
            subtitle="Create lists for Catering Ration, Pooja Samagri, or Haldi & Mandap items."
            actionTitle={t('grocery.addList')}
            onAction={() => setModalVisible(true)}
          />
        }
        renderItem={({ item }) => {
          const kindInfo = KIND_BADGE[item.kind];
          const progress =
            item.itemCount > 0 ? item.boughtCount / item.itemCount : 0;

          return (
            <Pressable
              onPress={() => router.push(`/grocery/${item.id}`)}
              android_ripple={{ color: Colors.primarySoft }}
              style={({ pressed }) => [styles.listRow, pressed && styles.listRowPressed]}
            >
              <View style={styles.cardTop}>
                <View style={styles.titleWrap}>
                  <Text style={styles.listTitle}>{item.name}</Text>
                  <Badge label={kindInfo.label} tone={kindInfo.tone} />
                </View>

                <Pressable
                  onPress={() => handleDelete(item)}
                  hitSlop={8}
                  android_ripple={{ color: Colors.dangerSoft, borderless: true }}
                >
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={20}
                    color={Colors.textMuted}
                  />
                </Pressable>
              </View>

              <View style={styles.statsRow}>
                <Text style={styles.statsText}>
                  {item.boughtCount} / {item.itemCount} bought
                </Text>
                <Text style={styles.costText}>
                  Est. {formatRupees(item.totalPaise)}
                </Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(progress * 100)}%` },
                  ]}
                />
              </View>
            </Pressable>
          );
        }}
      />

      <NativeFab
        onPress={() => setModalVisible(true)}
        accessibilityLabel={t('grocery.addList')}
      />

      {/* Create List Modal */}
      <KeyboardModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('grocery.addList')}</Text>
              <Pressable onPress={() => setModalVisible(false)} hitSlop={8}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={Colors.textSecondary}
                />
              </Pressable>
            </View>

            <FormField
              label="List Name *"
              value={name}
              onChangeText={(v) => {
                setName(v);
                if (nameError) setNameError('');
              }}
              placeholder="e.g. Halwai Ration, Pooja Samagri"
              error={nameError}
            />

            <Text style={styles.kindLabel}>Category</Text>
            <View style={styles.kindRow}>
              {(['catering', 'samagri', 'general'] as const).map((k) => {
                const active = kind === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setKind(k)}
                    style={[styles.kindBtn, active && styles.kindBtnActive]}
                  >
                    <Text
                      style={[
                        styles.kindBtnText,
                        active && styles.kindBtnTextActive,
                      ]}
                    >
                      {KIND_BADGE[k].label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.modalBtns}>
              <Button
                title={t('common.cancel')}
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={styles.modalBtn}
              />
              <Button
                title={t('common.save')}
                onPress={handleCreate}
                loading={saving}
                style={styles.modalBtn}
              />
            </View>
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 0,
  },
  listGroup: {
    flexGrow: 0,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  listContent: {
    paddingBottom: 96,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
    marginLeft: Spacing.lg,
  },
  listRow: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  listRowPressed: {
    backgroundColor: Colors.surfaceAlt,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  listTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statsText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  costText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primary,
  },
  progressTrack: {
    height: 7,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
    backgroundColor: Colors.success,
  },
  modalCard: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.text,
  },
  kindLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  kindRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  kindBtn: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1.2,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
  },
  kindBtnActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  kindBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  kindBtnTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
});

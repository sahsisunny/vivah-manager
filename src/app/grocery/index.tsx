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
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { NativeFab } from '@/components/ui/NativeFab';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  GroceryListKind,
  GroceryListWithSummary,
  createDefaultGroceryList,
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
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [lists, setLists] = useState<GroceryListWithSummary[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GroceryListKind>('catering');
  const [prefillDefaults, setPrefillDefaults] = useState(true);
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
      const created =
        prefillDefaults && kind !== 'general'
          ? await createDefaultGroceryList(activeWeddingId, trimmed, kind)
          : await createGroceryList(activeWeddingId, {
              name: trimmed,
              kind,
            });
      setName('');
      setKind('catering');
      setPrefillDefaults(true);
      setNameError('');
      setModalVisible(false);
      bumpRefresh();
      await loadLists();
      router.push(`/grocery/${created.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateDefaultList = async () => {
    if (!activeWeddingId) return;
    setSaving(true);
    try {
      const created = await createDefaultGroceryList(activeWeddingId);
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
            subtitle="Start with the default Wedding Ration & Kirana list (110+ Hindi/English items) or create a custom list."
            actionTitle="Create Default Ration List"
            onAction={handleCreateDefaultList}
          />
        }
        renderItem={({ item }) => {
          const kindInfo = KIND_BADGE[item.kind];
          const progress =
            item.itemCount > 0 ? item.boughtCount / item.itemCount : 0;

          return (
            <Pressable
              onPress={() => router.push(`/grocery/${item.id}`)}
              android_ripple={{ color: palette.primarySoft }}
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
                  android_ripple={{ color: palette.dangerSoft, borderless: true }}
                >
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={20}
                    color={palette.textMuted}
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
                  color={palette.textSecondary}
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

            {kind !== 'general' ? (
              <Pressable
                onPress={() => setPrefillDefaults((v) => !v)}
                style={styles.prefillRow}
              >
                <MaterialCommunityIcons
                  name={prefillDefaults ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={22}
                  color={prefillDefaults ? palette.primary : palette.textSecondary}
                />
                <Text style={styles.prefillText}>
                  {kind === 'samagri'
                    ? 'Pre-fill default Pooja Samagri items'
                    : 'Pre-fill default Wedding Ration & Kirana items'}
                </Text>
              </Pressable>
            ) : null}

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

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  container: {
    paddingBottom: 0,
  },
  listGroup: {
    flexGrow: 0,
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  listContent: {
    paddingBottom: 96,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: Spacing.lg,
  },
  listRow: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: palette.surface,
    gap: Spacing.sm,
  },
  listRowPressed: {
    backgroundColor: palette.surfaceAlt,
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
    color: palette.text,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statsText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  costText: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.primary,
  },
  progressTrack: {
    height: 7,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
    backgroundColor: palette.success,
  },
  modalCard: {
    backgroundColor: palette.background,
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
    color: palette.text,
  },
  kindLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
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
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    alignItems: 'center',
  },
  kindBtnActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  kindBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  kindBtnTextActive: {
    color: palette.primary,
    fontWeight: '700',
  },
  prefillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  prefillText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: palette.text,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
});

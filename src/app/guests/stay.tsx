import React, { useCallback, useMemo, useState } from 'react';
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
import { Layout, Radius, Shadows, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  GuestRow,
  StayUnitWithStats,
  createStayUnit,
  listGuests,
  listStayUnits,
  softDeleteStayUnit,
} from '@/repositories/guestRepo';

export default function StayAllocationScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [units, setUnits] = useState<StayUnitWithStats[]>([]);
  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [modalVisible, setModalVisible] = useState(false);

  const [unitName, setUnitName] = useState('');
  const [unitLocation, setUnitLocation] = useState('');
  const [unitCapacity, setUnitCapacity] = useState('');
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeWeddingId) return;
    const [u, g] = await Promise.all([
      listStayUnits(activeWeddingId),
      listGuests(activeWeddingId),
    ]);
    setUnits(u);
    setGuests(g);
  }, [activeWeddingId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData, refreshTick])
  );

  const guestsByUnit = useMemo(() => {
    const map = new Map<string, GuestRow[]>();
    for (const g of guests) {
      if (!g.stayUnitId) continue;
      const arr = map.get(g.stayUnitId) ?? [];
      arr.push(g);
      map.set(g.stayUnitId, arr);
    }
    return map;
  }, [guests]);

  const handleCreateUnit = async () => {
    if (!activeWeddingId) return;
    const trimmed = unitName.trim();
    if (!trimmed) {
      setNameError('Room / Unit name is required');
      return;
    }
    const parsedCap = unitCapacity.trim() ? parseInt(unitCapacity.trim(), 10) : null;
    const capacity = parsedCap && Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : null;

    setSaving(true);
    try {
      await createStayUnit(activeWeddingId, {
        name: trimmed,
        location: unitLocation.trim() || null,
        capacity,
      });
      setUnitName('');
      setUnitLocation('');
      setUnitCapacity('');
      setNameError('');
      setModalVisible(false);
      bumpRefresh();
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = (unit: StayUnitWithStats) => {
    Alert.alert(
      'Remove Room / Unit',
      `Remove "${unit.name}"? Assigned guests will be unassigned.`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            await softDeleteStayUnit(unit.id);
            bumpRefresh();
            await loadData();
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer>
      <Stack.Screen options={{ title: t('guests.stayTitle') }} />

      <Button
        title={`+ ${t('guests.addStayUnit')}`}
        icon="bed-outline"
        onPress={() => setModalVisible(true)}
        style={styles.addBtn}
      />

      <FlatList
        data={units}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            icon="home-city-outline"
            title="No stay rooms or units yet"
            subtitle="Add hotel rooms, dharamshala halls, or guest houses to track capacity."
            actionTitle={t('guests.addStayUnit')}
            onAction={() => setModalVisible(true)}
          />
        }
        renderItem={({ item }) => {
          const assigned = guestsByUnit.get(item.id) ?? [];
          const hasCapacity = typeof item.capacity === 'number' && item.capacity > 0;
          const overCapacity = hasCapacity && item.totalHeads > item.capacity!;
          const progress = hasCapacity
            ? Math.min(1, item.totalHeads / item.capacity!)
            : 0;

          return (
            <Card
              style={styles.unitCard}
              accentColor={overCapacity ? palette.danger : palette.accent}
            >
              <View style={styles.unitHeader}>
                <View style={styles.unitTitleWrap}>
                  <Text style={styles.unitName}>{item.name}</Text>
                  {item.location ? (
                    <Text style={styles.unitLocation}>{item.location}</Text>
                  ) : null}
                </View>

                <View style={styles.unitActions}>
                  <Badge
                    label={
                      hasCapacity
                        ? `${item.totalHeads} / ${item.capacity} heads`
                        : `${item.totalHeads} heads`
                    }
                    tone={overCapacity ? 'danger' : 'info'}
                  />
                  <Pressable onPress={() => handleDeleteUnit(item)} hitSlop={8}>
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={20}
                      color={palette.textMuted}
                    />
                  </Pressable>
                </View>
              </View>

              {/* Capacity Progress Bar */}
              {hasCapacity ? (
                <View style={styles.progressSection}>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.round(progress * 100)}%`,
                          backgroundColor: overCapacity ? palette.danger : palette.success,
                        },
                      ]}
                    />
                  </View>
                  {overCapacity ? (
                    <View style={styles.warningRow}>
                      <MaterialCommunityIcons
                        name="alert-circle"
                        size={15}
                        color={palette.danger}
                      />
                      <Text style={styles.warningText}>
                        Over capacity by {item.totalHeads - item.capacity!} heads
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Assigned Guests */}
              <View style={styles.assignedSection}>
                <Text style={styles.assignedHeading}>
                  Assigned Guests ({assigned.length})
                </Text>
                {assigned.length === 0 ? (
                  <Text style={styles.noAssigned}>No guests assigned yet</Text>
                ) : (
                  assigned.map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => router.push(`/guests/form?id=${g.id}`)}
                      style={styles.assignedRow}
                    >
                      <View style={styles.assignedLeft}>
                        <MaterialCommunityIcons
                          name="account-outline"
                          size={16}
                          color={palette.textSecondary}
                        />
                        <Text style={styles.assignedName} numberOfLines={1}>
                          {g.name}
                        </Text>
                      </View>
                      <Text style={styles.assignedMeta}>
                        {g.partySize} {g.partySize === 1 ? 'head' : 'heads'}
                      </Text>
                    </Pressable>
                  ))
                )}
              </View>
            </Card>
          );
        }}
      />

      {/* Add Room / Unit Modal */}
      <KeyboardModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('guests.addStayUnit')}</Text>
              <Pressable onPress={() => setModalVisible(false)} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={24} color={palette.textSecondary} />
              </Pressable>
            </View>

            <FormField
              label="Room / Unit Name *"
              value={unitName}
              onChangeText={(v) => {
                setUnitName(v);
                if (nameError) setNameError('');
              }}
              placeholder="e.g. Room 101, Geeta Bhawan Hall"
              error={nameError}
            />

            <FormField
              label="Location (Optional)"
              value={unitLocation}
              onChangeText={setUnitLocation}
              placeholder="e.g. Hotel Surya, 1st Floor"
            />

            <FormField
              label={`${t('guests.capacity')} (Heads)`}
              value={unitCapacity}
              onChangeText={(v) => setUnitCapacity(v.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="e.g. 6"
            />

            <View style={styles.modalBtns}>
              <Button
                title={t('common.cancel')}
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={styles.modalBtn}
              />
              <Button
                title={t('common.save')}
                onPress={handleCreateUnit}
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
  addBtn: {
    marginBottom: Spacing.md,
  },
  listContent: {
    gap: Layout.cardGap,
    paddingBottom: Layout.stackBottom,
  },
  unitCard: {
    gap: Spacing.sm,
  },
  unitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  unitTitleWrap: {
    flex: 1,
  },
  unitName: {
    fontSize: 17,
    fontWeight: '700',
    color: palette.text,
  },
  unitLocation: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  unitActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  progressSection: {
    marginTop: Spacing.xs,
    gap: Layout.tightGap,
  },
  progressTrack: {
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  warningText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.danger,
  },
  assignedSection: {
    marginTop: Spacing.xs,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    gap: Layout.tightGap,
  },
  assignedHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  noAssigned: {
    fontSize: 13,
    color: palette.textMuted,
    fontStyle: 'italic',
  },
  assignedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  assignedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.tightGap,
    flex: 1,
  },
  assignedName: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.text,
    flexShrink: 1,
  },
  assignedMeta: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  modalCard: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
    ...Shadows.elevated,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: palette.text,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  modalBtn: {
    flex: 1,
  },
});

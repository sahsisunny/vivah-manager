import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { NativeFab } from '@/components/ui/NativeFab';
import { FormField } from '@/components/ui/FormField';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  deleteVehicle,
  listVehicles,
  upsertVehicle,
  VehicleItem,
} from '@/repositories/vehicleRepo';
import { formatPhoneDisplay, normalizeIndianPhone } from '@/utils/phone';

const PURPOSE_PRESETS = [
  'Baraat',
  'Station Pickup',
  'Airport Pickup',
  'VIP Car',
  'Tent / Luggage',
] as const;

function getVehicleIcon(purpose: string): keyof typeof MaterialCommunityIcons.glyphMap {
  const p = purpose.toLowerCase();
  if (p.includes('bus') || p.includes('baraat')) return 'bus';
  if (p.includes('luggage') || p.includes('tent') || p.includes('truck')) return 'truck-outline';
  if (p.includes('station') || p.includes('pickup') || p.includes('airport')) return 'van-utility';
  return 'car-side';
}

export default function VehiclesScreen() {
  const { activeWeddingId, refreshTick, bumpRefresh } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Add / Edit Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [purpose, setPurpose] = useState('Baraat');
  const [departureNote, setDepartureNote] = useState('');
  const [capacity, setCapacity] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeWeddingId) {
      setVehicles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const items = await listVehicles(activeWeddingId);
      setVehicles(items);
    } finally {
      setLoading(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const groupedVehicles = useMemo(() => {
    const groups = new Map<string, VehicleItem[]>();
    for (const v of vehicles) {
      const key = v.purpose.trim() || 'Other';
      const arr = groups.get(key) ?? [];
      arr.push(v);
      groups.set(key, arr);
    }
    return Array.from(groups.entries());
  }, [vehicles]);

  const openAddModal = () => {
    setEditingId(null);
    setName('');
    setVehicleNumber('');
    setDriverName('');
    setDriverPhone('');
    setPurpose('Baraat');
    setDepartureNote('');
    setCapacity('');
    setModalVisible(true);
  };

  const openEditModal = (item: VehicleItem) => {
    setEditingId(item.id);
    setName(item.name);
    setVehicleNumber(item.vehicleNumber);
    setDriverName(item.driverName);
    setDriverPhone(item.driverPhone);
    setPurpose(item.purpose);
    setDepartureNote(item.departureNote);
    setCapacity(item.capacity);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!activeWeddingId) return;
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter vehicle name (e.g. Innova Crysta, Baraat Bus).');
      return;
    }
    setSaving(true);
    try {
      const next = await upsertVehicle(activeWeddingId, {
        id: editingId ?? undefined,
        name,
        vehicleNumber,
        driverName,
        driverPhone,
        purpose,
        departureNote,
        capacity,
      });
      setVehicles(next);
      setModalVisible(false);
      bumpRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: VehicleItem) => {
    if (!activeWeddingId) return;
    Alert.alert(
      'Delete Vehicle',
      `Remove "${item.name}"${item.vehicleNumber ? ` (${item.vehicleNumber})` : ''}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const next = await deleteVehicle(activeWeddingId, item.id);
            setVehicles(next);
            bumpRefresh();
          },
        },
      ]
    );
  };

  const handleCall = (phone: string) => {
    const trimmed = phone.trim();
    if (!trimmed) {
      Alert.alert('No Phone Number', 'Add a driver phone number to call.');
      return;
    }
    const { normalized, isValid } = normalizeIndianPhone(trimmed);
    const dialNumber = isValid ? `+91${normalized}` : trimmed.replace(/\s+/g, '');
    Linking.openURL(`tel:${dialNumber}`).catch(() => {
      Alert.alert('Unable to Call', `Could not open dialer for ${trimmed}`);
    });
  };

  return (
    <ScreenContainer scroll>
      {!loading && vehicles.length === 0 ? (
        <EmptyState
          icon="bus"
          title="No Vehicles Added Yet"
          subtitle="Track Baraat buses, station/airport pickup cars, and driver contacts in one place."
          actionTitle="Add Vehicle"
          onAction={openAddModal}
        />
      ) : (
        <View style={styles.listWrap}>
          {/* Summary strip */}
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: palette.primarySoft, borderColor: palette.border },
            ]}
          >
            <MaterialCommunityIcons name="car-multiple" size={20} color={palette.primary} />
            <Text style={[styles.summaryText, { color: palette.primary }]}>
              {vehicles.length} {vehicles.length === 1 ? 'Vehicle' : 'Vehicles'} Assigned
            </Text>
          </View>

          {groupedVehicles.map(([groupTitle, items]) => (
            <View key={groupTitle} style={styles.groupBlock}>
              <Text style={styles.groupTitle}>{groupTitle}</Text>
              <View style={styles.groupCard}>
                {items.map((item, idx) => {
                  const titleText = item.vehicleNumber
                    ? `${item.name} • ${item.vehicleNumber}`
                    : item.name;
                  const subtitleParts = [
                    item.driverName,
                    item.purpose,
                    item.departureNote,
                  ].filter((part) => Boolean(part && part.trim().length > 0));
                  const subtitleText = subtitleParts.join(' • ');
                  const hasPhone = item.driverPhone.trim().length > 0;
                  const showDivider = idx < items.length - 1;

                  return (
                    <View key={item.id}>
                      <Pressable
                        onPress={() => openEditModal(item)}
                        android_ripple={{ color: palette.primarySoft }}
                        style={({ pressed }) => [
                          styles.row,
                          pressed && { backgroundColor: palette.surfaceAlt },
                        ]}
                      >
                        <View
                          style={[
                            styles.avatar,
                            { backgroundColor: palette.primarySoft },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={getVehicleIcon(item.purpose)}
                            size={22}
                            color={palette.primary}
                          />
                        </View>

                        <View style={styles.mid}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {titleText}
                          </Text>
                          {subtitleText ? (
                            <Text style={styles.rowSubtitle} numberOfLines={2}>
                              {subtitleText}
                            </Text>
                          ) : null}
                          <View style={styles.metaLine}>
                            {item.capacity ? (
                              <View
                                style={[
                                  styles.capacityPill,
                                  { backgroundColor: palette.accentSoft },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.capacityText,
                                    { color: palette.accent },
                                  ]}
                                >
                                  {item.capacity}
                                </Text>
                              </View>
                            ) : null}
                            {hasPhone ? (
                              <Text style={styles.phoneLabel}>
                                {formatPhoneDisplay(item.driverPhone)}
                              </Text>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.actions}>
                          <Pressable
                            onPress={() => handleCall(item.driverPhone)}
                            hitSlop={8}
                            accessibilityLabel={`Call ${item.driverName || item.name}`}
                            style={({ pressed }) => [
                              styles.iconBtn,
                              {
                                backgroundColor: hasPhone
                                  ? palette.successSoft
                                  : palette.surfaceAlt,
                                opacity: pressed ? 0.75 : 1,
                              },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name="phone"
                              size={18}
                              color={hasPhone ? palette.success : palette.textMuted}
                            />
                          </Pressable>

                          <Pressable
                            onPress={() => handleDelete(item)}
                            hitSlop={8}
                            accessibilityLabel={`Delete ${item.name}`}
                            style={({ pressed }) => [
                              styles.iconBtn,
                              {
                                backgroundColor: palette.dangerSoft,
                                opacity: pressed ? 0.75 : 1,
                              },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name="trash-can-outline"
                              size={18}
                              color={palette.danger}
                            />
                          </Pressable>
                        </View>
                      </Pressable>
                      {showDivider ? <View style={styles.divider} /> : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      )}

      <NativeFab
        icon="plus"
        onPress={openAddModal}
        accessibilityLabel="Add Vehicle"
      />

      {/* Add / Edit Modal */}
      <KeyboardModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
      >
        <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId ? 'Edit Vehicle' : 'Add Vehicle'}
              </Text>
              <Pressable onPress={() => setModalVisible(false)} hitSlop={10}>
                <MaterialCommunityIcons name="close" size={24} color={palette.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <FormField
                label="Vehicle Name *"
                placeholder="e.g. Innova Crysta, Baraat Deluxe Bus"
                value={name}
                onChangeText={setName}
              />

              <FormField
                label="Vehicle Number"
                placeholder="e.g. BR 01 AB 1234"
                value={vehicleNumber}
                onChangeText={setVehicleNumber}
                autoCapitalize="characters"
              />

              <Text style={styles.presetLabel}>Quick Purpose</Text>
              <View style={styles.presetRow}>
                {PURPOSE_PRESETS.map((preset) => {
                  const active = purpose.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => setPurpose(preset)}
                      style={[
                        styles.presetChip,
                        active && {
                          backgroundColor: palette.primarySoft,
                          borderColor: palette.primary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          active && { color: palette.primary, fontWeight: '700' },
                        ]}
                      >
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <FormField
                label="Purpose"
                placeholder="e.g. Baraat, Station Pickup, VIP"
                value={purpose}
                onChangeText={setPurpose}
              />

              <FormField
                label="Driver Name"
                placeholder="e.g. Ramesh Yadav"
                value={driverName}
                onChangeText={setDriverName}
              />

              <FormField
                label="Driver Phone"
                placeholder="e.g. 9876543210"
                value={driverPhone}
                onChangeText={setDriverPhone}
                keyboardType="phone-pad"
              />

              <FormField
                label="Capacity"
                placeholder="e.g. 7 Seater, 45 Seater Bus"
                value={capacity}
                onChangeText={setCapacity}
              />

              <FormField
                label="Departure / Pickup Note"
                placeholder="e.g. Departs 5:30 PM from Boring Road"
                value={departureNote}
                onChangeText={setDepartureNote}
                multiline
              />

              <View style={styles.modalActions}>
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setModalVisible(false)}
                  style={styles.modalBtn}
                />
                <Button
                  title={editingId ? 'Save Changes' : 'Add Vehicle'}
                  onPress={handleSave}
                  loading={saving}
                  style={styles.modalBtn}
                />
              </View>
            </ScrollView>
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  listWrap: {
    gap: Spacing.lg,
    paddingBottom: 96,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  summaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  groupBlock: {
    gap: Spacing.xs,
  },
  groupTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: Spacing.xs,
    marginBottom: 2,
  },
  groupCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: palette.border,
    ...Shadows.card,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    minHeight: 70,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  mid: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  rowSubtitle: {
    fontSize: 13,
    color: palette.textSecondary,
    lineHeight: 18,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  capacityPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  capacityText: {
    fontSize: 11,
    fontWeight: '700',
  },
  phoneLabel: {
    fontSize: 12,
    color: palette.textMuted,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginLeft: Spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 72,
  },
  modalSheet: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: palette.text,
  },
  presetLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
  },
  presetChipText: {
    fontSize: 12,
    color: palette.textSecondary,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  modalBtn: {
    flex: 1,
  },
});

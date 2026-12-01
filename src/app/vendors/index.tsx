import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { NativeFab } from '@/components/ui/NativeFab';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  createVendor,
  DEFAULT_SERVICE_TYPES,
  listServiceTypes,
  listVendors,
  saveServiceTypes,
  ServiceTypeOption,
  softDeleteVendor,
  updateVendor,
  VendorRow,
} from '@/repositories/vendorRepo';
import { formatPhoneDisplay, normalizeIndianPhone } from '@/utils/phone';
import { ContactPickerModal } from '@/components/guests/ContactPickerModal';

type ServiceTypeKey = string;

export default function VendorsScreen() {
  const { activeWeddingId, refreshTick, bumpRefresh } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceTypeOption[]>(DEFAULT_SERVICE_TYPES);
  const [typesModalVisible, setTypesModalVisible] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [editingTypeKey, setEditingTypeKey] = useState<string | null>(null);
  const [editingTypeLabel, setEditingTypeLabel] = useState('');
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState<ServiceTypeKey>('all');
  const [loading, setLoading] = useState(true);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<VendorRow | null>(null);
  const [name, setName] = useState('');
  const [serviceType, setServiceType] = useState<string>('tent');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [address, setAddress] = useState('');
  const [rating, setRating] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeWeddingId) return;
    setLoading(true);
    try {
      const [rows, types] = await Promise.all([
        listVendors(activeWeddingId),
        listServiceTypes(activeWeddingId),
      ]);
      setVendors(rows);
      setServiceTypes(types);
    } finally {
      setLoading(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (selectedType !== 'all' && (v.serviceType ?? 'other') !== selectedType) {
        return false;
      }
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        (v.serviceType ?? '').toLowerCase().includes(q) ||
        (v.phone ?? '').toLowerCase().includes(q) ||
        (v.address ?? '').toLowerCase().includes(q)
      );
    });
  }, [vendors, selectedType, search]);

  const openAddModal = () => {
    setEditingVendor(null);
    setName('');
    setServiceType('tent');
    setPhone('');
    setAltPhone('');
    setAddress('');
    setRating(0);
    setNotes('');
    setModalVisible(true);
  };

  const openEditModal = (v: VendorRow) => {
    setEditingVendor(v);
    setName(v.name);
    setServiceType(v.serviceType ?? 'other');
    setPhone(v.phone ?? '');
    setAltPhone(v.altPhone ?? '');
    setAddress(v.address ?? '');
    setRating(v.rating ?? 0);
    setNotes(v.notes ?? '');
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!activeWeddingId) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Validation', 'Please enter vendor name.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        serviceType: serviceType || 'other',
        phone: phone.trim() || null,
        altPhone: altPhone.trim() || null,
        address: address.trim() || null,
        rating: rating > 0 ? rating : null,
        notes: notes.trim() || null,
      };
      if (editingVendor) {
        await updateVendor(editingVendor.id, payload);
      } else {
        await createVendor(activeWeddingId, payload);
      }
      setModalVisible(false);
      bumpRefresh();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save vendor');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (v: VendorRow) => {
    Alert.alert(
      'Delete Vendor',
      `Move "${v.name}" to Trash? Linked expenses will remain intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await softDeleteVendor(v.id);
            bumpRefresh();
          },
        },
      ]
    );
  };

  const handleCall = (rawPhone: string | null) => {
    if (!rawPhone) return;
    const cleaned = rawPhone.replace(/[^\d+]/g, '');
    Linking.openURL(`tel:${cleaned}`).catch(() =>
      Alert.alert('Error', 'Unable to open phone dialer.')
    );
  };

  const handleWhatsApp = (rawPhone: string | null) => {
    if (!rawPhone) return;
    const { normalized, isValid } = normalizeIndianPhone(rawPhone);
    const waNumber = isValid ? `91${normalized}` : rawPhone.replace(/[^\d]/g, '');
    Linking.openURL(`https://wa.me/${waNumber}`).catch(() =>
      Alert.alert('Error', 'Unable to open WhatsApp.')
    );
  };

  const renderStars = (count: number | null) => {
    const val = count ?? 0;
    if (val <= 0) return null;
    return (
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <MaterialCommunityIcons
            key={idx}
            name={idx <= val ? 'star' : 'star-outline'}
            size={16}
            color={idx <= val ? palette.accent : palette.borderStrong}
          />
        ))}
      </View>
    );
  };

  return (
    <ScreenContainer>
      <View style={styles.topBar}>
        <View style={styles.searchWrap}>
          <MaterialCommunityIcons name="magnify" size={20} color={palette.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search vendors, service, city..."
            placeholderTextColor={palette.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}
      >
        {[{ key: 'all', label: 'All' }, ...serviceTypes].map((st) => {
          const active = selectedType === st.key;
          return (
            <Pressable
              key={st.key}
              onPress={() => setSelectedType(st.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {st.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setTypesModalVisible(true)}
          style={[styles.chip, { borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
        >
          <MaterialCommunityIcons name="pencil-outline" size={14} color={palette.primary} />
          <Text style={[styles.chipText, { color: palette.primary }]}>Edit Types</Text>
        </Pressable>
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        style={filtered.length > 0 ? styles.listGroup : undefined}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={loading}
        onRefresh={load}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        ListEmptyComponent={
          <EmptyState
            icon="store-outline"
            title="No Vendors Yet"
            subtitle="Add tent, halwai, DJ, photographer, and other wedding vendors."
            actionTitle="Add Vendor"
            onAction={openAddModal}
          />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openEditModal(item)}
            android_ripple={{ color: palette.primarySoft }}
            style={({ pressed }) => [styles.vendorRow, pressed && styles.vendorRowPressed]}
          >
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleWrap}>
                <Text style={styles.vendorName}>{item.name}</Text>
                <View style={styles.metaRow}>
                  <Badge
                    label={(item.serviceType ?? 'other').toUpperCase()}
                    tone="primary"
                  />
                  {renderStars(item.rating)}
                </View>
              </View>
              <View style={styles.cardActions}>
                <Pressable onPress={() => openEditModal(item)} hitSlop={8}>
                  <MaterialCommunityIcons
                    name="pencil-outline"
                    size={20}
                    color={palette.textSecondary}
                  />
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} hitSlop={8}>
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={20}
                    color={palette.danger}
                  />
                </Pressable>
              </View>
            </View>

            {item.phone ? (
              <Text style={styles.infoText}>
                Phone: {formatPhoneDisplay(item.phone)}
                {item.altPhone ? `  •  Alt: ${formatPhoneDisplay(item.altPhone)}` : ''}
              </Text>
            ) : null}
            {item.address ? (
              <Text style={styles.infoText}>Address: {item.address}</Text>
            ) : null}
            {item.notes ? (
              <Text style={styles.notesText}>{item.notes}</Text>
            ) : null}

            {item.phone ? (
              <View style={styles.contactRow}>
                <Pressable
                  style={[styles.contactBtn, styles.callBtn]}
                  android_ripple={{ color: palette.primarySoft }}
                  onPress={() => handleCall(item.phone)}
                >
                  <MaterialCommunityIcons name="phone" size={16} color={palette.primary} />
                  <Text style={styles.callBtnText}>Call</Text>
                </Pressable>
                <Pressable
                  style={[styles.contactBtn, styles.waBtn]}
                  android_ripple={{ color: palette.successSoft }}
                  onPress={() => handleWhatsApp(item.phone)}
                >
                  <MaterialCommunityIcons name="whatsapp" size={16} color={palette.success} />
                  <Text style={styles.waBtnText}>WhatsApp</Text>
                </Pressable>
              </View>
            ) : null}
          </Pressable>
        )}
      />

      <NativeFab onPress={openAddModal} accessibilityLabel="Add Vendor" />

      <KeyboardModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingVendor ? 'Edit Vendor' : 'Add Vendor'}
            </Text>
            <Pressable onPress={() => setModalVisible(false)} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={24} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {!editingVendor ? (
              <Button
                title="Pick from Phone Contacts"
                icon="contacts-outline"
                variant="outline"
                compact
                onPress={() => {
                  setModalVisible(false);
                  setTimeout(() => setContactPickerOpen(true), 200);
                }}
                style={{ marginBottom: Spacing.md }}
              />
            ) : null}

            <FormField
              label="Vendor / Shop Name *"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Sharma Tent House"
            />

            <Text style={styles.fieldLabel}>Service Type</Text>
            <View style={styles.modalChipsWrap}>
              {serviceTypes.map((st) => {
                const active = serviceType === st.key;
                return (
                  <Pressable
                    key={st.key}
                    onPress={() => setServiceType(st.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {st.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <FormField
              label="Phone"
              value={phone}
              onChangeText={setPhone}
              placeholder="10-digit mobile"
              keyboardType="phone-pad"
            />
            <FormField
              label="Alternate Phone"
              value={altPhone}
              onChangeText={setAltPhone}
              placeholder="Optional"
              keyboardType="phone-pad"
            />
            <FormField
              label="Address / Market"
              value={address}
              onChangeText={setAddress}
              placeholder="City / Market"
            />

            <Text style={styles.fieldLabel}>Rating</Text>
            <View style={styles.ratingPicker}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Pressable
                  key={star}
                  onPress={() => setRating(rating === star ? 0 : star)}
                  hitSlop={6}
                >
                  <MaterialCommunityIcons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={30}
                    color={star <= rating ? palette.accent : palette.borderStrong}
                  />
                </Pressable>
              ))}
            </View>

            <FormField
              label="Notes"
              value={notes}
              onChangeText={setNotes}
              placeholder="Package details, advance terms..."
              multiline
            />

            <View style={styles.modalFooter}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={styles.footerBtn}
              />
              <Button
                title={editingVendor ? 'Update' : 'Save'}
                onPress={handleSave}
                loading={saving}
                style={styles.footerBtn}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardModal>
      <ContactPickerModal
        visible={contactPickerOpen}
        multiSelect={false}
        onClose={() => {
          setContactPickerOpen(false);
          setTimeout(() => setModalVisible(true), 200);
        }}
        onSelectSingle={(c) => {
          setName(c.name);
          setPhone(c.phone);
        }}
      />

      {/* Manage Service Types Modal */}
      <KeyboardModal
        visible={typesModalVisible}
        onClose={() => setTypesModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Service Types</Text>
            <Pressable onPress={() => setTypesModalVisible(false)} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={24} color={palette.textSecondary} />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: Spacing.md, alignItems: 'center' }}>
            <TextInput
              style={[styles.searchInput, {
                flex: 1,
                backgroundColor: palette.background,
                borderWidth: 1,
                borderColor: palette.borderStrong,
                borderRadius: Radius.md,
                paddingHorizontal: 12,
                minHeight: 44,
              }]}
              value={newTypeName}
              onChangeText={setNewTypeName}
              placeholder="New type (e.g. Mehendi Artist)"
              placeholderTextColor={palette.textMuted}
            />
            <Button
              title="Add"
              compact
              onPress={async () => {
                if (!activeWeddingId) return;
                const label = newTypeName.trim();
                if (!label) return;
                const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                if (serviceTypes.some((s) => s.key === key)) {
                  Alert.alert('Duplicate', 'This service type already exists.');
                  return;
                }
                const next = [...serviceTypes, { key, label }];
                setServiceTypes(next);
                await saveServiceTypes(activeWeddingId, next);
                setNewTypeName('');
              }}
            />
          </View>

          <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
            {serviceTypes.map((st) => {
              const isEditingThis = editingTypeKey === st.key;
              return (
                <View
                  key={st.key}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 10,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.border,
                    gap: 8,
                  }}
                >
                  {isEditingThis ? (
                    <>
                      <TextInput
                        style={{
                          flex: 1,
                          backgroundColor: palette.background,
                          borderWidth: 1,
                          borderColor: palette.primary,
                          borderRadius: Radius.sm,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          fontSize: 15,
                          color: palette.text,
                        }}
                        value={editingTypeLabel}
                        onChangeText={setEditingTypeLabel}
                        autoFocus
                      />
                      <Button
                        title="Save"
                        compact
                        onPress={async () => {
                          if (!activeWeddingId) return;
                          const lbl = editingTypeLabel.trim();
                          if (!lbl) return;
                          const next = serviceTypes.map((item) =>
                            item.key === st.key ? { ...item, label: lbl } : item
                          );
                          setServiceTypes(next);
                          await saveServiceTypes(activeWeddingId, next);
                          setEditingTypeKey(null);
                        }}
                      />
                    </>
                  ) : (
                    <>
                      <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: palette.text }}>
                        {st.label}
                      </Text>
                      <Pressable
                        onPress={() => {
                          setEditingTypeKey(st.key);
                          setEditingTypeLabel(st.label);
                        }}
                        hitSlop={8}
                      >
                        <MaterialCommunityIcons name="pencil-outline" size={20} color={palette.textSecondary} />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          if (!activeWeddingId) return;
                          if (serviceTypes.length <= 1) {
                            Alert.alert('Cannot Delete', 'Keep at least one service type.');
                            return;
                          }
                          Alert.alert('Remove Service Type', `Remove "${st.label}"?`, [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Remove',
                              style: 'destructive',
                              onPress: async () => {
                                const next = serviceTypes.filter((item) => item.key !== st.key);
                                setServiceTypes(next);
                                await saveServiceTypes(activeWeddingId, next);
                                if (selectedType === st.key) setSelectedType('all');
                              },
                            },
                          ]);
                        }}
                        hitSlop={8}
                      >
                        <MaterialCommunityIcons name="trash-can-outline" size={20} color={palette.danger} />
                      </Pressable>
                    </>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 44,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: palette.text,
  },
  chipScroll: {
    maxHeight: 44,
    marginBottom: Spacing.md,
  },
  chipRow: {
    gap: Spacing.sm,
    alignItems: 'center',
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  chipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  chipTextActive: {
    color: palette.textInverse,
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
  vendorRow: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: palette.surface,
    gap: Spacing.xs,
  },
  vendorRowPressed: {
    backgroundColor: palette.surfaceAlt,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 6,
  },
  vendorName: {
    fontSize: 17,
    fontWeight: '700',
    color: palette.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  infoText: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  notesText: {
    fontSize: 13,
    color: palette.textMuted,
    fontStyle: 'italic',
    marginTop: 2,
  },
  contactRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  contactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  callBtn: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primarySoft,
  },
  callBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.primary,
  },
  waBtn: {
    backgroundColor: palette.successSoft,
    borderColor: palette.successSoft,
  },
  waBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.success,
  },
  modalCard: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    maxHeight: '88%',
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
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
  },
  modalChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  ratingPicker: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  footerBtn: {
    flex: 1,
  },
});


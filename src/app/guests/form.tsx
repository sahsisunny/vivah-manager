import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Radius, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { FormField } from '@/components/ui/FormField';
import { Button } from '@/components/ui/Button';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  RsvpStatus,
  StayUnitWithStats,
  createGuest,
  getGuest,
  listStayUnits,
  softDeleteGuest,
  updateGuest,
} from '@/repositories/guestRepo';
import { normalizeIndianPhone } from '@/utils/phone';
import { ContactPickerModal } from '@/components/guests/ContactPickerModal';

export default function GuestFormScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(id);

  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const guestSideMode = useAppStore((s) => s.guestSideMode);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const [village, setVillage] = useState('');
  const [side, setSide] = useState<'ladki' | 'ladka'>(
    guestSideMode === 'ladka' ? 'ladka' : 'ladki'
  );
  const [partySize, setPartySize] = useState(1);
  const [rsvp, setRsvp] = useState<RsvpStatus>('pending');
  const [stayUnitId, setStayUnitId] = useState<string | null>(null);
  const [pickupNote, setPickupNote] = useState('');
  const [notes, setNotes] = useState('');

  const [stayUnits, setStayUnits] = useState<StayUnitWithStats[]>([]);
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [contactModalVisible, setContactModalVisible] = useState(false);

  useEffect(() => {
    if (!activeWeddingId) return;
    listStayUnits(activeWeddingId).then(setStayUnits);

    if (id) {
      getGuest(id).then((g) => {
        if (!g) return;
        setName(g.name);
        setPhone(g.phone ?? '');
        setRelation(g.relation ?? '');
        setVillage(g.village ?? '');
        setSide(g.side);
        setPartySize(g.partySize);
        setRsvp(g.rsvp);
        setStayUnitId(g.stayUnitId ?? null);
        setPickupNote(g.pickupNote ?? '');
        setNotes(g.notes ?? '');
      });
    }
  }, [activeWeddingId, id]);

  const phoneCheck = useMemo(() => {
    const trimmed = phone.trim();
    if (!trimmed) return { empty: true, isValid: false, normalized: '' };
    return { empty: false, ...normalizeIndianPhone(trimmed) };
  }, [phone]);

  const handleSave = async () => {
    if (!activeWeddingId) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Guest / Family name is required');
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      const normalizedPhone = phoneCheck.empty
        ? null
        : phoneCheck.isValid
          ? phoneCheck.normalized
          : phone.trim();

      const payload = {
        name: trimmedName,
        phone: normalizedPhone,
        relation: relation.trim() || null,
        village: village.trim() || null,
        side,
        partySize: Math.max(1, partySize),
        rsvp,
        stayUnitId,
        pickupNote: pickupNote.trim() || null,
        notes: notes.trim() || null,
      };

      if (isEdit && id) {
        await updateGuest(id, payload);
      } else {
        await createGuest(activeWeddingId, payload);
      }
      bumpRefresh();
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!id) return;
    Alert.alert('Delete Guest', 'Move this guest to Trash?', [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await softDeleteGuest(id);
          bumpRefresh();
          router.back();
        },
      },
    ]);
  };

  return (
    <ScreenContainer scroll>
      <Stack.Screen options={{ title: isEdit ? 'Edit Guest' : t('guests.addGuest') }} />

      <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
        {!isEdit ? (
          <Button
            title="Pick from Contacts"
            icon="contacts-outline"
            variant="outline"
            compact
            onPress={() => setContactModalVisible(true)}
            style={{ flex: 1 }}
          />
        ) : null}
        {name.trim() || phone.trim() ? (
          <Button
            title="Copy Name & Number"
            icon="content-copy"
            variant="outline"
            compact
            onPress={async () => {
              const text = [name.trim(), phone.trim()].filter(Boolean).join(' - ');
              await Clipboard.setStringAsync(text);
              Alert.alert('Copied', text);
            }}
            style={{ flex: 1 }}
          />
        ) : null}
      </View>

      <FormField
        label="Guest / Family Name *"
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (nameError) setNameError('');
        }}
        placeholder="e.g. Rameshwar Prasad Ji"
        error={nameError}
      />

      <View style={styles.phoneSection}>
        <FormField
          label="Mobile Number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="10-digit Indian mobile"
        />
        {!phoneCheck.empty ? (
          <View style={styles.phoneStatusRow}>
            <MaterialCommunityIcons
              name={phoneCheck.isValid ? 'check-circle' : 'alert-circle'}
              size={16}
              color={phoneCheck.isValid ? palette.success : palette.warning}
            />
            <Text
              style={[
                styles.phoneStatusText,
                { color: phoneCheck.isValid ? palette.success : palette.warning },
              ]}
            >
              {phoneCheck.isValid
                ? `Valid Indian mobile (+91 ${phoneCheck.normalized})`
                : 'Enter a valid 10-digit mobile starting with 6-9'}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.rowTwo}>
        <View style={styles.halfCol}>
          <FormField
            label={t('guests.relation')}
            value={relation}
            onChangeText={setRelation}
            placeholder="e.g. Mama, Chacha"
          />
        </View>
        <View style={styles.halfCol}>
          <FormField
            label={t('guests.village')}
            value={village}
            onChangeText={setVillage}
            placeholder="e.g. Patna, Gaya"
          />
        </View>
      </View>

      {/* Side Picker (shown when managing Both sides) */}
      {guestSideMode === 'both' ? (
        <>
          <Text style={styles.label}>Side</Text>
          <View style={styles.segmentRow}>
            {(['ladki', 'ladka'] as const).map((opt) => {
              const active = side === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setSide(opt)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {opt === 'ladki' ? 'Ladki Wala' : 'Ladka Wala'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {/* Party Size Stepper */}
      <Text style={styles.label}>{t('guests.partySize')}</Text>
      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => setPartySize((p) => Math.max(1, p - 1))}
          style={styles.stepperBtn}
        >
          <MaterialCommunityIcons name="minus" size={22} color={palette.text} />
        </Pressable>
        <View style={styles.stepperValueWrap}>
          <Text style={styles.stepperValue}>{partySize}</Text>
          <Text style={styles.stepperUnit}>{partySize === 1 ? 'head' : 'heads'}</Text>
        </View>
        <Pressable
          onPress={() => setPartySize((p) => p + 1)}
          style={styles.stepperBtn}
        >
          <MaterialCommunityIcons name="plus" size={22} color={palette.text} />
        </Pressable>
      </View>

      {/* RSVP Picker */}
      <Text style={styles.label}>RSVP Status</Text>
      <View style={styles.segmentRow}>
        {(['pending', 'confirmed', 'declined'] as const).map((opt) => {
          const active = rsvp === opt;
          return (
            <Pressable
              key={opt}
              onPress={() => setRsvp(opt)}
              style={[styles.segmentBtn, active && styles.segmentBtnActive]}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Stay Unit Picker */}
      <View style={styles.stayHeaderRow}>
        <Text style={styles.label}>{t('guests.stayUnit')}</Text>
        <Pressable onPress={() => router.push('/guests/stay')} hitSlop={8}>
          <Text style={styles.manageRoomsLink}>Manage Rooms</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stayChipsRow}
        style={styles.stayChipsScroll}
      >
        <Pressable
          onPress={() => setStayUnitId(null)}
          style={[styles.stayChip, stayUnitId === null && styles.stayChipActive]}
        >
          <Text style={[styles.stayChipText, stayUnitId === null && styles.stayChipTextActive]}>
            Not Assigned
          </Text>
        </Pressable>
        {stayUnits.map((unit) => {
          const active = stayUnitId === unit.id;
          return (
            <Pressable
              key={unit.id}
              onPress={() => setStayUnitId(unit.id)}
              style={[styles.stayChip, active && styles.stayChipActive]}
            >
              <Text style={[styles.stayChipText, active && styles.stayChipTextActive]}>
                {unit.name}
                {unit.capacity ? ` (${unit.totalHeads}/${unit.capacity})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <FormField
        label={t('guests.pickupNote')}
        value={pickupNote}
        onChangeText={setPickupNote}
        placeholder="e.g. Arriving by 6 PM train, needs car pickup"
      />

      <FormField
        label={t('common.notes')}
        value={notes}
        onChangeText={setNotes}
        placeholder="Any dietary or special notes..."
        multiline
        numberOfLines={3}
        style={styles.notesInput}
      />

      <Button
        title={t('common.save')}
        onPress={handleSave}
        loading={saving}
        style={styles.saveBtn}
      />

      {isEdit ? (
        <Button
          title={t('common.delete')}
          variant="danger"
          icon="trash-can-outline"
          onPress={handleDelete}
          style={styles.deleteBtn}
        />
      ) : null}
      <ContactPickerModal
        visible={contactModalVisible}
        multiSelect={false}
        onClose={() => setContactModalVisible(false)}
        onSelectSingle={(c) => {
          setName(c.name);
          setPhone(c.phone);
          setNameError('');
        }}
      />
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  phoneSection: {
    marginBottom: Spacing.xs,
  },
  phoneStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.md,
  },
  phoneStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rowTwo: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfCol: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  segmentTextActive: {
    color: palette.primary,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    marginBottom: Spacing.md,
    overflow: 'hidden',
  },
  stepperBtn: {
    width: 56,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceAlt,
  },
  stepperValueWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 6,
  },
  stepperValue: {
    fontSize: 20,
    fontWeight: '800',
    color: palette.text,
  },
  stepperUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  stayHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  manageRoomsLink: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.primary,
    marginBottom: 6,
  },
  stayChipsScroll: {
    flexGrow: 0,
    marginBottom: Spacing.md,
  },
  stayChipsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stayChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
  },
  stayChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  stayChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  stayChipTextActive: {
    color: palette.textInverse,
  },
  notesInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  saveBtn: {
    marginTop: Spacing.sm,
  },
  deleteBtn: {
    marginTop: Spacing.sm,
  },
});

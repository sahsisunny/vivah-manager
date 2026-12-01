import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { NativeFab } from '@/components/ui/NativeFab';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  GuestRow,
  GuestSummary,
  RsvpStatus,
  createGuest,
  getGuestSummary,
  listGuests,
  setRsvp,
} from '@/repositories/guestRepo';
import { formatPhoneDisplay, normalizeIndianPhone } from '@/utils/phone';
import { ContactPickerModal } from '@/components/guests/ContactPickerModal';
import { GuestMeta, getGuestMetaMap, toggleGuestMeta } from '@/repositories/guestMetaRepo';

type FilterKey = 'all' | 'ladki' | 'ladka' | 'confirmed' | 'pending';

const NEXT_RSVP: Record<RsvpStatus, RsvpStatus> = {
  pending: 'confirmed',
  confirmed: 'declined',
  declined: 'pending',
};

const RSVP_BADGE: Record<RsvpStatus, { tone: BadgeTone; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = {
  confirmed: { tone: 'success', label: 'Confirmed', icon: 'check-circle-outline' },
  pending: { tone: 'warning', label: 'Pending', icon: 'clock-outline' },
  declined: { tone: 'danger', label: 'Declined', icon: 'close-circle-outline' },
};

export default function GuestsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const guestSideMode = useAppStore((s) => s.guestSideMode);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [summary, setSummary] = useState<GuestSummary>({
    families: 0,
    totalHeads: 0,
    confirmedHeads: 0,
  });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteSide, setPasteSide] = useState<'ladki' | 'ladka'>(
    guestSideMode === 'ladka' ? 'ladka' : 'ladki'
  );
  const [importing, setImporting] = useState(false);
  const [metaMap, setMetaMap] = useState<Record<string, GuestMeta>>({});

  const loadData = useCallback(async () => {
    if (!activeWeddingId) return;
    const [list, sum, meta] = await Promise.all([
      listGuests(activeWeddingId),
      getGuestSummary(activeWeddingId),
      getGuestMetaMap(activeWeddingId),
    ]);
    setGuests(list);
    setSummary(sum);
    setMetaMap(meta);
  }, [activeWeddingId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData, refreshTick])
  );

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      if (guestSideMode !== 'both' && g.side !== guestSideMode) return false;
      if (filter === 'ladki' && g.side !== 'ladki') return false;
      if (filter === 'ladka' && g.side !== 'ladka') return false;
      if (filter === 'confirmed' && g.rsvp !== 'confirmed') return false;
      if (filter === 'pending' && g.rsvp !== 'pending') return false;

      if (!q) return true;
      const nameMatch = g.name.toLowerCase().includes(q);
      const phoneMatch = (g.phone ?? '').toLowerCase().includes(q);
      const villageMatch = (g.village ?? '').toLowerCase().includes(q);
      const relationMatch = (g.relation ?? '').toLowerCase().includes(q);
      return nameMatch || phoneMatch || villageMatch || relationMatch;
    });
  }, [guests, filter, search, guestSideMode]);

  const handleCycleRsvp = async (item: GuestRow) => {
    const next = NEXT_RSVP[item.rsvp];
    await setRsvp(item.id, next);
    bumpRefresh();
    await loadData();
  };

  const filterChips: Array<{ key: FilterKey; label: string }> =
    guestSideMode === 'both'
      ? [
          { key: 'all', label: t('common.all') },
          { key: 'ladki', label: 'Ladki' },
          { key: 'ladka', label: 'Ladka' },
          { key: 'confirmed', label: t('guests.confirmed') },
          { key: 'pending', label: t('guests.pending') },
        ]
      : [
          { key: 'all', label: t('common.all') },
          { key: 'confirmed', label: t('guests.confirmed') },
          { key: 'pending', label: t('guests.pending') },
        ];

  return (
    <ScreenContainer safeTop headerTitle={t('guests.title')} contentStyle={styles.container}>
      {/* Top Actions */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginBottom: Spacing.md }}
        contentContainerStyle={{ gap: Spacing.sm }}
      >
        <Button
          title="Contacts"
          icon="contacts-outline"
          variant="outline"
          onPress={() => setContactPickerOpen(true)}
          compact
        />
        <Button
          title="Paste / Copy"
          icon="content-copy"
          variant="outline"
          onPress={() => setPasteModalOpen(true)}
          compact
        />
        <Button
          title="Stay Rooms"
          icon="bed-outline"
          variant="outline"
          onPress={() => router.push('/guests/stay')}
          compact
        />
      </ScrollView>

      {/* Summary Strip */}
      <Card style={styles.summaryCard} padded={false}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{summary.families}</Text>
            <Text style={styles.summaryLabel}>{t('guests.families')}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{summary.totalHeads}</Text>
            <Text style={styles.summaryLabel}>{t('guests.totalHeads')}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: palette.success }]}>
              {summary.confirmedHeads}
            </Text>
            <Text style={styles.summaryLabel}>{t('today.confirmedHeads')}</Text>
          </View>
        </View>
      </Card>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={20} color={palette.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, phone, village..."
          placeholderTextColor={palette.textMuted}
        />
        {search.length > 0 ? (
          <Pressable onPress={() => setSearch('')} hitSlop={8}>
            <MaterialCommunityIcons name="close-circle" size={18} color={palette.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsRow}
      >
        {filterChips.map((chip) => {
          const active = filter === chip.key;
          return (
            <Pressable
              key={chip.key}
              onPress={() => setFilter(chip.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Guest List */}
      <FlatList
        data={filteredGuests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            icon="account-group-outline"
            title="No guests found"
            subtitle={
              guests.length === 0
                ? 'Add families and track RSVPs, party size, and room allocation.'
                : 'Try clearing your search or changing the filter.'
            }
            actionTitle={guests.length === 0 ? t('guests.addGuest') : undefined}
            onAction={guests.length === 0 ? () => router.push('/guests/form') : undefined}
          />
        }
        renderItem={({ item, index }) => {
          const rsvpInfo = RSVP_BADGE[item.rsvp];
          const metaParts = [
            item.side === 'ladki' ? 'Ladki' : 'Ladka',
            item.relation,
            item.village,
          ].filter(Boolean);
          const initial = (item.name.trim()[0] ?? 'G').toUpperCase();
          const avatarBg =
            item.side === 'ladki' ? palette.primarySoft : palette.accentSoft;
          const avatarFg =
            item.side === 'ladki' ? palette.primary : palette.gold;

          return (
            <View>
              <Pressable
                onPress={() => router.push(`/guests/form?id=${item.id}`)}
                android_ripple={{ color: palette.primarySoft }}
                style={({ pressed }) => [
                  styles.waRow,
                  index === 0 && styles.waRowFirst,
                  index === filteredGuests.length - 1 && styles.waRowLast,
                  pressed && { backgroundColor: palette.surfaceAlt },
                ]}
              >
                <View style={[styles.waAvatar, { backgroundColor: avatarBg }]}>
                  <Text style={[styles.waAvatarText, { color: avatarFg }]}>
                    {initial}
                  </Text>
                </View>

                <View style={styles.waMid}>
                  <Text style={styles.guestName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.metaText} numberOfLines={1}>
                    {metaParts.join(' • ')}
                    {item.phone ? ` • ${formatPhoneDisplay(item.phone)}` : ''}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                    <Pressable
                      onPress={async () => {
                        if (!activeWeddingId) return;
                        const next = await toggleGuestMeta(activeWeddingId, item.id, 'cardGiven');
                        setMetaMap(next);
                      }}
                      hitSlop={4}
                      style={[
                        styles.miniMetaPill,
                        metaMap[item.id]?.cardGiven && styles.miniMetaPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniMetaText,
                          metaMap[item.id]?.cardGiven && styles.miniMetaTextActive,
                        ]}
                      >
                        {metaMap[item.id]?.cardGiven ? '✓ Card' : 'Card'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        if (!activeWeddingId) return;
                        const next = await toggleGuestMeta(activeWeddingId, item.id, 'arrived');
                        setMetaMap(next);
                      }}
                      hitSlop={4}
                      style={[
                        styles.miniMetaPill,
                        metaMap[item.id]?.arrived && styles.miniMetaPillArrived,
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniMetaText,
                          metaMap[item.id]?.arrived && styles.miniMetaTextArrived,
                        ]}
                      >
                        {metaMap[item.id]?.arrived ? '✓ Arrived' : 'Arrived'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.rightCol}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.partyText}>
                      {item.partySize} {item.partySize === 1 ? 'head' : 'heads'}
                    </Text>
                    <Pressable
                      onPress={async () => {
                        const text = [
                          item.name,
                          item.phone ? formatPhoneDisplay(item.phone) : '',
                        ]
                          .filter(Boolean)
                          .join(' - ');
                        await Clipboard.setStringAsync(text);
                        Alert.alert('Copied', text);
                      }}
                      hitSlop={8}
                    >
                      <MaterialCommunityIcons
                        name="content-copy"
                        size={16}
                        color={palette.textMuted}
                      />
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => handleCycleRsvp(item)}
                    hitSlop={6}
                    style={({ pressed }) => [pressed && { opacity: 0.75 }]}
                  >
                    <Badge label={rsvpInfo.label} tone={rsvpInfo.tone} />
                  </Pressable>
                </View>
              </Pressable>
              {index < filteredGuests.length - 1 ? (
                <View style={styles.waDivider} />
              ) : null}
            </View>
          );
        }}
      />

      <NativeFab inTab onPress={() => router.push('/guests/form')} />

      <ContactPickerModal
        visible={contactPickerOpen}
        multiSelect
        onClose={() => setContactPickerOpen(false)}
        onSelectMultiple={async (selected, side) => {
          if (!activeWeddingId || selected.length === 0) return;
          for (const c of selected) {
            await createGuest(activeWeddingId, {
              name: c.name,
              phone: c.phone || null,
              side,
              partySize: 1,
              rsvp: 'pending',
            });
          }
          bumpRefresh();
          Alert.alert('Added', `${selected.length} guest(s) added from Contacts.`);
        }}
      />

      <KeyboardModal
        visible={pasteModalOpen}
        align="center"
        onClose={() => setPasteModalOpen(false)}
      >
        <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Paste or Copy Guests</Text>
            <Text style={styles.modalSub}>
              Paste one guest per line: Name, Phone, Village
            </Text>
            {guestSideMode === 'both' ? (
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                {(['ladki', 'ladka'] as const).map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => setPasteSide(s)}
                    style={[styles.chip, pasteSide === s && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, pasteSide === s && styles.chipTextActive]}>
                      {s === 'ladki' ? 'Ladki Wala' : 'Ladka Wala'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <TextInput
              style={styles.pasteInput}
              value={pasteText}
              onChangeText={setPasteText}
              multiline
              placeholder={'Ramesh Ji, 9876543210, Patna\nSuresh Sharma, 9123456789, Gaya'}
              placeholderTextColor={palette.textMuted}
              textAlignVertical="top"
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <Button
                title="Copy List"
                icon="content-copy"
                variant="outline"
                compact
                onPress={async () => {
                  const lines = filteredGuests.map((g) =>
                    [g.name, g.phone ? formatPhoneDisplay(g.phone) : '', g.village ?? '']
                      .filter(Boolean)
                      .join(', ')
                  );
                  if (lines.length === 0) {
                    Alert.alert('Empty', 'No guests to copy.');
                    return;
                  }
                  await Clipboard.setStringAsync(lines.join('\n'));
                  Alert.alert('Copied', `${lines.length} guest(s) copied to clipboard.`);
                }}
                style={{ flex: 1 }}
              />
              <Button
                title="Add Pasted"
                icon="account-plus"
                compact
                loading={importing}
                onPress={async () => {
                  if (!activeWeddingId) return;
                  const rows = pasteText
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  if (rows.length === 0) {
                    setPasteModalOpen(false);
                    return;
                  }
                  setImporting(true);
                  try {
                    let count = 0;
                    for (const row of rows) {
                      const parts = row.split(',').map((p) => p.trim());
                      const gName = parts[0];
                      if (!gName) continue;
                      const rawPhone = parts[1] ?? '';
                      const norm = normalizeIndianPhone(rawPhone);
                      await createGuest(activeWeddingId, {
                        name: gName,
                        phone: rawPhone ? (norm.isValid ? norm.normalized : rawPhone) : null,
                        village: parts[2] || null,
                        side: pasteSide,
                        partySize: 1,
                        rsvp: 'pending',
                      });
                      count++;
                    }
                    setPasteText('');
                    setPasteModalOpen(false);
                    bumpRefresh();
                    Alert.alert('Imported', `${count} guest(s) added.`);
                  } finally {
                    setImporting(false);
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
            <Button
              title="Close"
              variant="ghost"
              compact
              onPress={() => setPasteModalOpen(false)}
              style={{ marginTop: 6 }}
            />
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  container: {
    paddingBottom: 0,
  },
  topActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  topBtnPrimary: {
    flex: 1,
  },
  topBtnOutline: {
    flex: 1,
  },
  summaryCard: {
    marginBottom: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
    color: palette.text,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: palette.border,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 44,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: palette.text,
    paddingVertical: 0,
  },
  chipsScroll: {
    flexGrow: 0,
    marginBottom: Spacing.md,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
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
  listContent: {
    paddingBottom: 150,
    gap: Spacing.sm,
  },
  guestCard: {
    ...Shadows.card,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  guestName: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
    flexShrink: 1,
  },
  metaText: {
    fontSize: 13,
    color: palette.textSecondary,
  },
  phoneText: {
    fontSize: 12,
    color: palette.textMuted,
    fontWeight: '500',
  },
  rightCol: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  partyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  partyText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  rsvpBtn: {
    alignSelf: 'flex-end',
  },
  waRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  waRowFirst: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  waRowLast: {
    borderBottomLeftRadius: Radius.lg,
    borderBottomRightRadius: Radius.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  waAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  waAvatarText: {
    fontSize: 18,
    fontWeight: '800',
  },
  waMid: {
    flex: 1,
    gap: 2,
    marginRight: Spacing.sm,
  },
  waDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 70,
  },
  modalCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    ...Shadows.elevated,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.text,
  },
  modalSub: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  pasteInput: {
    minHeight: 120,
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    padding: Spacing.md,
    fontSize: 14,
    color: palette.text,
  },
  miniMetaPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surfaceAlt,
  },
  miniMetaPillActive: {
    borderColor: palette.accent,
    backgroundColor: palette.accentSoft,
  },
  miniMetaPillArrived: {
    borderColor: palette.success,
    backgroundColor: palette.successSoft,
  },
  miniMetaText: {
    fontSize: 11,
    fontWeight: '700',
    color: palette.textMuted,
  },
  miniMetaTextActive: {
    color: palette.gold,
  },
  miniMetaTextArrived: {
    color: palette.success,
  },
});

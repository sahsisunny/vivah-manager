import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { PinLockModal } from '@/components/ui/PinLockModal';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { authenticateBiometric, hasPin, verifyPin } from '@/adapters/auth';
import { getSetting } from '@/repositories/weddingRepo';
import {
  ReturnListItem,
  VyavharDirection,
  VyavharEntryRow,
  VyavharKind,
  VyavharSummary,
  createEntry,
  getReturnList,
  getVyavharSummary,
  listEntries,
  softDeleteEntry,
  updateEntry,
} from '@/repositories/vyavharRepo';
import { formatRupees, paiseToRupeesNumber, parseRupeesToPaise } from '@/utils/money';
import { formatDateShort } from '@/utils/dates';

type TabKey = 'entry' | 'register' | 'return';
const TAB_KEYS: TabKey[] = ['entry', 'register', 'return'];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function VyavharScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const vyavharUnlocked = useAppStore((s) => s.vyavharUnlocked);
  const setVyavharUnlocked = useAppStore((s) => s.setVyavharUnlocked);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [lockRequired, setLockRequired] = useState(false);
  const [lockChecked, setLockChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('entry');

  // Quick Entry state
  const [direction, setDirection] = useState<VyavharDirection>('received');
  const [kind, setKind] = useState<VyavharKind>('cash');
  const [personName, setPersonName] = useState('');
  const [village, setVillage] = useState('');
  const [relation, setRelation] = useState('');
  const [amountText, setAmountText] = useState('');
  const [giftDesc, setGiftDesc] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [savedBanner, setSavedBanner] = useState('');
  const [saving, setSaving] = useState(false);

  // Register & Return List state
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<VyavharEntryRow[]>([]);
  const [summary, setSummary] = useState<VyavharSummary>({
    totalReceivedPaise: 0,
    totalGivenPaise: 0,
    netPaise: 0,
    giftCount: 0,
  });
  const [returnList, setReturnList] = useState<ReturnListItem[]>([]);

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<VyavharEntryRow | null>(null);
  const [editPersonName, setEditPersonName] = useState('');
  const [editVillage, setEditVillage] = useState('');
  const [editRelation, setEditRelation] = useState('');
  const [editDirection, setEditDirection] = useState<VyavharDirection>('received');
  const [editKind, setEditKind] = useState<VyavharKind>('cash');
  const [editAmountText, setEditAmountText] = useState('');
  const [editGiftDesc, setEditGiftDesc] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [settingVal, pinExists] = await Promise.all([
        getSetting('vyavhar_lock_enabled'),
        hasPin(),
      ]);
      const enabled = (settingVal === 'true' || settingVal === '1') && pinExists;
      if (mounted) {
        setLockRequired(enabled);
        setLockChecked(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    if (!activeWeddingId) return;
    const [list, sum, ret] = await Promise.all([
      listEntries(activeWeddingId, search),
      getVyavharSummary(activeWeddingId),
      getReturnList(activeWeddingId),
    ]);
    setEntries(list);
    setSummary(sum);
    setReturnList(ret);
  }, [activeWeddingId, search]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData, refreshTick])
  );

  const handleSaveAndNext = async () => {
    if (!activeWeddingId) return;
    const trimmedName = personName.trim();
    if (!trimmedName) {
      setFormError('Person name is required');
      return;
    }

    let amountPaise = 0;
    if (kind === 'cash') {
      const parsed = parseRupeesToPaise(amountText);
      if (!parsed || parsed <= 0) {
        setFormError('Enter a valid amount in rupees');
        return;
      }
      amountPaise = parsed;
    } else if (!giftDesc.trim()) {
      setFormError('Enter gift description');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      await createEntry(activeWeddingId, {
        personName: trimmedName,
        village: village.trim() || null,
        relation: relation.trim() || null,
        direction,
        kind,
        amountPaise,
        giftDesc: kind === 'gift' ? giftDesc.trim() : null,
        entryDate: Date.now(),
        notes: notes.trim() || null,
      });

      // Reset fields for rapid next entry while keeping direction & kind
      setPersonName('');
      setVillage('');
      setRelation('');
      setAmountText('');
      setGiftDesc('');
      setNotes('');
      setSavedBanner(`Saved entry for ${trimmedName}`);
      setTimeout(() => setSavedBanner(''), 2500);

      bumpRefresh();
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = (entry: VyavharEntryRow) => {
    Alert.alert('Delete Entry', `Remove entry for ${entry.personName}?`, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await softDeleteEntry(entry.id);
          bumpRefresh();
          await loadData();
        },
      },
    ]);
  };

  const openEditModal = (entry: VyavharEntryRow) => {
    setEditingEntry(entry);
    setEditPersonName(entry.personName);
    setEditVillage(entry.village ?? '');
    setEditRelation(entry.relation ?? '');
    setEditDirection(entry.direction);
    setEditKind(entry.kind);
    setEditAmountText(
      entry.amountPaise > 0
        ? String(Math.round(paiseToRupeesNumber(entry.amountPaise)))
        : ''
    );
    setEditGiftDesc(entry.giftDesc ?? '');
    setEditNotes(entry.notes ?? '');
    setEditError('');
  };

  const handleSaveEdit = async () => {
    if (!editingEntry) return;
    const trimmedName = editPersonName.trim();
    if (!trimmedName) {
      setEditError('Person name is required');
      return;
    }

    let amountPaise = 0;
    if (editKind === 'cash') {
      const parsed = parseRupeesToPaise(editAmountText);
      if (!parsed || parsed <= 0) {
        setEditError('Enter a valid amount in rupees');
        return;
      }
      amountPaise = parsed;
    } else if (!editGiftDesc.trim()) {
      setEditError('Enter gift description');
      return;
    }

    setEditError('');
    setEditSaving(true);
    try {
      await updateEntry(editingEntry.id, {
        personName: trimmedName,
        village: editVillage.trim() || null,
        relation: editRelation.trim() || null,
        direction: editDirection,
        kind: editKind,
        amountPaise,
        giftDesc: editKind === 'gift' ? editGiftDesc.trim() : null,
        notes: editNotes.trim() || null,
      });
      setEditingEntry(null);
      bumpRefresh();
      await loadData();
    } finally {
      setEditSaving(false);
    }
  };

  const showPinModal = lockChecked && lockRequired && !vyavharUnlocked;

  return (
    <ScreenContainer contentStyle={styles.container}>
      <Stack.Screen options={{ title: t('vyavhar.title') }} />

      <PinLockModal
        visible={showPinModal}
        title="Vyavhar Locked"
        subtitle="Enter PIN to view Vyavhar / Nyota"
        onVerify={verifyPin}
        onBiometric={authenticateBiometric}
        onSuccess={() => setVyavharUnlocked(true)}
        onCancel={() => router.back()}
      />

      {/* Segmented Tabs */}
      <NativeSegmentedControl
        values={[t('vyavhar.quickEntry'), t('vyavhar.register'), t('vyavhar.returnList')]}
        selectedIndex={TAB_KEYS.indexOf(activeTab)}
        onChange={(idx) => setActiveTab(TAB_KEYS[idx] ?? 'entry')}
      />

      {/* TAB 1: QUICK ENTRY */}
      {activeTab === 'entry' ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollPad}
          >
            {savedBanner ? (
              <View style={styles.savedBanner}>
                <MaterialCommunityIcons
                  name="check-circle"
                  size={18}
                  color={palette.success}
                />
                <Text style={styles.savedBannerText}>{savedBanner}</Text>
              </View>
            ) : null}

            <Card style={styles.entryCard}>
              {/* Direction */}
              <Text style={styles.fieldLabel}>Direction</Text>
              <View style={styles.toggleRow}>
                {(['received', 'given'] as const).map((dir) => {
                  const active = direction === dir;
                  return (
                    <Pressable
                      key={dir}
                      onPress={() => setDirection(dir)}
                      style={[
                        styles.toggleBtn,
                        active && {
                          backgroundColor:
                            dir === 'received' ? palette.successSoft : palette.warningSoft,
                          borderColor:
                            dir === 'received' ? palette.success : palette.warning,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={dir === 'received' ? 'arrow-down-left' : 'arrow-up-right'}
                        size={18}
                        color={
                          active
                            ? dir === 'received'
                              ? palette.success
                              : palette.warning
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.toggleText,
                          active && {
                            color: dir === 'received' ? palette.success : palette.warning,
                            fontWeight: '700',
                          },
                        ]}
                      >
                        {dir === 'received' ? t('vyavhar.received') : t('vyavhar.given')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Kind */}
              <Text style={styles.fieldLabel}>Type</Text>
              <View style={styles.toggleRow}>
                {(['cash', 'gift'] as const).map((k) => {
                  const active = kind === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => setKind(k)}
                      style={[styles.toggleBtn, active && styles.toggleBtnPrimary]}
                    >
                      <MaterialCommunityIcons
                        name={k === 'cash' ? 'cash' : 'gift-outline'}
                        size={18}
                        color={active ? palette.primary : palette.textSecondary}
                      />
                      <Text
                        style={[
                          styles.toggleText,
                          active && { color: palette.primary, fontWeight: '700' },
                        ]}
                      >
                        {k === 'cash' ? t('vyavhar.cash') : t('vyavhar.gift')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <FormField
                label={`${t('vyavhar.personName')} *`}
                value={personName}
                onChangeText={(v) => {
                  setPersonName(v);
                  if (formError) setFormError('');
                }}
                placeholder="e.g. Suresh Yadav Ji"
              />

              <View style={styles.rowTwo}>
                <View style={styles.halfCol}>
                  <FormField
                    label="Village / City"
                    value={village}
                    onChangeText={setVillage}
                    placeholder="e.g. Hajipur"
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormField
                    label="Relation"
                    value={relation}
                    onChangeText={setRelation}
                    placeholder="e.g. Mama, Samdhi"
                  />
                </View>
              </View>

              {kind === 'cash' ? (
                <MoneyInput
                  label="Amount (₹)"
                  valueRupeesText={amountText}
                  onChangeRupeesText={(v) => {
                    setAmountText(v);
                    if (formError) setFormError('');
                  }}
                  placeholder="501"
                />
              ) : (
                <FormField
                  label={`${t('vyavhar.giftDesc')} *`}
                  value={giftDesc}
                  onChangeText={(v) => {
                    setGiftDesc(v);
                    if (formError) setFormError('');
                  }}
                  placeholder="e.g. Gold Ring, Saree, Dinner Set"
                />
              )}

              <FormField
                label={t('common.notes')}
                value={notes}
                onChangeText={setNotes}
                placeholder="Optional note..."
              />

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <Button
                title={t('vyavhar.saveAndNext')}
                icon="check-circle-outline"
                onPress={handleSaveAndNext}
                loading={saving}
                style={styles.saveBtn}
              />
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}

      {/* TAB 2: REGISTER */}
      {activeTab === 'register' ? (
        <View style={styles.flex}>
          <Card style={styles.summaryCard} padded={false}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Received</Text>
                <Text style={[styles.summaryVal, { color: palette.success }]}>
                  {formatRupees(summary.totalReceivedPaise)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Given</Text>
                <Text style={[styles.summaryVal, { color: palette.warning }]}>
                  {formatRupees(summary.totalGivenPaise)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Net</Text>
                <Text
                  style={[
                    styles.summaryVal,
                    { color: summary.netPaise >= 0 ? palette.primary : palette.danger },
                  ]}
                >
                  {formatRupees(summary.netPaise)}
                </Text>
              </View>
            </View>
          </Card>

          <View style={styles.searchWrap}>
            <MaterialCommunityIcons name="magnify" size={20} color={palette.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search person, village, gift..."
              placeholderTextColor={palette.textMuted}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={18}
                  color={palette.textMuted}
                />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={entries}
            keyExtractor={(item) => item.id}
            style={entries.length > 0 ? styles.groupedList : undefined}
            contentContainerStyle={
              entries.length > 0 ? styles.groupedListContent : styles.emptyListContent
            }
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={styles.hairlineDivider} />}
            ListEmptyComponent={
              <EmptyState
                icon="notebook-outline"
                title="No Vyavhar entries yet"
                subtitle="Use Quick Entry to log cash shagun or gifts received and given."
                actionTitle={t('vyavhar.quickEntry')}
                onAction={() => setActiveTab('entry')}
              />
            }
            renderItem={({ item }) => {
              const isReceived = item.direction === 'received';
              const meta = [
                isReceived ? 'Received' : 'Given',
                item.village,
                item.relation,
                item.entryDate ? formatDateShort(item.entryDate) : null,
              ]
                .filter(Boolean)
                .join(' • ');
              return (
                <Pressable
                  onPress={() => openEditModal(item)}
                  android_ripple={{ color: palette.primarySoft }}
                  style={({ pressed }) => [
                    styles.waRow,
                    pressed && { backgroundColor: palette.surfaceAlt },
                  ]}
                >
                  <View
                    style={[
                      styles.avatarCircle,
                      {
                        backgroundColor: isReceived
                          ? palette.successSoft
                          : palette.warningSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.avatarInitials,
                        { color: isReceived ? palette.success : palette.warning },
                      ]}
                    >
                      {getInitials(item.personName)}
                    </Text>
                  </View>

                  <View style={styles.waInfo}>
                    <Text style={styles.waName} numberOfLines={1}>
                      {item.personName}
                    </Text>
                    <Text style={styles.waMeta} numberOfLines={1}>
                      {meta}
                    </Text>
                  </View>

                  <View style={styles.waRight}>
                    {item.kind === 'cash' ? (
                      <Text
                        style={[
                          styles.waAmount,
                          { color: isReceived ? palette.success : palette.warning },
                        ]}
                      >
                        {isReceived ? '+' : '-'}
                        {formatRupees(item.amountPaise)}
                      </Text>
                    ) : (
                      <View style={styles.giftPill}>
                        <MaterialCommunityIcons
                          name="gift-outline"
                          size={13}
                          color={palette.info}
                        />
                        <Text style={styles.giftPillText} numberOfLines={1}>
                          {item.giftDesc || 'Gift'}
                        </Text>
                      </View>
                    )}
                    <Pressable onPress={() => handleDeleteEntry(item)} hitSlop={8}>
                      <MaterialCommunityIcons
                        name="trash-can-outline"
                        size={18}
                        color={palette.textMuted}
                      />
                    </Pressable>
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}

      {/* TAB 3: RETURN LIST */}
      {activeTab === 'return' ? (
        <FlatList
          data={returnList}
          keyExtractor={(item) => `${item.normalizedName}_${item.village ?? ''}`}
          style={returnList.length > 0 ? styles.groupedList : undefined}
          contentContainerStyle={
            returnList.length > 0 ? styles.groupedListContent : styles.emptyListContent
          }
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.hairlineDivider} />}
          ListEmptyComponent={
            <EmptyState
              icon="scale-balance"
              title="Return list is empty"
              subtitle="People with received or given Vyavhar entries will appear here with net balance."
            />
          }
          renderItem={({ item }) => {
            const netPositive = item.netPaise >= 0;
            return (
              <View style={styles.waRow}>
                <View
                  style={[
                    styles.avatarCircle,
                    {
                      backgroundColor: netPositive
                        ? palette.primarySoft
                        : palette.successSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.avatarInitials,
                      { color: netPositive ? palette.primary : palette.success },
                    ]}
                  >
                    {getInitials(item.personName)}
                  </Text>
                </View>

                <View style={styles.waInfo}>
                  <Text style={styles.waName} numberOfLines={1}>
                    {item.personName}
                  </Text>
                  <Text style={styles.waMeta} numberOfLines={1}>
                    {[
                      item.village,
                      `${item.entryCount} ${item.entryCount === 1 ? 'entry' : 'entries'}`,
                      item.giftCount > 0 ? `${item.giftCount} gift` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                  <Text style={styles.waSubMeta} numberOfLines={1}>
                    Rec: {formatRupees(item.receivedPaise)} • Giv:{' '}
                    {formatRupees(item.givenPaise)}
                  </Text>
                </View>

                <View style={styles.returnBalanceWrap}>
                  <Text
                    style={[
                      styles.waAmount,
                      { color: netPositive ? palette.primary : palette.success },
                    ]}
                  >
                    {formatRupees(item.netPaise)}
                  </Text>
                  <Text style={styles.returnBalanceLabel}>Net</Text>
                </View>
              </View>
            );
          }}
        />
      ) : null}

      {/* Edit Vyavhar Modal */}
      <KeyboardModal
        visible={editingEntry !== null}
        onClose={() => setEditingEntry(null)}
      >
        <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Vyavhar Entry</Text>
              <Pressable onPress={() => setEditingEntry(null)} hitSlop={8}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={palette.textSecondary}
                />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>Direction</Text>
              <View style={styles.toggleRow}>
                {(['received', 'given'] as const).map((dir) => {
                  const active = editDirection === dir;
                  return (
                    <Pressable
                      key={dir}
                      onPress={() => setEditDirection(dir)}
                      style={[
                        styles.toggleBtn,
                        active && {
                          backgroundColor:
                            dir === 'received' ? palette.successSoft : palette.warningSoft,
                          borderColor:
                            dir === 'received' ? palette.success : palette.warning,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={dir === 'received' ? 'arrow-down-left' : 'arrow-up-right'}
                        size={18}
                        color={
                          active
                            ? dir === 'received'
                              ? palette.success
                              : palette.warning
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.toggleText,
                          active && {
                            color: dir === 'received' ? palette.success : palette.warning,
                            fontWeight: '700',
                          },
                        ]}
                      >
                        {dir === 'received' ? t('vyavhar.received') : t('vyavhar.given')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Type</Text>
              <View style={styles.toggleRow}>
                {(['cash', 'gift'] as const).map((k) => {
                  const active = editKind === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => setEditKind(k)}
                      style={[styles.toggleBtn, active && styles.toggleBtnPrimary]}
                    >
                      <MaterialCommunityIcons
                        name={k === 'cash' ? 'cash' : 'gift-outline'}
                        size={18}
                        color={active ? palette.primary : palette.textSecondary}
                      />
                      <Text
                        style={[
                          styles.toggleText,
                          active && { color: palette.primary, fontWeight: '700' },
                        ]}
                      >
                        {k === 'cash' ? t('vyavhar.cash') : t('vyavhar.gift')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <FormField
                label={`${t('vyavhar.personName')} *`}
                value={editPersonName}
                onChangeText={(v) => {
                  setEditPersonName(v);
                  if (editError) setEditError('');
                }}
                placeholder="e.g. Suresh Yadav Ji"
              />

              <View style={styles.rowTwo}>
                <View style={styles.halfCol}>
                  <FormField
                    label="Village / City"
                    value={editVillage}
                    onChangeText={setEditVillage}
                    placeholder="e.g. Hajipur"
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormField
                    label="Relation"
                    value={editRelation}
                    onChangeText={setEditRelation}
                    placeholder="e.g. Mama, Samdhi"
                  />
                </View>
              </View>

              {editKind === 'cash' ? (
                <MoneyInput
                  label="Amount (₹)"
                  valueRupeesText={editAmountText}
                  onChangeRupeesText={(v) => {
                    setEditAmountText(v);
                    if (editError) setEditError('');
                  }}
                  placeholder="501"
                />
              ) : (
                <FormField
                  label={`${t('vyavhar.giftDesc')} *`}
                  value={editGiftDesc}
                  onChangeText={(v) => {
                    setEditGiftDesc(v);
                    if (editError) setEditError('');
                  }}
                  placeholder="e.g. Gold Ring, Saree, Dinner Set"
                />
              )}

              <FormField
                label={t('common.notes')}
                value={editNotes}
                onChangeText={setEditNotes}
                placeholder="Optional note..."
              />

              {editError ? <Text style={styles.errorText}>{editError}</Text> : null}

              <View style={styles.modalBtns}>
                <Button
                  title={t('common.cancel')}
                  variant="outline"
                  onPress={() => setEditingEntry(null)}
                  style={styles.modalBtn}
                />
                <Button
                  title={t('common.save')}
                  onPress={handleSaveEdit}
                  loading={editSaving}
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
  container: {
    paddingBottom: 0,
  },
  flex: {
    flex: 1,
  },
  scrollPad: {
    paddingBottom: Spacing.xxl * 2,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: palette.successSoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    marginBottom: Spacing.md,
  },
  savedBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.success,
  },
  entryCard: {
    gap: Spacing.xs,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
  },
  toggleBtnPrimary: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfCol: {
    flex: 1,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.danger,
    marginBottom: Spacing.sm,
  },
  saveBtn: {
    marginTop: Spacing.xs,
  },
  summaryCard: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    marginBottom: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  summaryVal: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 28,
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
    marginBottom: Spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: palette.text,
    paddingVertical: 0,
  },
  groupedList: {
    flexGrow: 0,
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  groupedListContent: {
    paddingBottom: Spacing.xs,
  },
  emptyListContent: {
    paddingBottom: Spacing.xxl,
  },
  hairlineDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: Spacing.lg + 42 + Spacing.md,
  },
  waRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
    backgroundColor: palette.surface,
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '800',
  },
  waInfo: {
    flex: 1,
    gap: 2,
  },
  waName: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  waMeta: {
    fontSize: 12,
    color: palette.textSecondary,
  },
  waSubMeta: {
    fontSize: 11,
    color: palette.textMuted,
    marginTop: 1,
  },
  waRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  waAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  giftPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.infoSoft,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    maxWidth: 120,
  },
  giftPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.info,
  },
  returnBalanceWrap: {
    alignItems: 'flex-end',
  },
  returnBalanceLabel: {
    fontSize: 11,
    color: palette.textMuted,
    fontWeight: '600',
  },
  modalCard: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
    maxHeight: '90%',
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
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  modalBtn: {
    flex: 1,
  },
});

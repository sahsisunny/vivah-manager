import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Radius, Shadows, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { NativeDateTimeField } from '@/components/ui/NativeDateTimeField';
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { SacredMotifThumb } from '@/components/ui/SacredBackground';
import { SectionHeader } from '@/components/ui/SectionHeader';
import {
  buildVenueMapUrl,
  deleteVenue,
  getVenueMode,
  listVenues,
  SavedVenue,
  setVenueMode,
  upsertVenue,
  VenueMode,
} from '@/repositories/venueRepo';
import { GuestSideMode, useAppStore } from '@/stores/useAppStore';
import {
  MOTIF_OPTIONS,
  MotifId,
  PaletteId,
  THEME_PALETTES,
} from '@/theme/palettes';
import { clearPin, hasPin, setPin } from '@/adapters/auth';
import {
  createWeddingWithSeeds,
  getSetting,
  listWeddings,
  setActiveWeddingId,
  setSetting,
  updateWedding,
  WeddingRow,
} from '@/repositories/weddingRepo';
import { formatDateShort } from '@/utils/dates';

const VYAVHAR_LOCK_KEY = 'vyavhar_lock';

export default function SettingsScreen() {
  const router = useRouter();
  const {
    activeWeddingId,
    activeWedding,
    lang,
    setLang,
    setActiveWedding,
    bumpRefresh,
    paletteId,
    motifId,
    setPaletteId,
    setMotifId,
    guestSideMode,
    setGuestSideMode,
  } = useAppStore();

  const [pinEnabled, setPinEnabled] = useState(false);
  const [vyavharLock, setVyavharLock] = useState(false);
  const [weddings, setWeddings] = useState<WeddingRow[]>([]);

  // PIN modal
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  // Switch / Create wedding modal
  const [switchModalVisible, setSwitchModalVisible] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBride, setNewBride] = useState('');
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBride, setEditBride] = useState('');
  const [editGroom, setEditGroom] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editBudgetRupees, setEditBudgetRupees] = useState('');
  const [editVivahDateMs, setEditVivahDateMs] = useState<number>(Date.now());
  const [savingEdit, setSavingEdit] = useState(false);
  const [newGroom, setNewGroom] = useState('');
  const [newVenue, setNewVenue] = useState('');
  const [creating, setCreating] = useState(false);

  // Venues (Single / Multiple + Lat/Long)
  const [venueMode, setVenueModeState] = useState<VenueMode>('single');
  const [venues, setVenues] = useState<SavedVenue[]>([]);
  const [venueModalVisible, setVenueModalVisible] = useState(false);
  const [editingVenue, setEditingVenue] = useState<SavedVenue | null>(null);
  const [vName, setVName] = useState('');
  const [vAddress, setVAddress] = useState('');
  const [vLat, setVLat] = useState('');
  const [vLng, setVLng] = useState('');
  const [savingVenue, setSavingVenue] = useState(false);

  const load = useCallback(async () => {
    const [has, lockVal, allWeddings] = await Promise.all([
      hasPin(),
      getSetting(VYAVHAR_LOCK_KEY),
      listWeddings(),
    ]);
    setPinEnabled(has);
    setVyavharLock(lockVal === '1');
    setWeddings(allWeddings);
    if (activeWeddingId) {
      const [mode, vList] = await Promise.all([
        getVenueMode(activeWeddingId),
        listVenues(activeWeddingId),
      ]);
      setVenueModeState(mode);
      setVenues(vList);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleLang = async (nextLang: 'hi' | 'en') => {
    setLang(nextLang);
    if (activeWeddingId) {
      const updated = await updateWedding(activeWeddingId, { lang: nextLang });
      if (updated) {
        setActiveWedding(updated);
      }
    }
  };

  const handleSavePin = async () => {
    if (newPin.trim().length < 4) {
      Alert.alert('Invalid PIN', 'PIN must be at least 4 digits.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      Alert.alert('Mismatch', 'PIN and Confirm PIN do not match.');
      return;
    }
    try {
      await setPin(newPin.trim());
      setPinEnabled(true);
      setNewPin('');
      setConfirmPin('');
      setPinModalVisible(false);
      Alert.alert('PIN Set', 'App Lock PIN has been enabled.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to set PIN');
    }
  };

  const handleClearPin = () => {
    Alert.alert('Clear App PIN', 'Disable App Lock PIN?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disable',
        style: 'destructive',
        onPress: async () => {
          await clearPin();
          setPinEnabled(false);
        },
      },
    ]);
  };

  const handleToggleVyavharLock = async (val: boolean) => {
    setVyavharLock(val);
    await setSetting(VYAVHAR_LOCK_KEY, val ? '1' : '0');
  };

  const handleSwitchWedding = async (w: WeddingRow) => {
    await setActiveWeddingId(w.id);
    setActiveWedding(w);
    setSwitchModalVisible(false);
    bumpRefresh();
  };

  const handleCreateWedding = async () => {
    const title = newTitle.trim();
    if (!title) {
      Alert.alert('Validation', 'Please enter a wedding title.');
      return;
    }
    setCreating(true);
    try {
      const created = await createWeddingWithSeeds({
        title,
        brideName: newBride.trim() || null,
        groomName: newGroom.trim() || null,
        mainVenue: newVenue.trim() || null,
        lang,
      });
      setActiveWedding(created);
      setCreateModalVisible(false);
      setNewTitle('');
      setNewBride('');
      setNewGroom('');
      setNewVenue('');
      await load();
      bumpRefresh();
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to create wedding'
      );
    } finally {
      setCreating(false);
    }
  };

  const openEditWedding = () => {
    if (!activeWedding) return;
    setEditTitle(activeWedding.title);
    setEditBride(activeWedding.brideName ?? '');
    setEditGroom(activeWedding.groomName ?? '');
    setEditVenue(activeWedding.mainVenue ?? '');
    setEditBudgetRupees(
      activeWedding.totalBudget > 0
        ? String(Math.round(activeWedding.totalBudget / 100))
        : ''
    );
    setEditVivahDateMs(activeWedding.vivahDate ?? Date.now());
    setEditModalVisible(true);
  };

  const handleSaveEditWedding = async () => {
    if (!activeWedding) return;
    if (!editTitle.trim()) {
      Alert.alert('Validation', 'Please enter a wedding title.');
      return;
    }
    const budgetNum = parseInt(editBudgetRupees.replace(/[^0-9]/g, '') || '0', 10);
    setSavingEdit(true);
    try {
      const updated = await updateWedding(activeWedding.id, {
        title: editTitle.trim(),
        brideName: editBride.trim() || null,
        groomName: editGroom.trim() || null,
        mainVenue: editVenue.trim() || null,
        totalBudget: budgetNum * 100,
        vivahDate: editVivahDateMs,
      });
      if (updated) {
        setActiveWedding(updated);
      }
      setEditModalVisible(false);
      await load();
      bumpRefresh();
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to update wedding'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleVenueModeChange = async (mode: VenueMode) => {
    if (!activeWeddingId) return;
    setVenueModeState(mode);
    await setVenueMode(activeWeddingId, mode);
  };

  const openVenueModal = (venue?: SavedVenue) => {
    setEditingVenue(venue ?? null);
    setVName(venue?.name ?? '');
    setVAddress(venue?.address ?? '');
    setVLat(venue?.lat != null ? String(venue.lat) : '');
    setVLng(venue?.lng != null ? String(venue.lng) : '');
    setVenueModalVisible(true);
  };

  const handleSaveVenue = async () => {
    if (!activeWeddingId) return;
    if (!vName.trim()) {
      Alert.alert('Validation', 'Please enter a venue name.');
      return;
    }
    const parsedLat = vLat.trim() ? Number(vLat.trim()) : null;
    const parsedLng = vLng.trim() ? Number(vLng.trim()) : null;
    if (
      (vLat.trim() && (Number.isNaN(parsedLat) || parsedLat! < -90 || parsedLat! > 90)) ||
      (vLng.trim() && (Number.isNaN(parsedLng) || parsedLng! < -180 || parsedLng! > 180))
    ) {
      Alert.alert('Invalid Coordinates', 'Latitude must be -90..90 and Longitude -180..180.');
      return;
    }

    setSavingVenue(true);
    try {
      const next = await upsertVenue(activeWeddingId, {
        id: editingVenue?.id,
        name: vName.trim(),
        address: vAddress.trim() || null,
        lat: parsedLat,
        lng: parsedLng,
      });
      setVenues(next);
      if (next.length > 0 && (venueMode === 'single' || editingVenue?.isPrimary)) {
        const updated = await updateWedding(activeWeddingId, { mainVenue: next[0].name });
        if (updated) setActiveWedding(updated);
      }
      setVenueModalVisible(false);
    } finally {
      setSavingVenue(false);
    }
  };

  const handleDeleteVenue = (venue: SavedVenue) => {
    if (!activeWeddingId) return;
    Alert.alert('Delete Venue', `Remove "${venue.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const next = await deleteVenue(activeWeddingId, venue.id);
          setVenues(next);
        },
      },
    ]);
  };

  return (
    <ScreenContainer scroll>
      <SectionHeader title="Language / भाषा" />
      <Card style={styles.card}>
        <View style={styles.langRow}>
          <View style={styles.langTextWrap}>
            <Text style={styles.itemTitle}>App Language</Text>
            <Text style={styles.itemSub}>Switch between Hindi & English labels</Text>
          </View>
          <View style={styles.langToggle}>
            <Pressable
              onPress={() => handleToggleLang('hi')}
              style={[styles.langBtn, lang === 'hi' && styles.langBtnActive]}
            >
              <Text style={[styles.langBtnText, lang === 'hi' && styles.langBtnTextActive]}>
                HI
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleToggleLang('en')}
              style={[styles.langBtn, lang === 'en' && styles.langBtnActive]}
            >
              <Text style={[styles.langBtnText, lang === 'en' && styles.langBtnTextActive]}>
                EN
              </Text>
            </Pressable>
          </View>
        </View>
      </Card>

      <SectionHeader title="Theme & Sacred Artwork" />
      <Card style={styles.card}>
        {/* Live Theme & Sacred Preview Banner */}
        <View
          style={[
            styles.themePreviewBanner,
            {
              backgroundColor: THEME_PALETTES[paletteId].primary,
            },
          ]}
        >
          <View style={styles.themePreviewText}>
            <View style={styles.themePreviewPill}>
              <Text style={styles.themePreviewPillText}>LIVE PREVIEW</Text>
            </View>
            <Text style={styles.themePreviewTitle}>
              {activeWedding?.title ?? 'Shubh Vivah'}
            </Text>
            <Text style={styles.themePreviewSub}>
              {lang === 'hi'
                ? THEME_PALETTES[paletteId].nameHi
                : THEME_PALETTES[paletteId].name}
              {' • '}
              {MOTIF_OPTIONS.find((m) => m.id === motifId)?.[
                lang === 'hi' ? 'labelHi' : 'label'
              ] ?? ''}
            </Text>
          </View>
          <View style={styles.themePreviewArt}>
            {motifId !== 'none' ? (
              <SacredMotifThumb motifId={motifId} size={66} />
            ) : (
              <MaterialCommunityIcons
                name="star-four-points-outline"
                size={28}
                color="#FFFFFFAA"
              />
            )}
          </View>
        </View>

        <Text style={[styles.itemTitle, { marginTop: Spacing.md }]}>
          Color Palette
        </Text>
        <Text style={styles.itemSub}>Tap to switch app colors instantly</Text>
        <View style={styles.paletteGrid}>
          {Object.values(THEME_PALETTES).map((p) => {
            const active = paletteId === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={async () => {
                  setPaletteId(p.id as PaletteId);
                  await setSetting('theme_palette', p.id);
                }}
                android_ripple={{ color: p.primarySoft }}
                style={[
                  styles.paletteCard,
                  { backgroundColor: p.background },
                  active && { borderColor: p.primary, borderWidth: 2 },
                ]}
              >
                <View style={styles.paletteCardTop}>
                  <View style={styles.swatchPair}>
                    <View style={[styles.swatchDot, { backgroundColor: p.primary }]} />
                    <View
                      style={[
                        styles.swatchDot,
                        { backgroundColor: p.accent, marginLeft: -5 },
                      ]}
                    />
                  </View>
                  {active ? (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={18}
                      color={p.primary}
                    />
                  ) : null}
                </View>
                <Text
                  style={[styles.paletteCardName, active && { color: p.primary }]}
                  numberOfLines={1}
                >
                  {p.name}
                </Text>
                <Text style={styles.paletteCardHi} numberOfLines={1}>
                  {p.nameHi}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.itemTitle, { marginTop: Spacing.lg }]}>
          Sacred Background Artwork
        </Text>
        <Text style={styles.itemSub}>
          Subtle vector line-art behind every screen
        </Text>
        <View style={styles.motifGrid}>
          {MOTIF_OPTIONS.map((m) => {
            const active = motifId === m.id;
            const cur = THEME_PALETTES[paletteId];
            return (
              <Pressable
                key={m.id}
                onPress={async () => {
                  setMotifId(m.id as MotifId);
                  await setSetting('bg_motif', m.id);
                }}
                android_ripple={{ color: cur.primarySoft }}
                style={[
                  styles.motifCard,
                  active && {
                    borderColor: cur.primary,
                    borderWidth: 2,
                    backgroundColor: cur.primarySoft,
                  },
                ]}
              >
                <View style={styles.motifThumbWrap}>
                  {m.id === 'none' ? (
                    <MaterialCommunityIcons
                      name="checkbox-blank-off-outline"
                      size={28}
                      color={active ? cur.primary : Colors.textMuted}
                    />
                  ) : (
                    <SacredMotifThumb motifId={m.id} size={52} />
                  )}
                </View>
                <Text
                  style={[
                    styles.motifCardTitle,
                    active && { color: cur.primary },
                  ]}
                  numberOfLines={1}
                >
                  {m.label}
                </Text>
                <Text style={styles.motifCardSub} numberOfLines={1}>
                  {m.labelHi}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <SectionHeader title="Active Wedding" />
      <View style={styles.modernGroup}>
        <View style={styles.weddingProfileRow}>
          <View style={[styles.weddingAvatar, { backgroundColor: THEME_PALETTES[paletteId].primarySoft }]}>
            <MaterialCommunityIcons
              name="heart-multiple"
              size={24}
              color={THEME_PALETTES[paletteId].primary}
            />
          </View>
          <View style={styles.weddingProfileInfo}>
            <Text style={styles.weddingTitle}>
              {activeWedding?.title ?? 'No Active Wedding'}
            </Text>
            {activeWedding?.brideName || activeWedding?.groomName ? (
              <Text style={styles.weddingMeta}>
                {[activeWedding.brideName, activeWedding.groomName]
                  .filter(Boolean)
                  .join(' & ')}
              </Text>
            ) : null}
            {activeWedding?.vivahDate ? (
              <Text style={styles.weddingMeta}>
                Vivah: {formatDateShort(activeWedding.vivahDate)}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.weddingActionBar}>
          {activeWedding ? (
            <Button
              title="Edit"
              icon="pencil-outline"
              variant="outline"
              compact
              onPress={openEditWedding}
              style={styles.flexBtn}
            />
          ) : null}
          <Button
            title={`Switch (${weddings.length})`}
            icon="swap-horizontal"
            variant="outline"
            compact
            onPress={() => setSwitchModalVisible(true)}
            style={styles.flexBtn}
          />
          <Button
            title="New"
            icon="plus"
            compact
            onPress={() => setCreateModalVisible(true)}
            style={styles.flexBtn}
          />
        </View>
      </View>

      <SectionHeader
        title="Venues & Coordinates"
        actionLabel={venueMode === 'multiple' || venues.length === 0 ? '+ Add Venue' : 'Edit Venue'}
        onAction={() => openVenueModal(venueMode === 'single' && venues[0] ? venues[0] : undefined)}
      />
      <Card style={styles.card}>
        <NativeSegmentedControl
          values={['Single Venue', 'Multiple Venues']}
          selectedIndex={venueMode === 'single' ? 0 : 1}
          onChange={(idx) => handleVenueModeChange(idx === 0 ? 'single' : 'multiple')}
        />
        {venues.length === 0 ? (
          <Text style={styles.itemSub}>
            No venue coordinates saved yet. Add a venue with latitude & longitude for one-tap Maps navigation.
          </Text>
        ) : (
          <View style={styles.venueList}>
            {venues.map((v, idx) => {
              const mapUrl = buildVenueMapUrl(v.lat, v.lng, v.name);
              return (
                <View key={v.id}>
                  <View style={styles.venueRow}>
                    <View style={styles.venueIconCircle}>
                      <MaterialCommunityIcons
                        name="map-marker-radius"
                        size={20}
                        color={THEME_PALETTES[paletteId].primary}
                      />
                    </View>
                    <View style={styles.venueMid}>
                      <Text style={styles.itemTitle}>{v.name}</Text>
                      {v.address ? (
                        <Text style={styles.itemSub} numberOfLines={1}>
                          {v.address}
                        </Text>
                      ) : null}
                      {v.lat != null && v.lng != null ? (
                        <Text style={styles.coordText}>
                          {v.lat.toFixed(4)}, {v.lng.toFixed(4)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.venueActions}>
                      {mapUrl ? (
                        <Pressable
                          onPress={() => Linking.openURL(mapUrl).catch(() => {})}
                          hitSlop={8}
                        >
                          <MaterialCommunityIcons
                            name="google-maps"
                            size={20}
                            color={Colors.info}
                          />
                        </Pressable>
                      ) : null}
                      <Pressable onPress={() => openVenueModal(v)} hitSlop={8}>
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={20}
                          color={Colors.textSecondary}
                        />
                      </Pressable>
                      {venueMode === 'multiple' ? (
                        <Pressable onPress={() => handleDeleteVenue(v)} hitSlop={8}>
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={20}
                            color={Colors.danger}
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                  {idx < venues.length - 1 ? <View style={styles.hairline} /> : null}
                </View>
              );
            })}
          </View>
        )}
      </Card>

      <SectionHeader title="Guest Side Management" />
      <Card style={styles.card}>
        <Text style={styles.itemTitle}>Manage Guests For</Text>
        <Text style={[styles.itemSub, { marginBottom: Spacing.sm }]}>
          Show Ladki side, Ladka side, or both sides across Guests & Contacts
        </Text>
        <NativeSegmentedControl
          values={['Ladki Side', 'Ladka Side', 'Both Sides']}
          selectedIndex={
            guestSideMode === 'ladki' ? 0 : guestSideMode === 'ladka' ? 1 : 2
          }
          onChange={async (idx) => {
            const next: GuestSideMode =
              idx === 0 ? 'ladki' : idx === 1 ? 'ladka' : 'both';
            setGuestSideMode(next);
            if (activeWeddingId) {
              await setSetting(`guest_side_mode_${activeWeddingId}`, next);
            }
          }}
        />
      </Card>

      <SectionHeader title="Security & Privacy" />
      <Card style={styles.card}>
        <View style={styles.settingRow}>
          <View style={styles.langTextWrap}>
            <Text style={styles.itemTitle}>App Lock PIN</Text>
            <Text style={styles.itemSub}>
              {pinEnabled ? 'PIN protection is active' : 'No PIN configured'}
            </Text>
          </View>
          <Badge
            label={pinEnabled ? 'ON' : 'OFF'}
            tone={pinEnabled ? 'success' : 'neutral'}
          />
        </View>
        <View style={styles.pinBtns}>
          <Button
            title={pinEnabled ? 'Change PIN' : 'Set App PIN'}
            icon="lock-outline"
            variant="outline"
            compact
            onPress={() => setPinModalVisible(true)}
            style={styles.flexBtn}
          />
          {pinEnabled ? (
            <Button
              title="Clear PIN"
              icon="lock-open-outline"
              variant="danger"
              compact
              onPress={handleClearPin}
              style={styles.flexBtn}
            />
          ) : null}
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.langTextWrap}>
            <Text style={styles.itemTitle}>Vyavhar Screen Lock</Text>
            <Text style={styles.itemSub}>
              Require PIN/Biometric when opening Vyavhar / Nyota ledger
            </Text>
          </View>
          <Switch
            value={vyavharLock}
            onValueChange={handleToggleVyavharLock}
            trackColor={{ false: Colors.borderStrong, true: Colors.primaryLight }}
            thumbColor={Colors.surface}
          />
        </View>
      </Card>

      <SectionHeader title="Data & Recovery" />
      <Card
        style={styles.card}
        onPress={() => router.push('/settings/trash')}
      >
        <View style={styles.linkRow}>
          <View style={styles.linkLeft}>
            <View style={[styles.iconBox, { backgroundColor: Colors.dangerSoft }]}>
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={22}
                color={Colors.danger}
              />
            </View>
            <View>
              <Text style={styles.itemTitle}>Trash (30-Day Recovery)</Text>
              <Text style={styles.itemSub}>
                Restore or permanently purge deleted items
              </Text>
            </View>
          </View>
          <MaterialCommunityIcons
            name="chevron-right"
            size={22}
            color={Colors.textMuted}
          />
        </View>
      </Card>

      <SectionHeader title="Developer" />
      <Card style={styles.devCard} padded={false}>
        {/* Hero Header */}
        <View
          style={[
            styles.devHeroBanner,
            { backgroundColor: THEME_PALETTES[paletteId].primary },
          ]}
        >
          <View style={styles.devAvatar}>
            <Text
              style={[
                styles.devAvatarText,
                { color: THEME_PALETTES[paletteId].primary },
              ]}
            >
              SS
            </Text>
          </View>
          <View style={styles.devInfo}>
            <View style={styles.devNameRow}>
              <Text style={styles.devHeroName}>Sunny Sahsi</Text>
              <MaterialCommunityIcons
                name="check-decagram"
                size={17}
                color="#FDE68A"
              />
            </View>
            <Text style={styles.devHeroRole}>Full Stack & Systems Engineer</Text>
            <Text style={styles.devHeroMeta}>
              Fountane Inc. • Patna University • India
            </Text>
          </View>
        </View>

        <View style={styles.devBody}>
          <Text style={styles.devBio}>
            Building scalable web & mobile apps with Next.js, React Native, high-performance Go microservices, PostgreSQL, and enterprise AI agent orchestration.
          </Text>

          {/* Core Tech Stack */}
          <Text style={styles.devSubHeading}>CORE STACK</Text>
          <View style={styles.devStackRow}>
            {[
              'React Native',
              'Next.js',
              'TypeScript',
              'Go (Golang)',
              'PostgreSQL',
              'AI Agents & MCP',
            ].map((tech) => (
              <View
                key={tech}
                style={[
                  styles.devStackChip,
                  { backgroundColor: THEME_PALETTES[paletteId].primarySoft },
                ]}
              >
                <Text
                  style={[
                    styles.devStackText,
                    { color: THEME_PALETTES[paletteId].primary },
                  ]}
                >
                  {tech}
                </Text>
              </View>
            ))}
          </View>

          {/* Featured Projects */}
          <Text style={[styles.devSubHeading, { marginTop: Spacing.md }]}>
            FEATURED WORK
          </Text>
          <View style={styles.devProjectsBox}>
            <Pressable
              onPress={() =>
                Linking.openURL('https://github.com/sahsisunny/vivah-manager').catch(
                  () => {}
                )
              }
              style={styles.devProjectRow}
            >
              <MaterialCommunityIcons
                name="heart-multiple"
                size={18}
                color={THEME_PALETTES[paletteId].primary}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.devProjectTitle}>Vivah Manager</Text>
                <Text style={styles.devProjectSub}>
                  Offline-first Indian wedding planner (Expo + SQLite)
                </Text>
              </View>
              <MaterialCommunityIcons
                name="open-in-new"
                size={16}
                color={Colors.textMuted}
              />
            </Pressable>
            <View style={styles.hairline} />
            <Pressable
              onPress={() =>
                Linking.openURL('https://sunnysahsi.com').catch(() => {})
              }
              style={styles.devProjectRow}
            >
              <MaterialCommunityIcons
                name="shield-account-outline"
                size={18}
                color={THEME_PALETTES[paletteId].accent}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.devProjectTitle}>CareRing & AI Orchestrator</Text>
                <Text style={styles.devProjectSub}>
                  Family location intelligence & 600+ API Go agent platform
                </Text>
              </View>
              <MaterialCommunityIcons
                name="open-in-new"
                size={16}
                color={Colors.textMuted}
              />
            </Pressable>
          </View>

          {/* Primary Portfolio CTA + Social Pills */}
          <Button
            title="Visit Portfolio (sunnysahsi.com)"
            icon="web"
            compact
            onPress={() =>
              Linking.openURL('https://sunnysahsi.com').catch(() => {})
            }
            style={{ marginTop: Spacing.md, marginBottom: Spacing.sm }}
          />
          <View style={styles.devLinksRow}>
            {[
              {
                label: 'GitHub',
                icon: 'github' as const,
                url: 'https://github.com/sahsisunny',
              },
              {
                label: 'LinkedIn',
                icon: 'linkedin' as const,
                url: 'https://www.linkedin.com/in/sahsisunny/',
              },
              {
                label: 'Peerlist',
                icon: 'account-star-outline' as const,
                url: 'https://peerlist.io/sahsisunny',
              },
              {
                label: 'X / Twitter',
                icon: 'twitter' as const,
                url: 'https://twitter.com/sahsisunny',
              },
            ].map((item) => (
              <Pressable
                key={item.label}
                onPress={() => Linking.openURL(item.url).catch(() => {})}
                android_ripple={{ color: THEME_PALETTES[paletteId].primarySoft }}
                style={styles.devLinkPill}
              >
                <MaterialCommunityIcons
                  name={item.icon}
                  size={15}
                  color={THEME_PALETTES[paletteId].primary}
                />
                <Text
                  style={[
                    styles.devLinkText,
                    { color: THEME_PALETTES[paletteId].primary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Card>

      <Card style={styles.aboutCard}>
        <Text style={styles.aboutTitle}>Vivah Manager v1.0.0</Text>
        <Text style={styles.aboutSub}>
          Offline-first Indian wedding planner for events, guests, budget & vyavhar.
        </Text>
      </Card>

      {/* Set PIN Modal */}
      <KeyboardModal
        visible={pinModalVisible}
        onClose={() => setPinModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Set App Lock PIN</Text>
          <FormField
            label="Enter PIN (4–6 digits)"
            value={newPin}
            onChangeText={setNewPin}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            placeholder="••••"
          />
          <FormField
            label="Confirm PIN"
            value={confirmPin}
            onChangeText={setConfirmPin}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            placeholder="••••"
          />
          <View style={styles.modalFooter}>
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => setPinModalVisible(false)}
              style={styles.flexBtn}
            />
            <Button
              title="Save PIN"
              onPress={handleSavePin}
              style={styles.flexBtn}
            />
          </View>
        </View>
      </KeyboardModal>

      {/* Switch Wedding Modal */}
      <KeyboardModal
        visible={switchModalVisible}
        onClose={() => setSwitchModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Switch Wedding</Text>
            <Pressable onPress={() => setSwitchModalVisible(false)} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 320 }}>
            {weddings.map((w) => {
              const isCurrent = w.id === activeWeddingId;
              return (
                <Pressable
                  key={w.id}
                  onPress={() => handleSwitchWedding(w)}
                  style={[styles.weddingRow, isCurrent && styles.weddingRowActive]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{w.title}</Text>
                    {w.vivahDate ? (
                      <Text style={styles.itemSub}>{formatDateShort(w.vivahDate)}</Text>
                    ) : null}
                  </View>
                  {isCurrent ? <Badge label="Active" tone="primary" /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </KeyboardModal>

      {/* Add / Edit Venue Modal */}
      <KeyboardModal
        visible={venueModalVisible}
        onClose={() => setVenueModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>
            {editingVenue ? 'Edit Venue' : 'Add Venue'}
          </Text>
          <FormField
            label="Venue Name *"
            value={vName}
            onChangeText={setVName}
            placeholder="e.g. Royal Palace Marriage Hall"
          />
          <FormField
            label="Address (Optional)"
            value={vAddress}
            onChangeText={setVAddress}
            placeholder="Road, landmark, city"
          />
          <View style={styles.coordInputsRow}>
            <View style={{ flex: 1 }}>
              <FormField
                label="Latitude"
                value={vLat}
                onChangeText={setVLat}
                placeholder="e.g. 25.5941"
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <FormField
                label="Longitude"
                value={vLng}
                onChangeText={setVLng}
                placeholder="e.g. 85.1376"
                keyboardType="numeric"
              />
            </View>
          </View>
          <View style={styles.modalFooter}>
            <Button
              title="Cancel"
              variant="ghost"
              compact
              onPress={() => setVenueModalVisible(false)}
            />
            <Button
              title="Save Venue"
              compact
              loading={savingVenue}
              onPress={handleSaveVenue}
            />
          </View>
        </View>
      </KeyboardModal>

      {/* Edit Wedding Modal */}
      <KeyboardModal
        visible={editModalVisible}
        onClose={() => setEditModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Edit Wedding Details</Text>
          <FormField
            label="Wedding Title *"
            value={editTitle}
            onChangeText={setEditTitle}
            placeholder="e.g. Priya weds Rahul"
          />
          <FormField
            label="Bride Name"
            value={editBride}
            onChangeText={setEditBride}
            placeholder="Optional"
          />
          <FormField
            label="Groom Name"
            value={editGroom}
            onChangeText={setEditGroom}
            placeholder="Optional"
          />
          <FormField
            label="Main Venue"
            value={editVenue}
            onChangeText={setEditVenue}
            placeholder="Optional"
          />
          <NativeDateTimeField
            label="Vivah Date"
            valueMs={editVivahDateMs}
            mode="date"
            onChangeMs={setEditVivahDateMs}
          />
          <MoneyInput
            label="Total Wedding Budget"
            valueRupeesText={editBudgetRupees}
            onChangeRupeesText={setEditBudgetRupees}
          />
          <View style={styles.modalFooter}>
            <Button
              title="Cancel"
              variant="ghost"
              compact
              onPress={() => setEditModalVisible(false)}
            />
            <Button
              title="Save"
              compact
              loading={savingEdit}
              onPress={handleSaveEditWedding}
            />
          </View>
        </View>
      </KeyboardModal>

      {/* Create Wedding Modal */}
      <KeyboardModal
        visible={createModalVisible}
        onClose={() => setCreateModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Create New Wedding</Text>
          <FormField
            label="Wedding Title *"
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="e.g. Priya weds Rahul"
          />
          <FormField
            label="Bride Name"
            value={newBride}
            onChangeText={setNewBride}
            placeholder="Optional"
          />
          <FormField
            label="Groom Name"
            value={newGroom}
            onChangeText={setNewGroom}
            placeholder="Optional"
          />
          <FormField
            label="Main Venue"
            value={newVenue}
            onChangeText={setNewVenue}
            placeholder="Optional"
          />
          <View style={styles.modalFooter}>
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => setCreateModalVisible(false)}
              style={styles.flexBtn}
            />
            <Button
              title="Create"
              loading={creating}
              onPress={handleCreateWedding}
              style={styles.flexBtn}
            />
          </View>
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.md,
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  langTextWrap: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  itemSub: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  langBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  langBtnActive: {
    backgroundColor: Colors.primary,
  },
  langBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  langBtnTextActive: {
    color: Colors.textInverse,
  },
  weddingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },
  weddingMeta: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  weddingBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  flexBtn: {
    flex: 1,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  pinBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  linkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    flex: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutCard: {
    marginTop: Spacing.lg,
    alignItems: 'center',
    backgroundColor: Colors.surfaceAlt,
    gap: 4,
  },
  aboutTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  aboutSub: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  modalCard: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    ...Shadows.elevated,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  weddingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.surface,
  },
  weddingRowActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  palettePill: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1.2,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
  },
  swatchPair: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  paletteName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  motifRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  motifChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surfaceAlt,
  },
  motifText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  themePreviewBanner: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  themePreviewText: {
    flex: 1,
    gap: 3,
  },
  themePreviewPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    marginBottom: 2,
  },
  themePreviewPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  themePreviewTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  themePreviewSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '600',
  },
  themePreviewArt: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.sm,
  },
  paletteCard: {
    width: '48%',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 4,
  },
  paletteCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  paletteCardName: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.text,
  },
  paletteCardHi: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  motifGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  motifCard: {
    width: '48%',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceAlt,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 3,
  },
  motifThumbWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  motifCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.text,
    textAlign: 'center',
  },
  motifCardSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  modernGroup: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  weddingProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  weddingAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weddingProfileInfo: {
    flex: 1,
    gap: 2,
  },
  weddingActionBar: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  venueList: {
    marginTop: Spacing.xs,
  },
  venueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    gap: Spacing.md,
  },
  venueIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueMid: {
    flex: 1,
    gap: 2,
  },
  coordText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.info,
  },
  venueActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
  coordInputsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  devCard: {
    overflow: 'hidden',
    marginBottom: Spacing.sm,
  },
  devHeroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  devAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  devAvatarText: {
    fontSize: 20,
    fontWeight: '900',
  },
  devInfo: {
    flex: 1,
    gap: 2,
  },
  devNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  devHeroName: {
    fontSize: 19,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  devHeroRole: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FEF3C7',
  },
  devHeroMeta: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
  },
  devBody: {
    padding: Spacing.lg,
  },
  devBio: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    marginBottom: Spacing.md,
  },
  devSubHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  devStackRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  devStackChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  devStackText: {
    fontSize: 11,
    fontWeight: '700',
  },
  devProjectsBox: {
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  devProjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 10,
  },
  devProjectTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  devProjectSub: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  devLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  devLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  devLinkText: {
    fontSize: 12,
    fontWeight: '700',
  },
});


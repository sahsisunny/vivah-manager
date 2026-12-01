import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { FormField } from '@/components/ui/FormField';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { EventRow, listEvents } from '@/repositories/eventRepo';
import { buildVenueMapUrl, listVenues, SavedVenue } from '@/repositories/venueRepo';
import { generateInvitationPdf } from '@/services/invitationService';
import { shareFile } from '@/adapters/files';
import { formatDateFull, formatDateShort, formatTime } from '@/utils/dates';
import { MotifId, ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';

const DEFAULT_MSG_HI =
  'ईश्वर की असीम कृपा से हमारे परिवार में आयोजित इस पावन शुभ विवाह समारोह में सपरिवार पधारकर वर-वधू को स्नेह एवं आशीर्वाद प्रदान करने की कृपा करें।';
const DEFAULT_MSG_EN =
  'With the blessings of Almighty and elders, we cordially invite you and your family to grace the auspicious wedding ceremony and bless the couple.';

function PatrikaMotifEmblem({
  motifId,
  primary,
  accent,
}: {
  motifId: MotifId;
  primary: string;
  accent: string;
}) {
  if (motifId === 'none') return null;

  if (motifId === 'radha_krishna') {
    return (
      <Svg width={64} height={64} viewBox="0 0 120 120">
        <Circle
          cx="60"
          cy="60"
          r="52"
          fill="none"
          stroke={accent}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <Path
          d="M62 56 C67 34, 78 20, 92 16"
          fill="none"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <Ellipse
          cx="86"
          cy="22"
          rx="9"
          ry="14"
          transform="rotate(32 86 22)"
          fill="none"
          stroke={primary}
          strokeWidth="2.4"
        />
        <Path
          d="M26 72 L94 52"
          stroke={accent}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <Path
          d="M36 90 Q60 80 84 90"
          fill="none"
          stroke={primary}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  if (motifId === 'mandala') {
    return (
      <Svg width={64} height={64} viewBox="0 0 120 120">
        <Circle
          cx="60"
          cy="60"
          r="50"
          fill="none"
          stroke={accent}
          strokeWidth="2"
          strokeDasharray="3 4"
        />
        <Circle cx="60" cy="60" r="36" fill="none" stroke={primary} strokeWidth="2.2" />
        <Circle cx="60" cy="60" r="18" fill="none" stroke={accent} strokeWidth="2" />
        <Circle cx="60" cy="60" r="5" fill={primary} />
      </Svg>
    );
  }

  return (
    <Svg width={64} height={64} viewBox="0 0 120 120">
      <Circle
        cx="60"
        cy="60"
        r="52"
        fill="none"
        stroke={accent}
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      <G
        fill="none"
        stroke={primary}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M48 32 L60 16 L72 32" />
        <Path d="M46 39 C34 34, 24 44, 28 58 C30 66, 38 70, 44 65" />
        <Path d="M74 39 C86 34, 96 44, 92 58 C90 66, 82 70, 76 65" />
        <Path d="M57 50 C56 60, 54 70, 60 76 C66 80, 74 75, 72 69" />
        <Path d="M32 94 Q60 102 88 94" stroke={accent} strokeWidth="2.5" />
      </G>
    </Svg>
  );
}

export default function InvitationScreen() {
  const { activeWeddingId, activeWedding, lang: appLang, motifId, refreshTick } =
    useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [cardLang, setCardLang] = useState<'hi' | 'en'>(appLang ?? 'hi');
  const [customMessage, setCustomMessage] = useState('');
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selectedEventIds, setSelectedEventIds] = useState<Record<string, boolean>>({});
  const [primaryVenue, setPrimaryVenue] = useState<SavedVenue | null>(null);
  const [generating, setGenerating] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeWeddingId) return;
    const [evRows, venueRows] = await Promise.all([
      listEvents(activeWeddingId),
      listVenues(activeWeddingId),
    ]);
    const activeEvents = evRows.filter((e) => e.status !== 'cancelled');
    setEvents(activeEvents);
    setSelectedEventIds((prev) => {
      const next: Record<string, boolean> = {};
      for (const ev of activeEvents) {
        next[ev.id] = prev[ev.id] ?? true;
      }
      return next;
    });

    const chosen = venueRows.find((v) => v.isPrimary) ?? venueRows[0] ?? null;
    setPrimaryVenue(chosen);
  }, [activeWeddingId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const toggleRitual = (id: string) => {
    setSelectedEventIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const selectedRituals = useMemo(
    () => events.filter((ev) => selectedEventIds[ev.id]),
    [events, selectedEventIds]
  );

  const venueName = primaryVenue?.name || activeWedding?.mainVenue || null;
  const venueAddress = primaryVenue?.address || null;
  const mapUrl = useMemo(
    () =>
      buildVenueMapUrl(primaryVenue?.lat, primaryVenue?.lng, venueName),
    [primaryVenue, venueName]
  );

  const isHi = cardLang === 'hi';
  const displayMessage =
    customMessage.trim() || (isHi ? DEFAULT_MSG_HI : DEFAULT_MSG_EN);

  const handleSharePdf = async () => {
    if (!activeWedding) return;
    setGenerating(true);
    try {
      const pdfUri = await generateInvitationPdf({
        lang: cardLang,
        motifId,
        primaryColor: palette.primary,
        accentColor: palette.accent,
        backgroundColor: palette.background,
        brideName: activeWedding.brideName,
        groomName: activeWedding.groomName,
        brideFamily: activeWedding.brideFamily,
        groomFamily: activeWedding.groomFamily,
        mySide: activeWedding.mySide,
        vivahDate: activeWedding.vivahDate,
        customMessage: customMessage.trim() || undefined,
        rituals: selectedRituals.map((ev) => ({
          title: ev.title,
          titleHi: ev.titleHi,
          startAt: ev.startAt,
          venueName: ev.venueName,
        })),
        venueName,
        venueAddress,
        mapUrl,
      });

      const shared = await shareFile(pdfUri, 'application/pdf');
      if (!shared) {
        Alert.alert('PDF Saved', `Invitation PDF generated at:\n${pdfUri}`);
      }
    } catch (e) {
      Alert.alert(
        'Generation Failed',
        e instanceof Error ? e.message : 'Could not generate Nimantran PDF.'
      );
    } finally {
      setGenerating(false);
    }
  };

  if (!activeWedding) {
    return (
      <ScreenContainer>
        <EmptyState
          icon="card-text-outline"
          title="No Active Wedding"
          subtitle="Create or select a wedding first to generate your Digital Nimantran Patrika."
        />
      </ScreenContainer>
    );
  }

  const brideLabel = activeWedding.brideName?.trim() || (isHi ? 'वधू' : 'Bride');
  const groomLabel = activeWedding.groomName?.trim() || (isHi ? 'वर' : 'Groom');
  const isLadka = activeWedding.mySide === 'ladka';
  const firstPerson = isLadka ? groomLabel : brideLabel;
  const secondPerson = isLadka ? brideLabel : groomLabel;
  const firstFamily = isLadka
    ? activeWedding.groomFamily
    : activeWedding.brideFamily;
  const secondFamily = isLadka
    ? activeWedding.brideFamily
    : activeWedding.groomFamily;

  return (
    <ScreenContainer scroll>
      {/* Language Toggle */}
      <View style={styles.toggleRow}>
        <Text style={styles.sectionLabel}>Card Language</Text>
        <View style={styles.langSwitch}>
          {(['hi', 'en'] as const).map((code) => {
            const active = cardLang === code;
            return (
              <Pressable
                key={code}
                onPress={() => setCardLang(code)}
                style={[
                  styles.langPill,
                  active && { backgroundColor: palette.primary },
                ]}
              >
                <Text
                  style={[
                    styles.langPillText,
                    active && { color: palette.textInverse },
                  ]}
                >
                  {code === 'hi' ? 'HI • हिन्दी' : 'EN • English'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Live Nimantran Patrika Preview Card */}
      <View
        style={[
          styles.outerFrame,
          { borderColor: palette.accent, backgroundColor: palette.background },
        ]}
      >
        <View
          style={[
            styles.innerFrame,
            { borderColor: palette.primary },
          ]}
        >
          <Text style={[styles.invocation, { color: palette.accent }]}>
            {motifId === 'radha_krishna'
              ? isHi
                ? '॥ श्री राधाकृष्णाय नमः ॥'
                : '॥ Shree Radha Krishnaya Namah ॥'
              : isHi
              ? '॥ श्री गणेशाय नमः ॥'
              : '॥ Shree Ganeshaya Namah ॥'}
          </Text>

          <View style={styles.emblemWrap}>
            <PatrikaMotifEmblem
              motifId={motifId}
              primary={palette.primary}
              accent={palette.accent}
            />
          </View>

          <Text style={[styles.patrikaTitle, { color: palette.primary }]}>
            {isHi ? 'शुभ विवाह निमंत्रण पत्रिका' : 'Shubh Vivah Nimantran Patrika'}
          </Text>

          <View style={[styles.ornamentLine, { backgroundColor: palette.accent }]} />

          <Text style={styles.blessingPreview}>{displayMessage}</Text>

          <View
            style={[
              styles.coupleBox,
              {
                backgroundColor: palette.surfaceAlt,
                borderColor: `${palette.accent}66`,
              },
            ]}
          >
            <Text style={[styles.coupleName, { color: palette.primary }]}>
              {firstPerson}
            </Text>
            {firstFamily ? (
              <Text style={styles.familyText}>
                {isLadka ? (isHi ? 'सुपुत्र:' : 'S/o') : isHi ? 'सुपुत्री:' : 'D/o'}{' '}
                {firstFamily}
              </Text>
            ) : null}

            <View
              style={[
                styles.wedsBadge,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Text style={[styles.wedsText, { color: palette.accent }]}>
                {isHi ? 'संग' : 'WEDS'}
              </Text>
            </View>

            <Text style={[styles.coupleName, { color: palette.primary }]}>
              {secondPerson}
            </Text>
            {secondFamily ? (
              <Text style={styles.familyText}>
                {isLadka ? (isHi ? 'सुपुत्री:' : 'D/o') : isHi ? 'सुपुत्र:' : 'S/o'}{' '}
                {secondFamily}
              </Text>
            ) : null}
          </View>

          <View style={[styles.datePill, { backgroundColor: palette.primary }]}>
            <Text style={styles.datePillText}>
              {isHi ? 'शुभ विवाह:' : 'Vivah Date:'}{' '}
              {activeWedding.vivahDate
                ? formatDateFull(activeWedding.vivahDate)
                : isHi
                ? 'शीघ्र घोषित'
                : 'TBA'}
            </Text>
          </View>

          {selectedRituals.length > 0 ? (
            <View style={styles.previewRituals}>
              <Text style={[styles.previewSubhead, { color: palette.primary }]}>
                {isHi ? 'मांगलिक कार्यक्रम' : 'Wedding Rituals'}
              </Text>
              {selectedRituals.map((ev) => (
                <View key={ev.id} style={styles.previewRitualRow}>
                  <Text style={styles.previewRitualName} numberOfLines={1}>
                    {isHi ? ev.titleHi || ev.title : ev.title}
                  </Text>
                  <Text style={styles.previewRitualTime}>
                    {formatDateShort(ev.startAt)} • {formatTime(ev.startAt)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {venueName ? (
            <View
              style={[
                styles.previewVenueBox,
                {
                  borderColor: `${palette.primary}55`,
                  backgroundColor: palette.background,
                },
              ]}
            >
              <Text style={[styles.previewSubhead, { color: palette.primary }]}>
                {isHi ? 'विवाह स्थल' : 'Venue'}
              </Text>
              <Text style={styles.previewVenueName}>{venueName}</Text>
              {venueAddress ? (
                <Text style={styles.previewVenueAddr}>{venueAddress}</Text>
              ) : null}
              {mapUrl ? (
                <Text style={[styles.mapHint, { color: palette.primary }]}>
                  📍 {isHi ? 'PDF में Google Maps लिंक शामिल रहेगा' : 'Google Maps link included in PDF'}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {/* Custom Blessing / Message */}
      <FormField
        label={isHi ? 'कस्टम संदेश / आशीर्वाद (वैकल्पिक)' : 'Custom Blessing / Message (Optional)'}
        placeholder={isHi ? DEFAULT_MSG_HI : DEFAULT_MSG_EN}
        value={customMessage}
        onChangeText={setCustomMessage}
        multiline
        numberOfLines={3}
        style={styles.messageInput}
      />

      {/* Ritual Checkboxes */}
      {events.length > 0 ? (
        <View style={styles.ritualSelector}>
          <Text style={styles.sectionLabel}>
            Include Rituals in Patrika ({selectedRituals.length}/{events.length})
          </Text>
          <View style={styles.checkboxCard}>
            {events.map((ev, idx) => {
              const checked = Boolean(selectedEventIds[ev.id]);
              return (
                <View key={ev.id}>
                  <Pressable
                    onPress={() => toggleRitual(ev.id)}
                    style={styles.checkboxRow}
                  >
                    <MaterialCommunityIcons
                      name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={22}
                      color={checked ? palette.primary : palette.textMuted}
                    />
                    <View style={styles.checkboxMid}>
                      <Text style={styles.checkboxTitle}>
                        {isHi ? ev.titleHi || ev.title : ev.title}
                      </Text>
                      <Text style={styles.checkboxSub}>
                        {formatDateShort(ev.startAt)} • {formatTime(ev.startAt)}
                      </Text>
                    </View>
                  </Pressable>
                  {idx < events.length - 1 ? <View style={styles.divider} /> : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <Button
        title="Share Nimantran PDF"
        icon="file-pdf-box"
        onPress={handleSharePdf}
        loading={generating}
        style={{ ...styles.shareBtn, backgroundColor: palette.primary }}
      />
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  langSwitch: {
    flexDirection: 'row',
    backgroundColor: palette.surface,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 3,
    gap: 4,
  },
  langPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  outerFrame: {
    borderWidth: 3,
    borderRadius: Radius.lg,
    padding: 6,
    marginBottom: Spacing.lg,
    ...Shadows.card,
  },
  innerFrame: {
    borderWidth: 1.5,
    borderRadius: Radius.md,
    backgroundColor: palette.surface,
    padding: Spacing.lg,
    alignItems: 'center',
  },
  invocation: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  emblemWrap: {
    marginVertical: 4,
  },
  patrikaTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
  ornamentLine: {
    width: 90,
    height: 2,
    borderRadius: 2,
    marginVertical: Spacing.sm,
    opacity: 0.65,
  },
  blessingPreview: {
    fontSize: 12.5,
    lineHeight: 19,
    color: palette.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  coupleBox: {
    width: '100%',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  coupleName: {
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  familyText: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  wedsBadge: {
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    marginVertical: Spacing.xs + 2,
  },
  wedsText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  datePill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    marginBottom: Spacing.md,
  },
  datePillText: {
    color: palette.textInverse,
    fontSize: 12.5,
    fontWeight: '700',
  },
  previewRituals: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
    paddingTop: Spacing.sm,
    marginBottom: Spacing.sm,
    gap: 6,
  },
  previewSubhead: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  previewRitualRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  previewRitualName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: palette.text,
  },
  previewRitualTime: {
    fontSize: 11.5,
    color: palette.textSecondary,
  },
  previewVenueBox: {
    width: '100%',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Radius.md,
    padding: Spacing.sm + 2,
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  previewVenueName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: palette.text,
    textAlign: 'center',
  },
  previewVenueAddr: {
    fontSize: 12,
    color: palette.textSecondary,
    textAlign: 'center',
    marginTop: 2,
  },
  mapHint: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 4,
  },
  messageInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  ritualSelector: {
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  checkboxCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  checkboxMid: {
    flex: 1,
  },
  checkboxTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.text,
  },
  checkboxSub: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 48,
  },
  shareBtn: {
    marginBottom: Spacing.xl,
  },
});

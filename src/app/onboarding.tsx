import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  createWeddingWithSeeds,
  type CreateWeddingMemberInput,
} from '@/repositories/weddingRepo';
import { BIHAR_EVENT_TEMPLATES } from '@/db/seed/templates';
import { addDaysMs, formatDateShort, getStartOfDayMs } from '@/utils/dates';
import { ensureNotificationPermission } from '@/adapters/notifications';
import { reconcileAllReminders } from '@/services/reminderService';

const TOTAL_STEPS = 4;

interface HelperDraft {
  key: string;
  name: string;
  phone: string;
  relation: string;
}

function getDefaultVivahDateString(): string {
  const target = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYyyyMmDd(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt.getTime();
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const lang = useAppStore((s) => s.lang);
  const setActiveWedding = useAppStore((s) => s.setActiveWedding);

  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 2: Wedding details
  const [title, setTitle] = useState('');
  const [brideName, setBrideName] = useState('');
  const [groomName, setGroomName] = useState('');
  const [brideFamily, setBrideFamily] = useState('');
  const [groomFamily, setGroomFamily] = useState('');
  const [mySide, setMySide] = useState<'ladki' | 'ladka'>('ladki');
  const [mainVenue, setMainVenue] = useState('');
  const [vivahDateStr, setVivahDateStr] = useState(getDefaultVivahDateString);
  const [budgetRupees, setBudgetRupees] = useState('');
  const [detailsErrors, setDetailsErrors] = useState<{
    title?: string;
    vivahDate?: string;
  }>({});

  // Step 3: Ritual selection (all selected by default)
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() =>
    BIHAR_EVENT_TEMPLATES.map((tpl) => tpl.key)
  );

  // Step 4: Family helpers (first marked owner)
  const [helpers, setHelpers] = useState<HelperDraft[]>([
    { key: 'helper-1', name: '', phone: '', relation: '' },
  ]);

  const vivahDateMs = useMemo(
    () => parseYyyyMmDd(vivahDateStr) ?? Date.now(),
    [vivahDateStr]
  );

  const handleSelectLanguage = (nextLang: 'hi' | 'en') => {
    useAppStore.getState().setLang(nextLang);
  };

  const validateStep2 = (): boolean => {
    const errors: { title?: string; vivahDate?: string } = {};
    if (!title.trim()) {
      errors.title =
        lang === 'hi' ? 'कृपया शादी का शीर्षक लिखें' : 'Please enter a wedding title';
    }
    if (!parseYyyyMmDd(vivahDateStr)) {
      errors.vivahDate =
        lang === 'hi'
          ? 'सही तारीख लिखें (YYYY-MM-DD)'
          : 'Enter a valid date (YYYY-MM-DD)';
    }
    setDetailsErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (step === 2 && !validateStep2()) {
      return;
    }
    if (step < TOTAL_STEPS) {
      setStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep((prev) => prev - 1);
    }
  };

  const toggleRitual = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddHelper = () => {
    setHelpers((prev) => [
      ...prev,
      {
        key: `helper-${Date.now()}-${prev.length + 1}`,
        name: '',
        phone: '',
        relation: '',
      },
    ]);
  };

  const handleRemoveHelper = (key: string) => {
    setHelpers((prev) => (prev.length > 1 ? prev.filter((h) => h.key !== key) : prev));
  };

  const updateHelper = (
    key: string,
    field: 'name' | 'phone' | 'relation',
    value: string
  ) => {
    setHelpers((prev) =>
      prev.map((h) => (h.key === key ? { ...h, [field]: value } : h))
    );
  };

  const handleFinish = async () => {
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const parsedVivah = parseYyyyMmDd(vivahDateStr);
      const budgetNum = budgetRupees.trim()
        ? parseInt(budgetRupees.replace(/[^0-9]/g, ''), 10)
        : 0;
      const totalBudgetPaise = Number.isFinite(budgetNum) ? budgetNum * 100 : 0;

      const validMembers: CreateWeddingMemberInput[] = helpers
        .map((h, index) => ({
          name: h.name.trim(),
          phone: h.phone.trim() || null,
          relation: h.relation.trim() || null,
          isOwner: index === 0 ? 1 : 0,
        }))
        .filter((m) => m.name.length > 0);

      const created = await createWeddingWithSeeds({
        title: title.trim(),
        brideName: brideName.trim() || null,
        groomName: groomName.trim() || null,
        brideFamily: brideFamily.trim() || null,
        groomFamily: groomFamily.trim() || null,
        mySide,
        mainVenue: mainVenue.trim() || null,
        vivahDate: parsedVivah,
        totalBudget: totalBudgetPaise,
        lang,
        members: validMembers,
        selectedTemplateKeys: selectedKeys,
      });

      setActiveWedding(created);

      try {
        const granted = await ensureNotificationPermission();
        if (granted) {
          reconcileAllReminders(created.id).catch(() => {});
        }
      } catch {
        // Ignore notification permission failures on unsupported platforms
      }

      router.replace('/(tabs)');
    } catch (err) {
      console.error('Failed to complete onboarding:', err);
      Alert.alert(t('common.error'));
    } finally {
      setSubmitting(false);
    }
  };

  const progressPct = (step / TOTAL_STEPS) * 100;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Top Progress Header */}
        <View style={styles.topBar}>
          <View style={styles.topRow}>
            <View style={styles.brandPill}>
              <MaterialCommunityIcons
                name="flower-tulip"
                size={16}
                color={palette.primary}
              />
              <Text style={styles.brandPillText}>{t('onboarding.welcome')}</Text>
            </View>
            <Text style={styles.stepLabel}>
              {t('onboarding.step', { current: step, total: TOTAL_STEPS })}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          {step === 1 && (
            <View style={styles.stepContainer}>
              <View style={styles.heroBanner}>
                <View style={styles.heroIconCircle}>
                  <MaterialCommunityIcons
                    name="heart-multiple"
                    size={36}
                    color={palette.primary}
                  />
                </View>
                <Text style={styles.heroTitle}>{t('onboarding.welcome')}</Text>
                <Text style={styles.heroSubtitle}>{t('onboarding.subtitle')}</Text>
              </View>

              <Text style={styles.sectionPrompt}>{t('onboarding.chooseLang')}</Text>

              <View style={styles.langGrid}>
                <Pressable
                  onPress={() => handleSelectLanguage('hi')}
                  style={[
                    styles.langCard,
                    lang === 'hi' && styles.langCardActive,
                  ]}
                >
                  <View style={styles.langCardTop}>
                    <Text style={styles.langNative}>हिन्दी</Text>
                    {lang === 'hi' && (
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={22}
                        color={palette.primary}
                      />
                    )}
                  </View>
                  <Text style={styles.langDesc}>
                    तिलक, हल्दी, विवाह, व्यवहार और SMS हिंदी में
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleSelectLanguage('en')}
                  style={[
                    styles.langCard,
                    lang === 'en' && styles.langCardActive,
                  ]}
                >
                  <View style={styles.langCardTop}>
                    <Text style={styles.langNative}>English</Text>
                    {lang === 'en' && (
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={22}
                        color={palette.primary}
                      />
                    )}
                  </View>
                  <Text style={styles.langDesc}>
                    Plan rituals, budget, guests & SMS in English
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepContainer}>
              <Text style={styles.stepHeading}>{t('onboarding.weddingTitle')}</Text>
              <Card style={styles.formCard}>
                <FormField
                  label={`${t('onboarding.weddingTitle')} *`}
                  placeholder={t('onboarding.weddingTitlePlaceholder')}
                  value={title}
                  onChangeText={(v) => {
                    setTitle(v);
                    if (detailsErrors.title) {
                      setDetailsErrors((e) => ({ ...e, title: undefined }));
                    }
                  }}
                  error={detailsErrors.title}
                />

                <View style={styles.twoColRow}>
                  <View style={styles.colItem}>
                    <FormField
                      label={t('onboarding.brideName')}
                      placeholder={lang === 'hi' ? 'जैसे: प्रिया' : 'e.g. Priya'}
                      value={brideName}
                      onChangeText={setBrideName}
                    />
                  </View>
                  <View style={styles.colItem}>
                    <FormField
                      label={t('onboarding.groomName')}
                      placeholder={lang === 'hi' ? 'जैसे: राहुल' : 'e.g. Rahul'}
                      value={groomName}
                      onChangeText={setGroomName}
                    />
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.colItem}>
                    <FormField
                      label={t('onboarding.brideFamily')}
                      placeholder={lang === 'hi' ? 'दुल्हन का परिवार' : 'Bride family'}
                      value={brideFamily}
                      onChangeText={setBrideFamily}
                    />
                  </View>
                  <View style={styles.colItem}>
                    <FormField
                      label={t('onboarding.groomFamily')}
                      placeholder={lang === 'hi' ? 'दूल्हे का परिवार' : 'Groom family'}
                      value={groomFamily}
                      onChangeText={setGroomFamily}
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>{t('onboarding.mySide')}</Text>
                <View style={styles.sideToggleRow}>
                  <Pressable
                    onPress={() => setMySide('ladki')}
                    style={[
                      styles.sideOption,
                      mySide === 'ladki' && styles.sideOptionActive,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="account-heart"
                      size={18}
                      color={mySide === 'ladki' ? palette.primary : palette.textMuted}
                    />
                    <Text
                      style={[
                        styles.sideOptionText,
                        mySide === 'ladki' && styles.sideOptionTextActive,
                      ]}
                    >
                      {t('onboarding.ladki')}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setMySide('ladka')}
                    style={[
                      styles.sideOption,
                      mySide === 'ladka' && styles.sideOptionActive,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="account-tie"
                      size={18}
                      color={mySide === 'ladka' ? palette.primary : palette.textMuted}
                    />
                    <Text
                      style={[
                        styles.sideOptionText,
                        mySide === 'ladka' && styles.sideOptionTextActive,
                      ]}
                    >
                      {t('onboarding.ladka')}
                    </Text>
                  </Pressable>
                </View>

                <FormField
                  label={t('onboarding.mainVenue')}
                  placeholder={
                    lang === 'hi' ? 'जैसे: वाटिका मैरिज हॉल, पटना' : 'e.g. Vatika Hall, Patna'
                  }
                  value={mainVenue}
                  onChangeText={setMainVenue}
                />

                <FormField
                  label={`${t('onboarding.vivahDate')} *`}
                  placeholder="YYYY-MM-DD"
                  value={vivahDateStr}
                  onChangeText={(v) => {
                    setVivahDateStr(v);
                    if (detailsErrors.vivahDate) {
                      setDetailsErrors((e) => ({ ...e, vivahDate: undefined }));
                    }
                  }}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                  error={detailsErrors.vivahDate}
                />

                <MoneyInput
                  label={t('onboarding.totalBudget')}
                  valueRupeesText={budgetRupees}
                  onChangeRupeesText={setBudgetRupees}
                  placeholder="500000"
                />
              </Card>
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepContainer}>
              <View style={styles.ritualHeaderRow}>
                <View style={styles.flex}>
                  <Text style={styles.stepHeading}>{t('onboarding.selectRituals')}</Text>
                  <Text style={styles.stepSub}>{t('onboarding.selectRitualsSub')}</Text>
                </View>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>
                    {selectedKeys.length}/{BIHAR_EVENT_TEMPLATES.length}
                  </Text>
                </View>
              </View>

              <View style={styles.ritualList}>
                {BIHAR_EVENT_TEMPLATES.map((tpl) => {
                  const checked = selectedKeys.includes(tpl.key);
                  const eventDayMs = addDaysMs(getStartOfDayMs(vivahDateMs), tpl.dayOffset);
                  const dateLabel = formatDateShort(eventDayMs);
                  const ritualName = lang === 'hi' ? tpl.titleHi : tpl.title;
                  const secondaryName = lang === 'hi' ? tpl.title : tpl.titleHi;

                  return (
                    <Pressable
                      key={tpl.key}
                      onPress={() => toggleRitual(tpl.key)}
                      style={[
                        styles.ritualCard,
                        checked && styles.ritualCardSelected,
                        { borderLeftColor: tpl.color },
                      ]}
                    >
                      <View style={styles.ritualInfo}>
                        <Text style={styles.ritualTitle}>{ritualName}</Text>
                        <Text style={styles.ritualSecondary}>{secondaryName}</Text>
                        <View style={styles.ritualDateRow}>
                          <MaterialCommunityIcons
                            name="calendar-clock"
                            size={14}
                            color={palette.textMuted}
                          />
                          <Text style={styles.ritualDateText}>
                            {dateLabel} •{' '}
                            {tpl.dayOffset === 0
                              ? lang === 'hi'
                                ? 'विवाह दिवस'
                                : 'Vivah Day'
                              : tpl.dayOffset > 0
                                ? `+${tpl.dayOffset}d`
                                : `${tpl.dayOffset}d`}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.checkbox,
                          checked && styles.checkboxChecked,
                        ]}
                      >
                        {checked && (
                          <MaterialCommunityIcons
                            name="check"
                            size={16}
                            color={palette.textInverse}
                          />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {step === 4 && (
            <View style={styles.stepContainer}>
              <Text style={styles.stepHeading}>{t('onboarding.addHelpers')}</Text>
              <Text style={styles.stepSub}>
                {lang === 'hi'
                  ? 'शादी के कार्यों और खर्चों के प्रबंधन के लिए परिवार के सदस्यों को जोड़ें।'
                  : 'Add family members helping manage rituals, expenses, and guests.'}
              </Text>

              {helpers.map((helper, idx) => {
                const isOwner = idx === 0;
                return (
                  <Card
                    key={helper.key}
                    style={styles.helperCard}
                    accentColor={isOwner ? palette.primary : palette.accent}
                  >
                    <View style={styles.helperCardHeader}>
                      <View style={styles.helperTitleRow}>
                        <MaterialCommunityIcons
                          name={isOwner ? 'crown' : 'account-plus'}
                          size={18}
                          color={isOwner ? palette.primary : palette.accent}
                        />
                        <Text style={styles.helperIndex}>
                          {isOwner
                            ? lang === 'hi'
                              ? 'मुख्य व्यवस्थापक (Owner)'
                              : 'Primary Owner'
                            : lang === 'hi'
                              ? `सहयोगी #${idx + 1}`
                              : `Helper #${idx + 1}`}
                        </Text>
                      </View>

                      {!isOwner && (
                        <Pressable
                          onPress={() => handleRemoveHelper(helper.key)}
                          hitSlop={8}
                        >
                          <MaterialCommunityIcons
                            name="close-circle-outline"
                            size={22}
                            color={palette.danger}
                          />
                        </Pressable>
                      )}
                    </View>

                    <FormField
                      label={t('onboarding.helperName')}
                      placeholder={lang === 'hi' ? 'जैसे: रमेश कुमार' : 'e.g. Ramesh Kumar'}
                      value={helper.name}
                      onChangeText={(v) => updateHelper(helper.key, 'name', v)}
                    />

                    <View style={styles.twoColRow}>
                      <View style={styles.colItem}>
                        <FormField
                          label={t('onboarding.helperPhone')}
                          placeholder="9876543210"
                          keyboardType="phone-pad"
                          value={helper.phone}
                          onChangeText={(v) => updateHelper(helper.key, 'phone', v)}
                        />
                      </View>
                      <View style={styles.colItem}>
                        <FormField
                          label={t('onboarding.helperRelation')}
                          placeholder={lang === 'hi' ? 'चाचा / भाई' : 'Chacha / Bhai'}
                          value={helper.relation}
                          onChangeText={(v) => updateHelper(helper.key, 'relation', v)}
                        />
                      </View>
                    </View>
                  </Card>
                );
              })}

              <Button
                title={
                  lang === 'hi' ? 'एक और सहयोगी जोड़ें' : 'Add Another Helper'
                }
                variant="outline"
                icon="account-plus-outline"
                onPress={handleAddHelper}
                style={styles.addHelperBtn}
              />
            </View>
          )}
        </ScrollView>

        {/* Bottom Navigation Bar */}
        <View style={styles.footer}>
          {step > 1 ? (
            <Button
              title={t('common.back')}
              variant="outline"
              onPress={handleBack}
              style={styles.backBtn}
              disabled={submitting}
            />
          ) : null}

          {step < TOTAL_STEPS ? (
            <Button
              title={t('onboarding.next')}
              onPress={handleNext}
              icon="arrow-right"
              style={styles.nextBtn}
            />
          ) : (
            <Button
              title={t('onboarding.finishSetup')}
              onPress={handleFinish}
              loading={submitting}
              icon="check-decagram"
              style={styles.nextBtn}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.background,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    backgroundColor: palette.background,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.primarySoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  brandPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.primary,
  },
  stepLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  progressTrack: {
    height: 6,
    backgroundColor: palette.border,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: palette.primary,
    borderRadius: Radius.pill,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  stepContainer: {
    gap: Spacing.md,
  },
  heroBanner: {
    alignItems: 'center',
    backgroundColor: palette.primarySoft,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderColor: '#FECDD3',
    marginBottom: Spacing.sm,
  },
  heroIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: palette.primary,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 14,
    color: palette.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  sectionPrompt: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
    marginTop: Spacing.xs,
  },
  langGrid: {
    gap: Spacing.md,
  },
  langCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    borderWidth: 1.5,
    borderColor: palette.border,
    ...Shadows.card,
  },
  langCardActive: {
    borderColor: palette.primary,
    backgroundColor: palette.primarySoft,
  },
  langCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  langNative: {
    fontSize: 22,
    fontWeight: '800',
    color: palette.text,
  },
  langDesc: {
    fontSize: 13,
    color: palette.textSecondary,
  },
  stepHeading: {
    fontSize: 21,
    fontWeight: '800',
    color: palette.text,
  },
  stepSub: {
    fontSize: 13,
    color: palette.textSecondary,
    lineHeight: 19,
  },
  formCard: {
    padding: Spacing.lg,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  colItem: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
  },
  sideToggleRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  sideOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
  },
  sideOptionActive: {
    borderColor: palette.primary,
    backgroundColor: palette.primarySoft,
  },
  sideOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  sideOptionTextActive: {
    color: palette.primary,
  },
  ritualHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  countBadge: {
    backgroundColor: palette.accentSoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  countBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: palette.gold,
  },
  ritualList: {
    gap: Spacing.sm,
  },
  ritualCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: palette.border,
    borderLeftWidth: 4,
    ...Shadows.card,
  },
  ritualCardSelected: {
    borderColor: palette.primary,
    backgroundColor: '#FFF9FA',
  },
  ritualInfo: {
    flex: 1,
    marginRight: Spacing.md,
  },
  ritualTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  ritualSecondary: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  ritualDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  ritualDateText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textMuted,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
  },
  checkboxChecked: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  helperCard: {
    marginBottom: Spacing.xs,
  },
  helperCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  helperTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  helperIndex: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.text,
  },
  addHelperBtn: {
    marginTop: Spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: palette.surface,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  backBtn: {
    minWidth: 100,
  },
  nextBtn: {
    flex: 1,
  },
});

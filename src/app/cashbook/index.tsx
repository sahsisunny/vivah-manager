import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Button } from '@/components/ui/Button';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { formatRupees, parseRupeesToPaise } from '@/utils/money';
import { getSetting, setSetting } from '@/repositories/weddingRepo';
import { listEntries, VyavharEntryRow } from '@/repositories/vyavharRepo';
import {
  ExpenseWithPayments,
  listExpensesWithPayments,
} from '@/repositories/expenseRepo';
import { getGuestSummary, GuestSummary } from '@/repositories/guestRepo';

function openingCashKey(weddingId: string): string {
  return `opening_cash_${weddingId}`;
}

export default function CashbookScreen() {
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const lang = useAppStore((s) => s.lang);
  const palette = useThemePalette();
  const isHi = lang === 'hi';

  const [loading, setLoading] = useState(true);
  const [savingOpening, setSavingOpening] = useState(false);
  const [openingSavedFlash, setOpeningSavedFlash] = useState(false);

  const [openingCashPaise, setOpeningCashPaise] = useState(0);
  const [openingInputText, setOpeningInputText] = useState('');

  const [vyavharEntries, setVyavharEntries] = useState<VyavharEntryRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseWithPayments[]>([]);
  const [guestSummary, setGuestSummary] = useState<GuestSummary>({
    families: 0,
    totalHeads: 0,
    confirmedHeads: 0,
  });

  const loadData = useCallback(async () => {
    if (!activeWeddingId) {
      setLoading(false);
      return;
    }

    try {
      const [rawOpening, entries, expenseRows, gSummary] = await Promise.all([
        getSetting(openingCashKey(activeWeddingId)),
        listEntries(activeWeddingId),
        listExpensesWithPayments(activeWeddingId),
        getGuestSummary(activeWeddingId),
      ]);

      const parsedOpening = rawOpening ? Number.parseInt(rawOpening, 10) : 0;
      const safeOpening =
        Number.isFinite(parsedOpening) && parsedOpening >= 0 ? parsedOpening : 0;

      setOpeningCashPaise(safeOpening);
      setOpeningInputText(
        safeOpening > 0 ? String(Math.round(safeOpening / 100)) : ''
      );
      setVyavharEntries(entries);
      setExpenses(expenseRows);
      setGuestSummary(gSummary);
    } catch (err) {
      console.error('Cashbook load error:', err);
    } finally {
      setLoading(false);
    }
  }, [activeWeddingId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    if (refreshTick > 0) {
      loadData();
    }
  }, [refreshTick, loadData]);

  const cashStats = useMemo(() => {
    let cashVyavharReceivedPaise = 0;
    let cashVyavharGivenPaise = 0;

    for (const entry of vyavharEntries) {
      if (entry.kind !== 'cash') continue;
      if (entry.direction === 'received') {
        cashVyavharReceivedPaise += entry.amountPaise;
      } else {
        cashVyavharGivenPaise += entry.amountPaise;
      }
    }

    let cashExpensePaymentsPaise = 0;
    for (const exp of expenses) {
      for (const p of exp.payments) {
        if (p.mode === 'cash') {
          cashExpensePaymentsPaise += p.amountPaise;
        }
      }
    }

    const netCashInHandPaise =
      openingCashPaise +
      cashVyavharReceivedPaise -
      cashVyavharGivenPaise -
      cashExpensePaymentsPaise;

    return {
      cashVyavharReceivedPaise,
      cashVyavharGivenPaise,
      cashExpensePaymentsPaise,
      netCashInHandPaise,
    };
  }, [vyavharEntries, expenses, openingCashPaise]);

  const cateringStats = useMemo(() => {
    let cateringTotalPaise = 0;
    let cateringPaidPaise = 0;
    let cateringCount = 0;

    for (const exp of expenses) {
      const catName = (exp.category?.name ?? '').toLowerCase();
      if (catName.includes('catering') || catName.includes('halwai')) {
        cateringTotalPaise += exp.totalPaise;
        cateringPaidPaise += exp.paidPaise;
        cateringCount += 1;
      }
    }

    const { confirmedHeads, totalHeads } = guestSummary;
    const costPerConfirmedHeadPaise =
      confirmedHeads > 0 ? Math.round(cateringTotalPaise / confirmedHeads) : null;
    const costPerTotalHeadPaise =
      totalHeads > 0 ? Math.round(cateringTotalPaise / totalHeads) : null;

    return {
      cateringTotalPaise,
      cateringPaidPaise,
      cateringBalancePaise: cateringTotalPaise - cateringPaidPaise,
      cateringCount,
      confirmedHeads,
      totalHeads,
      costPerConfirmedHeadPaise,
      costPerTotalHeadPaise,
    };
  }, [expenses, guestSummary]);

  const handleSaveOpeningCash = async () => {
    if (!activeWeddingId) return;
    const trimmed = openingInputText.trim();
    const parsedPaise = trimmed === '' ? 0 : parseRupeesToPaise(trimmed);
    if (parsedPaise === null || parsedPaise < 0) {
      Alert.alert(
        isHi ? 'अमान्य राशि' : 'Invalid Amount',
        isHi
          ? 'कृपया सही प्रारंभिक नकद राशि दर्ज करें।'
          : 'Please enter a valid opening cash amount.'
      );
      return;
    }

    setSavingOpening(true);
    try {
      await setSetting(openingCashKey(activeWeddingId), String(parsedPaise));
      setOpeningCashPaise(parsedPaise);
      setOpeningSavedFlash(true);
      setTimeout(() => setOpeningSavedFlash(false), 2000);
    } catch (err) {
      console.error('Save opening cash error:', err);
      Alert.alert(
        isHi ? 'त्रुटि' : 'Error',
        isHi ? 'राशि सहेजी नहीं जा सकी।' : 'Could not save opening cash balance.'
      );
    } finally {
      setSavingOpening(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      </ScreenContainer>
    );
  }

  const isNetNegative = cashStats.netCashInHandPaise < 0;

  return (
    <ScreenContainer scroll>
      {/* Hero Net Cash in Hand Card */}
      <Card
        style={{
          ...styles.heroCard,
          backgroundColor: isNetNegative ? Colors.dangerSoft : palette.primarySoft,
          borderColor: isNetNegative ? Colors.danger : palette.primary,
        }}
      >
        <View style={styles.heroHeader}>
          <View
            style={[
              styles.heroIconWrap,
              {
                backgroundColor: isNetNegative ? Colors.danger : palette.primary,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="cash-multiple"
              size={24}
              color={Colors.textInverse}
            />
          </View>
          <View style={styles.heroTitleWrap}>
            <Text style={styles.heroKicker}>
              {isHi ? 'हाथ में कुल नकद' : 'NET CASH IN HAND'}
            </Text>
            <Text
              style={[
                styles.heroAmount,
                { color: isNetNegative ? Colors.danger : palette.primary },
              ]}
            >
              {formatRupees(cashStats.netCashInHandPaise)}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? 'प्रारंभिक नकद शेष' : 'Opening Cash Balance'}
          </Text>
          <Text style={styles.ledgerValue}>
            {formatRupees(openingCashPaise)}
          </Text>
        </View>

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? '+ नकद व्यवहार प्राप्त' : '+ Cash Vyavhar Received'}
          </Text>
          <Text style={[styles.ledgerValue, { color: Colors.success }]}>
            +{formatRupees(cashStats.cashVyavharReceivedPaise)}
          </Text>
        </View>

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? '− नकद व्यवहार दिया गया' : '− Cash Vyavhar Given'}
          </Text>
          <Text style={[styles.ledgerValue, { color: Colors.danger }]}>
            −{formatRupees(cashStats.cashVyavharGivenPaise)}
          </Text>
        </View>

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? '− नकद खर्च भुगतान' : '− Cash Expense Payments'}
          </Text>
          <Text style={[styles.ledgerValue, { color: Colors.danger }]}>
            −{formatRupees(cashStats.cashExpensePaymentsPaise)}
          </Text>
        </View>
      </Card>

      {/* Opening Cash Balance Input */}
      <SectionHeader
        title={isHi ? 'प्रारंभिक नकद शेष' : 'Opening Cash Balance'}
      />
      <Card>
        <MoneyInput
          label={
            isHi
              ? 'शादी से पहले हाथ में नकद (वैकल्पिक)'
              : 'Starting Cash in Hand (Optional)'
          }
          valueRupeesText={openingInputText}
          onChangeRupeesText={setOpeningInputText}
          placeholder="0"
        />
        <View style={styles.saveRow}>
          <Button
            title={
              openingSavedFlash
                ? isHi
                  ? 'सहेजा गया'
                  : 'Saved'
                : isHi
                  ? 'शेष सहेजें'
                  : 'Save Opening Cash'
            }
            icon={openingSavedFlash ? 'check-circle' : 'content-save'}
            onPress={handleSaveOpeningCash}
            loading={savingOpening}
            compact
            style={styles.saveButton}
          />
        </View>
      </Card>

      {/* Per-Plate Catering Estimator */}
      <SectionHeader
        title={isHi ? 'प्रति थाली (कैटरिंग) अनुमान' : 'Per-Plate Catering Estimator'}
      />
      <Card accentColor={palette.accent}>
        <View style={styles.perPlateGrid}>
          <View
            style={[
              styles.perPlateBox,
              { backgroundColor: palette.primarySoft },
            ]}
          >
            <Text style={styles.perPlateLabel}>
              {isHi ? 'प्रति कन्फर्म मेहमान' : 'Cost per Confirmed Head'}
            </Text>
            <Text style={[styles.perPlateValue, { color: palette.primary }]}>
              {cateringStats.costPerConfirmedHeadPaise !== null
                ? formatRupees(cateringStats.costPerConfirmedHeadPaise)
                : '—'}
            </Text>
            <Text style={styles.perPlateSub}>
              {cateringStats.confirmedHeads}{' '}
              {isHi ? 'कन्फर्म मेहमान' : 'confirmed heads'}
            </Text>
          </View>

          <View
            style={[
              styles.perPlateBox,
              { backgroundColor: palette.accentSoft },
            ]}
          >
            <Text style={styles.perPlateLabel}>
              {isHi ? 'प्रति आमंत्रित मेहमान' : 'Cost per Total Invited Head'}
            </Text>
            <Text style={[styles.perPlateValue, { color: Colors.gold }]}>
              {cateringStats.costPerTotalHeadPaise !== null
                ? formatRupees(cateringStats.costPerTotalHeadPaise)
                : '—'}
            </Text>
            <Text style={styles.perPlateSub}>
              {cateringStats.totalHeads}{' '}
              {isHi ? 'कुल आमंत्रित' : 'total invited heads'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? 'कुल कैटरिंग / हलवाई खर्च' : 'Total Catering / Halwai Committed'}
          </Text>
          <Text style={styles.ledgerValue}>
            {formatRupees(cateringStats.cateringTotalPaise)}
          </Text>
        </View>

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? 'कैटरिंग भुगतान हो चुका' : 'Catering Paid'}
          </Text>
          <Text style={[styles.ledgerValue, { color: Colors.success }]}>
            {formatRupees(cateringStats.cateringPaidPaise)}
          </Text>
        </View>

        <View style={styles.ledgerRow}>
          <Text style={styles.ledgerLabel}>
            {isHi ? 'कैटरिंग शेष' : 'Catering Balance'}
          </Text>
          <Text style={styles.ledgerValue}>
            {formatRupees(cateringStats.cateringBalancePaise)}
          </Text>
        </View>

        {cateringStats.cateringCount === 0 ? (
          <View style={styles.hintBox}>
            <MaterialCommunityIcons
              name="silverware-fork-knife"
              size={18}
              color={Colors.textSecondary}
            />
            <Text style={styles.hintText}>
              {isHi
                ? 'प्रति थाली लागत देखने के लिए "Catering" या "Halwai" श्रेणी में खर्च जोड़ें।'
                : 'Add expenses under a "Catering" or "Halwai" category to calculate per-plate cost.'}
            </Text>
          </View>
        ) : null}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    marginTop: Spacing.xs,
    borderWidth: 1.5,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitleWrap: {
    flex: 1,
  },
  heroKicker: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.6,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '800',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  ledgerLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
    flex: 1,
    paddingRight: Spacing.sm,
  },
  ledgerValue: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  saveRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  saveButton: {
    minWidth: 160,
  },
  perPlateGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  perPlateBox: {
    flex: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  perPlateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  perPlateValue: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
  },
  perPlateSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceAlt,
    borderRadius: Radius.sm,
    padding: Spacing.md,
    marginTop: Spacing.sm,
  },
  hintText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
});

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { FormField } from '@/components/ui/FormField';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { Button } from '@/components/ui/Button';
import { NativeDateTimeField } from '@/components/ui/NativeDateTimeField';
import { Radius, Spacing } from '@/theme/tokens';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  createExpense,
  ExpenseCategoryRow,
  getExpenseDetail,
  listCategories,
  updateExpense,
} from '@/repositories/expenseRepo';
import { listVendors, VendorRow } from '@/repositories/vendorRepo';
import { EventRow, listEvents } from '@/repositories/eventRepo';
import { expenseSchema } from '@/validation/schemas';

type PaymentMode = 'cash' | 'upi' | 'cheque' | 'bank' | 'other';

const PAYMENT_MODES: Array<{ key: PaymentMode; label: string }> = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'bank', label: 'Bank' },
  { key: 'cheque', label: 'Cheque' },
  { key: 'other', label: 'Other' },
];

function parseDateOnly(dateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d.getTime();
}

export default function ExpenseFormScreen() {
  const { id, eventId: initialEventId } = useLocalSearchParams<{
    id?: string;
    eventId?: string;
  }>();
  const isEditing = Boolean(id);
  const router = useRouter();
  const navigation = useNavigation();
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [categories, setCategories] = useState<ExpenseCategoryRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);

  const [title, setTitle] = useState('');
  const [totalRupeesText, setTotalRupeesText] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [eventId, setEventId] = useState<string | null>(initialEventId ?? null);
  const [dueDateMs, setDueDateMs] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [existingPaidPaise, setExistingPaidPaise] = useState(0);

  const [hasAdvance, setHasAdvance] = useState(false);
  const [advanceRupeesText, setAdvanceRupeesText] = useState('');
  const [advanceMode, setAdvanceMode] = useState<PaymentMode>('upi');

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isEditing) {
      navigation.setOptions({ title: 'Edit Expense' });
    }
  }, [isEditing, navigation]);

  useEffect(() => {
    if (!activeWeddingId) {
      setLoading(false);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        const [cats, vends, evs, existing] = await Promise.all([
          listCategories(activeWeddingId),
          listVendors(activeWeddingId),
          listEvents(activeWeddingId),
          id ? getExpenseDetail(id) : Promise.resolve(null),
        ]);
        if (!mounted) return;
        setCategories(cats);
        setVendors(vends);
        setEvents(evs);
        if (existing) {
          setTitle(existing.title);
          setTotalRupeesText(String(Math.round(existing.totalPaise / 100)));
          setCategoryId(existing.categoryId ?? cats[0]?.id ?? '');
          setVendorId(existing.vendorId ?? null);
          setEventId(existing.eventId ?? null);
          setDueDateMs(existing.dueOn ?? null);
          setNotes(existing.notes ?? '');
          setExistingPaidPaise(existing.paidPaise);
        } else if (cats.length > 0) {
          setCategoryId(cats[0].id);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [activeWeddingId, id]);

  const handleSave = async () => {
    if (!activeWeddingId) return;

    const fieldErrors: Record<string, string> = {};
    const totalRupees = parseInt(totalRupeesText.replace(/[^0-9]/g, '') || '0', 10);
    const totalPaise = totalRupees * 100;

    const dueOn: number | null = dueDateMs;

    const advanceRupees = parseInt(
      advanceRupeesText.replace(/[^0-9]/g, '') || '0',
      10
    );
    const advancePaise = advanceRupees * 100;
    if (!isEditing && hasAdvance && advancePaise <= 0) {
      fieldErrors.advance = 'Enter an advance amount greater than 0';
    }

    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    const parsed = expenseSchema.safeParse({
      title,
      categoryId,
      vendorId,
      eventId,
      totalPaise,
      dueOn,
      notes: notes.trim() || null,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});

    if (isEditing && id) {
      const performUpdate = async () => {
        setSaving(true);
        try {
          await updateExpense(id, {
            title: parsed.data.title,
            categoryId: parsed.data.categoryId,
            vendorId: parsed.data.vendorId ?? null,
            eventId: parsed.data.eventId ?? null,
            totalPaise: parsed.data.totalPaise,
            dueOn: parsed.data.dueOn ?? null,
            notes: parsed.data.notes ?? null,
          });
          bumpRefresh();
          router.back();
        } catch (e) {
          console.error('Failed to update expense:', e);
          Alert.alert('Error', 'Could not update expense.');
        } finally {
          setSaving(false);
        }
      };

      if (parsed.data.totalPaise < existingPaidPaise) {
        Alert.alert(
          'Total Below Paid Amount',
          'Total is less than already paid amount. Continue?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Continue',
              onPress: () => {
                void performUpdate();
              },
            },
          ]
        );
        return;
      }

      await performUpdate();
      return;
    }

    setSaving(true);
    try {
      await createExpense(
        activeWeddingId,
        {
          title: parsed.data.title,
          categoryId: parsed.data.categoryId,
          vendorId: parsed.data.vendorId ?? null,
          eventId: parsed.data.eventId ?? null,
          totalPaise: parsed.data.totalPaise,
          dueOn: parsed.data.dueOn ?? null,
          notes: parsed.data.notes ?? null,
        },
        hasAdvance && advancePaise > 0
          ? {
              amountPaise: advancePaise,
              mode: advanceMode,
              paidOn: Date.now(),
              note: 'Advance payment',
            }
          : undefined
      );
      bumpRefresh();
      router.back();
    } catch (e) {
      console.error('Failed to create expense:', e);
      Alert.alert('Error', 'Could not save expense.');
    } finally {
      setSaving(false);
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

  return (
    <ScreenContainer scroll>
      <FormField
        label="Expense Title *"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Halwai & Catering"
        error={errors.title}
      />

      <MoneyInput
        label="Total Amount *"
        valueRupeesText={totalRupeesText}
        onChangeRupeesText={setTotalRupeesText}
        error={errors.totalPaise}
      />

      {/* Category Picker */}
      <View style={styles.pickerSection}>
        <Text style={styles.pickerLabel}>Category *</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {categories.map((cat) => {
            const active = categoryId === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setCategoryId(cat.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {errors.categoryId ? (
          <Text style={styles.errorText}>{errors.categoryId}</Text>
        ) : null}
      </View>

      {/* Vendor Picker */}
      <View style={styles.pickerSection}>
        <Text style={styles.pickerLabel}>Vendor (Optional)</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Pressable
            onPress={() => setVendorId(null)}
            style={[styles.chip, vendorId === null && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                vendorId === null && styles.chipTextActive,
              ]}
            >
              None
            </Text>
          </Pressable>
          {vendors.map((v) => {
            const active = vendorId === v.id;
            return (
              <Pressable
                key={v.id}
                onPress={() => setVendorId(v.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {v.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Event Picker */}
      <View style={styles.pickerSection}>
        <Text style={styles.pickerLabel}>Linked Event (Optional)</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Pressable
            onPress={() => setEventId(null)}
            style={[styles.chip, eventId === null && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                eventId === null && styles.chipTextActive,
              ]}
            >
              None
            </Text>
          </Pressable>
          {events.map((ev) => {
            const active = eventId === ev.id;
            return (
              <Pressable
                key={ev.id}
                onPress={() => setEventId(ev.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {ev.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.pickerSection}>
        <View style={styles.switchRow}>
          <Text style={styles.pickerLabel}>Set Payment Due Date</Text>
          <Switch
            value={dueDateMs !== null}
            onValueChange={(on) => setDueDateMs(on ? Date.now() + 7 * 86400000 : null)}
            trackColor={{ false: palette.borderStrong, true: palette.primarySoft }}
            thumbColor={dueDateMs !== null ? palette.primary : palette.surface}
          />
        </View>
        {dueDateMs !== null ? (
          <NativeDateTimeField
            label="Due Date"
            valueMs={dueDateMs}
            mode="date"
            onChangeMs={setDueDateMs}
          />
        ) : null}
      </View>

      <FormField
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="Package details, headcount, or terms"
        multiline
        numberOfLines={3}
        style={styles.multilineInput}
        error={errors.notes}
      />

      {/* Optional Advance Payment */}
      {!isEditing ? (
        <View style={styles.advanceBox}>
          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchLabel}>Record Advance Payment</Text>
              <Text style={styles.switchSub}>
                Log an initial payment right away
              </Text>
            </View>
            <Switch
              value={hasAdvance}
              onValueChange={setHasAdvance}
              trackColor={{ false: palette.borderStrong, true: palette.primarySoft }}
              thumbColor={hasAdvance ? palette.primary : palette.surface}
            />
          </View>

          {hasAdvance ? (
            <View style={styles.advanceFields}>
              <MoneyInput
                label="Advance Amount *"
                valueRupeesText={advanceRupeesText}
                onChangeRupeesText={setAdvanceRupeesText}
                error={errors.advance}
              />
              <Text style={styles.pickerLabel}>Payment Mode</Text>
              <View style={styles.modeRow}>
                {PAYMENT_MODES.map((m) => {
                  const active = advanceMode === m.key;
                  return (
                    <Pressable
                      key={m.key}
                      onPress={() => setAdvanceMode(m.key)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      <Button
        title={isEditing ? 'Update Expense' : 'Save Expense'}
        icon="check"
        loading={saving}
        onPress={handleSave}
        style={styles.saveBtn}
      />
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerSection: {
    marginBottom: Spacing.md,
  },
  pickerLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: Spacing.xs,
  },
  chipRow: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  chipActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  chipTextActive: {
    color: palette.primary,
  },
  errorText: {
    fontSize: 12,
    color: palette.danger,
    marginTop: 4,
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  advanceBox: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchTextWrap: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  switchSub: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  advanceFields: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  saveBtn: {
    marginBottom: Spacing.xl,
  },
});


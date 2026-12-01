import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  addPayment,
  ExpenseDetail,
  ExpenseStatus,
  getExpenseDetail,
  softDeleteExpense,
  softDeletePayment,
} from '@/repositories/expenseRepo';
import { listMembers, MemberRow } from '@/repositories/weddingRepo';
import { pickReceiptImage, saveReceiptImage } from '@/adapters/files';
import { paymentSchema } from '@/validation/schemas';
import { formatDateShort } from '@/utils/dates';
import { formatRupees } from '@/utils/money';

type PaymentMode = 'cash' | 'upi' | 'cheque' | 'bank' | 'other';

const PAYMENT_MODES: Array<{ key: PaymentMode; label: string }> = [
  { key: 'upi', label: 'UPI' },
  { key: 'cash', label: 'Cash' },
  { key: 'bank', label: 'Bank' },
  { key: 'cheque', label: 'Cheque' },
  { key: 'other', label: 'Other' },
];

const STATUS_BADGE: Record<ExpenseStatus, { label: string; tone: BadgeTone }> = {
  unpaid: { label: 'Unpaid', tone: 'danger' },
  partial: { label: 'Partial', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  overpaid: { label: 'Overpaid', tone: 'info' },
};

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();

  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<ExpenseDetail | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);

  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [amountRupeesText, setAmountRupeesText] = useState('');
  const [mode, setMode] = useState<PaymentMode>('upi');
  const [paidByMemberId, setPaidByMemberId] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | undefined>(undefined);
  const [savingPayment, setSavingPayment] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!id || !activeWeddingId) {
      setLoading(false);
      return;
    }
    try {
      const [exp, mems] = await Promise.all([
        getExpenseDetail(id),
        listMembers(activeWeddingId),
      ]);
      setDetail(exp);
      setMembers(mems);
      if (exp) {
        navigation.setOptions({ title: exp.title });
      }
    } catch (e) {
      console.error('Failed to load expense detail:', e);
    } finally {
      setLoading(false);
    }
  }, [id, activeWeddingId, navigation]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m.name])),
    [members]
  );

  const openPaymentModal = () => {
    if (!detail) return;
    const remainingRupees = Math.max(0, Math.round(detail.balancePaise / 100));
    setAmountRupeesText(remainingRupees > 0 ? String(remainingRupees) : '');
    setMode('upi');
    setPaidByMemberId(null);
    setReference('');
    setNote('');
    setReceiptPath(null);
    setPaymentError(undefined);
    setPaymentModalVisible(true);
  };

  const handlePickReceipt = async (source: 'camera' | 'library') => {
    try {
      const picked = await pickReceiptImage(source);
      if (!picked) return;
      const saved = await saveReceiptImage(picked);
      setReceiptPath(saved);
    } catch (e) {
      console.error('Failed to pick receipt:', e);
      Alert.alert('Error', 'Could not attach receipt photo.');
    }
  };

  const handleSavePayment = async () => {
    if (!id) return;
    const rupees = parseInt(amountRupeesText.replace(/[^0-9]/g, '') || '0', 10);
    const amountPaise = rupees * 100;

    const parsed = paymentSchema.safeParse({
      expenseId: id,
      amountPaise,
      mode,
      paidOn: Date.now(),
      paidByMemberId,
      reference: reference.trim() || null,
      note: note.trim() || null,
      receiptPath,
    });

    if (!parsed.success) {
      setPaymentError(parsed.error.issues[0]?.message ?? 'Invalid payment');
      return;
    }

    setPaymentError(undefined);
    setSavingPayment(true);
    try {
      await addPayment(id, {
        amountPaise: parsed.data.amountPaise,
        mode: parsed.data.mode,
        paidOn: parsed.data.paidOn,
        paidByMemberId: parsed.data.paidByMemberId ?? null,
        reference: parsed.data.reference ?? null,
        note: parsed.data.note ?? null,
        receiptPath: parsed.data.receiptPath ?? null,
      });
      setPaymentModalVisible(false);
      bumpRefresh();
    } catch (e) {
      console.error('Failed to add payment:', e);
      Alert.alert('Error', 'Could not save payment.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePayment = (paymentId: string) => {
    Alert.alert('Delete Payment', 'Remove this payment record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await softDeletePayment(paymentId);
          bumpRefresh();
        },
      },
    ]);
  };

  const handleDeleteExpense = () => {
    if (!id) return;
    Alert.alert(
      'Delete Expense',
      'Move this expense and its payment records to trash?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await softDeleteExpense(id);
            bumpRefresh();
            router.back();
          },
        },
      ]
    );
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

  if (!detail) {
    return (
      <ScreenContainer>
        <EmptyState
          icon="currency-inr"
          title="Expense not found"
          actionTitle="Go Back"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const badge = STATUS_BADGE[detail.status];

  return (
    <ScreenContainer scroll>
      {/* Summary Card */}
      <Card style={styles.summaryCard}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>{detail.title}</Text>
          <Badge label={badge.label} tone={badge.tone} />
        </View>

        {detail.dueOn ? (
          <Text style={styles.dueText}>
            Due on {formatDateShort(detail.dueOn)}
          </Text>
        ) : null}

        {detail.notes ? <Text style={styles.notes}>{detail.notes}</Text> : null}

        <View style={styles.metricsRow}>
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Total</Text>
            <Text style={styles.metricVal}>
              {formatRupees(detail.totalPaise)}
            </Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Paid</Text>
            <Text style={[styles.metricVal, { color: palette.success }]}>
              {formatRupees(detail.paidPaise)}
            </Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricCol}>
            <Text style={styles.metricLabel}>Balance</Text>
            <Text style={[styles.metricVal, { color: palette.primary }]}>
              {formatRupees(detail.balancePaise)}
            </Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <Button
            title={detail.balancePaise > 0 ? 'Pay Balance' : 'Add Payment'}
            icon="cash-plus"
            compact
            onPress={openPaymentModal}
            style={styles.actionBtn}
          />
          <Button
            title="Edit"
            icon="pencil-outline"
            variant="outline"
            compact
            onPress={() => router.push(`/expenses/form?id=${detail.id}`)}
          />
          <Button
            title="Delete"
            icon="trash-can-outline"
            variant="danger"
            compact
            onPress={handleDeleteExpense}
          />
        </View>
      </Card>

      {/* Payment History */}
      <SectionHeader title={`Payment History (${detail.payments.length})`} />

      {detail.payments.length === 0 ? (
        <EmptyState
          icon="receipt-text-outline"
          title="No payments yet"
          subtitle="Tap Pay Balance above to record a payment."
        />
      ) : (
        detail.payments.map((p) => {
          const paidByName = p.paidByMemberId
            ? memberMap.get(p.paidByMemberId)
            : null;
          return (
            <Card key={p.id} style={styles.paymentCard}>
              <View style={styles.paymentTop}>
                <View style={styles.paymentLeft}>
                  <Text style={styles.paymentAmount}>
                    {formatRupees(p.amountPaise)}
                  </Text>
                  <Text style={styles.paymentDate}>
                    {formatDateShort(p.paidOn)}
                    {paidByName ? ` • Paid by ${paidByName}` : ''}
                  </Text>
                </View>
                <View style={styles.paymentRight}>
                  <Badge label={p.mode.toUpperCase()} tone="primary" />
                  <Pressable
                    onPress={() => handleDeletePayment(p.id)}
                    hitSlop={8}
                  >
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={18}
                      color={palette.danger}
                    />
                  </Pressable>
                </View>
              </View>

              {p.reference ? (
                <Text style={styles.paymentMeta}>Ref: {p.reference}</Text>
              ) : null}
              {p.note ? <Text style={styles.paymentMeta}>{p.note}</Text> : null}

              {p.receiptPath ? (
                <Pressable
                  onPress={() => setPreviewUri(p.receiptPath)}
                  style={styles.receiptThumbWrap}
                >
                  <Image
                    source={{ uri: p.receiptPath }}
                    style={styles.receiptThumb}
                  />
                  <Text style={styles.receiptLabel}>View Receipt</Text>
                </Pressable>
              ) : null}
            </Card>
          );
        })
      )}

      {/* Add Payment Modal */}
      <KeyboardModal
        visible={paymentModalVisible}
        align="bottom"
        onClose={() => setPaymentModalVisible(false)}
      >
        <View style={styles.modalCard}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.modalTitle}>Record Payment</Text>

            <MoneyInput
              label="Amount *"
              valueRupeesText={amountRupeesText}
              onChangeRupeesText={setAmountRupeesText}
              error={paymentError}
            />

            <Text style={styles.fieldLabel}>Payment Mode</Text>
            <View style={styles.chipWrap}>
              {PAYMENT_MODES.map((m) => {
                const active = mode === m.key;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => setMode(m.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {members.length > 0 ? (
              <View style={styles.memberSection}>
                <Text style={styles.fieldLabel}>Paid By (Optional)</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalChips}
                >
                  <Pressable
                    onPress={() => setPaidByMemberId(null)}
                    style={[
                      styles.chip,
                      paidByMemberId === null && styles.chipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        paidByMemberId === null && styles.chipTextActive,
                      ]}
                    >
                      Not specified
                    </Text>
                  </Pressable>
                  {members.map((m) => {
                    const active = paidByMemberId === m.id;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => setPaidByMemberId(m.id)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          {m.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <FormField
              label="Reference / Transaction ID"
              value={reference}
              onChangeText={setReference}
              placeholder="e.g. UPI Ref 123456"
            />

            <FormField
              label="Note"
              value={note}
              onChangeText={setNote}
              placeholder="Optional note"
            />

            <Text style={styles.fieldLabel}>Receipt Photo</Text>
            <View style={styles.receiptBtnRow}>
              <Button
                title="Camera"
                icon="camera"
                variant="outline"
                compact
                onPress={() => handlePickReceipt('camera')}
                style={styles.receiptBtn}
              />
              <Button
                title="Gallery"
                icon="image-outline"
                variant="outline"
                compact
                onPress={() => handlePickReceipt('library')}
                style={styles.receiptBtn}
              />
            </View>

            {receiptPath ? (
              <View style={styles.attachedRow}>
                <Image
                  source={{ uri: receiptPath }}
                  style={styles.attachedThumb}
                />
                <Pressable onPress={() => setReceiptPath(null)}>
                  <Text style={styles.removeReceipt}>Remove Receipt</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="outline"
                compact
                onPress={() => setPaymentModalVisible(false)}
                style={styles.modalBtn}
              />
              <Button
                title="Save Payment"
                compact
                loading={savingPayment}
                onPress={handleSavePayment}
                style={styles.modalBtn}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardModal>

      {/* Receipt Preview Modal */}
      <Modal
        visible={Boolean(previewUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewUri(null)}
      >
        <Pressable
          style={styles.previewBackdrop}
          onPress={() => setPreviewUri(null)}
        >
          {previewUri ? (
            <Image
              source={{ uri: previewUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          ) : null}
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    marginBottom: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: palette.text,
  },
  dueText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.warning,
    marginTop: 4,
  },
  notes: {
    fontSize: 14,
    color: palette.textSecondary,
    marginTop: Spacing.xs,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    marginTop: Spacing.md,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: palette.border,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.text,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  actionBtn: {
    flex: 1,
  },
  paymentCard: {
    marginBottom: Spacing.sm,
  },
  paymentTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  paymentLeft: {
    flex: 1,
  },
  paymentAmount: {
    fontSize: 17,
    fontWeight: '800',
    color: palette.text,
  },
  paymentDate: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  paymentRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  paymentMeta: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 6,
  },
  receiptThumbWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  receiptThumb: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
  },
  receiptLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.primary,
  },
  modalCard: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
    maxHeight: '90%',
    ...Shadows.elevated,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: palette.text,
    marginBottom: Spacing.md,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: Spacing.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  horizontalChips: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  memberSection: {
    marginBottom: Spacing.md,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: palette.background,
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
  receiptBtnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  receiptBtn: {
    flex: 1,
  },
  attachedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  attachedThumb: {
    width: 56,
    height: 56,
    borderRadius: Radius.sm,
  },
  removeReceipt: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.danger,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  previewImage: {
    width: '100%',
    height: '80%',
  },
});


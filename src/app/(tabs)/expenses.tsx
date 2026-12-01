import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  BudgetSummary,
  CategoryBreakdownItem,
  createCategory,
  ExpenseStatus,
  ExpenseWithPayments,
  getBudgetSummary,
  listExpensesWithPayments,
  softDeleteCategory,
  updateCategory,
} from '@/repositories/expenseRepo';
import { formatDateShort } from '@/utils/dates';
import { formatRupees } from '@/utils/money';
import {
  CategoryComparisonChart,
  ExpenseDonutChart,
  PaymentModeChart,
} from '@/components/charts/ExpenseCharts';
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { NativeFab } from '@/components/ui/NativeFab';

type ViewMode = 'list' | 'charts' | 'budget';
type StatusFilter = 'all' | 'unpaid' | 'partial' | 'paid';

const STATUS_CHIPS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'partial', label: 'Partial' },
  { key: 'paid', label: 'Paid' },
];

const STATUS_BADGE: Record<ExpenseStatus, { label: string; tone: BadgeTone }> = {
  unpaid: { label: 'Unpaid', tone: 'danger' },
  partial: { label: 'Partial', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  overpaid: { label: 'Overpaid', tone: 'info' },
};

export default function ExpensesScreen() {
  const router = useRouter();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const activeWedding = useAppStore((s) => s.activeWedding);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [expenses, setExpenses] = useState<ExpenseWithPayments[]>([]);
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryBreakdownItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catNameHi, setCatNameHi] = useState('');
  const [budgetRupeesText, setBudgetRupeesText] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeWeddingId) {
      setExpenses([]);
      setBudgetSummary(null);
      setLoading(false);
      return;
    }
    try {
      const [expRows, summary] = await Promise.all([
        listExpensesWithPayments(activeWeddingId),
        getBudgetSummary(activeWeddingId),
      ]);
      setExpenses(expRows);
      setBudgetSummary(summary);
    } catch (e) {
      console.error('Failed to load expenses:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'paid') {
          if (exp.status !== 'paid' && exp.status !== 'overpaid') return false;
        } else if (exp.status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      const hay = [
        exp.title,
        exp.notes ?? '',
        exp.category?.name ?? '',
        exp.vendor?.name ?? '',
        exp.event?.title ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [expenses, search, statusFilter]);

  const sumCategoryBudgets = useMemo(() => {
    if (!budgetSummary) return 0;
    return budgetSummary.categoryBreakdown.reduce(
      (sum, c) => sum + c.budgetPaise,
      0
    );
  }, [budgetSummary]);

  const totalWeddingBudget = activeWedding?.totalBudget ?? 0;
  const budgetsExceedTotal =
    totalWeddingBudget > 0 && sumCategoryBudgets > totalWeddingBudget;

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatNameHi('');
    setBudgetRupeesText('');
    setCategoryModalVisible(true);
  };

  const openEditCategoryBudget = (cat: CategoryBreakdownItem) => {
    if (!cat.categoryId) return;
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatNameHi(cat.nameHi ?? '');
    setBudgetRupeesText(
      cat.budgetPaise > 0 ? String(Math.round(cat.budgetPaise / 100)) : ''
    );
    setCategoryModalVisible(true);
  };

  const handleSaveCategoryBudget = async () => {
    if (!activeWeddingId) return;
    const trimmedName = catName.trim();
    if (!trimmedName) {
      Alert.alert('Validation', 'Category name is required.');
      return;
    }
    const rupees = parseInt(budgetRupeesText.replace(/[^0-9]/g, '') || '0', 10);
    setSavingBudget(true);
    try {
      if (editingCategory?.categoryId) {
        await updateCategory(editingCategory.categoryId, {
          name: trimmedName,
          nameHi: catNameHi.trim() || null,
          budgetPaise: rupees * 100,
        });
      } else {
        await createCategory(activeWeddingId, {
          name: trimmedName,
          nameHi: catNameHi.trim() || null,
          icon: 'tag-outline',
          budgetPaise: rupees * 100,
        });
      }
      setCategoryModalVisible(false);
      setEditingCategory(null);
      bumpRefresh();
    } catch (e) {
      console.error('Failed to save category:', e);
      Alert.alert('Error', 'Could not save category.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleDeleteCategory = (cat: CategoryBreakdownItem) => {
    if (!cat.categoryId) return;
    Alert.alert(
      'Delete Category',
      `Remove "${cat.name}"? Linked expenses will stay intact as Uncategorized.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await softDeleteCategory(cat.categoryId!);
            setCategoryModalVisible(false);
            setEditingCategory(null);
            bumpRefresh();
          },
        },
      ]
    );
  };

  const renderExpenseItem = ({ item }: { item: ExpenseWithPayments }) => {
    const badge = STATUS_BADGE[item.status];
    return (
      <Card
        onPress={() => router.push(`/expenses/${item.id}`)}
        style={styles.expenseCard}
      >
        <View style={styles.expenseTop}>
          <View style={styles.expenseTitleWrap}>
            <Text style={styles.expenseTitle}>{item.title}</Text>
            <Text style={styles.expenseMeta}>
              {item.category?.name ?? 'Uncategorized'}
              {item.vendor ? ` • ${item.vendor.name}` : ''}
              {item.event ? ` • ${item.event.title}` : ''}
            </Text>
          </View>
          <View style={styles.expenseRight}>
            <Text style={styles.expenseAmount}>
              {formatRupees(item.totalPaise)}
            </Text>
            <Badge label={badge.label} tone={badge.tone} />
          </View>
        </View>

        <View style={styles.expenseBottom}>
          <Text style={styles.expenseSubMeta}>
            Paid: {formatRupees(item.paidPaise)} • Bal:{' '}
            {formatRupees(item.balancePaise)}
          </Text>
          {item.dueOn ? (
            <Text style={styles.dueText}>Due {formatDateShort(item.dueOn)}</Text>
          ) : null}
        </View>
      </Card>
    );
  };

  return (
    <ScreenContainer safeTop headerTitle="Expenses & Budget">
      {/* Native Segmented Control (UISegmentedControl on iOS / Material on Android) */}
      <NativeSegmentedControl
        values={['Expenses', 'Charts', 'Budget']}
        selectedIndex={viewMode === 'list' ? 0 : viewMode === 'charts' ? 1 : 2}
        onChange={(idx) =>
          setViewMode(idx === 0 ? 'list' : idx === 1 ? 'charts' : 'budget')
        }
      />

      {viewMode === 'list' ? (
        <View style={styles.flex}>
          {/* Summary Strip */}
          <Card style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Committed</Text>
                <Text style={styles.summaryVal}>
                  {formatRupees(budgetSummary?.totalCommitted ?? 0)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Paid</Text>
                <Text style={[styles.summaryVal, { color: palette.success }]}>
                  {formatRupees(budgetSummary?.totalPaid ?? 0)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Balance</Text>
                <Text style={[styles.summaryVal, { color: palette.primary }]}>
                  {formatRupees(budgetSummary?.totalBalance ?? 0)}
                </Text>
              </View>
            </View>
          </Card>

          {/* Search Row */}
          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <MaterialCommunityIcons
                name="magnify"
                size={20}
                color={palette.textMuted}
              />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search expenses, vendor..."
                placeholderTextColor={palette.textMuted}
              />
              {search.length > 0 ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color={palette.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Status Filter Chips */}
          <View style={styles.chipRow}>
            {STATUS_CHIPS.map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <Pressable
                  key={chip.key}
                  onPress={() => setStatusFilter(chip.key)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Expenses FlashList */}
          {!loading && filteredExpenses.length === 0 ? (
            <EmptyState
              icon="currency-inr"
              title={
                expenses.length === 0
                  ? 'No expenses recorded yet'
                  : 'No matching expenses'
              }
              subtitle={
                expenses.length === 0
                  ? 'Track caterers, mandap, jewellery, and advance payments.'
                  : 'Try clearing your search or changing the status filter.'
              }
              actionTitle={expenses.length === 0 ? '+ Add Expense' : undefined}
              onAction={
                expenses.length === 0
                  ? () => router.push('/expenses/form')
                  : undefined
              }
            />
          ) : (
            <FlashList
              data={filteredExpenses}
              keyExtractor={(item) => item.id}
              renderItem={renderExpenseItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={palette.primary}
                />
              }
            />
          )}
        </View>
      ) : viewMode === 'charts' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.budgetScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={palette.primary}
            />
          }
        >
          <Card style={styles.totalBudgetCard}>
            <ExpenseDonutChart
              categories={budgetSummary?.categoryBreakdown ?? []}
              title="Expenses by Category"
            />
          </Card>

          <Card style={styles.totalBudgetCard}>
            <CategoryComparisonChart
              categories={budgetSummary?.categoryBreakdown ?? []}
            />
          </Card>

          <Card style={styles.totalBudgetCard}>
            <PaymentModeChart expenses={expenses} />
          </Card>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.budgetScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={palette.primary}
            />
          }
        >
          {budgetsExceedTotal ? (
            <View style={styles.warningBanner}>
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={20}
                color={palette.danger}
              />
              <View style={styles.warningTextWrap}>
                <Text style={styles.warningTitle}>
                  Category Budgets Exceed Total Budget
                </Text>
                <Text style={styles.warningSub}>
                  Allocated {formatRupees(sumCategoryBudgets)} vs wedding budget{' '}
                  {formatRupees(totalWeddingBudget)}.
                </Text>
              </View>
            </View>
          ) : null}

          {totalWeddingBudget > 0 ? (
            <Card style={styles.totalBudgetCard}>
              <View style={styles.catHeader}>
                <Text style={styles.totalBudgetTitle}>Total Wedding Budget</Text>
                <Text style={styles.totalBudgetAmount}>
                  {formatRupees(totalWeddingBudget)}
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((budgetSummary?.totalCommitted ?? 0) /
                            totalWeddingBudget) *
                            100
                        )
                      )}%`,
                      backgroundColor:
                        (budgetSummary?.totalCommitted ?? 0) > totalWeddingBudget
                          ? palette.danger
                          : palette.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.catSub}>
                Committed {formatRupees(budgetSummary?.totalCommitted ?? 0)} •
                Paid {formatRupees(budgetSummary?.totalPaid ?? 0)}
              </Text>
            </Card>
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: palette.text }}>
              Categories
            </Text>
            <Button
              title="+ Add Category"
              variant="outline"
              compact
              onPress={openCreateCategory}
            />
          </View>

          {(budgetSummary?.categoryBreakdown ?? []).map((cat) => {
            const hasBudget = cat.budgetPaise > 0;
            const ratio = hasBudget
              ? cat.committedPaise / cat.budgetPaise
              : cat.committedPaise > 0
                ? 1
                : 0;
            const isOver = hasBudget && cat.committedPaise > cat.budgetPaise;
            const pct = Math.min(100, Math.round(ratio * 100));

            return (
              <Card
                key={cat.categoryId ?? 'uncategorized'}
                style={styles.catCard}
              >
                <View style={styles.catHeader}>
                  <View style={styles.catTitleRow}>
                    <MaterialCommunityIcons
                      name={
                        (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                        'tag-outline'
                      }
                      size={20}
                      color={palette.primary}
                    />
                    <View>
                      <Text style={styles.catName}>{cat.name}</Text>
                      {cat.nameHi ? (
                        <Text style={styles.catNameHi}>{cat.nameHi}</Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.catRight}>
                    {isOver ? <Badge label="Over" tone="danger" /> : null}
                    {cat.categoryId ? (
                      <Pressable
                        onPress={() => openEditCategoryBudget(cat)}
                        hitSlop={8}
                      >
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={18}
                          color={palette.textSecondary}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: isOver ? palette.danger : palette.success,
                      },
                    ]}
                  />
                </View>

                <View style={styles.catFooter}>
                  <Text style={styles.catSub}>
                    Committed: {formatRupees(cat.committedPaise)}
                    {hasBudget ? ` / ${formatRupees(cat.budgetPaise)}` : ''}
                  </Text>
                  <Text style={styles.catSub}>
                    Paid: {formatRupees(cat.paidPaise)}
                  </Text>
                </View>
              </Card>
            );
          })}
        </ScrollView>
      )}

      {/* Add / Edit Category Modal */}
      <KeyboardModal
        visible={categoryModalVisible}
        animationType="fade"
        align="center"
        onClose={() => setCategoryModalVisible(false)}
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>
            {editingCategory ? `Edit Category` : 'New Expense Category'}
          </Text>
          <FormField
            label="Category Name *"
            value={catName}
            onChangeText={setCatName}
            placeholder="e.g. Mehendi Artist"
          />
          <FormField
            label="Hindi Name (Optional)"
            value={catNameHi}
            onChangeText={setCatNameHi}
            placeholder="जैसे: मेहंदी कलाकार"
          />
          <MoneyInput
            label="Category Budget"
            valueRupeesText={budgetRupeesText}
            onChangeRupeesText={setBudgetRupeesText}
          />
          <View style={styles.modalActions}>
            {editingCategory ? (
              <Button
                title="Delete"
                variant="danger"
                compact
                onPress={() => handleDeleteCategory(editingCategory)}
              />
            ) : null}
            <Button
              title="Cancel"
              variant="outline"
              compact
              onPress={() => setCategoryModalVisible(false)}
              style={styles.modalBtn}
            />
            <Button
              title="Save"
              compact
              loading={savingBudget}
              onPress={handleSaveCategoryBudget}
              style={styles.modalBtn}
            />
          </View>
        </View>
      </KeyboardModal>

      {viewMode === 'list' ? (
        <NativeFab inTab onPress={() => router.push('/expenses/form')} />
      ) : null}
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  flex: {
    flex: 1,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: palette.surfaceAlt,
    borderRadius: Radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: Spacing.md,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
  },
  segmentBtnActive: {
    backgroundColor: palette.primary,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  segmentTextActive: {
    color: palette.textInverse,
  },
  summaryCard: {
    marginBottom: Spacing.md,
    paddingVertical: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: palette.border,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  summaryVal: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
    marginTop: 2,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: palette.text,
  },
  chipRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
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
  listContent: {
    paddingBottom: 150,
  },
  expenseCard: {
    marginBottom: Spacing.sm,
  },
  expenseTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  expenseTitleWrap: {
    flex: 1,
  },
  expenseTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
  },
  expenseMeta: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  expenseRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  expenseAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.text,
  },
  expenseBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  expenseSubMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  dueText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.warning,
  },
  budgetScroll: {
    paddingBottom: 150,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: palette.dangerSoft,
    borderWidth: 1,
    borderColor: palette.danger,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  warningTextWrap: {
    flex: 1,
  },
  warningTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.danger,
  },
  warningSub: {
    fontSize: 13,
    color: palette.text,
    marginTop: 2,
  },
  totalBudgetCard: {
    marginBottom: Spacing.md,
    backgroundColor: palette.surfaceAlt,
  },
  totalBudgetTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
  },
  totalBudgetAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.primary,
  },
  catCard: {
    marginBottom: Spacing.sm,
  },
  catHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  catTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  catNameHi: {
    fontSize: 12,
    color: palette.textSecondary,
  },
  catRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  progressTrack: {
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  catFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  catSub: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  modalCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    ...Shadows.elevated,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: palette.text,
    marginBottom: Spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
});


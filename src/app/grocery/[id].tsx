import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore } from '@/stores/useAppStore';
import {
  GroceryItemRow,
  GroceryListWithSummary,
  createGroceryItem,
  listGroceryItems,
  listGroceryLists,
  scaleGroceryList,
  softDeleteGroceryItem,
  toggleGroceryItemStatus,
  updateGroceryItem,
} from '@/repositories/groceryRepo';
import { ExpenseCategoryRow, listCategories } from '@/repositories/expenseRepo';
import { createExpenseFromGroceryList } from '@/services/expenseService';
import { formatRupees, paiseToRupeesNumber, parseRupeesToPaise } from '@/utils/money';

export default function GroceryDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [listInfo, setListInfo] = useState<GroceryListWithSummary | null>(null);
  const [items, setItems] = useState<GroceryItemRow[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryRow[]>([]);

  // Quick-add bar state
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState('kg');

  // Scale modal state
  const [scaleModalVisible, setScaleModalVisible] = useState(false);
  const [scaleFactorText, setScaleFactorText] = useState('2');
  const [scaling, setScaling] = useState(false);

  // Create Expense modal state
  const [expenseModalVisible, setExpenseModalVisible] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [creatingExpense, setCreatingExpense] = useState(false);

  // Edit Item modal state
  const [editingItem, setEditingItem] = useState<GroceryItemRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editUnit, setEditUnit] = useState('');
  const [editRateText, setEditRateText] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!id || !activeWeddingId) return;
    const [allLists, listItems, cats] = await Promise.all([
      listGroceryLists(activeWeddingId),
      listGroceryItems(id),
      listCategories(activeWeddingId),
    ]);
    const found = allLists.find((l) => l.id === id) ?? null;
    setListInfo(found);
    setItems(listItems);
    setCategories(cats);
    if (!selectedCategoryId && cats.length > 0) {
      setSelectedCategoryId(cats[0].id);
    }
  }, [id, activeWeddingId, selectedCategoryId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData, refreshTick])
  );

  const { pendingItems, boughtItems, totalEstimatedPaise } = useMemo(() => {
    const pending: GroceryItemRow[] = [];
    const bought: GroceryItemRow[] = [];
    let est = 0;

    for (const item of items) {
      est += Math.round(item.qty * item.ratePaise);
      if (item.status === 'bought') {
        bought.push(item);
      } else {
        pending.push(item);
      }
    }

    return {
      pendingItems: pending,
      boughtItems: bought,
      totalEstimatedPaise: est,
    };
  }, [items]);

  const handleQuickAdd = async () => {
    if (!id) return;
    const trimmedName = itemName.trim();
    if (!trimmedName) return;

    const parsedQty = parseFloat(itemQty);
    const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;

    await createGroceryItem(id, {
      name: trimmedName,
      qty,
      unit: itemUnit.trim() || null,
    });

    setItemName('');
    setItemQty('1');
    bumpRefresh();
    await loadData();
  };

  const handleToggleItem = async (itemId: string) => {
    await toggleGroceryItemStatus(itemId);
    bumpRefresh();
    await loadData();
  };

  const handleDeleteItem = async (itemId: string) => {
    await softDeleteGroceryItem(itemId);
    bumpRefresh();
    await loadData();
  };

  const openEditItem = (item: GroceryItemRow) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditQty(String(item.qty));
    setEditUnit(item.unit ?? '');
    setEditRateText(
      item.ratePaise > 0 ? String(paiseToRupeesNumber(item.ratePaise)) : ''
    );
    setEditNotes(item.notes ?? '');
    setEditError('');
  };

  const handleSaveEditItem = async () => {
    if (!editingItem) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError('Item name is required');
      return;
    }

    const parsedQty = parseFloat(editQty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setEditError('Enter a valid positive quantity');
      return;
    }

    let ratePaise = 0;
    if (editRateText.trim()) {
      const parsedRate = parseRupeesToPaise(editRateText);
      if (parsedRate === null || parsedRate < 0) {
        setEditError('Enter a valid rate in rupees');
        return;
      }
      ratePaise = parsedRate;
    }

    setEditError('');
    setEditSaving(true);
    try {
      await updateGroceryItem(editingItem.id, {
        name: trimmedName,
        qty: parsedQty,
        unit: editUnit.trim() || null,
        ratePaise,
        notes: editNotes.trim() || null,
      });
      setEditingItem(null);
      bumpRefresh();
      await loadData();
    } finally {
      setEditSaving(false);
    }
  };

  const handleScaleList = async () => {
    if (!id) return;
    const factor = parseFloat(scaleFactorText);
    if (!Number.isFinite(factor) || factor <= 0) {
      Alert.alert('Invalid Factor', 'Enter a positive number like 0.5, 1.5, or 2.');
      return;
    }
    setScaling(true);
    try {
      await scaleGroceryList(id, factor);
      setScaleModalVisible(false);
      bumpRefresh();
      await loadData();
    } finally {
      setScaling(false);
    }
  };

  const handleCreateExpense = async () => {
    if (!activeWeddingId || !id || !listInfo) return;
    setCreatingExpense(true);
    try {
      const expenseId = await createExpenseFromGroceryList(
        activeWeddingId,
        id,
        listInfo.name,
        totalEstimatedPaise,
        selectedCategoryId,
        listInfo.eventId
      );
      setExpenseModalVisible(false);
      bumpRefresh();
      Alert.alert(
        'Expense Created',
        `Added "${listInfo.name}" (${formatRupees(totalEstimatedPaise)}) to Expenses.`,
        [
          { text: 'OK' },
          {
            text: 'View Expense',
            onPress: () => router.push(`/expenses/${expenseId}`),
          },
        ]
      );
    } finally {
      setCreatingExpense(false);
    }
  };

  const handleShare = async () => {
    const title = listInfo?.name ?? 'Grocery List';
    const lines: string[] = [`*${title}*`];

    if (pendingItems.length > 0) {
      lines.push('\nPending:');
      for (const it of pendingItems) {
        const qtyPart = [it.qty, it.unit].filter(Boolean).join(' ');
        lines.push(`- [ ] ${it.name}${qtyPart ? ` (${qtyPart})` : ''}`);
      }
    }

    if (boughtItems.length > 0) {
      lines.push('\nBought:');
      for (const it of boughtItems) {
        const qtyPart = [it.qty, it.unit].filter(Boolean).join(' ');
        lines.push(`- [x] ${it.name}${qtyPart ? ` (${qtyPart})` : ''}`);
      }
    }

    if (totalEstimatedPaise > 0) {
      lines.push(`\nEstimated Total: ${formatRupees(totalEstimatedPaise)}`);
    }

    await Share.share({ message: lines.join('\n') });
  };

  const renderItemRow = (item: GroceryItemRow) => {
    const isBought = item.status === 'bought';
    const qtyLabel = [item.qty, item.unit].filter(Boolean).join(' ');
    const lineCost = Math.round(item.qty * item.ratePaise);

    return (
      <Card key={item.id} style={styles.itemCard} padded={false}>
        <View style={styles.itemRow}>
          <Pressable
            onPress={() => handleToggleItem(item.id)}
            hitSlop={8}
            style={styles.checkboxWrap}
          >
            <MaterialCommunityIcons
              name={isBought ? 'checkbox-marked' : 'checkbox-blank-outline'}
              size={24}
              color={isBought ? Colors.success : Colors.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={() => openEditItem(item)}
            style={styles.itemInfo}
          >
            <Text style={[styles.itemName, isBought && styles.itemNameBought]}>
              {item.name}
            </Text>
            <Text style={styles.itemMeta}>
              {qtyLabel}
              {item.ratePaise > 0
                ? ` • ${formatRupees(item.ratePaise)}/${item.unit || 'unit'} = ${formatRupees(lineCost)}`
                : ` • ${t('grocery.rateNotSet')}`}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => handleDeleteItem(item.id)}
            hitSlop={8}
            style={styles.deleteBtn}
          >
            <MaterialCommunityIcons
              name="close"
              size={18}
              color={Colors.textMuted}
            />
          </Pressable>
        </View>
      </Card>
    );
  };

  return (
    <ScreenContainer contentStyle={styles.container}>
      <Stack.Screen options={{ title: listInfo?.name ?? 'List Items' }} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {/* Summary & Actions Header */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryCount}>
                {boughtItems.length} / {items.length} bought
              </Text>
              <Text style={styles.summaryTotal}>
                Est. Total: {formatRupees(totalEstimatedPaise)}
              </Text>
            </View>
            <Pressable onPress={handleShare} style={styles.shareChip}>
              <MaterialCommunityIcons
                name="share-variant"
                size={18}
                color={Colors.primary}
              />
              <Text style={styles.shareText}>Share</Text>
            </Pressable>
          </View>

          <View style={styles.actionRow}>
            <Button
              title={t('grocery.scaleList')}
              icon="arrow-expand-all"
              variant="outline"
              compact
              onPress={() => setScaleModalVisible(true)}
              style={styles.actionBtn}
            />
            <Button
              title={t('grocery.createExpense')}
              icon="currency-inr"
              compact
              onPress={() => setExpenseModalVisible(true)}
              style={styles.actionBtn}
            />
          </View>
        </Card>

        {/* Items List */}
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {items.length === 0 ? (
            <EmptyState
              icon="cart-plus"
              title="List is empty"
              subtitle="Use the quick-add bar below to add items, quantities, and units."
            />
          ) : (
            <>
              {pendingItems.length > 0 ? (
                <>
                  <SectionHeader title={`${t('grocery.pending')} (${pendingItems.length})`} />
                  <View style={styles.sectionList}>
                    {pendingItems.map(renderItemRow)}
                  </View>
                </>
              ) : null}

              {boughtItems.length > 0 ? (
                <>
                  <SectionHeader title={`${t('grocery.bought')} (${boughtItems.length})`} />
                  <View style={styles.sectionList}>
                    {boughtItems.map(renderItemRow)}
                  </View>
                </>
              ) : null}
            </>
          )}
        </ScrollView>

        {/* Quick-Add Bar at Bottom */}
        <View style={styles.quickAddBar}>
          <TextInput
            style={[styles.quickInput, styles.quickName]}
            value={itemName}
            onChangeText={setItemName}
            placeholder="Item name..."
            placeholderTextColor={Colors.textMuted}
            returnKeyType="done"
            onSubmitEditing={handleQuickAdd}
          />
          <TextInput
            style={[styles.quickInput, styles.quickQty]}
            value={itemQty}
            onChangeText={setItemQty}
            keyboardType="decimal-pad"
            placeholder="Qty"
            placeholderTextColor={Colors.textMuted}
          />
          <TextInput
            style={[styles.quickInput, styles.quickUnit]}
            value={itemUnit}
            onChangeText={setItemUnit}
            placeholder="Unit"
            placeholderTextColor={Colors.textMuted}
          />
          <Pressable
            onPress={handleQuickAdd}
            style={({ pressed }) => [
              styles.quickAddBtn,
              pressed && { opacity: 0.85 },
            ]}
          >
            <MaterialCommunityIcons name="plus" size={24} color={Colors.textInverse} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* Scale List Modal */}
      <KeyboardModal
        visible={scaleModalVisible}
        onClose={() => setScaleModalVisible(false)}
      >
        <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('grocery.scaleList')}</Text>
              <Pressable onPress={() => setScaleModalVisible(false)} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={24} color={Colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.modalSub}>
              Multiply all item quantities in this list by a factor (e.g. for more guests).
            </Text>

            <View style={styles.presetRow}>
              {['0.5', '1.5', '2', '3'].map((f) => (
                <Pressable
                  key={f}
                  onPress={() => setScaleFactorText(f)}
                  style={[
                    styles.presetChip,
                    scaleFactorText === f && styles.presetChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      scaleFactorText === f && styles.presetTextActive,
                    ]}
                  >
                    {f}×
                  </Text>
                </Pressable>
              ))}
            </View>

            <FormField
              label="Scale Factor"
              value={scaleFactorText}
              onChangeText={setScaleFactorText}
              keyboardType="decimal-pad"
              placeholder="e.g. 1.5"
            />

            <View style={styles.modalBtns}>
              <Button
                title={t('common.cancel')}
                variant="outline"
                onPress={() => setScaleModalVisible(false)}
                style={styles.modalBtn}
              />
              <Button
                title="Apply Scale"
                onPress={handleScaleList}
                loading={scaling}
                style={styles.modalBtn}
              />
            </View>
        </View>
      </KeyboardModal>

      {/* Create Expense Modal */}
      <KeyboardModal
        visible={expenseModalVisible}
        onClose={() => setExpenseModalVisible(false)}
      >
        <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('grocery.createExpense')}</Text>
              <Pressable onPress={() => setExpenseModalVisible(false)} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={24} color={Colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.modalSub}>
              Create an expense of{' '}
              <Text style={{ fontWeight: '800', color: Colors.primary }}>
                {formatRupees(totalEstimatedPaise)}
              </Text>{' '}
              for "{listInfo?.name}".
            </Text>

            <Text style={styles.catLabel}>Expense Category</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.catRow}
              style={styles.catScroll}
            >
              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCategoryId(cat.id)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text
                      style={[
                        styles.catChipText,
                        active && styles.catChipTextActive,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.modalBtns}>
              <Button
                title={t('common.cancel')}
                variant="outline"
                onPress={() => setExpenseModalVisible(false)}
                style={styles.modalBtn}
              />
              <Button
                title="Create Expense"
                onPress={handleCreateExpense}
                loading={creatingExpense}
                style={styles.modalBtn}
              />
            </View>
        </View>
      </KeyboardModal>

      {/* Edit Item Modal */}
      <KeyboardModal
        visible={editingItem !== null}
        onClose={() => setEditingItem(null)}
      >
        <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Grocery Item</Text>
              <Pressable onPress={() => setEditingItem(null)} hitSlop={8}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={Colors.textSecondary}
                />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <FormField
                label="Item Name *"
                value={editName}
                onChangeText={(v) => {
                  setEditName(v);
                  if (editError) setEditError('');
                }}
                placeholder="e.g. Basmati Rice"
              />

              <View style={styles.editRowTwo}>
                <View style={styles.editHalfCol}>
                  <FormField
                    label="Quantity *"
                    value={editQty}
                    onChangeText={(v) => {
                      setEditQty(v);
                      if (editError) setEditError('');
                    }}
                    keyboardType="decimal-pad"
                    placeholder="1"
                  />
                </View>
                <View style={styles.editHalfCol}>
                  <FormField
                    label="Unit"
                    value={editUnit}
                    onChangeText={setEditUnit}
                    placeholder="kg, L, pcs"
                  />
                </View>
              </View>

              <FormField
                label={`Rate (₹ per ${editUnit.trim() || 'unit'})`}
                value={editRateText}
                onChangeText={(v) => {
                  setEditRateText(v);
                  if (editError) setEditError('');
                }}
                keyboardType="decimal-pad"
                placeholder="0"
              />

              <FormField
                label={t('common.notes')}
                value={editNotes}
                onChangeText={setEditNotes}
                placeholder="Optional note..."
              />

              {editError ? <Text style={styles.editErrorText}>{editError}</Text> : null}

              <View style={styles.modalBtns}>
                <Button
                  title={t('common.cancel')}
                  variant="outline"
                  onPress={() => setEditingItem(null)}
                  style={styles.modalBtn}
                />
                <Button
                  title={t('common.save')}
                  onPress={handleSaveEditItem}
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

const styles = StyleSheet.create({
  container: {
    paddingBottom: 0,
  },
  flex: {
    flex: 1,
  },
  summaryCard: {
    marginBottom: Spacing.sm,
    gap: Spacing.md,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryCount: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  summaryTotal: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 2,
  },
  shareChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  shareText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.xl,
  },
  sectionList: {
    gap: Spacing.xs,
  },
  itemCard: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  checkboxWrap: {
    padding: 2,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  itemNameBought: {
    textDecorationLine: 'line-through',
    color: Colors.textMuted,
  },
  itemMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  deleteBtn: {
    padding: 4,
  },
  quickAddBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  quickInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1.2,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 2,
    height: 44,
    fontSize: 14,
    color: Colors.text,
  },
  quickName: {
    flex: 2.2,
  },
  quickQty: {
    flex: 0.8,
    textAlign: 'center',
  },
  quickUnit: {
    flex: 0.9,
    textAlign: 'center',
  },
  quickAddBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.text,
  },
  modalSub: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  presetRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  presetChip: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1.2,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
  },
  presetChipActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  presetText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  presetTextActive: {
    color: Colors.primary,
  },
  catLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  catScroll: {
    flexGrow: 0,
    marginBottom: Spacing.lg,
  },
  catRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  catChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1.2,
    borderColor: Colors.borderStrong,
  },
  catChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  catChipTextActive: {
    color: Colors.textInverse,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  modalBtn: {
    flex: 1,
  },
  editRowTwo: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  editHalfCol: {
    flex: 1,
  },
  editErrorText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.danger,
    marginBottom: Spacing.sm,
  },
});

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
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  CreateGroceryItemInput,
  GroceryItemRow,
  GroceryListWithSummary,
  createGroceryItem,
  createGroceryItemsBatch,
  listGroceryItems,
  listGroceryLists,
  scaleGroceryList,
  softDeleteGroceryItem,
  toggleGroceryItemStatus,
  updateGroceryItem,
} from '@/repositories/groceryRepo';
import { GroceryCatalogModal } from '@/components/grocery/GroceryCatalogModal';
import { GROCERY_UNITS } from '@/db/seed/groceryCatalog';
import { ExpenseCategoryRow, listCategories } from '@/repositories/expenseRepo';
import { createExpenseFromGroceryList } from '@/services/expenseService';
import { formatRupees, paiseToRupeesNumber, parseRupeesToPaise } from '@/utils/money';

export default function GroceryDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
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
  const [itemRateText, setItemRateText] = useState('');
  const [catalogVisible, setCatalogVisible] = useState(false);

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
  const [editNameHi, setEditNameHi] = useState('');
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

  const existingItemNames = useMemo(
    () => new Set(items.map((i) => i.name.toLowerCase())),
    [items]
  );

  const handleQuickAdd = async () => {
    if (!id) return;
    const trimmedName = itemName.trim();
    if (!trimmedName) return;

    const parsedQty = parseFloat(itemQty);
    const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    const parsedRate = itemRateText.trim()
      ? parseRupeesToPaise(itemRateText)
      : 0;
    const ratePaise = parsedRate !== null && parsedRate >= 0 ? parsedRate : 0;

    await createGroceryItem(id, {
      name: trimmedName,
      qty,
      unit: itemUnit.trim() || null,
      ratePaise,
    });

    setItemName('');
    setItemQty('1');
    setItemRateText('');
    bumpRefresh();
    await loadData();
  };

  const handleBatchAddFromCatalog = async (
    catalogItems: CreateGroceryItemInput[]
  ) => {
    if (!id || catalogItems.length === 0) return;
    await createGroceryItemsBatch(id, catalogItems);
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
    setEditNameHi(item.nameHi ?? '');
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
        nameHi: editNameHi.trim() || null,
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
        const hiPart = it.nameHi ? ` (${it.nameHi})` : '';
        lines.push(`- [ ] ${it.name}${hiPart}${qtyPart ? ` — ${qtyPart}` : ''}`);
      }
    }

    if (boughtItems.length > 0) {
      lines.push('\nBought:');
      for (const it of boughtItems) {
        const qtyPart = [it.qty, it.unit].filter(Boolean).join(' ');
        const hiPart = it.nameHi ? ` (${it.nameHi})` : '';
        lines.push(`- [x] ${it.name}${hiPart}${qtyPart ? ` — ${qtyPart}` : ''}`);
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
              color={isBought ? palette.success : palette.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={() => openEditItem(item)}
            style={styles.itemInfo}
          >
            <Text style={[styles.itemName, isBought && styles.itemNameBought]}>
              {item.name}
              {item.nameHi ? (
                <Text style={styles.itemNameHi}> ({item.nameHi})</Text>
              ) : null}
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
              color={palette.textMuted}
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
                color={palette.primary}
              />
              <Text style={styles.shareText}>Share</Text>
            </Pressable>
          </View>

          <View style={styles.actionRow}>
            <Button
              title={t('grocery.quickSelect')}
              icon="playlist-plus"
              variant="outline"
              compact
              onPress={() => setCatalogVisible(true)}
              style={styles.actionBtn}
            />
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
              subtitle="Tap Quick Select to pick from 110+ Hindi/English wedding grocery items, or use the quick-add bar below."
              actionTitle={t('grocery.quickSelect')}
              onAction={() => setCatalogVisible(true)}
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
        <View style={styles.quickAddWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickUnitsRow}
            keyboardShouldPersistTaps="handled"
          >
            <Pressable
              onPress={() => setCatalogVisible(true)}
              style={styles.catalogChip}
            >
              <MaterialCommunityIcons
                name="playlist-plus"
                size={15}
                color={palette.primary}
              />
              <Text style={styles.catalogChipText}>Catalog</Text>
            </Pressable>
            {GROCERY_UNITS.map((u) => {
              const active = itemUnit === u;
              return (
                <Pressable
                  key={u}
                  onPress={() => setItemUnit(u)}
                  style={[styles.quickUnitChip, active && styles.quickUnitChipActive]}
                >
                  <Text
                    style={[
                      styles.quickUnitChipText,
                      active && styles.quickUnitChipTextActive,
                    ]}
                  >
                    {u}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.quickAddBar}>
            <TextInput
              style={[styles.quickInput, styles.quickName]}
              value={itemName}
              onChangeText={setItemName}
              placeholder="Item name..."
              placeholderTextColor={palette.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleQuickAdd}
            />
            <TextInput
              style={[styles.quickInput, styles.quickQty]}
              value={itemQty}
              onChangeText={setItemQty}
              keyboardType="decimal-pad"
              placeholder="Qty"
              placeholderTextColor={palette.textMuted}
            />
            <TextInput
              style={[styles.quickInput, styles.quickUnit]}
              value={itemUnit}
              onChangeText={setItemUnit}
              placeholder="Unit"
              placeholderTextColor={palette.textMuted}
            />
            <TextInput
              style={[styles.quickInput, styles.quickRate]}
              value={itemRateText}
              onChangeText={setItemRateText}
              keyboardType="decimal-pad"
              placeholder="₹/unit"
              placeholderTextColor={palette.textMuted}
            />
            <Pressable
              onPress={handleQuickAdd}
              style={({ pressed }) => [
                styles.quickAddBtn,
                pressed && { opacity: 0.85 },
              ]}
            >
              <MaterialCommunityIcons name="plus" size={24} color={palette.textInverse} />
            </Pressable>
          </View>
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
                <MaterialCommunityIcons name="close" size={24} color={palette.textSecondary} />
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
                <MaterialCommunityIcons name="close" size={24} color={palette.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.modalSub}>
              Create an expense of{' '}
              <Text style={{ fontWeight: '800', color: palette.primary }}>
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
                  color={palette.textSecondary}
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

              <FormField
                label="Hindi Name (Optional)"
                value={editNameHi}
                onChangeText={setEditNameHi}
                placeholder="e.g. बासमती चावल"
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
                    placeholder="kg, L, g, pkt"
                  />
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.editUnitsRow}
                style={styles.editUnitsScroll}
              >
                {GROCERY_UNITS.map((u) => {
                  const active = editUnit.trim().toLowerCase() === u.toLowerCase();
                  return (
                    <Pressable
                      key={u}
                      onPress={() => setEditUnit(u)}
                      style={[styles.quickUnitChip, active && styles.quickUnitChipActive]}
                    >
                      <Text
                        style={[
                          styles.quickUnitChipText,
                          active && styles.quickUnitChipTextActive,
                        ]}
                      >
                        {u}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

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

      <GroceryCatalogModal
        visible={catalogVisible}
        onClose={() => setCatalogVisible(false)}
        existingNames={existingItemNames}
        onAddItems={handleBatchAddFromCatalog}
      />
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
    color: palette.textSecondary,
  },
  summaryTotal: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.text,
    marginTop: 2,
  },
  shareChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.primarySoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  shareText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.primary,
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
    color: palette.text,
  },
  itemNameHi: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  itemNameBought: {
    textDecorationLine: 'line-through',
    color: palette.textMuted,
  },
  itemMeta: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  deleteBtn: {
    padding: 4,
  },
  quickAddWrap: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    backgroundColor: palette.background,
    paddingTop: Spacing.xs + 2,
    paddingBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  quickUnitsRow: {
    gap: 6,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  catalogChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.primary,
  },
  catalogChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.primary,
  },
  quickUnitChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  quickUnitChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  quickUnitChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  quickUnitChipTextActive: {
    color: palette.textInverse,
  },
  quickAddBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  quickInput: {
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm,
    height: 44,
    fontSize: 14,
    color: palette.text,
  },
  quickName: {
    flex: 2,
  },
  quickQty: {
    flex: 0.7,
    textAlign: 'center',
  },
  quickUnit: {
    flex: 0.75,
    textAlign: 'center',
  },
  quickRate: {
    flex: 0.9,
    textAlign: 'center',
  },
  quickAddBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: palette.background,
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
    color: palette.text,
  },
  modalSub: {
    fontSize: 14,
    color: palette.textSecondary,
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
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    alignItems: 'center',
  },
  presetChipActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  presetText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  presetTextActive: {
    color: palette.primary,
  },
  catLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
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
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
  },
  catChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  catChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  catChipTextActive: {
    color: palette.textInverse,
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
  editUnitsScroll: {
    flexGrow: 0,
    marginBottom: Spacing.md,
  },
  editUnitsRow: {
    gap: 6,
  },
  editErrorText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.danger,
    marginBottom: Spacing.sm,
  },
});

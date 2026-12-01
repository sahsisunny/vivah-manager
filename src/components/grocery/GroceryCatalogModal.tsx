import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_GROCERY_ITEMS,
  GROCERY_CATALOG_CATEGORIES,
  GROCERY_UNITS,
  GroceryCatalogCategory,
  GroceryCatalogItem,
} from '@/db/seed/groceryCatalog';
import { CreateGroceryItemInput } from '@/repositories/groceryRepo';
import { formatRupees, parseRupeesToPaise } from '@/utils/money';

interface SelectedDraft {
  qtyText: string;
  unit: string;
  rateText: string;
}

interface GroceryCatalogModalProps {
  visible: boolean;
  onClose: () => void;
  existingNames: Set<string>;
  onAddItems: (items: CreateGroceryItemInput[]) => Promise<void>;
}

export function GroceryCatalogModal({
  visible,
  onClose,
  existingNames,
  onAddItems,
}: GroceryCatalogModalProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | GroceryCatalogCategory>('All');
  const [selected, setSelected] = useState<Record<string, SelectedDraft>>({});
  const [submitting, setSubmitting] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DEFAULT_GROCERY_ITEMS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.nameHi.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  const selectedKeys = Object.keys(selected);
  const selectedCount = selectedKeys.length;

  const selectedSubtotalPaise = useMemo(() => {
    let total = 0;
    for (const key of selectedKeys) {
      const draft = selected[key];
      const qty = parseFloat(draft.qtyText);
      const rate = draft.rateText.trim() ? parseRupeesToPaise(draft.rateText) : 0;
      if (Number.isFinite(qty) && qty > 0 && rate && rate > 0) {
        total += Math.round(qty * rate);
      }
    }
    return total;
  }, [selected, selectedKeys]);

  const toggleItem = (item: GroceryCatalogItem) => {
    setSelected((prev) => {
      if (prev[item.key]) {
        const next = { ...prev };
        delete next[item.key];
        return next;
      }
      return {
        ...prev,
        [item.key]: {
          qtyText: String(item.defaultQty),
          unit: item.defaultUnit,
          rateText: '',
        },
      };
    });
  };

  const updateDraft = (key: string, patch: Partial<SelectedDraft>) => {
    setSelected((prev) => {
      const current = prev[key];
      if (!current) return prev;
      return {
        ...prev,
        [key]: { ...current, ...patch },
      };
    });
  };

  const handleClose = () => {
    setSearch('');
    setCategory('All');
    setSelected({});
    onClose();
  };

  const handleConfirm = async () => {
    if (selectedCount === 0) return;
    setSubmitting(true);
    try {
      const catalogMap = new Map(DEFAULT_GROCERY_ITEMS.map((i) => [i.key, i]));
      const payload: CreateGroceryItemInput[] = [];

      for (const key of selectedKeys) {
        const catalogItem = catalogMap.get(key);
        const draft = selected[key];
        if (!catalogItem || !draft) continue;

        const parsedQty = parseFloat(draft.qtyText);
        const qty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : catalogItem.defaultQty;
        const parsedRate = draft.rateText.trim()
          ? parseRupeesToPaise(draft.rateText)
          : 0;
        const ratePaise = parsedRate !== null && parsedRate >= 0 ? parsedRate : 0;

        payload.push({
          name: catalogItem.name,
          nameHi: catalogItem.nameHi,
          qty,
          unit: draft.unit.trim() || catalogItem.defaultUnit,
          ratePaise,
          notes: catalogItem.category,
        });
      }

      await onAddItems(payload);
      setSelected({});
      setSearch('');
      setCategory('All');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Quick Select Grocery</Text>
            <Text style={styles.subtitle}>
              Tap items to set qty, unit (kg, L, g, pkt) & rate
            </Text>
          </View>
          <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}>
            <MaterialCommunityIcons name="close" size={24} color={palette.text} />
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <MaterialCommunityIcons name="magnify" size={20} color={palette.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search Hindi or English (e.g. चीनी, Sugar, Dal, तेल)..."
            placeholderTextColor={palette.textMuted}
            returnKeyType="search"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
          style={styles.catScroll}
        >
          {(['All', ...GROCERY_CATALOG_CATEGORIES] as const).map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const draft = selected[item.key];
            const isSelected = Boolean(draft);
            const alreadyInList = existingNames.has(item.name.toLowerCase());

            return (
              <View style={[styles.itemCard, isSelected && styles.itemCardSelected]}>
                <Pressable onPress={() => toggleItem(item)} style={styles.itemHeader}>
                  <MaterialCommunityIcons
                    name={isSelected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={22}
                    color={isSelected ? palette.primary : palette.textSecondary}
                  />
                  <View style={styles.itemTextWrap}>
                    <View style={styles.itemTitleRow}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      {alreadyInList ? (
                        <View style={styles.inListBadge}>
                          <Text style={styles.inListText}>In list</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.itemHi}>
                      {item.nameHi} • {item.category} ({item.defaultQty} {item.defaultUnit})
                    </Text>
                  </View>
                </Pressable>

                {isSelected && draft ? (
                  <View style={styles.draftBox}>
                    <View style={styles.draftInputsRow}>
                      <View style={styles.draftColQty}>
                        <Text style={styles.draftLabel}>Qty</Text>
                        <TextInput
                          style={styles.draftInput}
                          value={draft.qtyText}
                          onChangeText={(v) => updateDraft(item.key, { qtyText: v })}
                          keyboardType="decimal-pad"
                          placeholder="1"
                          placeholderTextColor={palette.textMuted}
                        />
                      </View>
                      <View style={styles.draftColRate}>
                        <Text style={styles.draftLabel}>Price / {draft.unit || 'unit'} (₹)</Text>
                        <TextInput
                          style={styles.draftInput}
                          value={draft.rateText}
                          onChangeText={(v) => updateDraft(item.key, { rateText: v })}
                          keyboardType="decimal-pad"
                          placeholder="Optional ₹"
                          placeholderTextColor={palette.textMuted}
                        />
                      </View>
                    </View>

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.unitChipsRow}
                    >
                      {GROCERY_UNITS.map((u) => {
                        const active = draft.unit === u;
                        return (
                          <Pressable
                            key={u}
                            onPress={() => updateDraft(item.key, { unit: u })}
                            style={[styles.unitChip, active && styles.unitChipActive]}
                          >
                            <Text
                              style={[
                                styles.unitChipText,
                                active && styles.unitChipTextActive,
                              ]}
                            >
                              {u}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            );
          }}
        />

        <View style={styles.footer}>
          <View style={styles.footerInfo}>
            <Text style={styles.footerCount}>{selectedCount} items selected</Text>
            {selectedSubtotalPaise > 0 ? (
              <Text style={styles.footerTotal}>
                Est. {formatRupees(selectedSubtotalPaise)}
              </Text>
            ) : null}
          </View>
          <Button
            title={selectedCount > 0 ? `Add ${selectedCount} Items` : 'Select Items'}
            onPress={handleConfirm}
            disabled={selectedCount === 0}
            loading={submitting}
            style={styles.footerBtn}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const makeStyles = (palette: ThemePalette) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: palette.text,
  },
  subtitle: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: palette.text,
  },
  catScroll: {
    flexGrow: 0,
    marginTop: Spacing.sm,
  },
  catRow: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
  catChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  catChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  catChipTextActive: {
    color: palette.textInverse,
  },
  listContent: {
    padding: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  itemCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  itemCardSelected: {
    borderColor: palette.primary,
    backgroundColor: palette.primarySoft,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  itemTextWrap: {
    flex: 1,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  inListBadge: {
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  inListText: {
    fontSize: 10,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  itemHi: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  draftBox: {
    marginTop: 4,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.borderStrong,
    gap: Spacing.sm,
  },
  draftInputsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  draftColQty: {
    flex: 1,
  },
  draftColRate: {
    flex: 1.4,
  },
  draftLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: palette.textSecondary,
    marginBottom: 4,
  },
  draftInput: {
    height: 38,
    backgroundColor: palette.background,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    paddingHorizontal: Spacing.sm,
    fontSize: 14,
    color: palette.text,
  },
  unitChipsRow: {
    gap: 6,
  },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  unitChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  unitChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  unitChipTextActive: {
    color: palette.textInverse,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    backgroundColor: palette.background,
  },
  footerInfo: {
    flex: 1,
  },
  footerCount: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.text,
  },
  footerTotal: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.primary,
    marginTop: 2,
  },
  footerBtn: {
    minWidth: 150,
  },
});

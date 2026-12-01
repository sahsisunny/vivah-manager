import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { Button } from '@/components/ui/Button';
import { fetchPhoneContacts, PhoneContactItem } from '@/adapters/contacts';
import { formatPhoneDisplay } from '@/utils/phone';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface ContactPickerModalProps {
  visible: boolean;
  multiSelect?: boolean;
  onClose: () => void;
  onSelectSingle?: (contact: PhoneContactItem) => void;
  onSelectMultiple?: (contacts: PhoneContactItem[], side: 'ladki' | 'ladka') => void;
}

export function ContactPickerModal({
  visible,
  multiSelect = false,
  onClose,
  onSelectSingle,
  onSelectMultiple,
}: ContactPickerModalProps) {
  const guestSideMode = useAppStore((s) => s.guestSideMode);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [loading, setLoading] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [contacts, setContacts] = useState<PhoneContactItem[]>([]);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [side, setSide] = useState<'ladki' | 'ladka'>(
    guestSideMode === 'ladka' ? 'ladka' : 'ladki'
  );

  useEffect(() => {
    if (!visible) return;
    setSelectedIds(new Set());
    setSearch('');
    setLoading(true);
    setPermissionDenied(false);
    fetchPhoneContacts()
      .then((res) => {
        if (!res.granted) {
          setPermissionDenied(true);
          setContacts([]);
        } else {
          setContacts(res.contacts);
        }
      })
      .finally(() => setLoading(false));
  }, [visible]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmMulti = () => {
    const chosen = contacts.filter((c) => selectedIds.has(c.id));
    onSelectMultiple?.(chosen, side);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {multiSelect ? 'Add Guests from Contacts' : 'Pick a Contact'}
          </Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <MaterialCommunityIcons name="close" size={24} color={palette.text} />
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <MaterialCommunityIcons name="magnify" size={20} color={palette.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search contacts by name or phone..."
            placeholderTextColor={palette.textMuted}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {multiSelect && guestSideMode === 'both' ? (
          <View style={styles.sideBar}>
            <Text style={styles.sideLabel}>Side:</Text>
            {(['ladki', 'ladka'] as const).map((s) => (
              <Pressable
                key={s}
                onPress={() => setSide(s)}
                style={[styles.sideChip, side === s && styles.sideChipActive]}
              >
                <Text style={[styles.sideChipText, side === s && styles.sideChipTextActive]}>
                  {s === 'ladki' ? 'Ladki Wala' : 'Ladka Wala'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={palette.primary} />
            <Text style={styles.infoText}>Loading phone contacts...</Text>
          </View>
        ) : permissionDenied ? (
          <View style={styles.center}>
            <MaterialCommunityIcons name="account-lock-outline" size={44} color={palette.textMuted} />
            <Text style={styles.infoTitle}>Contacts Permission Needed</Text>
            <Text style={styles.infoText}>
              Allow Contacts access in Android/iOS Settings to pick guests from your phonebook.
            </Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ItemSeparatorComponent={() => <View style={styles.divider} />}
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={styles.infoText}>No contacts found</Text>
              </View>
            }
            renderItem={({ item }) => {
              const checked = selectedIds.has(item.id);
              const initial = (item.name[0] ?? 'C').toUpperCase();
              return (
                <Pressable
                  onPress={() => {
                    if (multiSelect) {
                      toggleSelect(item.id);
                    } else {
                      onSelectSingle?.(item);
                      onClose();
                    }
                  }}
                  android_ripple={{ color: palette.primarySoft }}
                  style={styles.row}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initial}</Text>
                  </View>
                  <View style={styles.mid}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.phone}>
                      {item.isValidIndian ? formatPhoneDisplay(item.phone) : item.phone}
                    </Text>
                  </View>
                  {multiSelect ? (
                    <MaterialCommunityIcons
                      name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={24}
                      color={checked ? palette.primary : palette.textMuted}
                    />
                  ) : (
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={20}
                      color={palette.textMuted}
                    />
                  )}
                </Pressable>
              );
            }}
          />
        )}

        {multiSelect && selectedIds.size > 0 ? (
          <View style={styles.footer}>
            <Button
              title={`Add ${selectedIds.size} Guest${selectedIds.size === 1 ? '' : 's'}`}
              icon="account-plus"
              onPress={handleConfirmMulti}
            />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  container: {
    flex: 1,
    backgroundColor: palette.background,
  },
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: palette.text,
  },
  searchBox: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: palette.text,
  },
  sideBar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  sideLabel: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: palette.textSecondary,
  },
  sideChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
  },
  sideChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  sideChipText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: palette.textSecondary,
  },
  sideChipTextActive: {
    color: palette.textInverse,
  },
  center: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  infoTitle: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: palette.text,
  },
  infoText: {
    fontSize: 14,
    color: palette.textSecondary,
    textAlign: 'center' as const,
  },
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    backgroundColor: palette.surface,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: palette.primarySoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginRight: Spacing.md,
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '800' as const,
    color: palette.primary,
  },
  mid: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: palette.text,
  },
  phone: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 70,
  },
  footer: {
    padding: Spacing.lg,
    backgroundColor: palette.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
});

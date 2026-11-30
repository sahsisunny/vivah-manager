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
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { Button } from '@/components/ui/Button';
import { fetchPhoneContacts, PhoneContactItem } from '@/adapters/contacts';
import { formatPhoneDisplay } from '@/utils/phone';
import { useAppStore } from '@/stores/useAppStore';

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
            <MaterialCommunityIcons name="close" size={24} color={Colors.text} />
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <MaterialCommunityIcons name="magnify" size={20} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search contacts by name or phone..."
            placeholderTextColor={Colors.textMuted}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color={Colors.textMuted} />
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
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.infoText}>Loading phone contacts...</Text>
          </View>
        ) : permissionDenied ? (
          <View style={styles.center}>
            <MaterialCommunityIcons name="account-lock-outline" size={44} color={Colors.textMuted} />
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
                  android_ripple={{ color: Colors.primarySoft }}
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
                      color={checked ? Colors.primary : Colors.textMuted}
                    />
                  ) : (
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={20}
                      color={Colors.textMuted}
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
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
    color: Colors.text,
  },
  sideBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  sideLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  sideChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
  },
  sideChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  sideChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  sideChipTextActive: {
    color: Colors.textInverse,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  infoTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  infoText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.primary,
  },
  mid: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  phone: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
    marginLeft: 70,
  },
  footer: {
    padding: Spacing.lg,
    backgroundColor: Colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
});

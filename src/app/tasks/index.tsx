import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { NativeDateTimeField } from '@/components/ui/NativeDateTimeField';
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  createTask,
  listTasks,
  setTaskStatus,
  softDeleteTask,
  TaskRow,
  TaskStatus,
  updateTask,
} from '@/repositories/taskRepo';
import { addDaysMs, formatDateShort } from '@/utils/dates';

const TABS: Array<{ key: TaskStatus; label: string }> = [
  { key: 'todo', label: 'To Do' },
  { key: 'doing', label: 'Doing' },
  { key: 'done', label: 'Done' },
];

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'doing',
  doing: 'done',
  done: 'todo',
};

const getStatusMeta = (
  palette: ThemePalette
): Record<TaskStatus, { label: string; bg: string; fg: string }> => ({
  todo: { label: 'To Do', bg: palette.surfaceAlt, fg: palette.textSecondary },
  doing: { label: 'Doing', bg: palette.warningSoft, fg: palette.warning },
  done: { label: 'Done', bg: palette.successSoft, fg: palette.success },
});

export default function TasksScreen() {
  const { activeWeddingId, refreshTick, bumpRefresh } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const statusMeta = getStatusMeta(palette);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [activeTab, setActiveTab] = useState<TaskStatus>('todo');
  const [quickTitle, setQuickTitle] = useState('');
  const [dueOffsetDays, setDueOffsetDays] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);

  // Edit Task modal state
  const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPriority, setEditPriority] = useState<1 | 2 | 3>(2);
  const [editDueAt, setEditDueAt] = useState<number | null>(null);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const load = useCallback(async () => {
    if (!activeWeddingId) return;
    setLoading(true);
    try {
      const all = await listTasks(activeWeddingId);
      setTasks(all);
    } finally {
      setLoading(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const filtered = useMemo(
    () => tasks.filter((t) => t.status === activeTab),
    [tasks, activeTab]
  );

  const handleQuickAdd = async () => {
    if (!activeWeddingId) return;
    const title = quickTitle.trim();
    if (!title) return;
    setAdding(true);
    try {
      const dueAt =
        dueOffsetDays !== null ? addDaysMs(Date.now(), dueOffsetDays) : null;
      await createTask(activeWeddingId, {
        title,
        status: activeTab === 'done' ? 'todo' : activeTab,
        dueAt,
      });
      setQuickTitle('');
      setDueOffsetDays(null);
      bumpRefresh();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not add task');
    } finally {
      setAdding(false);
    }
  };

  const handleCycleStatus = async (item: TaskRow) => {
    const next = NEXT_STATUS[item.status];
    await setTaskStatus(item.id, next);
    bumpRefresh();
  };

  const handleDelete = (item: TaskRow) => {
    Alert.alert('Delete Task', `Move "${item.title}" to Trash?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await softDeleteTask(item.id);
          bumpRefresh();
        },
      },
    ]);
  };

  const openEditTask = (item: TaskRow) => {
    setEditingTask(item);
    setEditTitle(item.title);
    setEditNotes(item.notes ?? '');
    setEditPriority(item.priority === 1 || item.priority === 3 ? item.priority : 2);
    setEditDueAt(item.dueAt ?? null);
    setEditError('');
  };

  const handleSaveEditTask = async () => {
    if (!editingTask) return;
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) {
      setEditError('Task title is required');
      return;
    }

    setEditError('');
    setEditSaving(true);
    try {
      await updateTask(editingTask.id, {
        title: trimmedTitle,
        notes: editNotes.trim() || null,
        priority: editPriority,
        dueAt: editDueAt,
      });
      setEditingTask(null);
      bumpRefresh();
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Could not update task'
      );
    } finally {
      setEditSaving(false);
    }
  };

  const now = Date.now();

  return (
    <ScreenContainer>
      {/* Quick-add bar */}
      <Card style={styles.quickCard}>
        <View style={styles.quickRow}>
          <TextInput
            style={styles.quickInput}
            placeholder="Quick add a task..."
            placeholderTextColor={palette.textMuted}
            value={quickTitle}
            onChangeText={setQuickTitle}
            onSubmitEditing={handleQuickAdd}
            returnKeyType="done"
          />
          <Button
            title="Add"
            icon="plus"
            compact
            loading={adding}
            disabled={!quickTitle.trim()}
            onPress={handleQuickAdd}
          />
        </View>
        <View style={styles.dueChipsRow}>
          <Text style={styles.dueLabel}>Due:</Text>
          {[
            { label: 'None', days: null },
            { label: 'Today', days: 0 },
            { label: 'Tomorrow', days: 1 },
            { label: '+7d', days: 7 },
          ].map((opt) => {
            const active = dueOffsetDays === opt.days;
            return (
              <Pressable
                key={opt.label}
                onPress={() => setDueOffsetDays(opt.days)}
                style={[styles.dueChip, active && styles.dueChipActive]}
              >
                <Text style={[styles.dueChipText, active && styles.dueChipTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Status Tabs */}
      <NativeSegmentedControl
        values={['To Do', 'Doing', 'Done']}
        selectedIndex={TABS.findIndex((t) => t.key === activeTab)}
        onChange={(idx) => setActiveTab(TABS[idx].key)}
      />

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        style={filtered.length > 0 ? styles.listGroup : undefined}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={loading}
        onRefresh={load}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        ListEmptyComponent={
          <EmptyState
            icon="checkbox-marked-circle-outline"
            title={`No ${statusMeta[activeTab].label} Tasks`}
            subtitle="Use the quick-add bar above to create wedding tasks."
          />
        }
        renderItem={({ item }) => {
          const isOverdue =
            item.status !== 'done' && item.dueAt !== null && item.dueAt < now;
          const meta = statusMeta[item.status];
          return (
            <Pressable
              onPress={() => openEditTask(item)}
              android_ripple={{ color: palette.primarySoft }}
              style={({ pressed }) => [
                styles.taskRow,
                isOverdue && styles.taskRowOverdue,
                pressed && styles.taskRowPressed,
              ]}
            >
              <View style={styles.taskInfo}>
                <Text
                  style={[
                    styles.taskTitle,
                    item.status === 'done' && styles.taskTitleDone,
                  ]}
                >
                  {item.title}
                </Text>
                <View style={styles.badgesRow}>
                  <Pressable
                    onPress={() => handleCycleStatus(item)}
                    hitSlop={6}
                    style={[styles.statusPill, { backgroundColor: meta.bg }]}
                  >
                    <Text style={[styles.statusPillText, { color: meta.fg }]}>
                      {meta.label} ↻
                    </Text>
                  </Pressable>
                  {isOverdue ? <Badge label="Overdue" tone="danger" /> : null}
                  {item.dueAt ? (
                    <Text style={styles.dueText}>
                      Due {formatDateShort(item.dueAt)}
                    </Text>
                  ) : null}
                </View>
              </View>

              <Pressable
                onPress={() => handleDelete(item)}
                hitSlop={10}
                android_ripple={{ color: palette.dangerSoft, borderless: true }}
                style={styles.deleteBtn}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={20}
                  color={palette.danger}
                />
              </Pressable>
            </Pressable>
          );
        }}
      />

      {/* Edit Task Modal */}
      <KeyboardModal
        visible={editingTask !== null}
        onClose={() => setEditingTask(null)}
      >
        <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Task</Text>
              <Pressable onPress={() => setEditingTask(null)} hitSlop={8}>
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
                label="Title *"
                value={editTitle}
                onChangeText={(v) => {
                  setEditTitle(v);
                  if (editError) setEditError('');
                }}
                placeholder="Task title"
              />

              <FormField
                label="Notes"
                value={editNotes}
                onChangeText={setEditNotes}
                placeholder="Optional notes..."
                multiline
              />

              <Text style={styles.fieldLabel}>Priority</Text>
              <View style={styles.priorityRow}>
                {([
                  { value: 1 as const, label: '1 • High' },
                  { value: 2 as const, label: '2 • Medium' },
                  { value: 3 as const, label: '3 • Low' },
                ]).map((opt) => {
                  const active = editPriority === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setEditPriority(opt.value)}
                      style={[
                        styles.priorityChip,
                        active && styles.priorityChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.priorityChipText,
                          active && styles.priorityChipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {editDueAt !== null ? (
                <View>
                  <NativeDateTimeField
                    label="Due Date"
                    valueMs={editDueAt}
                    mode="date"
                    onChangeMs={setEditDueAt}
                  />
                  <Pressable
                    onPress={() => setEditDueAt(null)}
                    style={styles.clearDueBtn}
                  >
                    <MaterialCommunityIcons
                      name="close-circle-outline"
                      size={16}
                      color={palette.danger}
                    />
                    <Text style={styles.clearDueText}>Remove Due Date</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.noDueWrap}>
                  <Text style={styles.fieldLabel}>Due Date</Text>
                  <Pressable
                    onPress={() => setEditDueAt(Date.now())}
                    style={styles.addDueBtn}
                  >
                    <MaterialCommunityIcons
                      name="calendar-plus"
                      size={18}
                      color={palette.primary}
                    />
                    <Text style={styles.addDueText}>Set Due Date</Text>
                  </Pressable>
                </View>
              )}

              {editError ? <Text style={styles.errorText}>{editError}</Text> : null}

              <View style={styles.modalBtns}>
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setEditingTask(null)}
                  style={styles.modalBtn}
                />
                <Button
                  title="Save"
                  onPress={handleSaveEditTask}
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

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  quickCard: {
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quickInput: {
    flex: 1,
    backgroundColor: palette.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: Spacing.md,
    height: 44,
    fontSize: 15,
    color: palette.text,
  },
  dueChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  dueLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textMuted,
    marginRight: 4,
  },
  dueChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.border,
  },
  dueChipActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  dueChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  dueChipTextActive: {
    color: palette.primary,
  },
  listGroup: {
    flexGrow: 0,
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  listContent: {
    paddingBottom: Spacing.xxl * 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: Spacing.lg,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: palette.surface,
  },
  taskRowOverdue: {
    borderLeftWidth: 3,
    borderLeftColor: palette.danger,
  },
  taskRowPressed: {
    backgroundColor: palette.surfaceAlt,
  },
  taskInfo: {
    flex: 1,
    gap: 8,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.text,
  },
  taskTitleDone: {
    textDecorationLine: 'line-through',
    color: palette.textMuted,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  statusPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dueText: {
    fontSize: 12,
    color: palette.textMuted,
  },
  deleteBtn: {
    padding: Spacing.xs,
  },
  modalCard: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: palette.text,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  priorityChip: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    alignItems: 'center',
  },
  priorityChipActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  priorityChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  priorityChipTextActive: {
    color: palette.primary,
    fontWeight: '700',
  },
  noDueWrap: {
    marginBottom: Spacing.md,
  },
  addDueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 48,
  },
  addDueText: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.primary,
  },
  clearDueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: -Spacing.xs,
    marginBottom: Spacing.md,
  },
  clearDueText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.danger,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.danger,
    marginBottom: Spacing.sm,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  modalBtn: {
    flex: 1,
  },
});


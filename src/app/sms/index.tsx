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
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { listEvents, EventRow } from '@/repositories/eventRepo';
import { listGuests, GuestRow } from '@/repositories/guestRepo';
import {
  createBatchWithMessages,
  createTemplate,
  getBatchMessages,
  listBatches,
  listTemplates,
  markMessageResult,
  SmsBatchRow,
  SmsTemplateRow,
  softDeleteTemplate,
  updateBatchStatus,
  updateTemplate,
} from '@/repositories/smsRepo';
import {
  cancelSmsBatch,
  pauseSmsBatch,
  runSmsBatch,
  SmsBatchProgress,
} from '@/services/smsQueue';
import {
  isDirectSmsSupported,
  requestSmsPermission,
  sendViaComposer,
} from '@/adapters/sms';
import { normalizeIndianPhone, formatPhoneDisplay } from '@/utils/phone';
import { renderSmsTemplate, smsSegments } from '@/utils/sms';
import { formatDateShort, formatDateTime, formatTime } from '@/utils/dates';
import { EVENT_SMS_PRESETS, getEventSmsPresets } from '@/db/seed/templates';

interface BatchWithCounts extends SmsBatchRow {
  sent: number;
  failed: number;
  skipped: number;
  total: number;
}

export default function SmsScreen() {
  const { activeWeddingId, activeWedding, refreshTick, bumpRefresh } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [tab, setTab] = useState<'compose' | 'log' | 'templates'>('compose');

  const [events, setEvents] = useState<EventRow[]>([]);
  const [templates, setTemplates] = useState<SmsTemplateRow[]>([]);
  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [batches, setBatches] = useState<BatchWithCounts[]>([]);

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [selectedGuestIds, setSelectedGuestIds] = useState<Set<string>>(new Set());

  const [sendingBatchId, setSendingBatchId] = useState<string | null>(null);
  const [progress, setProgress] = useState<SmsBatchProgress | null>(null);

  const [templateModalVisible, setTemplateModalVisible] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SmsTemplateRow | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [templateBody, setTemplateBody] = useState('');
  const [templateNameError, setTemplateNameError] = useState('');
  const [templateBodyError, setTemplateBodyError] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  const load = useCallback(async () => {
    if (!activeWeddingId) return;
    const [evRows, tplRows, gRows, batchRows] = await Promise.all([
      listEvents(activeWeddingId),
      listTemplates(activeWeddingId),
      listGuests(activeWeddingId),
      listBatches(activeWeddingId),
    ]);
    setEvents(evRows);
    setTemplates(tplRows);
    setGuests(gRows);

    if (tplRows.length > 0 && !body) {
      setSelectedTemplateId(tplRows[0].id);
      setBody(tplRows[0].body);
    }

    const withCounts: BatchWithCounts[] = await Promise.all(
      batchRows.map(async (b) => {
        const msgs = await getBatchMessages(b.id);
        let sent = 0;
        let failed = 0;
        let skipped = 0;
        for (const m of msgs) {
          if (m.status === 'sent') sent++;
          else if (m.status === 'failed') failed++;
          else if (m.status === 'skipped') skipped++;
        }
        return { ...b, sent, failed, skipped, total: msgs.length };
      })
    );
    setBatches(withCounts);
  }, [activeWeddingId, body]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const validGuests = useMemo(() => {
    return guests
      .map((g) => ({
        guest: g,
        phoneInfo: normalizeIndianPhone(g.phone),
      }))
      .filter((item) => item.phoneInfo.isValid);
  }, [guests]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const buildVarsForGuest = useCallback(
    (g: GuestRow): Record<string, string> => ({
      guest_name: g.name,
      event_title: selectedEvent?.title ?? activeWedding?.title ?? 'Vivah',
      venue: selectedEvent?.venueName ?? activeWedding?.mainVenue ?? '',
      date: selectedEvent
        ? formatDateShort(selectedEvent.startAt)
        : activeWedding?.vivahDate
          ? formatDateShort(activeWedding.vivahDate)
          : '',
      time: selectedEvent ? formatTime(selectedEvent.startAt) : '',
      host_name:
        activeWedding?.mySide === 'ladka'
          ? activeWedding.groomFamily ?? activeWedding.title
          : activeWedding?.brideFamily ?? activeWedding?.title ?? '',
    }),
    [selectedEvent, activeWedding]
  );

  const selectedGuestsList = useMemo(
    () => validGuests.filter((vg) => selectedGuestIds.has(vg.guest.id)),
    [validGuests, selectedGuestIds]
  );

  const previewText = useMemo(() => {
    const sampleGuest =
      selectedGuestsList[0]?.guest ?? validGuests[0]?.guest ?? null;
    if (!sampleGuest) return body;
    return renderSmsTemplate(body, buildVarsForGuest(sampleGuest)).text;
  }, [body, selectedGuestsList, validGuests, buildVarsForGuest]);

  const segmentInfo = useMemo(() => smsSegments(previewText), [previewText]);

  const toggleGuest = (id: string) => {
    setSelectedGuestIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllValid = () => {
    setSelectedGuestIds(new Set(validGuests.map((v) => v.guest.id)));
  };

  const clearSelection = () => {
    setSelectedGuestIds(new Set());
  };

  const handleBulkSms = async () => {
    if (!activeWeddingId) return;
    if (!body.trim()) {
      Alert.alert('Empty Message', 'Please write an SMS message.');
      return;
    }
    if (selectedGuestsList.length === 0) {
      Alert.alert('No Recipients', 'Select at least one guest with a valid phone.');
      return;
    }

    const messages = selectedGuestsList.map(({ guest, phoneInfo }) => {
      const rendered = renderSmsTemplate(body, buildVarsForGuest(guest)).text;
      const segs = smsSegments(rendered).segments;
      return {
        guestId: guest.id,
        toPhone: `+91${phoneInfo.normalized}`,
        body: rendered,
        segments: segs,
      };
    });

    const { batch, messages: createdMsgs } = await createBatchWithMessages(
      activeWeddingId,
      {
        eventId: selectedEventId,
        templateId: selectedTemplateId,
        bodySnapshot: body,
      },
      messages
    );

    if (isDirectSmsSupported()) {
      const granted = await requestSmsPermission();
      if (!granted) {
        Alert.alert(
          'Permission Needed',
          'SMS permission was denied. Opening your local SIM SMS app instead.'
        );
      } else {
        setSendingBatchId(batch.id);
        setProgress({ sent: 0, failed: 0, total: messages.length });

        try {
          const result = await runSmsBatch(batch.id, {
            delayMs: 1200,
            chunk: 10,
            onProgress: (p) => setProgress(p),
          });
          Alert.alert(
            'SMS Batch Finished',
            `Status: ${result.status}\nSent: ${result.sent}\nFailed: ${result.failed}\nTotal: ${result.total}`
          );
          return;
        } finally {
          setSendingBatchId(null);
          setProgress(null);
          bumpRefresh();
        }
      }
    }

    // Fallback: Send through the phone's local SIM SMS app (works in Expo Go & iOS)
    const phones = messages.map((m) => m.toPhone);
    const hasPersonalization = body.includes('{name}');
    if (!hasPersonalization) {
      const res = await sendViaComposer(phones, messages[0].body);
      if (res === 'unavailable') {
        await updateBatchStatus(batch.id, 'cancelled');
        Alert.alert('Unavailable', 'No SIM SMS app is available on this device.');
        bumpRefresh();
        return;
      }
      const nextStatus = res === 'cancelled' ? 'skipped' : 'sent';
      for (const m of createdMsgs) {
        await markMessageResult(m.id, nextStatus);
      }
      await updateBatchStatus(batch.id, res === 'cancelled' ? 'cancelled' : 'completed');
      bumpRefresh();
      Alert.alert(
        res === 'cancelled' ? 'Cancelled' : 'Opened SIM SMS',
        res === 'cancelled'
          ? 'SMS sending was cancelled.'
          : `Prepared SMS for ${phones.length} recipient(s) in your SIM SMS app.`
      );
      return;
    }

    let sentCount = 0;
    for (const m of createdMsgs) {
      const res = await sendViaComposer([m.toPhone], m.body);
      if (res === 'unavailable') {
        await markMessageResult(m.id, 'failed', 'SMS app unavailable');
      } else if (res === 'cancelled') {
        await markMessageResult(m.id, 'skipped', 'Cancelled by user');
      } else {
        await markMessageResult(m.id, 'sent');
        sentCount++;
      }
    }
    await updateBatchStatus(batch.id, 'completed');
    bumpRefresh();
    Alert.alert('SIM SMS Complete', `Processed ${sentCount} of ${createdMsgs.length} message(s).`);
  };

  const handleComposer = async () => {
    if (!body.trim()) {
      Alert.alert('Empty Message', 'Please write an SMS message.');
      return;
    }
    if (selectedGuestsList.length === 0) {
      Alert.alert('No Recipients', 'Select at least one guest with a valid phone.');
      return;
    }
    const phones = selectedGuestsList.map((v) => `+91${v.phoneInfo.normalized}`);
    const res = await sendViaComposer(phones, previewText);
    if (res === 'unavailable') {
      Alert.alert('Unavailable', 'SMS composer is not available on this device.');
    }
  };

  const openNewTemplateModal = () => {
    setEditingTemplate(null);
    setTemplateName('');
    setTemplateBody('');
    setTemplateNameError('');
    setTemplateBodyError('');
    setTemplateModalVisible(true);
  };

  const openEditTemplateModal = (tpl: SmsTemplateRow) => {
    setEditingTemplate(tpl);
    setTemplateName(tpl.name);
    setTemplateBody(tpl.body);
    setTemplateNameError('');
    setTemplateBodyError('');
    setTemplateModalVisible(true);
  };

  const handleSaveTemplate = async () => {
    const trimmedName = templateName.trim();
    const trimmedBody = templateBody.trim();
    let valid = true;

    if (!trimmedName) {
      setTemplateNameError('Template name is required.');
      valid = false;
    }
    if (!trimmedBody) {
      setTemplateBodyError('Template message body is required.');
      valid = false;
    }
    if (!valid || !activeWeddingId) return;

    setSavingTemplate(true);
    try {
      if (editingTemplate) {
        await updateTemplate(editingTemplate.id, {
          name: trimmedName,
          body: trimmedBody,
        });
        if (selectedTemplateId === editingTemplate.id) {
          setBody(trimmedBody);
        }
      } else {
        await createTemplate(activeWeddingId, {
          name: trimmedName,
          body: trimmedBody,
        });
      }
      setTemplateModalVisible(false);
      bumpRefresh();
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = (tpl: SmsTemplateRow) => {
    Alert.alert(
      'Delete Template',
      `Are you sure you want to delete "${tpl.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await softDeleteTemplate(tpl.id);
            if (selectedTemplateId === tpl.id) {
              setSelectedTemplateId(null);
            }
            bumpRefresh();
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer>
      <NativeSegmentedControl
        values={['Compose', 'Sent Log', 'Templates']}
        selectedIndex={tab === 'compose' ? 0 : tab === 'log' ? 1 : 2}
        onChange={(idx) =>
          setTab(idx === 0 ? 'compose' : idx === 1 ? 'log' : 'templates')
        }
      />

      {tab === 'compose' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.composeContent}
          keyboardShouldPersistTaps="handled"
        >
          {sendingBatchId && progress ? (
            <Card style={styles.progressCard} accentColor={palette.accent}>
              <Text style={styles.progressTitle}>
                Sending SMS ({progress.sent + progress.failed}/{progress.total})
              </Text>
              <Text style={styles.progressSub}>
                Sent: {progress.sent} • Failed: {progress.failed}
                {progress.currentPhone ? ` • ${progress.currentPhone}` : ''}
              </Text>
              <View style={styles.progressActions}>
                <Button
                  title="Pause"
                  variant="outline"
                  compact
                  onPress={() => pauseSmsBatch(sendingBatchId)}
                />
                <Button
                  title="Cancel"
                  variant="danger"
                  compact
                  onPress={() => cancelSmsBatch(sendingBatchId)}
                />
              </View>
            </Card>
          ) : null}

          <Text style={styles.label}>Event (Optional)</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <Pressable
              onPress={() => setSelectedEventId(null)}
              style={[styles.chip, selectedEventId === null && styles.chipActive]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedEventId === null && styles.chipTextActive,
                ]}
              >
                None
              </Text>
            </Pressable>
            {events.map((ev) => {
              const active = selectedEventId === ev.id;
              return (
                <Pressable
                  key={ev.id}
                  onPress={() => setSelectedEventId(ev.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {ev.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {selectedEvent ? (
            (() => {
              const presets = getEventSmsPresets(
                selectedEvent.title,
                selectedEvent.templateKey
              );
              if (presets.length === 0) return null;
              return (
                <>
                  <Text style={[styles.label, { marginTop: Spacing.md }]}>
                    Suggested for {selectedEvent.title}
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {presets.map((p) => (
                      <Pressable
                        key={p.key}
                        onPress={() => {
                          setSelectedTemplateId(null);
                          setBody(p.body);
                        }}
                        style={[
                          styles.chip,
                          body === p.body && styles.chipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            body === p.body && styles.chipTextActive,
                          ]}
                        >
                          {p.label}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              );
            })()
          ) : null}

          {templates.length > 0 ? (
            <>
              <Text style={[styles.label, { marginTop: Spacing.md }]}>Template</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {templates.map((tpl) => {
                  const active = selectedTemplateId === tpl.id;
                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => {
                        setSelectedTemplateId(tpl.id);
                        setBody(tpl.body);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {tpl.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <Text style={[styles.label, { marginTop: Spacing.md }]}>Message Body</Text>
          <TextInput
            style={styles.bodyInput}
            multiline
            value={body}
            onChangeText={setBody}
            placeholder="Write your invitation or reminder..."
            placeholderTextColor={palette.textMuted}
            textAlignVertical="top"
          />
          <Text style={styles.segmentInfo}>
            About {segmentInfo.segments} SMS per person • {segmentInfo.encoding} •{' '}
            {segmentInfo.charCount} chars
          </Text>

          <Card style={styles.previewCard}>
            <Text style={styles.previewLabel}>Live Preview (First Recipient)</Text>
            <Text style={styles.previewText}>
              {previewText || 'Preview will appear here...'}
            </Text>
          </Card>

          <SectionHeader
            title={`Recipients (${selectedGuestsList.length}/${validGuests.length} valid)`}
            actionLabel={
              selectedGuestsList.length === validGuests.length ? 'Clear' : 'Select All'
            }
            onAction={
              selectedGuestsList.length === validGuests.length
                ? clearSelection
                : selectAllValid
            }
          />

          {validGuests.length === 0 ? (
            <Card>
              <Text style={styles.emptyHint}>
                No guests with valid 10-digit Indian mobile numbers found.
              </Text>
            </Card>
          ) : (
            <Card padded={false} style={styles.guestListCard}>
              {validGuests.map(({ guest, phoneInfo }) => {
                const checked = selectedGuestIds.has(guest.id);
                return (
                  <Pressable
                    key={guest.id}
                    onPress={() => toggleGuest(guest.id)}
                    style={styles.guestRow}
                  >
                    <MaterialCommunityIcons
                      name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={22}
                      color={checked ? palette.primary : palette.textMuted}
                    />
                    <View style={styles.guestMeta}>
                      <Text style={styles.guestName}>{guest.name}</Text>
                      <Text style={styles.guestPhone}>
                        {formatPhoneDisplay(phoneInfo.normalized)}
                        {guest.village ? ` • ${guest.village}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          )}

          <View style={styles.sendActions}>
            <Button
              title="Send Bulk SMS"
              icon="send"
              onPress={handleBulkSms}
              disabled={sendingBatchId !== null}
            />
            <Button
              title="Open in SMS App"
              icon="message-text-outline"
              variant="outline"
              onPress={handleComposer}
            />
          </View>
        </ScrollView>
      ) : tab === 'log' ? (
        <FlatList
          data={batches}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.logContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <EmptyState
              icon="message-badge-outline"
              title="No SMS Batches Yet"
              subtitle="Sent bulk SMS batches will appear here with delivery counts."
            />
          }
          renderItem={({ item }) => (
            <Card style={styles.batchCard}>
              <View style={styles.batchHeader}>
                <Text style={styles.batchDate}>{formatDateTime(item.createdAt)}</Text>
                <Badge
                  label={item.status.toUpperCase()}
                  tone={
                    item.status === 'completed'
                      ? 'success'
                      : item.status === 'cancelled'
                        ? 'danger'
                        : 'warning'
                  }
                />
              </View>
              {item.bodySnapshot ? (
                <Text style={styles.batchBody} numberOfLines={2}>
                  {item.bodySnapshot}
                </Text>
              ) : null}
              <View style={styles.countsRow}>
                <Badge label={`Sent: ${item.sent}`} tone="success" />
                <Badge label={`Failed: ${item.failed}`} tone="danger" />
                <Badge label={`Skipped: ${item.skipped}`} tone="neutral" />
              </View>
            </Card>
          )}
        />
      ) : (
        <View style={styles.templatesWrap}>
          <View style={styles.templatesHeader}>
            <Text style={styles.placeholderHint}>
              Placeholders: {'{name}, {event}, {date}, {time}, {venue}, {host}'}
            </Text>
            <Button
              title="+ New Template"
              compact
              onPress={openNewTemplateModal}
            />
          </View>
          <FlatList
            data={templates}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.logContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <EmptyState
                icon="text-box-outline"
                title="No Templates Yet"
                subtitle="Create reusable SMS templates with placeholders like {name}, {event}, {date}, {time}, {venue}, {host}."
              />
            }
            renderItem={({ item }) => (
              <Card style={styles.templateCard}>
                <View style={styles.templateHeader}>
                  <Text style={styles.templateName}>{item.name}</Text>
                </View>
                <Text style={styles.templateBody} numberOfLines={3}>
                  {item.body}
                </Text>
                <Text style={styles.templatePlaceholderHint}>
                  Supports: {'{name}, {event}, {date}, {time}, {venue}, {host}'}
                </Text>
                <View style={styles.templateActions}>
                  <Button
                    title="Edit"
                    icon="pencil-outline"
                    variant="outline"
                    compact
                    onPress={() => openEditTemplateModal(item)}
                  />
                  <Button
                    title="Delete"
                    icon="trash-can-outline"
                    variant="danger"
                    compact
                    onPress={() => handleDeleteTemplate(item)}
                  />
                </View>
              </Card>
            )}
            ListFooterComponent={
              <View style={{ marginTop: Spacing.lg, gap: Spacing.sm }}>
                <SectionHeader title="Predefined Ritual Templates" />
                {Object.entries(EVENT_SMS_PRESETS).flatMap(([, list]) => list).map((p) => (
                  <Card key={p.key} style={styles.templateCard}>
                    <Text style={styles.templateName}>{p.label}</Text>
                    <Text style={styles.templateBody}>{p.body}</Text>
                    <View style={styles.templateActions}>
                      <Button
                        title="Use in Compose"
                        variant="outline"
                        compact
                        onPress={() => {
                          setSelectedTemplateId(null);
                          setBody(p.body);
                          setTab('compose');
                        }}
                      />
                      <Button
                        title="Save Copy"
                        compact
                        onPress={async () => {
                          if (!activeWeddingId) return;
                          await createTemplate(activeWeddingId, {
                            name: p.label,
                            body: p.body,
                          });
                          bumpRefresh();
                          Alert.alert('Saved', `"${p.label}" added to your templates.`);
                        }}
                      />
                    </View>
                  </Card>
                ))}
              </View>
            }
          />
        </View>
      )}

      <KeyboardModal
        visible={templateModalVisible}
        onClose={() => setTemplateModalVisible(false)}
      >
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingTemplate ? 'Edit Template' : 'New Template'}
            </Text>
            <Pressable onPress={() => setTemplateModalVisible(false)} hitSlop={8}>
              <MaterialCommunityIcons
                name="close"
                size={24}
                color={palette.textSecondary}
              />
            </Pressable>
          </View>

          <FormField
            label="Template Name *"
            value={templateName}
            onChangeText={(v) => {
              setTemplateName(v);
              if (templateNameError) setTemplateNameError('');
            }}
            placeholder="e.g. Haldi Invite, Baraat Reminder"
            error={templateNameError}
          />

          <FormField
            label="Message Body *"
            value={templateBody}
            onChangeText={(v) => {
              setTemplateBody(v);
              if (templateBodyError) setTemplateBodyError('');
            }}
            placeholder="Namaste {name}, you are invited to {event} on {date} at {time}, {venue}. - {host}"
            multiline
            textAlignVertical="top"
            style={styles.modalBodyInput}
            error={templateBodyError}
          />

          <Text style={styles.modalHint}>
            Placeholders: {'{name}, {event}, {date}, {time}, {venue}, {host}'}
          </Text>

          <View style={styles.modalBtns}>
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => setTemplateModalVisible(false)}
              style={styles.modalBtn}
            />
            <Button
              title={editingTemplate ? 'Update' : 'Save'}
              onPress={handleSaveTemplate}
              loading={savingTemplate}
              style={styles.modalBtn}
            />
          </View>
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  composeContent: {
    paddingBottom: Spacing.xxl * 2,
  },
  progressCard: {
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  progressTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  progressSub: {
    fontSize: 13,
    color: palette.textSecondary,
  },
  progressActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
    marginBottom: Spacing.xs,
  },
  chipRow: {
    gap: Spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  chipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  chipTextActive: {
    color: palette.textInverse,
  },
  bodyInput: {
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    padding: Spacing.md,
    minHeight: 110,
    fontSize: 15,
    color: palette.text,
  },
  segmentInfo: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textMuted,
    marginTop: 6,
  },
  previewCard: {
    marginTop: Spacing.md,
    backgroundColor: palette.surfaceAlt,
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.primary,
    marginBottom: 4,
  },
  previewText: {
    fontSize: 14,
    color: palette.text,
    lineHeight: 20,
  },
  guestListCard: {
    overflow: 'hidden',
  },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  guestMeta: {
    flex: 1,
  },
  guestName: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.text,
  },
  guestPhone: {
    fontSize: 13,
    color: palette.textSecondary,
  },
  emptyHint: {
    fontSize: 14,
    color: palette.textSecondary,
  },
  sendActions: {
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  logContent: {
    gap: Spacing.md,
    paddingBottom: Spacing.xxl * 2,
  },
  batchCard: {
    gap: Spacing.sm,
  },
  batchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  batchDate: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  batchBody: {
    fontSize: 14,
    color: palette.text,
  },
  countsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  templatesWrap: {
    flex: 1,
  },
  templatesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  placeholderHint: {
    flex: 1,
    fontSize: 12,
    color: palette.textMuted,
  },
  templateCard: {
    gap: Spacing.xs,
  },
  templateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  templateName: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
  },
  templateBody: {
    fontSize: 14,
    color: palette.textSecondary,
    lineHeight: 20,
  },
  templatePlaceholderHint: {
    fontSize: 12,
    color: palette.textMuted,
    marginTop: 2,
  },
  templateActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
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
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: palette.text,
  },
  modalBodyInput: {
    minHeight: 110,
  },
  modalHint: {
    fontSize: 12,
    color: palette.textMuted,
    marginBottom: Spacing.lg,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
});


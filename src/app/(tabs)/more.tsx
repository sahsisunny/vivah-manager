import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { NativeListRow } from '@/components/ui/NativeListRow';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';

interface MenuItem {
  title: string;
  subtitle: string;
  route:
    | '/vyavhar'
    | '/grocery'
    | '/vendors'
    | '/tasks'
    | '/sms'
    | '/invitation'
    | '/vehicles'
    | '/export'
    | '/import'
    | '/sync'
    | '/settings';
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor: string;
  iconBg: string;
}

export default function MoreScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const activeWedding = useAppStore((s) => s.activeWedding);

  const primaryGroup: MenuItem[] = [
    {
      title: t('more.vyavhar'),
      subtitle: 'Shagun, gifts & return ledger',
      route: '/vyavhar',
      icon: 'notebook-outline',
      iconColor: palette.primary,
      iconBg: palette.primarySoft,
    },
    {
      title: t('more.grocery'),
      subtitle: 'Catering, pooja samagri & scaling',
      route: '/grocery',
      icon: 'basket-outline',
      iconColor: palette.accent,
      iconBg: palette.accentSoft,
    },
    {
      title: t('more.vendors'),
      subtitle: 'Caterer, tent, pandit & quick call',
      route: '/vendors',
      icon: 'storefront-outline',
      iconColor: palette.info,
      iconBg: palette.infoSoft,
    },
    {
      title: t('more.tasks'),
      subtitle: 'Family responsibilities & due dates',
      route: '/tasks',
      icon: 'checkbox-marked-circle-outline',
      iconColor: palette.success,
      iconBg: palette.successSoft,
    },
    {
      title: t('more.sms'),
      subtitle: 'Bulk invitations & ritual reminders',
      route: '/sms',
      icon: 'message-text-outline',
      iconColor: palette.gold,
      iconBg: palette.warningSoft,
    },
    {
      title: 'Nimantran Patrika',
      subtitle: 'Digital wedding card PDF & WhatsApp share',
      route: '/invitation',
      icon: 'card-text-outline',
      iconColor: palette.primary,
      iconBg: palette.primarySoft,
    },
    {
      title: 'Vehicles & Drivers',
      subtitle: 'Baraat, Vidai & station pickup cars',
      route: '/vehicles',
      icon: 'car-multiple',
      iconColor: palette.info,
      iconBg: palette.infoSoft,
    },
  ];

  const dataGroup: MenuItem[] = [
    {
      title: 'Bluetooth & Nearby Sync',
      subtitle: 'Sync wedding data to another phone offline',
      route: '/sync',
      icon: 'bluetooth-transfer',
      iconColor: palette.info,
      iconBg: palette.infoSoft,
    },
    {
      title: t('more.exportBackup'),
      subtitle: 'Excel/CSV reports & offline backups',
      route: '/export',
      icon: 'cloud-download-outline',
      iconColor: palette.info,
      iconBg: palette.infoSoft,
    },
    {
      title: t('more.importExcel'),
      subtitle: 'Import guests, vyavhar & grocery sheets',
      route: '/import',
      icon: 'file-excel-outline',
      iconColor: palette.success,
      iconBg: palette.successSoft,
    },
    {
      title: t('more.settings'),
      subtitle: 'Language, PIN lock, switch wedding & trash',
      route: '/settings',
      icon: 'cog-outline',
      iconColor: palette.textSecondary,
      iconBg: palette.surfaceAlt,
    },
  ];

  return (
    <ScreenContainer scroll safeTop headerTitle={t('more.title')} contentStyle={styles.scrollContent}>
      {activeWedding ? (
        <View style={styles.profileGroup}>
          <View style={styles.profileRow}>
            <View style={styles.profileAvatar}>
              <MaterialCommunityIcons
                name="heart-multiple"
                size={26}
                color={palette.primary}
              />
            </View>
            <View style={styles.profileText}>
              <Text style={styles.weddingTitle}>{activeWedding.title}</Text>
              <Text style={styles.weddingMeta}>
                {activeWedding.mySide === 'ladki' ? 'Ladki Wala' : 'Ladka Wala'}
                {activeWedding.mainVenue ? ` • ${activeWedding.mainVenue}` : ''}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      <Text style={styles.sectionLabel}>WEDDING TOOLS</Text>
      <View style={styles.groupCard}>
        {primaryGroup.map((item, idx) => (
          <NativeListRow
            key={item.route}
            title={item.title}
            subtitle={item.subtitle}
            icon={item.icon}
            iconColor={item.iconColor}
            iconBg={item.iconBg}
            onPress={() => router.push(item.route)}
            showDivider={idx < primaryGroup.length - 1}
          />
        ))}
      </View>

      <Text style={styles.sectionLabel}>DATA & SETTINGS</Text>
      <View style={styles.groupCard}>
        {dataGroup.map((item, idx) => (
          <NativeListRow
            key={item.route}
            title={item.title}
            subtitle={item.subtitle}
            icon={item.icon}
            iconColor={item.iconColor}
            iconBg={item.iconBg}
            onPress={() => router.push(item.route)}
            showDivider={idx < dataGroup.length - 1}
          />
        ))}
      </View>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl * 2,
  },
  profileGroup: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    marginBottom: Spacing.lg,
    overflow: 'hidden',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  profileAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: palette.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: {
    flex: 1,
  },
  weddingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.text,
  },
  weddingMeta: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textMuted,
    letterSpacing: 0.6,
    marginBottom: 6,
    marginLeft: 4,
  },
  groupCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    marginBottom: Spacing.lg,
    overflow: 'hidden',
  },
});

import React, { useEffect } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '@/i18n';
import { initDatabase } from '@/db/client';
import { getActiveWeddingId, getSetting, getWedding, listWeddings } from '@/repositories/weddingRepo';
import { GuestSideMode, useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  MotifId,
  PaletteId,
  THEME_PALETTES,
  ThemeMode,
  ThemePalette,
} from '@/theme/palettes';
import { Spacing } from '@/theme/tokens';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { authenticateBiometric, hasPin, verifyPin } from '@/adapters/auth';
import { PinLockModal } from '@/components/ui/PinLockModal';
import { AnimatedSplash } from '@/components/ui/AnimatedSplash';
import { configureNotificationHandler, setupAndroidChannel } from '@/adapters/notifications';
import { reconcileAllReminders } from '@/services/reminderService';
import { runAutoBackupIfNeeded } from '@/services/backupService';

configureNotificationHandler();

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const {
    isReady,
    activeWeddingId,
    isLocked,
    setReady,
    setActiveWedding,
    setLocked,
    setPaletteId,
    setMotifId,
    setThemeMode,
    setGuestSideMode,
  } = useAppStore();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await initDatabase();
        await setupAndroidChannel();

        const pinEnabled = await hasPin();
        if (pinEnabled && mounted) {
          setLocked(true);
        }

        let wId = await getActiveWeddingId();
        let wedding = wId ? await getWedding(wId) : null;
        if (!wedding) {
          const all = await listWeddings();
          if (all.length > 0) {
            wedding = all[0];
          }
        }

        const [savedPalette, savedMotif, savedThemeMode] = await Promise.all([
          getSetting('theme_palette'),
          getSetting('bg_motif'),
          getSetting('theme_mode'),
        ]);
        if (mounted && savedPalette && savedPalette in THEME_PALETTES) {
          setPaletteId(savedPalette as PaletteId);
        }
        if (
          mounted &&
          savedMotif &&
          ['ganesh', 'radha_krishna', 'mandala', 'none'].includes(savedMotif)
        ) {
          setMotifId(savedMotif as MotifId);
        }
        if (
          mounted &&
          savedThemeMode &&
          ['default', 'light', 'dark'].includes(savedThemeMode)
        ) {
          setThemeMode(savedThemeMode as ThemeMode);
        }

        if (mounted) {
          setActiveWedding(wedding ?? null);
          setReady(true);
        }

        if (wedding) {
          const sideMode = await getSetting(`guest_side_mode_${wedding.id}`);
          if (
            mounted &&
            (sideMode === 'ladki' || sideMode === 'ladka' || sideMode === 'both')
          ) {
            setGuestSideMode(sideMode as GuestSideMode);
          }
          reconcileAllReminders(wedding.id).catch(() => {});
          runAutoBackupIfNeeded(wedding.id).catch(() => {});
        }
      } catch (e) {
        console.error('Init error:', e);
        if (mounted) setReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [setActiveWedding, setLocked, setReady]);

  // Auto-lock on background if PIN is set
  useEffect(() => {
    let backgroundAt = 0;
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'background' || state === 'inactive') {
        backgroundAt = Date.now();
      } else if (state === 'active' && backgroundAt > 0) {
        const elapsed = Date.now() - backgroundAt;
        if (elapsed > 60_000 && (await hasPin())) {
          setLocked(true);
        }
      }
    });
    return () => sub.remove();
  }, [setLocked]);

  // Route guard: send to /onboarding if no active wedding
  useEffect(() => {
    if (!isReady) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!activeWeddingId && !inOnboarding) {
      router.replace('/onboarding');
    } else if (activeWeddingId && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [isReady, activeWeddingId, segments, router]);

  if (!isReady) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={palette.primary} />
        <Text style={styles.splashText}>Vivah Manager</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.background },
          headerTintColor: palette.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: palette.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen
          name="events/form"
          options={{ title: 'Event', presentation: 'modal' }}
        />
        <Stack.Screen name="events/[id]" options={{ title: 'Event Details' }} />
        <Stack.Screen
          name="expenses/form"
          options={{ title: 'Add Expense', presentation: 'modal' }}
        />
        <Stack.Screen name="expenses/[id]" options={{ title: 'Expense Details' }} />
        <Stack.Screen
          name="guests/form"
          options={{ title: 'Guest', presentation: 'modal' }}
        />
        <Stack.Screen name="guests/stay" options={{ title: 'Stay Allocation' }} />
        <Stack.Screen name="vyavhar/index" options={{ title: 'Vyavhar / Nyota' }} />
        <Stack.Screen name="grocery/index" options={{ title: 'Grocery & Samagri' }} />
        <Stack.Screen name="grocery/[id]" options={{ title: 'List Items' }} />
        <Stack.Screen name="vendors/index" options={{ title: 'Vendors' }} />
        <Stack.Screen name="tasks/index" options={{ title: 'Tasks' }} />
        <Stack.Screen name="sms/index" options={{ title: 'SMS Messaging' }} />
        <Stack.Screen name="export/index" options={{ title: 'Export & Backup' }} />
        <Stack.Screen name="import/index" options={{ title: 'Import Excel / CSV' }} />
        <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
        <Stack.Screen name="settings/trash" options={{ title: 'Trash' }} />
        <Stack.Screen name="invitation/index" options={{ title: 'Nimantran Patrika' }} />
        <Stack.Screen name="vehicles/index" options={{ title: 'Vehicles & Drivers' }} />
        <Stack.Screen name="sync/index" options={{ title: 'Bluetooth & Nearby Sync' }} />
      </Stack>

      <PinLockModal
        visible={isLocked}
        onVerify={verifyPin}
        onBiometric={authenticateBiometric}
        onSuccess={() => setLocked(false)}
      />
      <AnimatedSplash isReady={isReady} />
    </SafeAreaProvider>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  splash: {
    flex: 1,
    backgroundColor: palette.background,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: Spacing.md,
  },
  splashText: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: palette.primary,
  },
});

